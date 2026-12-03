import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type {
  CriteriaCheckItem,
  DocumentCheckItem,
  DocumentKey,
  DocumentVaultData,
  GroundingSource,
  ScholarshipEvaluationResult,
} from '../src/types/scholarship.ts';
import { DOCUMENT_CATALOG } from '../src/types/scholarship.ts';

interface ExtractedScholarshipPayload {
  scholarshipName: string;
  provider: string;
  summary: string;
  minTenthPercent: number | null;
  minTwelfthPercent: number | null;
  maxAnnualIncome: number | null;
  eligibleCategories: string[];
  requiredDocumentKeys: DocumentKey[];
  otherConditions: string[];
  aiEligibilityAssessment: boolean;
  aiReason: string;
}

const VALID_DOC_KEYS = new Set<DocumentKey>(DOCUMENT_CATALOG.map((d) => d.key));

// Avoid repeatedly hitting Search Grounding for a cooldown window when quota=0 or endpoint stalls
let searchGroundingCooldownUntil = 0;

export class EvaluationServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:192.168.') ||
      normalized.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (net.isIP(host)) {
      return !isPrivateOrBlockedIp(host);
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeCandidateUrl(queryInput: string): string | null {
  const trimmed = queryInput.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return isSafeHttpUrl(trimmed) ? trimmed : null;
  }
  if (!/\s/.test(trimmed) && /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed)) {
    const withScheme = `https://${trimmed}`;
    return isSafeHttpUrl(withScheme) ? withScheme : null;
  }
  return null;
}

async function assertSafeResolvedUrl(rawUrl: string): Promise<URL> {
  if (!isSafeHttpUrl(rawUrl)) {
    throw new Error('UNSAFE_URL');
  }
  const parsed = new URL(rawUrl);
  if (!net.isIP(parsed.hostname)) {
    const addresses = await dns.lookup(parsed.hostname, { all: true });
    if (!addresses || addresses.length === 0) {
      throw new Error('DNS_FAILED');
    }
    for (const addr of addresses) {
      if (isPrivateOrBlockedIp(addr.address)) {
        throw new Error('UNSAFE_IP');
      }
    }
  }
  return parsed;
}

async function fetchPublicScholarshipPageText(
  rawUrl: string
): Promise<{ title: string; text: string; finalUrl: string } | null> {
  try {
    let currentUrl = rawUrl;
    let res: globalThis.Response | null = null;
    const deadlineSignal = AbortSignal.timeout(2500);

    for (let hop = 0; hop < 3; hop++) {
      const safeParsed = await assertSafeResolvedUrl(currentUrl);
      res = await fetch(safeParsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: deadlineSignal,
        headers: {
          'User-Agent': 'ScholarVerify/1.0',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;
        currentUrl = new URL(location, safeParsed).toString();
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      return null;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
      return null;
    }

    const html = (await res.text()).slice(0, 180_000);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : currentUrl;

    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 8000);

    if (stripped.length < 80) {
      return null;
    }
    return { title, text: stripped, finalUrl: currentUrl };
  } catch {
    return null;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new EvaluationServiceError(
      'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings → Secrets.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('504 TIMEOUT')), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function extractJsonObject(rawText: string): ExtractedScholarshipPayload | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const tryParse = (candidate: string): ExtractedScholarshipPayload | null => {
    try {
      const parsed = JSON.parse(candidate) as Partial<ExtractedScholarshipPayload>;
      if (parsed && typeof parsed === 'object' && typeof parsed.scholarshipName === 'string') {
        return {
          scholarshipName: parsed.scholarshipName,
          provider:
            typeof parsed.provider === 'string' ? parsed.provider : 'Verified Scholarship Registry',
          summary: typeof parsed.summary === 'string' ? parsed.summary : '',
          minTenthPercent: typeof parsed.minTenthPercent === 'number' ? parsed.minTenthPercent : null,
          minTwelfthPercent:
            typeof parsed.minTwelfthPercent === 'number' ? parsed.minTwelfthPercent : null,
          maxAnnualIncome: typeof parsed.maxAnnualIncome === 'number' ? parsed.maxAnnualIncome : null,
          eligibleCategories: Array.isArray(parsed.eligibleCategories)
            ? parsed.eligibleCategories.map(String)
            : ['All Categories'],
          requiredDocumentKeys: Array.isArray(parsed.requiredDocumentKeys)
            ? (parsed.requiredDocumentKeys as DocumentKey[])
            : [],
          otherConditions: Array.isArray(parsed.otherConditions)
            ? parsed.otherConditions.map(String)
            : [],
          aiEligibilityAssessment:
            typeof parsed.aiEligibilityAssessment === 'boolean'
              ? parsed.aiEligibilityAssessment
              : true,
          aiReason: typeof parsed.aiReason === 'string' ? parsed.aiReason : '',
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(cleaned);
  if (direct) return direct;

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return tryParse(cleaned.slice(firstBrace, lastBrace + 1));
  }
  return null;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota');
}

function isTransientOrUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return (
    isQuotaError(err) ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('500') ||
    msg.includes('internal') ||
    msg.includes('deadline_exceeded') ||
    msg.includes('timeout') ||
    msg.includes('econnreset')
  );
}

function formatGeminiError(err: unknown): EvaluationServiceError {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown evaluation error');
  const lower = raw.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key')
  ) {
    return new EvaluationServiceError(
      'Unable to authenticate with the Gemini API. Please check your GEMINI_API_KEY in Settings → Secrets.',
      403
    );
  }
  if (isQuotaError(err)) {
    return new EvaluationServiceError(
      'The Gemini API quota on your key is currently exhausted. Please check your API key plan or quota in Settings → Secrets.',
      429
    );
  }
  if (
    lower.includes('503') ||
    lower.includes('504') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('timeout')
  ) {
    return new EvaluationServiceError(
      'The AI evaluation service is experiencing temporary high demand. Please wait a moment and click Search Google & Evaluate again.',
      503
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new EvaluationServiceError(
      'The requested evaluation model was unavailable. Please try again shortly.',
      502
    );
  }
  return new EvaluationServiceError(
    'Unable to complete the scholarship evaluation right now. Please try again in a moment.',
    502
  );
}

export async function searchAndEvaluateScholarship(
  queryInput: string,
  vault: DocumentVaultData
): Promise<ScholarshipEvaluationResult> {
  const ai = getAiClient();
  const trimmedQuery = queryInput.trim();
  const normalizedUrl = normalizeCandidateUrl(trimmedQuery);
  const containsUrl = Boolean(normalizedUrl);

  const studentSummary = {
    tenthPercent: vault.metrics.tenthPercent === '' ? null : Number(vault.metrics.tenthPercent),
    twelfthPercent: vault.metrics.twelfthPercent === '' ? null : Number(vault.metrics.twelfthPercent),
    stream: vault.metrics.stream,
    category: vault.metrics.category,
    annualFamilyIncomeINR:
      vault.metrics.annualFamilyIncome === '' ? null : Number(vault.metrics.annualFamilyIncome),
    domicileState: vault.metrics.domicileState,
    rationCardType: vault.metrics.rationCardType,
    annualTuitionFeesINR:
      vault.metrics.annualTuitionFees === '' ? null : Number(vault.metrics.annualTuitionFees),
    aadhaarBankSeeded: vault.metrics.aadhaarBankSeeded,
    educationLevel: vault.metrics.educationLevel,
    uploadedDocuments: DOCUMENT_CATALOG.map((entry) => {
      const item = vault.documents[entry.key];
      const attachmentCount = item?.attachments?.length || (item?.uploaded ? 1 : 0);
      return {
        key: entry.key,
        label: entry.label,
        uploaded: Boolean(item?.uploaded || attachmentCount > 0 || item?.referenceNumber?.trim()),
        attachmentCount,
        referenceNumber: item?.referenceNumber || '',
      };
    }),
  };

  const buildPrompt = (
    fetchedPageContext?: { title: string; text: string; finalUrl: string } | null
  ) => `
You are an Academic Scholarship Eligibility Evaluator.
A student entered this scholarship name or URL: "${trimmedQuery}"${
    normalizedUrl && normalizedUrl !== trimmedQuery ? ` (resolved URL: ${normalizedUrl})` : ''
  }
${
  fetchedPageContext
    ? `\nFetched Official Webpage Content (${fetchedPageContext.finalUrl} - "${fetchedPageContext.title}"):\n${fetchedPageContext.text}\n`
    : ''
}
Task:
1. Identify the official eligibility criteria and required documents for this exact scholarship${
    containsUrl ? ' (based on the provided website/link and official scheme rules)' : ''
  }.
2. Map the scholarship's required documents ONLY to the applicable required keys from this fixed list:
   - marks_10th (Marks Card 10th)
   - marks_12th (Marks Card 12th)
   - aadhar_card (Aadhar Card)
   - bank_passbook (Bank Passbook)
   - photo_copy (Photo Copy / Passport Photo)
   - signature (Student Signature)
   - caste_income (Caste & Income Certificate)
   Note: order_copy and fees_receipt are optional supporting documents; do NOT mark a student ineligible if order_copy or fees_receipt is missing.
3. Extract numeric criteria where applicable:
   - minTenthPercent (number or null if not specified)
   - minTwelfthPercent (number or null if not specified)
   - maxAnnualIncome (annual family income ceiling in INR as a number, e.g. 250000 for 2.5 Lakh, or null if merit-only with no income cap)
   - eligibleCategories (array of eligible categories like ["SC", "ST", "OBC", "EWS", "General"] or ["All Categories"])
   - otherConditions (short plain-language conditions, max 4 items)
4. Evaluate the student's current profile and documents below:
${JSON.stringify(studentSummary)}

Respond with ONLY a single valid JSON object (no markdown fences, no commentary) using these exact keys:
{
  "scholarshipName": string,
  "provider": string,
  "summary": string,
  "minTenthPercent": number | null,
  "minTwelfthPercent": number | null,
  "maxAnnualIncome": number | null,
  "eligibleCategories": string[],
  "requiredDocumentKeys": string[],
  "otherConditions": string[],
  "aiEligibilityAssessment": boolean,
  "aiReason": string
}`;

  let parsed: ExtractedScholarshipPayload | null = null;
  let rawGroundingChunks: Array<{ web?: { uri?: string; title?: string } }> = [];
  let fetchedContext: { title: string; text: string; finalUrl: string } | null = null;

  const canTryGrounding = Date.now() >= searchGroundingCooldownUntil;

  // Step 1: Try live Google Search (+ URL Context when URL) with a strict 4.5s timeout
  if (canTryGrounding) {
    try {
      const primaryTools: Array<Record<string, unknown>> = containsUrl
        ? [{ googleSearch: {} }, { urlContext: {} }]
        : [{ googleSearch: {} }];

      let groundedResponse;
      try {
        groundedResponse = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: buildPrompt(),
            config: {
              tools: primaryTools,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          4500
        );
      } catch (firstErr) {
        if (containsUrl && !isTransientOrUnavailableError(firstErr)) {
          groundedResponse = await withTimeout(
            ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: buildPrompt(),
              config: {
                tools: [{ googleSearch: {} }],
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            }),
            4500
          );
        } else {
          throw firstErr;
        }
      }

      rawGroundingChunks =
        groundedResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      parsed = extractJsonObject(groundedResponse.text ?? '');

      if (!parsed && groundedResponse.text) {
        const formatRes = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `Convert this scholarship research into strict JSON:\n\n${groundedResponse.text}\n\nStudent Profile:\n${JSON.stringify(studentSummary)}`,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          }),
          7000
        );
        parsed = extractJsonObject(formatRes.text ?? '{}');
      }
    } catch (groundedErr) {
      if (isQuotaError(groundedErr)) {
        searchGroundingCooldownUntil = Date.now() + 5 * 60 * 1000;
      } else if (isTransientOrUnavailableError(groundedErr)) {
        searchGroundingCooldownUntil = Date.now() + 120 * 1000;
      } else {
        console.error('Gemini grounded search error:', groundedErr);
        throw formatGeminiError(groundedErr);
      }
    }
  }

  // Step 2: Resilient multi-model structured evaluation (with SSRF-safe public URL fetch when URL given)
  if (!parsed) {
    if (normalizedUrl) {
      fetchedContext = await fetchPublicScholarshipPageText(normalizedUrl);
    }

    const promptWithContext = buildPrompt(fetchedContext);

    const fallbackPlan: Array<{
      model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
      delayMs: number;
      timeoutMs: number;
    }> = [
      { model: 'gemini-3.1-flash-lite', delayMs: 0, timeoutMs: 18000 },
      { model: 'gemini-3.1-flash-lite', delayMs: 500, timeoutMs: 15000 },
      { model: 'gemini-4-hydrogen', delayMs: 800, timeoutMs: 12000 },
    ];

    let lastFallbackError: unknown = null;
    for (const step of fallbackPlan) {
      if (step.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, step.delayMs));
      }
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: step.model,
            contents: promptWithContext,
            config: {
              ...(step.model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }),
              responseMimeType: 'application/json',
            },
          }),
          step.timeoutMs
        );
        const extracted = extractJsonObject(response.text ?? '{}');
        if (extracted) {
          parsed = extracted;
          break;
        }
      } catch (stepErr) {
        lastFallbackError = stepErr;
        if (!isTransientOrUnavailableError(stepErr)) {
          throw formatGeminiError(stepErr);
        }
      }
    }

    if (!parsed && lastFallbackError) {
      console.error('Gemini multi-model evaluation exhausted:', lastFallbackError);
      throw formatGeminiError(lastFallbackError);
    }
  }

  if (!parsed) {
    throw new EvaluationServiceError(
      'Could not extract structured eligibility criteria for this scholarship. Please try again.',
      502
    );
  }

  const OPTIONAL_DOC_KEYS = new Set<DocumentKey>(
    DOCUMENT_CATALOG.filter((d) => d.optional).map((d) => d.key)
  );
  const requiredDocKeys: DocumentKey[] = (parsed.requiredDocumentKeys || []).filter(
    (k): k is DocumentKey => VALID_DOC_KEYS.has(k as DocumentKey) && !OPTIONAL_DOC_KEYS.has(k as DocumentKey)
  );
  if (requiredDocKeys.length === 0) {
    requiredDocKeys.push('marks_10th', 'marks_12th', 'aadhar_card', 'bank_passbook', 'caste_income');
  }

  const criteriaChecks: CriteriaCheckItem[] = [];
  let hasHardFailure = false;

  // 1. 10th percentage check
  const student10th = vault.metrics.tenthPercent === '' ? null : Number(vault.metrics.tenthPercent);
  if (parsed.minTenthPercent !== null && parsed.minTenthPercent !== undefined) {
    if (student10th === null) {
      hasHardFailure = true;
      criteriaChecks.push({
        label: '10th Marks Requirement',
        required: `Minimum ${parsed.minTenthPercent}%`,
        studentValue: 'Not entered',
        status: 'missing',
      });
    } else if (student10th >= parsed.minTenthPercent) {
      criteriaChecks.push({
        label: '10th Marks Requirement',
        required: `Minimum ${parsed.minTenthPercent}%`,
        studentValue: `${student10th}%`,
        status: 'met',
      });
    } else {
      hasHardFailure = true;
      criteriaChecks.push({
        label: '10th Marks Requirement',
        required: `Minimum ${parsed.minTenthPercent}%`,
        studentValue: `${student10th}%`,
        status: 'unmet',
      });
    }
  } else {
    criteriaChecks.push({
      label: '10th Marks Record',
      required: 'Academic verification',
      studentValue: student10th !== null ? `${student10th}%` : 'Not entered',
      status: student10th !== null ? 'met' : 'info',
    });
  }

  // 2. 12th percentage check
  const student12th = vault.metrics.twelfthPercent === '' ? null : Number(vault.metrics.twelfthPercent);
  if (parsed.minTwelfthPercent !== null && parsed.minTwelfthPercent !== undefined) {
    if (student12th === null) {
      hasHardFailure = true;
      criteriaChecks.push({
        label: '12th Marks Requirement',
        required: `Minimum ${parsed.minTwelfthPercent}%`,
        studentValue: 'Not entered',
        status: 'missing',
      });
    } else if (student12th >= parsed.minTwelfthPercent) {
      criteriaChecks.push({
        label: '12th Marks Requirement',
        required: `Minimum ${parsed.minTwelfthPercent}%`,
        studentValue: `${student12th}%`,
        status: 'met',
      });
    } else {
      hasHardFailure = true;
      criteriaChecks.push({
        label: '12th Marks Requirement',
        required: `Minimum ${parsed.minTwelfthPercent}%`,
        studentValue: `${student12th}%`,
        status: 'unmet',
      });
    }
  } else {
    criteriaChecks.push({
      label: '12th Marks Record',
      required: 'Academic verification',
      studentValue: student12th !== null ? `${student12th}%` : 'Not entered',
      status: student12th !== null ? 'met' : 'info',
    });
  }

  // 3. Family Income check
  const studentIncome =
    vault.metrics.annualFamilyIncome === '' ? null : Number(vault.metrics.annualFamilyIncome);
  if (
    parsed.maxAnnualIncome !== null &&
    parsed.maxAnnualIncome !== undefined &&
    parsed.maxAnnualIncome > 0
  ) {
    if (studentIncome === null) {
      hasHardFailure = true;
      criteriaChecks.push({
        label: 'Annual Family Income Cap',
        required: `Up to ${formatInr(parsed.maxAnnualIncome)}`,
        studentValue: 'Not entered',
        status: 'missing',
      });
    } else if (studentIncome <= parsed.maxAnnualIncome) {
      criteriaChecks.push({
        label: 'Annual Family Income Cap',
        required: `Up to ${formatInr(parsed.maxAnnualIncome)}`,
        studentValue: formatInr(studentIncome),
        status: 'met',
      });
    } else {
      hasHardFailure = true;
      criteriaChecks.push({
        label: 'Annual Family Income Cap',
        required: `Up to ${formatInr(parsed.maxAnnualIncome)}`,
        studentValue: formatInr(studentIncome),
        status: 'unmet',
      });
    }
  } else {
    criteriaChecks.push({
      label: 'Annual Family Income',
      required: 'No strict ceiling found',
      studentValue: studentIncome !== null ? formatInr(studentIncome) : 'Not entered',
      status: 'info',
    });
  }

  // 4. Category / Caste check
  const eligibleCats = (parsed.eligibleCategories || []).map((c) => c.trim());
  const allowsAll =
    eligibleCats.length === 0 ||
    eligibleCats.some((c) => /all|any|open|general\s*&\s*reserved/i.test(c));
  const studentCategory = vault.metrics.category;
  const categoryMatched =
    allowsAll ||
    eligibleCats.some((c) => c.toLowerCase().includes(studentCategory.toLowerCase()));

  if (!categoryMatched) {
    hasHardFailure = true;
  }
  criteriaChecks.push({
    label: 'Category / Caste Eligibility',
    required: eligibleCats.length > 0 ? eligibleCats.join(', ') : 'All Categories',
    studentValue: studentCategory,
    status: categoryMatched ? 'met' : 'unmet',
  });

  // 5. Document Vault matching across documents (optional docs never fail eligibility)
  const documentChecks: DocumentCheckItem[] = DOCUMENT_CATALOG.map((entry) => {
    const doc = vault.documents[entry.key];
    const isOptional = Boolean(entry.optional);
    const requiredByScholarship = !isOptional && requiredDocKeys.includes(entry.key);
    const providedByStudent = Boolean(
      doc?.uploaded || (doc?.attachments && doc.attachments.length > 0) || doc?.referenceNumber?.trim()
    );
    if (requiredByScholarship && !providedByStudent) {
      hasHardFailure = true;
    }
    return {
      key: entry.key,
      label: entry.label,
      requiredByScholarship,
      optional: isOptional,
      providedByStudent,
      fileName: doc?.fileName || '',
      referenceNumber: doc?.referenceNumber || '',
    };
  });

  const missingRequiredCount = documentChecks.filter(
    (d) => d.requiredByScholarship && !d.providedByStudent
  ).length;

  criteriaChecks.push({
    label: 'Required Scholarship Documents',
    required: `${requiredDocKeys.length} documents needed`,
    studentValue:
      missingRequiredCount === 0
        ? `All ${requiredDocKeys.length} provided`
        : `${missingRequiredCount} required document(s) missing`,
    status: missingRequiredCount === 0 ? 'met' : 'missing',
  });

  const eligible = !hasHardFailure && parsed.aiEligibilityAssessment;

  const seenUris = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of rawGroundingChunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (uri && isSafeHttpUrl(uri) && !seenUris.has(uri)) {
      seenUris.add(uri);
      sources.push({
        title: title || uri,
        uri,
      });
    }
  }
  if (
    fetchedContext &&
    isSafeHttpUrl(fetchedContext.finalUrl) &&
    !seenUris.has(fetchedContext.finalUrl)
  ) {
    sources.push({
      title: fetchedContext.title || fetchedContext.finalUrl,
      uri: fetchedContext.finalUrl,
    });
  } else if (normalizedUrl && sources.length === 0 && isSafeHttpUrl(normalizedUrl)) {
    sources.push({
      title: parsed.scholarshipName || normalizedUrl,
      uri: normalizedUrl,
    });
  }

  return {
    id: crypto.randomUUID(),
    eligible,
    emoji: eligible ? '😊' : '😔',
    scholarshipName: parsed.scholarshipName || trimmedQuery,
    provider: parsed.provider || 'Scholarship Eligibility Registry',
    queryInput: trimmedQuery,
    summary: eligible
      ? parsed.aiReason ||
        'All extracted scholarship requirements and required documents from your vault match.'
      : parsed.aiReason ||
        'One or more scholarship requirements or required documents were not satisfied.',
    extractedRequirements: {
      minTenthPercent: parsed.minTenthPercent ?? null,
      minTwelfthPercent: parsed.minTwelfthPercent ?? null,
      maxAnnualIncome: parsed.maxAnnualIncome ?? null,
      eligibleCategories: eligibleCats.length > 0 ? eligibleCats : ['All Categories'],
      requiredDocumentKeys: requiredDocKeys,
      otherConditions: parsed.otherConditions || [],
    },
    criteriaChecks,
    documentChecks,
    sources,
    evaluatedAt: new Date().toISOString(),
  };
}

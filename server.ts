import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type { DocumentVaultData, StudentPublicProfile } from './src/types/scholarship.ts';
import { DOCUMENT_CATALOG } from './src/types/scholarship.ts';
import { isSmtpConfigured, sendPasswordResetEmail } from './server/email.ts';
import { EvaluationServiceError, searchAndEvaluateScholarship } from './server/gemini.ts';
import {
  MAX_EMAIL_REPETITIONS,
  appendEvaluationHistory,
  authenticateStudent,
  consumePasswordResetToken,
  createPasswordResetToken,
  createStudentAccount,
  findStudentByEmail,
  findStudentById,
  getResetCountForEmail,
  incrementResetCountForEmail,
  revokePasswordResetToken,
  saveStudentVault,
  verifyPasswordResetToken,
} from './server/store.ts';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AuthenticatedRequest extends Request {
  studentId?: string;
}

function signSessionToken(studentId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: studentId,
      exp: Date.now() + 1000 * 60 * 60 * 24,
    })
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [payload, signature] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!decoded.sub || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded.sub;
  } catch {
    return null;
  }
}

function resolveAppBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\/[^/\s]+/i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured.replace(/\/+$/, '');
  }
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'http';
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host) && (proto === 'http' || proto === 'https')) {
    return `${proto}://${host}`;
  }
  return `http://localhost:${PORT}`;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const studentId = verifySessionToken(token);
  if (!studentId) {
    res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    return;
  }
  const student = findStudentById(studentId);
  if (!student) {
    res.status(401).json({ error: 'Account not found. Please log in again.' });
    return;
  }
  req.studentId = studentId;
  next();
}

function toPublicProfile(student: { id: string; fullName: string; email: string; createdAt: string }): StudentPublicProfile {
  return {
    id: student.id,
    fullName: student.fullName,
    email: student.email,
    createdAt: student.createdAt,
  };
}

function sanitizeDataUrl(dataUrl: unknown): string | undefined {
  if (typeof dataUrl !== 'string') {
    return undefined;
  }
  if (
    dataUrl.length <= 5_500_000 &&
    /^data:(image\/[a-z0-9.+-]+|application\/pdf);base64,/i.test(dataUrl)
  ) {
    return dataUrl;
  }
  return undefined;
}

function sanitizeVaultPayload(
  raw: unknown,
  existingVault?: DocumentVaultData
): DocumentVaultData | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const input = raw as DocumentVaultData;
  if (!input.documents || !input.metrics) {
    return null;
  }
  const sanitizedDocs = {} as DocumentVaultData['documents'];
  for (const entry of DOCUMENT_CATALOG) {
    const item = input.documents[entry.key];
    const prevDoc = existingVault?.documents?.[entry.key];
    const prevAttachments = prevDoc?.attachments || [];

    const incomingAttachments = Array.isArray(item?.attachments) ? item.attachments : [];
    const sanitizedAttachments = incomingAttachments
      .slice(0, entry.maxAttachments)
      .map((att, idx) => {
        const slotLabel =
          typeof att?.slotLabel === 'string' && att.slotLabel.trim()
            ? att.slotLabel.trim().slice(0, 80)
            : entry.attachmentLabels[idx] || `Attachment ${idx + 1}`;
        const fileName = typeof att?.fileName === 'string' ? att.fileName.slice(0, 140) : '';
        const fileMimeType =
          typeof att?.fileMimeType === 'string' ? att.fileMimeType.slice(0, 80) : '';
        const id =
          typeof att?.id === 'string' && att.id.trim()
            ? att.id.trim().slice(0, 80)
            : `${entry.key}_${idx + 1}`;

        let fileDataUrl = sanitizeDataUrl(att?.fileDataUrl);
        if (!fileDataUrl && att?.keepExistingFile) {
          const matchedPrev =
            prevAttachments.find((p) => p.id === id) ||
            prevAttachments.find((p) => p.slotLabel === slotLabel) ||
            prevAttachments[idx];
          if (matchedPrev?.fileDataUrl) {
            fileDataUrl = matchedPrev.fileDataUrl;
          } else if (idx === 0 && prevDoc?.fileDataUrl) {
            fileDataUrl = prevDoc.fileDataUrl;
          }
        }

        return {
          id,
          slotLabel,
          fileName,
          fileMimeType,
          fileDataUrl,
          uploadedAt:
            typeof att?.uploadedAt === 'string' && att.uploadedAt
              ? att.uploadedAt
              : new Date().toISOString(),
        };
      })
      .filter((att) => Boolean(att.fileName || att.fileDataUrl));

    let primaryDataUrl = sanitizeDataUrl(item?.fileDataUrl);
    if (!primaryDataUrl && sanitizedAttachments[0]?.fileDataUrl) {
      primaryDataUrl = sanitizedAttachments[0].fileDataUrl;
    } else if (
      !primaryDataUrl &&
      Boolean(item?.uploaded) &&
      prevDoc?.fileDataUrl &&
      item?.fileName === prevDoc.fileName
    ) {
      primaryDataUrl = prevDoc.fileDataUrl;
    }

    const combinedFileNames =
      sanitizedAttachments.length > 0
        ? sanitizedAttachments.map((a) => a.fileName).filter(Boolean).join(', ')
        : typeof item?.fileName === 'string'
          ? item.fileName.slice(0, 140)
          : '';

    const hasAttachments =
      sanitizedAttachments.length > 0 || Boolean(item?.uploaded && combinedFileNames);

    sanitizedDocs[entry.key] = {
      key: entry.key,
      label: entry.label,
      uploaded: hasAttachments,
      fileName: combinedFileNames.slice(0, 220),
      fileMimeType:
        sanitizedAttachments[0]?.fileMimeType ||
        (typeof item?.fileMimeType === 'string' ? item.fileMimeType.slice(0, 80) : ''),
      fileDataUrl: primaryDataUrl,
      attachments: sanitizedAttachments,
      referenceNumber:
        typeof item?.referenceNumber === 'string' ? item.referenceNumber.trim().slice(0, 80) : '',
      verifiedNote: typeof item?.verifiedNote === 'string' ? item.verifiedNote.trim().slice(0, 140) : '',
      updatedAt: typeof item?.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
    };
  }

  const m = input.metrics;
  return {
    documents: sanitizedDocs,
    metrics: {
      tenthPercent: m.tenthPercent === '' ? '' : Math.min(100, Math.max(0, Number(m.tenthPercent) || 0)),
      twelfthPercent:
        m.twelfthPercent === '' ? '' : Math.min(100, Math.max(0, Number(m.twelfthPercent) || 0)),
      stream: typeof m.stream === 'string' ? m.stream.slice(0, 80) : 'Science',
      category: ['General', 'OBC', 'SC', 'ST', 'EWS'].includes(m.category) ? m.category : 'General',
      annualFamilyIncome:
        m.annualFamilyIncome === '' ? '' : Math.max(0, Number(m.annualFamilyIncome) || 0),
      domicileState: typeof m.domicileState === 'string' ? m.domicileState.slice(0, 80) : 'Karnataka',
      rationCardType: ['BPL', 'APL', 'Antyodaya', 'None'].includes(m.rationCardType)
        ? m.rationCardType
        : 'None',
      annualTuitionFees: m.annualTuitionFees === '' ? '' : Math.max(0, Number(m.annualTuitionFees) || 0),
      aadhaarBankSeeded: Boolean(m.aadhaarBankSeeded),
      educationLevel: ['Class 11-12', 'Diploma', 'Undergraduate', 'Postgraduate'].includes(
        m.educationLevel
      )
        ? m.educationLevel
        : 'Undergraduate',
    },
    lastSavedAt: new Date().toISOString(),
  };
}

function toClientVault(vault: DocumentVaultData): DocumentVaultData {
  const docs = {} as DocumentVaultData['documents'];
  for (const entry of DOCUMENT_CATALOG) {
    const item = vault.documents?.[entry.key];
    const attachments = (item?.attachments || []).map((att) => ({
      id: att.id,
      slotLabel: att.slotLabel,
      fileName: att.fileName,
      fileMimeType: att.fileMimeType,
      keepExistingFile: Boolean(att.fileDataUrl || att.keepExistingFile),
      uploadedAt: att.uploadedAt,
    }));
    docs[entry.key] = {
      key: entry.key,
      label: entry.label,
      uploaded: Boolean(item?.uploaded || attachments.length > 0),
      fileName: item?.fileName || '',
      fileMimeType: item?.fileMimeType || '',
      attachments,
      referenceNumber: item?.referenceNumber || '',
      verifiedNote: item?.verifiedNote || '',
      updatedAt: item?.updatedAt || '',
    };
  }
  return {
    documents: docs,
    metrics: vault.metrics,
    lastSavedAt: vault.lastSavedAt,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const { fullName, email, password } = req.body as {
      fullName?: string;
      email?: string;
      password?: string;
    };

    if (!fullName || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid student email address.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    try {
      const student = createStudentAccount(fullName, email, password);
      const token = signSessionToken(student.id);
      res.status(201).json({
        token,
        student: toPublicProfile(student),
        vault: toClientVault(student.vault),
        history: student.history,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to register student.';
      if (message === 'EMAIL_LIMIT_REACHED') {
        res.status(409).json({
          error: `This email cannot be repeated more than ${MAX_EMAIL_REPETITIONS} times. Please sign in as an existing student.`,
        });
        return;
      }
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const student = authenticateStudent(email, password);
    if (!student) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signSessionToken(student.id);
    res.json({
      token,
      student: toPublicProfile(student),
      vault: toClientVault(student.vault),
      history: student.history,
    });
  });

  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid student email address.' });
      return;
    }

    if (getResetCountForEmail(rawEmail) >= MAX_EMAIL_REPETITIONS) {
      res.status(429).json({
        error: `Password reset cannot be sent more than ${MAX_EMAIL_REPETITIONS} times to the same email.`,
      });
      return;
    }

    if (!isSmtpConfigured()) {
      res.status(503).json({
        error:
          'Email delivery (SMTP) is not configured yet. Please add SMTP_HOST, SMTP_USER, and SMTP_PASS in Settings → Secrets to send password reset links.',
      });
      return;
    }

    const existingStudent = findStudentByEmail(rawEmail);
    if (!existingStudent) {
      res.json({
        message: 'If an account matches that email address, a password reset link has been sent.',
      });
      return;
    }

    let createdTokenHash: string | null = null;
    try {
      const { rawToken, tokenHash, student } = createPasswordResetToken(rawEmail);
      createdTokenHash = tokenHash;
      const baseUrl = resolveAppBaseUrl(req);
      const resetUrl = `${baseUrl}/?resetToken=${encodeURIComponent(rawToken)}`;

      await sendPasswordResetEmail({
        toEmail: student.email,
        studentName: student.fullName,
        resetUrl,
      });

      const usedCount = incrementResetCountForEmail(rawEmail);
      const remaining = Math.max(0, MAX_EMAIL_REPETITIONS - usedCount);
      res.json({
        message: `Password reset link sent to ${student.email}. Check your inbox (valid for 15 minutes; ${remaining} reset ${remaining === 1 ? 'request' : 'requests'} remaining for this email).`,
      });
    } catch (err) {
      if (createdTokenHash) {
        revokePasswordResetToken(createdTokenHash);
      }
      const message = err instanceof Error ? err.message : '';
      if (message === 'RESET_LIMIT_REACHED') {
        res.status(429).json({
          error: `Password reset cannot be sent more than ${MAX_EMAIL_REPETITIONS} times to the same email.`,
        });
        return;
      }
      console.error('Forgot password email error:', err);
      res.status(502).json({
        error: 'Unable to send the password reset email right now. Please verify your SMTP settings and try again.',
      });
    }
  });

  app.get('/api/auth/reset-password/verify', (req: Request, res: Response) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      res.status(400).json({ valid: false, error: 'Invalid password reset link.' });
      return;
    }
    const status = verifyPasswordResetToken(token);
    if (!status.valid) {
      res.status(400).json({ valid: false, error: 'This password reset link is invalid or has expired.' });
      return;
    }
    res.json(status);
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      res.status(400).json({ error: 'Invalid password reset token.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long.' });
      return;
    }

    try {
      const updated = consumePasswordResetToken(token, newPassword);
      res.json({
        message: `Password updated for ${updated.email}. You can now sign in with your new password.`,
      });
    } catch {
      res.status(400).json({
        error: 'This password reset link is invalid or has expired. Please request a new reset link.',
      });
    }
  });

  app.get('/api/vault', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const student = findStudentById(req.studentId!);
    if (!student) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    res.json({
      student: toPublicProfile(student),
      vault: toClientVault(student.vault),
      history: student.history,
    });
  });

  app.post('/api/vault', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const student = findStudentById(req.studentId!);
    if (!student) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }
    const sanitized = sanitizeVaultPayload(req.body?.vault, student.vault);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid document vault payload.' });
      return;
    }
    const saved = saveStudentVault(req.studentId!, sanitized);
    res.json({ vault: toClientVault(saved) });
  });

  app.post('/api/evaluate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const queryInput = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!queryInput || queryInput.length < 3 || queryInput.length > 500) {
      res.status(400).json({
        error: 'Please enter a scholarship name or official URL (between 3 and 500 characters).',
      });
      return;
    }

    const student = findStudentById(req.studentId!);
    if (!student) {
      res.status(404).json({ error: 'Student account not found.' });
      return;
    }

    const incomingVault = req.body?.vault
      ? sanitizeVaultPayload(req.body.vault, student.vault)
      : null;
    const vaultToUse = incomingVault ? saveStudentVault(student.id, incomingVault) : student.vault;

    try {
      const result = await searchAndEvaluateScholarship(queryInput, vaultToUse);
      const history = appendEvaluationHistory(student.id, result);
      res.json({ result, history, vault: toClientVault(vaultToUse) });
    } catch (err) {
      console.error('Scholarship evaluation error:', err);
      const status = err instanceof EvaluationServiceError ? err.statusCode : 502;
      const msg = err instanceof Error ? err.message : 'Unable to evaluate scholarship right now.';
      res.status(status).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Academic Scholarship Eligibility Evaluator running on http://localhost:${PORT}`);
  });
}

startServer();

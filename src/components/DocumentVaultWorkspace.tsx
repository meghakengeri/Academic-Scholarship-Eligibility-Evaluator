import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  FileUp,
  Loader2,
  Save,
  Trash2,
} from 'lucide-react';
import {
  DOCUMENT_CATALOG,
  type DocumentAttachment,
  type DocumentKey,
  type DocumentVaultData,
  type EducationLevel,
  type RationCardType,
  type StudentCategory,
  type StudentPublicProfile,
} from '../types/scholarship';

interface DocumentVaultWorkspaceProps {
  student: StudentPublicProfile;
  token: string;
  vault: DocumentVaultData;
  onVaultChange: (updated: DocumentVaultData) => void;
  onProceedToSearch: () => void;
}

const MAX_PDF_BYTES = 4 * 1024 * 1024;
const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  // Skip canvas compression for already-small images under 160 KB
  if (file.size <= 160 * 1024) {
    return { dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1280;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        if (compressed.length < rawDataUrl.length) {
          resolve({ dataUrl: compressed, mimeType: 'image/jpeg' });
        } else {
          resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
        }
      } catch {
        resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
      }
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg' });
    img.src = rawDataUrl;
  });
}

async function prepareAttachmentPayload(
  file: File
): Promise<{ dataUrl: string; mimeType: string }> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|jfif)$/i.test(file.name);

  if (!isPdf && !isImage) {
    throw new Error('Please upload a PDF or image file (JPG, PNG, WEBP).');
  }
  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error('PDF file must be under 4 MB.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    return { dataUrl, mimeType: 'application/pdf' };
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Image file must be under 12 MB.');
  }
  return compressImageFile(file);
}

export const DocumentVaultWorkspace: React.FC<DocumentVaultWorkspaceProps> = ({
  student,
  token,
  vault,
  onVaultChange,
  onProceedToSearch,
}) => {
  const [savingVault, setSavingVault] = useState(false);
  const [continuingToSearch, setContinuingToSearch] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cardErrors, setCardErrors] = useState<Partial<Record<DocumentKey, string>>>({});
  const [processingSlot, setProcessingSlot] = useState<string | null>(null);

  const requiredCatalog = DOCUMENT_CATALOG.filter((entry) => !entry.optional);
  const getDocAttachments = (key: DocumentKey): DocumentAttachment[] => {
    const doc = vault.documents[key];
    if (doc?.attachments && doc.attachments.length > 0) {
      return doc.attachments;
    }
    if (doc?.uploaded && doc.fileName) {
      const entry = DOCUMENT_CATALOG.find((item) => item.key === key);
      return [
        {
          id: `${key}_1`,
          slotLabel: entry?.attachmentLabels[0] || 'Attachment 1',
          fileName: doc.fileName,
          fileMimeType: doc.fileMimeType || 'application/octet-stream',
          fileDataUrl: doc.fileDataUrl,
          keepExistingFile: !doc.fileDataUrl && Boolean(doc.uploaded),
          uploadedAt: doc.updatedAt || new Date().toISOString(),
        },
      ];
    }
    return [];
  };

  const isDocProvided = (key: DocumentKey): boolean => {
    const doc = vault.documents[key];
    const atts = getDocAttachments(key);
    return Boolean(doc?.uploaded || atts.length > 0 || doc?.referenceNumber?.trim());
  };

  const requiredUploadedCount = requiredCatalog.filter((entry) => isDocProvided(entry.key)).length;
  const totalUploadedCount = DOCUMENT_CATALOG.filter((entry) => isDocProvided(entry.key)).length;

  const updateMetric = <K extends keyof DocumentVaultData['metrics']>(
    field: K,
    value: DocumentVaultData['metrics'][K]
  ) => {
    onVaultChange({
      ...vault,
      metrics: {
        ...vault.metrics,
        [field]: value,
      },
    });
    setIsDirty(true);
    setSaveMessage(null);
  };

  const updateDocumentField = (
    key: DocumentKey,
    patch: Partial<DocumentVaultData['documents'][DocumentKey]>
  ) => {
    const meta = DOCUMENT_CATALOG.find((item) => item.key === key);
    const existing = vault.documents[key] ?? {
      key,
      label: meta?.label ?? key,
      uploaded: false,
      fileName: '',
      fileMimeType: '',
      attachments: [],
      referenceNumber: '',
      verifiedNote: '',
      updatedAt: '',
    };
    onVaultChange({
      ...vault,
      documents: {
        ...vault.documents,
        [key]: {
          ...existing,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      },
    });
    setIsDirty(true);
    setSaveMessage(null);
  };

  const handleSlotFileUpload = async (
    key: DocumentKey,
    slotIndex: number,
    slotLabel: string,
    file: File | null
  ) => {
    if (!file) return;
    const slotKey = `${key}_${slotIndex}`;
    setProcessingSlot(slotKey);
    setCardErrors((prev) => ({ ...prev, [key]: undefined }));
    setErrorMessage(null);

    try {
      const prepared = await prepareAttachmentPayload(file);
      const entry = DOCUMENT_CATALOG.find((item) => item.key === key);
      const maxSlots = entry?.maxAttachments || 1;
      const currentAttachments = [...getDocAttachments(key)];
      const slotId = `${key}_${slotIndex + 1}`;

      const nextAttachment: DocumentAttachment = {
        id: slotId,
        slotLabel,
        fileName: file.name,
        fileMimeType: prepared.mimeType,
        fileDataUrl: prepared.dataUrl,
        keepExistingFile: false,
        uploadedAt: new Date().toISOString(),
      };

      const existingIdx = currentAttachments.findIndex(
        (a) => a.id === slotId || a.slotLabel === slotLabel
      );
      if (existingIdx >= 0) {
        currentAttachments[existingIdx] = nextAttachment;
      } else if (slotIndex < currentAttachments.length) {
        currentAttachments[slotIndex] = nextAttachment;
      } else {
        currentAttachments.push(nextAttachment);
      }

      const trimmed = currentAttachments.slice(0, maxSlots);
      const combinedNames = trimmed.map((a) => a.fileName).filter(Boolean).join(', ');

      updateDocumentField(key, {
        uploaded: trimmed.length > 0,
        fileName: combinedNames,
        fileMimeType: trimmed[0]?.fileMimeType || prepared.mimeType,
        fileDataUrl: trimmed[0]?.fileDataUrl,
        attachments: trimmed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to attach this file.';
      setCardErrors((prev) => ({ ...prev, [key]: msg }));
    } finally {
      setProcessingSlot(null);
    }
  };

  const handleRemoveSlot = (key: DocumentKey, slotIndex: number, slotLabel: string) => {
    const slotId = `${key}_${slotIndex + 1}`;
    const currentAttachments = getDocAttachments(key);
    const remaining = currentAttachments.filter(
      (att, idx) => !(att.id === slotId || att.slotLabel === slotLabel || idx === slotIndex)
    );
    const combinedNames = remaining.map((a) => a.fileName).filter(Boolean).join(', ');

    updateDocumentField(key, {
      uploaded: remaining.length > 0,
      fileName: combinedNames,
      fileMimeType: remaining[0]?.fileMimeType || '',
      fileDataUrl: remaining[0]?.fileDataUrl,
      attachments: remaining,
    });
    setCardErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleLoadSampleProfile = (variant: 'qualifying' | 'incomplete') => {
    setErrorMessage(null);
    setCardErrors({});
    setSaveMessage(null);
    const nextDocs = { ...vault.documents };
    const now = new Date().toISOString();

    if (variant === 'qualifying') {
      const sampleRefs: Record<DocumentKey, { ref: string; files: string[] }> = {
        marks_10th: { ref: '2022SSLC90418', files: ['10th_marks_card_scan.pdf'] },
        marks_12th: { ref: '2024PUC482109', files: ['12th_marks_card_scan.pdf'] },
        aadhar_card: {
          ref: 'XXXX-XXXX-4821',
          files: ['aadhar_front.jpg', 'aadhar_back.jpg'],
        },
        order_copy: { ref: 'KEA-ORD-2024-7712', files: ['admission_order_copy.pdf'] },
        bank_passbook: {
          ref: 'A/C ..7741 · SBIN0001234',
          files: ['bank_passbook_front.jpg', 'bank_passbook_dbt_page.jpg'],
        },
        photo_copy: { ref: 'Passport-Photo-2026', files: ['student_passport_photo.jpg'] },
        signature: { ref: 'Student-Signature-2026', files: ['student_signature.png'] },
        fees_receipt: { ref: 'FEE-2026-0842', files: ['tuition_fees_receipt.pdf'] },
        caste_income: { ref: 'RD0038123456789', files: ['caste_income_certificate.pdf'] },
      };
      for (const entry of DOCUMENT_CATALOG) {
        const files = sampleRefs[entry.key].files;
        const attachments: DocumentAttachment[] = files.map((fileName, idx) => ({
          id: `${entry.key}_${idx + 1}`,
          slotLabel: entry.attachmentLabels[idx] || `Attachment ${idx + 1}`,
          fileName,
          fileMimeType: fileName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
          uploadedAt: now,
        }));
        nextDocs[entry.key] = {
          ...nextDocs[entry.key],
          key: entry.key,
          label: entry.label,
          uploaded: true,
          fileName: files.join(', '),
          fileMimeType: attachments[0].fileMimeType,
          attachments,
          referenceNumber: sampleRefs[entry.key].ref,
          verifiedNote: '',
          updatedAt: now,
        };
      }
      onVaultChange({
        documents: nextDocs,
        metrics: {
          tenthPercent: 89.4,
          twelfthPercent: 86.2,
          stream: 'Science (PCM)',
          category: 'OBC',
          annualFamilyIncome: 145000,
          domicileState: 'Karnataka',
          rationCardType: 'BPL',
          annualTuitionFees: 48500,
          aadhaarBankSeeded: true,
          educationLevel: 'Undergraduate',
        },
        lastSavedAt: vault.lastSavedAt,
      });
    } else {
      for (const entry of DOCUMENT_CATALOG) {
        const keep = entry.key === 'marks_10th' || entry.key === 'aadhar_card';
        const fileName = keep ? `${entry.key}_scan.pdf` : '';
        nextDocs[entry.key] = {
          ...nextDocs[entry.key],
          key: entry.key,
          label: entry.label,
          uploaded: keep,
          fileName,
          fileMimeType: keep ? 'application/pdf' : '',
          fileDataUrl: undefined,
          attachments: keep
            ? [
                {
                  id: `${entry.key}_1`,
                  slotLabel: entry.attachmentLabels[0] || 'Attachment 1',
                  fileName,
                  fileMimeType: 'application/pdf',
                  uploadedAt: now,
                },
              ]
            : [],
          referenceNumber: keep ? 'VERIFIED-001' : '',
          verifiedNote: '',
          updatedAt: now,
        };
      }
      onVaultChange({
        documents: nextDocs,
        metrics: {
          tenthPercent: 54.0,
          twelfthPercent: 51.5,
          stream: 'Commerce',
          category: 'General',
          annualFamilyIncome: 950000,
          domicileState: 'Karnataka',
          rationCardType: 'APL',
          annualTuitionFees: 45000,
          aadhaarBankSeeded: false,
          educationLevel: 'Undergraduate',
        },
        lastSavedAt: vault.lastSavedAt,
      });
    }
    setIsDirty(true);
  };

  const persistVault = async (): Promise<boolean> => {
    setErrorMessage(null);
    setSaveMessage(null);
    try {
      const res = await fetch('/api/vault', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ vault }),
      });
      const text = await res.text();
      let data: { vault?: DocumentVaultData; error?: string } = {};
      try {
        data = JSON.parse(text);
      } catch {
        setErrorMessage('Unexpected server response while saving vault.');
        return false;
      }
      if (!res.ok || !data.vault) {
        setErrorMessage(data.error || 'Could not save document vault.');
        return false;
      }
      onVaultChange(data.vault);
      setIsDirty(false);
      return true;
    } catch {
      setErrorMessage('Network error while saving vault.');
      return false;
    }
  };

  const handleSaveVault = async () => {
    setSavingVault(true);
    try {
      const ok = await persistVault();
      if (ok) {
        setSaveMessage('All documents and student details saved in your centralized vault.');
      }
    } finally {
      setSavingVault(false);
    }
  };

  const handleSaveAndContinue = async () => {
    // Instant navigation if vault is already saved with zero unsaved edits
    if (!isDirty && vault.lastSavedAt) {
      onProceedToSearch();
      return;
    }
    setContinuingToSearch(true);
    try {
      const ok = await persistVault();
      if (ok) {
        onProceedToSearch();
      }
    } finally {
      setContinuingToSearch(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-6 py-8 lg:py-10 space-y-8">
      {/* Header Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Step 1 of 2 · Logged in as {student.fullName} · {student.email}
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-slate-900 sm:text-3xl">
              Student Document Vault
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Upload your required documents and academic details in one place, then proceed to the
              scholarship link search page.
            </p>
          </div>
          <div className="flex flex-col items-start md:items-end gap-2">
            <div className="text-xs font-mono text-slate-600 tabular-nums">
              Required Ready: {requiredUploadedCount} / {requiredCatalog.length} · Total Saved:{' '}
              {totalUploadedCount} / {DOCUMENT_CATALOG.length}
            </div>
            <button
              type="button"
              onClick={handleSaveAndContinue}
              disabled={continuingToSearch || savingVault}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {continuingToSearch ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving Vault...</span>
                </>
              ) : (
                <>
                  <span>
                    {!isDirty && vault.lastSavedAt
                      ? 'Go to Scholarship Search'
                      : 'Save & Go to Scholarship Search'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {errorMessage}
          </div>
        )}
        {saveMessage && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            {saveMessage}
          </div>
        )}
      </section>

      {/* Centralized Academic Profile & Document Vault Controls */}
      <section className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Academic Details &amp; Document Uploads
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Aadhar Card and Bank Passbook accept up to 2 attachments each. Order Copy and Fees
              Receipt are optional supporting uploads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleLoadSampleProfile('qualifying')}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              Fill Qualifying Sample
            </button>
            <button
              type="button"
              onClick={() => handleLoadSampleProfile('incomplete')}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              Fill Non-Eligible Sample
            </button>
            <button
              type="button"
              onClick={handleSaveVault}
              disabled={savingVault || continuingToSearch}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {savingVault ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{savingVault ? 'Saving...' : 'Save All Documents'}</span>
            </button>
          </div>
        </div>

        {/* Academic & Socio-Economic Data */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="text-sm font-semibold text-slate-900">
            Academic &amp; Household Details (Used for Requirement Matching)
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">10th Marks (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={vault.metrics.tenthPercent}
                onChange={(e) =>
                  updateMetric('tenthPercent', e.target.value === '' ? '' : Number(e.target.value))
                }
                placeholder="e.g. 88.5"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">12th Marks (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={vault.metrics.twelfthPercent}
                onChange={(e) =>
                  updateMetric('twelfthPercent', e.target.value === '' ? '' : Number(e.target.value))
                }
                placeholder="e.g. 84.0"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">Caste / Category</label>
              <select
                value={vault.metrics.category}
                onChange={(e) => updateMetric('category', e.target.value as StudentCategory)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                <option value="General">General</option>
                <option value="OBC">OBC</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
                <option value="EWS">EWS</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Annual Family Income (₹)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={vault.metrics.annualFamilyIncome}
                onChange={(e) =>
                  updateMetric(
                    'annualFamilyIncome',
                    e.target.value === '' ? '' : Number(e.target.value)
                  )
                }
                placeholder="e.g. 150000"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">Education Level</label>
              <select
                value={vault.metrics.educationLevel}
                onChange={(e) => updateMetric('educationLevel', e.target.value as EducationLevel)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                <option value="Class 11-12">Class 11-12</option>
                <option value="Diploma">Diploma</option>
                <option value="Undergraduate">Undergraduate</option>
                <option value="Postgraduate">Postgraduate</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">Domicile State</label>
              <input
                type="text"
                value={vault.metrics.domicileState}
                onChange={(e) => updateMetric('domicileState', e.target.value)}
                placeholder="e.g. Karnataka"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">Ration Card Type</label>
              <select
                value={vault.metrics.rationCardType}
                onChange={(e) => updateMetric('rationCardType', e.target.value as RationCardType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              >
                <option value="BPL">BPL</option>
                <option value="Antyodaya">Antyodaya</option>
                <option value="APL">APL</option>
                <option value="None">None</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Annual Tuition Fees (₹)
              </label>
              <input
                type="number"
                min="0"
                value={vault.metrics.annualTuitionFees}
                onChange={(e) =>
                  updateMetric(
                    'annualTuitionFees',
                    e.target.value === '' ? '' : Number(e.target.value)
                  )
                }
                placeholder="e.g. 48000"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2.5 border-t border-slate-100 pt-4">
            <input
              id="aadhaar-seeded"
              type="checkbox"
              checked={vault.metrics.aadhaarBankSeeded}
              onChange={(e) => updateMetric('aadhaarBankSeeded', e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-800 focus:ring-blue-700"
            />
            <label htmlFor="aadhaar-seeded" className="text-xs font-medium text-slate-700">
              Bank Passbook account is Aadhaar-seeded for Direct Benefit Transfer (DBT)
            </label>
          </div>
        </div>

        {/* Document Upload & Reference Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {DOCUMENT_CATALOG.map((entry, idx) => {
            const doc = vault.documents[entry.key];
            const attachments = getDocAttachments(entry.key);
            const isProvided = isDocProvided(entry.key);
            const cardError = cardErrors[entry.key];

            return (
              <div
                key={entry.key}
                className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={entry.optional ? 'text-slate-500' : 'font-medium text-blue-800'}>
                        {entry.optional ? 'Optional' : 'Required'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={isProvided ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
                        {isProvided
                          ? attachments.length > 0
                            ? `${attachments.length}/${entry.maxAttachments} Attached`
                            : 'Saved in Vault'
                          : 'Pending'}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">{entry.label}</h3>
                    <p className="mt-0.5 text-xs text-slate-600">{entry.description}</p>
                  </div>

                  {isProvided && (
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">
                      {entry.referenceLabel}
                    </label>
                    <input
                      type="text"
                      value={doc?.referenceNumber || ''}
                      onChange={(e) =>
                        updateDocumentField(entry.key, {
                          referenceNumber: e.target.value,
                        })
                      }
                      placeholder={entry.referencePlaceholder}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-3 ${
                      entry.maxAttachments === 2 ? 'sm:grid-cols-2' : ''
                    }`}
                  >
                    {entry.attachmentLabels.map((slotLabel, slotIndex) => {
                      const slotId = `${entry.key}_${slotIndex + 1}`;
                      const slotAttachment =
                        attachments.find((a) => a.id === slotId || a.slotLabel === slotLabel) ||
                        attachments[slotIndex];
                      const isProcessingThis = processingSlot === `${entry.key}_${slotIndex}`;

                      return (
                        <div key={slotId}>
                          <label className="block text-xs font-medium text-slate-600">
                            {slotLabel}
                          </label>
                          <div className="mt-1 flex items-center gap-2">
                            <label className="flex flex-1 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50 cursor-pointer">
                              {isProcessingThis ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-800" />
                              ) : (
                                <FileUp className="h-3.5 w-3.5 shrink-0 text-blue-800" />
                              )}
                              <span className="truncate">
                                {isProcessingThis
                                  ? 'Preparing...'
                                  : slotAttachment?.fileName
                                    ? slotAttachment.fileName
                                    : 'Attach file'}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,image/*"
                                onChange={(e) => {
                                  const picked = e.target.files?.[0] || null;
                                  e.target.value = '';
                                  void handleSlotFileUpload(entry.key, slotIndex, slotLabel, picked);
                                }}
                                className="sr-only"
                              />
                            </label>
                            {slotAttachment && (
                              <button
                                type="button"
                                aria-label={`Remove ${slotLabel} from ${entry.label}`}
                                onClick={() => handleRemoveSlot(entry.key, slotIndex, slotLabel)}
                                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {cardError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {cardError}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Next-Step Footer CTA */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Finished uploading your documents?
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Save your vault and open the Scholarship Search page to paste a scholarship name or
              official link.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSaveVault}
              disabled={savingVault || continuingToSearch}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Vault Only</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAndContinue}
              disabled={continuingToSearch || savingVault}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {continuingToSearch ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving &amp; Opening Search...</span>
                </>
              ) : (
                <>
                  <span>
                    {!isDirty && vault.lastSavedAt
                      ? 'Next: Search Scholarship Link'
                      : 'Save & Search Scholarship Link'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
};

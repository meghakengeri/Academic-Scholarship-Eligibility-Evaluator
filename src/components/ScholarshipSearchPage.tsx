import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileWarning,
  Loader2,
  Lock,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  DOCUMENT_CATALOG,
  type DocumentVaultData,
  type ScholarshipEvaluationResult,
  type StudentPublicProfile,
} from '../types/scholarship';

interface ScholarshipSearchPageProps {
  student: StudentPublicProfile;
  token: string;
  vault: DocumentVaultData;
  history: ScholarshipEvaluationResult[];
  evaluating: boolean;
  onEvaluatingChange: (busy: boolean) => void;
  onVaultChange: (updated: DocumentVaultData) => void;
  onBackToVault: () => void;
  onEvaluationComplete: (
    result: ScholarshipEvaluationResult,
    history: ScholarshipEvaluationResult[]
  ) => void;
  onSelectHistory: (item: ScholarshipEvaluationResult) => void;
}

const SAMPLE_SCHOLARSHIPS = [
  'NSP Post Matric Scholarship Scheme',
  'PM Yasasvi Central Sector Scholarship',
  'Vidyasiri Food and Accommodation Scholarship Karnataka',
  'https://scholarships.gov.in',
];

export const ScholarshipSearchPage: React.FC<ScholarshipSearchPageProps> = ({
  student,
  token,
  vault,
  history,
  evaluating,
  onEvaluatingChange,
  onVaultChange,
  onBackToVault,
  onEvaluationComplete,
  onSelectHistory,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requiredCatalog = DOCUMENT_CATALOG.filter((entry) => !entry.optional);
  const isDocReady = (key: (typeof DOCUMENT_CATALOG)[number]['key']) => {
    const doc = vault.documents[key];
    return Boolean(
      doc?.uploaded || (doc?.attachments && doc.attachments.length > 0) || doc?.referenceNumber?.trim()
    );
  };
  const requiredUploadedCount = requiredCatalog.filter((entry) => isDocReady(entry.key)).length;
  const totalUploadedCount = DOCUMENT_CATALOG.filter((entry) => isDocReady(entry.key)).length;

  const handleEvaluateScholarship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (evaluating) return;
    if (!searchQuery.trim()) {
      setErrorMessage('Please paste a scholarship name or official link first.');
      return;
    }

    onEvaluatingChange(true);
    setErrorMessage(null);

    try {
      const executeAttempt = async () => {
        const res = await fetch('/api/evaluate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ query: searchQuery.trim() }),
        });

        const rawText = await res.text();
        let data: {
          result?: ScholarshipEvaluationResult;
          history?: ScholarshipEvaluationResult[];
          vault?: DocumentVaultData;
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawText);
        } catch {
          data = {};
        }
        return { res, data };
      };

      let { res, data } = await executeAttempt();
      if (res.status === 503) {
        await new Promise((resolve) => setTimeout(resolve, 1800));
        ({ res, data } = await executeAttempt());
      }

      if (!res.ok || !data.result) {
        setErrorMessage(data.error || 'Unable to complete scholarship search. Please try again.');
        return;
      }
      if (data.vault) {
        onVaultChange(data.vault);
      }
      onEvaluationComplete(data.result, data.history || []);
    } catch {
      setErrorMessage('Network error while searching for scholarship criteria.');
    } finally {
      onEvaluatingChange(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 lg:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToVault}
          disabled={evaluating}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Document Vault</span>
        </button>

        <span className="font-mono text-xs text-slate-500 tabular-nums">
          Step 2 of 2 · Required Ready: {requiredUploadedCount} / {requiredCatalog.length} · Total
          Saved: {totalUploadedCount} / {DOCUMENT_CATALOG.length}
        </span>
      </div>

      {/* Dedicated Scholarship Search Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <p className="text-xs font-medium text-slate-500">
          Student: {student.fullName} · {student.email}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-slate-900 sm:text-3xl">
          Search Scholarship Link &amp; Check Eligibility
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          Paste any scholarship name or official scholarship URL below. Google Search will extract
          its requirements and match them against the documents saved in your vault.
        </p>

        <form onSubmit={handleEvaluateScholarship} className="mt-6">
          <label htmlFor="scholarship-search" className="block text-xs font-semibold text-slate-700">
            Paste Scholarship Name or Official Website Link
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="scholarship-search"
                type="text"
                value={searchQuery}
                readOnly={evaluating}
                disabled={evaluating}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. NSP Post Matric Scholarship or https://scholarships.gov.in"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 py-3.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
              />
            </div>
            <button
              type="submit"
              disabled={evaluating}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-800 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              {evaluating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Evaluating Scholarship...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Search Google &amp; Evaluate</span>
                </>
              )}
            </button>
          </div>
        </form>

        {evaluating && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900"
          >
            <Lock className="h-3.5 w-3.5 shrink-0 text-blue-800" />
            <span>
              Scholarship evaluation is in progress. Input and navigation options are locked until
              processing finishes.
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 mr-1">Try examples:</span>
          {SAMPLE_SCHOLARSHIPS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={evaluating}
              onClick={() => setSearchQuery(sample)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              {sample}
            </button>
          ))}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {errorMessage}
          </div>
        )}
      </section>

      {/* Vault Readiness Summary Before Matching */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Saved Document Vault Summary
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              These saved documents and academic details will be matched against the scholarship.
            </p>
          </div>
          <button
            type="button"
            disabled={evaluating}
            onClick={onBackToVault}
            className="text-xs font-semibold text-blue-800 hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer self-start sm:self-auto"
          >
            Edit Uploaded Documents
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 border-b border-slate-100 pb-5 sm:grid-cols-4">
          <div>
            <p className="text-[11px] font-medium text-slate-500">10th / 12th Marks</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {vault.metrics.tenthPercent !== '' ? `${vault.metrics.tenthPercent}%` : '—'} /{' '}
              {vault.metrics.twelfthPercent !== '' ? `${vault.metrics.twelfthPercent}%` : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Category</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{vault.metrics.category}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Annual Family Income</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {vault.metrics.annualFamilyIncome !== ''
                ? `₹${Number(vault.metrics.annualFamilyIncome).toLocaleString('en-IN')}`
                : 'Not entered'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Domicile &amp; Level</p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">
              {vault.metrics.domicileState || '—'} · {vault.metrics.educationLevel}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {DOCUMENT_CATALOG.map((entry) => {
            const doc = vault.documents[entry.key];
            const attachmentCount = doc?.attachments?.length || (doc?.uploaded ? 1 : 0);
            const isProvided = isDocReady(entry.key);
            return (
              <div
                key={entry.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">{entry.label}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {entry.optional ? 'Optional' : 'Required'} ·{' '}
                    {isProvided
                      ? attachmentCount > 1
                        ? `${attachmentCount} files saved`
                        : doc.fileName || doc.referenceNumber || 'Saved'
                      : 'Pending'}
                  </p>
                </div>
                {isProvided ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                ) : entry.optional ? (
                  <span className="text-xs text-slate-400 shrink-0">—</span>
                ) : (
                  <FileWarning className="h-4 w-4 shrink-0 text-amber-600" />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Previous Evaluations */}
      {history.length > 0 && (
        <section className="border-t border-slate-200 pt-6">
          <h3 className="text-sm font-semibold text-slate-900">Recent Scholarship Checks</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={evaluating}
                onClick={() => onSelectHistory(item)}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {item.scholarshipName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.eligible ? 'Eligible' : 'Not Eligible'} ·{' '}
                    {new Date(item.evaluatedAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="text-2xl shrink-0" aria-hidden="true">
                  {item.emoji}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};

import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileWarning,
  XCircle,
} from 'lucide-react';
import type { ScholarshipEvaluationResult } from '../types/scholarship';

interface EligibilityResultPageProps {
  result: ScholarshipEvaluationResult;
  history: ScholarshipEvaluationResult[];
  onBackToSearch: () => void;
  onBackToVault: () => void;
  onSelectHistory: (item: ScholarshipEvaluationResult) => void;
}

export const EligibilityResultPage: React.FC<EligibilityResultPageProps> = ({
  result,
  history,
  onBackToSearch,
  onBackToVault,
  onSelectHistory,
}) => {
  const isEligible = result.eligible;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 lg:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToSearch}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Search Another Scholarship</span>
          </button>
          <button
            type="button"
            onClick={onBackToVault}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
          >
            <span>Edit Document Vault</span>
          </button>
        </div>

        <span className="font-mono text-xs text-slate-500 tabular-nums">
          Evaluated {new Date(result.evaluatedAt).toLocaleString()}
        </span>
      </div>

      {/* Verdict Card with Happy 😊 or Sad 😔 Emoji */}
      <section
        className={`rounded-2xl border p-8 sm:p-10 text-center shadow-sm ${
          isEligible
            ? 'border-emerald-200 bg-emerald-50/40'
            : 'border-red-200 bg-red-50/40'
        }`}
      >
        <div
          role="img"
          aria-label={isEligible ? 'Happy emoji — Eligible' : 'Sad emoji — Not Eligible'}
          className="mx-auto flex h-28 w-28 items-center justify-center rounded-full border border-slate-200 bg-white text-7xl shadow-xs select-none"
        >
          {isEligible ? '😊' : '😔'}
        </div>

        <p
          className={`mt-5 text-xs font-semibold tracking-wide ${
            isEligible ? 'text-emerald-800' : 'text-red-800'
          }`}
        >
          {isEligible ? 'ELIGIBLE FOR SCHOLARSHIP' : 'NOT ELIGIBLE FOR SCHOLARSHIP'}
        </p>

        <h1 className="mt-2 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">
          {result.scholarshipName}
        </h1>
        <p className="mt-1 text-sm font-medium text-slate-600">{result.provider}</p>

        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-700">
          {result.summary}
        </p>
      </section>

      {/* Requirement vs Student Vault Comparison Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Requirement-by-Requirement Evaluation
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Criteria extracted from Google Search matched against your saved vault records.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-6 py-3">Criterion</th>
                <th className="px-6 py-3">Scholarship Requirement</th>
                <th className="px-6 py-3">Your Vault Value</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.criteriaChecks.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-medium text-slate-900">{row.label}</td>
                  <td className="px-6 py-3.5 font-mono text-xs text-slate-700 tabular-nums">
                    {row.required}
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs text-slate-900 tabular-nums">
                    {row.studentValue}
                  </td>
                  <td className="px-6 py-3.5">
                    {row.status === 'met' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Met
                      </span>
                    )}
                    {row.status === 'unmet' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                        <XCircle className="h-4 w-4" />
                        Not Met
                      </span>
                    )}
                    {row.status === 'missing' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                        <FileWarning className="h-4 w-4" />
                        Missing
                      </span>
                    )}
                    {row.status === 'info' && (
                      <span className="text-xs font-medium text-slate-500">Recorded</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 10-Document Matching Matrix + Additional Conditions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Document Vault Matching
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Checks every document stored in your vault against the scholarship&apos;s document list.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {result.documentChecks.map((doc) => {
              const missingRequired = doc.requiredByScholarship && !doc.providedByStudent;
              return (
                <div
                  key={doc.key}
                  className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 ${
                    missingRequired
                      ? 'border-red-200 bg-red-50/50'
                      : doc.requiredByScholarship
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{doc.label}</p>
                    <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                      {doc.providedByStudent
                        ? doc.referenceNumber || doc.fileName || 'Uploaded'
                        : 'Not uploaded'}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {doc.optional || doc.key === 'order_copy' || doc.key === 'fees_receipt'
                        ? 'Optional document'
                        : doc.requiredByScholarship
                          ? 'Required by scholarship'
                          : 'Supporting document'}
                    </p>
                  </div>
                  <div className="shrink-0">
                    {doc.providedByStudent ? (
                      <FileCheck2 className="h-5 w-5 text-emerald-700" />
                    ) : missingRequired ? (
                      <XCircle className="h-5 w-5 text-red-700" />
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="lg:col-span-4 space-y-6">
          {/* Special Conditions */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-900">Additional Conditions</h3>
            {result.extractedRequirements.otherConditions.length > 0 ? (
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 list-disc pl-4">
                {result.extractedRequirements.otherConditions.map((cond, idx) => (
                  <li key={idx}>{cond}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                No extra special conditions returned for this scheme.
              </p>
            )}
          </section>

          {/* Verified Google Search Sources */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-900">Google Search Sources</h3>
            {result.sources.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {result.sources.map((src) => (
                  <li key={src.uri}>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1.5 text-xs font-medium text-blue-800 hover:underline break-all"
                    >
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{src.title}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Query evaluated: {result.queryInput}
              </p>
            )}
          </section>
        </aside>
      </div>

      {/* Previous Evaluations History */}
      {history.length > 1 && (
        <section className="border-t border-slate-200 pt-6">
          <h3 className="text-sm font-semibold text-slate-900">Recent Scholarship Checks</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectHistory(item)}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  item.id === result.id
                    ? 'border-blue-700 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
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

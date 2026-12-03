import React from 'react';
import type { StudentPublicProfile } from '../types/scholarship';

export type AppView = 'front' | 'vault' | 'search' | 'result';

interface TopNavProps {
  student: StudentPublicProfile | null;
  activeView: AppView;
  hasResult: boolean;
  locked?: boolean;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  student,
  activeView,
  hasResult,
  locked = false,
  onNavigate,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
        <button
          type="button"
          disabled={locked}
          onClick={() => onNavigate(student ? 'vault' : 'front')}
          className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
        >
          ScholarVerify
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          {!student ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('front')}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-slate-900 ${
                  activeView === 'front'
                    ? 'text-slate-900 underline underline-offset-8 decoration-blue-700 decoration-2'
                    : ''
                }`}
              >
                Student Portal
              </button>
              <a
                href="#required-documents"
                onClick={(e) => {
                  if (activeView !== 'front') {
                    e.preventDefault();
                    onNavigate('front');
                  }
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
              >
                Document Checklist
              </a>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={locked}
                onClick={() => onNavigate('vault')}
                className={`whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors hover:text-slate-900 ${
                  activeView === 'vault'
                    ? 'text-slate-900 underline underline-offset-8 decoration-blue-700 decoration-2'
                    : ''
                }`}
              >
                Document Vault
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() => onNavigate('search')}
                className={`whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors hover:text-slate-900 ${
                  activeView === 'search'
                    ? 'text-slate-900 underline underline-offset-8 decoration-blue-700 decoration-2'
                    : ''
                }`}
              >
                Scholarship Search
              </button>
              {hasResult && (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => onNavigate('result')}
                  className={`whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors hover:text-slate-900 ${
                    activeView === 'result'
                      ? 'text-slate-900 underline underline-offset-8 decoration-blue-700 decoration-2'
                      : ''
                  }`}
                >
                  Eligibility Result
                </button>
              )}
            </>
          )}
        </nav>

        <div className="flex items-center shrink-0">
          {student ? (
            <button
              type="button"
              disabled={locked}
              onClick={onLogout}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('front')}
              className="rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Student Login
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

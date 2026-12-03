import { useState } from 'react';
import { DocumentVaultWorkspace } from './components/DocumentVaultWorkspace';
import { EligibilityResultPage } from './components/EligibilityResultPage';
import { FrontLoginPage } from './components/FrontLoginPage';
import { ScholarshipSearchPage } from './components/ScholarshipSearchPage';
import { TopNav, type AppView } from './components/TopNav';
import type {
  DocumentVaultData,
  ScholarshipEvaluationResult,
  StudentPublicProfile,
} from './types/scholarship';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [student, setStudent] = useState<StudentPublicProfile | null>(null);
  const [vault, setVault] = useState<DocumentVaultData | null>(null);
  const [history, setHistory] = useState<ScholarshipEvaluationResult[]>([]);
  const [activeResult, setActiveResult] = useState<ScholarshipEvaluationResult | null>(null);
  const [view, setView] = useState<AppView>('front');
  const [evaluating, setEvaluating] = useState(false);

  const handleAuthSuccess = (payload: {
    token: string;
    student: StudentPublicProfile;
    vault: DocumentVaultData;
    history: ScholarshipEvaluationResult[];
  }) => {
    setToken(payload.token);
    setStudent(payload.student);
    setVault(payload.vault);
    setHistory(payload.history || []);
    setActiveResult(payload.history?.[0] || null);
    setView('vault');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    if (evaluating) return;
    setToken(null);
    setStudent(null);
    setVault(null);
    setHistory([]);
    setActiveResult(null);
    setView('front');
  };

  const handleNavigate = (nextView: AppView) => {
    if (evaluating) return;
    if ((nextView === 'vault' || nextView === 'search' || nextView === 'result') && !student) {
      setView('front');
      return;
    }
    if (nextView === 'result' && !activeResult) {
      setView('search');
      return;
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav
        student={student}
        activeView={view}
        hasResult={Boolean(activeResult)}
        locked={evaluating}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {view === 'front' && <FrontLoginPage onAuthSuccess={handleAuthSuccess} />}

        {view === 'vault' && student && token && vault && (
          <DocumentVaultWorkspace
            student={student}
            token={token}
            vault={vault}
            onVaultChange={setVault}
            onProceedToSearch={() => handleNavigate('search')}
          />
        )}

        {view === 'search' && student && token && vault && (
          <ScholarshipSearchPage
            student={student}
            token={token}
            vault={vault}
            history={history}
            evaluating={evaluating}
            onEvaluatingChange={setEvaluating}
            onVaultChange={setVault}
            onBackToVault={() => handleNavigate('vault')}
            onEvaluationComplete={(result, updatedHistory) => {
              setActiveResult(result);
              setHistory(updatedHistory);
              setView('result');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectHistory={(item) => {
              setActiveResult(item);
              setView('result');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {view === 'result' && activeResult && (
          <EligibilityResultPage
            result={activeResult}
            history={history}
            onBackToSearch={() => handleNavigate('search')}
            onBackToVault={() => handleNavigate('vault')}
            onSelectHistory={(item) => setActiveResult(item)}
          />
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>Academic Scholarship Eligibility Evaluator · Centralized Student Document Portal</p>
          <p>Verified Scholarship Criteria &amp; Eligibility Matching</p>
        </div>
      </footer>
    </div>
  );
}

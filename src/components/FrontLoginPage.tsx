import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  FolderCheck,
  KeyRound,
  MailCheck,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { DOCUMENT_CATALOG } from '../types/scholarship';
import type {
  DocumentVaultData,
  ScholarshipEvaluationResult,
  StudentPublicProfile,
} from '../types/scholarship';

interface AuthSuccessPayload {
  token: string;
  student: StudentPublicProfile;
  vault: DocumentVaultData;
  history: ScholarshipEvaluationResult[];
}

interface FrontLoginPageProps {
  onAuthSuccess: (payload: AuthSuccessPayload) => void;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export const FrontLoginPage: React.FC<FrontLoginPageProps> = ({ onAuthSuccess }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [resetTargetEmail, setResetTargetEmail] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenParam = params.get('resetToken');
    if (!tokenParam) {
      return;
    }

    setResetToken(tokenParam);
    setMode('reset');
    setError(null);
    setNotice(null);

    fetch(`/api/auth/reset-password/verify?token=${encodeURIComponent(tokenParam)}`)
      .then(async (res) => {
        const data = (await res.json()) as { valid?: boolean; email?: string; error?: string };
        if (!res.ok || !data.valid) {
          setError(data.error || 'This password reset link is invalid or has expired.');
          return;
        }
        if (data.email) {
          setResetTargetEmail(data.email);
          setEmail(data.email);
        }
      })
      .catch(() => {
        setError('Unable to verify your password reset link. Please try requesting a new one.');
      });
  }, []);

  const clearUrlResetToken = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('resetToken')) {
      url.searchParams.delete('resetToken');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'forgot') {
      setLoading(true);
      try {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok) {
          setError(data.error || 'Unable to send reset link. Please try again.');
          return;
        }
        setNotice(
          data.message ||
            'A password reset link has been sent to your email address. Check your inbox.'
        );
      } catch {
        setError('Network error while requesting password reset. Please try again.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!resetToken) {
        setError('Missing password reset token.');
        return;
      }
      if (newPassword.length < 6) {
        setError('New password must be at least 6 characters long.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('Passwords do not match. Please re-enter them.');
        return;
      }
      setLoading(true);
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken, newPassword }),
        });
        const data = (await res.json()) as { message?: string; error?: string };
        if (!res.ok) {
          setError(data.error || 'Could not reset password.');
          return;
        }
        clearUrlResetToken();
        setResetToken(null);
        setNewPassword('');
        setConfirmPassword('');
        setPassword('');
        setMode('login');
        setNotice(data.message || 'Password updated. You can now sign in with your new password.');
      } catch {
        setError('Network error while resetting password. Please try again.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'register'
          ? { fullName: fullName.trim(), email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed. Please check your details.');
        return;
      }
      onAuthSuccess(data as AuthSuccessPayload);
    } catch {
      setError('Network error while connecting to the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
    if (next !== 'reset') {
      clearUrlResetToken();
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-6 py-10 lg:py-14">
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
        {/* Left Editorial Hero */}
        <div className="flex flex-col justify-between gap-8 lg:col-span-7">
          <div>
            <p className="text-xs font-medium tracking-wide text-blue-800">
              Academic Registry Portal
            </p>
            <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl leading-[1.12]">
              Academic Scholarship Eligibility Evaluator
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              Sign in or create your student account, upload your academic and verification
              documents into one vault, then proceed to the dedicated scholarship search page to
              match Google-verified requirements in seconds.
            </p>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-[16/9]">
            {!imgError ? (
              <img
                src="/src/assets/images/hero_academic_registry_1795881539309.jpg"
                alt="University scholarship archival reading room with organized student academic transcripts"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-8 text-center">
                <FolderCheck className="h-10 w-10 text-blue-800" />
                <p className="mt-3 font-display text-lg font-semibold text-slate-800">
                  Academic Scholarship Dossier Vault
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-6 text-white">
              <p className="text-sm font-medium text-slate-100">
                Centralized Verification · 10th &amp; 12th Marks, Identity, Signature &amp; Income
                Records
              </p>
            </div>
          </div>

          {/* 3-Column Metrics Strip */}
          <div className="grid grid-cols-1 gap-6 border-t border-slate-200 pt-6 sm:grid-cols-3">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                7 + 2 Docs
              </p>
              <p className="mt-1 text-xs text-slate-600">
                7 required and 2 optional documents saved in one vault
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                Google Search
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Dedicated scholarship link search after uploading files
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                Instant Verdict
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Clear eligibility decision with requirement breakdown
              </p>
            </div>
          </div>
        </div>

        {/* Right Student Sign In / Registration / Forgot Password Panel */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <div className="rounded-xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-slate-900">
                  {mode === 'login' && 'Existing Student Sign In'}
                  {mode === 'register' && 'Create New Student Account'}
                  {mode === 'forgot' && 'Reset Your Password'}
                  {mode === 'reset' && 'Set a New Password'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {mode === 'login' && 'Sign in with your student email and password.'}
                  {mode === 'register' &&
                    'Enter your name, email, and create a password (max 2 accounts per email).'}
                  {mode === 'forgot' &&
                    'Enter your registered email and we will send a reset link directly to your inbox.'}
                  {mode === 'reset' &&
                    (resetTargetEmail
                      ? `Choose a new password for ${resetTargetEmail}.`
                      : 'Choose a new password for your student account.')}
                </p>
              </div>
            </div>

            {(mode === 'login' || mode === 'register') && (
              <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Existing Student
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create New Account
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="student-name" className="block text-xs font-semibold text-slate-700">
                    Student Full Name
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Megha Kengeri"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
                <div>
                  <label htmlFor="student-email" className="block text-xs font-semibold text-slate-700">
                    Student Email Address
                  </label>
                  <input
                    id="student-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@college.edu"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                  {mode === 'register' && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Each email can only be registered up to 2 times.
                    </p>
                  )}
                </div>
              )}

              {(mode === 'login' || mode === 'register') && (
                <div>
                  <label
                    htmlFor="student-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {mode === 'register' ? 'Create Password' : 'Password'}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="student-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {mode === 'login' && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 hover:text-blue-900 hover:underline cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Forgot password?</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {mode === 'reset' && (
                <>
                  <div>
                    <label
                      htmlFor="new-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      New Password
                    </label>
                    <input
                      id="new-password"
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Confirm New Password
                    </label>
                    <input
                      id="confirm-password"
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                    />
                  </div>
                </>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
                >
                  <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {loading && mode === 'login' && 'Signing In...'}
                  {loading && mode === 'register' && 'Creating Account...'}
                  {loading && mode === 'forgot' && 'Sending Reset Link...'}
                  {loading && mode === 'reset' && 'Updating Password...'}
                  {!loading && mode === 'login' && 'Sign In to Document Vault'}
                  {!loading && mode === 'register' && 'Create Password & Open Document Vault'}
                  {!loading && mode === 'forgot' && 'Send Reset Link to Email'}
                  {!loading && mode === 'reset' && 'Update Password'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Existing Student Sign In</span>
                </button>
              )}
            </form>
          </div>
        </div>
      </section>

      {/* Required & Optional Documents Overview Section */}
      <section id="required-documents" className="mt-16 border-t border-slate-200 pt-12">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 sm:text-3xl">
              Documents Stored in One Place
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              Once logged in, upload your required documents once. Order Copy and Fees Receipt are
              optional supporting uploads.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-blue-800" />
              Encrypted Credentials
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-4 w-4 text-blue-800" />
              Google Grounded Criteria
            </span>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DOCUMENT_CATALOG.map((doc, idx) => (
            <div
              key={doc.key}
              className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
            >
              <div className="flex items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
                <span>{String(idx + 1).padStart(2, '0')}</span>
                <span aria-hidden="true">·</span>
                <span className={doc.optional ? 'text-slate-500' : 'text-blue-800 font-medium'}>
                  {doc.optional ? 'Optional' : 'Required'}
                </span>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{doc.label}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{doc.description}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
};

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, GraduationCap, ShieldCheck, X } from 'lucide-react';
import { apiFetch, clearSession, setSession } from '../api';
import { normalizeRole } from './RoleGuard';

const TN_INDIA_CITIES = [
  'Chennai', 'Coimbatore', 'Madurai', 'Trichy', 'Salem', 'Hosur', 'Bengaluru', 'Hyderabad', 'Remote India'
];

export default function AuthModal({ open, initialMode = 'login', onClose, onAuthenticated }) {
  const { t } = useTranslation();
  const [roleTab, setRoleTab] = useState('STUDENT');
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('Chennai');
  // Employer Google Workspace fields
  const [idToken, setIdToken] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [website, setWebsite] = useState('');
  const [designation, setDesignation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  if (!open) return null;

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'signup' && mobile && !/^(\+91)?[6-9]\d{9}$/.test(mobile.replace(/\s+/g, ''))) {
      setError(t('auth.invalidMobile'));
      return;
    }
    setLoading(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/register' : '/api/auth/login';
      const payload = mode === 'signup'
        ? { fullName, email, password, role: 'STUDENT' }
        : { email, password, portal: 'STUDENT' };
      const res = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      if (mode === 'login' && normalizeRole(res.user?.role) !== 'STUDENT') {
        clearSession();
        setError('This account is not a Student account. Please use the Employer / HR tab.');
        return;
      }
      setSession(res.token, res.user);
      if (mode === 'signup' && (mobile || city)) {
        try {
          await apiFetch('/api/student/profile', {
            method: 'PUT',
            body: JSON.stringify({ mobileNumber: mobile, city, preferredLocations: city }),
          });
        } catch {
          // non-blocking profile pre-fill
        }
      }
      onAuthenticated?.(res.user);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmployerGoogleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/google-employer', {
        method: 'POST',
        body: JSON.stringify({ idToken, companyName, gstin, website, designation }),
      });
      setSession(res.token, res.user);
      onAuthenticated?.(res.user);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEmployerEmailLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, portal: 'EMPLOYER' }),
      });
      const norm = normalizeRole(res.user?.role);
      if (norm === 'STUDENT') {
        clearSession();
        setError('Student accounts cannot log in through the Employer portal tab.');
        return;
      }
      setSession(res.token, res.user);
      onAuthenticated?.(res.user);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setForgotSuccess('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      setForgotSuccess(res.message || 'If an account with that email exists, password reset instructions have been sent.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="glass-panel w-full max-w-lg rounded-3xl p-6 text-slate-100 shadow-2xl relative my-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 className="text-xl font-bold text-white">{t('auth.title')}</h2>
        <p className="text-xs text-slate-400 mt-0.5">{t('brand')}</p>

        {/* Role Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-900/90 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => { setRoleTab('STUDENT'); setError(''); }}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
              roleTab === 'STUDENT' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <GraduationCap className="h-4 w-4" /> {t('auth.studentTab')}
          </button>
          <button
            type="button"
            onClick={() => { setRoleTab('HR'); setError(''); }}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
              roleTab === 'HR' ? 'bg-blue-500 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Building2 className="h-4 w-4" /> {t('auth.employerTab')}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {forgotMode ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-white">{t('auth.forgotTitle')}</h4>
              <p className="text-xs text-slate-400 mt-1">
                {t('auth.forgotDesc')}
              </p>
            </div>
            {forgotSuccess && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                {forgotSuccess}
              </div>
            )}
            <input
              type="email"
              required
              placeholder={t('auth.forgotPlaceholder')}
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-bold text-slate-950 hover:brightness-110 disabled:opacity-60"
            >
              {loading ? t('auth.sending') : t('auth.sendResetBtn')}
            </button>
            <button
              type="button"
              onClick={() => { setForgotMode(false); setError(''); setForgotSuccess(''); }}
              className="w-full text-center text-xs font-semibold text-slate-400 hover:text-emerald-400"
            >
              ← {t('common.backToLogin')}
            </button>
          </form>
        ) : roleTab === 'STUDENT' ? (
          <form onSubmit={handleStudentSubmit} className="mt-4 space-y-3">
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`px-3 py-1 rounded-full font-semibold ${mode === 'login' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}
              >
                {t('auth.signInTab')}
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`px-3 py-1 rounded-full font-semibold ${mode === 'signup' ? 'bg-slate-800 text-emerald-400' : 'text-slate-400'}`}
              >
                {t('auth.signUpTab')}
              </button>
            </div>

            {mode === 'signup' && (
              <input
                type="text"
                required
                placeholder={t('auth.fullNamePlaceholder')}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
              />
            )}

            <input
              type="email"
              required
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
            />

            <input
              type="password"
              required
              minLength={4}
              placeholder={t('auth.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
            />

            {mode === 'login' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => { setForgotMode(true); setForgotEmail(email); setError(''); setForgotSuccess(''); }}
                  className="text-xs font-semibold text-emerald-400 hover:underline"
                >
                  {t('auth.forgotLink')}
                </button>
              </div>
            )}

            {mode === 'signup' && (
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="tel"
                  placeholder={t('auth.mobilePlaceholder')}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
                />
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
                >
                  {TN_INDIA_CITIES.map((c) => <option key={c} value={c}>{t(`cities.${c}`, c)}</option>)}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-bold text-slate-950 hover:brightness-110"
            >
              {loading ? t('auth.pleaseWait') : mode === 'signup' ? t('auth.signUpBtn') : t('auth.signInBtn')}
            </button>
          </form>
        ) : (
          <form onSubmit={handleEmployerGoogleSubmit} className="mt-4 space-y-3">
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-200 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
              <span>{t('auth.employerDomainNote')}</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder={t('auth.companyNamePlaceholder')}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                placeholder={t('auth.gstinPlaceholder')}
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <input
                type="url"
                placeholder={t('auth.websitePlaceholder')}
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                placeholder={t('auth.designationPlaceholder')}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>

            <input
              type="text"
              required
              placeholder={t('auth.idTokenPlaceholder')}
              value={idToken}
              onChange={(e) => setIdToken(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-mono text-white"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-sm font-bold text-white hover:brightness-110"
            >
              {loading ? t('auth.verifyingWorkspace') : t('auth.continueWorkspaceBtn')}
            </button>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[11px] text-slate-400">{t('auth.existingHrLabel')}</div>
                <button
                  type="button"
                  onClick={() => { setForgotMode(true); setForgotEmail(email); setError(''); setForgotSuccess(''); }}
                  className="text-[11px] font-semibold text-emerald-400 hover:underline"
                >
                  {t('auth.forgotLink')}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="email"
                  placeholder={t('auth.corpEmailPlaceholder')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="password"
                  placeholder={t('auth.corpPassPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleEmployerEmailLogin}
                  className="rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                >
                  {t('auth.corpLoginBtn')}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertCircle, UserCheck } from 'lucide-react';
import { apiFetch } from '../api';

const PROFILE_FIELDS = [
  { key: 'mobileNumber', labelKey: 'profile.mobileLabel' },
  { key: 'city', labelKey: 'profile.cityLabel' },
  { key: 'qualification', labelKey: 'profile.qualificationLabel' },
  { key: 'education', labelKey: 'profile.educationLabel' },
  { key: 'skills', labelKey: 'profile.skillsLabel' },
  { key: 'experience', labelKey: 'profile.experienceLabel' },
  { key: 'targetRoles', labelKey: 'profile.targetRolesLabel' },
];

export default function StudentProfileView() {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    mobileNumber: '',
    city: '',
    qualification: '',
    education: '',
    skills: '',
    experience: '',
    targetRoles: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    apiFetch('/api/student/profile')
      .then((p) => {
        if (p) {
          setForm({
            mobileNumber: p.mobileNumber || '',
            city: p.city || '',
            qualification: p.qualification || '',
            education: p.education || '',
            skills: p.skills || '',
            experience: p.experience || '',
            targetRoles: p.targetRoles || '',
          });
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const missing = PROFILE_FIELDS.filter((f) => !String(form[f.key] || '').trim());
  const completionPct = Math.round(((PROFILE_FIELDS.length - missing.length) / PROFILE_FIELDS.length) * 100);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setSuccess(t('profile.savedSuccess'));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-slate-400">{t('common.loading')}</div>;

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-white font-bold text-base">
            <UserCheck className="h-5 w-5 text-emerald-400" />
            <span>{t('profile.title')}</span>
          </div>
          <span className="rounded-full bg-emerald-500/20 border border-emerald-500/30 px-3.5 py-1 text-xs font-extrabold text-emerald-300">
            {t('profile.completion')}: {completionPct}%
          </span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300" style={{ width: `${completionPct}%` }} />
        </div>

        <div className="text-xs">
          {missing.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
              <CheckCircle2 className="h-4 w-4" /> {t('profile.allComplete')}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="font-semibold">{t('profile.missingFields')}:</span>
              {missing.map((m) => (
                <span key={m.key} className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px]">
                  {t(m.labelKey)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="glass-panel rounded-2xl p-5 space-y-4 text-xs">
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-rose-300">{error}</div>}
        {success && <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-emerald-300">{success}</div>}

        <div className="grid sm:grid-cols-2 gap-3">
          {PROFILE_FIELDS.map((f) => (
            <div key={f.key} className={f.key === 'skills' || f.key === 'experience' ? 'sm:col-span-2' : ''}>
              <label className="block font-semibold text-slate-300 mb-1">{t(f.labelKey)}</label>
              <input
                type="text"
                value={form[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-60"
        >
          {saving ? t('profile.saving') : t('profile.saveBtn')}
        </button>
      </form>
    </div>
  );
}

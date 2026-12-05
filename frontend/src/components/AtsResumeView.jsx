import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, FileText, Lock, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

export default function AtsResumeView({ onRequestUnlock }) {
  const { t } = useTranslation();
  const [atsUnlocked, setAtsUnlocked] = useState(false);
  const [targetRole, setTargetRole] = useState('Software Developer');
  const [resumeText, setResumeText] = useState('B.E Computer Science fresher from Chennai. Built Java Spring Boot REST APIs and MySQL job portal. Improved API speed by 30%.');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const refreshStatus = () => {
    apiFetch('/api/ats/status')
      .then((res) => setAtsUnlocked(Boolean(res.atsUnlocked)))
      .catch(() => {});
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const analyze = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch('/api/ats/analyze', {
        method: 'POST',
        body: JSON.stringify({ targetRole, resumeText }),
      });
      setReport(res);
      setAtsUnlocked(Boolean(res.atsUnlocked));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase text-emerald-400">{t('ats.tag')}</div>
          <h3 className="text-lg font-bold text-white">{t('ats.title')}</h3>
          <p className="text-xs text-slate-400">{t('ats.subtitle')}</p>
        </div>
        {atsUnlocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="h-4 w-4" /> {t('ats.unlockedBadge')}
          </span>
        ) : (
          <button
            type="button"
            onClick={() =>
              onRequestUnlock({
                purpose: 'ATS_RESUME_BUILDER',
                referenceId: 'ats_pro',
                title: t('ats.unlockBtn'),
                onUnlocked: () => refreshStatus(),
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110"
          >
            <Lock className="h-4 w-4" /> {t('ats.unlockBtn')}
          </button>
        )}
      </div>

      <form onSubmit={analyze} className="glass-panel rounded-2xl p-5 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">{t('ats.targetRole')}</label>
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">{t('ats.resumeLabel')}</label>
          <textarea
            rows={5}
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110"
        >
          <Sparkles className="h-4 w-4" /> {loading ? t('ats.analyzing') : t('ats.checkBtn')}
        </button>
      </form>

      {report && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white font-bold">
              <FileText className="h-5 w-5 text-emerald-400" />
              <span>{t('ats.scorePrefix')} {report.atsScore}%</span>
            </div>
            <span className="text-xs text-slate-400">{atsUnlocked ? t('ats.fullExportReady') : t('ats.previewMode')}</span>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
            {(report.suggestions || report.improvements || [t('ats.defaultSuggestion')]).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

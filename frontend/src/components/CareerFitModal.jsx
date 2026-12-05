import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, PlayCircle, Sparkles, X } from 'lucide-react';
import { apiFetch } from '../api';

export default function CareerFitModal({ jobId, onClose, onGoToVideos }) {
  const { t } = useTranslation();
  const [fit, setFit] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!jobId) return;
    setLoading(true);
    setError('');
    setFit(null);
    apiFetch(`/api/careerfit/${jobId}`)
      .then((res) => setFit(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [jobId]);

  if (!jobId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="glass-panel w-full max-w-lg rounded-3xl p-6 text-slate-100 shadow-2xl relative space-y-4">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase">
          <Sparkles className="h-4 w-4" />
          <span>{t('careerfit.title')}</span>
        </div>

        {loading && <div className="py-8 text-center text-sm text-slate-400">{t('common.loading')}</div>}
        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">{error}</div>}

        {fit && !loading && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between">
              <div>
                <div className="text-slate-400">{t('careerfit.score')}</div>
                <div className="text-2xl font-extrabold text-white">{fit.overallScore}%</div>
              </div>
              <span className="rounded-full bg-emerald-500/20 border border-emerald-500/30 px-3 py-1 font-bold text-emerald-300">
                {fit.fitLabel}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" /> {t('careerfit.matchingSkills')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(fit.strengths || []).map((s, i) => (
                  <span key={i} className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-500/30">{s}</span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4" /> {t('careerfit.missingSkills')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(fit.missingSkills || []).map((s, i) => (
                  <span key={i} className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30">{s}</span>
                ))}
              </div>
            </div>

            {Array.isArray(fit.recommendedImprovements) && fit.recommendedImprovements.length > 0 && (
              <div className="space-y-1">
                <div className="font-bold text-blue-300">{t('careerfit.recommendations')}</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  {fit.recommendedImprovements.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => { onClose?.(); onGoToVideos?.(); }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110"
            >
              <PlayCircle className="h-4 w-4" />
              <span>{t('careerfit.goToVideos')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

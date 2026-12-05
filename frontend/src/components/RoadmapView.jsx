import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckSquare, Compass, Square, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

export default function RoadmapView({ user }) {
  const { t } = useTranslation();
  const userScope = user?.id || user?.email || 'anon';
  const roadmapKey = `ng_saved_roadmap_${userScope}`;
  const doneKey = `ng_roadmap_done_${userScope}`;
  const [targetRole, setTargetRole] = useState('Java Backend Developer');
  const [qualification, setQualification] = useState('B.E / B.Tech');
  const [missingSkills, setMissingSkills] = useState('Spring Boot, Docker, System Design');
  const [roadmap, setRoadmap] = useState(null);
  const [doneSteps, setDoneSteps] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(roadmapKey);
      setRoadmap(saved ? JSON.parse(saved) : null);
      const done = localStorage.getItem(doneKey);
      setDoneSteps(done ? JSON.parse(done) : {});
    } catch {
      setRoadmap(null);
      setDoneSteps({});
    }
  }, [roadmapKey, doneKey]);

  const handleBuild = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/ai/roadmap', {
        method: 'POST',
        body: JSON.stringify({ targetRole, qualification, missingSkills }),
      });
      setRoadmap(res);
      localStorage.setItem(roadmapKey, JSON.stringify(res));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleStep = (idx) => {
    const next = { ...doneSteps, [idx]: !doneSteps[idx] };
    setDoneSteps(next);
    localStorage.setItem(doneKey, JSON.stringify(next));
  };

  const weeks = roadmap?.weeks || roadmap?.milestones || roadmap?.steps || [];

  return (
    <div className="space-y-5">
      <form onSubmit={handleBuild} className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-white font-bold text-base">
          <Compass className="h-5 w-5 text-emerald-400" />
          <span>{t('roadmap.title')}</span>
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">{error}</div>}

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-300 mb-1">{t('roadmap.targetRole')}</label>
            <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block font-semibold text-slate-300 mb-1">{t('roadmap.qualification')}</label>
            <input value={qualification} onChange={(e) => setQualification(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block font-semibold text-slate-300 mb-1">{t('roadmap.missingSkills')}</label>
            <input value={missingSkills} onChange={(e) => setMissingSkills(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" />
          <span>{loading ? t('roadmap.generating') : t('roadmap.generateBtn')}</span>
        </button>
      </form>

      {roadmap && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white">{t('roadmap.milestones')}</h3>
          <div className="space-y-2.5">
            {weeks.map((w, i) => {
              const title = typeof w === 'string' ? w : (w.title || w.focus || w.week || `Step ${i + 1}`);
              const detail = typeof w === 'object' ? (w.goal || w.tasks || w.description || '') : '';
              const checked = !!doneSteps[i];
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => toggleStep(i)}
                  className={`w-full text-left rounded-xl border p-3.5 flex items-start gap-3 transition ${
                    checked ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {checked ? <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" /> : <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />}
                  <div className="text-xs">
                    <div className={`font-bold ${checked ? 'line-through text-emerald-300' : 'text-white'}`}>{title}</div>
                    {detail && <div className="text-slate-400 mt-0.5">{Array.isArray(detail) ? detail.join(' · ') : detail}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Lock, PlayCircle, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

export default function SkillVideosView({ onRequestUnlock }) {
  const { t } = useTranslation();
  const [apps, setApps] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [roadmap, setRoadmap] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [recLoading, setRecLoading] = useState(false);
  const [activeVideo, setActiveVideo] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadRoadmap = async (jobId) => {
    if (!jobId) return;
    setSelectedJobId(jobId);
    setRecLoading(true);
    try {
      const [data, recData] = await Promise.all([
        apiFetch('/api/learning/job/' + jobId),
        apiFetch('/api/learning/recommendations/job/' + jobId).catch(() => null),
      ]);
      setRoadmap(data);
      setRecommendations(recData);
      const firstOpen = (data.learnMissingSkills || []).find((v) => v.unlocked && v.embedUrl);
      setActiveVideo(firstOpen || null);
    } finally {
      setRecLoading(false);
    }
  };

  useEffect(() => {
    apiFetch('/api/applications/my-applications')
      .then((list) => {
        const arr = Array.isArray(list) ? list : [];
        setApps(arr);
        if (arr.length > 0 && arr[0].job?.id) {
          return loadRoadmap(arr[0].job.id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-6 text-sm text-slate-400">{t('videos.loading')}</div>;

  if (apps.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center space-y-2">
        <Sparkles className="h-8 w-8 text-emerald-400 mx-auto" />
        <h3 className="text-base font-bold text-white">{t('videos.emptyTitle')}</h3>
        <p className="text-xs text-slate-400">{t('videos.emptySubtitle')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {apps.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => loadRoadmap(a.job.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              selectedJobId === a.job?.id
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            {a.job?.title} @ {a.job?.companyName}
          </button>
        ))}
      </div>

      {activeVideo && (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="aspect-video w-full bg-black">
            <iframe
              className="w-full h-full"
              src={activeVideo.embedUrl}
              title={activeVideo.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-emerald-400">{activeVideo.skill}</span>
              <h4 className="text-sm font-bold text-white">{activeVideo.title}</h4>
            </div>
            <span className="text-xs text-slate-400">{activeVideo.channelTitle}</span>
          </div>
        </div>
      )}

      {roadmap && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(roadmap.learnMissingSkills || []).map((v, idx) => (
            <div key={v.referenceId || idx} className="glass-panel rounded-2xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-semibold">{v.skill}</span>
                  {v.unlocked ? (
                    <span className="text-emerald-400 font-bold">{v.free ? t('videos.freeBadge') : t('videos.unlockedBadge')}</span>
                  ) : (
                    <span className="text-amber-300 font-bold">{t('videos.priceBadge')}</span>
                  )}
                </div>
                <h5 className="mt-2 text-sm font-bold text-white">{v.title}</h5>
                <p className="text-xs text-slate-400 mt-1">{v.channelTitle}</p>
              </div>

              {v.unlocked ? (
                <button
                  type="button"
                  onClick={() => setActiveVideo(v)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/30"
                >
                  <PlayCircle className="h-4 w-4" /> {t('videos.playVideo')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onRequestUnlock({
                      purpose: 'VIDEO_UNLOCK',
                      referenceId: v.referenceId,
                      title: `${t('videos.unlockVideoBtn')} — ${v.title}`,
                      onUnlocked: () => loadRoadmap(selectedJobId),
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2 text-xs font-bold text-slate-950 hover:brightness-110"
                >
                  <Lock className="h-3.5 w-3.5" /> {t('videos.unlockVideoBtn')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {recLoading && (
        <div className="glass-panel rounded-2xl p-4 text-xs text-slate-400">
          {t('recommendations.loading', 'Loading YouTube skill recommendations...')}
        </div>
      )}

      {!recLoading && recommendations && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">
                {t('recommendations.title', 'YouTube Skill Recommendations')}
              </h3>
              <p className="text-xs text-slate-400">
                {t('recommendations.subtitle', 'Tamil & English learning videos matched to your skill gaps')}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(recommendations.matchingSkills || []).map((skill) => (
                <span key={`match-${skill}`} className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
                  ✓ {skill}
                </span>
              ))}
              {(recommendations.missingSkills || []).map((skill) => (
                <span key={`miss-${skill}`} className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                  + {skill}
                </span>
              ))}
              {(recommendations.softSkills || []).map((skill) => (
                <span key={`soft-${skill}`} className="px-2 py-0.5 rounded-full bg-slate-700/70 text-slate-300 font-semibold">
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {Object.entries(recommendations.recommendationsBySkill || {}).map(([skill, videos]) => (
            <div key={skill} className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-blue-300">{skill}</h4>
              {(!videos || videos.length === 0) ? (
                <p className="text-xs text-slate-400 italic">
                  {t('recommendations.noVideos', 'No job-specific videos available')}
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {videos.map((v) => (
                  <div key={`${skill}-${v.videoId}`} className="rounded-xl bg-slate-900/70 border border-slate-700/80 p-3 flex flex-col justify-between space-y-2.5">
                    <div className="space-y-2">
                      {v.thumbnailUrl && (
                        <img
                          src={v.thumbnailUrl}
                          alt={v.title}
                          className="w-full h-32 object-cover rounded-lg bg-slate-950"
                          loading="lazy"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        {(v.language === 'ta' || v.language === 'en') ? (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-semibold uppercase">
                            {v.language === 'ta' ? t('recommendations.tamil', 'Tamil') : t('recommendations.english', 'English')}
                          </span>
                        ) : <span />}
                        <span className="text-slate-400 truncate">{v.channelTitle}</span>
                      </div>
                      <h5 className="text-xs font-bold text-white line-clamp-2">{v.title}</h5>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveVideo(v)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                      >
                        <PlayCircle className="h-3.5 w-3.5" /> {t('videos.playVideo')}
                      </button>
                      <a
                        href={v.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-800 border border-slate-600 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        <ExternalLink className="h-3 w-3" /> {t('recommendations.watch', 'YouTube')}
                      </a>
                    </div>
                  </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

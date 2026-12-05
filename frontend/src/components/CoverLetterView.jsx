import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, FileEdit, Save, Sparkles } from 'lucide-react';
import { apiFetch } from '../api';

export default function CoverLetterView({ jobs = [], user }) {
  const { t } = useTranslation();
  const draftKey = `ng_cover_letter_drafts_${user?.id || user?.email || 'anon'}`;
  const [selectedJobId, setSelectedJobId] = useState('');
  const [letter, setLetter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (jobs.length > 0 && !selectedJobId) {
      setSelectedJobId(String(jobs[0].id));
    }
  }, [jobs, selectedJobId]);

  useEffect(() => {
    if (!selectedJobId) return;
    try {
      const drafts = JSON.parse(localStorage.getItem(draftKey) || '{}');
      setLetter(drafts[selectedJobId] || '');
    } catch {
      setLetter('');
    }
  }, [selectedJobId, draftKey]);

  const handleGenerate = async () => {
    const job = jobs.find((j) => String(j.id) === String(selectedJobId));
    if (!job) return;
    setLoading(true);
    setError('');
    setSavedMsg('');
    try {
      const prompt = `Write a concise, professional Indian corporate cover letter for the role "${job.title}" at "${job.companyName}" in ${job.location}. Required skills: ${job.skillsRequired || 'Relevant skills'}. Keep it under 180 words.`;
      const res = await apiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ prompt }),
      });
      setLetter(res.reply || res.response || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!letter) return;
    await navigator.clipboard.writeText(letter);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveDraft = () => {
    if (!selectedJobId || !letter) return;
    try {
      const drafts = JSON.parse(localStorage.getItem(draftKey) || '{}');
      drafts[selectedJobId] = letter;
      localStorage.setItem(draftKey, JSON.stringify(drafts));
      setSavedMsg(t('coverLetter.savedDraft'));
      setTimeout(() => setSavedMsg(''), 2500);
    } catch {}
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-white font-bold text-base">
          <FileEdit className="h-5 w-5 text-emerald-400" />
          <span>{t('coverLetter.title')}</span>
        </div>

        {error && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">{error}</div>}
        {savedMsg && <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300">{savedMsg}</div>}

        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white"
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>{j.title} — {j.companyName}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !selectedJobId}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? t('coverLetter.generating') : t('coverLetter.generateBtn')}</span>
          </button>
        </div>

        <textarea
          rows={9}
          value={letter}
          onChange={(e) => setLetter(e.target.value)}
          placeholder={t('coverLetter.placeholder')}
          className="w-full rounded-xl border border-slate-700 bg-slate-900 p-4 text-sm text-white leading-relaxed focus:border-emerald-400 focus:outline-none"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!letter}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? t('coverLetter.copied') : t('coverLetter.copyBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={!letter}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-40"
          >
            <Save className="h-4 w-4" />
            <span>{t('coverLetter.saveDraftBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

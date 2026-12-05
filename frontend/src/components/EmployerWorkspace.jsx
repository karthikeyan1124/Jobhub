import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, BarChart3, Briefcase, Calendar, CheckCircle2,
  Download, PlusCircle, Search, Star, Users
} from 'lucide-react';
import { apiFetch, formatSalaryLpa } from '../api';

export default function EmployerWorkspace({ user }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('jobs'); // 'jobs' | 'candidates' | 'interviews' | 'analytics'

  // Jobs & Applicants state
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [appFilter, setAppFilter] = useState('');
  const [noteInputs, setNoteInputs] = useState({});
  const [form, setForm] = useState({
    title: '',
    companyName: '',
    location: 'Chennai',
    salaryMin: 35000,
    salaryMax: 65000,
    skillsRequired: 'Java, Spring Boot, SQL',
    workMode: 'Hybrid',
    jobType: 'Full-Time',
    description: '',
    applicationDeadline: '',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Candidate Search state
  const [candFilters, setCandFilters] = useState({ skills: '', qualification: '', location: '', experience: '', targetRole: '' });
  const [candidates, setCandidates] = useState([]);
  const [candPage, setCandPage] = useState(0);
  const [candTotalPages, setCandTotalPages] = useState(0);
  const [candLoading, setCandLoading] = useState(false);

  // Interviews & Scorecards state
  const [interviews, setInterviews] = useState([]);
  const [scheduleAppId, setScheduleAppId] = useState(null);
  const [ivForm, setIvForm] = useState({ interviewDate: '', interviewTime: '11:00', interviewMode: 'VIDEO', meetingLink: '' });
  const [scorecardIvId, setScorecardIvId] = useState(null);
  const [scForm, setScForm] = useState({ technicalRating: 4, communicationRating: 4, problemSolvingRating: 4, overallRating: 4, recommendation: 'HIRE', feedback: '' });

  // Analytics state
  const [analytics, setAnalytics] = useState(null);

  const isPending = user?.accountStatus === 'PENDING_VERIFICATION';

  const loadJobs = () => {
    apiFetch('/api/jobs/my-jobs').then((list) => setJobs(Array.isArray(list) ? list : [])).catch(() => {});
  };

  const loadCandidates = async (page = 0) => {
    setCandLoading(true);
    try {
      const p = new URLSearchParams({ page: String(page), size: '6' });
      Object.entries(candFilters).forEach(([k, v]) => { if (v.trim()) p.set(k, v.trim()); });
      const res = await apiFetch('/api/employer/candidates?' + p.toString());
      setCandidates(res.content || []);
      setCandPage(res.page || 0);
      setCandTotalPages(res.totalPages || 0);
    } catch (e) {
      setErr(e.message);
    } finally {
      setCandLoading(false);
    }
  };

  const loadInterviews = () => {
    apiFetch('/api/employer/interviews').then((list) => setInterviews(Array.isArray(list) ? list : [])).catch(() => {});
  };

  const loadAnalytics = () => {
    apiFetch('/api/employer/analytics').then(setAnalytics).catch(() => {});
  };

  useEffect(() => {
    loadJobs();
  }, []);

  useEffect(() => {
    if (tab === 'candidates') loadCandidates(0);
    if (tab === 'interviews') loadInterviews();
    if (tab === 'analytics') loadAnalytics();
  }, [tab]);

  const postJob = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setMsg('');
    setErr('');
    setSubmitting(true);
    try {
      const minLpa = ((Number(form.salaryMin) * 12) / 100000).toFixed(1);
      const maxLpa = ((Number(form.salaryMax) * 12) / 100000).toFixed(1);
      await apiFetch('/api/jobs', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          salary: `₹${minLpa} – ₹${maxLpa} LPA`,
          applicationDeadline: form.applicationDeadline || null,
        }),
      });
      setMsg(t('employer.postedSuccess'));
      setForm({ ...form, title: '', description: '' });
      loadJobs();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSubmitting(false);
    }
  };

  const viewApplicants = async (jobId) => {
    setSelectedJobId(jobId);
    setErr('');
    try {
      const list = await apiFetch('/api/applications/job/' + jobId);
      const arr = Array.isArray(list) ? list : [];
      setApplicants(arr);
      const notesMap = {};
      arr.forEach((a) => { notesMap[a.id] = a.employerNotes || ''; });
      setNoteInputs(notesMap);
    } catch (e) {
      setErr(e.message);
    }
  };

  const updateStage = async (appId, status) => {
    setErr('');
    try {
      await apiFetch(`/api/applications/${appId}/status?status=${encodeURIComponent(status)}`, { method: 'PUT' });
      if (selectedJobId) viewApplicants(selectedJobId);
    } catch (e) {
      setErr(e.message);
    }
  };

  const saveNotes = async (appId) => {
    if (submitting) return;
    setErr('');
    setSubmitting(true);
    try {
      await apiFetch(`/api/employer/applications/${appId}/notes`, {
        method: 'PUT',
        body: JSON.stringify({ notes: noteInputs[appId] || '' }),
      });
      setMsg(t('employer.notesSaved'));
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submitInterview = async (e) => {
    e.preventDefault();
    if (!scheduleAppId || submitting) return;
    setErr('');
    const today = new Date().toISOString().slice(0, 10);
    if (ivForm.interviewDate && ivForm.interviewDate < today) {
      setErr(t('employer.invalidInterviewDate'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/employer/interviews', {
        method: 'POST',
        body: JSON.stringify({ applicationId: scheduleAppId, ...ivForm }),
      });
      setScheduleAppId(null);
      setIvForm({ interviewDate: '', interviewTime: '11:00', interviewMode: 'VIDEO', meetingLink: '' });
      setMsg(t('employer.interviewScheduled'));
      if (selectedJobId) viewApplicants(selectedJobId);
      setTab('interviews');
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSubmitting(false);
    }
  };

  const submitScorecard = async (e) => {
    e.preventDefault();
    if (!scorecardIvId || submitting) return;
    setErr('');
    const ratings = [scForm.technicalRating, scForm.communicationRating, scForm.problemSolvingRating, scForm.overallRating].map(Number);
    if (ratings.some((r) => Number.isNaN(r) || r < 1 || r > 5)) {
      setErr(t('employer.invalidRating'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/employer/interviews/${scorecardIvId}/scorecard`, {
        method: 'PUT',
        body: JSON.stringify(scForm),
      });
      setScorecardIvId(null);
      setMsg(t('employer.scorecardSaved'));
      loadInterviews();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredApplicants = appFilter
    ? applicants.filter((a) => a.status === appFilter)
    : applicants;

  return (
    <div className="space-y-5">
      {isPending && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-amber-200 text-xs">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <div className="font-bold text-sm text-amber-300">{t('employer.pendingTitle')}</div>
            <p className="mt-0.5">{t('employer.pendingDesc')}</p>
          </div>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'jobs', label: t('employer.postedJobs'), icon: Briefcase },
          { id: 'candidates', label: t('employer.tabCandidates'), icon: Users },
          { id: 'interviews', label: t('employer.tabInterviews'), icon: Calendar },
          { id: 'analytics', label: t('employer.tabAnalytics'), icon: BarChart3 },
        ].map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold border transition ${
                active ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tb.label}</span>
            </button>
          );
        })}
      </div>

      {msg && <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300">{msg}</div>}
      {err && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">{err}</div>}

      {tab === 'jobs' && (
        <div className="space-y-6">
          <form onSubmit={postJob} className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-emerald-400 text-sm font-bold">
              <PlusCircle className="h-4 w-4" /> {t('employer.postTitle')}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <input required placeholder={t('employer.jobTitlePlaceholder')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-white" />
              <input required placeholder={t('employer.companyPlaceholder')} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-white" />
              <input required placeholder={t('employer.cityPlaceholder')} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-white" />
              <input required placeholder={t('employer.skillsPlaceholder')} value={form.skillsRequired} onChange={(e) => setForm({ ...form, skillsRequired: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-white" />
              <input type="number" placeholder={t('employer.minSalaryPlaceholder')} value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-white" />
              <input type="number" placeholder={t('employer.maxSalaryPlaceholder')} value={form.salaryMax} onChange={(e) => setForm({ ...form, salaryMax: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-white" />
            </div>

            <textarea rows={3} required placeholder={t('employer.descPlaceholder')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white" />

            <button
              type="submit"
              disabled={isPending}
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-40"
            >
              {isPending ? t('employer.awaitingApproval') : t('employer.publishBtn')}
            </button>
          </form>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <Briefcase className="h-4 w-4 text-blue-400" /> {t('employer.postedJobs')} ({jobs.length})
            </div>
            <div className="space-y-2.5">
              {jobs.map((j) => (
                <div key={j.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-white">{j.title} <span className="text-slate-400 font-normal">@ {j.companyName}</span></div>
                    <div className="text-xs text-slate-400">{j.location} · {formatSalaryLpa(j)} · {j.skillsRequired}</div>
                  </div>
                  <button type="button" onClick={() => viewApplicants(j.id)} className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-500">
                    {t('employer.manageApplicants')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {selectedJobId && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> {t('employer.applicantsFor')} #{selectedJobId}
                </div>
                <select value={appFilter} onChange={(e) => setAppFilter(e.target.value)} className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-white">
                  <option value="">{t('employer.allStages')}</option>
                  {['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED'].map((st) => (
                    <option key={st} value={st}>{t(`student.statuses.${st}`, st)}</option>
                  ))}
                </select>
              </div>

              {filteredApplicants.length === 0 ? (
                <div className="text-xs text-slate-400">{t('employer.noApplicants')}</div>
              ) : (
                <div className="space-y-3">
                  {filteredApplicants.map((a) => (
                    <div key={a.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-white">{a.student?.fullName} <span className="text-slate-400 font-normal">({a.student?.email})</span></div>
                          <div className="text-slate-400 mt-0.5">{a.coverLetter || t('employer.noCoverLetter')}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {a.resumeUrl && (
                            <a href={`/api/files/download/${encodeURIComponent(a.resumeUrl)}`} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-emerald-300 hover:bg-slate-800">
                              <Download className="h-3.5 w-3.5" /> {t('employer.resumeDownload')}
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setScheduleAppId(a.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-white font-semibold hover:bg-indigo-500"
                          >
                            <Calendar className="h-3.5 w-3.5" /> {t('employer.scheduleBtn')}
                          </button>
                          <select
                            value={a.status}
                            onChange={(e) => updateStage(a.id, e.target.value)}
                            className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1 text-white font-semibold"
                          >
                            {['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED'].map((st) => (
                              <option key={st} value={st}>{t(`student.statuses.${st}`, st)}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <input
                          placeholder="Internal hiring notes..."
                          value={noteInputs[a.id] || ''}
                          onChange={(e) => setNoteInputs({ ...noteInputs, [a.id]: e.target.value })}
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                        <button type="button" disabled={submitting} onClick={() => saveNotes(a.id)} className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50">
                          {t('employer.saveNoteBtn')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {scheduleAppId && (
            <form onSubmit={submitInterview} className="glass-panel rounded-2xl p-5 space-y-3 border border-indigo-500/40">
              <div className="text-sm font-bold text-white">Schedule Interview (Application #{scheduleAppId})</div>
              <div className="grid sm:grid-cols-4 gap-3 text-xs">
                <input type="date" required value={ivForm.interviewDate} onChange={(e) => setIvForm({ ...ivForm, interviewDate: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
                <input type="time" required value={ivForm.interviewTime} onChange={(e) => setIvForm({ ...ivForm, interviewTime: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
                <select value={ivForm.interviewMode} onChange={(e) => setIvForm({ ...ivForm, interviewMode: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white">
                  <option value="VIDEO">Video Call</option>
                  <option value="PHONE">Phone</option>
                  <option value="IN_PERSON">In-Person</option>
                </select>
                <input placeholder="Meeting Link / Location" value={ivForm.meetingLink} onChange={(e) => setIvForm({ ...ivForm, meetingLink: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950">Confirm Interview</button>
                <button type="button" onClick={() => setScheduleAppId(null)} className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'candidates' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-4 grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <input placeholder="Skills (e.g. Java)" value={candFilters.skills} onChange={(e) => setCandFilters({ ...candFilters, skills: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
            <input placeholder="Qualification" value={candFilters.qualification} onChange={(e) => setCandFilters({ ...candFilters, qualification: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
            <input placeholder="Location" value={candFilters.location} onChange={(e) => setCandFilters({ ...candFilters, location: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
            <input placeholder="Experience" value={candFilters.experience} onChange={(e) => setCandFilters({ ...candFilters, experience: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
            <input placeholder="Target Role" value={candFilters.targetRole} onChange={(e) => setCandFilters({ ...candFilters, targetRole: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white" />
            <button type="button" onClick={() => loadCandidates(0)} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 font-bold text-slate-950">
              <Search className="h-4 w-4" /> Search
            </button>
          </div>

          {candLoading ? (
            <div className="p-6 text-sm text-slate-400">{t('common.loading')}</div>
          ) : candidates.length === 0 ? (
            <div className="glass-panel rounded-2xl p-6 text-center text-xs text-slate-400">No candidates matched your filters.</div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {candidates.map((c) => (
                <div key={c.studentId} className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sm text-white">{c.fullName}</div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">{c.profileCompletion}%</span>
                  </div>
                  <div className="text-slate-400">{c.qualification || 'Graduate'} · {c.location || 'India'} · {c.experience}</div>
                  <div className="text-slate-300">{c.skills || 'No skills listed'}</div>
                  {c.hasResume && (
                    <a href={`/api/files/download/${encodeURIComponent(c.resumeUrl)}`} className="inline-flex items-center gap-1 text-emerald-400 font-semibold hover:underline">
                      <Download className="h-3.5 w-3.5" /> View Resume
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {candTotalPages > 1 && (
            <div className="flex items-center justify-center gap-2 text-xs">
              <button type="button" disabled={candPage <= 0} onClick={() => loadCandidates(candPage - 1)} className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 disabled:opacity-40">Prev</button>
              <span className="text-slate-400">Page {candPage + 1} / {candTotalPages}</span>
              <button type="button" disabled={candPage + 1 >= candTotalPages} onClick={() => loadCandidates(candPage + 1)} className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 disabled:opacity-40">Next</button>
            </div>
          )}
        </div>
      )}

      {tab === 'interviews' && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Scheduled Interviews ({interviews.length})</h3>
            {interviews.length === 0 ? (
              <div className="text-xs text-slate-400">No interviews scheduled yet.</div>
            ) : (
              <div className="space-y-2.5">
                {interviews.map((iv) => (
                  <div key={iv.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-white">{iv.candidateName} — {iv.jobTitle}</div>
                      <div className="text-slate-400">{iv.interviewDate} @ {iv.interviewTime} · {iv.interviewMode} · {iv.status}</div>
                      {iv.recommendation && <div className="text-emerald-300 mt-0.5">Scorecard: {iv.overallRating}/5 ({iv.recommendation})</div>}
                    </div>
                    <button type="button" onClick={() => setScorecardIvId(iv.id)} className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white">
                      <Star className="h-3.5 w-3.5" /> Scorecard
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {scorecardIvId && (
            <form onSubmit={submitScorecard} className="glass-panel rounded-2xl p-5 space-y-3 border border-blue-500/40 text-xs">
              <div className="text-sm font-bold text-white">Interview Scorecard (Interview #{scorecardIvId})</div>
              <div className="grid sm:grid-cols-5 gap-2.5">
                <label className="space-y-1"><span className="text-slate-400">Technical (1-5)</span><input type="number" min="1" max="5" value={scForm.technicalRating} onChange={(e) => setScForm({ ...scForm, technicalRating: e.target.value })} className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" /></label>
                <label className="space-y-1"><span className="text-slate-400">Communication</span><input type="number" min="1" max="5" value={scForm.communicationRating} onChange={(e) => setScForm({ ...scForm, communicationRating: e.target.value })} className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" /></label>
                <label className="space-y-1"><span className="text-slate-400">Problem Solving</span><input type="number" min="1" max="5" value={scForm.problemSolvingRating} onChange={(e) => setScForm({ ...scForm, problemSolvingRating: e.target.value })} className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" /></label>
                <label className="space-y-1"><span className="text-slate-400">Overall (1-5)</span><input type="number" min="1" max="5" value={scForm.overallRating} onChange={(e) => setScForm({ ...scForm, overallRating: e.target.value })} className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white" /></label>
                <label className="space-y-1"><span className="text-slate-400">Recommendation</span>
                  <select value={scForm.recommendation} onChange={(e) => setScForm({ ...scForm, recommendation: e.target.value })} className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white">
                    <option value="STRONG_HIRE">Strong Hire</option>
                    <option value="HIRE">Hire</option>
                    <option value="HOLD">Hold</option>
                    <option value="NO_HIRE">No Hire</option>
                  </select>
                </label>
              </div>
              <textarea rows={2} placeholder="Interview feedback..." value={scForm.feedback} onChange={(e) => setScForm({ ...scForm, feedback: e.target.value })} className="w-full rounded-xl bg-slate-900 border border-slate-700 p-2.5 text-white" />
              <div className="flex gap-2">
                <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2 font-bold text-slate-950">Save Scorecard</button>
                <button type="button" onClick={() => setScorecardIvId(null)} className="rounded-xl border border-slate-700 px-4 py-2 text-slate-300">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === 'analytics' && analytics && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Total Jobs', analytics.totalJobs],
              ['Applications', analytics.totalApplications],
              ['Shortlisted', analytics.shortlistedCandidates],
              ['Interviews', analytics.interviewsScheduled],
              ['Selected', analytics.selectedCandidates],
            ].map(([lbl, val]) => (
              <div key={lbl} className="glass-panel rounded-2xl p-4">
                <div className="text-xs text-slate-400">{lbl}</div>
                <div className="text-2xl font-extrabold text-white mt-1">{val}</div>
              </div>
            ))}
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">Job-wise Application Breakdown</h3>
            {(analytics.jobBreakdown || []).map((jb) => (
              <div key={jb.jobId} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 flex items-center justify-between text-xs">
                <span className="font-bold text-white">{jb.title}</span>
                <span className="text-slate-300">Apps: {jb.applications} · Shortlisted: {jb.shortlisted} · Selected: {jb.selected}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

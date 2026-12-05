import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Briefcase, CheckCircle2, Compass, FileEdit, FileText, Heart, LayoutDashboard, LogOut,
  MapPin, Menu, PlayCircle, Search, ShieldCheck, Sparkles, Upload, UserCheck, X
} from 'lucide-react';
import { apiFetch, clearSession, formatSalaryLpa, getUser } from './api';
import AuthModal from './components/AuthModal';
import UpiQrCheckoutModal from './components/UpiQrCheckoutModal';
import SkillVideosView from './components/SkillVideosView';
import AtsResumeView from './components/AtsResumeView';
import EmployerWorkspace from './components/EmployerWorkspace';
import AdminWorkspace from './components/AdminWorkspace';
import LanguageSwitcher from './components/LanguageSwitcher';
import RoleGuard, { getHomeRouteForRole, normalizeRole } from './components/RoleGuard';
import ResetPasswordPage from './components/ResetPasswordPage';
import StudentProfileView from './components/StudentProfileView';
import CoverLetterView from './components/CoverLetterView';
import RoadmapView from './components/RoadmapView';
import CareerFitModal from './components/CareerFitModal';
import NotificationBell from './components/NotificationBell';

const CITY_PILLS = [
  'All India', 'Chennai', 'Coimbatore', 'Madurai', 'Trichy',
  'Salem', 'Hosur', 'Bengaluru', 'Hyderabad', 'Remote India'
];

export default function App() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState(getUser);
  const [authModal, setAuthModal] = useState({ open: false, mode: 'login' });
  const [upiModal, setUpiModal] = useState({ open: false, purpose: '', referenceId: '', title: '', onUnlocked: null });

  const [jobs, setJobs] = useState([]);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('All India');
  const [workMode, setWorkMode] = useState('');
  const [drawerJob, setDrawerJob] = useState(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [applications, setApplications] = useState([]);
  const [savedIds, setSavedIds] = useState(new Set());
  const [resumeFileName, setResumeFileName] = useState('');
  const [careerFitJobId, setCareerFitJobId] = useState(null);
  const [toast, setToast] = useState('');

  const notify = (m) => {
    setToast(m);
    setTimeout(() => setToast(''), 3200);
  };

  const fetchPublicJobs = () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (city && city !== 'All India') {
      if (city === 'Remote India') params.set('workMode', 'Remote');
      else params.set('location', city);
    }
    if (workMode) params.set('workMode', workMode);
    apiFetch('/api/public/jobs?' + params.toString())
      .then((res) => setJobs(res?.content || []))
      .catch(() => setJobs([]));
  };

  useEffect(() => {
    fetchPublicJobs();
  }, [city, workMode]);

  useEffect(() => {
    const isAdminRoute = location.pathname.startsWith('/admin');
    if (normalizeRole(user?.role) === 'ADMIN' && user) {
      if ((i18n.resolvedLanguage || i18n.language) !== 'en') i18n.changeLanguage('en');
    } else if (isAdminRoute) {
      if ((i18n.resolvedLanguage || i18n.language) !== 'en') i18n.changeLanguage('en');
    }
    if (user && normalizeRole(user.role) === 'STUDENT') {
      apiFetch('/api/applications/my-applications')
        .then((list) => setApplications(Array.isArray(list) ? list : []))
        .catch(() => {});
    }
  }, [user, location.pathname, i18n]);

  const handleAuthenticated = (loggedUser) => {
    setUser(loggedUser);
    setDrawerJob(null);
    setAuthModal({ open: false, mode: 'login' });
    navigate(getHomeRouteForRole(loggedUser?.role), { replace: true });
  };

  const handleLogout = () => {
    clearSession();
    setUser(null);
    setDrawerJob(null);
    navigate('/', { replace: true });
  };

  const handleUploadResume = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const storedName = await apiFetch('/api/files/upload', { method: 'POST', body: fd });
      setResumeFileName(storedName);
      notify(`${t('common.resumeUploaded')} ${storedName}`);
    } catch (err) {
      notify(err.message);
    }
  };

  const applyToJob = async (jobId) => {
    try {
      await apiFetch(`/api/applications/job/${jobId}`, {
        method: 'POST',
        body: JSON.stringify({ coverLetter: 'Applied via New Gen Job Hub', resumeUrl: resumeFileName || null }),
      });
      notify(t('common.appliedSuccess'));
      const list = await apiFetch('/api/applications/my-applications');
      setApplications(Array.isArray(list) ? list : []);
      navigate('/student/videos');
    } catch (err) {
      notify(err.message);
    }
  };

  const saveJob = async (jobId) => {
    try {
      await apiFetch(`/api/saved-jobs/job/${jobId}`, { method: 'POST' });
      setSavedIds((prev) => new Set(prev).add(jobId));
      notify(t('common.savedJobSuccess'));
    } catch (err) {
      notify(err.message);
    }
  };

  // Public Showcase Element (Stage 1)
  const PublicShowcase = (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 glass-panel border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-extrabold text-lg tracking-tight text-white">
            <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-emerald-400 to-blue-600 flex items-center justify-center text-slate-950 font-black">N</span>
            <span>{t('brand')}</span>
          </div>
          <nav className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-semibold">
            {!user ? (
              <>
                <a href="#public-jobs" className="hidden sm:inline text-slate-300 hover:text-white">{t('nav.browseJobs')}</a>
                <button type="button" onClick={() => setAuthModal({ open: true, mode: 'login' })} className="hidden md:inline text-slate-300 hover:text-white">{t('nav.forEmployers')}</button>
                <LanguageSwitcher user={null} />
                <button type="button" onClick={() => setAuthModal({ open: true, mode: 'login' })} className="px-3.5 py-1.5 rounded-full border border-slate-700 text-slate-200 hover:border-slate-500">{t('nav.login')}</button>
                <button type="button" onClick={() => setAuthModal({ open: true, mode: 'signup' })} className="px-4 py-1.5 rounded-full bg-emerald-500 text-slate-950 font-bold hover:brightness-110">{t('nav.signUp')}</button>
              </>
            ) : (
              <>
                <LanguageSwitcher user={user} />
                <button type="button" onClick={() => navigate(getHomeRouteForRole(user.role))} className="px-4 py-1.5 rounded-full bg-emerald-500 text-slate-950 font-bold hover:brightness-110">
                  {t('common.dashboard')}
                </button>
                <button type="button" onClick={handleLogout} className="px-3.5 py-1.5 rounded-full border border-slate-700 text-slate-200 hover:border-slate-500">
                  {t('nav.logout')}
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-10 space-y-8">
        <section className="glass-panel rounded-3xl p-6 sm:p-10 space-y-6">
          <div className="max-w-3xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-300">
              {t('hero.badge')}
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">{t('hero.title')}</h1>
            <p className="text-sm text-slate-300">{t('hero.subtitle')}</p>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); fetchPublicJobs(); }} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('hero.searchPlaceholder')}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-sm text-white">
              <option value="">{t('hero.allModes')}</option>
              <option value="Full-Time">{t('hero.workModes.Full-Time')}</option>
              <option value="Part-Time">{t('hero.workModes.Part-Time')}</option>
              <option value="Internship">{t('hero.workModes.Internship')}</option>
              <option value="Project Work">{t('hero.workModes.Project Work')}</option>
              <option value="Hybrid">{t('hero.workModes.Hybrid')}</option>
              <option value="Remote">{t('hero.workModes.Remote')}</option>
              <option value="Office">{t('hero.workModes.Office')}</option>
            </select>
            <button type="submit" className="rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 hover:brightness-110">
              {t('hero.searchBtn')}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {CITY_PILLS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCity(c)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  city === c ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900/80 text-slate-300 border border-slate-700 hover:border-slate-500'
                }`}
              >
                {t(`cities.${c}`, c)}
              </button>
            ))}
            {(q || city !== 'All India' || workMode) && (
              <button
                type="button"
                onClick={() => { setQ(''); setCity('All India'); setWorkMode(''); }}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border border-rose-500/40 text-rose-300 hover:bg-rose-500/10"
              >
                {t('common.resetAll')}
              </button>
            )}
          </div>
        </section>

        <section id="public-jobs" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {jobs.length === 0 ? (
            <div className="col-span-full glass-panel rounded-2xl p-8 text-center text-sm text-slate-400">
              {t('common.noJobsFound')}
            </div>
          ) : jobs.map((job) => (
            <article key={job.id} onClick={() => setDrawerJob(job)} className="glass-panel rounded-2xl p-5 cursor-pointer hover:border-emerald-500/50 transition flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-400 inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" /> {job.companyName || t('common.verifiedEmployer')}
                  </span>
                  <span className="text-slate-400">{job.createdAt ? String(job.createdAt).slice(0, 10) : t('common.active')}</span>
                </div>
                <h3 className="text-base font-bold text-white">{job.title}</h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-slate-400" /> {job.location}</span>
                  <span className="font-bold text-emerald-300">{formatSalaryLpa(job)}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(job.skillsRequired || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4).map((skill) => (
                    <span key={skill} className="px-2 py-0.5 rounded-md bg-slate-800/90 text-[11px] text-slate-300 border border-slate-700">{skill}</span>
                  ))}
                </div>
              </div>
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs font-semibold text-emerald-400">
                <span>{t('hero.viewDetails')}</span>
                <span>→</span>
              </div>
            </article>
          ))}
        </section>
      </main>

      {drawerJob && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/75 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-lg h-full p-6 overflow-y-auto flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-semibold text-emerald-400">{drawerJob.companyName} · {t('common.verified')}</div>
                  <h2 className="text-xl font-bold text-white mt-1">{drawerJob.title}</h2>
                  <div className="text-xs text-slate-400 mt-1">{drawerJob.location} · {formatSalaryLpa(drawerJob)} · {drawerJob.workMode}</div>
                </div>
                <button type="button" onClick={() => setDrawerJob(null)} className="rounded-full p-2 text-slate-400 hover:bg-slate-800">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{drawerJob.description}</p>
              <div>
                <div className="text-xs font-bold text-slate-300 mb-1.5">{t('hero.requiredSkills')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {(drawerJob.skillsRequired || '').split(',').map((s) => s.trim()).filter(Boolean).map((sk) => (
                    <span key={sk} className="px-2.5 py-1 rounded-full bg-slate-800 text-xs text-slate-200 border border-slate-700">{sk}</span>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAuthModal({ open: true, mode: 'signup' })}
              className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg hover:brightness-110"
            >
              {t('hero.loginToApplyCta')}
            </button>
          </div>
        </div>
      )}

      <AuthModal open={authModal.open} initialMode={authModal.mode} onClose={() => setAuthModal({ ...authModal, open: false })} onAuthenticated={handleAuthenticated} />
    </div>
  );

  // Helper for Stage 2 Isolated Role Workspace Shell
  const renderWorkspaceShell = (roleNavItems, contentNode) => (
    <div className="min-h-screen flex pb-16 md:pb-0">
      <aside className={`hidden md:flex flex-col justify-between border-r border-slate-800/80 glass-panel transition-all ${sidebarOpen ? 'w-64 p-4' : 'w-20 p-3'}`}>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            {sidebarOpen && <span className="font-extrabold text-sm text-white">{t('brand')}</span>}
            <button type="button" onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-800">
              <Menu className="h-4 w-4" />
            </button>
          </div>
          <nav className="space-y-1.5">
            {roleNavItems.map((it) => {
              const Icon = it.icon;
              const active = location.pathname === it.path;
              return (
                <button
                  key={it.path}
                  type="button"
                  onClick={() => navigate(it.path)}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold transition ${
                    active ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {sidebarOpen && <span>{it.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-800 pt-3 text-xs">
          {sidebarOpen && user && (
            <div className="truncate">
              <div className="font-bold text-white truncate">{user.fullName}</div>
              <div className="text-slate-400 truncate">{t(`roles.${normalizeRole(user.role)}`, normalizeRole(user.role))} · {user.email}</div>
            </div>
          )}
          <button type="button" onClick={handleLogout} className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 py-2 text-slate-300 hover:text-white">
            <LogOut className="h-4 w-4" />
            {sidebarOpen && <span>{t('nav.logout')}</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6 max-w-6xl mx-auto w-full space-y-5">
        <header className="glass-panel rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold text-white">
            {t('brand')} <span className="text-slate-400 font-normal">· {t(`roles.${normalizeRole(user?.role)}`, normalizeRole(user?.role))}</span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell user={user} />
            <LanguageSwitcher user={user} />
            <button type="button" onClick={handleLogout} className="md:hidden px-3 py-1 rounded-full border border-slate-700 text-xs text-slate-200">
              {t('nav.logout')}
            </button>
          </div>
        </header>

        {toast && (
          <div className="rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-4 py-2.5 text-xs font-semibold text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> {toast}
          </div>
        )}

        {contentNode}
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 glass-panel border-t border-slate-800 flex justify-around py-2">
        {roleNavItems.map((it) => {
          const Icon = it.icon;
          const active = location.pathname === it.path;
          return (
            <button key={it.path} type="button" onClick={() => navigate(it.path)} className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold ${active ? 'text-emerald-400' : 'text-slate-400'}`}>
              <Icon className="h-4 w-4" />
              <span>{it.label}</span>
            </button>
          );
        })}
        <button type="button" onClick={handleLogout} className="flex flex-col items-center gap-0.5 text-[11px] text-slate-400">
          <LogOut className="h-4 w-4" />
          <span>{t('nav.logout')}</span>
        </button>
      </nav>

      <UpiQrCheckoutModal
        open={upiModal.open}
        purpose={upiModal.purpose}
        referenceId={upiModal.referenceId}
        title={upiModal.title}
        onClose={() => setUpiModal({ ...upiModal, open: false })}
        onSuccess={() => {
          notify(t('common.paymentVerified'));
          upiModal.onUnlocked?.();
        }}
      />

      <CareerFitModal
        jobId={careerFitJobId}
        onClose={() => setCareerFitJobId(null)}
        onGoToVideos={() => navigate('/student/videos')}
      />
    </div>
  );

  const studentNav = [
    { path: '/student/dashboard', label: t('nav.smartJobs'), icon: Search },
    { path: '/student/videos', label: t('nav.skillVideos'), icon: PlayCircle },
    { path: '/student/ats', label: t('nav.atsResume'), icon: FileText },
    { path: '/student/applications', label: t('nav.applications'), icon: LayoutDashboard },
    { path: '/student/profile', label: t('nav.profile'), icon: UserCheck },
    { path: '/student/cover-letter', label: t('nav.coverLetter'), icon: FileEdit },
    { path: '/student/roadmap', label: t('nav.roadmap'), icon: Compass },
  ];

  const employerNav = [
    { path: '/employer/dashboard', label: t('nav.hrPortal'), icon: Briefcase },
  ];

  const adminNav = [
    { path: '/admin/dashboard', label: t('nav.adminQueue'), icon: ShieldCheck },
  ];

  const studentJobsNode = (
    <div className="space-y-4">
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs">
          <div className="font-bold text-white">{t('student.resumeUploadTitle')}</div>
          <div className="text-slate-400">{resumeFileName ? `${t('common.uploadedPrefix')} ${resumeFileName}` : t('student.resumeUploadHint')}</div>
        </div>
        <label className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white cursor-pointer hover:bg-blue-500">
          <Upload className="h-4 w-4" /> {t('student.uploadBtn')}
          <input type="file" accept=".pdf,.docx" onChange={handleUploadResume} className="hidden" />
        </label>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {jobs.map((job) => (
          <div key={job.id} className="glass-panel rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-emerald-400">{job.companyName}</div>
              <h3 className="text-base font-bold text-white">{job.title}</h3>
              <div className="text-xs text-slate-300">{job.location} · {formatSalaryLpa(job)}</div>
              <div className="text-[11px] text-slate-400 pt-1">{job.skillsRequired}</div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => applyToJob(job.id)} className="flex-1 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:brightness-110">
                {t('student.applyNow')}
              </button>
              <button type="button" onClick={() => setCareerFitJobId(job.id)} className="rounded-xl border border-blue-500/40 bg-blue-500/10 px-2.5 py-2 text-xs font-bold text-blue-300 hover:bg-blue-500/20">
                {t('careerfit.checkBtn')}
              </button>
              <button type="button" onClick={() => saveJob(job.id)} className="rounded-xl border border-slate-700 p-2 text-slate-300 hover:text-rose-400">
                <Heart className={`h-4 w-4 ${savedIds.has(job.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const studentAppsNode = (
    <div className="glass-panel rounded-2xl p-5 space-y-3">
      <h3 className="text-sm font-bold text-white flex items-center gap-2"><Sparkles className="h-4 w-4 text-emerald-400" /> {t('student.trackerTitle')} ({applications.length})</h3>
      {applications.map((a) => (
        <div key={a.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex items-center justify-between text-xs">
          <div>
            <div className="font-bold text-white">{a.job?.title} @ {a.job?.companyName}</div>
            <div className="text-slate-400">{a.job?.location}</div>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">{t(`student.statuses.${a.status}`, a.status)}</span>
        </div>
      ))}
    </div>
  );

  return (
    <Routes>
      <Route path="/" element={PublicShowcase} />
      <Route
        path="/login"
        element={
          user ? (
            <Navigate replace to={getHomeRouteForRole(user.role)} />
          ) : (
            <div className="min-h-screen flex items-center justify-center p-4">
              <AuthModal open initialMode="login" onClose={() => navigate('/')} onAuthenticated={handleAuthenticated} />
            </div>
          )
        }
      />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* STUDENT ISOLATED ROUTES */}
      <Route path="/student" element={<Navigate replace to="/student/dashboard" />} />
      <Route path="/student/dashboard" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, studentJobsNode)}</RoleGuard>} />
      <Route path="/student/videos" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, <SkillVideosView onRequestUnlock={(cfg) => setUpiModal({ open: true, ...cfg })} />)}</RoleGuard>} />
      <Route path="/student/ats" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, <AtsResumeView onRequestUnlock={(cfg) => setUpiModal({ open: true, ...cfg })} />)}</RoleGuard>} />
      <Route path="/student/applications" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, studentAppsNode)}</RoleGuard>} />
      <Route path="/student/profile" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, <StudentProfileView />)}</RoleGuard>} />
      <Route path="/student/cover-letter" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, <CoverLetterView jobs={jobs} user={user} />)}</RoleGuard>} />
      <Route path="/student/roadmap" element={<RoleGuard user={user} allowedRole="STUDENT">{renderWorkspaceShell(studentNav, <RoadmapView user={user} />)}</RoleGuard>} />

      {/* EMPLOYER ISOLATED ROUTES */}
      <Route path="/employer" element={<Navigate replace to="/employer/dashboard" />} />
      <Route path="/employer/dashboard" element={<RoleGuard user={user} allowedRole="EMPLOYER">{renderWorkspaceShell(employerNav, <EmployerWorkspace user={user} />)}</RoleGuard>} />

      {/* ADMIN ISOLATED ROUTES */}
      <Route path="/admin" element={<Navigate replace to="/admin/dashboard" />} />
      <Route path="/admin/dashboard" element={<RoleGuard user={user} allowedRole="ADMIN">{renderWorkspaceShell(adminNav, <AdminWorkspace />)}</RoleGuard>} />

      <Route path="*" element={<Navigate replace to={user ? getHomeRouteForRole(user.role) : '/'} />} />
    </Routes>
  );
}

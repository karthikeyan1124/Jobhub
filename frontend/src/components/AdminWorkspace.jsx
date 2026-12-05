import React, { useEffect, useState } from 'react';
import {
  Activity, Briefcase, Building2, CheckCircle2, CreditCard,
  FileText, RefreshCw, ShieldCheck, Users, XCircle
} from 'lucide-react';
import { apiFetch } from '../api';

export default function AdminWorkspace() {
  const [tab, setTab] = useState('overview'); // 'overview' | 'users' | 'employers' | 'jobs' | 'applications' | 'payments' | 'audit'
  const [overview, setOverview] = useState({});
  const [companies, setCompanies] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [users, setUsers] = useState([]);
  const [applications, setApplications] = useState([]);
  const [payments, setPayments] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [reports, setReports] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userPage, setUserPage] = useState(0);
  const [jobSearch, setJobSearch] = useState('');
  const [appSearch, setAppSearch] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState('');

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    if (loading) return;
    setLoading(true);
    setErr('');
    try {
      const results = await Promise.allSettled([
        apiFetch('/api/admin/overview'),
        apiFetch('/api/admin/companies'),
        apiFetch('/api/admin/jobs'),
        apiFetch('/api/admin/users'),
        apiFetch('/api/admin/applications'),
        apiFetch('/api/admin/payments'),
        apiFetch('/api/admin/subscriptions'),
        apiFetch('/api/admin/reports'),
        apiFetch('/api/admin/audit-logs'),
      ]);
      const [ov, comps, jb, us, apps, pays, subs, reps, logs] = results;
      if (ov.status === 'fulfilled') setOverview(ov.value || {});
      if (comps.status === 'fulfilled') setCompanies(Array.isArray(comps.value) ? comps.value : []);
      if (jb.status === 'fulfilled') setJobs(Array.isArray(jb.value) ? jb.value : []);
      if (us.status === 'fulfilled') setUsers(Array.isArray(us.value) ? us.value : []);
      if (apps.status === 'fulfilled') setApplications(Array.isArray(apps.value) ? apps.value : []);
      if (pays.status === 'fulfilled') setPayments(Array.isArray(pays.value) ? pays.value : []);
      if (subs.status === 'fulfilled') setSubscriptions(Array.isArray(subs.value) ? subs.value : []);
      if (reps.status === 'fulfilled') setReports(Array.isArray(reps.value) ? reps.value : []);
      if (logs.status === 'fulfilled') setAuditLogs(Array.isArray(logs.value) ? logs.value : []);

      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0) {
        setErr(failed[0].reason?.message || 'Some admin data failed to load.');
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const approveEmployer = async (userId) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await apiFetch(`/api/admin/employers/${userId}/approve`, { method: 'PATCH' });
      setMsg('Employer approved and verified.');
      loadAll();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const rejectEmployer = async (userId) => {
    if (busy) return;
    const reason = window.prompt('Rejection reason:', 'Corporate verification declined.');
    if (!reason) return;
    setBusy(true);
    setErr('');
    try {
      await apiFetch(`/api/admin/employers/${userId}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      });
      setMsg('Employer rejected.');
      loadAll();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const toggleUserStatus = async (userId) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await apiFetch(`/api/admin/users/${userId}/toggle-status`, { method: 'PUT' });
      setMsg('User account status updated.');
      loadAll();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const approveJob = async (jobId) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await apiFetch(`/api/admin/jobs/${jobId}/approve`, { method: 'PUT' });
      setMsg('Job approved.');
      loadAll();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const toggleJobActive = async (jobId) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await apiFetch(`/api/admin/jobs/${jobId}/toggle-active`, { method: 'PUT' });
      setMsg('Job active status updated.');
      loadAll();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const pendingEmployers = companies.filter((c) => c.verificationStatus === 'PENDING');
  const capturedRevenue = payments
    .filter((p) => p.status === 'CAPTURED')
    .reduce((sum, p) => sum + (Number(p.amountInr) || 0), 0);

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    const matchQ = !q || (u.fullName || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q);
    const matchR = !userRoleFilter || String(u.role || '').toUpperCase() === userRoleFilter;
    return matchQ && matchR;
  });
  const pagedUsers = filteredUsers.slice(userPage * 8, userPage * 8 + 8);
  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / 8));

  const filteredJobs = jobs.filter((j) => {
    const q = jobSearch.trim().toLowerCase();
    return !q || (j.title || '').toLowerCase().includes(q) || (j.companyName || '').toLowerCase().includes(q);
  });

  const filteredApps = applications.filter((a) => {
    const q = appSearch.trim().toLowerCase();
    const matchQ = !q || (a.jobTitle || '').toLowerCase().includes(q) || (a.companyName || '').toLowerCase().includes(q) || (a.studentName || '').toLowerCase().includes(q);
    const matchS = !appStatusFilter || a.status === appStatusFilter;
    return matchQ && matchS;
  });

  const filteredPayments = payments.filter((p) => !payStatusFilter || p.status === payStatusFilter);

  return (
    <div className="space-y-5">
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-white">Admin Control Center</h2>
          <p className="text-xs text-slate-400">Manage users, employer verifications, jobs, payments, and audit logs.</p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading || busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-slate-500 disabled:opacity-50 transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Overview', icon: ShieldCheck },
          { id: 'users', label: `Users (${users.length})`, icon: Users },
          { id: 'employers', label: `Employers (${pendingEmployers.length} pending)`, icon: Building2 },
          { id: 'jobs', label: `Jobs (${jobs.length})`, icon: Briefcase },
          { id: 'applications', label: `Applications (${applications.length})`, icon: FileText },
          { id: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
          { id: 'audit', label: `Reports & Audit (${auditLogs.length})`, icon: Activity },
        ].map((tb) => {
          const Icon = tb.icon;
          const active = tab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                active ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-slate-500'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tb.label}</span>
            </button>
          );
        })}
      </div>

      {msg && <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300">{msg}</div>}
      {err && <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-300">{err}</div>}

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Total Students', overview.totalStudents ?? 0],
              ['Total Employers', overview.totalEmployers ?? 0],
              ['Pending Approvals', pendingEmployers.length],
              ['Total Jobs', overview.totalJobs ?? jobs.length],
              ['Active Jobs', overview.activeJobs ?? 0],
              ['Applications', overview.totalApplications ?? applications.length],
              ['Payments', payments.length],
              ['Revenue Collected', `₹${capturedRevenue}`],
            ].map(([lbl, val]) => (
              <div key={lbl} className="glass-panel rounded-2xl p-4">
                <div className="text-xs text-slate-400">{lbl}</div>
                <div className="text-2xl font-extrabold text-white mt-1">{val}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-panel rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            <input placeholder="Search name or email..." value={userSearch} onChange={(e) => { setUserSearch(e.target.value); setUserPage(0); }} className="flex-1 min-w-[200px] rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white" />
            <select value={userRoleFilter} onChange={(e) => { setUserRoleFilter(e.target.value); setUserPage(0); }} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white">
              <option value="">All Roles</option>
              <option value="STUDENT">STUDENT</option>
              <option value="HR">EMPLOYER (HR)</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>
          <div className="space-y-2">
            {pagedUsers.map((u) => (
              <div key={u.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white">{u.fullName} <span className="text-slate-400 font-normal">({u.role})</span></div>
                  <div className="text-slate-400">{u.email} · {u.accountStatus}</div>
                </div>
                <button type="button" onClick={() => toggleUserStatus(u.id)} className={`px-3 py-1 rounded-lg font-bold ${u.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
                  {u.enabled ? 'Enabled (Suspend)' : 'Disabled (Activate)'}
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-center gap-2">
            <button type="button" disabled={userPage <= 0} onClick={() => setUserPage(userPage - 1)} className="px-3 py-1 rounded-lg border border-slate-700 text-slate-300 disabled:opacity-40">Prev</button>
            <span className="text-slate-400">Page {userPage + 1} / {totalUserPages}</span>
            <button type="button" disabled={userPage + 1 >= totalUserPages} onClick={() => setUserPage(userPage + 1)} className="px-3 py-1 rounded-lg border border-slate-700 text-slate-300 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      {tab === 'employers' && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-white">Employer Verification Queue</h3>
          {companies.map((c) => (
            <div key={c.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-white">{c.companyName} <span className="text-slate-400 font-normal">({c.domain || 'corp'})</span></div>
                <div className="text-slate-400">HR: {c.user?.email} · GSTIN: {c.gstin || 'N/A'} · Status: <strong className="text-white">{c.verificationStatus}</strong></div>
              </div>
              {c.verificationStatus === 'PENDING' && c.user?.id && (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => approveEmployer(c.user.id)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button type="button" onClick={() => rejectEmployer(c.user.id)} className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-500/40 px-3 py-1.5 font-bold text-rose-300">
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'jobs' && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <input placeholder="Search job title or company..." value={jobSearch} onChange={(e) => setJobSearch(e.target.value)} className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white" />
          <div className="space-y-2">
            {filteredJobs.map((j) => (
              <div key={j.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white">{j.title} <span className="text-slate-400 font-normal">@ {j.companyName}</span></div>
                  <div className="text-slate-400">{j.location} · Approved: {String(j.approved)} · Active: {String(j.active)}</div>
                </div>
                <div className="flex gap-2">
                  {!j.approved && <button type="button" onClick={() => approveJob(j.id)} className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold">Approve</button>}
                  <button type="button" onClick={() => toggleJobActive(j.id)} className="px-3 py-1 rounded-lg bg-slate-800 text-slate-200 font-bold">{j.active ? 'Deactivate' : 'Activate'}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'applications' && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <input placeholder="Search job, company, or student..." value={appSearch} onChange={(e) => setAppSearch(e.target.value)} className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white" />
            <select value={appStatusFilter} onChange={(e) => setAppStatusFilter(e.target.value)} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white">
              <option value="">All Statuses</option>
              {['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            {filteredApps.map((a) => (
              <div key={a.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white">{a.studentName} <span className="text-slate-400 font-normal">({a.studentEmail})</span></div>
                  <div className="text-slate-400">{a.jobTitle} @ {a.companyName}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 font-bold">{a.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Payment Transactions (Read-Only)</h3>
            <select value={payStatusFilter} onChange={(e) => setPayStatusFilter(e.target.value)} className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-white">
              <option value="">All Statuses</option>
              <option value="CREATED">PENDING (CREATED)</option>
              <option value="CAPTURED">CAPTURED</option>
              <option value="FAILED">FAILED</option>
            </select>
          </div>
          <div className="space-y-2">
            {filteredPayments.map((p) => (
              <div key={p.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-white">{p.orderId} · ₹{p.amountInr} ({p.purpose})</div>
                  <div className="text-slate-400">Ref: {p.referenceId || 'N/A'} · Mode: {p.mode}</div>
                </div>
                <span className={`px-2.5 py-1 rounded-full font-bold ${p.status === 'CAPTURED' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>{p.status}</span>
              </div>
            ))}
          </div>
          <div className="text-slate-400 pt-2">Active Subscriptions: {subscriptions.length}</div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="grid lg:grid-cols-2 gap-4 text-xs">
          <div className="glass-panel rounded-2xl p-5 space-y-2">
            <h3 className="text-sm font-bold text-white">Job Reports ({reports.length})</h3>
            {reports.length === 0 ? <div className="text-slate-400">No reports.</div> : reports.map((r) => (
              <div key={r.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
                <div className="font-bold text-white">{r.reason}</div>
                <div className="text-slate-400">Status: {r.status}</div>
              </div>
            ))}
          </div>
          <div className="glass-panel rounded-2xl p-5 space-y-2 max-h-96 overflow-y-auto">
            <h3 className="text-sm font-bold text-white">Audit Logs ({auditLogs.length})</h3>
            {auditLogs.slice(0, 30).map((l) => (
              <div key={l.id} className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                <span className="font-bold text-emerald-400">{l.action}</span> · <span className="text-slate-300">{l.details}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

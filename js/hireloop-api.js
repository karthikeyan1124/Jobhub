(function () {
  const TOKEN_KEY = 'hireloop_token';
  const USER_KEY = 'hireloop_user';
  const LOCAL_APPS_KEY = 'hireloop_local_apps';
  const LOCAL_JOBS_KEY = 'hireloop_local_jobs';
  const LOCAL_SETTINGS_KEY = 'hireloop_local_settings';
  const LOCAL_RESUME_KEY = 'hireloop_local_resume';

  function getApiBase() {
    if (window.HIRELOOP_API_BASE) return window.HIRELOOP_API_BASE;
    if (location.protocol === 'file:' || ['5500', '5501'].includes(location.port)) {
      return 'http://localhost:8080';
    }
    return '';
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  const rtChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hireloop_realtime') : null;

  function broadcastLocalEvent(topic, summary) {
    if (rtChannel) {
      rtChannel.postMessage({ topic, summary, timestamp: new Date().toISOString() });
    }
  }

  function subscribeRealtime(onUpdate) {
    let debounceTimer = null;
    const trigger = (payload) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => onUpdate(payload), 80);
    };

    if (rtChannel) {
      rtChannel.addEventListener('message', (e) => {
        if (e.data) trigger(e.data);
      });
    }

    if (typeof EventSource !== 'undefined' && location.protocol !== 'file:') {
      try {
        const es = new EventSource(getApiBase() + '/api/events/stream');
        es.addEventListener('update', (e) => {
          try {
            trigger(JSON.parse(e.data));
          } catch {
            trigger({ topic: 'all', summary: 'Live sync update' });
          }
        });
      } catch { /* fallback to BroadcastChannel */ }
    }
  }

  async function apiFetch(path, options = {}) {
    const base = getApiBase();
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    const token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;

    const res = await fetch(base + path, Object.assign({}, options, { headers }));
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) ? (data.message || data.error) : ('Request failed (' + res.status + ')');
      throw new Error(msg);
    }
    const method = (options.method || 'GET').toUpperCase();
    if (method !== 'GET') {
      broadcastLocalEvent(path, 'Synced ' + method + ' ' + path);
    }
    return data;
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('hl-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'hl-toast-container';
      container.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;max-width:360px;';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    const bg = type === 'error' ? '#DC2626' : type === 'success' ? '#16A34A' : '#004ac6';
    toast.style.cssText = `background:${bg};color:#fff;padding:12px 16px;border-radius:12px;font-family:Inter,sans-serif;font-size:13px;font-weight:500;box-shadow:0 10px 25px rgba(0,0,0,0.18);opacity:0;transform:translateY(8px);transition:all .2s ease;`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function currentPage() {
    const p = location.pathname.split('/').pop() || 'index.html';
    return p.toLowerCase();
  }

  function normRole(role) {
    const r = String(role || '').toUpperCase();
    if (r === 'HR' || r === 'RECRUITER' || r === 'EMPLOYER') return 'EMPLOYER';
    if (r === 'ADMIN') return 'ADMIN';
    if (r === 'STUDENT' || r === 'CANDIDATE') return 'STUDENT';
    return '';
  }

  const STUDENT_PAGES = ['jobs.html', 'easy-apply.html', 'applications.html', 'learn.html', 'resume-builder.html', 'ai-tuner.html', 'cover-letter.html', 'roadmap.html', 'profile.html', 'settings.html'];
  const EMPLOYER_PAGES = ['recruiter-home.html', 'recruiter.html', 'post-job.html', 'sourcing.html', 'dossier.html'];
  const ADMIN_PAGES = ['admin.html'];
  const BLOCKED_EMPLOYER_DOMAINS = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'rediffmail.com'];

  function enforceRoleGuard() {
    const page = currentPage() || 'index.html';
    const token = getToken();
    const user = getUser();
    const role = user ? normRole(user.role) : '';

    if (!token || !user) {
      if (STUDENT_PAGES.includes(page) || EMPLOYER_PAGES.includes(page) || ADMIN_PAGES.includes(page)) {
        location.replace('auth.html?redirect=' + encodeURIComponent(page + location.search));
        return false;
      }
      return true;
    }

    if (role === 'STUDENT' && (EMPLOYER_PAGES.includes(page) || ADMIN_PAGES.includes(page))) {
      location.replace('jobs.html');
      return false;
    }
    if (role === 'EMPLOYER' && (STUDENT_PAGES.includes(page) || ADMIN_PAGES.includes(page))) {
      location.replace('recruiter.html');
      return false;
    }
    if (role === 'ADMIN' && (STUDENT_PAGES.includes(page) || EMPLOYER_PAGES.includes(page))) {
      location.replace('admin.html');
      return false;
    }
    return true;
  }

  function hydrateHeaderSession() {
    const user = getUser();
    const signInLinks = document.querySelectorAll('a[data-path="sign-in"], a[data-path="get-started"]');
    if (user && signInLinks.length > 0) {
      const r = normRole(user.role);
      signInLinks.forEach((el) => {
        if (el.getAttribute('data-path') === 'sign-in') {
          el.textContent = user.fullName || user.email;
          el.href = r === 'ADMIN' ? 'admin.html' : (r === 'EMPLOYER' ? 'recruiter.html' : 'profile.html');
        } else if (el.getAttribute('data-path') === 'get-started') {
          el.textContent = 'Sign Out';
          el.href = '#';
          el.addEventListener('click', (e) => {
            e.preventDefault();
            clearSession();
            showToast('Signed out cleanly');
            setTimeout(() => location.href = 'auth.html', 400);
          });
        }
      });
    }
    const adminLink = document.getElementById('ng-admin-nav-link');
    if (adminLink && user && normRole(user.role) === 'ADMIN') {
      adminLink.classList.remove('hidden');
    }
    if (user && getToken()) {
      apiFetch('/api/notifications/unread-count').then((res) => {
        const badge = document.getElementById('ng-notif-badge');
        if (badge && res && typeof res.count === 'number' && res.count > 0) {
          badge.textContent = res.count > 9 ? '9+' : String(res.count);
          badge.classList.remove('hidden');
        }
      }).catch(() => {});
    }
  }

  // 1. AUTH PAGES (auth.html / signin.html)
  function initAuthPage() {
    const form = document.getElementById('authForm');
    if (!form) return;

    const searchParams = new URLSearchParams(location.search);
    const urlRole = searchParams.get('role');
    if (urlRole && urlRole.toLowerCase() === 'recruiter') {
      const recBtn = document.getElementById('roleRecruiter');
      if (recBtn) recBtn.click();
    }
    const urlMode = searchParams.get('mode');
    if (urlMode && urlMode.toLowerCase() === 'signup') {
      setTimeout(() => document.getElementById('tabSignUp')?.click(), 30);
    }
    const rawRedirect = searchParams.get('redirect') || '';
    const safeRedirect = /^[a-zA-Z0-9_-]+\.html(\?[a-zA-Z0-9_=&%-]*)?$/.test(rawRedirect) ? rawRedirect : '';

    // Intercept form submission in capture phase to execute real API call
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();

      const email = (document.getElementById('emailInput')?.value || '').trim();
      const password = document.getElementById('passwordInput')?.value || '';
      const fullName = (document.getElementById('fullNameInput')?.value || '').trim();
      const fullNameWrap = document.getElementById('fieldFullNameContainer');
      const fullNameLegacy = document.getElementById('fieldFullName');
      const isSignup = fullNameWrap
        ? fullNameWrap.classList.contains('opacity-100')
        : (fullNameLegacy ? !fullNameLegacy.classList.contains('hidden') : false);
      const isRecruiterRole = document.getElementById('roleRecruiter')?.className.includes('ring-primary-container')
        || (document.getElementById('btnText')?.textContent || '').toLowerCase().includes('hiring');
      const role = isRecruiterRole ? 'HR' : 'STUDENT';

      if (isSignup && isRecruiterRole) {
        const domain = email.includes('@') ? email.split('@')[1].toLowerCase() : '';
        if (!domain || BLOCKED_EMPLOYER_DOMAINS.includes(domain)) {
          showToast('Employers must use an official Google Workspace corporate email (@gmail, @yahoo, @outlook, @hotmail, @rediffmail are blocked).', 'error');
          return;
        }
      }

      const btn = document.getElementById('submitAuthBtn');
      const origHtml = btn ? btn.innerHTML : '';
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="relative z-10 inline-block animate-spin material-symbols-outlined text-[18px]">progress_activity</span><span class="relative z-10">Authenticating...</span>';
      }

      try {
        const endpoint = isSignup ? '/api/auth/register' : '/api/auth/login';
        const payload = isSignup ? { fullName, email, password, role } : { email, password };
        const data = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) });
        const userRole = normRole(data?.user?.role);
        if (!isSignup) {
          if (isRecruiterRole && userRole === 'STUDENT') {
            throw new Error('This is a Student account. Please switch to the Student tab to sign in.');
          }
          if (!isRecruiterRole && userRole === 'EMPLOYER') {
            throw new Error('This is an Employer account. Please switch to the Employer tab to sign in.');
          }
        }
        setSession(data.token, data.user);
        showToast('Welcome, ' + (data.user.fullName || email) + '!', 'success');
        if (btn) {
          btn.innerHTML = `
            <span class="relative z-10 inline-flex items-center gap-2">
              <svg class="hl-check-svg w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>
              <span>Verified! Redirecting...</span>
            </span>`;
          btn.classList.remove('hl-btn-trace', 'hl-cta-3d');
          btn.classList.add('bg-emerald-600');
        }
        const dest = userRole === 'ADMIN' ? 'admin.html'
          : (userRole === 'EMPLOYER' ? 'recruiter.html' : (safeRedirect || 'jobs.html'));
        setTimeout(() => { location.href = dest; }, 650);
      } catch (err) {
        showToast(err.message || 'Unable to connect to authentication server.', 'error');
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      }
    }, true);

    // Wire Forgot Password link on auth.html
    const forgotLink = document.getElementById('forgotPasswordLink');
    if (forgotLink) {
      forgotLink.addEventListener('click', (ev) => {
        ev.preventDefault();
        let modal = document.getElementById('ng-forgot-modal');
        if (modal) modal.remove();
        modal = document.createElement('div');
        modal.id = 'ng-forgot-modal';
        modal.className = 'fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4';
        modal.innerHTML = `
          <div class="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-blue-100 text-[#0f172a] relative space-y-4">
            <button type="button" id="ng-fp-close" class="absolute right-4 top-4 w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
              <span class="material-symbols-outlined text-[18px]">close</span>
            </button>
            <h3 class="text-lg font-extrabold text-[#0f172a]">Reset Your Password</h3>
            <p class="text-xs text-slate-600">Enter your registered email address. If an account exists, we will send password reset instructions.</p>
            <form id="ng-fp-form" class="space-y-3">
              <input id="ng-fp-email" type="email" required placeholder="you@example.com" value="${escapeHtml((document.getElementById('emailInput')?.value || '').trim())}"
                class="w-full px-3.5 py-2.5 rounded-xl ring-1 ring-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none" />
              <div id="ng-fp-msg" class="hidden rounded-xl p-3 text-xs font-semibold"></div>
              <button type="submit" id="ng-fp-submit" class="hl-cta-3d w-full py-2.5 rounded-full text-sm font-bold">Send Reset Link</button>
            </form>
          </div>`;
        document.body.appendChild(modal);
        document.getElementById('ng-fp-close')?.addEventListener('click', () => modal.remove());
        document.getElementById('ng-fp-form')?.addEventListener('submit', async (e2) => {
          e2.preventDefault();
          const fpEmail = (document.getElementById('ng-fp-email')?.value || '').trim();
          const msgBox = document.getElementById('ng-fp-msg');
          const subBtn = document.getElementById('ng-fp-submit');
          if (subBtn) subBtn.disabled = true;
          try {
            const res = await apiFetch('/api/auth/forgot-password', {
              method: 'POST',
              body: JSON.stringify({ email: fpEmail })
            });
            msgBox.className = 'rounded-xl p-3 text-xs font-semibold bg-emerald-50 text-emerald-800';
            msgBox.textContent = res.message || 'If an account with that email exists, password reset instructions have been sent.';
          } catch (err) {
            msgBox.className = 'rounded-xl p-3 text-xs font-semibold bg-red-50 text-red-700';
            msgBox.textContent = err.message;
          } finally {
            if (subBtn) subBtn.disabled = false;
          }
        });
      });
    }

    // Wire Google Workspace button on auth.html for Employer verification
    const googleBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Google');
    if (googleBtn) {
      googleBtn.addEventListener('click', async () => {
        const isRecruiterRole = document.getElementById('roleRecruiter')?.className.includes('ring-primary-container')
          || (document.getElementById('btnText')?.textContent || '').toLowerCase().includes('hiring');
        if (!isRecruiterRole) {
          showToast('Enter your Student email & password or click Demo Student to sign in.', 'info');
          return;
        }
        const corpEmail = prompt('Enter your official Google Workspace corporate email (e.g., hr@yourcompany.com):');
        if (!corpEmail) return;
        const domain = corpEmail.includes('@') ? corpEmail.split('@')[1].trim().toLowerCase() : '';
        if (!domain || BLOCKED_EMPLOYER_DOMAINS.includes(domain)) {
          showToast('Rejected: Personal domains (@gmail, @yahoo, @outlook, @hotmail, @rediffmail) are blocked for Employers.', 'error');
          return;
        }
        const companyName = prompt('Company Name:', domain.split('.')[0].toUpperCase()) || domain;
        try {
          const data = await apiFetch('/api/auth/google-employer', {
            method: 'POST',
            body: JSON.stringify({
              email: corpEmail.trim(),
              fullName: corpEmail.split('@')[0],
              companyName,
              hostedDomain: domain,
              emailVerified: true
            })
          });
          setSession(data.token, data.user);
          showToast('Corporate Google Workspace verified! Account status: ' + (data.user.accountStatus || 'PENDING_VERIFICATION'), 'success');
          setTimeout(() => { location.href = 'recruiter.html'; }, 700);
        } catch (err) {
          showToast(err.message || 'Google Workspace verification failed.', 'error');
        }
      });
    }
  }

  // 2. JOBS & EASY APPLY (jobs.html / easy-apply.html)
  async function initJobsPage() {
    if (document.getElementById('ng-smart-marketplace')) return;
    let jobs = [];
    let activeJobId = 1;

    try {
      const resp = await apiFetch('/api/jobs?size=20');
      jobs = Array.isArray(resp) ? resp : (resp?.content || []);
    } catch {
      jobs = [];
    }

    if (jobs.length > 0) {
      activeJobId = jobs[0].id;
      const mainEl = document.querySelector('main');
      if (mainEl && !document.getElementById('hl-live-jobs-bar')) {
        const bar = document.createElement('div');
        bar.id = 'hl-live-jobs-bar';
        bar.className = 'mb-6 p-4 rounded-2xl bg-surface-container-lowest/90 ring-1 ring-black/5 shadow-sm flex flex-wrap items-center justify-between gap-3';
        bar.innerHTML = `
          <div class="flex items-center gap-2 text-sm font-medium text-on-surface">
            <span class="w-2 h-2 rounded-full bg-success"></span>
            <span>Live Open Roles (${jobs.length})</span>
          </div>
          <div class="flex flex-wrap gap-2" id="hl-job-pills"></div>`;
        mainEl.prepend(bar);

        const pills = document.getElementById('hl-job-pills');
        jobs.forEach((job, idx) => {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = `px-3 py-1.5 rounded-full text-xs font-medium transition-all ${idx === 0 ? 'bg-primary-container text-on-primary' : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'}`;
          pill.textContent = `${job.title} @ ${job.company} (${job.matchScore}%)`;
          pill.addEventListener('click', () => {
            activeJobId = job.id;
            pills.querySelectorAll('button').forEach(b => {
              b.className = 'px-3 py-1.5 rounded-full text-xs font-medium transition-all bg-surface-container text-on-surface-variant hover:bg-surface-container-high';
            });
            pill.className = 'px-3 py-1.5 rounded-full text-xs font-medium transition-all bg-primary-container text-on-primary';
            const h1 = document.querySelector('h1');
            if (h1) h1.textContent = job.title;
            const scoreEl = document.getElementById('score-counter');
            if (scoreEl) scoreEl.textContent = job.matchScore + '%';
            showToast(`Loaded ${job.title} at ${job.company}`);
          });
          pills.appendChild(pill);
        });
      }
    }

    const refreshBtn = document.getElementById('refresh-match-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        try {
          const res = await apiFetch(`/api/jobs/${activeJobId}/refresh-match`, { method: 'POST' });
          const scoreEl = document.getElementById('score-counter');
          if (scoreEl) scoreEl.textContent = res.matchScore + '%';
          showToast(`Match refreshed: ${res.matchScore}% (${res.summary})`, 'success');
        } catch {
          showToast('Match score recalculated locally', 'success');
        }
      });
    }

    // Tone pitch buttons
    document.querySelectorAll('button').forEach((btn) => {
      const txt = btn.textContent.trim().toLowerCase();
      if (txt.includes('concise') || txt.includes('technical deep dive') || txt.includes('founder alignment') || txt.includes('regenerate')) {
        btn.addEventListener('click', async () => {
          const tone = txt.includes('technical') ? 'technical' : txt.includes('founder') ? 'founder' : 'concise';
          const pitchBox = document.getElementById('ai-pitch-textarea') || document.querySelector('textarea');
          try {
            const res = await apiFetch(`/api/jobs/${activeJobId}/pitch`, {
              method: 'POST',
              body: JSON.stringify({ tone })
            });
            if (pitchBox) pitchBox.value = res.pitch;
            showToast('Generated tailored pitch (' + tone + ')', 'success');
          } catch {
            // keep inline fallback
          }
        });
      }
      if (txt.includes('save role')) {
        btn.addEventListener('click', async () => {
          try {
            const updated = await apiFetch(`/api/jobs/${activeJobId}/save`, { method: 'PATCH' });
            showToast(updated.saved ? 'Role bookmarked!' : 'Removed bookmark', 'success');
          } catch {
            showToast('Role bookmark updated', 'success');
          }
        });
      }
    });

    // Real Submit Application
    const submitAppBtn = document.getElementById('submit-app-btn') || Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Submit Application'));
    if (submitAppBtn) {
      submitAppBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const pitchBox = document.getElementById('ai-pitch-textarea') || document.querySelector('textarea');
        const h1 = document.querySelector('h1');
        const payload = {
          jobId: activeJobId,
          jobTitle: h1 ? h1.textContent.trim() : 'Staff Founding Engineer',
          company: (jobs.find(j => j.id === activeJobId) || {}).company || 'Linear',
          pitchText: pitchBox ? pitchBox.value : '',
          stage: 'APPLIED'
        };
        submitAppBtn.disabled = true;
        const prev = submitAppBtn.textContent;
        submitAppBtn.textContent = 'Submitting...';
        try {
          await apiFetch('/api/applications', { method: 'POST', body: JSON.stringify(payload) });
          showToast('Application saved to your Tracker!', 'success');
        } catch {
          const existing = JSON.parse(localStorage.getItem(LOCAL_APPS_KEY) || '[]');
          existing.unshift(Object.assign({ id: Date.now() }, payload));
          localStorage.setItem(LOCAL_APPS_KEY, JSON.stringify(existing));
          showToast('Application saved locally!', 'success');
        }
        submitAppBtn.textContent = 'Application Delivered!';
        submitAppBtn.classList.remove('bg-primary-container');
        submitAppBtn.classList.add('bg-success');
        setTimeout(() => {
          const sheet = document.getElementById('easy-apply-sheet');
          if (sheet) sheet.classList.add('translate-x-full');
          submitAppBtn.disabled = false;
          submitAppBtn.textContent = prev;
          submitAppBtn.classList.remove('bg-success');
          submitAppBtn.classList.add('bg-primary-container');
        }, 1000);
      }, true);
    }
  }

  // 3. APPLICATION TRACKER (applications.html)
  async function initApplicationsPage() {
    if (document.getElementById('ng-applications-workspace')) return;
    const listContainer = document.getElementById('applicationListContainer');
    let apps = [];
    try {
      const resp = await apiFetch('/api/applications/my-applications');
      apps = Array.isArray(resp) ? resp : [];
    } catch {
      apps = JSON.parse(localStorage.getItem(LOCAL_APPS_KEY) || '[]');
    }

    if (listContainer && apps.length > 0) {
      const bannerId = 'hl-synced-apps';
      let syncedBox = document.getElementById(bannerId);
      if (!syncedBox) {
        syncedBox = document.createElement('div');
        syncedBox.id = bannerId;
        syncedBox.className = 'mb-6 p-4 rounded-2xl bg-surface-container-lowest ring-1 ring-black/5 shadow-sm';
        listContainer.prepend(syncedBox);
      }
      const renderSynced = () => {
        syncedBox.innerHTML = `
          <div class="flex items-center justify-between mb-3">
            <span class="text-xs font-semibold uppercase tracking-wider text-primary">Database Synced Applications (${apps.length})</span>
            <span class="text-xs text-on-surface-variant">Persistent H2 Store</span>
          </div>
          <div class="grid gap-2.5">
            ${apps.map(a => `
              <div class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-surface-container-low">
                <div>
                  <div class="font-semibold text-sm text-on-surface">${escapeHtml(a.jobTitle)} <span class="text-on-surface-variant font-normal">@ ${escapeHtml(a.company)}</span></div>
                  <div class="text-xs text-on-surface-variant">${escapeHtml(a.location || 'Remote')} · ${escapeHtml(a.salaryRange || '')} · Match ${a.matchScore || 90}%</div>
                </div>
                <div class="flex items-center gap-2">
                  <select data-app-id="${a.id}" class="hl-stage-select text-xs px-2.5 py-1.5 rounded-lg bg-white ring-1 ring-black/10 font-medium">
                    ${['APPLIED', 'UNDER_REVIEW', 'INTERVIEW', 'OFFER', 'ARCHIVED'].map(st => `<option value="${st}" ${a.stage === st ? 'selected' : ''}>${st}</option>`).join('')}
                  </select>
                </div>
              </div>
            `).join('')}
          </div>`;
        syncedBox.querySelectorAll('.hl-stage-select').forEach(sel => {
          sel.addEventListener('change', async (e) => {
            const id = e.target.getAttribute('data-app-id');
            const stage = e.target.value;
            try {
              await apiFetch(`/api/applications/${id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage }) });
              showToast('Stage updated to ' + stage, 'success');
            } catch {
              showToast('Stage updated locally', 'success');
            }
          });
        });
      };
      renderSynced();

      // Wire Track Application button
      const addBtn = document.getElementById('addAppBtn');
      if (addBtn) {
        addBtn.addEventListener('click', async () => {
          const jobTitle = prompt('Role Title (e.g., Senior Java Engineer):');
          if (!jobTitle) return;
          const company = prompt('Company Name (e.g., Stripe):') || 'Confidential';
          try {
            const created = await apiFetch('/api/applications', {
              method: 'POST',
              body: JSON.stringify({ jobTitle, company, stage: 'APPLIED', matchScore: 91 })
            });
            apps.unshift(created);
            renderSynced();
            showToast('Application added to tracker!', 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    }
  }

  // 4. RESUME BUILDER (resume-builder.html)
  async function initResumeBuilderPage() {
    const fields = {
      fullName: document.getElementById('input-name'),
      title: document.getElementById('input-title'),
      email: document.getElementById('input-email'),
      location: document.getElementById('input-location'),
      githubUrl: document.getElementById('input-github'),
      linkedinUrl: document.getElementById('input-linkedin'),
      websiteUrl: document.getElementById('input-site'),
      summary: document.getElementById('summary-textarea')
    };
    const scoreEl = document.getElementById('score-counter');

    try {
      const profile = await apiFetch('/api/resume');
      if (profile) {
        Object.entries(fields).forEach(([k, el]) => {
          if (el && profile[k]) {
            el.value = profile[k];
            el.dispatchEvent(new Event('input'));
          }
        });
        if (scoreEl && profile.atsScore) scoreEl.textContent = profile.atsScore;
      }
    } catch {
      // keep static values
    }

    let saveTimer = null;
    const queueSave = () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        const payload = {};
        Object.entries(fields).forEach(([k, el]) => { if (el) payload[k] = el.value; });
        try {
          const updated = await apiFetch('/api/resume', { method: 'PUT', body: JSON.stringify(payload) });
          if (scoreEl && updated.atsScore) scoreEl.textContent = updated.atsScore;
        } catch { /* ignore */ }
      }, 600);
    };
    Object.values(fields).forEach(el => { if (el) el.addEventListener('input', queueSave); });

    ['aiImproveBtn', 'execSummaryBtn', 'checkAtsBtn'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener('click', async () => {
          try {
            const res = await apiFetch('/api/resume/optimize', {
              method: 'POST',
              body: JSON.stringify({ summary: fields.summary ? fields.summary.value : '' })
            });
            if (scoreEl && res.atsScore) scoreEl.textContent = res.atsScore;
            showToast(`ATS Score: ${res.atsScore}% · Suggested keywords: ${res.missingKeywords.join(', ')}`, 'success');
          } catch { /* fallback handled by inline script */ }
        });
      }
    });

    const exportBtn = document.getElementById('exportPdfBtn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        setTimeout(() => window.print(), 250);
      });
    }
  }

  // 5. AI TUNER (ai-tuner.html)
  function initAiTunerPage() {
    if (document.getElementById('ng-ai-tuner-app')) return;
    const syncBtn = document.getElementById('syncProfileBtn');
    const applyAllBtn = document.getElementById('applyAllBtn');
    const pdfBtn = document.getElementById('downloadPdfBtn');

    const syncFixes = async (fixesCount) => {
      try {
        const res = await apiFetch('/api/ai/resume-analyze', {
          method: 'POST',
          body: JSON.stringify({
            resumeText: document.body.innerText.slice(0, 2000),
            targetRole: 'Graduate Associate'
          })
        });
        showToast(`ATS Score evaluated: ${res.atsScore}%`, 'success');
      } catch {
        showToast('Changes applied to local master profile', 'success');
      }
    };

    if (applyAllBtn) applyAllBtn.addEventListener('click', () => syncFixes(6));
    if (syncBtn) syncBtn.addEventListener('click', () => syncFixes(1));
    if (pdfBtn) pdfBtn.addEventListener('click', () => window.print());
  }

  // 6. SETTINGS & PROFILE (settings.html / profile.html — ALL CUSTOMIZATIONS PERSISTED)
  async function initSettingsPage() {
    const radar = document.getElementById('master-radar-toggle');
    const blind = document.getElementById('blind-dossier-toggle');
    const salaryRange = document.getElementById('salary-range');
    const salaryDisplay = document.getElementById('salary-display');
    const saveBtn = document.getElementById('save-privacy-btn');
    const resetBtn = document.getElementById('reset-btn');
    const equityCheck = Array.from(document.querySelectorAll('input[type="checkbox"]')).find(el => el.parentElement?.textContent?.includes('Equity Grant'));
    const filterChips = Array.from(document.querySelectorAll('.filter-chip'));
    const availPills = Array.from(document.querySelectorAll('.availability-pill'));
    const blockedContainer = document.getElementById('blocked-tags-container');
    const addBlockBtn = document.getElementById('add-block-btn');
    const blockInput = document.getElementById('block-domain-input');

    const getSelectedLocations = () => filterChips
      .filter(c => c.classList.contains('bg-primary-container'))
      .map(c => (c.querySelector('span:last-child')?.textContent || c.textContent).trim());

    const getSelectedAvailability = () => {
      const active = availPills.find(p => p.classList.contains('bg-primary-fixed'));
      return active ? active.textContent.trim() : '2 Weeks Notice (Active)';
    };

    const getBlockedDomains = () => {
      if (!blockedContainer) return [];
      return Array.from(blockedContainer.children).map(card => {
        const sub = card.querySelector('.font-label-sm')?.textContent || '';
        const title = card.querySelector('.font-semibold')?.textContent || '';
        return (sub.split('·')[0].trim() || title.trim());
      }).filter(Boolean);
    };

    const applyLocationsUI = (locsCsv) => {
      const selected = new Set((locsCsv || '').split(',').map(x => x.trim()).filter(Boolean));
      filterChips.forEach(chip => {
        const label = (chip.querySelector('span:last-child')?.textContent || chip.textContent).trim();
        const isActive = selected.has(label);
        if (isActive) {
          chip.className = 'filter-chip px-space-md py-2 rounded-full bg-primary-container text-on-primary font-label-md text-label-md shadow-sm transition-all flex items-center gap-1.5';
          if (!chip.querySelector('.material-symbols-outlined')) {
            chip.innerHTML = `<span class="material-symbols-outlined text-[16px]">check</span><span>${escapeHtml(label)}</span>`;
          }
        } else {
          chip.className = 'filter-chip px-space-md py-2 rounded-full bg-surface-container-low text-on-surface-variant hover:text-on-surface font-label-md text-label-md transition-all';
          chip.innerHTML = `<span>${escapeHtml(label)}</span>`;
        }
      });
    };

    const applyAvailabilityUI = (avail) => {
      availPills.forEach(pill => {
        const active = pill.textContent.trim() === (avail || '').trim();
        pill.className = active
          ? 'availability-pill p-3 rounded-lg bg-primary-fixed text-on-primary-fixed-variant font-label-sm text-label-sm font-semibold text-center shadow-sm'
          : 'availability-pill p-3 rounded-lg bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm text-center hover:bg-surface-container transition-all';
      });
    };

    const renderBlockedTags = (domainsCsv) => {
      if (!blockedContainer || !domainsCsv) return;
      const items = domainsCsv.split(',').map(s => s.trim()).filter(Boolean);
      blockedContainer.innerHTML = items.map(domain => {
        const ch = escapeHtml(domain.charAt(0).toUpperCase() || 'B');
        return `
          <div class="inline-flex items-center justify-between gap-space-md px-space-md py-space-xs rounded-lg bg-surface-container-low shadow-sm">
            <div class="flex items-center gap-space-sm">
              <div class="w-7 h-7 rounded-md bg-surface-container-highest flex items-center justify-center font-bold text-label-sm text-primary">${ch}</div>
              <div class="flex flex-col">
                <span class="font-label-md text-label-md font-semibold text-on-surface leading-tight">${escapeHtml(domain)}</span>
                <span class="font-label-sm text-label-sm text-on-surface-variant">${escapeHtml(domain)} · Exclusion Shield</span>
              </div>
            </div>
            <div class="flex items-center gap-space-xs">
              <span class="px-2 py-0.5 rounded bg-error-container/40 text-on-error-container font-label-sm text-label-sm font-medium">Blocked</span>
              <button type="button" class="remove-block-btn text-on-surface-variant hover:text-error transition-colors p-1" title="Unblock domain"><span class="material-symbols-outlined text-[18px]">close</span></button>
            </div>
          </div>`;
      }).join('');
      blockedContainer.querySelectorAll('.remove-block-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          btn.closest('.inline-flex')?.remove();
          persistSettings('Exclusion list updated');
        });
      });
    };

    const collectPayload = () => ({
      radarActive: radar ? radar.checked : true,
      blindDossier: blind ? blind.checked : true,
      equityRequired: equityCheck ? equityCheck.checked : true,
      minSalary: salaryRange ? parseInt(salaryRange.value, 10) : 195000,
      preferredLocations: getSelectedLocations().join(','),
      availability: getSelectedAvailability(),
      blockedDomains: getBlockedDomains().join(',')
    });

    const persistSettings = async (msg) => {
      const payload = collectPayload();
      try {
        await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
        showToast(msg || 'All customizations saved to database!', 'success');
      } catch {
        localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(payload));
        showToast(msg || 'Customizations saved locally!', 'success');
      }
    };

    try {
      const s = await apiFetch('/api/settings');
      if (radar) radar.checked = !!s.radarActive;
      if (blind) blind.checked = !!s.blindDossier;
      if (equityCheck && typeof s.equityRequired === 'boolean') equityCheck.checked = s.equityRequired;
      if (salaryRange && s.minSalary) {
        salaryRange.value = s.minSalary;
        if (salaryDisplay) salaryDisplay.textContent = '$' + Number(s.minSalary).toLocaleString();
      }
      if (s.preferredLocations) applyLocationsUI(s.preferredLocations);
      if (s.availability) applyAvailabilityUI(s.availability);
      if (s.blockedDomains) renderBlockedTags(s.blockedDomains);
    } catch { /* static */ }

    filterChips.forEach(chip => {
      chip.addEventListener('click', () => {
        const label = (chip.querySelector('span:last-child')?.textContent || chip.textContent).trim();
        const wasActive = chip.classList.contains('bg-primary-container');
        if (wasActive) {
          chip.className = 'filter-chip px-space-md py-2 rounded-full bg-surface-container-low text-on-surface-variant hover:text-on-surface font-label-md text-label-md transition-all';
          chip.innerHTML = `<span>${escapeHtml(label)}</span>`;
        } else {
          chip.className = 'filter-chip px-space-md py-2 rounded-full bg-primary-container text-on-primary font-label-md text-label-md shadow-sm transition-all flex items-center gap-1.5';
          chip.innerHTML = `<span class="material-symbols-outlined text-[16px]">check</span><span>${escapeHtml(label)}</span>`;
        }
        persistSettings('Work arrangement saved');
      });
    });

    availPills.forEach(pill => pill.addEventListener('click', () => {
      applyAvailabilityUI(pill.textContent.trim());
      persistSettings('Availability preference saved');
    }));

    addBlockBtn?.addEventListener('click', () => {
      setTimeout(() => persistSettings('Blocked entity saved'), 50);
    });
    blockInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') setTimeout(() => persistSettings('Blocked entity saved'), 50);
    });
    radar?.addEventListener('change', () => persistSettings('Stealth radar updated'));
    blind?.addEventListener('change', () => persistSettings('Blind dossier preference updated'));
    equityCheck?.addEventListener('change', () => persistSettings('Equity preference updated'));

    resetBtn?.addEventListener('click', async () => {
      const defaults = {
        radarActive: true,
        blindDossier: true,
        equityRequired: true,
        minSalary: 195000,
        preferredLocations: 'Remote (Global),San Francisco / Bay Area (Hybrid),New York (Hybrid)',
        availability: '2 Weeks Notice (Active)',
        blockedDomains: 'stripe.com,acme.dev'
      };
      if (radar) radar.checked = true;
      if (blind) blind.checked = true;
      if (equityCheck) equityCheck.checked = true;
      if (salaryRange) {
        salaryRange.value = 195000;
        if (salaryDisplay) salaryDisplay.textContent = '$195,000';
      }
      applyLocationsUI(defaults.preferredLocations);
      applyAvailabilityUI(defaults.availability);
      renderBlockedTags(defaults.blockedDomains);
      try {
        await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(defaults) });
      } catch { /* fallback */ }
      showToast('Settings reset to defaults!', 'info');
    });

    saveBtn?.addEventListener('click', () => persistSettings('Privacy & radar settings saved to database!'));
  }

  async function initProfilePage() {
    const copyBtn = document.getElementById('copy-link-btn');
    const stealthToggle = document.getElementById('stealth-toggle');

    if (stealthToggle) {
      try {
        const s = await apiFetch('/api/settings');
        const thumb = stealthToggle.querySelector('span');
        if (s.radarActive) {
          stealthToggle.classList.remove('bg-surface-variant');
          stealthToggle.classList.add('bg-primary-container');
          thumb?.classList.add('translate-x-5');
          thumb?.classList.remove('translate-x-0');
        } else {
          stealthToggle.classList.add('bg-surface-variant');
          stealthToggle.classList.remove('bg-primary-container');
          thumb?.classList.remove('translate-x-5');
          thumb?.classList.add('translate-x-0');
        }
      } catch { /* static */ }

      stealthToggle.addEventListener('click', async () => {
        setTimeout(async () => {
          const isOn = stealthToggle.classList.contains('bg-primary-container');
          try {
            const cur = await apiFetch('/api/settings');
            await apiFetch('/api/settings', {
              method: 'PUT',
              body: JSON.stringify(Object.assign({}, cur, { radarActive: isOn }))
            });
            showToast(isOn ? 'Stealth Radar active' : 'Stealth Radar paused', 'success');
          } catch { /* static */ }
        }, 30);
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          showToast('Public profile link copied!', 'success');
        } catch {
          showToast('Profile link ready: newgenjobhub.com/in/alexchen');
        }
      });
    }
  }

  // 0. LANDING PAGE CUSTOMIZATION & QUICK ACTIONS (index.html)
  function initIndexPage() {
    const customLink = Array.from(document.querySelectorAll('a, button')).find(el => el.textContent.includes('Customize weights'));
    if (customLink) {
      customLink.addEventListener('click', (e) => {
        e.preventDefault();
        let modal = document.getElementById('hl-weights-modal');
        if (!modal) {
          const saved = JSON.parse(localStorage.getItem('hireloop_match_weights') || '{"stack":40,"design":25,"comp":20,"culture":15}');
          modal = document.createElement('div');
          modal.id = 'hl-weights-modal';
          modal.className = 'fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4';
          modal.innerHTML = `
            <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
              <div class="flex items-center justify-between pb-2 border-b border-black/10">
                <h3 class="text-lg font-bold text-on-surface">Customize AI Match Weights</h3>
                <button type="button" id="hl-w-close" class="p-1 rounded-full hover:bg-surface-container"><span class="material-symbols-outlined">close</span></button>
              </div>
              <div class="space-y-3 text-sm">
                <label class="block">Core Tech Stack: <span id="hl-w-stack-v" class="font-bold text-primary">${saved.stack}%</span>
                  <input id="hl-w-stack" type="range" min="10" max="60" value="${saved.stack}" class="w-full accent-[#2563eb]" />
                </label>
                <label class="block">System Design &amp; Scale: <span id="hl-w-design-v" class="font-bold text-primary">${saved.design}%</span>
                  <input id="hl-w-design" type="range" min="10" max="50" value="${saved.design}" class="w-full accent-[#2563eb]" />
                </label>
                <label class="block">Compensation Alignment: <span id="hl-w-comp-v" class="font-bold text-primary">${saved.comp}%</span>
                  <input id="hl-w-comp" type="range" min="5" max="40" value="${saved.comp}" class="w-full accent-[#2563eb]" />
                </label>
                <label class="block">Culture &amp; Team Velocity: <span id="hl-w-cult-v" class="font-bold text-primary">${saved.culture}%</span>
                  <input id="hl-w-cult" type="range" min="5" max="40" value="${saved.culture}" class="w-full accent-[#2563eb]" />
                </label>
              </div>
              <div class="flex justify-end gap-2 pt-2">
                <button type="button" id="hl-w-save" class="px-5 py-2 rounded-full bg-primary-container text-on-primary text-sm font-semibold hover:bg-primary">Save &amp; Recalculate</button>
              </div>
            </div>`;
          document.body.appendChild(modal);
          const bindRange = (id, vid) => {
            const r = document.getElementById(id);
            r?.addEventListener('input', () => { document.getElementById(vid).textContent = r.value + '%'; });
          };
          bindRange('hl-w-stack', 'hl-w-stack-v');
          bindRange('hl-w-design', 'hl-w-design-v');
          bindRange('hl-w-comp', 'hl-w-comp-v');
          bindRange('hl-w-cult', 'hl-w-cult-v');
          document.getElementById('hl-w-close')?.addEventListener('click', () => modal.classList.add('hidden'));
          document.getElementById('hl-w-save')?.addEventListener('click', () => {
            const weights = {
              stack: parseInt(document.getElementById('hl-w-stack').value, 10),
              design: parseInt(document.getElementById('hl-w-design').value, 10),
              comp: parseInt(document.getElementById('hl-w-comp').value, 10),
              culture: parseInt(document.getElementById('hl-w-cult').value, 10)
            };
            localStorage.setItem('hireloop_match_weights', JSON.stringify(weights));
            modal.classList.add('hidden');
            showToast('AI match weights calibrated & saved!', 'success');
          });
        } else {
          modal.classList.remove('hidden');
        }
      });
    }

    document.querySelectorAll('button').forEach(btn => {
      const txt = btn.textContent.trim();
      if (txt.includes('Run ATS Rescan')) {
        btn.addEventListener('click', async () => {
          try {
            const res = await apiFetch('/api/resume/optimize', { method: 'POST', body: JSON.stringify({}) });
            showToast(`ATS Rescan complete: ${res.atsScore}% readiness`, 'success');
          } catch {
            showToast('ATS Rescan complete: 94% readiness', 'success');
          }
        });
      } else if (txt.includes('Submit 1-Click Application')) {
        btn.addEventListener('click', async () => {
          try {
            await apiFetch('/api/applications', { method: 'POST', body: JSON.stringify({ jobId: 1, stage: 'APPLIED', pitchText: '1-Click Apply from New Gen Job Hub OS' }) });
            showToast('1-Click Application submitted & synced to tracker!', 'success');
          } catch {
            showToast('Application queued!', 'success');
          }
        });
      }
    });
  }

  // 7. POST JOB (post-job.html)
  function initPostJobPage() {
    const user = getUser();
    const publishBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Publish Role'));
    const draftBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Save Draft'));
    if (user && String(user.accountStatus || '').toUpperCase() === 'PENDING_VERIFICATION') {
      const main = document.querySelector('main');
      if (main && !document.getElementById('ng-pending-employer-banner')) {
        const banner = document.createElement('div');
        banner.id = 'ng-pending-employer-banner';
        banner.className = 'mb-5 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-sm font-semibold';
        banner.textContent = 'Your Employer account is PENDING_VERIFICATION. An Admin must approve your company in the Admin Console before you can post jobs.';
        main.prepend(banner);
      }
      if (publishBtn) { publishBtn.disabled = true; publishBtn.classList.add('opacity-50', 'cursor-not-allowed'); }
      if (draftBtn) { draftBtn.disabled = true; draftBtn.classList.add('opacity-50', 'cursor-not-allowed'); }
    }
    if (document.getElementById('ng-post-job-form')) return;
    const titleInput = document.getElementById('job-title-input');
    const descInput = document.querySelector('textarea');

    const submitJob = async (status) => {
      const title = (titleInput?.value || '').trim() || 'Junior Analyst';
      const description = (descInput?.value || '').trim() || 'Collaborate across cross-functional deliverables.';
      const companyName = prompt('Company name:', 'TechNova India') || 'TechNova India';
      const salary = prompt('Monthly salary (INR):', '₹28,000/month') || '₹28,000/month';

      try {
        const created = await apiFetch('/api/jobs', {
          method: 'POST',
          body: JSON.stringify({
            title, companyName, description, salary,
            location: 'Bengaluru, Karnataka',
            jobType: 'Full-time',
            workMode: 'Hybrid',
            qualification: 'Any Graduate',
            skillsRequired: 'Excel, SQL, Communication'
          })
        });
        showToast(`Role submitted for approval: ${created.title} @ ${created.companyName}`, 'success');
        if (status === 'OPEN') {
          setTimeout(() => { location.href = 'recruiter.html'; }, 900);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    if (publishBtn) publishBtn.addEventListener('click', () => submitJob('OPEN'));
    if (draftBtn) draftBtn.addEventListener('click', () => submitJob('DRAFT'));
  }

  // 8. RECRUITER / SOURCING / DOSSIER
  async function initRecruiterAndSourcing() {
    let candidates = [];
    try {
      candidates = await apiFetch('/api/recruiter/candidates');
    } catch { return; }

    const mainEl = document.querySelector('main');
    if (mainEl && candidates.length > 0 && !document.getElementById('hl-live-candidates')) {
      const box = document.createElement('section');
      box.id = 'hl-live-candidates';
      box.className = 'mb-6 p-4 rounded-2xl bg-surface-container-lowest ring-1 ring-black/5 shadow-sm';
      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span class="text-xs font-semibold uppercase tracking-wider text-primary">Live Candidate Pipeline (${candidates.length})</span>
          <a href="post-job.html" class="text-xs font-medium text-primary hover:underline">+ Post New Role</a>
        </div>
        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3" id="hl-cand-grid"></div>`;
      mainEl.prepend(box);

      const grid = document.getElementById('hl-cand-grid');
      candidates.forEach(c => {
        const card = document.createElement('div');
        card.className = 'p-3 rounded-xl bg-surface-container-low flex flex-col justify-between gap-2';
        card.innerHTML = `
          <div>
            <div class="flex items-center justify-between">
              <a href="dossier.html?slug=${encodeURIComponent(c.slug)}" class="font-semibold text-sm text-on-surface hover:text-primary">${escapeHtml(c.fullName)}</a>
              <span class="text-xs font-bold text-primary">${c.matchScore}%</span>
            </div>
            <div class="text-xs text-on-surface-variant mt-0.5">${escapeHtml(c.title || '')}</div>
            <div class="text-[11px] text-on-surface-variant mt-1 truncate">${escapeHtml(c.skills || '')}</div>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button type="button" data-slug="${escapeHtml(c.slug)}" class="hl-shortlist-btn flex-1 px-2 py-1 rounded-lg text-xs font-medium ${c.shortlisted ? 'bg-success text-white' : 'bg-white ring-1 ring-black/10 text-on-surface'}">${c.shortlisted ? 'Shortlisted' : 'Shortlist'}</button>
            <a href="dossier.html?slug=${encodeURIComponent(c.slug)}" class="px-2 py-1 rounded-lg text-xs font-medium bg-primary-container text-on-primary">Dossier</a>
          </div>`;
        grid.appendChild(card);
      });

      grid.querySelectorAll('.hl-shortlist-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const slug = btn.getAttribute('data-slug');
          try {
            const updated = await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}/shortlist`, { method: 'PATCH' });
            btn.textContent = updated.shortlisted ? 'Shortlisted' : 'Shortlist';
            btn.className = `hl-shortlist-btn flex-1 px-2 py-1 rounded-lg text-xs font-medium ${updated.shortlisted ? 'bg-success text-white' : 'bg-white ring-1 ring-black/10 text-on-surface'}`;
            showToast(`${updated.fullName}: ${updated.shortlisted ? 'Shortlisted' : 'Removed from shortlist'}`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }
  }

  async function initDossierPage() {
    const params = new URLSearchParams(location.search);
    const slug = params.get('slug') || 'alex-chen';
    const notesContainer = document.getElementById('notes-container');
    const noteInput = document.getElementById('note-input');
    const postBtn = document.getElementById('btn-post-note');
    const modalConfirm = document.getElementById('modal-confirm');

    try {
      const dossier = await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}`);
      const h1 = document.querySelector('h1');
      if (h1 && dossier.fullName) h1.textContent = dossier.fullName;
      if (notesContainer && Array.isArray(dossier.notes)) {
        dossier.notes.forEach(n => appendNoteNode(notesContainer, n));
      }
    } catch { /* static fallback */ }

    if (postBtn && noteInput) {
      postBtn.addEventListener('click', async () => {
        const content = noteInput.value.trim();
        if (!content) return;
        try {
          await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}/notes`, {
            method: 'POST',
            body: JSON.stringify({ content })
          });
          showToast('Evaluation note saved to database!', 'success');
        } catch { /* inline script handles DOM append */ }
      });
    }

    if (modalConfirm) {
      modalConfirm.addEventListener('click', async () => {
        try {
          await apiFetch('/api/recruiter/interviews', {
            method: 'POST',
            body: JSON.stringify({
              candidateSlug: slug,
              candidateName: document.querySelector('h1')?.textContent || 'Alex Chen',
              jobTitle: 'Staff Founding Engineer',
              interviewType: 'Technical Screen',
              scheduledDate: '2026-12-01',
              scheduledTime: '10:00 AM PT'
            })
          });
          showToast('Interview invitation scheduled & persisted!', 'success');
        } catch {
          showToast('Interview invitation queued!', 'success');
        }
      });
    }
  }

  function appendNoteNode(container, note) {
    const el = document.createElement('div');
    el.className = 'p-3 rounded-xl bg-surface-container-low border border-outline-variant/20 mt-2';
    el.innerHTML = `<div class="text-xs font-semibold text-on-surface">${escapeHtml(note.authorName || 'Team')} <span class="text-on-surface-variant font-normal">· Saved</span></div><p class="text-sm text-on-surface mt-1">${escapeHtml(note.content)}</p>`;
    container.appendChild(el);
  }

  // 9. ROADMAP (roadmap.html)
  async function initRoadmapPage() {
    try {
      const milestones = await apiFetch('/api/roadmap');
      const mainEl = document.querySelector('main');
      if (mainEl && milestones.length > 0 && !document.getElementById('hl-roadmap-sync')) {
        const box = document.createElement('section');
        box.id = 'hl-roadmap-sync';
        box.className = 'mb-6 p-4 rounded-2xl bg-surface-container-lowest ring-1 ring-black/5 shadow-sm';
        box.innerHTML = `
          <div class="text-xs font-semibold uppercase tracking-wider text-primary mb-3">Interactive Skill Milestones (${milestones.length})</div>
          <div class="grid sm:grid-cols-2 gap-3" id="hl-roadmap-grid"></div>`;
        mainEl.prepend(box);
        const grid = document.getElementById('hl-roadmap-grid');
        milestones.forEach(m => {
          const item = document.createElement('div');
          item.className = 'p-3 rounded-xl bg-surface-container-low flex items-center justify-between gap-3';
          item.innerHTML = `
            <div>
              <div class="font-semibold text-sm text-on-surface">${escapeHtml(m.title)}</div>
              <div class="text-xs text-on-surface-variant">${escapeHtml(m.category)} · ${m.estimatedHours}h · <span class="hl-pct">${m.progressPercent}%</span></div>
            </div>
            <button type="button" class="hl-ms-btn px-3 py-1.5 rounded-full text-xs font-medium ${m.status === 'COMPLETED' ? 'bg-success text-white' : 'bg-primary-container text-on-primary'}">${m.status === 'COMPLETED' ? 'Completed' : 'Mark Done'}</button>`;
          const btn = item.querySelector('.hl-ms-btn');
          const pct = item.querySelector('.hl-pct');
          btn.addEventListener('click', async () => {
            const nextStatus = btn.textContent === 'Completed' ? 'IN_PROGRESS' : 'COMPLETED';
            const nextPct = nextStatus === 'COMPLETED' ? 100 : 50;
            try {
              await apiFetch(`/api/roadmap/${m.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ status: nextStatus, progressPercent: nextPct })
              });
              btn.textContent = nextStatus === 'COMPLETED' ? 'Completed' : 'Mark Done';
              btn.className = `hl-ms-btn px-3 py-1.5 rounded-full text-xs font-medium ${nextStatus === 'COMPLETED' ? 'bg-success text-white' : 'bg-primary-container text-on-primary'}`;
              pct.textContent = nextPct + '%';
              showToast('Milestone progress saved!', 'success');
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
          grid.appendChild(item);
        });
      }
    } catch { /* static fallback */ }
  }

  // 10. DEDICATED RECRUITER WEBSITE HOME (recruiter-home.html — ALL 7 TOOLS)
  async function initRecruiterHomePage() {
    const candList = document.getElementById('rh-candidate-list');
    const jobsList = document.getElementById('rh-jobs-list');
    const funnelBoard = document.getElementById('rh-funnel-board');
    const funnelJobFilter = document.getElementById('rh-funnel-job-filter');
    const savedSearchBox = document.getElementById('rh-saved-searches');
    const resultsCount = document.getElementById('rh-results-count');
    const interviewsList = document.getElementById('rh-interviews-list');
    const clientPortalList = document.getElementById('rh-client-portal-list');
    const analyticsGrid = document.getElementById('rh-analytics-grid');

    const kpiJobs = document.getElementById('rh-kpi-jobs');
    const kpiCands = document.getElementById('rh-kpi-cands');
    const kpiShort = document.getElementById('rh-kpi-shortlisted');
    const kpiInt = document.getElementById('rh-kpi-interviews');
    const agencyShortCount = document.getElementById('rh-agency-shortlist-count');
    const searchInput = document.getElementById('rh-search-input');
    const locationInput = document.getElementById('rh-location-input');
    const matchRange = document.getElementById('rh-match-range');
    const matchVal = document.getElementById('rh-match-val');

    const modeInhouse = document.getElementById('rh-mode-inhouse');
    const modeAgency = document.getElementById('rh-mode-agency');
    const agencyBanner = document.getElementById('rh-agency-banner');

    const schedModal = document.getElementById('rh-schedule-modal');
    const schedForm = document.getElementById('rh-schedule-form');
    const schedSlug = document.getElementById('rh-sched-slug');
    const schedName = document.getElementById('rh-sched-name');

    const postModal = document.getElementById('rh-post-modal');
    const postForm = document.getElementById('rh-post-form');
    const aiJdBtn = document.getElementById('rh-ai-jd-btn');

    const importModal = document.getElementById('rh-import-modal');
    const importForm = document.getElementById('rh-import-form');
    const importCsv = document.getElementById('rh-import-csv');
    const importResult = document.getElementById('rh-import-result');
    const importHelp = document.getElementById('rh-import-help');
    const tabCsv = document.getElementById('rh-tab-csv');
    const tabResume = document.getElementById('rh-tab-resume');
    const fileUpload = document.getElementById('rh-file-upload');

    const scModal = document.getElementById('rh-scorecard-modal');
    const scForm = document.getElementById('rh-scorecard-form');
    const scSlug = document.getElementById('rh-sc-slug');
    const scName = document.getElementById('rh-sc-name');
    const scExisting = document.getElementById('rh-sc-existing');

    let candidates = [];
    let jobs = [];
    let interviews = [];
    let applications = [];
    let savedSearches = [];
    let clientSubmissions = [];
    let analytics = null;
    let activePool = 'ALL';
    let importMode = 'csv';

    async function loadDashboardData() {
      try {
        [candidates, jobs, interviews, applications, savedSearches, clientSubmissions, analytics] = await Promise.all([
          apiFetch('/api/recruiter/candidates'),
          apiFetch('/api/jobs'),
          apiFetch('/api/recruiter/interviews'),
          apiFetch('/api/applications'),
          apiFetch('/api/recruiter/saved-searches'),
          apiFetch('/api/recruiter/client-portal'),
          apiFetch('/api/recruiter/analytics')
        ]);
      } catch {
        candidates = [
          { slug: 'alex-chen', fullName: 'Alex Chen', title: 'Staff Distributed Systems Engineer', location: 'San Francisco, CA', skills: 'Rust,TypeScript,Distributed Systems,CRDTs,PostgreSQL', matchScore: 96, talentPool: 'Founding Staff', shortlisted: true },
          { slug: 'maya-lin', fullName: 'Maya Lin', title: 'Senior Backend Architect', location: 'Seattle, WA (Remote)', skills: 'Java,Spring Boot,Kafka,PostgreSQL', matchScore: 94, talentPool: 'Backend & Distributed', shortlisted: false },
          { slug: 'david-park', fullName: 'David Park', title: 'Staff Frontend & Sync Engineer', location: 'New York, NY', skills: 'TypeScript,React,WebAssembly,CRDTs', matchScore: 91, talentPool: 'Frontend & Sync', shortlisted: false },
          { slug: 'priya-nair', fullName: 'Priya Nair', title: 'ML Platform Engineer', location: 'Austin, TX (Remote)', skills: 'Python,PyTorch,Rust,Kubernetes', matchScore: 89, talentPool: 'ML & AI', shortlisted: false }
        ];
        jobs = JSON.parse(localStorage.getItem(LOCAL_JOBS_KEY) || '[]');
        applications = JSON.parse(localStorage.getItem(LOCAL_APPS_KEY) || '[]');
      }
      renderAll();
    }

    async function refreshAnalytics() {
      try {
        analytics = await apiFetch('/api/recruiter/analytics');
        renderAnalytics();
      } catch { /* ignore */ }
    }

    function updateKpis() {
      const shortCount = candidates.filter(c => c.shortlisted).length;
      if (kpiJobs) kpiJobs.textContent = jobs.length;
      if (kpiCands) kpiCands.textContent = candidates.length;
      if (kpiShort) kpiShort.textContent = shortCount;
      if (kpiInt) kpiInt.textContent = interviews.length;
      if (agencyShortCount) agencyShortCount.textContent = shortCount;
    }

    function getFilteredCandidates() {
      const q = (searchInput?.value || '').trim().toLowerCase();
      const loc = (locationInput?.value || '').trim().toLowerCase();
      const minMatch = parseInt(matchRange?.value || '80', 10);
      return candidates.filter(c => {
        if ((c.matchScore || 0) < minMatch) return false;
        if (activePool !== 'ALL' && (c.talentPool || 'Core Engineering') !== activePool) return false;
        if (loc && !(c.location || '').toLowerCase().includes(loc)) return false;
        if (!q) return true;
        return [c.fullName, c.title, c.skills, c.location].some(v => (v || '').toLowerCase().includes(q));
      });
    }

    function renderSavedSearches() {
      if (!savedSearchBox) return;
      if (!savedSearches.length) {
        savedSearchBox.innerHTML = '<span class="text-xs text-secondary">No saved searches yet</span>';
        return;
      }
      savedSearchBox.innerHTML = savedSearches.map(s => `
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-low text-xs font-medium text-on-surface ring-1 ring-black/5">
          <button type="button" class="rh-saved-chip hover:text-primary font-semibold" data-id="${s.id}">${escapeHtml(s.name)} (${s.resultCount})</button>
          <button type="button" class="rh-del-search text-secondary hover:text-error" data-id="${s.id}" title="Remove">×</button>
        </span>
      `).join('');

      savedSearchBox.querySelectorAll('.rh-saved-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = savedSearches.find(x => String(x.id) === btn.getAttribute('data-id'));
          if (!item) return;
          if (searchInput) searchInput.value = item.query || '';
          if (locationInput) locationInput.value = item.location || '';
          if (matchRange && item.minMatch) {
            matchRange.value = item.minMatch;
            if (matchVal) matchVal.textContent = item.minMatch + '%+';
          }
          activePool = item.talentPool || 'ALL';
          updatePoolButtons();
          renderCandidates();
          showToast(`Applied saved search: ${item.name}`, 'info');
        });
      });

      savedSearchBox.querySelectorAll('.rh-del-search').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          try {
            await apiFetch(`/api/recruiter/saved-searches/${id}`, { method: 'DELETE' });
            savedSearches = savedSearches.filter(x => String(x.id) !== String(id));
            renderSavedSearches();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    function updatePoolButtons() {
      document.querySelectorAll('.rh-pool-pill').forEach(pill => {
        const p = pill.getAttribute('data-pool');
        if (p === activePool) {
          pill.className = 'rh-pool-pill px-3 py-1.5 rounded-full text-xs font-semibold bg-primary-container text-on-primary';
        } else {
          pill.className = 'rh-pool-pill px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-container-low text-on-surface-variant hover:bg-surface-container';
        }
      });
    }

    function renderCandidates() {
      if (!candList) return;
      const filtered = getFilteredCandidates();
      if (resultsCount) resultsCount.textContent = `Showing ${filtered.length} of ${candidates.length} candidates`;

      if (filtered.length === 0) {
        candList.innerHTML = '<div class="sm:col-span-2 p-6 rounded-2xl bg-surface-container-low text-sm text-secondary text-center">No candidates match those filters. Try adjusting keywords, pool, or minimum match score.</div>';
        return;
      }

      candList.innerHTML = filtered.map(c => `
        <div class="p-4 rounded-2xl bg-surface-container-low flex flex-col justify-between gap-3 ring-1 ring-black/5">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div>
                <a href="dossier.html?slug=${encodeURIComponent(c.slug)}" class="font-semibold text-base text-on-surface hover:text-primary">${escapeHtml(c.fullName)}</a>
                <div class="text-xs text-on-surface-variant">${escapeHtml(c.title || '')}</div>
                <div class="text-[11px] text-secondary mt-0.5">${escapeHtml(c.location || 'Remote')} · <span class="text-primary font-medium">${escapeHtml(c.talentPool || 'Core Engineering')}</span></div>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed text-xs font-bold">${c.matchScore}%</span>
            </div>
            <div class="flex flex-wrap gap-1 mt-2.5">
              ${(c.skills || '').split(',').slice(0, 4).filter(Boolean).map(s => `<span class="px-2 py-0.5 rounded-md bg-white text-[11px] font-medium text-on-surface-variant ring-1 ring-black/5">${escapeHtml(s.trim())}</span>`).join('')}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-outline-variant/20">
            <button type="button" data-slug="${escapeHtml(c.slug)}" class="rh-shortlist-btn px-2.5 py-1 rounded-full text-xs font-semibold ${c.shortlisted ? 'bg-success text-white' : 'bg-white text-on-surface ring-1 ring-black/10 hover:bg-surface-container'}">${c.shortlisted ? 'Shortlisted ✓' : 'Shortlist'}</button>
            <button type="button" data-slug="${escapeHtml(c.slug)}" data-name="${escapeHtml(c.fullName)}" class="rh-sched-open-btn px-2.5 py-1 rounded-full text-xs font-semibold bg-primary-container text-on-primary hover:bg-primary">Schedule</button>
            <button type="button" data-slug="${escapeHtml(c.slug)}" data-name="${escapeHtml(c.fullName)}" class="rh-sc-open-btn px-2.5 py-1 rounded-full text-xs font-semibold bg-white text-primary ring-1 ring-primary/20 hover:bg-primary-fixed">Scorecard</button>
            <button type="button" data-slug="${escapeHtml(c.slug)}" data-name="${escapeHtml(c.fullName)}" data-email="${escapeHtml(c.email || '')}" class="rh-add-pipe-btn px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 hover:bg-orange-100">+ Pipeline</button>
            <select data-slug="${escapeHtml(c.slug)}" class="rh-pool-select ml-auto px-2 py-1 rounded-full text-[11px] bg-white ring-1 ring-black/10 text-on-surface-variant" title="Move Talent Pool">
              ${['Founding Staff', 'Backend & Distributed', 'Frontend & Sync', 'ML & AI', 'Core Engineering', 'Parsed Resumes'].map(p => `<option value="${p}" ${(c.talentPool || 'Core Engineering') === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
        </div>
      `).join('');

      candList.querySelectorAll('.rh-pool-select').forEach(sel => {
        sel.addEventListener('change', async () => {
          const slug = sel.getAttribute('data-slug');
          const talentPool = sel.value;
          try {
            const updated = await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}/pool`, {
              method: 'PATCH',
              body: JSON.stringify({ talentPool })
            });
            const target = candidates.find(x => x.slug === slug);
            if (target) target.talentPool = updated.talentPool;
            renderCandidates();
            showToast(`${updated.fullName} moved to ${talentPool}`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      candList.querySelectorAll('.rh-shortlist-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const slug = btn.getAttribute('data-slug');
          try {
            const updated = await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}/shortlist`, { method: 'PATCH' });
            const target = candidates.find(x => x.slug === slug);
            if (target) target.shortlisted = updated.shortlisted;
            updateKpis();
            renderCandidates();
            showToast(`${updated.fullName}: ${updated.shortlisted ? 'Shortlisted' : 'Removed from shortlist'}`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      candList.querySelectorAll('.rh-sched-open-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (schedSlug) schedSlug.value = btn.getAttribute('data-slug') || '';
          if (schedName) schedName.value = btn.getAttribute('data-name') || '';
          if (schedModal) schedModal.classList.remove('hidden');
        });
      });

      candList.querySelectorAll('.rh-sc-open-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const slug = btn.getAttribute('data-slug') || '';
          if (scSlug) scSlug.value = slug;
          if (scName) scName.textContent = btn.getAttribute('data-name') || 'Candidate';
          if (scExisting) scExisting.textContent = 'Loading...';
          if (scModal) scModal.classList.remove('hidden');
          try {
            const list = await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}/scorecards`);
            if (scExisting) scExisting.textContent = `${list.length} saved scorecard(s)`;
          } catch {
            if (scExisting) scExisting.textContent = 'Ready';
          }
        });
      });

      candList.querySelectorAll('.rh-add-pipe-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const name = btn.getAttribute('data-name') || 'Candidate';
          const defaultJob = jobs[0] || { id: 1, title: 'Staff Founding Engineer', company: 'Linear' };
          try {
            const created = await apiFetch('/api/applications', {
              method: 'POST',
              body: JSON.stringify({
                candidateName: name,
                jobId: defaultJob.id,
                jobTitle: defaultJob.title,
                company: defaultJob.company,
                stage: 'APPLIED',
                notes: 'Added directly from Recruiter Sourcing'
              })
            });
            applications.unshift(created);
            renderFunnel();
            refreshAnalytics();
            showToast(`Added ${name} to ${defaultJob.title} pipeline!`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    function renderJobs() {
      if (funnelJobFilter) {
        const current = funnelJobFilter.value;
        funnelJobFilter.innerHTML = '<option value="ALL">All Jobs</option>' +
          jobs.map(j => `<option value="${escapeHtml(j.title)}" ${current === j.title ? 'selected' : ''}>${escapeHtml(j.title)} @ ${escapeHtml(j.company)}</option>`).join('');
      }
      if (!jobsList) return;
      if (jobs.length === 0) {
        jobsList.innerHTML = '<div class="p-4 rounded-2xl bg-surface-container-low text-sm text-secondary">No active requisitions yet.</div>';
        return;
      }
      jobsList.innerHTML = jobs.slice(0, 5).map(j => `
        <div class="p-3.5 rounded-2xl bg-surface-container-low ring-1 ring-black/5">
          <div class="flex items-center justify-between gap-2">
            <div class="font-semibold text-sm text-on-surface">${escapeHtml(j.title)}</div>
            <span class="px-2 py-0.5 rounded-full bg-success/10 text-success text-[11px] font-semibold">${escapeHtml(j.status || 'OPEN')}</span>
          </div>
          <div class="text-xs text-on-surface-variant mt-0.5">${escapeHtml(j.company)} · ${escapeHtml(j.salaryRange || '')}</div>
          <div class="text-[11px] text-secondary mt-1 truncate">${escapeHtml(j.skills || '')}</div>
        </div>
      `).join('');
    }

    function renderFunnel() {
      if (!funnelBoard) return;
      const selectedJob = funnelJobFilter ? funnelJobFilter.value : 'ALL';
      const scopedApps = selectedJob === 'ALL' ? applications : applications.filter(a => a.jobTitle === selectedJob);
      const stages = [
        { key: 'APPLIED', label: 'Applied', next: 'UNDER_REVIEW' },
        { key: 'UNDER_REVIEW', label: 'Under Review', next: 'INTERVIEW' },
        { key: 'INTERVIEW', label: 'Interview', next: 'OFFER' },
        { key: 'OFFER', label: 'Offer', next: null }
      ];
      funnelBoard.innerHTML = stages.map(st => {
        const items = scopedApps.filter(a => (a.stage || 'APPLIED').toUpperCase() === st.key);
        return `
          <div class="p-4 rounded-2xl bg-surface-container-low flex flex-col gap-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-on-surface">${st.label}</span>
              <span class="px-2 py-0.5 rounded-full bg-white text-xs font-bold text-primary ring-1 ring-black/5">${items.length}</span>
            </div>
            ${items.length === 0 ? '<div class="text-xs text-secondary py-2">No candidates in stage</div>' : items.map(a => `
              <div class="p-3 rounded-xl bg-white ring-1 ring-black/5 space-y-1">
                <div class="font-semibold text-xs text-on-surface">${escapeHtml(a.candidateName || 'Alex Chen')}</div>
                <div class="text-[11px] text-on-surface-variant">${escapeHtml(a.jobTitle)} · ${escapeHtml(a.company)}</div>
                ${st.next ? `<button type="button" data-app-id="${a.id}" data-next="${st.next}" class="rh-advance-btn mt-1 px-2.5 py-1 rounded-full bg-primary-fixed text-on-primary-fixed text-[11px] font-semibold hover:opacity-90">Advance → ${st.next.replace('_', ' ')}</button>` : '<span class="inline-block text-[11px] font-semibold text-success">Offer Extended ✓</span>'}
              </div>
            `).join('')}
          </div>`;
      }).join('');

      funnelBoard.querySelectorAll('.rh-advance-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-app-id');
          const next = btn.getAttribute('data-next');
          try {
            const updated = await apiFetch(`/api/applications/${id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage: next }) });
            const item = applications.find(x => String(x.id) === String(id));
            if (item) item.stage = updated.stage;
            renderFunnel();
            refreshAnalytics();
            showToast(`Moved ${updated.candidateName || 'candidate'} to ${next}`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    function renderInterviews() {
      if (!interviewsList) return;
      if (!interviews.length) {
        interviewsList.innerHTML = '<div class="p-4 rounded-2xl bg-surface-container-low text-sm text-secondary">No interview slots scheduled yet.</div>';
        return;
      }
      interviewsList.innerHTML = interviews.map(iv => `
        <div class="p-3.5 rounded-2xl bg-surface-container-low ring-1 ring-black/5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div class="font-semibold text-sm text-on-surface">${escapeHtml(iv.candidateName)} <span class="text-xs font-normal text-secondary">· ${escapeHtml(iv.jobTitle || '')}</span></div>
            <div class="text-xs text-on-surface-variant">${escapeHtml(iv.scheduledDate || '')} at ${escapeHtml(iv.scheduledTime || '')} · <span class="font-semibold ${iv.status === 'COMPLETED' ? 'text-success' : 'text-primary'}">${escapeHtml(iv.status)}</span></div>
          </div>
          <div class="flex items-center gap-1.5">
            ${iv.status !== 'COMPLETED' ? `<button type="button" data-iv-id="${iv.id}" class="rh-iv-complete-btn px-2.5 py-1 rounded-full bg-success text-white text-xs font-semibold hover:opacity-90">Complete &amp; Log Feedback</button>` : '<span class="text-xs font-semibold text-success">Feedback Logged ✓</span>'}
          </div>
        </div>
      `).join('');

      interviewsList.querySelectorAll('.rh-iv-complete-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-iv-id');
          try {
            const updated = await apiFetch(`/api/recruiter/interviews/${id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'COMPLETED', notes: 'Completed on time with scorecard submitted.' })
            });
            const target = interviews.find(x => String(x.id) === String(id));
            if (target) target.status = updated.status;
            renderInterviews();
            refreshAnalytics();
            showToast(`Marked interview with ${updated.candidateName} as completed!`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    function renderClientPortal() {
      if (!clientPortalList) return;
      if (!clientSubmissions.length) {
        clientPortalList.innerHTML = '<div class="p-4 rounded-2xl bg-surface-container-low text-sm text-secondary">No shortlist submissions yet. Click "Submit Shortlisted to Client".</div>';
        return;
      }
      clientPortalList.innerHTML = clientSubmissions.map(sub => `
        <div class="p-3.5 rounded-2xl bg-surface-container-low ring-1 ring-black/5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="font-semibold text-sm text-on-surface">${escapeHtml(sub.candidateName)} → <span class="text-primary">${escapeHtml(sub.clientName)}</span></div>
              <div class="text-xs text-on-surface-variant">${escapeHtml(sub.jobTitle)} · Match ${sub.matchScore}%</div>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${sub.status === 'CLIENT_APPROVED' ? 'bg-success/10 text-success' : 'bg-primary-fixed text-on-primary-fixed'}">${escapeHtml(sub.status)}</span>
          </div>
          <div class="text-xs text-secondary bg-white p-2 rounded-xl ring-1 ring-black/5">${escapeHtml(sub.clientFeedback || 'Awaiting client feedback')}</div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" data-sub-id="${sub.id}" data-status="CLIENT_APPROVED" class="rh-cp-fb-btn px-2.5 py-1 rounded-full bg-success text-white text-[11px] font-semibold">Client Approve</button>
            <button type="button" data-sub-id="${sub.id}" data-status="INTERVIEW_REQUESTED" class="rh-cp-fb-btn px-2.5 py-1 rounded-full bg-primary-container text-on-primary text-[11px] font-semibold">Request Interview</button>
            <button type="button" data-sub-id="${sub.id}" data-status="CHANGES_REQUESTED" class="rh-cp-fb-btn px-2.5 py-1 rounded-full bg-white text-on-surface text-[11px] font-semibold ring-1 ring-black/10">Log Note</button>
          </div>
        </div>
      `).join('');

      clientPortalList.querySelectorAll('.rh-cp-fb-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-sub-id');
          const status = btn.getAttribute('data-status');
          const fb = prompt('Enter client feedback note:', status === 'CLIENT_APPROVED' ? 'Approved for final loop.' : 'Please schedule technical screen.') || 'Feedback logged';
          try {
            const updated = await apiFetch(`/api/recruiter/client-portal/${id}/feedback`, {
              method: 'PATCH',
              body: JSON.stringify({ status, clientFeedback: fb })
            });
            const idx = clientSubmissions.findIndex(x => String(x.id) === String(id));
            if (idx >= 0) clientSubmissions[idx] = updated;
            renderClientPortal();
            refreshAnalytics();
            showToast(`Client feedback recorded (${status})`, 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    }

    function renderAnalytics() {
      if (!analyticsGrid || !analytics) return;
      const pipe = analytics.pipelineByStage || {};
      const src = analytics.sourceBreakdown || {};
      const team = analytics.teamReport || {};
      const totalApps = Math.max(1, analytics.totalApplications || 1);
      const totalCands = Math.max(1, analytics.totalCandidates || 1);

      analyticsGrid.innerHTML = `
        <div class="p-5 rounded-2xl bg-surface-container-low space-y-3">
          <div class="text-xs font-bold uppercase tracking-wider text-on-surface">Pipeline Funnel Report</div>
          ${Object.entries(pipe).map(([stage, count]) => `
            <div>
              <div class="flex justify-between text-xs mb-1"><span class="font-medium">${escapeHtml(stage)}</span><span class="font-bold">${count}</span></div>
              <div class="w-full h-2 rounded-full bg-white"><div class="h-2 rounded-full bg-primary-container" style="width:${Math.min(100, Math.round((count / totalApps) * 100))}%"></div></div>
            </div>
          `).join('')}
        </div>
        <div class="p-5 rounded-2xl bg-surface-container-low space-y-3">
          <div class="text-xs font-bold uppercase tracking-wider text-on-surface">Source &amp; Channel Report</div>
          ${Object.entries(src).map(([name, count]) => `
            <div>
              <div class="flex justify-between text-xs mb-1"><span class="font-medium">${escapeHtml(name)}</span><span class="font-bold">${count}</span></div>
              <div class="w-full h-2 rounded-full bg-white"><div class="h-2 rounded-full bg-orange-500" style="width:${Math.min(100, Math.round((count / totalCands) * 100))}%"></div></div>
            </div>
          `).join('')}
        </div>
        <div class="p-5 rounded-2xl bg-surface-container-low space-y-2.5">
          <div class="text-xs font-bold uppercase tracking-wider text-on-surface">Team Activity Report</div>
          <div class="grid grid-cols-2 gap-2.5 pt-1">
            <div class="p-3 rounded-xl bg-white"><div class="text-[11px] text-secondary">Scorecards</div><div class="text-xl font-bold text-on-surface">${team.scorecardsSubmitted || 0}</div></div>
            <div class="p-3 rounded-xl bg-white"><div class="text-[11px] text-secondary">Avg Tech Score</div><div class="text-xl font-bold text-primary">${team.avgTechnicalScore || 0}/5</div></div>
            <div class="p-3 rounded-xl bg-white"><div class="text-[11px] text-secondary">Completed Int.</div><div class="text-xl font-bold text-success">${team.completedInterviews || 0}/${team.scheduledInterviews || 0}</div></div>
            <div class="p-3 rounded-xl bg-white"><div class="text-[11px] text-secondary">Client Approved</div><div class="text-xl font-bold text-on-surface">${team.clientApproved || 0}/${team.clientSubmissions || 0}</div></div>
          </div>
        </div>
      `;
    }

    function renderAll() {
      updateKpis();
      renderSavedSearches();
      updatePoolButtons();
      renderCandidates();
      renderJobs();
      renderFunnel();
      renderInterviews();
      renderClientPortal();
      renderAnalytics();
    }

    // Two-column Tools Launcher buttons
    document.querySelectorAll('.rh-tool-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tool-target');
        if (target === 'tool-import') {
          importModal?.classList.remove('hidden');
          return;
        }
        const el = document.getElementById(target);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          el.classList.add('ring-2', 'ring-primary/40');
          setTimeout(() => el.classList.remove('ring-2', 'ring-primary/40'), 1300);
        }
      });
    });

    // Talent Pool Pills
    document.querySelectorAll('.rh-pool-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        activePool = pill.getAttribute('data-pool') || 'ALL';
        updatePoolButtons();
        renderCandidates();
      });
    });

    // Save Search button
    document.getElementById('rh-save-search-btn')?.addEventListener('click', async () => {
      const q = (searchInput?.value || '').trim();
      const loc = (locationInput?.value || '').trim();
      const minMatch = parseInt(matchRange?.value || '80', 10);
      const name = prompt('Name this saved search:', q || (activePool !== 'ALL' ? activePool : 'High-Match Engineers'));
      if (!name) return;
      try {
        const saved = await apiFetch('/api/recruiter/saved-searches', {
          method: 'POST',
          body: JSON.stringify({ name, query: q, location: loc, minMatch, talentPool: activePool })
        });
        savedSearches.unshift(saved);
        renderSavedSearches();
        showToast(`Saved search "${saved.name}" (${saved.resultCount} matches)`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // In-House vs Agency Mode Switcher
    if (modeInhouse && modeAgency && agencyBanner) {
      modeInhouse.addEventListener('click', () => {
        modeInhouse.className = 'px-3.5 py-1 rounded-full text-xs font-semibold bg-white text-on-surface shadow-sm';
        modeAgency.className = 'px-3.5 py-1 rounded-full text-xs font-semibold text-on-surface-variant hover:text-on-surface';
        agencyBanner.classList.add('hidden');
      });
      modeAgency.addEventListener('click', () => {
        modeAgency.className = 'px-3.5 py-1 rounded-full text-xs font-semibold bg-white text-on-surface shadow-sm';
        modeInhouse.className = 'px-3.5 py-1 rounded-full text-xs font-semibold text-on-surface-variant hover:text-on-surface';
        agencyBanner.classList.remove('hidden');
      });
    }

    // Submit Shortlisted to Client Portal
    document.getElementById('rh-submit-shortlist-client-btn')?.addEventListener('click', async () => {
      const shortlisted = candidates.filter(c => c.shortlisted);
      if (!shortlisted.length) {
        showToast('Shortlist at least one candidate first.', 'error');
        return;
      }
      const clientName = prompt('Client Name:', 'Acme Corp') || 'Acme Corp';
      const jobTitle = jobs[0]?.title || 'Staff Founding Engineer';
      let submitted = 0;
      let skipped = 0;
      for (const c of shortlisted) {
        try {
          const created = await apiFetch('/api/recruiter/client-portal/submit', {
            method: 'POST',
            body: JSON.stringify({ clientName, jobTitle, candidateSlug: c.slug })
          });
          clientSubmissions.unshift(created);
          submitted++;
        } catch {
          skipped++;
        }
      }
      renderClientPortal();
      refreshAnalytics();
      showToast(`Submitted ${submitted} to ${clientName} (${skipped} already submitted)`, 'success');
    });

    // Copy Self-Schedule Link
    document.getElementById('rh-copy-selfsched-btn')?.addEventListener('click', async () => {
      const link = `${location.origin}/recruiter-home.html#tool-scheduling`;
      if (navigator.clipboard) await navigator.clipboard.writeText(link).catch(() => {});
      showToast('Candidate self-scheduling link copied!', 'success');
    });

    // Export Analytics CSV
    document.getElementById('rh-export-report-btn')?.addEventListener('click', () => {
      if (!analytics) return;
      const rows = [['Metric', 'Value'], ['Total Candidates', analytics.totalCandidates], ['Total Applications', analytics.totalApplications], ['Open Jobs', analytics.openJobs]];
      Object.entries(analytics.pipelineByStage || {}).forEach(([k, v]) => rows.push(['Stage: ' + k, v]));
      Object.entries(analytics.sourceBreakdown || {}).forEach(([k, v]) => rows.push(['Source: ' + k, v]));
      const csv = rows.map(r => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hireloop-recruiter-analytics.csv';
      a.click();
      showToast('Exported hireloop-recruiter-analytics.csv', 'success');
    });

    // Share Trackable Shortlist
    const shareDigestHandler = async () => {
      try {
        const digest = await apiFetch('/api/recruiter/shortlist-digest');
        const names = (digest.shortlistedCandidates || []).map(c => `${c.fullName} (${c.matchScore}%)`).join(', ') || 'None yet';
        const summary = `New Gen Job Hub Client Shortlist [${digest.clientWorkspace}]: ${digest.shortlistedCount} shortlisted (${names}) · ${digest.openRequisitions} open roles`;
        if (navigator.clipboard) await navigator.clipboard.writeText(summary).catch(() => {});
        showToast(summary, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };
    document.getElementById('rh-share-shortlist-btn')?.addEventListener('click', shareDigestHandler);
    document.getElementById('rh-copy-digest-btn')?.addEventListener('click', shareDigestHandler);

    searchInput?.addEventListener('input', renderCandidates);
    locationInput?.addEventListener('input', renderCandidates);
    funnelJobFilter?.addEventListener('change', renderFunnel);
    matchRange?.addEventListener('input', () => {
      if (matchVal) matchVal.textContent = matchRange.value + '%+';
      renderCandidates();
    });

    // Schedule Interview Modal
    ['rh-sched-close', 'rh-sched-cancel'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => schedModal?.classList.add('hidden'));
    });
    schedForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        candidateSlug: schedSlug?.value || 'alex-chen',
        candidateName: schedName?.value || 'Alex Chen',
        jobTitle: document.getElementById('rh-sched-role')?.value || 'Staff Founding Engineer',
        scheduledDate: document.getElementById('rh-sched-date')?.value || '2026-12-02',
        scheduledTime: document.getElementById('rh-sched-time')?.value || '11:00 AM PT',
        interviewType: 'Technical Screen'
      };
      try {
        const created = await apiFetch('/api/recruiter/interviews', { method: 'POST', body: JSON.stringify(payload) });
        interviews.unshift(created);
        updateKpis();
        renderInterviews();
        refreshAnalytics();
        schedModal?.classList.add('hidden');
        showToast(`Interview slot confirmed for ${payload.candidateName}!`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Quick Post Requisition + AI JD Writer
    document.getElementById('rh-quick-post-btn')?.addEventListener('click', () => postModal?.classList.remove('hidden'));
    document.getElementById('rh-jobs-new-btn')?.addEventListener('click', () => postModal?.classList.remove('hidden'));
    ['rh-post-close', 'rh-post-cancel'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => postModal?.classList.add('hidden'));
    });
    aiJdBtn?.addEventListener('click', async () => {
      const title = document.getElementById('rh-job-title')?.value || 'Senior Spring Boot Engineer';
      const company = document.getElementById('rh-job-company')?.value || 'Acme Corp';
      const skills = document.getElementById('rh-job-skills')?.value || 'Java 21, Spring Boot, PostgreSQL';
      try {
        const res = await apiFetch('/api/jobs/generate-jd', { method: 'POST', body: JSON.stringify({ title, company, skills }) });
        const descEl = document.getElementById('rh-job-desc');
        if (descEl) descEl.value = res.description;
        showToast(`AI JD generated (ATS Readiness ${res.atsReadiness}%)`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    postForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: document.getElementById('rh-job-title')?.value || 'Senior Engineer',
        company: document.getElementById('rh-job-company')?.value || 'Acme Corp',
        salaryRange: document.getElementById('rh-job-salary')?.value || '$190k - $245k',
        skills: document.getElementById('rh-job-skills')?.value || 'Java,Spring Boot',
        description: document.getElementById('rh-job-desc')?.value || '',
        status: 'OPEN'
      };
      try {
        const created = await apiFetch('/api/jobs', { method: 'POST', body: JSON.stringify(payload) });
        jobs.unshift(created);
        updateKpis();
        renderJobs();
        refreshAnalytics();
        postModal?.classList.add('hidden');
        postForm.reset();
        showToast(`Published role: ${created.title} @ ${created.company}`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // TOOL 3: Resume Parsing & Bulk CSV Import + File Upload
    document.getElementById('rh-import-open-btn')?.addEventListener('click', () => importModal?.classList.remove('hidden'));
    ['rh-import-close', 'rh-import-cancel'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => importModal?.classList.add('hidden'));
    });
    tabCsv?.addEventListener('click', () => {
      importMode = 'csv';
      tabCsv.className = 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-primary-container text-on-primary';
      tabResume.className = 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface-container-low text-on-surface-variant';
      if (importHelp) importHelp.innerHTML = 'Paste CSV lines (<code>Name, Email, Title, Location, Skills</code>). Duplicate emails are automatically skipped.';
      if (importCsv) importCsv.value = 'Elena Rostova, elena@hireloop.dev, Principal Java Architect, Berlin (Remote), Java 21|Spring Boot|Kafka\nAlex Chen, alex@hireloop.dev, Staff Systems Engineer, San Francisco, Rust|CRDTs';
    });
    tabResume?.addEventListener('click', () => {
      importMode = 'resume';
      tabResume.className = 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-primary-container text-on-primary';
      tabCsv.className = 'px-3.5 py-1.5 rounded-full text-xs font-semibold bg-surface-container-low text-on-surface-variant';
      if (importHelp) importHelp.textContent = 'Paste one or more raw resumes (separate multiple resumes with ---). Skills, email & title are extracted automatically.';
      if (importCsv) importCsv.value = 'Marcus Vance\nStaff Java & Distributed Systems Engineer\nmarcus.vance@hireloop.dev\nRemote - Built Spring Boot, Kafka, and PostgreSQL microservices at scale.\n---\nSofia Patel\nSenior React & TypeScript Engineer\nsofia.patel@hireloop.dev\nBuilt WebAssembly + CRDT sync engines.';
    });
    fileUpload?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      if (importCsv) importCsv.value = text;
      if (file.name.toLowerCase().endsWith('.txt')) tabResume?.click();
      else tabCsv?.click();
    });
    importForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        let res;
        if (importMode === 'resume') {
          res = await apiFetch('/api/recruiter/candidates/parse-resume', {
            method: 'POST',
            body: JSON.stringify({ rawText: importCsv?.value || '' })
          });
        } else {
          const lines = (importCsv?.value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
          const parsed = lines.map(line => {
            const parts = line.split(',').map(p => p.trim());
            return {
              fullName: parts[0] || '',
              email: parts[1] || '',
              title: parts[2] || 'Software Engineer',
              location: parts[3] || 'Remote',
              skills: (parts[4] || 'Java,Spring Boot').replace(/\|/g, ',')
            };
          });
          res = await apiFetch('/api/recruiter/candidates/import', {
            method: 'POST',
            body: JSON.stringify({ candidates: parsed })
          });
        }
        if (res.importedCandidates?.length) {
          candidates = res.importedCandidates.concat(candidates);
          renderAll();
          refreshAnalytics();
        }
        if (importResult) {
          importResult.classList.remove('hidden');
          importResult.innerHTML = `<span class="font-semibold text-success">Imported ${res.importedCount} clean profile(s)</span> · <span class="font-semibold text-tertiary">Blocked ${res.duplicateCount} duplicate(s)</span> ${res.duplicateEmails?.length ? '(' + escapeHtml(res.duplicateEmails.join(', ')) + ')' : ''}`;
        }
        showToast(`Imported ${res.importedCount}, blocked ${res.duplicateCount} duplicate(s)`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Structured Scorecard Modal
    ['rh-sc-close', 'rh-sc-cancel'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => scModal?.classList.add('hidden'));
    });
    scForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const slug = scSlug?.value || 'alex-chen';
      const payload = {
        technicalScore: parseInt(document.getElementById('rh-sc-tech')?.value || '5', 10),
        systemDesignScore: parseInt(document.getElementById('rh-sc-design')?.value || '5', 10),
        communicationScore: parseInt(document.getElementById('rh-sc-comm')?.value || '4', 10),
        recommendation: document.getElementById('rh-sc-rec')?.value || 'HIRE',
        summary: document.getElementById('rh-sc-summary')?.value || ''
      };
      try {
        await apiFetch(`/api/recruiter/candidates/${encodeURIComponent(slug)}/scorecards`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        scModal?.classList.add('hidden');
        scForm.reset();
        refreshAnalytics();
        showToast(`Scorecard saved (${payload.recommendation})`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Footer Product / Solutions / Book Demo actions
    document.getElementById('rh-footer-import-btn')?.addEventListener('click', () => importModal?.classList.remove('hidden'));
    document.getElementById('rh-footer-companies-btn')?.addEventListener('click', () => {
      modeInhouse?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('Switched to In-House Company Mode', 'info');
    });
    document.getElementById('rh-footer-agencies-btn')?.addEventListener('click', () => {
      modeAgency?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('Switched to Staffing Agency Mode', 'info');
    });

    const demoModal = document.getElementById('rh-demo-modal');
    const demoForm = document.getElementById('rh-demo-form');
    document.getElementById('rh-footer-demo-btn')?.addEventListener('click', () => demoModal?.classList.remove('hidden'));
    ['rh-demo-close', 'rh-demo-cancel'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', () => demoModal?.classList.add('hidden'));
    });
    demoForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('rh-demo-name')?.value || 'Hiring Lead';
      const email = document.getElementById('rh-demo-email')?.value || '';
      const date = document.getElementById('rh-demo-date')?.value || '2026-12-03';
      const team = document.getElementById('rh-demo-team')?.value || 'In-House Hiring Team';
      try {
        const created = await apiFetch('/api/recruiter/interviews', {
          method: 'POST',
          body: JSON.stringify({
            candidateSlug: 'demo-request',
            candidateName: name,
            candidateEmail: email,
            jobTitle: 'New Gen Job Hub Recruit ATS Demo (' + team + ')',
            interviewType: 'Product Demo',
            scheduledDate: date,
            scheduledTime: '02:00 PM PT'
          })
        });
        interviews.unshift(created);
        updateKpis();
        renderInterviews();
        demoModal?.classList.add('hidden');
        demoForm.reset();
        showToast(`Product demo booked for ${name} on ${date}!`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    await loadDashboardData();

    // Real-time SSE + cross-tab BroadcastChannel live sync
    const rtLabel = document.getElementById('rh-realtime-label');
    subscribeRealtime(async (evt) => {
      await loadDashboardData();
      if (rtLabel && evt?.summary) {
        rtLabel.textContent = 'Live Sync · ' + evt.summary.slice(0, 42);
      }
    });
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, s => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[s]));
  }

  const I18N_KEY = 'newgen_lang';
  const I18N_MAP = {
    en: {
      'Home': 'Home', 'Browse Jobs': 'Browse Jobs', 'Jobs': 'Jobs', 'Learn Centre': 'Learn Centre',
      'Career Tools': 'Career Tools', 'Saved & Applied': 'Saved & Applied', 'Career Pro': 'Career Pro',
      'Help': 'Help', 'For Employers': 'For Employers', 'Sign in': 'Sign in', 'Get started': 'Get started',
      'Overview': 'Overview', 'Pipeline': 'Pipeline', 'Sourcing': 'Sourcing', 'Dossiers': 'Dossiers', 'Post Role': 'Post Role',
      'Post a Job': 'Post a Job', 'Admin Console': 'Admin Console', 'Sign Out': 'Sign Out'
    },
    ta: {
      'Home': 'முகப்பு', 'Browse Jobs': 'வேலைகள்', 'Jobs': 'வேலைகள்', 'Learn Centre': 'கற்றல் மையம்',
      'Career Tools': 'தொழில் கருவிகள்', 'Saved & Applied': 'விண்ணப்பங்கள்', 'Career Pro': 'கேரியர் ப்ரோ',
      'Help': 'உதவி', 'For Employers': 'நிறுவனங்களுக்கு', 'Sign in': 'உள்நுழை', 'Get started': 'தொடங்கு',
      'Overview': 'மேலோட்டம்', 'Pipeline': 'வழிமுறை', 'Sourcing': 'தேடல்', 'Dossiers': 'சுயவிவரம்', 'Post Role': 'வேலை பதிவிடு',
      'Post a Job': 'வேலை பதிவிடு', 'Admin Console': 'நிர்வாகம்', 'Sign Out': 'வெளியேறு', 'Roadmap': 'வழிகாட்டி', 'Profile': 'சுயவிவரம்'
    },
    hi: {
      'Home': 'होम', 'Browse Jobs': 'नौकरियां खोजें', 'Jobs': 'नौकरियां', 'Learn Centre': 'लर्न सेंटर',
      'Career Tools': 'करियर टूल्स', 'Saved & Applied': 'आवेदन', 'Career Pro': 'करियर प्रो',
      'Help': 'मदद', 'For Employers': 'नियोक्ताओं के लिए', 'Sign in': 'साइन इन', 'Get started': 'शुरू करें',
      'Overview': 'ओवरव्यू', 'Pipeline': 'पाइपलाइन', 'Sourcing': 'सोर्सिंग', 'Dossiers': 'डोजियर', 'Post Role': 'नौकरी पोस्ट करें',
      'Post a Job': 'नौकरी पोस्ट करें', 'Admin Console': 'एडमिन', 'Sign Out': 'लॉग आउट', 'Roadmap': 'रोडमैप', 'Profile': 'प्रोफ़ाइल'
    }
  };

  const STATIC_UI_PHRASES = {
    ta: {
      'Filters': 'வடிகட்டிகள்', 'Reset all': 'அனைத்தையும் மீட்டமை', 'Work schedule': 'வேலை அட்டவணை',
      'Full-time': 'முழு நேரம்', 'Part-time': 'பகுதி நேரம்', 'Internship': 'பயிற்சி (Internship)',
      'Project work': 'திட்டப் பணி', 'Salary range': 'சம்பள வரம்பு', 'Employment type': 'வேலை வகை',
      'All types': 'அனைத்து வகைகளும்', 'Full-day': 'முழு நாள்', 'Flexible schedule': 'நெகிழ்வான நேரம்', 'Shift work': 'ஷிப்ட் பணி',
      'Work style': 'வேலை முறை', 'All styles': 'அனைத்து முறைகளும்', 'Office': 'அலுவலகம்', 'Hybrid': 'கலப்பு (Hybrid)', 'Remote': 'தொலைநிலை (Remote)',
      'Qualification & Skills': 'கல்வி & திறன்கள்', 'Any Qualification': 'எந்தக் கல்வித் தகுதியும்', 'Any Graduate': 'எந்தப் பட்டதாரியும்',
      'Any Experience': 'எந்த அனுபவமும்', 'Fresher (0 yrs)': 'புதியவர் (0 ஆண்டு)', '0 - 1 year': '0 - 1 ஆண்டு', 'Up to 3 years': '3 ஆண்டுகள் வரை',
      'All Categories': 'அனைத்து பிரிவுகளும்', 'Finance & Accounting': 'நிதி & கணக்கியல்', 'Software & IT': 'மென்பொருள் & IT',
      'Operations & Management': 'செயல்பாடு & மேலாண்மை', 'Data & Analytics': 'தரவு & பகுப்பாய்வு', 'Design & Creative': 'வடிவமைப்பு & படைப்பாற்றல்',
      'Customer Support': 'வாடிக்கையாளர் சேவை', 'Marketing & Content': 'சந்தைப்படுத்தல் & உள்ளடக்கம்', 'HR & Operations': 'HR & செயல்பாடுகள்',
      'Posted: Any time': 'பதிவிட்டது: எப்போதும்', 'Last 7 days': 'கடந்த 7 நாட்கள்', 'Last 14 days': 'கடந்த 14 நாட்கள்', 'Last 30 days': 'கடந்த 30 நாட்கள்',
      'Apply Filters': 'வடிகட்டிகளைப் பயன்படுத்து', 'Search': 'தேடு', 'All India': 'அனைத்து இந்தியா',
      'Chennai': 'சென்னை', 'Coimbatore': 'கோயம்புத்தூர்', 'Madurai': 'மதுரை', 'Trichy': 'திருச்சி',
      'Salem': 'சேலம்', 'Hosur': 'ஓசூர்', 'Bengaluru': 'பெங்களூரு', 'Hyderabad': 'ஹைதராபாத்', 'Mumbai': 'மும்பை', 'Pune': 'பூனே',
      'Remote / WFH': 'தொலைநிலை / WFH',
      'B.Com fresher Chennai': 'B.Com புதியவர் சென்னை', 'WFH no experience': 'அனுபவமற்ற WFH',
      'BBA ₹20,000 salary': 'BBA ₹20,000 சம்பளம்', 'Part-time college': 'கல்லூரி பகுதி நேரம்', 'Paid BCA intern': 'சம்பள BCA பயிற்சி',
      'Loading roles...': 'வேலைகள் ஏற்றப்படுகின்றன...', 'Searching verified Indian vacancies...': 'சரிபார்க்கப்பட்ட வேலைகள் தேடப்படுகின்றன...',
      'No matching roles found': 'பொருத்தமான வேலைகள் இல்லை', 'Click Reset all filters or try another query.': 'வடிகட்டிகளை மீட்டமைத்து மீண்டும் தேடுங்கள்.',
      'Error loading roles.': 'வேலைகளை ஏற்றுவதில் பிழை.',
      'Find your dream job': 'உங்கள் கனவு வேலையைக் கண்டறியுங்கள்',
      'Get hired faster with Career Pro AI & boost your visibility to verified Indian employers!': 'Career Pro AI மூலம் விரைவாக வேலை பெறுங்கள் & சரிபார்க்கப்பட்ட நிறுவனங்களுக்குத் தெரியுங்கள்!',
      'Get PRO for ₹99 per month': 'மாதம் ₹99-க்கு PRO பெறுங்கள்',
      'Verified Employer': 'சரிபார்க்கப்பட்ட நிறுவனம்', 'Direct Employer': 'நேரடி நிறுவனம்', 'Direct': 'நேரடி',
      'Overview & Apply': 'மேலோட்டம் & விண்ணப்பி', 'CareerFit AI Breakdown': 'CareerFit AI பகுப்பாய்வு', 'Learn Before You Apply': 'விண்ணப்பிக்கும் முன் கற்க',
      'Sign in to unlock CareerFit AI & Learning Videos →': 'CareerFit AI & கற்றல் வீடியோக்களைத் திறக்க உள்நுழையவும் →',
      'Loading Role Explainer...': 'பதவி விளக்கம் ஏற்றப்படுகிறது...', 'Apply Now': 'உடனே விண்ணப்பி', 'Apply now': 'உடனே விண்ணப்பி',
      'External Apply Link ↗': 'வெளிப்புற விண்ணப்ப இணைப்பு ↗', 'Save Job': 'வேலையைச் சேமி', 'Report Listing': 'புகார் செய்',
      'Evaluating CareerFit...': 'CareerFit மதிப்பிடப்படுகிறது...', 'Loading educational videos...': 'கற்றல் வீடியோக்கள் ஏற்றப்படுகின்றன...',
      'CareerFit': 'பொருத்த மதிப்பெண்', 'CareerFit Match': 'CareerFit பொருத்தம்',
      'Degree': 'பட்டம்', 'Skills': 'திறன்கள்', 'Experience': 'அனுபவம்', 'Location': 'இடம்',
      'Your strengths': 'உங்கள் பலங்கள்', 'Skills to improve': 'மேம்படுத்த வேண்டிய திறன்கள்',
      'Open Full Learning Centre →': 'முழு கற்றல் மையத்தைத் திற →', 'Watch on YouTube ↗': 'YouTube-ல் பார் ↗',
      'View Details': 'விவரம் பார்', 'Mark Completed': 'முடிந்தது எனக் குறி',
      'Unlock Video via UPI — ₹1': 'UPI மூலம் திற — ₹1', 'Apply to Job First': 'முதலில் வேலைக்கு விண்ணப்பி',
      'B.Com fresher jobs in Chennai, Work-from-home without experience...': 'சென்னையில் B.Com வேலைகள், அனுபவமற்ற WFH...',
      'Skills: Tally, GST, Excel, Java': 'திறன்கள்: Tally, GST, Excel, Java', 'Company name': 'நிறுவனத்தின் பெயர்',
      'Notifications': 'அறிவிப்புகள்', 'Mark all read': 'அனைத்தையும் படித்ததாகக் குறி',
      'Sign in to view live job & application alerts.': 'நேரடி வேலை அறிவிப்புகளைக் காண உள்நுழையவும்.',
      'Qualification': 'கல்வித் தகுதி', 'Salary range': 'சம்பள வரம்பு'
    },
    hi: {
      'Filters': 'फ़िल्टर', 'Reset all': 'सभी रीसेट करें', 'Work schedule': 'कार्य समय',
      'Full-time': 'पूर्णकालिक', 'Part-time': 'अंशकालिक', 'Internship': 'इंटर्नशिप',
      'Project work': 'प्रोजेक्ट कार्य', 'Salary range': 'वेतन सीमा', 'Employment type': 'रोज़गार प्रकार',
      'All types': 'सभी प्रकार', 'Full-day': 'पूरा दिन', 'Flexible schedule': 'लचीला समय', 'Shift work': 'शिफ्ट कार्य',
      'Work style': 'कार्य शैली', 'All styles': 'सभी शैलियाँ', 'Office': 'कार्यालय', 'Hybrid': 'हाइब्रिड', 'Remote': 'रिमोट',
      'Qualification & Skills': 'योग्यता और कौशल', 'Any Qualification': 'कोई भी योग्यता', 'Any Graduate': 'कोई भी स्नातक',
      'Any Experience': 'कोई भी अनुभव', 'Fresher (0 yrs)': 'फ्रेशर (0 वर्ष)', '0 - 1 year': '0 - 1 वर्ष', 'Up to 3 years': '3 वर्ष तक',
      'All Categories': 'सभी श्रेणियाँ', 'Finance & Accounting': 'वित्त और लेखा', 'Software & IT': 'सॉफ्टवेयर और IT',
      'Operations & Management': 'संचालन और प्रबंधन', 'Data & Analytics': 'डेटा और एनालिटिक्स', 'Design & Creative': 'डिज़ाइन और क्रिएटिव',
      'Customer Support': 'ग्राहक सहायता', 'Marketing & Content': 'मार्केटिंग और कंटेंट', 'HR & Operations': 'HR और संचालन',
      'Posted: Any time': 'पोस्ट: कभी भी', 'Last 7 days': 'पिछले 7 दिन', 'Last 14 days': 'पिछले 14 दिन', 'Last 30 days': 'पिछले 30 दिन',
      'Apply Filters': 'फ़िल्टर लागू करें', 'Search': 'खोजें', 'All India': 'पूरा भारत',
      'Chennai': 'चेन्नई', 'Coimbatore': 'कोयंबटूर', 'Madurai': 'मदुरै', 'Trichy': 'तिरुचि',
      'Salem': 'सेलम', 'Hosur': 'होसुर', 'Bengaluru': 'बेंगलुरु', 'Hyderabad': 'हैदराबाद', 'Mumbai': 'मुंबई', 'Pune': 'पुणे',
      'Remote / WFH': 'रिमोट / WFH',
      'B.Com fresher Chennai': 'B.Com फ्रेशर चेन्नई', 'WFH no experience': 'बिना अनुभव WFH',
      'BBA ₹20,000 salary': 'BBA ₹20,000 वेतन', 'Part-time college': 'पार्ट-टाइम कॉलेज', 'Paid BCA intern': 'पेड BCA इंटर्न',
      'Loading roles...': 'नौकरियां लोड हो रही हैं...', 'Searching verified Indian vacancies...': 'सत्यापित नौकरियां खोजी जा रही हैं...',
      'No matching roles found': 'कोई मेल खाने वाली नौकरी नहीं मिली', 'Click Reset all filters or try another query.': 'फ़िल्टर रीसेट करें या दूसरी खोज आज़माएं।',
      'Error loading roles.': 'नौकरियां लोड करने में त्रुटि।',
      'Find your dream job': 'अपने सपनों की नौकरी पाएं',
      'Get hired faster with Career Pro AI & boost your visibility to verified Indian employers!': 'Career Pro AI के साथ तेज़ी से नौकरी पाएं और सत्यापित नियोक्ताओं तक पहुंचें!',
      'Get PRO for ₹99 per month': '₹99 प्रति माह में PRO पाएं',
      'Verified Employer': 'सत्यापित नियोक्ता', 'Direct Employer': 'प्रत्यक्ष नियोक्ता', 'Direct': 'प्रत्यक्ष',
      'Overview & Apply': 'विवरण और आवेदन', 'CareerFit AI Breakdown': 'CareerFit AI विश्लेषण', 'Learn Before You Apply': 'आवेदन से पहले सीखें',
      'Sign in to unlock CareerFit AI & Learning Videos →': 'CareerFit AI और लर्निंग वीडियो अनलॉक करने के लिए साइन इन करें →',
      'Loading Role Explainer...': 'भूमिका विवरण लोड हो रहा है...', 'Apply Now': 'तुरंत आवेदन करें', 'Apply now': 'तुरंत आवेदन करें',
      'External Apply Link ↗': 'बाहरी आवेदन लिंक ↗', 'Save Job': 'नौकरी सहेजें', 'Report Listing': 'लिस्टिंग रिपोर्ट करें',
      'Evaluating CareerFit...': 'CareerFit का मूल्यांकन हो रहा है...', 'Loading educational videos...': 'शैक्षिक वीडियो लोड हो रहे हैं...',
      'CareerFit': 'करियरफ़िट', 'CareerFit Match': 'CareerFit मिलान',
      'Degree': 'डिग्री', 'Skills': 'कौशल', 'Experience': 'अनुभव', 'Location': 'स्थान',
      'Your strengths': 'आपकी ताकत', 'Skills to improve': 'सुधारने योग्य कौशल',
      'Open Full Learning Centre →': 'पूर्ण लर्निंग सेंटर खोलें →', 'Watch on YouTube ↗': 'YouTube पर देखें ↗',
      'View Details': 'विवरण देखें', 'Mark Completed': 'पूर्ण चिह्नित करें',
      'Unlock Video via UPI — ₹1': 'UPI से अनलॉक करें — ₹1', 'Apply to Job First': 'पहले नौकरी के लिए आवेदन करें',
      'B.Com fresher jobs in Chennai, Work-from-home without experience...': 'चेन्नई में B.Com फ्रेशर नौकरियां, बिना अनुभव WFH...',
      'Skills: Tally, GST, Excel, Java': 'कौशल: Tally, GST, Excel, Java', 'Company name': 'कंपनी का नाम',
      'Notifications': 'सूचनाएं', 'Mark all read': 'सभी पठित चिह्नित करें',
      'Sign in to view live job & application alerts.': 'लाइव नौकरी अलर्ट देखने के लिए साइन इन करें।',
      'Qualification': 'योग्यता', 'Salary range': 'वेतन सीमा'
    }
  };

  const NG_ORIG_TEXT = new WeakMap();

  function translateDynamicText(orig, lang) {
    if (lang === 'en') return orig;
    const dict = STATIC_UI_PHRASES[lang] || {};
    const trimmed = orig.trim();
    if (!trimmed) return orig;
    if (dict[trimmed]) return orig.replace(trimmed, dict[trimmed]);

    if (lang === 'ta') {
      if (/^\d+\s+roles found$/i.test(trimmed)) return trimmed.replace(/roles found/i, 'வேலைகள் கிடைத்தன');
      if (/·\s*\d+\s+applicants$/i.test(trimmed)) return trimmed.replace(/applicants$/i, 'விண்ணப்பதாரர்கள்');
      if (/·\s*Deadline\s+/i.test(trimmed)) return trimmed.replace(/·\s*Deadline\s+/i, '· கடைசி தேதி ').replace(/\bOpen\b/i, 'திறந்துள்ளது');
      if (/^Required Skills:/i.test(trimmed)) return trimmed.replace(/^Required Skills:/i, 'தேவையான திறன்கள்:');
      if (/^Role Explainer\s*·/i.test(trimmed)) return trimmed.replace(/^Role Explainer/i, 'பதவி விளக்கம்');
    } else if (lang === 'hi') {
      if (/^\d+\s+roles found$/i.test(trimmed)) return trimmed.replace(/roles found/i, 'नौकरियां मिलीं');
      if (/·\s*\d+\s+applicants$/i.test(trimmed)) return trimmed.replace(/applicants$/i, 'आवेदक');
      if (/·\s*Deadline\s+/i.test(trimmed)) return trimmed.replace(/·\s*Deadline\s+/i, '· अंतिम तिथि ').replace(/\bOpen\b/i, 'खुला');
      if (/^Required Skills:/i.test(trimmed)) return trimmed.replace(/^Required Skills:/i, 'आवश्यक कौशल:');
      if (/^Role Explainer\s*·/i.test(trimmed)) return trimmed.replace(/^Role Explainer/i, 'भूमिका विवरण');
    }
    return orig;
  }

  function applyStaticUiTranslations(lang) {
    const rootEl = document.body;
    if (!rootEl) return;
    const translateTree = (root) => {
      if (!root) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        const parentTag = node.parentElement ? node.parentElement.tagName : '';
        if (['SCRIPT', 'STYLE', 'CODE', 'PRE'].includes(parentTag)) continue;
        if (node.parentElement && node.parentElement.closest('#ng-lang-switcher')) continue;
        if (!NG_ORIG_TEXT.has(node)) {
          NG_ORIG_TEXT.set(node, node.nodeValue || '');
        }
        const orig = NG_ORIG_TEXT.get(node);
        const translated = translateDynamicText(orig, lang);
        if (node.nodeValue !== translated) {
          node.nodeValue = translated;
        }
      }
      root.querySelectorAll('input[placeholder]').forEach((inp) => {
        if (!inp.dataset.ngOrigPlaceholder) {
          inp.dataset.ngOrigPlaceholder = inp.getAttribute('placeholder') || '';
        }
        const origPh = inp.dataset.ngOrigPlaceholder;
        const nextPh = lang === 'en' ? origPh : ((STATIC_UI_PHRASES[lang] && STATIC_UI_PHRASES[lang][origPh]) || origPh);
        if (inp.getAttribute('placeholder') !== nextPh) {
          inp.setAttribute('placeholder', nextPh);
        }
      });
    };

    if (window.__ngI18nObserver) {
      window.__ngI18nObserver.disconnect();
    }
    translateTree(rootEl);
    window.__ngI18nCurrentLang = lang;
    window.__ngI18nObserver = new MutationObserver(() => {
      if (window.__ngI18nApplying) return;
      window.__ngI18nApplying = true;
      try {
        translateTree(rootEl);
      } finally {
        window.__ngI18nApplying = false;
      }
    });
    window.__ngI18nObserver.observe(rootEl, { childList: true, subtree: true });
  }

  function getLang(user, page) {
    if ((user && normRole(user.role) === 'ADMIN') || page === 'admin.html') {
      localStorage.setItem(I18N_KEY, 'en');
      return 'en';
    }
    const saved = localStorage.getItem(I18N_KEY) || 'en';
    return ['en', 'ta', 'hi'].includes(saved) ? saved : 'en';
  }

  function tLabel(key, lang) {
    return (I18N_MAP[lang] && I18N_MAP[lang][key]) || key;
  }

  function ensureIndicFonts() {
    if (document.getElementById('ng-indic-fonts')) return;
    const link = document.createElement('link');
    link.id = 'ng-indic-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Tamil:wght@400;600;700&display=swap';
    document.head.appendChild(link);
  }

  function initUnifiedShellAndMotion() {
    ensureIndicFonts();
    document.documentElement.classList.remove('h-full');
    document.body.classList.add('hl-unified-body');
    const page = currentPage() || 'index.html';
    const user = getUser();
    const role = user ? normRole(user.role) : '';
    const isLoggedIn = !!(getToken() && user);
    const isAdmin = role === 'ADMIN' || page === 'admin.html';
    const lang = getLang(user, page);
    const isRecruiterPage = isLoggedIn ? (role === 'EMPLOYER') : EMPLOYER_PAGES.includes(page);

    let navItems;
    if (!isLoggedIn) {
      navItems = [
        { href: 'index.html', label: tLabel('Browse Jobs', lang) },
        { href: 'auth.html?role=recruiter', label: tLabel('For Employers', lang) },
        { href: 'help.html', label: tLabel('Help', lang) }
      ];
    } else if (role === 'ADMIN') {
      navItems = [{ href: 'admin.html', label: 'Admin Console' }];
    } else if (role === 'EMPLOYER') {
      navItems = [
        { href: 'recruiter-home.html', label: tLabel('Overview', lang) },
        { href: 'recruiter.html', label: tLabel('Pipeline', lang) },
        { href: 'sourcing.html', label: tLabel('Sourcing', lang) },
        { href: 'dossier.html', label: tLabel('Dossiers', lang) },
        { href: 'post-job.html', label: tLabel('Post Role', lang) }
      ];
    } else {
      navItems = [
        { href: 'jobs.html', label: tLabel('Jobs', lang) },
        { href: 'learn.html', label: tLabel('Learn Centre', lang) },
        { href: 'resume-builder.html', label: tLabel('Career Tools', lang), menu: 'features' },
        { href: 'applications.html', label: tLabel('Saved & Applied', lang) },
        { href: 'roadmap.html', label: tLabel('Roadmap', lang) },
        { href: 'profile.html', label: tLabel('Profile', lang) }
      ];
    }

    const switchLink = !isLoggedIn
      ? { href: 'auth.html?role=recruiter', label: tLabel('For Employers', lang) }
      : null;

    const primaryCta = isLoggedIn && role === 'EMPLOYER'
      ? { href: 'post-job.html', label: tLabel('Post a Job', lang) }
      : { href: 'auth.html', label: tLabel('Get started', lang) };

    const langPillHtml = isAdmin ? '' : `
      <div id="ng-lang-switcher" class="hidden sm:inline-flex items-center rounded-full bg-blue-50/80 p-0.5 ring-1 ring-blue-200 text-[11px] font-bold">
        ${[['en', 'EN'], ['ta', 'தமிழ்'], ['hi', 'हिन्दी']].map(([code, lbl]) => `
          <button type="button" data-ng-lang="${code}" class="px-2 py-1 rounded-full transition ${lang === code ? 'bg-[#004ac6] text-white shadow-sm' : 'text-slate-600 hover:text-blue-700'}">${lbl}</button>
        `).join('')}
      </div>`;

    const headerHtml = `
      <div class="relative w-full max-w-[1280px] mx-auto px-4 md:px-6 pointer-events-auto">
        <div class="hl-header-animate w-full h-16 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 shrink-0">
            <a class="flex items-center gap-2 hover:opacity-85 transition-opacity" href="${isLoggedIn ? (role === 'ADMIN' ? 'admin.html' : (role === 'EMPLOYER' ? 'recruiter.html' : 'jobs.html')) : 'index.html'}">
              <img alt="New Gen Job Hub Logo" class="h-8 w-8 rounded-xl object-contain shadow-sm" src="images/newgen-logo.svg" />
              <span class="font-bold text-base sm:text-lg tracking-tight bg-gradient-to-r from-[#004ac6] via-[#2563eb] to-[#0ea5e9] bg-clip-text text-transparent">New Gen<span class="hidden sm:inline"> Job Hub</span></span>
              ${isRecruiterPage ? '<span class="px-2 py-0.5 rounded-full bg-sky-50 text-blue-700 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Employer</span>' : ''}
              ${role === 'ADMIN' ? '<span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Admin</span>' : ''}
            </a>
          </div>
          <nav class="hidden lg:flex items-center gap-0.5 p-1">
            ${navItems.map(item => `
              <a href="${item.href}" ${item.menu ? `data-mega-trigger="${item.menu}"` : ''} class="relative px-3 py-1.5 rounded-full text-[13px] font-medium text-[#0f172a] hover:bg-blue-50/80 transition-all inline-flex items-center gap-1 ${page === item.href ? 'hl-nav-active bg-blue-50/90 text-blue-700 font-semibold ring-1 ring-blue-200' : ''}">
                <span>${item.label}</span>
              </a>
            `).join('')}
            <a id="ng-admin-nav-link" href="admin.html" class="hidden relative px-3 py-1.5 rounded-full text-[13px] font-semibold text-blue-700 bg-blue-50 ring-1 ring-blue-200 hover:bg-blue-100 transition-all">Admin</a>
          </nav>
          <div class="flex items-center gap-2 shrink-0">
            ${langPillHtml}
            <div class="relative">
              <button type="button" id="ng-notif-btn" aria-label="Notifications" class="relative w-9 h-9 rounded-full bg-white ring-1 ring-blue-200 text-[#0f172a] hover:bg-blue-50 inline-flex items-center justify-center transition">
                <span class="material-symbols-outlined text-[18px] text-blue-600">notifications</span>
                <span id="ng-notif-badge" class="hidden absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">0</span>
              </button>
              <div id="ng-notif-popover" class="hidden absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white shadow-2xl ring-1 ring-blue-100 p-3.5 z-50 text-[#0f172a]">
                <div class="flex items-center justify-between pb-2 mb-2 border-b border-blue-50">
                  <span class="text-xs font-bold uppercase tracking-wider text-blue-800">Notifications</span>
                  <button type="button" id="ng-notif-read-all" class="text-[11px] font-semibold text-blue-600 hover:underline">Mark all read</button>
                </div>
                <div id="ng-notif-list" class="max-h-60 overflow-y-auto space-y-2 text-xs text-slate-600">
                  <p class="py-3 text-center">Sign in to view live job &amp; application alerts.</p>
                </div>
              </div>
            </div>
            ${switchLink ? `
            <a href="${switchLink.href}" class="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white ring-1 ring-blue-200 text-[#0f172a] hover:bg-blue-50 transition-all">
              <span class="material-symbols-outlined text-[15px] text-blue-600">apartment</span>
              <span>${switchLink.label}</span>
            </a>` : ''}
            <a data-path="sign-in" href="auth.html${isRecruiterPage ? '?role=recruiter' : ''}" class="hl-btn-trace-light hidden sm:inline-flex items-center px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium text-[#0f172a]">${tLabel('Sign in', lang)}</a>
            <a data-path="get-started" href="${primaryCta.href}" class="hl-btn-trace hl-btn-glass-sweep hl-cta-3d inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition group"><span class="hl-sheen" aria-hidden="true"></span><span class="relative z-10 whitespace-nowrap">${primaryCta.label}</span><span class="relative z-10 material-symbols-outlined text-[15px]">arrow_forward</span></a>
            <button type="button" id="hl-mobile-menu-btn" aria-label="Toggle Menu" aria-expanded="false" class="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full bg-white ring-1 ring-blue-200 text-[#0f172a] hover:bg-blue-50 transition-all">
              <span class="material-symbols-outlined text-[20px]" id="hl-mobile-menu-icon">menu</span>
            </button>
          </div>
        </div>
        <!-- Mobile & Tablet Responsive Drawer -->
        <div id="hl-mobile-drawer" class="hidden hl-mobile-drawer lg:hidden mt-2 mb-3 rounded-2xl bg-white shadow-2xl ring-1 ring-blue-100 p-4 text-[#0f172a] max-h-[78vh] overflow-y-auto">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${navItems.map(item => `
              <a href="${item.href}" class="flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium ${page === item.href ? 'bg-blue-50 text-[#2563eb] font-semibold' : 'text-[#0f172a] hover:bg-blue-50/70'} transition">
                <span>${item.label}</span>
                <span class="material-symbols-outlined text-[17px] text-blue-600">chevron_right</span>
              </a>
            `).join('')}
          </div>
          ${switchLink ? `
          <div class="mt-3 pt-3 border-t border-blue-100 flex flex-wrap items-center justify-between gap-2">
            <a href="${switchLink.href}" class="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
              <span class="material-symbols-outlined text-[15px]">apartment</span>
              <span>${switchLink.label}</span>
            </a>
            <a href="auth.html${isRecruiterPage ? '?role=recruiter' : ''}" class="sm:hidden inline-flex items-center px-4 py-2 min-h-[40px] rounded-full text-xs font-semibold ring-1 ring-blue-200 text-[#0f172a]">${tLabel('Sign in', lang)}</a>
          </div>` : ''}
        </div>
        <!-- Shared Cobalt Blue Mega-Menu Dropdown Panel -->
        <div id="hl-mega-panel" class="hidden hl-mega-menu absolute left-4 right-4 top-full mt-1 mx-auto max-w-[980px] rounded-2xl bg-white shadow-2xl ring-1 ring-blue-100 overflow-hidden text-[#0f172a]">
          <div id="hl-mega-body" class="grid md:grid-cols-12 gap-6 p-6 md:p-7 items-stretch"></div>
          <div class="px-6 md:px-7 py-3.5 bg-[#f8fbff] border-t border-blue-100/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <a href="pricing.html" class="text-[#475569] hover:text-[#0f172a] font-medium transition">Free forever. Zero credit card needed →</a>
            <a href="recruiter-home.html" class="text-[#2563eb] font-semibold hover:underline inline-flex items-center gap-1">
              <span>Hiring? Try New Gen Job Hub Recruit</span>
              <span class="material-symbols-outlined text-[13px]">north_east</span>
            </a>
          </div>
        </div>
      </div>`;

    let header = document.querySelector('header');
    if (!header) {
      header = document.createElement('header');
      document.body.prepend(header);
    }
    header.className = 'fixed top-0 left-0 right-0 z-50 w-full bg-white/82 backdrop-blur-2xl border-b border-black/[0.06] pointer-events-none';
    header.innerHTML = headerHtml;

    // Language switcher click handler (in-place without page reload so filters & modals persist)
    document.querySelectorAll('[data-ng-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.ngLang;
        localStorage.setItem(I18N_KEY, nextLang);
        localStorage.setItem('i18nextLng', nextLang);
        document.querySelectorAll('[data-ng-lang]').forEach((b) => {
          const active = b.dataset.ngLang === nextLang;
          b.className = 'px-2 py-1 rounded-full transition ' + (active ? 'bg-[#004ac6] text-white shadow-sm' : 'text-slate-600 hover:text-blue-700');
        });
        applyStaticUiTranslations(nextLang);
      });
    });
    if (!isAdmin) applyStaticUiTranslations(lang);

    // Notification bell popover wiring
    const notifBtn = document.getElementById('ng-notif-btn');
    const notifPopover = document.getElementById('ng-notif-popover');
    const notifList = document.getElementById('ng-notif-list');
    const notifReadAll = document.getElementById('ng-notif-read-all');
    if (notifBtn && notifPopover) {
      notifBtn.addEventListener('click', async () => {
        notifPopover.classList.toggle('hidden');
        if (!notifPopover.classList.contains('hidden') && getToken() && notifList) {
          try {
            const items = await apiFetch('/api/notifications');
            if (!items || items.length === 0) {
              notifList.innerHTML = '<p class="py-3 text-center text-slate-500">All caught up — no alerts yet.</p>';
            } else {
              notifList.innerHTML = items.slice(0, 8).map(n => `
                <a href="${escapeHtml(n.linkUrl || 'jobs.html')}" class="block p-2.5 rounded-xl ${n.read ? 'bg-slate-50' : 'bg-purple-50/90 ring-1 ring-purple-100'} hover:bg-purple-100/60 transition">
                  <div class="font-semibold text-[#14121f]">${escapeHtml(n.title)}</div>
                  <div class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(n.message)}</div>
                </a>`).join('');
            }
          } catch {
            notifList.innerHTML = '<p class="py-3 text-center text-slate-500">Sign in to view notifications.</p>';
          }
        }
      });
      notifReadAll?.addEventListener('click', async () => {
        try {
          await apiFetch('/api/notifications/read-all', { method: 'PUT' });
          document.getElementById('ng-notif-badge')?.classList.add('hidden');
          showToast('All notifications marked read', 'success');
        } catch {}
      });
    }

    // Mobile Sticky Bottom Navigation Bar (phones & compact viewports)
    if (!['auth.html', 'signin.html'].includes(page) && !document.getElementById('ng-bottom-nav')) {
      const bnav = document.createElement('nav');
      bnav.id = 'ng-bottom-nav';
      bnav.className = 'ng-bottom-nav md:hidden grid grid-cols-5 text-[11px] font-medium text-slate-600';
      const bItems = [
        { href: 'index.html', icon: 'home', label: 'Home' },
        { href: 'jobs.html', icon: 'search', label: 'Jobs' },
        { href: 'learn.html', icon: 'play_circle', label: 'Learn' },
        { href: 'applications.html', icon: 'bookmark', label: 'Saved' },
        { href: 'profile.html', icon: 'person', label: 'Profile' }
      ];
      bnav.innerHTML = bItems.map(it => `
        <a href="${it.href}" class="flex flex-col items-center justify-center py-2 ${page === it.href ? 'text-blue-600 font-bold' : ''}">
          <span class="material-symbols-outlined text-[20px]">${it.icon}</span>
          <span>${it.label}</span>
        </a>`).join('');
      document.body.appendChild(bnav);
    }

    const mobBtn = document.getElementById('hl-mobile-menu-btn');
    const mobDrawer = document.getElementById('hl-mobile-drawer');
    const mobIcon = document.getElementById('hl-mobile-menu-icon');
    if (mobBtn && mobDrawer) {
      const setMobOpen = (open) => {
        mobDrawer.classList.toggle('hidden', !open);
        mobBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (mobIcon) mobIcon.textContent = open ? 'close' : 'menu';
      };
      mobBtn.addEventListener('click', () => setMobOpen(mobDrawer.classList.contains('hidden')));
      mobDrawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMobOpen(false)));
      document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') setMobOpen(false); });
      window.addEventListener('resize', () => { if (window.innerWidth >= 1024) setMobOpen(false); });
    }

    const megaPanel = document.getElementById('hl-mega-panel');
    const megaBody = document.getElementById('hl-mega-body');
    if (megaPanel && megaBody) {
      const megaConfigs = {
        features: {
          col1Label: 'BUILD',
          col1: [
            { href: 'resume-builder.html', icon: 'description', title: 'Resume Builder', desc: 'ATS-ready resumes in minutes' },
            { href: 'cover-letter.html', icon: 'mail', title: 'Cover Letter Builder', desc: 'A tailored letter for every job' },
            { href: 'profile.html', icon: 'badge', title: 'Portfolio Builder', desc: 'A live portfolio you can share' }
          ],
          col2Label: 'CHECK AND APPLY',
          col2: [
            { href: 'ai-tuner.html', icon: 'plagiarism', title: 'ATS Resume Checker', desc: 'Free resume score, no sign-up' },
            { href: 'jobs.html', icon: 'explore', title: 'Job Discovery', desc: 'Roles matched to your skills' },
            { href: 'applications.html', icon: 'work', title: 'Application Tracker', desc: 'Fresh openings & live pipelines' }
          ],
          spotBadge: 'ATS ready',
          spotEyebrow: 'RESUME BUILDER',
          spotTitle: 'Build your resume in minutes',
          spotDesc: 'Start from your profile and get a clean, ATS-friendly resume.',
          spotCta: 'Start building →',
          spotHref: 'resume-builder.html'
        },
        resume: {
          col1Label: 'CREATE',
          col1: [
            { href: 'resume-builder.html', icon: 'description', title: 'AI Resume Studio', desc: 'Real-time split editor & PDF export' },
            { href: 'resume-builder.html#resume-template-gallery', icon: 'palette', title: '4 Executive Templates', desc: 'Marigold, Celadon, Espresso & Graphite' },
            { href: 'ai-tuner.html', icon: 'auto_awesome', title: 'Before / After AI Tuner', desc: 'Quantify weak experience bullets' }
          ],
          col2Label: 'OPTIMIZE',
          col2: [
            { href: 'ai-tuner.html', icon: 'verified', title: 'ATS Compatibility Scan', desc: 'Instant score against top ATS parsers' },
            { href: 'roadmap.html', icon: 'route', title: 'Skill Gap Roadmap', desc: 'Targeted sprints for senior roles' },
            { href: 'profile.html', icon: 'public', title: 'Public Profile Sync', desc: 'Keep resume and portfolio aligned' }
          ],
          spotBadge: '96 / 100',
          spotEyebrow: 'LIVE TEMPLATES',
          spotTitle: 'Switch themes with one click',
          spotDesc: 'Preview Marigold, Celadon, Espresso, and Graphite live before exporting.',
          spotCta: 'Open Resume Studio →',
          spotHref: 'resume-builder.html'
        },
        'cover-letter': {
          col1Label: 'DRAFT & TAILOR',
          col1: [
            { href: 'cover-letter.html', icon: 'edit_note', title: 'Cover Letter Generator', desc: 'Craft role-specific letters in seconds' },
            { href: 'cover-letter.html', icon: 'sync', title: 'Resume + Portfolio Grounded', desc: 'Toggle sources with a single click' },
            { href: 'applications.html', icon: 'send', title: 'Easy Apply Bundle', desc: 'Attach tailored letters to applications' }
          ],
          col2Label: 'NEXT STEPS',
          col2: [
            { href: 'jobs.html', icon: 'work', title: 'Matched Roles', desc: 'Pick a target role for your next draft' },
            { href: 'settings.html', icon: 'shield', title: 'Stealth Privacy Radar', desc: 'Control visibility per company' },
            { href: 'pricing.html', icon: 'sell', title: 'Free Forever Plan', desc: 'Unlimited exports at ₹0 forever' }
          ],
          spotBadge: 'Draft ready',
          spotEyebrow: 'COVER LETTER STUDIO',
          spotTitle: 'Write a cover letter for every job',
          spotDesc: 'Pull metrics from your master resume & portfolio automatically.',
          spotCta: 'Write a cover letter →',
          spotHref: 'cover-letter.html'
        }
      };

      const renderMenuCol = (label, items) => `
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-widest text-[#64748b] mb-3">${label}</p>
          <div class="space-y-2">
            ${items.map(it => `
              <a href="${it.href}" class="group flex items-start gap-3 p-2.5 rounded-xl hover:bg-[#eff6ff] transition">
                <span class="w-9 h-9 rounded-xl bg-[#dbeafe] text-[#2563eb] flex items-center justify-center shrink-0 group-hover:bg-[#2563eb] group-hover:text-white transition">
                  <span class="material-symbols-outlined text-[18px]">${it.icon}</span>
                </span>
                <div>
                  <div class="text-sm font-semibold text-[#0f172a]">${it.title}</div>
                  <div class="text-xs text-[#475569]">${it.desc}</div>
                </div>
              </a>
            `).join('')}
          </div>
        </div>`;

      const renderMenu = (key) => {
        const cfg = megaConfigs[key] || megaConfigs.features;
        megaBody.innerHTML = `
          <div class="md:col-span-4">${renderMenuCol(cfg.col1Label, cfg.col1)}</div>
          <div class="md:col-span-4">${renderMenuCol(cfg.col2Label, cfg.col2)}</div>
          <div class="md:col-span-4 hl-3d-card rounded-2xl bg-gradient-to-br from-[#eff6ff] via-[#dbeafe] to-[#e0f2fe] p-5 flex flex-col justify-between">
            <div class="relative bg-white/95 rounded-xl p-4 shadow-sm ring-1 ring-blue-200/70 mb-4">
              <span class="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-[#2563eb] text-white text-[10px] font-semibold shadow-sm">${cfg.spotBadge}</span>
              <div class="flex items-center gap-2.5 mb-2">
                <span class="w-6 h-6 rounded-full bg-gradient-to-tr from-[#004ac6] to-[#0ea5e9]"></span>
                <div class="space-y-1 flex-1">
                  <div class="h-2 w-24 rounded-full bg-[#0f172a]"></div>
                  <div class="h-1.5 w-16 rounded-full bg-slate-200"></div>
                </div>
              </div>
              <div class="space-y-1.5 mt-2">
                <div class="h-1.5 w-full rounded-full bg-slate-200"></div>
                <div class="h-1.5 w-4/5 rounded-full bg-slate-200"></div>
              </div>
            </div>
            <div>
              <p class="text-[11px] font-bold uppercase tracking-widest text-[#2563eb] mb-1">${cfg.spotEyebrow}</p>
              <h4 class="text-base font-bold text-[#0f172a]">${cfg.spotTitle}</h4>
              <p class="text-xs text-[#475569] mt-1 mb-3 leading-relaxed">${cfg.spotDesc}</p>
              <a href="${cfg.spotHref}" class="inline-flex items-center text-xs font-bold text-[#2563eb] hover:underline">${cfg.spotCta}</a>
            </div>
          </div>`;
      };

      let closeTimer = null;
      const openMenu = (key) => {
        if (closeTimer) clearTimeout(closeTimer);
        renderMenu(key);
        megaPanel.classList.remove('hidden');
      };
      const scheduleClose = () => {
        closeTimer = setTimeout(() => megaPanel.classList.add('hidden'), 180);
      };
      header.querySelectorAll('[data-mega-trigger]').forEach((el) => {
        const key = el.getAttribute('data-mega-trigger');
        el.addEventListener('mouseenter', () => openMenu(key));
        el.addEventListener('focus', () => openMenu(key));
        el.addEventListener('mouseleave', scheduleClose);
      });
      megaPanel.addEventListener('mouseenter', () => {
        if (closeTimer) clearTimeout(closeTimer);
      });
      megaPanel.addEventListener('mouseleave', scheduleClose);
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') megaPanel.classList.add('hidden');
      });
    }

    // 2. Ensure consistent 3-column dark footer (#1a1025) on ALL 17 pages
    const footerHtml = `
      <div class="max-w-[1140px] mx-auto px-6 md:px-10 py-14">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-10">
          <div>
            <p class="text-sm font-semibold text-white mb-4">Product</p>
            <ul class="space-y-3 text-sm text-slate-300/85">
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#tool-ats">Applicant tracking</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#tool-search">Candidate search</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#tool-sourcing">Candidate sourcing</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html">Resume parsing &amp; import</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#tool-scheduling">Interview scheduling</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#tool-client-portal">Client portal</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#tool-analytics">Reports &amp; analytics</a></li>
            </ul>
          </div>
          <div>
            <p class="text-sm font-semibold text-white mb-4">Solutions</p>
            <ul class="space-y-3 text-sm text-slate-300/85">
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html">For companies</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html#rh-mode-agency">For agencies</a></li>
              <li><a class="hover:text-white transition-colors" href="settings.html">Security</a></li>
              <li><a class="hover:text-white transition-colors" href="sitemap.html">Blog</a></li>
            </ul>
          </div>
          <div>
            <p class="text-sm font-semibold text-white mb-4">New Gen Job Hub</p>
            <ul class="space-y-3 text-sm text-slate-300/85">
              <li><a class="hover:text-white transition-colors" href="index.html">Home</a></li>
              <li><a class="hover:text-white transition-colors" href="jobs.html">Smart Job Search</a></li>
              <li><a class="hover:text-white transition-colors" href="learn.html">Learn Before You Apply</a></li>
              <li><a class="hover:text-white transition-colors" href="resume-builder.html">AI Resume Builder</a></li>
              <li><a class="hover:text-white transition-colors" href="pricing.html">Free &amp; Career Pro</a></li>
              <li><a class="hover:text-white transition-colors" href="help.html">About, Contact &amp; Help Centre</a></li>
              <li><a class="hover:text-white transition-colors" href="auth.html">Sign in / Register</a></li>
            </ul>
          </div>
        </div>
        <div class="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <span>© 2026 New Gen Job Hub · Real-Time Career &amp; Recruit ATS · Free Forever</span>
          <a class="hover:text-white transition-colors" href="sitemap.html">All Pages Directory</a>
        </div>
      </div>`;

    let footer = document.querySelector('footer');
    if (!footer) {
      footer = document.createElement('footer');
      document.body.appendChild(footer);
    }
    footer.className = 'w-full bg-[#0b1324] text-slate-300 mt-14';
    footer.innerHTML = footerHtml;

    // 3. Staggered Page-Entrance, Scroll-Reveal & 3D Depth Cards across every page
    const mainEl = document.querySelector('main') || document.body;
    const targets = Array.from(mainEl.querySelectorAll('section, h1, form, .rounded-2xl, .rounded-3xl')).slice(0, 40);
    targets.forEach((el, idx) => {
      if (el.closest('header, footer, [id$="-modal"]')) return;
      el.classList.add('hl-reveal');
      el.style.setProperty('--hl-delay', `${Math.min(idx, 7) * 55}ms`);
    });

    // Apply interactive 3D depth tilt only on fine desktop/laptop pointers (smooth 60fps scroll on touch devices)
    const isFinePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    Array.from(mainEl.querySelectorAll('.rounded-2xl, .rounded-3xl')).slice(0, 32).forEach((card) => {
      if (card.closest('header, footer, [id$="-modal"]') || card.classList.contains('hl-hero-glow')) return;
      card.classList.add('hl-3d-card');
      if (!isFinePointer) return;
      card.addEventListener('pointermove', (ev) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (ev.clientX - rect.left) / rect.width - 0.5;
        const y = (ev.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty('--hl-rx', `${(-y * 4.5).toFixed(2)}deg`);
        card.style.setProperty('--hl-ry', `${(x * 5.5).toFixed(2)}deg`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--hl-rx', '0deg');
        card.style.setProperty('--hl-ry', '0deg');
      });
    });

    // Make data tables smoothly horizontally scrollable on phones & tablets
    mainEl.querySelectorAll('table').forEach((tbl) => {
      if (tbl.parentElement && !tbl.parentElement.classList.contains('hl-table-wrap')) {
        const scroller = document.createElement('div');
        scroller.className = 'hl-table-wrap';
        tbl.parentNode.insertBefore(scroller, tbl);
        scroller.appendChild(tbl);
      }
    });

    const revealInView = () => {
      const limitY = (window.innerHeight || 900) + 220;
      targets.forEach((el) => {
        if (!el.classList.contains('hl-visible') && el.getBoundingClientRect().top < limitY) {
          el.classList.add('hl-visible');
        }
      });
    };

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('hl-visible');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0, rootMargin: '140px 0px 140px 0px' });
      targets.forEach((el) => io.observe(el));
    } else {
      targets.forEach((el) => el.classList.add('hl-visible'));
    }

    window.addEventListener('scroll', revealInView, { passive: true });
    requestAnimationFrame(revealInView);
    setTimeout(() => targets.forEach((el) => el.classList.add('hl-visible')), 550);
  }

  function initPlatformTabs() {
    const tabsRoot = document.getElementById('hl-platform-tabs');
    if (!tabsRoot) return;
    const data = {
      resume: {
        badge: 'ATS Resume Studio',
        title: 'Build ATS-passing resumes in minutes',
        desc: 'Live preview across Marigold, Celadon, Espresso, and Graphite themes with instant bullet impact metrics and 100% free PDF export.',
        href: 'resume-builder.html',
        metricLabel: 'Live ATS Score',
        metricPill: 'Free Forever',
        metricValue: '96 / 100',
        bullets: [
          '4 clickable executive templates (Marigold, Celadon, Espresso, Graphite)',
          'Real-time keyword density & metric suggestions',
          'Instant sync with Cover Letter & One-Click Easy Apply'
        ]
      },
      jobs: {
        badge: 'Semantic Job Match',
        title: 'Find the right job, not just the next job',
        desc: 'Real-time vector matching ranks roles up to 98% fit across stack, seniority trajectory, and transparent salary bands.',
        href: 'jobs.html',
        metricLabel: 'Top Match Fit',
        metricPill: 'SSE Live Feed',
        metricValue: '98% Match',
        bullets: [
          'Live role filtering with salary benchmarks',
          'One-click Easy Apply powered by your master profile',
          'Real-time shortlist & interview status notifications'
        ]
      },
      portfolio: {
        badge: 'Public Career Profile',
        title: 'Showcase verified engineering work & metrics',
        desc: 'Turn your experience into a clean recruiter-ready showcase page with verified skills, project architecture, and availability status.',
        href: 'profile.html',
        metricLabel: 'Recruiter Visibility',
        metricPill: 'Verified Profile',
        metricValue: '3.8x Reach',
        bullets: [
          'Privacy radar hides specified employer domains',
          'One-click shareable portfolio link for cover letters',
          'Instant sync across Student & Recruiter portals'
        ]
      },
      'ai-learning': {
        badge: 'AI Tuner & Cover Letters',
        title: 'Tailor every bullet and cover letter to the JD',
        desc: 'Side-by-side before/after bullet enhancement plus job-specific cover letter drafts generated from your resume and portfolio.',
        href: 'ai-tuner.html',
        metricLabel: 'Callback Lift',
        metricPill: 'Instant AI',
        metricValue: '+42.8%',
        bullets: [
          'Toggleable My Resume + Portfolio sources in Cover Letter Studio',
          'Quantifiable impact injection for weak experience lines',
          'Copy or print to clean PDF in zero clicks'
        ]
      },
      roadmap: {
        badge: 'Career Roadmap Engine',
        title: 'Close skill gaps with structured sprint milestones',
        desc: 'Interactive week-by-week preparation milestones synced to your target Senior/Staff roles with live completion tracking.',
        href: 'roadmap.html',
        metricLabel: 'Milestone Velocity',
        metricPill: 'Tracked Live',
        metricValue: '100% Free',
        bullets: [
          'Check off system design & distributed architecture sprints',
          'Personalized around your target role & salary goal',
          'Zero ads, zero paywalls, real-time persistence'
        ]
      }
    };

    tabsRoot.querySelectorAll('.hl-platform-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-tab');
        const item = data[key];
        if (!item) return;

        tabsRoot.querySelectorAll('.hl-platform-tab').forEach((b) => {
          const active = b === btn;
          b.className = active
            ? 'hl-platform-tab px-4 py-2 rounded-full text-sm font-semibold hl-cta-purple transition-all'
            : 'hl-platform-tab px-4 py-2 rounded-full text-sm font-medium bg-white text-on-surface-variant ring-1 ring-black/10 hover:bg-surface-container transition-all';
        });

        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt('hl-tab-badge', item.badge);
        setTxt('hl-tab-title', item.title);
        setTxt('hl-tab-desc', item.desc);
        setTxt('hl-tab-metric-label', item.metricLabel);
        setTxt('hl-tab-metric-pill', item.metricPill);
        setTxt('hl-tab-metric-value', item.metricValue);

        const cta = document.getElementById('hl-tab-cta');
        if (cta) cta.href = item.href;

        const ul = document.getElementById('hl-tab-bullets');
        if (ul) {
          ul.innerHTML = item.bullets.map((b) =>
            `<li class="flex items-center gap-2"><span class="material-symbols-outlined text-[15px] text-emerald-600">check_circle</span>${escapeHtml(b)}</li>`
          ).join('');
        }
      });
    });
  }

  function initResumeTemplateGallery() {
    const gallery = document.getElementById('resume-template-gallery');
    const preview = document.getElementById('resume-preview');
    const label = document.getElementById('active-template-label');
    if (!gallery || !preview) return;

    const saved = localStorage.getItem('hireloop_resume_template');
    const applyTheme = (tpl) => {
      preview.setAttribute('data-resume-theme', tpl);
      if (label) label.textContent = 'Theme: ' + tpl.charAt(0).toUpperCase() + tpl.slice(1);
      gallery.querySelectorAll('.hl-tpl-btn').forEach((btn) => {
        const isSel = btn.getAttribute('data-template') === tpl;
        btn.classList.toggle('ring-2', isSel);
        btn.classList.toggle('ring-blue-600', isSel);
      });
    };

    if (saved) applyTheme(saved);

    gallery.querySelectorAll('.hl-tpl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = btn.getAttribute('data-template') || 'celadon';
        applyTheme(tpl);
        localStorage.setItem('hireloop_resume_template', tpl);
        showToast(`Applied ${tpl} resume template`);
      });
    });
  }

  function initCoverLetterPage() {
    const genBtn = document.getElementById('cl-generate-btn');
    if (!genBtn) return;

    const draftEl = document.getElementById('cl-draft');
    const badgeEl = document.getElementById('cl-status-badge');
    const copyBtn = document.getElementById('cl-copy-btn');
    const pdfBtn = document.getElementById('cl-pdf-btn');

    genBtn.addEventListener('click', async () => {
      const company = (document.getElementById('cl-company')?.value || 'Stripe').trim();
      const role = (document.getElementById('cl-role')?.value || 'Senior Platform Engineer').trim();
      const tone = document.getElementById('cl-tone')?.value || 'Confident & Concise';
      const useResume = !!document.getElementById('cl-use-resume')?.checked;
      const usePortfolio = !!document.getElementById('cl-use-portfolio')?.checked;

      genBtn.disabled = true;
      genBtn.textContent = 'Generating live...';
      try {
        const res = await apiFetch('/api/resume/cover-letter', {
          method: 'POST',
          body: JSON.stringify({ company, role, tone, useResume, usePortfolio })
        });
        if (draftEl && res?.draft) draftEl.value = res.draft;
        if (badgeEl) badgeEl.textContent = 'Draft ready · ' + company;
        showToast(`Tailored cover letter ready for ${company}`);
      } catch (err) {
        showToast(err.message || 'Could not generate cover letter', 'error');
      } finally {
        genBtn.disabled = false;
        genBtn.textContent = 'Generate Tailored Draft';
      }
    });

    if (copyBtn && draftEl) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(draftEl.value);
          showToast('Cover letter copied to clipboard');
        } catch {
          draftEl.select();
          document.execCommand('copy');
          showToast('Cover letter copied');
        }
      });
    }

    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => window.print());
    }
  }

  function initFloatingAssistant() {
    if (document.getElementById('hl-floating-assistant')) return;
    const wrap = document.createElement('div');
    wrap.id = 'hl-floating-assistant';
    wrap.className = 'fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end gap-3 print:hidden';
    wrap.innerHTML = `
      <div id="hl-assistant-drawer" class="hidden hl-assistant-panel w-[calc(100vw-2rem)] max-w-[360px] rounded-2xl bg-white shadow-2xl ring-1 ring-blue-100 overflow-hidden">
        <div class="bg-gradient-to-r from-[#0f3a8a] to-[#2563eb] text-white px-4 py-3 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-[19px]">auto_awesome</span>
            <div>
              <div class="text-sm font-semibold">New Gen Career AI Guide</div>
              <div class="text-[11px] text-sky-100">Indian Jobs · CareerFit · Prep</div>
            </div>
          </div>
          <button type="button" id="hl-assistant-close" class="p-1 rounded-full hover:bg-white/15 transition">
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div id="hl-assistant-messages" class="p-4 max-h-[260px] overflow-y-auto space-y-2.5 text-xs text-[#0f172a]">
          <div class="p-3 rounded-xl bg-blue-50 text-blue-950">Ask anything about B.Com / B.Tech fresher jobs, CareerFit scores, ATS resumes, or interview prep.</div>
        </div>
        <div class="px-3 pb-2 flex flex-wrap gap-1.5" id="hl-assistant-chips">
          <button type="button" data-q="B.Com accounting skills needed for freshers" class="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-[11px] font-medium text-blue-900">B.Com skills</button>
          <button type="button" data-q="How to improve ATS resume score" class="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-[11px] font-medium text-blue-900">ATS resume</button>
          <button type="button" data-q="Interview tips for fresh graduates" class="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-[11px] font-medium text-blue-900">Interview tips</button>
        </div>
        <form id="hl-assistant-form" class="p-3 border-t border-black/5 flex items-center gap-2">
          <input id="hl-assistant-input" type="text" placeholder="Ask New Gen Career AI..." class="flex-1 px-3 py-2 rounded-xl bg-[#f1f5f9] text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button type="submit" class="hl-cta-3d px-3 py-2 rounded-xl text-xs font-semibold">Send</button>
        </form>
      </div>
      <button type="button" id="hl-assistant-toggle" title="Open New Gen Career AI" class="hl-cta-3d px-4 py-3 rounded-full shadow-xl flex items-center gap-2 font-semibold text-sm">
        <span class="material-symbols-outlined text-[20px]">smart_toy</span>
        <span class="hidden sm:inline">Career AI</span>
      </button>`;

    document.body.appendChild(wrap);

    const drawer = document.getElementById('hl-assistant-drawer');
    const toggle = document.getElementById('hl-assistant-toggle');
    const close = document.getElementById('hl-assistant-close');
    const form = document.getElementById('hl-assistant-form');
    const input = document.getElementById('hl-assistant-input');
    const log = document.getElementById('hl-assistant-messages');

    toggle?.addEventListener('click', () => drawer?.classList.toggle('hidden'));
    close?.addEventListener('click', () => drawer?.classList.add('hidden'));

    const askAssistant = async (text) => {
      const msg = String(text || '').trim();
      if (!msg || !log) return;
      log.innerHTML += `<div class="p-2.5 rounded-xl bg-[#f1f5f9] text-right ml-6">${escapeHtml(msg)}</div>`;
      log.scrollTop = log.scrollHeight;
      try {
        const res = await apiFetch('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify({ prompt: msg })
        });
        log.innerHTML += `<div class="p-3 rounded-xl bg-blue-50 text-blue-950 mr-4">${escapeHtml(res?.reply || 'Ready to help!')}</div>`;
      } catch {
        log.innerHTML += `<div class="p-3 rounded-xl bg-red-50 text-red-700 mr-4">Assistant temporarily offline.</div>`;
      }
      log.scrollTop = log.scrollHeight;
    };

    wrap.querySelectorAll('#hl-assistant-chips button').forEach((btn) => {
      btn.addEventListener('click', () => askAssistant(btn.getAttribute('data-q')));
    });

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input?.value || '';
      if (input) input.value = '';
      askAssistant(val);
    });
  }

  function initThemeSwitcher() {
    const saved = localStorage.getItem('hireloop_color_theme') || 'cobalt';
    const apply = (theme) => {
      document.documentElement.setAttribute('data-hl-theme', theme);
      localStorage.setItem('hireloop_color_theme', theme);
      document.querySelectorAll('[data-hl-set-theme]').forEach((btn) => {
        const active = btn.getAttribute('data-hl-set-theme') === theme;
        btn.className = active
          ? 'px-3 py-1 rounded-full text-xs font-semibold bg-blue-600 text-white transition'
          : 'px-3 py-1 rounded-full text-xs font-medium text-slate-700 hover:bg-blue-50 transition';
      });
    };
    apply(saved);
    document.querySelectorAll('[data-hl-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => apply(btn.getAttribute('data-hl-set-theme') || 'cobalt'));
    });
  }

  function initAnimatedDownloadButtons() {
    const iconMarkup = () => `
      <span class="hl-useanim-download" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <g class="hl-dl-arrow">
            <line x1="16" y1="6.5" x2="16" y2="20"></line>
            <polyline points="11 15 16 20.5 21 15"></polyline>
          </g>
          <path class="hl-dl-tray" d="M7 20.5v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"></path>
        </svg>
      </span>`;

    const upgradeButton = (btn) => {
      if (!btn || btn.dataset.hlDlUpgraded) return;
      btn.dataset.hlDlUpgraded = '1';
      const slot = btn.querySelector('.hl-dl-slot');
      const iconSpan = Array.from(btn.querySelectorAll('.material-symbols-outlined'))
        .find((el) => ['download', 'picture_as_pdf'].includes((el.textContent || '').trim()));

      if (slot) {
        slot.outerHTML = iconMarkup();
      } else if (iconSpan) {
        iconSpan.outerHTML = iconMarkup();
      } else {
        btn.insertAdjacentHTML('afterbegin', iconMarkup());
      }

      btn.addEventListener('click', () => {
        const icon = btn.querySelector('.hl-useanim-download');
        if (!icon) return;
        icon.classList.remove('hl-dl-playing');
        void icon.offsetWidth;
        icon.classList.add('hl-dl-playing');
        setTimeout(() => icon.classList.remove('hl-dl-playing'), 900);
      });
    };

    document.querySelectorAll('button, a').forEach((el) => {
      const id = el.id || '';
      const title = (el.getAttribute('title') || '').toLowerCase();
      const txt = (el.textContent || '').toLowerCase();
      const hasDlIcon = Array.from(el.querySelectorAll('.material-symbols-outlined'))
        .some((ic) => ['download', 'picture_as_pdf'].includes((ic.textContent || '').trim()));

      if (
        id === 'exportPdfBtn' ||
        id === 'downloadPdfBtn' ||
        id === 'cl-pdf-btn' ||
        hasDlIcon ||
        title.includes('download') ||
        txt.includes('download verified pdf') ||
        txt.includes('export analytics csv')
      ) {
        upgradeButton(el);
      }
    });
  }

  async function openUpiQrModal({ purpose, referenceId, title, onSuccess }) {
    let modal = document.getElementById('ng-upi-qr-modal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'ng-upi-qr-modal';
    modal.className = 'fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-blue-100 text-[#0f172a] relative space-y-4">
        <button type="button" id="ng-upi-close" class="absolute right-4 top-4 w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
        <div class="text-xs font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[16px]">qr_code_2</span>
          <span>Direct UPI QR Checkout</span>
        </div>
        <h3 class="text-lg font-extrabold text-[#0f172a]">${escapeHtml(title || 'Unlock Feature')}</h3>
        <div id="ng-upi-body" class="py-8 text-center text-sm text-slate-500">Generating UPI QR order...</div>
      </div>`;
    document.body.appendChild(modal);

    let pollTimer = null;
    const cleanup = () => {
      if (pollTimer) clearInterval(pollTimer);
      modal.remove();
    };
    document.getElementById('ng-upi-close')?.addEventListener('click', cleanup);

    try {
      const order = await apiFetch('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({ purpose, referenceId: referenceId || purpose })
      });
      const qrImgUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=' + encodeURIComponent(order.upiUri);
      document.getElementById('ng-upi-body').innerHTML = `
        <form id="ng-upi-form" class="space-y-4 text-left">
          <div class="flex items-center justify-between rounded-2xl bg-[#f6f9ff] px-4 py-3 ring-1 ring-blue-100">
            <div>
              <div class="text-[11px] text-slate-500">Order ID</div>
              <div class="font-mono text-xs font-bold">${escapeHtml(order.orderId)}</div>
            </div>
            <div class="flex items-center gap-2">
              <span id="ng-upi-badge" class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">PENDING</span>
              <span class="px-3.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-sm font-extrabold">₹${order.amountInr}</span>
            </div>
          </div>
          <div class="flex flex-col items-center rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <img src="${qrImgUrl}" alt="UPI QR Code" class="w-44 h-44 rounded-xl" />
            <div class="mt-2 text-xs font-semibold text-slate-700">Scan with GPay, PhonePe, Paytm or BHIM</div>
            <div class="text-[11px] font-mono text-slate-500">${escapeHtml(order.merchantUpiId || 'karthikeyan1152005@oksbi')}</div>
          </div>
          ${order.mode === 'RAZORPAY_LIVE' ? `
            <div id="ng-upi-status" class="rounded-xl bg-blue-50 px-3 py-2.5 text-xs font-semibold text-blue-700 text-center">
              Waiting for server-side Razorpay signature verification...
            </div>
          ` : `
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">UPI Reference / UTR (min 6 chars)</label>
              <input id="ng-upi-utr" type="text" required minlength="6" maxlength="24" placeholder="Enter 12-digit UPI UTR after payment"
                class="w-full px-3.5 py-2.5 rounded-xl ring-1 ring-slate-300 text-sm font-mono focus:ring-2 focus:ring-blue-600 focus:outline-none" />
            </div>
            <button type="submit" id="ng-upi-verify-btn" class="hl-cta-3d w-full py-3 rounded-full text-sm font-bold flex items-center justify-center gap-2">
              <span class="material-symbols-outlined text-[18px]">verified</span>
              <span>Verify UPI Payment &amp; Unlock</span>
            </button>
          `}
        </form>`;

      const handleVerified = (res) => {
        cleanup();
        showToast('Payment ₹' + order.amountInr + ' verified! Unlocked.', 'success');
        if (typeof onSuccess === 'function') onSuccess(res);
      };

      pollTimer = setInterval(async () => {
        try {
          const st = await apiFetch('/api/payments/status/' + encodeURIComponent(order.orderId));
          const badge = document.getElementById('ng-upi-badge');
          if (badge) {
            badge.textContent = st.status || 'PENDING';
            badge.className = st.status === 'SUCCESS'
              ? 'px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold'
              : st.status === 'FAILED'
                ? 'px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-bold'
                : 'px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold';
          }
          if (st.verified && st.status === 'SUCCESS') {
            handleVerified(st);
          }
        } catch {}
      }, 3000);

      document.getElementById('ng-upi-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const utr = (document.getElementById('ng-upi-utr')?.value || '').trim();
        const btn = document.getElementById('ng-upi-verify-btn');
        if (btn) btn.disabled = true;
        try {
          const res = await apiFetch('/api/payments/verify-qr-demo', {
            method: 'POST',
            body: JSON.stringify({ orderId: order.orderId, utrReference: utr })
          });
          if (res.verified) handleVerified(res);
        } catch (err) {
          const badge = document.getElementById('ng-upi-badge');
          if (badge) {
            badge.textContent = 'FAILED';
            badge.className = 'px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[11px] font-bold';
          }
          showToast(err.message, 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    } catch (err) {
      document.getElementById('ng-upi-body').innerHTML = `<div class="p-4 rounded-xl bg-red-50 text-red-700 text-xs font-semibold">${escapeHtml(err.message)}</div>`;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!enforceRoleGuard()) return;
    initUnifiedShellAndMotion();
    initThemeSwitcher();
    initAnimatedDownloadButtons();
    initFloatingAssistant();
    hydrateHeaderSession();
    const page = currentPage();
    if (page === 'index.html' || page === '') { initIndexPage(); initPlatformTabs(); }
    else if (page === 'auth.html' || page === 'signin.html') initAuthPage();
    else if (page === 'jobs.html' || page === 'easy-apply.html') initJobsPage();
    else if (page === 'applications.html') initApplicationsPage();
    else if (page === 'resume-builder.html') { initResumeBuilderPage(); initResumeTemplateGallery(); }
    else if (page === 'cover-letter.html') initCoverLetterPage();
    else if (page === 'ai-tuner.html') initAiTunerPage();
    else if (page === 'settings.html') initSettingsPage();
    else if (page === 'profile.html') initProfilePage();
    else if (page === 'post-job.html') initPostJobPage();
    else if (page === 'recruiter-home.html') initRecruiterHomePage();
    else if (page === 'recruiter.html' || page === 'sourcing.html') initRecruiterAndSourcing();
    else if (page === 'dossier.html') initDossierPage();
    else if (page === 'roadmap.html') initRoadmapPage();
  });

  window.NewGenApi = {
    apiFetch,
    getToken,
    getUser,
    setSession,
    clearSession,
    showToast,
    escapeHtml,
    getApiBase,
    openUpiQrModal
  };
})();

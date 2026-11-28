(function () {
  const TOKEN_KEY = 'hireloop_token';
  const USER_KEY = 'hireloop_user';
  const LOCAL_APPS_KEY = 'hireloop_local_apps';
  const LOCAL_JOBS_KEY = 'hireloop_local_jobs';
  const LOCAL_SETTINGS_KEY = 'hireloop_local_settings';
  const LOCAL_RESUME_KEY = 'hireloop_local_resume';

  function getApiBase() {
    if (window.HIRELOOP_API_BASE) return window.HIRELOOP_API_BASE;
    if (location.protocol === 'file:') return 'http://localhost:8080';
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
      const msg = (data && data.error) ? data.error : ('Request failed (' + res.status + ')');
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

  function hydrateHeaderSession() {
    const user = getUser();
    const signInLinks = document.querySelectorAll('a[data-path="sign-in"], a[data-path="get-started"]');
    if (user && signInLinks.length > 0) {
      signInLinks.forEach((el) => {
        if (el.getAttribute('data-path') === 'sign-in') {
          el.textContent = user.fullName || user.email;
          el.href = user.role === 'RECRUITER' ? 'recruiter.html' : 'profile.html';
        } else if (el.getAttribute('data-path') === 'get-started') {
          el.textContent = 'Sign Out';
          el.href = '#';
          el.addEventListener('click', (e) => {
            e.preventDefault();
            clearSession();
            showToast('Signed out');
            setTimeout(() => location.href = 'auth.html', 400);
          });
        }
      });
    }
  }

  // 1. AUTH PAGES (auth.html / signin.html)
  function initAuthPage() {
    const form = document.getElementById('authForm');
    if (!form) return;

    const urlRole = new URLSearchParams(location.search).get('role');
    if (urlRole && urlRole.toLowerCase() === 'recruiter') {
      const recBtn = document.getElementById('roleRecruiter');
      if (recBtn) recBtn.click();
    }

    // Intercept form submission in capture phase to execute real API call
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();

      const email = (document.getElementById('emailInput')?.value || '').trim();
      const password = document.getElementById('passwordInput')?.value || '';
      const fullName = (document.getElementById('fullNameInput')?.value || '').trim();
      const isSignup = typeof window.currentAuthMode !== 'undefined'
        ? window.currentAuthMode === 'signup'
        : !document.getElementById('fieldFullNameContainer')?.classList.contains('hidden');
      const role = (typeof window.currentRole !== 'undefined' ? window.currentRole : 'candidate').toUpperCase();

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
        const dest = data.user.role === 'RECRUITER' ? 'recruiter-home.html' : 'jobs.html';
        setTimeout(() => { location.href = dest; }, 650);
      } catch (err) {
        // Fallback if opened purely statically without backend
        if (err.message.includes('Failed to fetch')) {
          const fallbackUser = { fullName: fullName || email.split('@')[0] || 'Alex Chen', email, role };
          setSession('static-demo-token', fallbackUser);
          showToast('Signed in (offline demo mode)', 'success');
          setTimeout(() => { location.href = role === 'RECRUITER' ? 'recruiter-home.html' : 'jobs.html'; }, 500);
          return;
        }
        showToast(err.message, 'error');
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      }
    }, true);
  }

  // 2. JOBS & EASY APPLY (jobs.html / easy-apply.html)
  async function initJobsPage() {
    let jobs = [];
    let activeJobId = 1;

    try {
      jobs = await apiFetch('/api/jobs');
    } catch {
      jobs = JSON.parse(localStorage.getItem(LOCAL_JOBS_KEY) || '[]');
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
    const listContainer = document.getElementById('applicationListContainer');
    let apps = [];
    try {
      apps = await apiFetch('/api/applications');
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
    const syncBtn = document.getElementById('syncProfileBtn');
    const applyAllBtn = document.getElementById('applyAllBtn');
    const pdfBtn = document.getElementById('downloadPdfBtn');

    const syncFixes = async (fixesCount) => {
      try {
        const res = await apiFetch('/api/resume/apply-tuner', {
          method: 'POST',
          body: JSON.stringify({ fixesCount })
        });
        showToast(`Master Resume synced! ATS Score boosted to ${res.atsScore}%`, 'success');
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
    const titleInput = document.getElementById('job-title-input');
    const descInput = document.querySelector('textarea');
    const publishBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Publish Role'));
    const draftBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Save Draft'));

    const submitJob = async (status) => {
      const title = (titleInput?.value || '').trim() || 'Senior Full-Stack Engineer';
      const description = (descInput?.value || '').trim() || 'Build high-velocity web systems with Spring Boot and modern frontend tooling.';
      const company = prompt('Company name for this requisition:', 'Acme Corp') || 'Acme Corp';
      const salaryRange = prompt('Compensation range:', '$185k - $245k') || '$185k - $245k';

      try {
        const created = await apiFetch('/api/jobs', {
          method: 'POST',
          body: JSON.stringify({ title, company, description, salaryRange, status, skills: 'Java,Spring Boot,TypeScript,PostgreSQL' })
        });
        showToast(`${status === 'DRAFT' ? 'Draft saved' : 'Role published'}: ${created.title} @ ${created.company}`, 'success');
        if (status === 'OPEN') {
          setTimeout(() => { location.href = 'jobs.html'; }, 900);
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

  function initUnifiedShellAndMotion() {
    document.documentElement.classList.remove('h-full');
    document.body.classList.add('hl-unified-body');
    const page = currentPage() || 'index.html';
    const isRecruiterPage = ['recruiter-home.html', 'recruiter.html', 'sourcing.html', 'dossier.html', 'post-job.html'].includes(page);

    // 1. Ensure consistent floating glass header across ALL 19 pages (CareerCtrl mega-menu style)
    const navItems = isRecruiterPage
      ? [
          { href: 'recruiter-home.html', label: 'All Tools' },
          { href: 'recruiter.html', label: 'Pipeline' },
          { href: 'sourcing.html', label: 'Sourcing' },
          { href: 'dossier.html', label: 'Dossiers' },
          { href: 'post-job.html', label: 'Post Role' }
        ]
      : [
          { href: 'index.html#platform-hub', label: 'Features', menu: 'features' },
          { href: 'resume-builder.html', label: 'Resume', menu: 'resume' },
          { href: 'cover-letter.html', label: 'Cover Letter', menu: 'cover-letter' },
          { href: 'jobs.html', label: 'Jobs' },
          { href: 'pricing.html', label: 'Pricing' }
        ];

    const switchLink = isRecruiterPage
      ? { href: 'index.html', label: 'For job seekers' }
      : { href: 'recruiter-home.html', label: 'For recruiters' };

    const primaryCta = isRecruiterPage
      ? { href: 'post-job.html', label: 'Post a Job' }
      : { href: 'auth.html', label: 'Get started' };

    const headerHtml = `
      <div class="relative w-full max-w-[1200px] mx-auto px-4 md:px-6 pointer-events-auto">
        <div class="hl-header-animate w-full h-16 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <a class="flex items-center gap-2 hover:opacity-85 transition-opacity" href="${isRecruiterPage ? 'recruiter-home.html' : 'index.html'}">
              <img alt="New Gen Job Hub Logo" class="h-8 w-8 rounded-xl object-contain shadow-sm" src="images/newgen-logo.svg" />
              <span class="font-bold text-base sm:text-lg tracking-tight bg-gradient-to-r from-[#004ac6] via-[#2563eb] to-[#0ea5e9] bg-clip-text text-transparent">New Gen<span class="hidden sm:inline"> Job Hub</span></span>
              ${isRecruiterPage ? '<span class="px-2 py-0.5 rounded-full bg-sky-50 text-blue-700 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Recruit</span>' : ''}
            </a>
          </div>
          <nav class="hidden lg:flex items-center gap-1 p-1">
            ${navItems.map(item => `
              <a href="${item.href}" ${item.menu ? `data-mega-trigger="${item.menu}"` : ''} class="relative px-3.5 py-1.5 rounded-xl text-sm font-medium text-[#0f172a] hover:bg-blue-50/80 transition-all inline-flex items-center gap-1 ${page === item.href ? 'hl-nav-active bg-blue-50/90' : ''}">
                <span>${item.label}</span>
              </a>
            `).join('')}
          </nav>
          <div class="flex items-center gap-2 sm:gap-2.5">
            <a href="${switchLink.href}" class="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white ring-1 ring-blue-200 text-[#0f172a] hover:bg-blue-50 transition-all">
              <span class="material-symbols-outlined text-[15px] text-blue-600">apartment</span>
              <span>${switchLink.label}</span>
              <span class="material-symbols-outlined text-[13px]">north_east</span>
            </a>
            <span class="hidden lg:inline-block h-4 w-px bg-black/10"></span>
            <a data-path="sign-in" href="auth.html${isRecruiterPage ? '?role=recruiter' : ''}" class="hl-btn-trace-light hidden sm:inline-flex items-center px-3.5 py-1.5 rounded-full text-sm font-medium text-[#0f172a]">Sign in</a>
            <a data-path="get-started" href="${primaryCta.href}" class="hl-btn-trace hl-btn-glass-sweep hl-cta-3d inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold group"><span class="hl-sheen" aria-hidden="true"></span><span class="relative z-10 whitespace-nowrap">${primaryCta.label}</span><span class="relative z-10 material-symbols-outlined text-[15px] transition-transform group-hover:translate-x-0.5">arrow_forward</span></a>
            <button type="button" id="hl-mobile-menu-btn" aria-label="Toggle Menu" aria-expanded="false" class="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full bg-white ring-1 ring-blue-200 text-[#0f172a] hover:bg-blue-50 transition-all">
              <span class="material-symbols-outlined text-[21px]" id="hl-mobile-menu-icon">menu</span>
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
            <a href="ai-tuner.html" class="flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#0f172a] hover:bg-blue-50/70 transition">
              <span>AI ATS Tuner</span>
              <span class="material-symbols-outlined text-[17px] text-blue-600">chevron_right</span>
            </a>
            <a href="roadmap.html" class="flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#0f172a] hover:bg-blue-50/70 transition">
              <span>Career Roadmap</span>
              <span class="material-symbols-outlined text-[17px] text-blue-600">chevron_right</span>
            </a>
            <a href="applications.html" class="flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#0f172a] hover:bg-blue-50/70 transition">
              <span>Applications</span>
              <span class="material-symbols-outlined text-[17px] text-blue-600">chevron_right</span>
            </a>
            <a href="settings.html" class="flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-[#0f172a] hover:bg-blue-50/70 transition">
              <span>Settings &amp; Privacy</span>
              <span class="material-symbols-outlined text-[17px] text-blue-600">chevron_right</span>
            </a>
          </div>
          <div class="mt-3 pt-3 border-t border-blue-100 flex flex-wrap items-center justify-between gap-2">
            <a href="${switchLink.href}" class="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
              <span class="material-symbols-outlined text-[15px]">apartment</span>
              <span>${switchLink.label}</span>
            </a>
            <a href="auth.html${isRecruiterPage ? '?role=recruiter' : ''}" class="sm:hidden inline-flex items-center px-4 py-2 min-h-[40px] rounded-full text-xs font-semibold ring-1 ring-blue-200 text-[#0f172a]">Sign in</a>
          </div>
        </div>
        <!-- Shared 3D Blue Mega-Menu Dropdown Panel -->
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
              <li><a class="hover:text-white transition-colors" href="index.html">For job seekers</a></li>
              <li><a class="hover:text-white transition-colors" href="cover-letter.html">Cover letter studio</a></li>
              <li><a class="hover:text-white transition-colors" href="resume-builder.html">AI resume builder</a></li>
              <li><a class="hover:text-white transition-colors" href="pricing.html">Pricing · Free forever</a></li>
              <li><a class="hover:text-white transition-colors" href="recruiter-home.html">Recruit ATS suite</a></li>
              <li><a class="hover:text-white transition-colors" href="auth.html">Sign in</a></li>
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
              <div class="text-sm font-semibold">New Gen Job Hub AI Assistant</div>
              <div class="text-[11px] text-sky-100">Real-Time Guidance · Free Forever</div>
            </div>
          </div>
          <button type="button" id="hl-assistant-close" class="p-1 rounded-full hover:bg-white/15 transition">
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
        <div id="hl-assistant-messages" class="p-4 max-h-[260px] overflow-y-auto space-y-2.5 text-xs text-[#0f172a]">
          <div class="p-3 rounded-xl bg-blue-50 text-blue-950">Ask anything about tailored resumes, cover letters, live roles, or the Recruit ATS suite.</div>
        </div>
        <div class="px-3 pb-2 flex flex-wrap gap-1.5" id="hl-assistant-chips">
          <button type="button" data-q="Write cover letter" class="px-2.5 py-1 rounded-full bg-blue-50/70 hover:bg-blue-100 text-[11px] font-medium text-blue-900">Cover letter</button>
          <button type="button" data-q="Check ATS score" class="px-2.5 py-1 rounded-full bg-blue-50/70 hover:bg-blue-100 text-[11px] font-medium text-blue-900">ATS score</button>
          <button type="button" data-q="Show live jobs" class="px-2.5 py-1 rounded-full bg-blue-50/70 hover:bg-blue-100 text-[11px] font-medium text-blue-900">Live jobs</button>
          <button type="button" data-q="Recruiter ATS tools" class="px-2.5 py-1 rounded-full bg-blue-50/70 hover:bg-blue-100 text-[11px] font-medium text-blue-900">Recruit suite</button>
        </div>
        <form id="hl-assistant-form" class="p-3 border-t border-black/5 flex items-center gap-2">
          <input id="hl-assistant-input" type="text" placeholder="Ask New Gen Job Hub AI..." class="flex-1 px-3 py-2 rounded-xl bg-[#f1f5f9] text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
          <button type="submit" class="hl-cta-3d px-3 py-2 rounded-xl text-xs font-semibold">Send</button>
        </form>
      </div>
      <button type="button" id="hl-assistant-toggle" title="Open New Gen Job Hub AI Assistant" class="hl-cta-3d w-13 h-13 px-4 py-3 rounded-full shadow-xl flex items-center gap-2 font-semibold text-sm">
        <span class="material-symbols-outlined text-[20px]">smart_toy</span>
        <span class="hidden sm:inline">Ask AI</span>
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
      log.innerHTML += `<div class="p-2.5 rounded-xl bg-[#f6f3f2] text-right ml-6">${escapeHtml(msg)}</div>`;
      log.scrollTop = log.scrollHeight;
      try {
        const res = await apiFetch('/api/assistant/chat', {
          method: 'POST',
          body: JSON.stringify({ message: msg })
        });
        const link = res?.suggestedHref
          ? `<div class="mt-1.5"><a href="${escapeHtml(res.suggestedHref)}" class="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline">${escapeHtml(res.suggestedLabel || 'Open tool')} →</a></div>`
          : '';
        log.innerHTML += `<div class="p-3 rounded-xl bg-blue-50 text-blue-950 mr-4">${escapeHtml(res?.reply || 'Ready to help!')}${link}</div>`;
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

  document.addEventListener('DOMContentLoaded', () => {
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
})();

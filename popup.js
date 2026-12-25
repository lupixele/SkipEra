(() => {
  const DEFAULT_SETTINGS = {
    skipVideos: true,
    markReadings: true,
    autoAdvance: true,
    settleDelay: 4,
    nextDelay: 5,
    accent: 'orange',
  };

  const VALID_ACCENTS = new Set(['orange', 'lime', 'blue', 'pink', 'yellow']);
  const LOG_ICONS = {
    video: 'skip_next',
    complete: 'check_circle',
    next: 'arrow_forward',
    start: 'play_arrow',
    stop: 'stop',
  };

  const state = {
    tabId: null,
    tabUrl: '',
    onCoursera: false,
    connected: false,
    isRunning: false,
    phase: 'idle',
    lastAction: 'Ready on Coursera.',
    stats: { videosSkipped: 0, itemsMarked: 0, pagesAdvanced: 0 },
    log: [],
    savedSettings: { ...DEFAULT_SETTINGS },
    pollTimer: null,
  };

  const el = {
    statusBadge: document.getElementById('statusBadge'),
    tabSubtitle: document.getElementById('tabSubtitle'),
    statusText: document.getElementById('statusText'),
    progressWrap: document.getElementById('progressWrap'),
    tabAlert: document.getElementById('tabAlert'),
    tabAlertTitle: document.getElementById('tabAlertTitle'),
    tabAlertText: document.getElementById('tabAlertText'),
    primaryBtn: document.getElementById('primaryBtn'),
    primaryIcon: document.getElementById('primaryIcon'),
    primaryLabel: document.getElementById('primaryLabel'),
    secondaryBtn: document.getElementById('secondaryBtn'),
    secondaryIcon: document.getElementById('secondaryIcon'),
    secondaryLabel: document.getElementById('secondaryLabel'),
    refreshBtn: document.getElementById('refreshBtn'),
    sessionWidget: document.getElementById('sessionWidget'),
    statVideos: document.getElementById('statVideos'),
    statMarked: document.getElementById('statMarked'),
    statNext: document.getElementById('statNext'),
    clearLogBtn: document.getElementById('clearLogBtn'),
    goRunnerBtn: document.getElementById('goRunnerBtn'),
    activityEmpty: document.getElementById('activityEmpty'),
    activityList: document.getElementById('activityList'),
    form: document.getElementById('settings-form'),
    optSkipVideos: document.getElementById('optSkipVideos'),
    optMarkReadings: document.getElementById('optMarkReadings'),
    optAutoAdvance: document.getElementById('optAutoAdvance'),
    optSettleDelay: document.getElementById('optSettleDelay'),
    optNextDelay: document.getElementById('optNextDelay'),
    nav: document.getElementById('mainNav'),
  };

  function toast(tone, title, text) {
    if (window.F5 && typeof window.F5.toast === 'function') {
      const fn = window.F5.toast[tone] || window.F5.toast;
      fn(title, text);
    }
  }

  function applyAccent(accent) {
    const next = VALID_ACCENTS.has(accent) ? accent : 'orange';
    document.documentElement.dataset.f5Accent = next;
  }

  function isCourseraUrl(url) {
    try {
      const parsed = new URL(url);
      return parsed.hostname === 'coursera.org' || parsed.hostname.endsWith('.coursera.org');
    } catch (_err) {
      return false;
    }
  }

  function switchView(viewName) {
    document.querySelectorAll('.se-view').forEach((section) => {
      section.hidden = section.id !== `view-${viewName}`;
    });
    document.querySelectorAll('.f5-navbar__item[data-view]').forEach((item) => {
      if (item.dataset.view === viewName) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    });
    window.scrollTo(0, 0);
  }

  function setBadge(text, modifier) {
    el.statusBadge.textContent = text;
    el.statusBadge.className = 'f5-badge';
    if (modifier) el.statusBadge.classList.add(modifier);
  }

  function renderStats() {
    el.statVideos.textContent = state.stats.videosSkipped.toLocaleString();
    el.statMarked.textContent = state.stats.itemsMarked.toLocaleString();
    el.statNext.textContent = state.stats.pagesAdvanced.toLocaleString();
  }

  function renderActivity() {
    const hasLog = state.log.length > 0;
    el.activityEmpty.hidden = hasLog;
    el.activityList.hidden = !hasLog;
    el.clearLogBtn.disabled = !hasLog;

    el.activityList.replaceChildren();
    if (!hasLog) return;

    const frag = document.createDocumentFragment();
    for (const entry of state.log) {
      const li = document.createElement('li');
      const row = document.createElement('div');
      row.className = 'f5-list__item';

      const lead = document.createElement('span');
      lead.className = 'f5-list__lead';
      if (entry.kind === 'start') lead.classList.add('f5-list__lead--accent');
      const icon = document.createElement('span');
      icon.className = 'f5-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = LOG_ICONS[entry.kind] || 'info';
      lead.appendChild(icon);

      const body = document.createElement('span');
      body.className = 'f5-list__body';
      const title = document.createElement('span');
      title.className = 'f5-list__title';
      title.textContent = entry.message;
      body.appendChild(title);

      const trail = document.createElement('span');
      trail.className = 'f5-list__trail se-log-time';
      trail.textContent = entry.time || '';

      row.append(lead, body, trail);
      li.appendChild(row);
      frag.appendChild(li);
    }
    el.activityList.appendChild(frag);
  }

  function renderControl() {
    if (!state.onCoursera) {
      setBadge('Off Coursera', 'f5-badge--outline');
      el.tabSubtitle.textContent = 'Not on coursera.org';
      el.statusText.textContent = 'Switch to a Coursera lesson tab to run auto-completion.';
      el.progressWrap.hidden = true;

      el.tabAlert.hidden = false;
      el.tabAlertTitle.textContent = 'Open a Coursera tab';
      el.tabAlertText.textContent = 'SkipEra only runs on *.coursera.org pages.';

      el.primaryBtn.disabled = true;
      el.primaryBtn.className = 'f5-btn f5-btn--block';
      el.primaryIcon.textContent = 'play_arrow';
      el.primaryLabel.textContent = 'Auto-Complete Course';

      el.secondaryBtn.hidden = false;
      el.secondaryIcon.textContent = 'open_in_new';
      el.secondaryLabel.textContent = 'Open Coursera';
      el.sessionWidget.classList.add('se-widget-hidden');
      return;
    }

    if (!state.connected) {
      setBadge('Reconnect', 'f5-badge--danger');
      el.tabSubtitle.textContent = 'Script not attached';
      el.statusText.textContent = 'This tab was opened before SkipEra loaded.';
      el.progressWrap.hidden = true;

      el.tabAlert.hidden = false;
      el.tabAlertTitle.textContent = 'Connection needed';
      el.tabAlertText.textContent = 'Reconnect SkipEra to this Coursera tab without losing your place.';

      el.primaryBtn.disabled = false;
      el.primaryBtn.className = 'f5-btn f5-btn--primary f5-btn--block';
      el.primaryIcon.textContent = 'refresh';
      el.primaryLabel.textContent = 'Reconnect to Tab';

      el.secondaryBtn.hidden = false;
      el.secondaryIcon.textContent = 'refresh';
      el.secondaryLabel.textContent = 'Reload Page';
      el.sessionWidget.classList.add('se-widget-hidden');
      return;
    }

    el.tabAlert.hidden = true;
    el.secondaryBtn.hidden = true;
    el.sessionWidget.classList.remove('se-widget-hidden');
    el.primaryBtn.disabled = false;
    el.tabSubtitle.textContent = 'Connected to Coursera';

    if (state.isRunning) {
      setBadge('Running', 'f5-badge--success');
      el.statusText.textContent = state.lastAction || 'Running on Coursera…';
      el.progressWrap.hidden = false;

      el.primaryBtn.className = 'f5-btn f5-btn--danger f5-btn--block';
      el.primaryIcon.textContent = 'stop';
      el.primaryLabel.textContent = 'Stop Runner';
    } else {
      setBadge(state.phase === 'stopped' ? 'Stopped' : 'Ready', state.phase === 'stopped' ? 'f5-badge--outline' : '');
      el.statusText.textContent = state.lastAction || 'Skips videos, marks readings, and advances items automatically.';
      el.progressWrap.hidden = true;

      el.primaryBtn.className = 'f5-btn f5-btn--primary f5-btn--block';
      el.primaryIcon.textContent = 'play_arrow';
      el.primaryLabel.textContent = 'Auto-Complete Course';
    }
  }

  function renderAll() {
    renderControl();
    renderStats();
    renderActivity();
  }

  function applySnapshot(res) {
    if (!res) return;
    state.connected = true;
    state.isRunning = Boolean(res.isRunning);
    state.phase = res.phase || (state.isRunning ? 'completing' : 'idle');
    state.lastAction = res.lastAction || state.lastAction;
    if (res.stats) {
      state.stats = {
        videosSkipped: Number(res.stats.videosSkipped) || 0,
        itemsMarked: Number(res.stats.itemsMarked) || 0,
        pagesAdvanced: Number(res.stats.pagesAdvanced) || 0,
      };
    }
    if (Array.isArray(res.log)) {
      state.log = res.log;
    }
    renderAll();
  }

  function writeFormDefaults(cfg) {
    el.optSkipVideos.checked = cfg.skipVideos;
    el.optSkipVideos.defaultChecked = cfg.skipVideos;
    el.optMarkReadings.checked = cfg.markReadings;
    el.optMarkReadings.defaultChecked = cfg.markReadings;
    el.optAutoAdvance.checked = cfg.autoAdvance;
    el.optAutoAdvance.defaultChecked = cfg.autoAdvance;

    el.optSettleDelay.value = String(cfg.settleDelay);
    el.optSettleDelay.defaultValue = String(cfg.settleDelay);
    el.optNextDelay.value = String(cfg.nextDelay);
    el.optNextDelay.defaultValue = String(cfg.nextDelay);

    // Sync Framework5 slider fill/value without dirtying the form.
    syncSlider(el.optSettleDelay);
    syncSlider(el.optNextDelay);

    el.form.querySelectorAll('input[name="accent"]').forEach((radio) => {
      const match = radio.value === cfg.accent;
      radio.checked = match;
      radio.defaultChecked = match;
    });
    applyAccent(cfg.accent);
  }

  function syncSlider(input) {
    const slider = input.closest('.f5-slider');
    if (!slider) return;
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const val = Number(input.value);
    const pct = max > min ? (val - min) / (max - min) : 0;
    slider.style.setProperty('--v', String(pct));
    const suffix = slider.dataset.f5Suffix || '';
    const valueEl = slider.querySelector('.f5-slider__value');
    if (valueEl) valueEl.textContent = `${val}${suffix}`;
    input.setAttribute('aria-valuetext', `${val}${suffix}`);
  }

  function readFormSettings() {
    const checkedAccent = el.form.querySelector('input[name="accent"]:checked');
    return {
      skipVideos: el.optSkipVideos.checked,
      markReadings: el.optMarkReadings.checked,
      autoAdvance: el.optAutoAdvance.checked,
      settleDelay: Number(el.optSettleDelay.value),
      nextDelay: Number(el.optNextDelay.value),
      accent: checkedAccent ? checkedAccent.value : 'orange',
    };
  }

  function contentSettings(cfg) {
    return {
      skipVideos: cfg.skipVideos,
      markReadings: cfg.markReadings,
      autoAdvance: cfg.autoAdvance,
      settleDelay: cfg.settleDelay,
      nextDelay: cfg.nextDelay,
    };
  }

  function sendToTab(message) {
    return new Promise((resolve) => {
      if (!state.tabId) {
        resolve({ ok: false, error: 'No active tab' });
        return;
      }
      chrome.tabs.sendMessage(state.tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
        } else {
          resolve({ ok: true, data: response });
        }
      });
    });
  }

  async function injectContentScript() {
    if (!state.tabId || !chrome.scripting) return false;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: state.tabId },
        files: ['content.js'],
      });
      return true;
    } catch (_err) {
      return false;
    }
  }

  async function probeTab(autoInject = false) {
    return new Promise((resolve) => {
      if (!chrome?.tabs?.query) {
        renderAll();
        resolve();
        return;
      }
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab) {
          state.tabId = null;
          state.onCoursera = false;
          state.connected = false;
          renderAll();
          resolve();
          return;
        }

        state.tabId = tab.id;
        state.tabUrl = tab.url || '';
        state.onCoursera = isCourseraUrl(state.tabUrl);

        if (!state.onCoursera) {
          state.connected = false;
          state.isRunning = false;
          renderAll();
          resolve();
          return;
        }

        let res = await sendToTab({ action: 'getStatus' });
        if (!res.ok && autoInject) {
          const injected = await injectContentScript();
          if (injected) {
            res = await sendToTab({ action: 'getStatus' });
          }
        }

        if (res.ok && res.data) {
          applySnapshot(res.data);
        } else {
          state.connected = false;
          state.isRunning = false;
          renderAll();
        }
        resolve();
      });
    });
  }

  function startPolling() {
    if (state.pollTimer) return;
    state.pollTimer = setInterval(async () => {
      if (!state.onCoursera || !state.connected) return;
      const res = await sendToTab({ action: 'getStatus' });
      if (res.ok && res.data) {
        applySnapshot(res.data);
      } else {
        state.connected = false;
        renderControl();
      }
    }, 1000);
  }

  function loadSettings() {
    return new Promise((resolve) => {
      if (!chrome?.storage?.local) {
        writeFormDefaults(state.savedSettings);
        resolve();
        return;
      }
      chrome.storage.local.get('skiperaSettings', (res) => {
        if (res && res.skiperaSettings) {
          state.savedSettings = { ...DEFAULT_SETTINGS, ...res.skiperaSettings };
        }
        writeFormDefaults(state.savedSettings);
        resolve();
      });
    });
  }

  function saveSettings(next) {
    state.savedSettings = { ...next };
    return new Promise((resolve) => {
      if (!chrome?.storage?.local) {
        resolve();
        return;
      }
      chrome.storage.local.set({ skiperaSettings: next }, () => resolve());
    });
  }

  // Navigation
  document.querySelectorAll('.f5-navbar__item[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  el.goRunnerBtn.addEventListener('click', () => switchView('control'));

  // Refresh status
  el.refreshBtn.addEventListener('click', async () => {
    await probeTab(true);
    if (state.connected) {
      toast('info', 'Connected', 'Status synced with Coursera.');
    }
  });

  // Primary runner action
  el.primaryBtn.addEventListener('click', async () => {
    if (!state.onCoursera) return;

    if (!state.connected) {
      el.primaryBtn.setAttribute('aria-busy', 'true');
      const injected = await injectContentScript();
      el.primaryBtn.removeAttribute('aria-busy');
      if (injected) {
        await probeTab(false);
        toast('success', 'Reconnected', 'Ready to run on this tab.');
      } else {
        toast('error', 'Could not reconnect', 'Try reloading the Coursera page.');
      }
      return;
    }

    if (state.isRunning) {
      const res = await sendToTab({ action: 'stop' });
      if (res.ok && res.data) {
        applySnapshot(res.data);
        toast('info', 'Runner stopped', 'Auto-completion paused.');
      } else {
        state.connected = false;
        renderControl();
        toast('error', 'Connection lost', 'Reconnect or refresh the tab.');
      }
    } else {
      const res = await sendToTab({
        action: 'start',
        settings: contentSettings(state.savedSettings),
      });
      if (res.ok && res.data) {
        applySnapshot(res.data);
        toast('success', 'Runner started', 'Processing Coursera items.');
      } else {
        state.connected = false;
        renderControl();
        toast('error', 'Could not start', 'Reconnect or refresh the tab.');
      }
    }
  });

  // Secondary action (Open Coursera or Reload Page)
  el.secondaryBtn.addEventListener('click', () => {
    if (!state.onCoursera) {
      chrome.tabs.create({ url: 'https://www.coursera.org/' });
      window.close();
    } else if (state.tabId) {
      chrome.tabs.reload(state.tabId);
      setTimeout(() => probeTab(false), 1200);
    }
  });

  // Clear log
  el.clearLogBtn.addEventListener('click', async () => {
    if (state.connected) {
      const res = await sendToTab({ action: 'clearLog' });
      if (res.ok && res.data) applySnapshot(res.data);
    } else {
      state.log = [];
      renderActivity();
    }
    toast('info', 'Activity cleared');
  });

  // Live accent preview while editing settings
  el.form.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'accent') {
      applyAccent(e.target.value);
    }
  });

  // Keep slider value readout synced on input
  el.optSettleDelay.addEventListener('input', () => syncSlider(el.optSettleDelay));
  el.optNextDelay.addEventListener('input', () => syncSlider(el.optNextDelay));

  // Revert live previews on Discard
  el.form.addEventListener('reset', () => {
    setTimeout(() => {
      syncSlider(el.optSettleDelay);
      syncSlider(el.optNextDelay);
      applyAccent(state.savedSettings.accent);
    }, 0);
  });

  // Persist settings on Save (navbar guard commits defaults automatically)
  el.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = readFormSettings();
    applyAccent(next.accent);
    await saveSettings(next);
    if (state.connected) {
      await sendToTab({
        action: 'updateSettings',
        settings: contentSettings(next),
      });
    }
    toast('success', 'Settings saved', 'Changes apply right away.');
  });

  // Boot
  (async () => {
    await loadSettings();
    await probeTab(true);
    startPolling();
  })();
})();

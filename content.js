(() => {
  if (window.__skiperaLoaded) return;
  window.__skiperaLoaded = true;

  const DEFAULT_SETTINGS = {
    skipVideos: true,
    markReadings: true,
    autoAdvance: true,
    settleDelay: 4,
    nextDelay: 5,
  };

  let isRunning = false;
  let timeoutId = null;
  let phase = 'idle';
  let lastAction = 'Ready on Coursera.';
  let settings = { ...DEFAULT_SETTINGS };
  let stats = {
    videosSkipped: 0,
    itemsMarked: 0,
    pagesAdvanced: 0,
  };
  let log = [];
  let logSeq = 0;

  function addLog(kind, message) {
    const entry = {
      id: ++logSeq,
      kind,
      message,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    };
    log.unshift(entry);
    if (log.length > 30) log.length = 30;
    lastAction = message;
  }

  function applySettings(next) {
    if (!next || typeof next !== 'object') return;
    settings = {
      skipVideos: typeof next.skipVideos === 'boolean' ? next.skipVideos : settings.skipVideos,
      markReadings: typeof next.markReadings === 'boolean' ? next.markReadings : settings.markReadings,
      autoAdvance: typeof next.autoAdvance === 'boolean' ? next.autoAdvance : settings.autoAdvance,
      settleDelay: clampNumber(next.settleDelay, 1, 15, settings.settleDelay),
      nextDelay: clampNumber(next.nextDelay, 2, 20, settings.nextDelay),
    };
  }

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function loadStoredSettings() {
    try {
      if (chrome?.storage?.local) {
        chrome.storage.local.get('skiperaSettings', (res) => {
          if (res && res.skiperaSettings) {
            applySettings(res.skiperaSettings);
          }
        });
      }
    } catch (_err) {
      // Storage unavailable; keep defaults.
    }
  }

  function clickButton(predicate) {
    const elements = Array.from(document.querySelectorAll('button, a'));
    for (const el of elements) {
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
      if (predicate(el)) {
        el.click();
        return true;
      }
    }
    return false;
  }

  function completePageContent() {
    let didVideo = false;
    if (settings.skipVideos) {
      const videos = document.querySelectorAll('video');
      for (const video of videos) {
        if (video.duration && !video.ended && video.duration - video.currentTime > 1) {
          video.muted = true;
          video.currentTime = Math.max(0, video.duration - 0.5);
          video.play().catch((e) => console.log('[SkipEra] Video play prevented:', e));
          stats.videosSkipped += 1;
          didVideo = true;
          addLog('video', 'Skipped video to the end');
          console.log('[SkipEra] Skipped video to the end.');
        }
      }
    }

    if (settings.markReadings) {
      window.scrollTo(0, document.body.scrollHeight);
      const clickedComplete = clickButton((el) => {
        const text = (el.textContent || '').toLowerCase();
        return text.includes('mark as completed') || text.includes('mark as complete');
      });

      if (clickedComplete) {
        stats.itemsMarked += 1;
        addLog('complete', 'Marked item as completed');
        console.log('[SkipEra] Clicked "Mark as completed"');
      } else if (!didVideo) {
        lastAction = 'Scrolled page; checking for completion controls.';
      }
    }
  }

  function autoAdvance() {
    if (!isRunning) return;

    phase = 'completing';
    completePageContent();

    if (!settings.autoAdvance) {
      phase = 'waiting_loop';
      lastAction = `Auto-advance off; rechecking in ${settings.nextDelay}s.`;
      timeoutId = setTimeout(autoAdvance, settings.nextDelay * 1000);
      return;
    }

    phase = 'waiting_next';
    lastAction = `Waiting ${settings.settleDelay}s before advancing.`;
    timeoutId = setTimeout(() => {
      if (!isRunning) return;

      const clickedNext = clickButton((el) => {
        const text = (el.textContent || '').toLowerCase();
        const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
        return text.includes('next') || ariaLabel.includes('go to next item');
      });

      if (clickedNext) {
        stats.pagesAdvanced += 1;
        addLog('next', 'Clicked Next item');
        console.log('[SkipEra] Clicked "Next"');
      }

      phase = 'waiting_loop';
      lastAction = `Waiting ${settings.nextDelay}s for next item.`;
      timeoutId = setTimeout(autoAdvance, settings.nextDelay * 1000);
    }, settings.settleDelay * 1000);
  }

  function getSnapshot() {
    return {
      isRunning,
      phase,
      lastAction,
      stats: { ...stats },
      log: log.slice(0, 30),
      settings: { ...settings },
      url: location.href,
      title: document.title,
    };
  }

  loadStoredSettings();

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (!request || !request.action) return;

    if (request.action === 'start') {
      if (request.settings) applySettings(request.settings);
      if (!isRunning) {
        isRunning = true;
        phase = 'completing';
        addLog('start', 'Runner started');
        console.log('[SkipEra] Started');
        autoAdvance();
      }
      sendResponse({ status: 'started', ...getSnapshot() });
    } else if (request.action === 'stop') {
      isRunning = false;
      clearTimeout(timeoutId);
      timeoutId = null;
      phase = 'stopped';
      addLog('stop', 'Runner stopped');
      console.log('[SkipEra] Stopped');
      sendResponse({ status: 'stopped', ...getSnapshot() });
    } else if (request.action === 'getStatus') {
      sendResponse(getSnapshot());
    } else if (request.action === 'updateSettings') {
      applySettings(request.settings);
      sendResponse({ status: 'updated', ...getSnapshot() });
    } else if (request.action === 'clearLog') {
      log = [];
      lastAction = isRunning ? lastAction : 'Activity log cleared.';
      sendResponse({ status: 'cleared', ...getSnapshot() });
    }
  });
})();

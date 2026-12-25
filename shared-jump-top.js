(() => {
  const doc = document;
  const view = doc.defaultView || window;
  const circumference = 100.53;
  const neutralAccent = '#94a3b8';
  const contextsByScroller = new WeakMap();
  const recordsByScroller = new WeakMap();
  const inferredContextsByScroller = new WeakMap();
  const declaredThemeContexts = new WeakMap();
  let manager = null;

  function inferAccent(scroller) {
    for (let node = scroller; node && node.nodeType === 1; node = node.parentElement) {
      const declared = node.getAttribute('data-jump-accent');
      if (declared) return declared;
      const style = view.getComputedStyle(node);
      for (const property of ['--reader-accent', '--chapter-accent', '--subject-accent', '--jump-accent', '--subtitle-color']) {
        const value = style.getPropertyValue(property).trim();
        if (value && value !== 'initial' && value !== 'inherit') return value;
      }
    }
    return neutralAccent;
  }

  function isUsableScroller(scroller) {
    if (!scroller || !scroller.isConnected || typeof scroller.scrollTop !== 'number') return false;
    if (scroller.scrollHeight <= scroller.clientHeight + 1) return false;
    if (scroller.closest?.('[hidden], .hidden, [aria-hidden="true"], .pointer-events-none, .ui-bg-locked')) return false;
    const sidebar = scroller.closest?.('#sidebar');
    if (sidebar && (sidebar.classList.contains('-translate-x-full') || sidebar.classList.contains('md:hidden'))) return false;
    return true;
  }

  function contextForScroller(scroller) {
    for (let node = scroller; node && node.nodeType === 1; node = node.parentElement) {
      const context = contextsByScroller.get(node);
      if (context) return context;
      const declaredAccent = node.getAttribute('data-jump-accent');
      if (declaredAccent) {
        let themedContext = declaredThemeContexts.get(node);
        if (!themedContext) {
          themedContext = { options: {} };
          declaredThemeContexts.set(node, themedContext);
        }
        const isSubjectPopup = node.id === 'subject-overview-popup' || node.id === 'chapter-info-popup';
        themedContext.options = {
          ...(contextsByScroller.get(doc.scrollingElement || doc.documentElement)?.options || {}),
          color: declaredAccent,
          ...(isSubjectPopup ? {
            bottom: 'calc(12px + env(safe-area-inset-bottom))',
            left: 'auto',
            right: 'max(12px, env(safe-area-inset-right))'
          } : {})
        };
        return themedContext;
      }
    }
    const inferredAccent = inferAccent(scroller);
    if (inferredAccent !== neutralAccent) {
      let themedContext = inferredContextsByScroller.get(scroller);
      if (!themedContext) {
        themedContext = { options: {} };
        inferredContextsByScroller.set(scroller, themedContext);
      }
      themedContext.options = {
        ...(contextsByScroller.get(doc.scrollingElement || doc.documentElement)?.options || {}),
        color: inferredAccent
      };
      return themedContext;
    }
    return contextsByScroller.get(doc.scrollingElement || doc.documentElement) || null;
  }

  function ensureManager() {
    if (manager?.button.isConnected) return manager;
    if (!doc.body) {
      doc.addEventListener('DOMContentLoaded', ensureManager, { once: true });
      return null;
    }

    const rootScroller = doc.scrollingElement || doc.documentElement;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'shared-jump-top';
    button.setAttribute('aria-label', 'Back to top');
    button.title = 'Back to top';
    button.dataset.sharedJumpTop = '';
    button.style.position = 'fixed';
    button.style.setProperty('z-index', '2147483640', 'important');
    button.style.setProperty('--jump-accent', neutralAccent);
    button.style.setProperty('--jump-surface', 'var(--ui-surface, var(--card-bg, #111827))');
    button.innerHTML = '<svg class="shared-jump-ring" viewBox="0 0 40 40" aria-hidden="true"><circle class="jump-ring-track" cx="20" cy="20" r="16"></circle><circle class="jump-ring-progress" data-jump-ring cx="20" cy="20" r="16" stroke-dasharray="100.53" stroke-dashoffset="100.53"></circle></svg><svg class="shared-jump-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6M12 8v10"></path></svg>';
    doc.body.appendChild(button);
    const progressRing = button.querySelector('[data-jump-ring]');
    const requestFrame = view.requestAnimationFrame?.bind(view) || (callback => view.setTimeout(callback, 16));
    const cancelFrame = view.cancelAnimationFrame?.bind(view) || view.clearTimeout?.bind(view);
    let activeScroller = rootScroller;
    let activeContext = null;
    let frame = 0;
    let lastProgress = -1;
    let lastVisible = false;
    let lastStyleKey = '';
    let cachedAccentScroller = null;
    let cachedAccentContext = null;
    let cachedInferredAccent = neutralAccent;

    const update = () => {
      frame = 0;
      if (!button.isConnected) return;
      let scroller = activeScroller;
      if (typeof activeContext?.options?.getScroller === 'function') {
        try {
          const preferredScroller = activeContext.options.getScroller();
          if (preferredScroller && isUsableScroller(preferredScroller)) {
            scroller = preferredScroller;
            activeScroller = preferredScroller;
            activeContext = contextsByScroller.get(preferredScroller) || activeContext;
          }
        } catch {}
      }
      if (!isUsableScroller(scroller)) {
        scroller = rootScroller;
        activeScroller = rootScroller;
        activeContext = contextsByScroller.get(rootScroller) || null;
      }

      const options = activeContext?.options || {};
      let accent = options.color;
      if (typeof accent === 'string' && accent.trim().startsWith('var(')) {
        const match = accent.match(/^var\(\s*(--[^,\s)]+)\s*(?:,\s*([^)]+))?\)/);
        if (match) {
          const scopeEl = (options.host && options.host.isConnected) ? options.host : scroller;
          const resolved = scopeEl ? view.getComputedStyle(scopeEl).getPropertyValue(match[1]).trim() : '';
          accent = resolved || (match[2] ? match[2].trim() : neutralAccent);
        }
      }
      if (!accent) {
        if (scroller !== cachedAccentScroller || activeContext !== cachedAccentContext) {
          cachedInferredAccent = inferAccent(scroller);
          cachedAccentScroller = scroller;
          cachedAccentContext = activeContext;
        }
        accent = cachedInferredAccent;
      }
      const fallbackBottom = (typeof options.bottom === 'string' && options.bottom) || (doc.getElementById('bottom-nav-dock')
        ? 'var(--scroll-top-bottom, 128px)'
        : 'calc(76px + env(safe-area-inset-bottom))');
      let bottom = fallbackBottom;
      if (typeof options.bottom === 'function') {
        try {
          const customBottom = options.bottom({ scroller, button });
          if (typeof customBottom === 'number' && Number.isFinite(customBottom)) bottom = `${Math.max(8, Math.round(customBottom))}px`;
          else if (typeof customBottom === 'string' && customBottom) bottom = customBottom;
        } catch {}
      }
      if (options.alignYWith) {
        try {
          const target = typeof options.alignYWith === 'function'
            ? options.alignYWith({ scroller, button })
            : typeof options.alignYWith === 'string' ? doc.querySelector(options.alignYWith) : options.alignYWith;
          if (target?.isConnected && target.nodeType === 1) {
            const rect = target.getBoundingClientRect();
            const targetStyle = view.getComputedStyle(target);
            if (rect.width > 0 && rect.height > 0 && targetStyle.display !== 'none' && targetStyle.visibility !== 'hidden') {
              const buttonHeight = button.offsetHeight || 44;
              bottom = `${Math.max(8, Math.round(view.innerHeight - rect.top - rect.height / 2 - buttonHeight / 2))}px`;
            }
          }
        } catch {}
      }
      const left = options.left || 'auto';
      let right = typeof options.right === 'function' ? '' : (options.right || '');
      if (typeof options.right === 'function') {
        try {
          const customRight = options.right({ scroller, button });
          if (typeof customRight === 'number' && Number.isFinite(customRight)) right = `${Math.max(8, Math.round(customRight))}px`;
          else if (typeof customRight === 'string' && customRight) right = customRight;
        } catch {}
      }
      if (!right) right = 'max(12px, env(safe-area-inset-right))';
      const surface = options.surface || 'var(--ui-surface, var(--card-bg, #111827))';
      const label = options.label || 'Back to top';
      const styleKey = `${accent}|${bottom}|${left}|${right}|${surface}|${label}`;
      if (styleKey !== lastStyleKey) {
        button.style.setProperty('--jump-accent', accent);
        button.style.setProperty('--jump-surface', surface);
        button.style.bottom = bottom;
        button.style.left = left;
        button.style.right = right;
        button.setAttribute('aria-label', label);
        button.title = label;
        lastStyleKey = styleKey;
      }

      const top = Math.max(0, Number(scroller.scrollTop) || 0);
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const progress = max > 0 ? Math.min(1, top / max) : 0;
      if (lastProgress < 0 || Math.abs(progress - lastProgress) >= 0.002 || progress === 0 || progress === 1) {
        progressRing.style.strokeDashoffset = String((circumference * (1 - progress)).toFixed(2));
        lastProgress = progress;
      }

      const threshold = Number(options.threshold) || 24;
      const topOverlayModal = doc.querySelector('#name-prompt-modal:not(.hidden)')
        || doc.querySelector('#tracker-location-picker')
        || doc.querySelector('#theme-switcher-menu')
        || doc.querySelector('#summary-homework-popup')
        || doc.querySelector('#tracker-homework-notice');
      const blockedByMovieDock = Boolean(
        !topOverlayModal && doc.querySelector('#movie-detail-sheet:not(.hidden), #movie-portal-overlay:not(.hidden), #subject-overview-popup.is-movie-search-open')
      );
      const blockedByModal = ((doc.body.classList.contains('ui-modal-open') || doc.body.classList.contains('summary-notice-open'))
        && (scroller === rootScroller || scroller === doc.body || scroller === doc.documentElement || !!scroller.closest?.('.ui-bg-locked')))
        || Boolean(topOverlayModal && !topOverlayModal.contains(scroller))
        || blockedByMovieDock;
      let allowedByContext = true;
      if (!blockedByModal && max > 0 && top > threshold && typeof options.canShow === 'function') {
        try { allowedByContext = options.canShow({ scroller, button, progress }) !== false; } catch { allowedByContext = true; }
      }
      const visible = !blockedByModal && allowedByContext && max > 0 && top > threshold;
      if (visible !== lastVisible) {
        button.classList.toggle('is-visible', visible);
        lastVisible = visible;
        if (typeof options.onVisibilityChange === 'function') {
          try { options.onVisibilityChange({ visible, button, scroller }); } catch {}
        }
      }
    };
    const schedule = () => {
      if (!frame) frame = requestFrame(update);
    };
    const onScroll = event => {
      let target = event.target;
      if (target === doc || target === view || target === doc.body || target === doc.documentElement) target = rootScroller;
      if (!target || typeof target.scrollTop !== 'number' || target.scrollHeight <= target.clientHeight + 1) return;
      activeScroller = target;
      activeContext = contextForScroller(target);
      schedule();
    };
    const onClickOrKey = () => schedule();

    doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
    view.addEventListener('scroll', onScroll, { passive: true });
    view.addEventListener('resize', schedule, { passive: true });
    doc.addEventListener('click', onClickOrKey, { capture: true, passive: true });
    doc.addEventListener('keydown', onClickOrKey, { capture: true });
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      let target = null;
      if (typeof activeContext?.options?.getScroller === 'function') {
        try {
          const pref = activeContext.options.getScroller();
          if (isUsableScroller(pref)) target = pref;
        } catch {}
      }
      if (!target) target = isUsableScroller(activeScroller) ? activeScroller : rootScroller;
      try {
        if (typeof target.scrollTo === 'function' && 'scrollBehavior' in doc.documentElement.style) {
          target.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          target.scrollTop = 0;
        }
      } catch {
        target.scrollTop = 0;
      }
      schedule();
    });

    manager = {
      button,
      schedule,
      get activeScroller() { return activeScroller; },
      setActiveScroller(scroller, context) {
        if (scroller && typeof scroller.scrollTop === 'number') activeScroller = scroller;
        activeContext = context || (scroller ? contextsByScroller.get(scroller) : null) || null;
        schedule();
      },
      cancelFrame: () => { if (frame) cancelFrame?.(frame); }
    };
    schedule();
    return manager;
  }

  function mount(options = {}) {
    const firstScroller = typeof options.scroller === 'function' ? options.scroller() : options.scroller;
    if (!firstScroller || typeof firstScroller.scrollTop !== 'number') return null;
    const ui = ensureManager();
    if (!ui) return null;

    const sources = [...new Set([firstScroller, ...(options.sources || [])].filter(source => source && typeof source.scrollTop === 'number'))];
    let record = recordsByScroller.get(firstScroller);
    if (!record) {
      const context = { options, sources };
      record = {
        button: ui.button,
        update() {
          let target = null;
          if (typeof context.options.getScroller === 'function') {
            try { target = context.options.getScroller(); } catch {}
          }
          const isRoot = el => el === doc.scrollingElement || el === doc.documentElement || el === doc.body;
          const modalBlocked = doc.body.classList.contains('ui-modal-open');
          if (target && isUsableScroller(target) && !(modalBlocked && isRoot(target))) {
            ui.setActiveScroller(target, context);
            return;
          }
          if (ui.activeScroller && context.sources.includes(ui.activeScroller) && isUsableScroller(ui.activeScroller) && !(modalBlocked && isRoot(ui.activeScroller))) {
            ui.setActiveScroller(ui.activeScroller, context);
            return;
          }
          const usable = context.sources.find(source => isUsableScroller(source) && !(modalBlocked && isRoot(source)));
          if (usable) {
            ui.setActiveScroller(usable, context);
            return;
          }
          ui.schedule();
        },
        context,
        cleanup() {
          context.sources.forEach(source => {
            if (contextsByScroller.get(source) === context) contextsByScroller.delete(source);
          });
          recordsByScroller.delete(firstScroller);
        }
      };
      recordsByScroller.set(firstScroller, record);
    } else {
      record.context.sources.forEach(source => {
        if (contextsByScroller.get(source) === record.context) contextsByScroller.delete(source);
      });
      record.context.options = options;
      record.context.sources = sources;
    }
    sources.forEach(source => contextsByScroller.set(source, record.context));
    if (sources.includes(ui.activeScroller)) ui.setActiveScroller(ui.activeScroller, record.context);
    return record;
  }

  window.SharedJumpTop = {
    mount,
    schedule: () => manager?.schedule?.()
  };
  ensureManager();
})();

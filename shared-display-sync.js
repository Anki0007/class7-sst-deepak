(() => {
    'use strict';
    if (window.__sharedDisplaySyncLoaded) return;
    window.__sharedDisplaySyncLoaded = true;

    const PREFS_KEY = 'index-theme-preferences-v1';
    const COLOR_MODE_KEY = 'index-page-color-mode-v1';
    const WEATHER_CACHE_KEY = 'ranchi_weather_cache_v1';
    const getPageStateKey = () => (
        document.body?.classList?.contains('science-theme') || /(?:^|\/)science(?:\.html)?$/i.test(location.pathname)
            ? 'science-study-studio'
            : 'sst-part2-studio'
    );

    const DEFAULT_LOCATION = {
        name: 'Ranchi',
        state: 'Jharkhand',
        country: 'India',
        lat: 23.3775,
        lon: 85.3055
    };

    const RECENT_LOCATIONS_KEY = 'tracker_recent_locations_v1';
    const readRecentLocations = curLoc => {
        const list = [sanitizeLocationObj(curLoc)];
        try {
            const raw = JSON.parse(localStorage.getItem(RECENT_LOCATIONS_KEY) || '[]');
            if (Array.isArray(raw)) {
                raw.forEach(item => {
                    const clean = sanitizeLocationObj(item);
                    if (!list.some(x => getLocationKey(x) === getLocationKey(clean))) list.push(clean);
                });
            }
        } catch {}
        return list;
    };
    const rememberRecentLocation = loc => {
        const clean = sanitizeLocationObj(loc);
        const list = [clean];
        try {
            const raw = JSON.parse(localStorage.getItem(RECENT_LOCATIONS_KEY) || '[]');
            if (Array.isArray(raw)) {
                raw.forEach(item => {
                    const c = sanitizeLocationObj(item);
                    if (getLocationKey(c) !== getLocationKey(clean)) list.push(c);
                });
            }
            localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(list.slice(0, 8)));
        } catch {}
    };
    const hasClearableRecents = curLoc => {
        const activeKey = getLocationKey(curLoc);
        try {
            const raw = JSON.parse(localStorage.getItem(RECENT_LOCATIONS_KEY) || '[]');
            return Array.isArray(raw) && raw.some(it => getLocationKey(sanitizeLocationObj(it)) !== activeKey);
        } catch {
            return false;
        }
    };
    const clearRecentLocations = () => {
        try { localStorage.removeItem(RECENT_LOCATIONS_KEY); } catch {}
    };

    const COLOR_FILTERS = [
        { id: 'none', label: 'Normal', dot: '#38bdf8' },
        { id: 'warm', label: 'Warm Eye', dot: '#fb923c' },
        { id: 'sepia', label: 'Sepia', dot: '#d97706' },
        { id: 'amber', label: 'Bedtime', dot: '#f97316' },
        { id: 'cool', label: 'Cool Blue', dot: '#60a5fa' },
        { id: 'oled', label: 'Soft Dim', dot: '#64748b' },
        { id: 'grayscale', label: 'B&W', dot: '#94a3b8' }
    ];

    const DEFAULT_PREFS = {
        autoNightEnabled: true,
        nightStart: '18:00',
        nightEnd: '06:00',
        brightness: 100,
        colorFilter: 'none',
        timeFormat: '12',
        location: { ...DEFAULT_LOCATION },
        manualWindow: '',
        manualMode: ''
    };

    const SVG = {
        user: '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0-4.5-4.5A4.5 4.5 0 0 0 12 12zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5z"/></svg>',
        shield: '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"/></svg>',
        logout: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
        clock: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
        sun: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/></svg>',
        moon: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
        palette: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 2.5 2.5 0 0 0 2.5-2.5c0-.6-.2-1.1-.6-1.5-.4-.4-.6-.9-.6-1.5a2.5 2.5 0 0 1 2.5-2.5H18a4 4 0 0 0 4-4A8 8 0 0 0 12 2z"/></svg>',
        pin: '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
        search: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
        refresh: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
        reset: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
        check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-1.1 14.2L6.8 12.1l1.4-1.4 2.7 2.7 5.3-5.3 1.4 1.4-6.7 6.7z"/></svg>'
    };

    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    const normalizeBrightnessVal = val => {
        const num = Number(val);
        if (!Number.isFinite(num)) return 100;
        return Math.round(Math.min(125, Math.max(30, num)) * 100) / 100;
    };

    const sanitizeLocationObj = raw => {
        if (!raw || typeof raw !== 'object') return { ...DEFAULT_LOCATION };
        const lat = Number(raw.lat);
        const lon = Number(raw.lon);
        const name = String(raw.name || '').trim();
        if (
            name === 'Ratu Road, Ranchi' ||
            (name === 'Ranchi' && Math.abs(lat - 23.3441) < 0.002 && Math.abs(lon - 85.3096) < 0.002)
        ) {
            return { ...DEFAULT_LOCATION };
        }
        if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return { ...DEFAULT_LOCATION };
        return {
            name: name.slice(0, 60),
            state: String(raw.state || '').trim().slice(0, 60),
            country: String(raw.country || '').trim().slice(0, 60),
            postcode: String(raw.postcode || '').trim().slice(0, 20),
            lat: Math.round(lat * 10000) / 10000,
            lon: Math.round(lon * 10000) / 10000
        };
    };

    const getLocationKey = loc => {
        const clean = sanitizeLocationObj(loc);
        return `${clean.lat.toFixed(3)},${clean.lon.toFixed(3)}`;
    };

    const parseMinutes = hhmm => {
        const m = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
        if (!m) return null;
        const h = Number(m[1]);
        const min = Number(m[2]);
        if (h < 0 || h > 23 || min < 0 || min > 59) return null;
        return h * 60 + min;
    };

    const isNightBySchedule = prefs => {
        const start = parseMinutes(prefs.nightStart) ?? 18 * 60;
        const end = parseMinutes(prefs.nightEnd) ?? 6 * 60;
        const now = new Date();
        const cur = now.getHours() * 60 + now.getMinutes();
        if (start === end) return false;
        if (start < end) return cur >= start && cur < end;
        return cur >= start || cur < end;
    };

    const loadPrefs = () => {
        try {
            const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
            if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS, location: { ...DEFAULT_LOCATION } };
            return {
                autoNightEnabled: raw.autoNightEnabled !== false,
                nightStart: parseMinutes(raw.nightStart) !== null ? raw.nightStart : DEFAULT_PREFS.nightStart,
                nightEnd: parseMinutes(raw.nightEnd) !== null ? raw.nightEnd : DEFAULT_PREFS.nightEnd,
                brightness: normalizeBrightnessVal(raw.brightness),
                colorFilter: COLOR_FILTERS.some(f => f.id === raw.colorFilter) ? raw.colorFilter : DEFAULT_PREFS.colorFilter,
                timeFormat: raw.timeFormat === '24' ? '24' : '12',
                location: sanitizeLocationObj(raw.location),
                manualWindow: raw.manualWindow === 'night' || raw.manualWindow === 'day' ? raw.manualWindow : '',
                manualMode: raw.manualMode === 'night' || raw.manualMode === 'day' ? raw.manualMode : ''
            };
        } catch {
            return { ...DEFAULT_PREFS, location: { ...DEFAULT_LOCATION } };
        }
    };

    let themePrefs = loadPrefs();
    let cachedWeather = (() => {
        try {
            const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
            if (cached && cached.locationKey === getLocationKey(themePrefs.location)) return cached;
        } catch {}
        return null;
    })();
    let lastWeatherFetchAt = cachedWeather?.fetchedAt || 0;
    let weatherFetchBusy = false;

    const savePrefs = () => {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(themePrefs));
        } catch {}
    };

    const getSavedDayMode = () => {
        try {
            const sharedMode = localStorage.getItem(COLOR_MODE_KEY);
            if (sharedMode === 'day') return true;
            if (sharedMode === 'night') return false;
            const st = JSON.parse(localStorage.getItem(getPageStateKey()) || '{}');
            if (st && st.theme === 'day') return true;
            if (st && st.theme === 'night') return false;
        } catch {}
        return false;
    };

    const syncPageStateTheme = isDay => {
        try {
            localStorage.setItem(COLOR_MODE_KEY, isDay ? 'day' : 'night');
        } catch {}
        try {
            const pageKey = getPageStateKey();
            const prev = JSON.parse(localStorage.getItem(pageKey) || '{}') || {};
            const nextTheme = isDay ? 'day' : 'night';
            if (prev.theme !== nextTheme) {
                prev.theme = nextTheme;
                localStorage.setItem(pageKey, JSON.stringify(prev));
            }
        } catch {}
    };

    // =========================================================================
    // Scoped Styles (Notification parity, Settings modal, Bottom Flip Pill)
    // =========================================================================
    function injectStyles() {
        if (document.getElementById('summary-display-sync-styles')) return;
        const css = `
.tracker-global-overlay{position:fixed;inset:0;pointer-events:none;contain:strict}
#tracker-brightness-overlay{z-index:2147483650;display:none}
#tracker-color-filter-overlay{z-index:2147483660;display:none}
#theme-switcher-menu{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 10px max(14px,env(safe-area-inset-bottom));background:rgba(2,6,23,0.82);touch-action:none;overscroll-behavior:contain}
.tsm-card{width:min(100%,376px);max-height:min(89dvh,660px);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;border:1px solid rgba(56,189,248,0.28);border-radius:22px;background:linear-gradient(165deg,#0d1526 0%,#060a13 100%);color:#f1f5f9;padding:13px;display:flex;flex-direction:column;gap:9px;touch-action:pan-y}
.tsm-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;border-bottom:1px solid rgba(148,163,184,0.18);padding-bottom:9px}
.tsm-user-group{display:flex;align-items:center;gap:5px;min-width:0;flex:1 1 auto}
.tsm-user-pill{display:inline-flex;align-items:center;gap:5px;max-width:128px;padding:5px 9px;border-radius:999px;border:1px solid rgba(34,211,238,0.45);background:rgba(8,145,178,0.2);color:#cffafe;font-size:11px;font-weight:900;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tsm-user-pill.is-admin{border-color:rgba(251,191,36,0.6);background:rgba(245,158,11,0.2);color:#fde68a}
.tsm-logout-btn{width:29px;height:29px;flex:0 0 29px;border-radius:50%;border:1px solid rgba(56,189,248,0.45);background:rgba(15,23,42,0.9);color:#bae6fd;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
.tsm-logout-btn.is-admin{border-color:rgba(251,191,36,0.55);color:#fde68a}
.tsm-actions{display:flex;align-items:center;gap:5px;flex-shrink:0}
.tsm-switch-slot{display:flex;align-items:center;justify-content:center}
.ts-keycap-switch{position:relative;display:inline-flex;align-items:center;justify-content:center;width:60px;height:34px;padding:0;border-radius:10px;background:linear-gradient(180deg,var(--key-base-1,#1e293b),var(--key-base-2,#020617));overflow:hidden;user-select:none;cursor:pointer;touch-action:manipulation;border:0;transition:transform 0.1s ease-in-out}
.ts-keycap-switch::before{display:none!important}
.ts-keycap-switch:active,.ts-keycap-switch.is-pressed{transform:translateY(2px)}
.ts-keycap-switch .letter{position:static;display:block;width:100%;height:100%;padding:0;pointer-events:none}
.ts-keycap-switch--menu{width:56px;height:32px}
.ts-keycap-switch--menu .theme-switch{--slide-x:2.54em}
@media(max-width:360px){#theme-btn.ts-keycap-switch{width:52px}#theme-btn.ts-keycap-switch .theme-switch{--toggle-size:8.2px;--slide-x:2.59em}}
.theme-switch{--toggle-size:9.6px;--slide-x:2.62em;--container-radius:8px;--container-light-bg:#3d7eae;--container-night-bg:#1d1f2c;--circle-container-diameter:2.4em;--sun-moon-diameter:1.72em;--sun-bg:#ecca2f;--moon-bg:#c4c9d1;--spot-color:#959db1;--stars-color:#fff;--clouds-color:#f3fdff;--back-clouds-color:#aacadf;--transition:1s cubic-bezier(0.22,0.72,0.36,1);--circle-transition:0.6s cubic-bezier(0.22,0.72,0.36,1);position:absolute;top:2px;left:3px;bottom:5px;right:4px;border-radius:var(--container-radius);overflow:hidden;display:block;pointer-events:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}
.ts-keycap-switch--menu .theme-switch{--toggle-size:9px;bottom:4px}
.theme-switch,.theme-switch *,.theme-switch *::before,.theme-switch *::after{box-sizing:border-box;margin:0;padding:0;font-size:var(--toggle-size)}
.theme-switch__checkbox{display:none!important}
.theme-switch__container{display:block;width:100%;height:100%;position:relative;overflow:hidden;border-radius:var(--container-radius);background-color:var(--container-light-bg);background-image:linear-gradient(to bottom,var(--container-light-bg) 0%,#5490c0 100%);contain:strict;isolation:isolate;transform:translateZ(0);backface-visibility:hidden}
.theme-switch__night-bg{position:absolute;z-index:0;inset:0;border-radius:var(--container-radius);background-color:var(--container-night-bg);background-image:linear-gradient(to bottom,var(--container-night-bg) 0%,#2d3142 100%);opacity:0;transition:opacity var(--transition);will-change:opacity}
.theme-switch__container::before{content:"";position:absolute;z-index:4;inset:0;border-radius:var(--container-radius);border-left:1px solid rgba(255,255,255,0.16);border-top:1px solid rgba(255,255,255,0.28);pointer-events:none}
.theme-switch__circle-container{display:flex;width:var(--circle-container-diameter);height:var(--circle-container-diameter);position:absolute;top:50%;margin-top:calc(var(--circle-container-diameter) * -0.5);left:0.25em;z-index:2;border-radius:999px;transform:translate3d(0,0,0);will-change:transform;transition:transform var(--circle-transition);backface-visibility:hidden}
.theme-switch__sun-moon-container{position:relative;z-index:2;width:var(--sun-moon-diameter);height:var(--sun-moon-diameter);margin:auto;border-radius:999px;background-color:var(--sun-bg);overflow:hidden;isolation:isolate;transform:scale(1) translateZ(0);backface-visibility:hidden;transition:background-color 0.05s linear}
.theme-switch__moon{position:absolute;inset:-2px;width:calc(100% + 4px);height:calc(100% + 4px);transform:translate3d(100%,0,0);border-radius:inherit;background-color:var(--moon-bg);transition:transform var(--transition);will-change:transform;backface-visibility:hidden}
.theme-switch__spot{position:absolute;top:0.58em;left:0.25em;width:0.58em;height:0.58em;border-radius:999px;background-color:var(--spot-color)}
.theme-switch__spot:nth-of-type(2){top:0.76em;left:1.08em;width:0.30em;height:0.30em}
.theme-switch__spot:nth-last-of-type(3){top:0.24em;left:0.65em;width:0.20em;height:0.20em}
.theme-switch__clouds{position:absolute;z-index:1;inset:0;width:100%;height:100%;border-radius:var(--container-radius);opacity:1;transform:translate3d(0,0,0);transition:transform var(--transition),opacity 0.45s ease;will-change:transform,opacity;backface-visibility:hidden;pointer-events:none}
.theme-switch__clouds svg{position:absolute;top:-22%;left:0;display:block;width:100%;height:152%;overflow:visible}
.theme-switch__stars-container{position:absolute;z-index:1;color:var(--stars-color);top:50%;left:0.28em;width:2.75em;height:auto;opacity:0;transform:translate3d(0,calc(-50% - 140%),0);transition:transform var(--transition),opacity 0.45s ease;will-change:transform,opacity;backface-visibility:hidden;pointer-events:none}
.theme-switch__stars-container svg{display:block;width:100%;height:auto}
.theme-switch__shooting-star,.theme-switch__shooting-star-2,.theme-switch__meteor,.theme-switch__comets,.theme-switch__stars-cluster{position:absolute;z-index:1;pointer-events:none;opacity:0;transition:opacity 0.35s ease}
.theme-switch__shooting-star{width:0.08em;height:0.08em;border-radius:50%;background:#fff;top:20%;left:-10%}
.theme-switch__shooting-star-2{width:0.05em;height:0.05em;border-radius:50%;background:#fff;top:35%;left:-10%}
.theme-switch__meteor{width:0.14em;height:0.14em;background:radial-gradient(circle,#ffd700 35%,rgba(255,215,0,0) 100%);border-radius:50%;top:-10%;left:50%}
.theme-switch__stars-cluster{inset:0}
.theme-switch__stars-cluster .theme-switch__star{position:absolute;width:0.075em;height:0.075em;background:#fff;border-radius:50%}
.theme-switch__stars-cluster .theme-switch__star:nth-child(1){top:20%;left:20%}
.theme-switch__stars-cluster .theme-switch__star:nth-child(2){top:30%;left:55%}
.theme-switch__stars-cluster .theme-switch__star:nth-child(3){top:40%;left:80%}
.theme-switch__stars-cluster .theme-switch__star:nth-child(4){top:60%;left:30%}
.theme-switch__stars-cluster .theme-switch__star:nth-child(5){top:70%;left:65%}
.theme-switch__comets{inset:0;overflow:hidden}
.theme-switch__comets .theme-switch__comet{position:absolute;width:0.09em;height:0.09em;background:linear-gradient(90deg,#fff 0%,transparent 90%);border-radius:50%}
.theme-switch__comets .theme-switch__comet:nth-child(1){top:30%;left:-10%}
.theme-switch__comets .theme-switch__comet:nth-child(2){top:50%;left:-10%}
.theme-switch__birds{position:absolute;inset:0;overflow:hidden;opacity:1;pointer-events:none;contain:strict;transition:opacity 0.45s ease}
.theme-switch__birds--back{z-index:1}
.theme-switch__birds--front{z-index:3}
.theme-switch__bird-track{position:absolute;left:0;top:0;color:#091d32;will-change:transform,opacity;pointer-events:none}
.theme-switch__bird-wing{display:block;width:100%;height:100%;transform-origin:50% 62%;animation:hkBirdFlap var(--flap-dur,0.34s) ease-in-out infinite alternate}
.theme-switch[data-waapi="true"] .theme-switch__night-bg,.theme-switch[data-waapi="true"] .theme-switch__circle-container,.theme-switch[data-waapi="true"] .theme-switch__moon,.theme-switch[data-waapi="true"] .theme-switch__clouds,.theme-switch[data-waapi="true"] .theme-switch__stars-container{transition:none!important}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__birds{opacity:0}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__birds *{animation:none!important}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__night-bg{opacity:1}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__circle-container{transform:translate3d(var(--slide-x,2.62em),0,0)}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__sun-moon-container{background-color:var(--moon-bg);transition:background-color 0.2s ease 0.65s}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__moon{transform:translate3d(0,0,0)}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__clouds{transform:translate3d(0,150%,0);opacity:0}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-container{transform:translate3d(0,-50%,0);opacity:1}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__shooting-star{opacity:1;animation:hkShootingStar 2.2s linear infinite;will-change:transform,opacity}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__shooting-star-2{opacity:1;animation:hkShootingStar 3.1s linear infinite 1s;will-change:transform,opacity}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__meteor{opacity:1;animation:hkMeteor 4.2s linear infinite 1.8s;will-change:transform,opacity}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-cluster{opacity:1}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-cluster .theme-switch__star:nth-child(1){animation:hkTwinkle 1.4s infinite ease-in-out}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-cluster .theme-switch__star:nth-child(2){animation:hkTwinkle 1.4s infinite ease-in-out 0.3s}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-cluster .theme-switch__star:nth-child(3){animation:hkTwinkle 1.4s infinite ease-in-out 0.6s}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-cluster .theme-switch__star:nth-child(4){animation:hkTwinkle 1.4s infinite ease-in-out 0.9s}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__stars-cluster .theme-switch__star:nth-child(5){animation:hkTwinkle 1.4s infinite ease-in-out 1.2s}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__comets{opacity:1}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__comets .theme-switch__comet:nth-child(1){animation:hkCometMove 4.2s linear infinite}
.theme-switch__checkbox:checked + .theme-switch__container .theme-switch__comets .theme-switch__comet:nth-child(2){animation:hkCometMove 6s linear infinite 2s}
@keyframes hkShootingStar{0%{transform:translate3d(0,0,0) rotate(45deg);opacity:1}100%{transform:translate3d(6.8em,3.8em,0) rotate(45deg);opacity:0}}
@keyframes hkMeteor{0%{transform:translate3d(0,0,0) scale(1);opacity:1}100%{transform:translate3d(0,4.2em,0) scale(0.35);opacity:0}}
@keyframes hkTwinkle{0%,100%{opacity:0.32;transform:scale(1)}50%{opacity:1;transform:scale(1.2)}}
@keyframes hkCometMove{0%{transform:translate3d(0,0,0) rotate(-45deg) scale(1);opacity:0}12%{opacity:1}88%{opacity:1}100%{transform:translate3d(7em,-3em,0) rotate(-45deg) scale(0.25);opacity:0}}
@keyframes hkBirdFlap{0%{transform:translate3d(0,-0.04em,0) scaleY(1)}100%{transform:translate3d(0,0.06em,0) scaleY(0.18)}}
body.tracker-tab-hidden .theme-switch *,body:has(#theme-switcher-menu) #theme-btn .theme-switch *{animation-play-state:paused!important}
@media(prefers-reduced-motion:reduce){.theme-switch *{animation:none!important;transition-duration:0.01s!important}}
#summary-homework-popup{top:0;right:0;bottom:0;left:0;inset:0;z-index:1000002;padding:max(60px,calc(52px + env(safe-area-inset-top))) 10px max(18px,env(safe-area-inset-bottom));background:rgba(0,0,0,0.82)}
#summary-homework-popup .summary-sync-modal-box{display:flex;flex-direction:column;max-height:100%}
#summary-homework-popup .summary-homework-items{flex:1 1 auto;min-height:0;max-height:none}
body.summary-notice-open > header{z-index:1000003!important;background:transparent!important;background-color:transparent!important;border-bottom-color:transparent!important;pointer-events:none!important;transition:none!important}
body.summary-notice-open > header #menu-btn,
body.summary-notice-open > header > div > div:not(.ml-auto),
body.summary-notice-open > header #summary-search-toggle{opacity:0.18!important;pointer-events:none!important}
body.summary-notice-open > header #theme-btn{opacity:1!important;pointer-events:auto!important;position:relative!important;z-index:2!important}
body.summary-notice-open #summary-workspace,
body.summary-notice-open #bottom-nav-dock{pointer-events:none!important}
body.summary-notice-open #bottom-nav-dock{opacity:0.3!important}
body.summary-notice-open #circle-thumb{opacity:0.18!important;pointer-events:none!important}
body.summary-notice-open .shared-jump-top{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
.shared-jump-top{z-index:2147483640!important}
.shared-jump-top.is-visible{pointer-events:auto!important;z-index:2147483640!important}
body.summary-notice-open #app-toast{z-index:1000005!important}
.tsm-btn-reset{padding:5px 9px;border:1px solid rgba(251,191,36,0.45);border-radius:9px;background:rgba(245,158,11,0.16);color:#fde68a;font-size:9.5px;font-weight:900;letter-spacing:0.04em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.tsm-btn-close{width:29px;height:29px;border:1px solid rgba(248,113,113,0.48);border-radius:50%;background:rgba(239,68,68,0.18);color:#fca5a5;font-size:17px;line-height:1;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
.tsm-section{border:1px solid rgba(148,163,184,0.18);border-radius:15px;background:rgba(15,23,42,0.82);padding:10px 11px;display:flex;flex-direction:column;gap:8px}
.tsm-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tsm-row-head>div{min-width:0;display:flex;flex-direction:column;gap:2px}
.tsm-label{font-size:11.5px;font-weight:850;color:#f1f5f9;display:flex;align-items:center;gap:6px;line-height:1.2}
.tsm-label svg{color:#38bdf8;flex:none}
.tsm-sub{font-size:9.5px;color:#94a3b8;font-weight:750;line-height:1.2}
.tsm-b-controls{display:inline-flex;flex-direction:row;align-items:center;gap:6px;flex-shrink:0;white-space:nowrap}
.tsm-b-reset{display:inline-flex;align-items:center;gap:3.5px;padding:2px 7px;border-radius:999px;border:1px solid rgba(251,191,36,0.48);background:rgba(245,158,11,0.16);color:#fde68a;font-size:9.5px;font-weight:900;line-height:1.2;letter-spacing:0.03em;text-transform:uppercase;cursor:pointer;touch-action:manipulation;flex-shrink:0}
.tsm-b-reset:active{transform:scale(0.95)}
.tsm-b-reset.is-default{opacity:0.5}
.tsm-bval-badge{padding:2px 7px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.32);color:#7dd3fc;font-size:10px;font-weight:900;font-variant-numeric:tabular-nums}
.tsm-pill-toggle{min-width:46px;padding:5px 11px;border-radius:999px;border:1px solid rgba(148,163,184,0.32);background:rgba(30,41,59,0.92);color:#cbd5e1;font-size:10px;font-weight:900;letter-spacing:0.04em;text-align:center;flex-shrink:0;cursor:pointer;touch-action:manipulation}
.tsm-pill-toggle.is-on{border-color:#22d3ee;background:linear-gradient(135deg,#0891b2,#0284c7);color:#ffffff}
.tsm-time-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.tsm-time-field{display:flex;flex-direction:column;gap:3px;background:rgba(2,6,23,0.52);border:1px solid rgba(148,163,184,0.22);border-radius:11px;padding:6px 9px}
.tsm-time-field span{font-size:8.5px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8}
.tsm-time-field input[type="time"]{width:100%;background:transparent;border:0;color:#f8fafc;font-size:13px;font-weight:850;font-variant-numeric:tabular-nums;color-scheme:dark;outline:none}
.tsm-slider-row{display:flex;flex-direction:column;gap:8px}
.tsm-slider{-webkit-appearance:none;appearance:none;width:100%;height:10px;border-radius:999px;background:rgba(148,163,184,0.3);outline:none;cursor:pointer;touch-action:none;margin:2px 0}
.tsm-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:24px;height:24px;border-radius:50%;background:#38bdf8;border:2.5px solid #ffffff}
.tsm-slider::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#38bdf8;border:2.5px solid #ffffff}
.tsm-loc-btn{display:inline-flex;align-items:center;gap:4px;max-width:100%;margin-bottom:2px;padding:3px 8px;border-radius:999px;border:1px solid rgba(56,189,248,0.42);background:rgba(14,116,144,0.24);color:#7dd3fc;font-size:10.5px;font-weight:900;line-height:1.2;cursor:pointer;touch-action:manipulation}
.tsm-loc-btn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tsm-chips{display:flex;flex-wrap:wrap;gap:6px}
.tsm-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:999px;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.78);color:#cbd5e1;font-size:10px;font-weight:850;line-height:1.1;cursor:pointer;touch-action:manipulation}
.tsm-chip-dot{width:8px;height:8px;border-radius:50%;border:1px solid rgba(255,255,255,0.45);flex:none}
.tsm-chip.is-active{border-color:#38bdf8;background:rgba(8,145,178,0.28);color:#ffffff}
.tsm-clock-bar{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tsm-clock-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.tsm-clock-time{font-size:17px;font-weight:950;color:#f8fafc;font-variant-numeric:tabular-nums;letter-spacing:0.02em;line-height:1.15}
.tsm-clock-date{font-size:10.5px;font-weight:750;color:#94a3b8;line-height:1.2}
.tsm-fmt-switch{display:inline-flex;align-items:center;border:1px solid rgba(148,163,184,0.28);border-radius:999px;background:rgba(2,6,23,0.62);padding:2px;gap:2px;flex-shrink:0}
.tsm-fmt-btn{padding:4px 9px;border-radius:999px;border:0;background:transparent;color:#94a3b8;font-size:9.5px;font-weight:900;cursor:pointer;touch-action:manipulation}
.tsm-fmt-btn.is-active{background:linear-gradient(135deg,#0891b2,#0284c7);color:#ffffff}
.tsm-weather-card{display:flex;flex-direction:column;gap:8px}
.tsm-w-top{display:flex;align-items:center;gap:9px;min-width:0}
.tsm-w-anim{width:44px;height:44px;flex:0 0 44px;border-radius:12px;border:1px solid rgba(56,189,248,0.32);background:linear-gradient(155deg,#13223b,#0a1222);display:grid;place-items:center}
.tsm-w-glyph{font-size:21px;line-height:1}
.tsm-w-meta{min-width:0;flex:1;display:flex;flex-direction:column;align-items:flex-start;gap:3px;overflow:hidden}
.tsm-w-temp{display:flex;align-items:center;width:100%;max-width:100%;min-width:0;overflow:hidden;white-space:nowrap;font-size:12.5px;font-weight:950;color:#f8fafc;line-height:1.2}
.tsm-temp-group{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:100%;padding:2.5px;border-radius:999px;border:1px solid rgba(56,189,248,0.44);background:#10192b;overflow:hidden}
.tsm-temp-pill{flex:none;display:inline-flex;align-items:center;padding:2px 7.5px;border-radius:999px;border:1px solid rgba(251,191,36,0.65);background:linear-gradient(135deg,rgba(245,158,11,0.24),rgba(217,119,6,0.14));color:#fef08a;font-size:12px;font-weight:950;line-height:1.15;letter-spacing:0.015em}
.tsm-feels-pill{flex:0 1 auto;min-width:0;display:inline-flex;align-items:center;padding:2px 7px;border-radius:999px;border:1px solid rgba(56,189,248,0.48);background:rgba(14,116,144,0.22);color:#bae6fd;font-size:10.5px;font-weight:850;line-height:1.15;overflow:hidden}
.tsm-w-desc{font-size:10.5px;color:#cbd5e1;font-weight:750;line-height:1.3}
.tsm-w-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.tsm-w-item{display:flex;flex-direction:column;gap:2px;min-width:0;padding:6px 8px;border-radius:10px;border:1px solid rgba(148,163,184,0.2);background:rgba(2,6,23,0.44)}
.tsm-w-item-label{font-size:8.5px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;line-height:1.1}
.tsm-w-item-val{font-size:10.5px;font-weight:850;color:#f1f5f9;line-height:1.25;font-variant-numeric:tabular-nums;word-break:break-word}
.tsm-aqi-pill{align-self:flex-start;max-width:100%;display:inline-flex;align-items:center;gap:5px;padding:2.5px 9px 2.5px 3px;border-radius:999px;font-size:10px;font-weight:900;border:1px solid var(--aqi-bd,rgba(56,189,248,0.4));background:var(--aqi-bg,rgba(14,116,144,0.22));color:var(--aqi-fg,#bae6fd);overflow:hidden;white-space:nowrap}
.tsm-w-refresh{width:32px;height:32px;flex:0 0 32px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.78);color:#bae6fd;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
.tsm-w-refresh.is-spinning svg{animation:tsmSpin 0.8s linear infinite}
@keyframes tsmSpin{to{transform:rotate(360deg)}}
#tracker-location-picker{position:fixed;inset:0;z-index:2147483620;display:flex;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 10px max(14px,env(safe-area-inset-bottom));background:rgba(2,6,23,0.82);touch-action:none;overscroll-behavior:contain}
.tlp-card{width:min(100%,386px);max-height:min(86dvh,590px);display:flex;flex-direction:column;gap:10px;padding:13px;border-radius:20px;border:1px solid rgba(56,189,248,0.32);background:linear-gradient(165deg,#0d1526 0%,#060a13 100%);color:#f1f5f9}
.tlp-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tlp-title{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:950;color:#f8fafc;min-width:0;flex:1}
.tlp-title span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tlp-title svg{color:#38bdf8;flex:none}
.tlp-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.tlp-subhead-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.tlp-subhead-actions{display:flex;align-items:center;gap:5px;flex:none}
.tlp-gps-btn{flex:none;padding:2.5px 8px;border-radius:999px;border:1px solid rgba(56,189,248,0.45);background:rgba(14,165,233,0.14);color:#7dd3fc;font-size:9.5px;font-weight:900;letter-spacing:0.03em;cursor:pointer;touch-action:manipulation}
.tlp-gps-btn.is-busy{opacity:0.65}
.tlp-clear-btn{flex:none;padding:2.5px 8px;border-radius:999px;border:1px solid rgba(248,113,113,0.45);background:rgba(239,68,68,0.14);color:#fca5a5;font-size:9.5px;font-weight:900;letter-spacing:0.04em;text-transform:uppercase;cursor:pointer;touch-action:manipulation}
.tlp-clear-btn[hidden]{display:none!important}
.tlp-search-wrap{position:relative;display:flex;align-items:center}
.tlp-search-wrap svg{position:absolute;left:11px;color:#94a3b8;pointer-events:none}
.tlp-search{width:100%;padding:9px 12px 9px 32px;border-radius:12px;border:1px solid rgba(56,189,248,0.38);background:rgba(15,23,42,0.92);color:#f8fafc;font-size:13px;font-weight:750;outline:none;-webkit-user-select:text !important;user-select:text !important}
.tlp-search::placeholder{color:#94a3b8;font-weight:650}
.tlp-subhead{font-size:10px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tlp-sec-tag{font-size:9.5px;font-weight:900;letter-spacing:0.05em;text-transform:uppercase;color:#7dd3fc;padding:4px 2px 1px}
.tlp-list{flex:1 1 auto;min-height:140px;max-height:360px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:6px;touch-action:pan-y}
.tlp-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:12px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.78);color:#f1f5f9;text-align:left;cursor:pointer;touch-action:manipulation}
.tlp-item.is-active{border-color:#38bdf8;background:rgba(8,145,178,0.26)}
.tlp-item-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:2.5px}
.tlp-item-headrow{display:flex;align-items:center;gap:5px;min-width:0;flex-wrap:wrap}
.tlp-item-city{font-size:13px;font-weight:900;color:#f8fafc;line-height:1.22}
.tlp-pill-gps{font-size:9px;font-weight:900;letter-spacing:0.04em;text-transform:uppercase;padding:1.5px 6px;border-radius:999px;background:rgba(34,197,94,0.2);border:1px solid rgba(74,222,128,0.5);color:#86efac}
.tlp-pill-meta{font-size:9px;font-weight:800;padding:1.5px 6px;border-radius:999px;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.34);color:#bae6fd}
.tlp-item-region{font-size:10.5px;font-weight:750;color:#94a3b8;line-height:1.28;white-space:normal;word-break:break-word}
.tlp-item-check{flex:none;color:#38bdf8}
.tlp-empty{padding:16px 8px;text-align:center;font-size:12px;font-weight:750;color:#94a3b8}
body.day-theme #theme-switcher-menu,body.day-theme #tracker-location-picker{background:rgba(15,23,42,0.5)}
body.day-theme #theme-switcher-menu .tsm-card,body.day-theme #tracker-location-picker .tlp-card{background:linear-gradient(165deg,#f8fbff 0%,#ebf1f8 100%);border-color:#94a3b8;color:#0f172a}
body.day-theme #theme-switcher-menu .tsm-header{border-bottom-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-user-pill{border-color:#0891b2;background:#e0f2fe;color:#0e7490}
body.day-theme #theme-switcher-menu .tsm-user-pill.is-admin{border-color:#d97706;background:#fef3c7;color:#92400e}
body.day-theme #theme-switcher-menu .tsm-logout-btn{border-color:#0891b2;background:#ffffff;color:#0369a1}
body.day-theme #theme-switcher-menu .tsm-logout-btn.is-admin{border-color:#d97706;background:#fffbeb;color:#b45309}
body.day-theme #theme-switcher-menu .ts-keycap-switch::before{border-color:rgba(15,23,42,0.08)}
body.day-theme #theme-switcher-menu .tsm-clock-time{color:#0b1628}
body.day-theme #theme-switcher-menu .tsm-clock-date{color:#475569}
body.day-theme #theme-switcher-menu .tsm-fmt-switch{background:#e2e8f0;border-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-fmt-btn{color:#475569}
body.day-theme #theme-switcher-menu .tsm-fmt-btn.is-active{background:#0284c7;color:#ffffff}
body.day-theme #theme-switcher-menu .tsm-btn-reset,body.day-theme #theme-switcher-menu .tsm-b-reset,body.day-theme #tracker-location-picker .tsm-btn-reset{background:#fef3c7;border-color:#f59e0b;color:#92400e}
body.day-theme #theme-switcher-menu .tsm-btn-close,body.day-theme #tracker-location-picker .tsm-btn-close{background:#fee2e2;border-color:#ef4444;color:#b91c1c}
body.day-theme #tracker-location-picker .tlp-gps-btn{background:#e0f2fe;border-color:#0284c7;color:#0369a1}
body.day-theme #tracker-location-picker .tlp-clear-btn{background:#fee2e2;border-color:#ef4444;color:#b91c1c}
body.day-theme #tracker-location-picker .tlp-sec-tag{color:#0369a1}
body.day-theme #tracker-location-picker .tlp-pill-gps{background:#dcfce7;border-color:#22c55e;color:#15803d}
body.day-theme #tracker-location-picker .tlp-pill-meta{background:#e0f2fe;border-color:#7dd3fc;color:#0369a1}
body.day-theme #theme-switcher-menu .tsm-section{background:#ffffff;border-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-label{color:#0f172a}
body.day-theme #theme-switcher-menu .tsm-label svg{color:#0284c7}
body.day-theme #theme-switcher-menu .tsm-sub{color:#475569}
body.day-theme #theme-switcher-menu .tsm-bval-badge{background:#e0f2fe;border-color:#7dd3fc;color:#0369a1}
body.day-theme #theme-switcher-menu .tsm-pill-toggle{background:#e2e8f0;border-color:#94a3b8;color:#334155}
body.day-theme #theme-switcher-menu .tsm-pill-toggle.is-on{background:linear-gradient(135deg,#0891b2,#0284c7);border-color:#0369a1;color:#ffffff}
body.day-theme #theme-switcher-menu .tsm-time-field{background:#f8fafc;border-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-time-field span{color:#475569}
body.day-theme #theme-switcher-menu .tsm-time-field input[type="time"]{color:#0f172a;color-scheme:light}
body.day-theme #theme-switcher-menu .tsm-slider{background:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-slider::-webkit-slider-thumb{background:#0284c7;border-color:#ffffff}
body.day-theme #theme-switcher-menu .tsm-loc-btn{background:#e0f2fe;border-color:#0284c7;color:#0369a1}
body.day-theme #tracker-location-picker .tlp-title{color:#0b1628}
body.day-theme #tracker-location-picker .tlp-title svg{color:#0284c7}
body.day-theme #tracker-location-picker .tlp-search{background:#ffffff;border-color:#94a3b8;color:#0f172a}
body.day-theme #tracker-location-picker .tlp-search::placeholder{color:#64748b}
body.day-theme #tracker-location-picker .tlp-subhead,body.day-theme #tracker-location-picker .tlp-empty{color:#475569}
body.day-theme #tracker-location-picker .tlp-item{background:#ffffff;border-color:#cbd5e1;color:#0f172a}
body.day-theme #tracker-location-picker .tlp-item.is-active{background:#e0f2fe;border-color:#0284c7}
body.day-theme #tracker-location-picker .tlp-item-city{color:#0b1628}
body.day-theme #tracker-location-picker .tlp-item-region{color:#475569}
body.day-theme #tracker-location-picker .tlp-item-check{color:#0284c7}
body.day-theme #theme-switcher-menu .tsm-chip{background:#f8fafc;border-color:#cbd5e1;color:#1e293b}
body.day-theme #theme-switcher-menu .tsm-chip-dot{border-color:rgba(15,23,42,0.25)}
body.day-theme #theme-switcher-menu .tsm-chip.is-active{background:#0284c7;border-color:#0369a1;color:#ffffff}
body.day-theme #theme-switcher-menu .tsm-w-anim{background:linear-gradient(155deg,#e0f2fe,#bae6fd);border-color:#7dd3fc}
body.day-theme #theme-switcher-menu .tsm-w-temp{color:#0f172a}
body.day-theme #theme-switcher-menu .tsm-temp-group{border-color:#0284c7;background:#f8fbff}
body.day-theme #theme-switcher-menu .tsm-temp-pill{border-color:#d97706;background:linear-gradient(135deg,#fef3c7,#fde68a);color:#92400e}
body.day-theme #theme-switcher-menu .tsm-feels-pill{border-color:#0284c7;background:#e0f2fe;color:#0369a1}
body.day-theme #theme-switcher-menu .tsm-w-desc{color:#334155}
body.day-theme #theme-switcher-menu .tsm-w-item{background:#f8fafc;border-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-w-item-label{color:#475569}
body.day-theme #theme-switcher-menu .tsm-w-item-val{color:#0f172a}
body.day-theme #theme-switcher-menu .tsm-aqi-pill{background:var(--aqi-day-bg,#e0f2fe)!important;border-color:var(--aqi-day-bd,#0284c7)!important;color:var(--aqi-day-fg,#0c4a6e)!important}
body.day-theme #theme-switcher-menu .tsm-w-refresh{background:#f8fafc;border-color:#cbd5e1;color:#0369a1}

/* Notification Weather & Header Exact Index Parity */
#summary-homework-popup .summary-live-head{padding:8px 12px;border-bottom-color:rgba(148,163,184,0.18)}
#summary-homework-popup .summary-live-time{font-size:14.5px}
#summary-homework-popup .summary-live-date{font-size:10.5px}
#summary-homework-popup .summary-live-user{padding:4px 8px;font-size:10.5px}
#summary-homework-popup .summary-live-weather{padding:7px 12px;font-size:11px;gap:5px}
#summary-homework-popup .summary-live-weather-row{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
#summary-homework-popup .summary-live-weather-left{display:flex;align-items:center;gap:5px;min-width:0;flex:1 1 auto;overflow:hidden}
#summary-homework-popup .summary-live-weather-icon{font-size:14px;line-height:1}
#summary-homework-popup .summary-live-location{padding:2px 7px;font-size:10px;max-width:110px}
#summary-homework-popup .summary-live-condition{padding:2px 3px;gap:3px;font-size:10.5px;font-weight:900;line-height:1.15}
#summary-homework-popup .summary-live-temp-pill{padding:1.5px 6.5px;font-size:10.5px;line-height:1.15}
#summary-homework-popup .summary-live-feels-pill{padding:1.5px 6px;font-size:10px;line-height:1.15}
#summary-homework-popup .summary-live-highlow{padding:2px 7px;font-size:10.5px;font-weight:900;font-variant-numeric:tabular-nums}
#summary-homework-popup .summary-live-metrics{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
#summary-homework-popup .summary-live-aqi{flex:0 1 auto;max-width:60%;min-width:68px;display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 2.5px;border-radius:999px;border:1px solid var(--aqi-bd,rgba(56,189,248,0.4));background:var(--aqi-bg,rgba(14,116,144,0.24));color:var(--aqi-fg,#bae6fd);font-size:10px;font-weight:900;overflow:hidden;white-space:nowrap}
body.day-theme #summary-homework-popup .summary-live-aqi{background:var(--aqi-day-bg,#e0f2fe)!important;border-color:var(--aqi-day-bd,#38bdf8)!important;color:var(--aqi-day-fg,#0369a1)!important}
.hbw-aqi-num-pill{flex:none;display:inline-flex;align-items:center;gap:2.5px;padding:1.5px 6px;border-radius:999px;border:1px solid var(--aqi-pill-bd,rgba(56,189,248,0.68));background:var(--aqi-pill-bg,rgba(14,116,144,0.52));color:var(--aqi-pill-fg,#ffffff);font-weight:950;line-height:1.1;white-space:nowrap}
body.day-theme .hbw-aqi-num-pill{background:var(--aqi-day-pill-bg,#bae6fd)!important;border-color:var(--aqi-day-pill-bd,#0284c7)!important;color:var(--aqi-day-pill-fg,#0c4a6e)!important}
.hbw-aqi-msg{flex:0 1 auto;min-width:0;max-width:100%}
#summary-homework-popup .summary-live-flip-box{flex:1 1 0%;min-width:clamp(84px,30%,140px);display:flex;align-items:center;justify-content:flex-end;overflow:hidden;white-space:nowrap}
#summary-homework-popup .summary-live-flip-text{display:block;flex:1 1 auto;min-width:0;max-width:100%;text-align:right;font-size:11px;font-weight:900;color:#bae6fd;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}
#summary-homework-popup .summary-live-flip-text.is-rtl-marquee{text-align:left}
body.day-theme #summary-homework-popup .summary-live-flip-text{color:#0369a1!important}
@media(max-width:360px){#summary-homework-popup .summary-live-weather{padding:6px 8px}}
`;
        const style = document.createElement('style');
        style.id = 'summary-display-sync-styles';
        style.textContent = css;
        document.head.appendChild(style);
    }

    // =========================================================================
    // Global Brightness & Colour Filter Overlays
    // =========================================================================
    const ensureGlobalOverlay = id => {
        let el = document.getElementById(id);
        if (!el && document.body) {
            el = document.createElement('div');
            el.id = id;
            el.className = 'tracker-global-overlay';
            el.setAttribute('aria-hidden', 'true');
            document.body.appendChild(el);
        }
        return el;
    };

    const syncBrightnessOverlayOnly = (rawVal = themePrefs.brightness) => {
        const brightness = normalizeBrightnessVal(rawVal);
        const bEl = ensureGlobalOverlay('tracker-brightness-overlay');
        if (!bEl) return;
        if (Math.abs(brightness - 100) < 0.005) {
            bEl.style.display = 'none';
            bEl.style.background = 'none';
        } else if (brightness < 100) {
            const alpha = Math.min(0.62, Math.max(0, ((100 - brightness) / 100) * 0.88));
            bEl.style.background = `rgba(0,0,0,${alpha.toFixed(4)})`;
            bEl.style.display = 'block';
        } else {
            const lift = Math.min(0.18, Math.max(0, (brightness - 100) / 140));
            bEl.style.background = `rgba(255,253,246,${lift.toFixed(4)})`;
            bEl.style.display = 'block';
        }
    };

    const syncThemeVisualAdjustments = (isDay = document.body?.classList?.contains('day-theme')) => {
        syncBrightnessOverlayOnly(themePrefs.brightness);
        const filterId = themePrefs.colorFilter || 'none';
        const hasCustomFilter = Boolean(filterId && filterId !== 'none');
        const cEl = hasCustomFilter
            ? ensureGlobalOverlay('tracker-color-filter-overlay')
            : document.getElementById('tracker-color-filter-overlay');
        if (!cEl) return;
        cEl.style.backdropFilter = 'none';
        cEl.style.webkitBackdropFilter = 'none';
        cEl.style.mixBlendMode = 'normal';
        if (!hasCustomFilter) {
            cEl.style.display = 'none';
            cEl.style.background = 'none';
        } else if (filterId === 'warm') {
            cEl.style.background = isDay ? 'rgba(255,174,82,0.16)' : 'rgba(251,146,60,0.14)';
            cEl.style.display = 'block';
        } else if (filterId === 'sepia') {
            cEl.style.background = isDay ? 'rgba(186,138,76,0.22)' : 'rgba(161,114,56,0.20)';
            cEl.style.display = 'block';
        } else if (filterId === 'amber') {
            cEl.style.background = isDay ? 'rgba(245,115,22,0.20)' : 'rgba(234,88,12,0.22)';
            cEl.style.display = 'block';
        } else if (filterId === 'cool') {
            cEl.style.background = isDay ? 'rgba(56,189,248,0.14)' : 'rgba(59,130,246,0.16)';
            cEl.style.display = 'block';
        } else if (filterId === 'oled') {
            cEl.style.background = isDay ? 'rgba(15,23,42,0.14)' : 'rgba(2,6,23,0.34)';
            cEl.style.display = 'block';
        } else if (filterId === 'grayscale') {
            cEl.style.background = '#808080';
            cEl.style.mixBlendMode = 'saturation';
            cEl.style.display = 'block';
        }
    };

    // =========================================================================
    // Weather Helpers (exact index.html parity)
    // =========================================================================
    const formatSunTime = (isoOrStr, hour12 = true) => {
        if (!isoOrStr) return '';
        const str = String(isoOrStr).trim();
        const isoMatch = str.match(/T(\d{2}):(\d{2})/);
        let h;
        let m;
        if (isoMatch) {
            h = Number(isoMatch[1]);
            m = Number(isoMatch[2]);
        } else {
            const ampmMatch = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
            if (!ampmMatch) return str;
            h = Number(ampmMatch[1]);
            m = Number(ampmMatch[2]);
            const mer = (ampmMatch[3] || '').toUpperCase();
            if (mer === 'PM' && h < 12) h += 12;
            if (mer === 'AM' && h === 12) h = 0;
        }
        if (!Number.isFinite(h) || !Number.isFinite(m)) return str;
        if (!hour12) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        const mer = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${mer}`;
    };

    const formatVisibilityText = visKm => {
        if (typeof visKm !== 'number' || !Number.isFinite(visKm) || visKm < 0) return '';
        if (visKm < 1) return `${Math.round(visKm * 1000)} m`;
        return `${visKm >= 10 || Math.abs(visKm - Math.round(visKm)) < 0.05 ? Math.round(visKm) : visKm.toFixed(1)} km`;
    };

    const describeWmoCode = (code, isDay = true) => {
        const c = Number(code);
        if (c === 0) return { label: isDay ? 'Clear Sky' : 'Clear Night', icon: isDay ? '☀️' : '🌙' };
        if (c === 1) return { label: isDay ? 'Mainly Clear' : 'Clear Night', icon: isDay ? '🌤️' : '🌙' };
        if (c === 2) return { label: 'Partly Cloudy', icon: isDay ? '⛅' : '☁️' };
        if (c === 3) return { label: 'Overcast', icon: '☁️' };
        if (c === 45 || c === 48) return { label: 'Foggy', icon: '🌫️' };
        if (c >= 51 && c <= 57) return { label: 'Drizzle', icon: '🌦️' };
        if (c >= 61 && c <= 67) return { label: 'Rain', icon: '🌧️' };
        if (c >= 71 && c <= 77) return { label: 'Snow', icon: '❄️' };
        if (c >= 80 && c <= 82) return { label: 'Rain Showers', icon: '🌧️' };
        if (c >= 95) return { label: 'Thunderstorm', icon: '⛈️' };
        return { label: 'Weather Live', icon: isDay ? '🌤️' : '🌙' };
    };

    const describeWeatherAndFeeling = w => {
        const base = describeWmoCode(w?.code, w?.isDay !== false);
        const src = w?.sourceDesc && String(w.sourceDesc).trim();
        const label = src || base.label;
        if (!w || typeof w.temp !== 'number') {
            return { ...base, label, feelsText: '', feeling: '', feelingIcon: '🌡️' };
        }
        const feelsVal = typeof w.feels === 'number' && Number.isFinite(w.feels) ? w.feels : w.temp;
        const feelsRounded = Math.round(feelsVal);
        const humidity = typeof w.humidity === 'number' && Number.isFinite(w.humidity) ? w.humidity : null;
        const wind = typeof w.wind === 'number' && Number.isFinite(w.wind) ? w.wind : null;
        let feeling = 'Pleasant';
        let feelingIcon = '😌';
        if (feelsRounded <= 4) { feeling = 'Freezing'; feelingIcon = '🥶'; }
        else if (feelsRounded <= 10) { feeling = 'Very Cold'; feelingIcon = '🧣'; }
        else if (feelsRounded <= 16) { feeling = 'Chilly'; feelingIcon = '❄️'; }
        else if (feelsRounded <= 21) { feeling = 'Cool'; feelingIcon = '🍃'; }
        else if (feelsRounded <= 26) {
            feeling = humidity !== null && humidity >= 78 ? 'Muggy' : 'Pleasant';
            feelingIcon = humidity !== null && humidity >= 78 ? '😓' : '😌';
        } else if (feelsRounded <= 31) {
            feeling = humidity !== null && humidity >= 68 ? 'Warm & Humid' : 'Warm';
            feelingIcon = humidity !== null && humidity >= 68 ? '😓' : '🌤️';
        } else if (feelsRounded <= 37) {
            feeling = humidity !== null && humidity >= 62 ? 'Hot & Humid' : 'Hot';
            feelingIcon = '☀️';
        } else {
            feeling = 'Scorching';
            feelingIcon = '🔥';
        }
        if (wind !== null && wind >= 24 && feelsRounded > 10 && !feeling.includes('Humid')) {
            feeling += ' & Breezy';
        }
        return { ...base, label, feeling, feelingIcon, feelsRounded, feelsText: `Feels ${feelsRounded}°C` };
    };

    const AQI_EMOJI_MAP = {
        good: '😊',
        moderate: '😐',
        sensitive: '⚠️',
        unhealthy: '😷',
        veryPoor: '🚨',
        hazardous: '🚨',
        unknown: ''
    };

    const classifyAqi = (aqi, sourceAqiMsg = '') => {
        const v = Number(aqi);
        const ext = String(sourceAqiMsg || '').trim();
        if (!Number.isFinite(v)) {
            const msg = ext || 'Unavailable';
            return {
                num: '--',
                msg,
                label: `AQI -- · ${msg}`,
                vars: '--aqi-bg:rgba(148,163,184,0.16);--aqi-bd:rgba(148,163,184,0.34);--aqi-fg:#cbd5e1;--aqi-pill-bg:rgba(100,116,139,0.40);--aqi-pill-bd:rgba(148,163,184,0.52);--aqi-pill-fg:#f1f5f9;--aqi-day-bg:#e2e8f0;--aqi-day-bd:#94a3b8;--aqi-day-fg:#334155;--aqi-day-pill-bg:#cbd5e1;--aqi-day-pill-bd:#64748b;--aqi-day-pill-fg:#0f172a;'
            };
        }
        const n = Math.round(v);
        const tier = n <= 50 ? 'good' : n <= 100 ? 'moderate' : n <= 150 ? 'sensitive' : n <= 200 ? 'unhealthy' : n <= 300 ? 'veryPoor' : 'hazardous';
        const emoji = AQI_EMOJI_MAP[tier] || '';
        const baseText = ext || (tier === 'good' ? 'Good Air' : tier === 'moderate' ? 'Moderate Air' : tier === 'sensitive' ? 'Sensitive Air' : tier === 'unhealthy' ? 'Unhealthy Air' : tier === 'veryPoor' ? 'Very Poor Air' : 'Hazardous Air');
        const msg = emoji ? `${baseText} ${emoji}` : baseText;
        const varsByTier = {
            good: '--aqi-bg:rgba(22,163,74,0.20);--aqi-bd:rgba(74,222,128,0.50);--aqi-fg:#bbf7d0;--aqi-pill-bg:rgba(21,128,61,0.58);--aqi-pill-bd:rgba(74,222,128,0.78);--aqi-pill-fg:#f0fdf4;--aqi-day-bg:#dcfce7;--aqi-day-bd:#22c55e;--aqi-day-fg:#166534;--aqi-day-pill-bg:#bbf7d0;--aqi-day-pill-bd:#16a34a;--aqi-day-pill-fg:#14532d;',
            moderate: '--aqi-bg:rgba(202,138,4,0.20);--aqi-bd:rgba(250,204,21,0.52);--aqi-fg:#fef08a;--aqi-pill-bg:rgba(161,98,7,0.58);--aqi-pill-bd:rgba(250,204,21,0.82);--aqi-pill-fg:#fefce8;--aqi-day-bg:#fef9c3;--aqi-day-bd:#eab308;--aqi-day-fg:#854d0e;--aqi-day-pill-bg:#fde047;--aqi-day-pill-bd:#ca8a04;--aqi-day-pill-fg:#713f12;',
            sensitive: '--aqi-bg:rgba(234,88,12,0.22);--aqi-bd:rgba(251,146,60,0.58);--aqi-fg:#fed7aa;--aqi-pill-bg:rgba(194,65,12,0.62);--aqi-pill-bd:rgba(251,146,60,0.88);--aqi-pill-fg:#fff7ed;--aqi-day-bg:#ffedd5;--aqi-day-bd:#f97316;--aqi-day-fg:#9a3412;--aqi-day-pill-bg:#fed7aa;--aqi-day-pill-bd:#ea580c;--aqi-day-pill-fg:#7c2d12;',
            unhealthy: '--aqi-bg:rgba(220,38,38,0.22);--aqi-bd:rgba(248,113,113,0.60);--aqi-fg:#fecaca;--aqi-pill-bg:rgba(185,28,28,0.64);--aqi-pill-bd:rgba(248,113,113,0.90);--aqi-pill-fg:#fef2f2;--aqi-day-bg:#fee2e2;--aqi-day-bd:#ef4444;--aqi-day-fg:#991b1b;--aqi-day-pill-bg:#fecaca;--aqi-day-pill-bd:#dc2626;--aqi-day-pill-fg:#7f1d1d;',
            veryPoor: '--aqi-bg:rgba(147,51,234,0.22);--aqi-bd:rgba(192,132,252,0.58);--aqi-fg:#f3e8ff;--aqi-pill-bg:rgba(126,34,206,0.64);--aqi-pill-bd:rgba(192,132,252,0.88);--aqi-pill-fg:#faf5ff;--aqi-day-bg:#f3e8ff;--aqi-day-bd:#a855f7;--aqi-day-fg:#6b21a8;--aqi-day-pill-bg:#e9d5ff;--aqi-day-pill-bd:#9333ea;--aqi-day-pill-fg:#581c87;',
            hazardous: '--aqi-bg:rgba(153,27,27,0.34);--aqi-bd:rgba(248,113,113,0.72);--aqi-fg:#fee2e2;--aqi-pill-bg:rgba(127,29,29,0.80);--aqi-pill-bd:rgba(252,165,165,0.92);--aqi-pill-fg:#ffffff;--aqi-day-bg:#fecaca;--aqi-day-bd:#b91c1c;--aqi-day-fg:#7f1d1d;--aqi-day-pill-bg:#fca5a5;--aqi-day-pill-bd:#991b1b;--aqi-day-pill-fg:#450a0a;'
        };
        return { num: String(n), msg, label: `AQI ${n} · ${msg}`, vars: varsByTier[tier] };
    };

    const renderAqiBadgeInner = (aqiMeta, extraText = '') => {
        const fullMsg = extraText ? `${aqiMeta.msg} · ${extraText}` : aqiMeta.msg;
        return `<span class="hbw-aqi-num-pill"><span>AQI</span><span>${esc(aqiMeta.num)}</span></span><span class="hbw-aqi-msg rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(fullMsg)}</span></span></span>`;
    };

    const buildWeatherDetailMetrics = (w, info) => {
        if (!w) return [];
        const hour12 = themePrefs.timeFormat !== '24';
        const metrics = [];
        const rainProb = typeof w.rainChance === 'number' && Number.isFinite(w.rainChance) ? `${Math.round(w.rainChance)}%` : '';
        const rainMm = typeof w.precipMm === 'number' && Number.isFinite(w.precipMm) && w.precipMm > 0 ? `${w.precipMm.toFixed(1)} mm` : '';
        const cloudVal = typeof w.cloudCover === 'number' && Number.isFinite(w.cloudCover) ? `${Math.round(w.cloudCover)}%` : '';
        const rainStr = rainMm && rainProb ? `Rain ${rainProb} (${rainMm})` : rainMm ? `Rain ${rainMm}` : rainProb ? `Rain ${rainProb}` : 'Rain 0%';

        metrics.push({ key: 'cond', label: 'Condition', flip: `${info.icon} ${info.label}`, card: `${info.icon} ${info.label}` });
        metrics.push({ key: 'rain', label: 'Rain / Clouds', flip: `🌧️ ${rainStr}${cloudVal ? ` · ☁️ ${cloudVal}` : ''}`, card: `🌧️ ${rainStr}${cloudVal ? ` · ☁️ ${cloudVal}` : ''}` });
        if (typeof w.humidity === 'number' && Number.isFinite(w.humidity)) {
            const hm = `${Math.round(w.humidity)}%`;
            metrics.push({ key: 'hum', label: 'Humidity', flip: `💧 Humidity ${hm}`, card: `💧 ${hm}` });
        }
        if (typeof w.max === 'number' && typeof w.min === 'number') {
            metrics.push({ key: 'hilo', label: 'High & Low Temp', flip: `🌡️ High ${Math.round(w.max)}° · Low ${Math.round(w.min)}°`, card: `↑${Math.round(w.max)}° · ↓${Math.round(w.min)}°` });
        }
        if (typeof w.wind === 'number' && Number.isFinite(w.wind)) {
            const wd = `${Math.round(w.wind)} km/h`;
            metrics.push({ key: 'wind', label: 'Wind', flip: `💨 Wind ${wd}`, card: `💨 ${wd}` });
        }
        if (typeof w.pressure === 'number' && Number.isFinite(w.pressure)) {
            const pr = `${Math.round(w.pressure)} hPa`;
            metrics.push({ key: 'press', label: 'Atmospheric Pressure', flip: `🧭 Pressure ${pr}`, card: `🧭 ${pr}` });
        }
        const vis = formatVisibilityText(w.visKm);
        if (vis) metrics.push({ key: 'vis', label: 'Visibility', flip: `👁️ Visibility ${vis}`, card: `👁️ ${vis}` });
        metrics.push({ key: 'sky', label: 'Sky & Clouds', flip: `☁️ Sky: ${info.label}${cloudVal ? ` · ${cloudVal} clouds` : ''}`, card: `☁️ ${info.label}${cloudVal ? ` (${cloudVal})` : ''}` });
        const sr = formatSunTime(w.sunrise, hour12);
        const ss = formatSunTime(w.sunset, hour12);
        if (sr || ss) {
            const sunStr = `🌅 ${sr || '--'} · 🌇 ${ss || '--'}`;
            metrics.push({ key: 'sun', label: 'Sunrise & Sunset', flip: sunStr, card: sunStr });
        }
        if (typeof w.dewPoint === 'number' && Number.isFinite(w.dewPoint)) {
            const dw = `${Math.round(w.dewPoint)}°C`;
            metrics.push({ key: 'dew', label: 'Morning Dew', flip: `🌿 Morning Dew ${dw}`, card: `🌿 ${dw}` });
        }
        return metrics;
    };

    const getFormattedClockParts = () => {
        const now = new Date();
        const hour12 = themePrefs.timeFormat !== '24';
        const timeText = now.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12
        }).replace(/\b(am|pm)\b/gi, m => m.toUpperCase());
        const timeNoSec = now.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12
        }).replace(/\b(am|pm)\b/gi, m => m.toUpperCase());
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yy = String(now.getFullYear()).slice(-2);
        const weekday = now.toLocaleDateString('en-GB', { weekday: 'short' });
        const dateText = now.toLocaleDateString('en-GB', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
        return {
            timeText,
            timeNoSec,
            numDateDay: `${dd}/${mm}/${yy} ${weekday}`,
            dateText
        };
    };

    // =========================================================================
    // RTL Marquee (Scroll only on overflow; batched reads/writes to avoid reflow)
    // =========================================================================
    const syncRtlMarquee = root => {
        const wraps = [...(root || document).querySelectorAll('[data-rtl-marquee]')];
        if (!wraps.length) return;
        const entries = [];
        for (const wrap of wraps) {
            const track = wrap.querySelector('[data-rtl-track]');
            const item = wrap.querySelector('[data-rtl-item]');
            if (!track || !item) continue;
            wrap.classList.remove('is-rtl-marquee');
            track.querySelectorAll('[data-rtl-clone]').forEach(n => n.remove());
            track.style.removeProperty('--rtl-mq-dur');
            entries.push({ wrap, track, item });
        }
        const measurements = entries.map(({ wrap, item }) => ({
            wrapW: Math.floor(wrap.clientWidth),
            itemW: Math.ceil(item.getBoundingClientRect().width)
        }));
        entries.forEach(({ wrap, track, item }, idx) => {
            const { wrapW, itemW } = measurements[idx];
            if (wrapW > 0 && itemW > wrapW + 1) {
                const clone = item.cloneNode(true);
                clone.removeAttribute('data-rtl-item');
                clone.setAttribute('data-rtl-clone', '1');
                clone.setAttribute('aria-hidden', 'true');
                track.appendChild(clone);
                track.style.setProperty('--rtl-mq-dur', `${Math.max(5.5, Math.min(18, (itemW + 26) / 28)).toFixed(2)}s`);
                wrap.classList.add('is-rtl-marquee');
            }
        });
    };

    // =========================================================================
    // Animated Keycap Theme Switch (Clouds, Birds, Stars, Shooting Stars, Meteor)
    // =========================================================================
    const buildThemeSwitchMarkup = checkedIsNight =>
        `<span class="theme-switch">` +
            `<input type="checkbox" class="theme-switch__checkbox" tabindex="-1" aria-hidden="true"${checkedIsNight ? ' checked' : ''}>` +
            `<span class="theme-switch__container">` +
                `<span class="theme-switch__night-bg" aria-hidden="true"></span>` +
                `<span class="theme-switch__birds theme-switch__birds--back" aria-hidden="true"></span>` +
                `<span class="theme-switch__clouds" aria-hidden="true"><svg viewBox="0 -12 90 70" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><circle cx="80.992" cy="6" r="16.992" fill="var(--back-clouds-color)"/><circle cx="78.992" cy="30" r="10" fill="var(--back-clouds-color)"/><circle cx="88.992" cy="12" r="16.992" fill="var(--clouds-color)"/><circle cx="68.992" cy="33.008" r="10" fill="var(--back-clouds-color)"/><circle cx="86.992" cy="35.008" r="10" fill="var(--clouds-color)"/><circle cx="56.992" cy="40" r="10" fill="var(--back-clouds-color)"/><circle cx="72.992" cy="39.008" r="10" fill="var(--clouds-color)"/><circle cx="46.992" cy="35.008" r="10" fill="var(--back-clouds-color)"/><circle cx="61.984" cy="44.992" r="10" fill="var(--clouds-color)"/><circle cx="34.992" cy="39.008" r="10" fill="var(--back-clouds-color)"/><circle cx="49.984" cy="40" r="10" fill="var(--clouds-color)"/><circle cx="22.992" cy="38" r="10" fill="var(--back-clouds-color)"/><circle cx="37.984" cy="46" r="10" fill="var(--clouds-color)"/><circle cx="10" cy="35.008" r="10" fill="var(--back-clouds-color)"/><circle cx="29.984" cy="44.992" r="10" fill="var(--clouds-color)"/><circle cx="14.992" cy="40" r="10" fill="var(--clouds-color)"/></svg></span>` +
                `<span class="theme-switch__stars-container" aria-hidden="true"><svg fill="none" viewBox="0 0 144 55" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" clip-rule="evenodd" fill-rule="evenodd" d="M135.831 3.00688C135.055 3.85027 134.111 4.29946 133 4.35447C134.111 4.40947 135.055 4.85867 135.831 5.71123C136.607 6.55462 136.996 7.56303 136.996 8.72727C136.996 7.95722 137.172 7.25134 137.525 6.59129C137.886 5.93124 138.372 5.39954 138.98 5.00535C139.598 4.60199 140.268 4.39114 141 4.35447C139.88 4.2903 138.936 3.85027 138.16 3.00688C137.384 2.16348 136.996 1.16425 136.996 0C136.996 1.16425 136.607 2.16348 135.831 3.00688ZM31 23.3545C32.1114 23.2995 33.0551 22.8503 33.8313 22.0069C34.6075 21.1635 34.9956 20.1642 34.9956 19C34.9956 20.1642 35.3837 21.1635 36.1599 22.0069C36.9361 22.8503 37.8798 23.2903 39 23.3545C38.2679 23.3911 37.5976 23.602 36.9802 24.0053C36.3716 24.3995 35.8864 24.9312 35.5248 25.5913C35.172 26.2513 34.9956 26.9572 34.9956 27.7273C34.9956 26.563 34.6075 25.5546 33.8313 24.7112C33.0551 23.8587 32.1114 23.4095 31 23.3545ZM0 36.3545C1.11136 36.2995 2.05513 35.8503 2.83131 35.0069C3.6075 34.1635 3.99559 33.1642 3.99559 32C3.99559 33.1642 4.38368 34.1635 5.15987 35.0069C5.93605 35.8503 6.87982 36.2903 8 36.3545C7.26792 36.3911 6.59757 36.602 5.98015 37.0053C5.37155 37.3995 4.88644 37.9312 4.52481 38.5913C4.172 39.2513 3.99559 39.9572 3.99559 40.7273C3.99559 39.563 3.6075 38.5546 2.83131 37.7112C2.05513 36.8587 1.11136 36.4095 0 36.3545ZM56.8313 24.0069C56.0551 24.8503 55.1114 25.2995 54 25.3545C55.1114 25.4095 56.0551 25.8587 56.8313 26.7112C57.6075 27.5546 57.9956 28.563 57.9956 29.7273C57.9956 28.9572 58.172 28.2513 58.5248 27.5913C58.8864 26.9312 59.3716 26.3995 59.9802 26.0053C60.5976 25.602 61.2679 25.3911 62 25.3545C60.8798 25.2903 59.9361 24.8503 59.1599 24.0069C58.3837 23.1635 57.9956 22.1642 57.9956 21C57.9956 22.1642 57.6075 23.1635 56.8313 24.0069ZM81 25.3545C82.1114 25.2995 83.0551 24.8503 83.8313 24.0069C84.6075 23.1635 84.9956 22.1642 84.9956 21C84.9956 22.1642 85.3837 23.1635 86.1599 24.0069C86.9361 24.8503 87.8798 25.2903 89 25.3545C88.2679 25.3911 87.5976 25.602 86.9802 26.0053C86.3716 26.3995 85.8864 26.9312 85.5248 27.5913C85.172 28.2513 84.9956 28.9572 84.9956 29.7273C84.9956 28.563 84.6075 27.5546 83.8313 26.7112C83.0551 25.8587 82.1114 25.4095 81 25.3545ZM136 36.3545C137.111 36.2995 138.055 35.8503 138.831 35.0069C139.607 34.1635 139.996 33.1642 139.996 32C139.996 33.1642 140.384 34.1635 141.16 35.0069C141.936 35.8503 142.88 36.2903 144 36.3545C143.268 36.3911 142.598 36.602 141.98 37.0053C141.372 37.3995 140.886 37.9312 140.525 38.5913C140.172 39.2513 139.996 39.9572 139.996 40.7273C139.996 39.563 139.607 38.5546 138.831 37.7112C138.055 36.8587 137.111 36.4095 136 36.3545ZM101.831 49.0069C101.055 49.8503 100.111 50.2995 99 50.3545C100.111 50.4095 101.055 50.8587 101.831 51.7112C102.607 52.5546 102.996 53.563 102.996 54.7273C102.996 53.9572 103.172 53.2513 103.525 52.5913C103.886 51.9312 104.372 51.3995 104.98 51.0053C105.598 50.602 106.268 50.3911 107 50.3545C105.88 50.2903 104.936 49.8503 104.16 49.0069C103.384 48.1635 102.996 47.1642 102.996 46C102.996 47.1642 102.607 48.1635 101.831 49.0069Z"></path></svg></span>` +
                `<span class="theme-switch__circle-container"><span class="theme-switch__sun-moon-container"><span class="theme-switch__moon"><span class="theme-switch__spot"></span><span class="theme-switch__spot"></span><span class="theme-switch__spot"></span></span></span></span>` +
                `<span class="theme-switch__birds theme-switch__birds--front" aria-hidden="true"></span>` +
                `<span class="theme-switch__shooting-star" aria-hidden="true"></span>` +
                `<span class="theme-switch__shooting-star-2" aria-hidden="true"></span>` +
                `<span class="theme-switch__meteor" aria-hidden="true"></span>` +
                `<span class="theme-switch__stars-cluster" aria-hidden="true"><span class="theme-switch__star"></span><span class="theme-switch__star"></span><span class="theme-switch__star"></span><span class="theme-switch__star"></span><span class="theme-switch__star"></span></span>` +
                `<span class="theme-switch__comets" aria-hidden="true"><span class="theme-switch__comet"></span><span class="theme-switch__comet"></span></span>` +
            `</span>` +
        `</span>`;

    const switchAnimStates = new WeakMap();
    const animateThemeSwitchVisual = (switchEl, isNight) => {
        if (!switchEl || typeof Element.prototype.animate !== 'function') return null;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return null;
        const container = switchEl.querySelector('.theme-switch__container');
        const circle = switchEl.querySelector('.theme-switch__circle-container');
        const moon = switchEl.querySelector('.theme-switch__moon');
        const clouds = switchEl.querySelector('.theme-switch__clouds');
        const stars = switchEl.querySelector('.theme-switch__stars-container');
        const nightBg = switchEl.querySelector('.theme-switch__night-bg');
        if (!circle || !moon) return null;
        switchEl.dataset.waapi = 'true';
        const target = isNight ? 1 : 0;
        const now = performance.now();
        let st = switchAnimStates.get(switchEl);
        if (!st) {
            const initial = isNight ? 0 : 1;
            st = { gen: 0, remaining: 0, anims: [], circle: { from: initial, to: initial, start: 0, dur: 0 }, morph: { from: initial, to: initial, start: 0, dur: 0 } };
            switchAnimStates.set(switchEl, st);
        }
        const sample = (axis, fallback) => {
            const seg = st[axis];
            if (!seg || seg.dur <= 0) return fallback;
            const raw = Math.min(1, Math.max(0, (now - seg.start) / seg.dur));
            const eased = raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
            return seg.from + (seg.to - seg.from) * eased;
        };
        const curCircle = sample('circle', isNight ? 0 : 1);
        const curMorph = sample('morph', isNight ? 0 : 1);
        st.gen += 1;
        const myGen = st.gen;
        st.anims.forEach(a => { try { a.cancel(); } catch {} });
        st.anims = [];
        st.remaining = 0;
        const circleDur = Math.max(60, Math.round(Math.abs(target - curCircle) * 600));
        const morphDur = Math.max(80, Math.round(Math.abs(target - curMorph) * 1000));
        st.circle = { from: curCircle, to: target, start: now, dur: circleDur };
        st.morph = { from: curMorph, to: target, start: now, dur: morphDur };
        const pushAnim = (el, keyframes, dur, easing) => {
            if (!el) return;
            st.remaining += 1;
            const anim = el.animate(keyframes, { duration: dur, easing, fill: 'forwards' });
            anim.onfinish = () => {
                if (st.gen !== myGen) return;
                try { anim.cancel(); } catch {}
                st.remaining = Math.max(0, st.remaining - 1);
                if (st.remaining === 0) delete switchEl.dataset.waapi;
            };
            st.anims.push(anim);
        };
        const fontPx = parseFloat(getComputedStyle(circle).fontSize) || 9.6;
        const slideEm = (container?.clientWidth && circle.offsetWidth)
            ? Math.max(2.0, (container.clientWidth - circle.offsetWidth - circle.offsetLeft * 2) / fontPx)
            : 2.62;
        const ease = 'cubic-bezier(0.22, 0.72, 0.36, 1)';
        pushAnim(circle, [{ transform: `translate3d(${(curCircle * slideEm).toFixed(4)}em, 0, 0)` }, { transform: `translate3d(${(target * slideEm).toFixed(4)}em, 0, 0)` }], circleDur, ease);
        pushAnim(moon, [{ transform: `translate3d(${((1 - curMorph) * 100).toFixed(2)}%, 0, 0)` }, { transform: `translate3d(${((1 - target) * 100).toFixed(2)}%, 0, 0)` }], morphDur, ease);
        pushAnim(clouds, [{ transform: `translate3d(0, ${(curMorph * 150).toFixed(1)}%, 0)`, opacity: (1 - curMorph).toFixed(3) }, { transform: `translate3d(0, ${(target * 150).toFixed(1)}%, 0)`, opacity: (1 - target).toFixed(3) }], morphDur, ease);
        pushAnim(stars, [{ transform: `translate3d(0, calc(-50% + ${((1 - curMorph) * -140).toFixed(1)}%), 0)`, opacity: curMorph.toFixed(3) }, { transform: `translate3d(0, calc(-50% + ${((1 - target) * -140).toFixed(1)}%), 0)`, opacity: target.toFixed(3) }], morphDur, ease);
        pushAnim(nightBg, [{ opacity: curMorph }, { opacity: target }], morphDur, 'ease');
        return { commitDelayMs: Math.round(Math.max(circleDur * 0.78, morphDur * 0.48)), morphDur };
    };

    const syncDaySwitchBirds = (() => {
        const rand = (min, max) => min + Math.random() * (max - min);
        const minBirds = 3;
        const maxBirds = 5;
        let waveTimer = 0;
        let currentOwner = null;
        const subTimers = new Set();
        const activeBirds = new Set();
        const birdTpl = document.createElement('span');
        birdTpl.className = 'theme-switch__bird-track';
        birdTpl.innerHTML = '<svg class="theme-switch__bird-wing" viewBox="0 0 16 9" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0.6 6.4C2.6 1.2 5.9 1.1 8 5.1C10.1 1.1 13.4 1.2 15.4 6.4C13 3.4 10.2 3.7 8 7.4C5.8 3.7 3 3.4 0.6 6.4Z" fill="currentColor"></path></svg>';
        const cloudCircles = [[5.062,0.375,1.04],[5.562,0.750,1.04],[4.937,1.875,0.60],[5.437,2.188,0.60],[4.312,2.063,0.60],[3.875,2.188,0.60],[2.937,2.188,0.60],[2.187,2.438,0.58],[1.437,2.375,0.58],[0.625,2.188,0.58],[3.562,2.500,0.60],[4.562,2.438,0.60]];
        const inCloud = (x, y) => cloudCircles.some(c => { const dx = x - c[0], dy = y - c[1]; return dx * dx + dy * dy <= c[2] * c[2]; });
        const clearBirds = () => {
            if (waveTimer) { clearTimeout(waveTimer); waveTimer = 0; }
            subTimers.forEach(t => clearTimeout(t));
            subTimers.clear();
            activeBirds.forEach(entry => { try { entry.anim.cancel(); } catch {} entry.el.remove(); });
            activeBirds.clear();
        };
        const findForegroundSwitch = () => {
            const menu = document.getElementById('theme-switcher-menu');
            const menuSw = menu?.querySelector('.theme-switch');
            if (menuSw && menuSw.isConnected) return menuSw;
            if (menu) return null;
            const headSw = document.querySelector('#theme-btn .theme-switch');
            return headSw && headSw.isConnected ? headSw : null;
        };
        const samplePt = (pts, u) => {
            const scaled = Math.max(0, Math.min(1, u)) * 3;
            const seg = Math.min(2, Math.floor(scaled));
            const t = scaled - seg;
            return [pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * t, pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * t];
        };
        const spawnBird = (front, back) => {
            if (!front?.isConnected || activeBirds.size >= maxBirds) return;
            if (document.hidden || !document.body.classList.contains('day-theme') || typeof Element.prototype.animate !== 'function') return;
            const roll = Math.random();
            const mode = (!back || roll < 0.45) ? 'front' : (roll < 0.72 ? 'mist' : 'back');
            const layer = mode === 'back' ? back : front;
            const ltr = Math.random() >= 0.48;
            let p0, p1, p2, p3;
            if (mode === 'back') {
                p0 = ltr ? [rand(2.54, 3.45), rand(1.95, 2.42)] : [6.15, rand(0.30, 1.85)];
                p3 = ltr ? [6.15, rand(0.32, 1.85)] : [rand(2.54, 3.55), rand(1.95, 2.42)];
                p1 = [rand(2.85, 4.45), rand(0.30, 1.35)];
                p2 = [rand(3.25, 5.20), rand(0.35, 1.55)];
            } else {
                const y0 = rand(0.18, 1.62);
                const y3 = rand(0.18, 1.62);
                p0 = ltr ? [-0.52, y0] : [6.15, y0];
                p3 = ltr ? [6.15, y3] : [-0.52, y3];
                p1 = [ltr ? rand(1.3, 2.4) : rand(3.2, 4.4), rand(0.16, 1.7)];
                p2 = [ltr ? rand(3.2, 4.4) : rand(1.3, 2.4), rand(0.16, 1.7)];
            }
            const el = birdTpl.cloneNode(true);
            const sizeEm = rand(0.30, 0.56);
            el.style.width = `${sizeEm.toFixed(3)}em`;
            el.style.height = `${(sizeEm * 0.56).toFixed(3)}em`;
            el.style.setProperty('--flap-dur', `${rand(0.24, 0.42).toFixed(2)}s`);
            layer.appendChild(el);
            const pts = [p0, p1, p2, p3];
            const frames = [];
            for (let s = 0; s <= 12; s++) {
                const u = s / 12;
                const [x, y] = samplePt(pts, u);
                let op = 1;
                if (u < 0.08) op = u / 0.08;
                else if (u > 0.92) op = (1 - u) / 0.08;
                if (mode === 'mist' && inCloud(x, y)) op *= 0.25;
                frames.push({ transform: `translate3d(${x.toFixed(3)}em,${y.toFixed(3)}em,0)`, opacity: op.toFixed(3), offset: u });
            }
            const anim = el.animate(frames, { duration: Math.round(rand(2900, 4800)), easing: 'linear', fill: 'forwards' });
            const entry = { el, anim };
            activeBirds.add(entry);
            const done = () => {
                if (!activeBirds.delete(entry)) return;
                el.remove();
                if (!document.hidden && document.body.classList.contains('day-theme') && (activeBirds.size + subTimers.size) < minBirds) {
                    const tid = setTimeout(() => {
                        subTimers.delete(tid);
                        const sw = currentOwner;
                        if (sw?.isConnected) spawnBird(sw.querySelector('.theme-switch__birds--front'), sw.querySelector('.theme-switch__birds--back'));
                    }, Math.round(rand(60, 260)));
                    subTimers.add(tid);
                }
            };
            anim.onfinish = done;
            anim.oncancel = done;
        };
        const scheduleWave = immediate => {
            if (waveTimer) { clearTimeout(waveTimer); waveTimer = 0; }
            if (document.hidden || !document.body.classList.contains('day-theme') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
            waveTimer = setTimeout(() => {
                waveTimer = 0;
                if (document.hidden || !document.body.classList.contains('day-theme')) return;
                const f = currentOwner?.querySelector('.theme-switch__birds--front');
                const b = currentOwner?.querySelector('.theme-switch__birds--back');
                if (f) {
                    const deficit = Math.max(0, minBirds - (activeBirds.size + subTimers.size));
                    const count = Math.min(maxBirds - (activeBirds.size + subTimers.size), Math.max(deficit, 1));
                    for (let i = 0; i < count; i++) {
                        const tid = setTimeout(() => { subTimers.delete(tid); spawnBird(f, b); }, i * 160);
                        subTimers.add(tid);
                    }
                }
                scheduleWave(false);
            }, immediate ? 80 : Math.round(rand(350, 1200)));
        };
        return isDay => {
            const owner = isDay && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
                ? findForegroundSwitch()
                : null;
            if (!owner) {
                currentOwner = null;
                clearBirds();
                return;
            }
            if (owner !== currentOwner) {
                clearBirds();
                currentOwner = owner;
                owner.querySelectorAll('.theme-switch__birds').forEach(l => l.replaceChildren());
                scheduleWave(true);
                return;
            }
            if ((activeBirds.size + subTimers.size) < minBirds && !waveTimer) scheduleWave(true);
        };
    })();

    const upgradeHeaderThemeButton = isDay => {
        const btn = document.getElementById('theme-btn');
        if (!btn) return;
        btn.classList.remove('key-icon');
        btn.classList.add('ts-keycap-switch');
        btn.setAttribute('aria-label', 'Day / Night mode (hold for Display Settings)');
        const letter = btn.querySelector('.letter') || btn;
        if (!btn.querySelector('.theme-switch')) {
            letter.innerHTML = buildThemeSwitchMarkup(!isDay);
        }
        const cb = btn.querySelector('.theme-switch__checkbox');
        if (cb) cb.checked = !isDay;
    };

    // =========================================================================
    // Theme Switching & Auto-Night Schedule + Cross-Tab Sync
    // =========================================================================
    let themeCommitTimer = 0;
    let themePostTimer = 0;
    let pendingTargetDay = null;
    const getCurrentTargetDay = () => (pendingTargetDay !== null ? pendingTargetDay : document.body.classList.contains('day-theme'));
    const applyThemeState = (isDay, opts = {}) => {
        const nextDay = Boolean(isDay);
        pendingTargetDay = nextDay;
        const firstCb = document.querySelector('.theme-switch__checkbox');
        const wasCheckedNight = firstCb ? Boolean(firstCb.checked) : !document.body.classList.contains('day-theme');
        if (themeCommitTimer) {
            clearTimeout(themeCommitTimer);
            themeCommitTimer = 0;
        }
        if (themePostTimer) {
            clearTimeout(themePostTimer);
            themePostTimer = 0;
        }
        if (!nextDay) syncDaySwitchBirds(false);
        let animMeta = null;
        if (opts.animate && wasCheckedNight !== (!nextDay)) {
            document.querySelectorAll('.theme-switch').forEach(sw => {
                if (sw.isConnected && !sw.closest('.ui-bg-locked, [inert], .hidden')) {
                    const meta = animateThemeSwitchVisual(sw, !nextDay);
                    if (meta && !animMeta) animMeta = meta;
                }
            });
        }
        document.querySelectorAll('.theme-switch__checkbox').forEach(cb => {
            cb.checked = !nextDay;
        });
        if (opts.recordManual && themePrefs.autoNightEnabled) {
            themePrefs.manualWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
            themePrefs.manualMode = nextDay ? 'day' : 'night';
            savePrefs();
        }
        const commitTheme = (immediate = false) => {
            pendingTargetDay = null;
            document.body?.classList?.toggle('day-theme', nextDay);
            document.documentElement.classList.toggle('day-theme-active', nextDay);
            document.documentElement.dataset.colorMode = nextDay ? 'day' : 'night';
            syncPageStateTheme(nextDay);
            syncThemeVisualAdjustments(nextDay);
            updateThemeControlsInMenu();
            updateBottomDockFlip(false);
            const noticePopup = document.getElementById('summary-homework-popup');
            if (noticePopup) renderNoticeWeather(noticePopup, cachedWeather);
            if (immediate) {
                syncDaySwitchBirds(nextDay);
            } else {
                const tailDelay = animMeta ? Math.max(80, animMeta.morphDur - animMeta.commitDelayMs + 40) : 80;
                themePostTimer = setTimeout(() => {
                    themePostTimer = 0;
                    syncDaySwitchBirds(nextDay);
                }, tailDelay);
            }
        };
        if (opts.showToast && typeof window.toast === 'function') {
            window.toast(nextDay ? 'Day theme enabled' : 'Night theme enabled');
        }
        if (!animMeta || animMeta.commitDelayMs <= 0) {
            commitTheme(true);
        } else {
            // Defer heavy full-page Day/Night DOM repaint until ~480ms into the Moon<->Sun glide
            themeCommitTimer = setTimeout(() => {
                themeCommitTimer = 0;
                requestAnimationFrame(() => commitTheme(false));
            }, animMeta.commitDelayMs);
        }
    };

    const evaluateAutoNightSchedule = (forceImmediate = false) => {
        if (!themePrefs.autoNightEnabled) return;
        const schedWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
        if (themePrefs.manualWindow && themePrefs.manualWindow !== schedWindow) {
            themePrefs.manualWindow = '';
            themePrefs.manualMode = '';
            savePrefs();
        }
        if (forceImmediate || !themePrefs.manualWindow || themePrefs.manualWindow !== schedWindow) {
            const targetIsDay = schedWindow === 'day';
            const currentlyDay = document.body.classList.contains('day-theme');
            if (currentlyDay !== targetIsDay) {
                applyThemeState(targetIsDay, { recordManual: false, showToast: false });
            }
        }
    };

    const fetchWeather = async (force = false) => {
        if (weatherFetchBusy) return;
        const loc = sanitizeLocationObj(themePrefs.location);
        const locKey = getLocationKey(loc);
        try {
            const stored = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
            if (stored && stored.locationKey === locKey && (stored.fetchedAt || 0) > lastWeatherFetchAt) {
                cachedWeather = stored;
                lastWeatherFetchAt = stored.fetchedAt || 0;
            }
        } catch {}
        if (
            !force &&
            cachedWeather &&
            cachedWeather.version === 2 &&
            cachedWeather.locationKey === locKey &&
            typeof cachedWeather.feels === 'number' &&
            (typeof cachedWeather.aqi === 'number' || cachedWeather.aqiAttempted === true) &&
            Date.now() - lastWeatherFetchAt < 4 * 60 * 1000
        ) {
            refreshAllWeatherViews();
            return;
        }
        if (!navigator.onLine) {
            refreshAllWeatherViews();
            return;
        }
        weatherFetchBusy = true;
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const t1 = ctrl ? setTimeout(() => ctrl.abort(), 7000) : 0;
        try {
            const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,surface_pressure,cloud_cover,visibility,dew_point_2m,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto`;
            const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=us_aqi,european_aqi,pm2_5&timezone=auto`;
            const [wRes, aRes] = await Promise.allSettled([
                fetch(weatherUrl, { cache: 'no-store', signal: ctrl?.signal }),
                fetch(aqiUrl, { cache: 'no-store', signal: ctrl?.signal })
            ]);
            if (wRes.status !== 'fulfilled' || !wRes.value.ok) throw new Error('Weather unavailable');
            const wData = await wRes.value.json();
            let aData = null;
            if (aRes.status === 'fulfilled' && aRes.value.ok) {
                try { aData = await aRes.value.json(); } catch {}
            }
            const cur = wData?.current || {};
            const aCur = aData?.current || {};
            if (typeof cur.temperature_2m === 'number') {
                cachedWeather = {
                    version: 2,
                    locationKey: locKey,
                    temp: cur.temperature_2m,
                    feels: typeof cur.apparent_temperature === 'number' ? cur.apparent_temperature : cur.temperature_2m,
                    humidity: cur.relative_humidity_2m ?? null,
                    wind: cur.wind_speed_10m ?? null,
                    precipMm: typeof cur.precipitation === 'number' ? cur.precipitation : null,
                    rainChance: Array.isArray(wData?.daily?.precipitation_probability_max) ? wData.daily.precipitation_probability_max[0] : null,
                    code: cur.weather_code ?? 0,
                    isDay: cur.is_day !== 0,
                    sourceDesc: '',
                    pressure: typeof cur.surface_pressure === 'number' ? cur.surface_pressure : null,
                    cloudCover: typeof cur.cloud_cover === 'number' ? cur.cloud_cover : null,
                    visKm: typeof cur.visibility === 'number' ? cur.visibility / 1000 : null,
                    dewPoint: typeof cur.dew_point_2m === 'number' ? cur.dew_point_2m : null,
                    sunrise: Array.isArray(wData?.daily?.sunrise) ? wData.daily.sunrise[0] : '',
                    sunset: Array.isArray(wData?.daily?.sunset) ? wData.daily.sunset[0] : '',
                    max: Array.isArray(wData?.daily?.temperature_2m_max) ? wData.daily.temperature_2m_max[0] : null,
                    min: Array.isArray(wData?.daily?.temperature_2m_min) ? wData.daily.temperature_2m_min[0] : null,
                    aqi: typeof aCur.us_aqi === 'number'
                        ? aCur.us_aqi
                        : (typeof aCur.european_aqi === 'number' ? aCur.european_aqi : (cachedWeather?.locationKey === locKey ? (cachedWeather?.aqi ?? null) : null)),
                    aqiAttempted: true,
                    pm25: typeof aCur.pm2_5 === 'number' ? aCur.pm2_5 : (cachedWeather?.pm25 ?? null),
                    fetchedAt: Date.now()
                };
                lastWeatherFetchAt = cachedWeather.fetchedAt;
                try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cachedWeather)); } catch {}
            }
        } catch {
        } finally {
            if (t1) clearTimeout(t1);
            weatherFetchBusy = false;
            refreshAllWeatherViews();
        }
    };

    // =========================================================================
    // Notification Panel Weather (Index.html Exact Parity, NO High/Low Flip)
    // =========================================================================
    function renderNoticeWeather(root, data) {
        if (root && root.id === 'summary-homework-popup' && root.isConnected) {
            document.body.classList.add('summary-notice-open');
            syncSummaryOverlayLocks();
            if (!root._noticeCloseObs && typeof MutationObserver === 'function') {
                root._noticeCloseObs = new MutationObserver(() => {
                    if (!root.isConnected || !document.getElementById('summary-homework-popup')) {
                        if (root._summaryFlipTimer) {
                            clearTimeout(root._summaryFlipTimer);
                            root._summaryFlipTimer = 0;
                        }
                        if (root._summaryFlipTrack && root._summaryFlipOnIter) {
                            root._summaryFlipTrack.removeEventListener('animationiteration', root._summaryFlipOnIter);
                        }
                        root._summaryFlipTrack = null;
                        root._summaryFlipOnIter = null;
                        document.body.classList.remove('summary-notice-open');
                        syncSummaryOverlayLocks();
                        root._noticeCloseObs?.disconnect?.();
                    }
                });
                root._noticeCloseObs.observe(document.body, { childList: true });
            }
        }
        const box = root?.querySelector?.('[data-summary-live-weather]');
        if (!box) return;
        const w = data && typeof data === 'object' ? data : cachedWeather;
        if (w && w.locationKey === getLocationKey(themePrefs.location)) {
            cachedWeather = w;
        }
        if (root._summaryFlipTimer) {
            clearTimeout(root._summaryFlipTimer);
            root._summaryFlipTimer = 0;
        }
        if (root._summaryFlipTrack && root._summaryFlipOnIter) {
            root._summaryFlipTrack.removeEventListener('animationiteration', root._summaryFlipOnIter);
        }
        root._summaryFlipTrack = null;
        root._summaryFlipOnIter = null;

        const loc = sanitizeLocationObj(themePrefs.location);
        const key = getLocationKey(loc);
        const ok = Boolean(w && Number.isFinite(Number(w.temp)) && (!w.locationKey || w.locationKey === key));
        const info = ok ? describeWeatherAndFeeling(w) : { icon: '🌦️', label: 'Weather Live', feeling: '', feelsText: '' };
        const aqiMeta = classifyAqi(ok ? w.aqi : null, ok ? w.aqiMsg : '');
        const tempTxt = ok ? `${Math.round(Number(w.temp))}°C` : '--°C';
        const hiLoTxt = ok && Number.isFinite(Number(w.max)) && Number.isFinite(Number(w.min))
            ? `↑${Math.round(Number(w.max))}° ↓${Math.round(Number(w.min))}°`
            : '↑--° ↓--°';
        const feelsHtml = ok && info.feelsText
            ? `<span class="summary-live-feels-pill"><span class="rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(info.feelsText)}</span></span></span></span>`
            : `<span class="summary-live-feels-pill">${navigator.onLine ? 'Loading…' : 'Offline'}</span>`;

        // Build bottom flip metrics EXCLUDING High & Low Temp (already displayed on top-right row)
        const flipItems = [];
        if (ok) {
            const details = buildWeatherDetailMetrics(w, info);
            details.filter(m => m.key !== 'hilo').forEach(m => flipItems.push(m.flip));
            if (info.feeling) flipItems.splice(1, 0, `${info.feelingIcon || '🌡️'} ${info.feeling}`);
        } else {
            flipItems.push(navigator.onLine ? '💧 Loading weather…' : '📶 Offline');
        }
        const firstFlip = flipItems[0] || '';

        box.innerHTML =
            `<div class="summary-live-weather-row">` +
                `<div class="summary-live-weather-left">` +
                    `<span class="summary-live-weather-icon" aria-hidden="true">${info.icon}</span>` +
                    `<button type="button" class="summary-live-location" data-summary-pick-city title="Change location">📍 ${esc(loc.name)} ▾</button>` +
                    `<span class="summary-live-condition"><b class="summary-live-temp-pill">${tempTxt}</b>${feelsHtml}</span>` +
                `</div>` +
                `<span class="summary-live-highlow">${hiLoTxt}</span>` +
            `</div>` +
            `<div class="summary-live-metrics">` +
                `<span class="summary-live-aqi" style="${aqiMeta.vars}">${renderAqiBadgeInner(aqiMeta)}</span>` +
                `<div class="summary-live-flip-box">` +
                    `<span class="summary-live-flip-text rtl-mq-wrap" data-rtl-marquee data-summary-flip><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(firstFlip)}</span></span></span>` +
                `</div>` +
            `</div>`;

        const cityBtn = box.querySelector('[data-summary-pick-city]');
        cityBtn?.addEventListener('click', () => openLocationPicker());

        requestAnimationFrame(() => {
            if (!box.isConnected) return;
            syncRtlMarquee(box);
            const flipEl = box.querySelector('[data-summary-flip]');
            if (!flipEl || flipItems.length < 2) return;
            let idx = 0;
            const arm = () => {
                if (!flipEl.isConnected || !root.isConnected) return;
                if (root._summaryFlipTimer) { clearTimeout(root._summaryFlipTimer); root._summaryFlipTimer = 0; }
                if (root._summaryFlipTrack && root._summaryFlipOnIter) {
                    root._summaryFlipTrack.removeEventListener('animationiteration', root._summaryFlipOnIter);
                }
                root._summaryFlipTrack = null;
                root._summaryFlipOnIter = null;
                syncRtlMarquee(flipEl.parentElement || flipEl);
                const scrolling = flipEl.classList.contains('is-rtl-marquee');
                const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
                const step = () => {
                    if (!flipEl.isConnected || !root.isConnected || document.hidden) return;
                    idx = (idx + 1) % flipItems.length;
                    const itemNode = flipEl.querySelector('[data-rtl-item]');
                    if (itemNode) itemNode.textContent = String(flipItems[idx] || '');
                    arm();
                };
                if (scrolling && !reduced) {
                    const track = flipEl.querySelector('[data-rtl-track]');
                    if (track) {
                        const durMs = Math.max(2000, Math.round((parseFloat(track.style.getPropertyValue('--rtl-mq-dur')) || 6) * 1000));
                        let passes = 0;
                        const onIter = () => {
                            if (!flipEl.isConnected) return;
                            passes += 1;
                            if (passes >= 2) {
                                track.removeEventListener('animationiteration', onIter);
                                root._summaryFlipTrack = null;
                                root._summaryFlipOnIter = null;
                                step();
                            }
                        };
                        root._summaryFlipTrack = track;
                        root._summaryFlipOnIter = onIter;
                        track.addEventListener('animationiteration', onIter);
                        root._summaryFlipTimer = setTimeout(step, durMs * 2 + 1200);
                        return;
                    }
                }
                root._summaryFlipTimer = setTimeout(step, 2600);
            };
            arm();
        });
    }

    // =========================================================================
    // Bottom Dock Right-Side 3-Item Flipper (Clock, Temp+Feels+Msg, AQI+Num+Msg)
    // =========================================================================
    const BOTTOM_FLIP_INTERVAL_MS = 4000;
    const bottomFlipState = {
        idx: 0,
        timer: 0,
        raf: 0,
        gen: 0,
        startedAt: 0,
        clockTickTimer: 0,
        track: null,
        onIter: null,
        lastMinuteKey: ''
    };

    const clearBottomFlipTimers = () => {
        bottomFlipState.gen += 1;
        if (bottomFlipState.raf) {
            cancelAnimationFrame(bottomFlipState.raf);
            bottomFlipState.raf = 0;
        }
        if (bottomFlipState.timer) {
            clearTimeout(bottomFlipState.timer);
            bottomFlipState.timer = 0;
        }
        if (bottomFlipState.track && bottomFlipState.onIter) {
            bottomFlipState.track.removeEventListener('animationiteration', bottomFlipState.onIter);
        }
        bottomFlipState.track = null;
        bottomFlipState.onIter = null;
    };

    function renderBottomDockSlotContent(btn) {
        const idx = bottomFlipState.idx % 3;
        const locKey = getLocationKey(themePrefs.location);
        const w = cachedWeather && (!cachedWeather.locationKey || cachedWeather.locationKey === locKey)
            ? cachedWeather
            : null;
        const ok = Boolean(w && Number.isFinite(Number(w.temp)));

        if (idx === 0) {
            const c = getFormattedClockParts();
            bottomFlipState.lastMinuteKey = c.timeText + '|' + c.numDateDay;
            btn.innerHTML =
                `<div class="bdw-inner">` +
                    `<span class="rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>` +
                        `<span class="bdw-clock-time">${esc(c.timeText)}</span>` +
                        `<span class="bdw-clock-sep"> · </span>` +
                        `<span class="bdw-clock-date">${esc(c.numDateDay)}</span>` +
                    `</span></span></span>` +
                `</div>`;
            return;
        }

        if (idx === 1) {
            if (!ok) {
                btn.innerHTML =
                    `<div class="bdw-inner">` +
                        `<span class="bdw-temp-group"><b class="bdw-temp-pill">--°C</b><span class="bdw-feels-pill">Feels --°C</span></span>` +
                        `<span class="bdw-msg-wrap rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${navigator.onLine ? 'Loading…' : 'Offline'}</span></span></span>` +
                    `</div>`;
                return;
            }
            const info = describeWeatherAndFeeling(w);
            const feelMsg = info.feeling ? `${info.feelingIcon || '🌡️'} ${info.feeling}` : info.label;
            btn.innerHTML =
                `<div class="bdw-inner">` +
                    `<span class="bdw-temp-group"><b class="bdw-temp-pill">${Math.round(Number(w.temp))}°C</b><span class="bdw-feels-pill">${esc(info.feelsText)}</span></span>` +
                    `<span class="bdw-msg-wrap rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(feelMsg)}</span></span></span>` +
                `</div>`;
            return;
        }

        const aqiMeta = classifyAqi(ok ? w.aqi : null, ok ? w.aqiMsg : '');
        btn.innerHTML = `<div class="bdw-inner"><span class="bdw-aqi-group" style="${aqiMeta.vars}">${renderAqiBadgeInner(aqiMeta)}</span></div>`;
    }

    function updateBottomDockFlip(advance = false) {
        const btn = document.getElementById('bottom-dock-weather-flip');
        if (!btn || !btn.isConnected) {
            clearBottomFlipTimers();
            return;
        }
        const hadPendingCycle = Boolean(bottomFlipState.timer || bottomFlipState.raf);
        const prevStartedAt = bottomFlipState.startedAt;
        clearBottomFlipTimers();
        if (advance) {
            bottomFlipState.idx = (bottomFlipState.idx + 1) % 3;
            bottomFlipState.startedAt = performance.now();
        } else if (!hadPendingCycle || !prevStartedAt) {
            bottomFlipState.startedAt = performance.now();
        }
        const delayMs = advance || !hadPendingCycle || !prevStartedAt
            ? BOTTOM_FLIP_INTERVAL_MS
            : Math.max(800, BOTTOM_FLIP_INTERVAL_MS - Math.round(performance.now() - prevStartedAt));
        const myGen = bottomFlipState.gen;
        renderBottomDockSlotContent(btn);

        bottomFlipState.raf = requestAnimationFrame(() => {
            bottomFlipState.raf = 0;
            if (myGen !== bottomFlipState.gen || !btn.isConnected) return;
            syncRtlMarquee(btn);
            const mqEl = btn.querySelector('[data-rtl-marquee].is-rtl-marquee [data-rtl-track]');
            if (mqEl) {
                const dur = parseFloat(mqEl.style.getPropertyValue('--rtl-mq-dur')) || 3.9;
                mqEl.style.setProperty('--rtl-mq-dur', `${Math.max(3.9, Math.min(7.5, dur)).toFixed(2)}s`);
            }
            if (document.hidden) return;
            bottomFlipState.timer = setTimeout(() => {
                if (myGen !== bottomFlipState.gen || !btn.isConnected || document.hidden) return;
                updateBottomDockFlip(true);
            }, delayMs);
        });
    }

    const ensureClockTimers = () => {
        if (bottomFlipState.clockTickTimer) return;
        bottomFlipState.clockTickTimer = setInterval(() => {
            if (document.hidden) return;
            // Live update menu clock (with seconds) only when Settings menu is open
            const menu = document.getElementById('theme-switcher-menu');
            if (menu) {
                const { timeText, dateText } = getFormattedClockParts();
                const tEl = menu.querySelector('[data-tsm-clock-time]');
                const dEl = menu.querySelector('[data-tsm-clock-date]');
                if (tEl && tEl.textContent !== timeText) tEl.textContent = timeText;
                if (dEl && dEl.textContent !== dateText) dEl.textContent = dateText;
            }
            // Update bottom-dock clock with seconds when currently on slot 0
            if ((bottomFlipState.idx % 3) === 0) {
                const btn = document.getElementById('bottom-dock-weather-flip');
                if (btn) {
                    const c = getFormattedClockParts();
                    const key = c.timeText + '|' + c.numDateDay;
                    if (key !== bottomFlipState.lastMinuteKey) {
                        btn.querySelectorAll('.bdw-clock-time').forEach(node => { node.textContent = c.timeText; });
                        btn.querySelectorAll('.bdw-clock-date').forEach(node => { node.textContent = c.numDateDay; });
                        bottomFlipState.lastMinuteKey = key;
                    }
                }
            }
        }, 1000);
    };

    // =========================================================================
    // Settings Menu (#theme-switcher-menu) & Location Picker (#tracker-location-picker)
    // =========================================================================
    const syncSummaryOverlayLocks = () => {
        const hasDialog = Boolean(document.getElementById('theme-switcher-menu') || document.getElementById('tracker-location-picker'));
        const hasNotice = Boolean(document.getElementById('summary-homework-popup'));
        document.body.classList.toggle('summary-notice-open', hasNotice);
        document.body.classList.toggle('ui-modal-open', hasDialog);
        const ws = document.getElementById('summary-workspace');
        const lockBg = hasDialog || hasNotice;
        if (ws) {
            ws.classList.toggle('ui-bg-locked', lockBg);
            if ('inert' in ws) ws.inert = lockBg;
        }
        ['menu-btn', 'summary-search-toggle'].forEach(id => {
            const btn = document.getElementById(id);
            if (!btn) return;
            if ('inert' in btn) btn.inert = lockBg;
            btn.disabled = lockBg;
        });
        window.SharedJumpTop?.schedule?.();
    };

    const closeLocationPicker = () => {
        const picker = document.getElementById('tracker-location-picker');
        if (!picker) return;
        picker._cleanupSearch?.();
        picker._jumpTopRecord?.cleanup?.();
        picker.remove();
        syncSummaryOverlayLocks();
    };

    const applySelectedLocation = (loc, opts = {}) => {
        const next = sanitizeLocationObj(loc);
        if (!opts.skipRemember) rememberRecentLocation(next);
        const prevKey = getLocationKey(themePrefs.location);
        const nextKey = getLocationKey(next);
        themePrefs.location = next;
        savePrefs();
        if (prevKey !== nextKey) {
            cachedWeather = null;
            lastWeatherFetchAt = 0;
            try { localStorage.removeItem(WEATHER_CACHE_KEY); } catch {}
        }
        if (!opts.keepOpen) closeLocationPicker();
        refreshAllWeatherViews();
        fetchWeather(true);
    };

    const openLocationPicker = () => {
        if (document.getElementById('tracker-location-picker')) return;
        try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
        document.body.insertAdjacentHTML('beforeend', `
            <div id="tracker-location-picker" role="dialog" aria-modal="true" data-ui-overlay="true" aria-label="Search Your Location">
                <section class="tlp-card">
                    <header class="tlp-head">
                        <div class="tlp-title">${SVG.pin}<span>Search Your Location</span></div>
                        <div class="tlp-actions">
                            <button type="button" data-tlp-reset class="tsm-btn-reset" title="Reset to default location" aria-label="Reset to default location">Reset</button>
                            <button type="button" data-tlp-close class="tsm-btn-close" aria-label="Close">×</button>
                        </div>
                    </header>
                    <div class="tlp-search-wrap">
                        ${SVG.search}
                        <input id="tlp-search-input" class="tlp-search" type="search" placeholder="Type any Locality / City / State / country" autocomplete="off" autocorrect="off" spellcheck="false">
                    </div>
                    <div class="tlp-subhead-row">
                        <div class="tlp-subhead" data-tlp-subhead>Current &amp; Recent Locations</div>
                        <div class="tlp-subhead-actions">
                            <button type="button" data-tlp-gps class="tlp-gps-btn" title="Suggest nearby localities from GPS" aria-label="Suggest nearby localities from GPS">↻ GPS</button>
                            <button type="button" data-tlp-clear-recent class="tlp-clear-btn" aria-label="Clear saved recent locations" hidden>Clear</button>
                        </div>
                    </div>
                    <div class="tlp-list" data-tlp-list></div>
                </section>
            </div>
        `);
        const picker = document.getElementById('tracker-location-picker');
        const input = picker.querySelector('#tlp-search-input');
        const listEl = picker.querySelector('[data-tlp-list]');
        const subEl = picker.querySelector('[data-tlp-subhead]');
        const gpsBtn = picker.querySelector('[data-tlp-gps]');
        const clearRecentBtn = picker.querySelector('[data-tlp-clear-recent]');
        const geo = window.SharedLocationGeo;
        let nearbyItems = geo?.readCachedNearby?.()?.items || [];

        const syncClearBtn = () => {
            if (!clearRecentBtn) return;
            const qLen = (input?.value || '').trim().length;
            clearRecentBtn.hidden = qLen >= 2 || !hasClearableRecents(themePrefs.location);
        };
        picker._jumpTopRecord = window.SharedJumpTop?.mount?.({
            scroller: listEl,
            getScroller: () => listEl,
            host: picker,
            threshold: 24,
            bottom: 'calc(18px + env(safe-area-inset-bottom))',
            color: '#38bdf8',
            label: 'Back to top of locations'
        }) || null;
        if (picker._jumpTopRecord?.button) {
            picker._jumpTopRecord.button.style.setProperty('z-index', '2147483640', 'important');
        }
        syncSummaryOverlayLocks();
        let currentItems = [];
        let searchTimer = 0;
        let activeCtrl = null;
        picker._cleanupSearch = () => {
            if (searchTimer) { clearTimeout(searchTimer); searchTimer = 0; }
            if (activeCtrl) { try { activeCtrl.abort(); } catch {} activeCtrl = null; }
        };

        const formatLocRegion = item => geo?.formatItemRegion
            ? geo.formatItemRegion(item)
            : [item.state, item.country].filter(Boolean).join(', ');

        const getMergedDefaultRows = () => {
            const recents = readRecentLocations(themePrefs.location);
            if (!nearbyItems.length) return { items: recents, nearbyCount: 0 };
            const rows = [...nearbyItems];
            recents.forEach(r => {
                const rKey = getLocationKey(r);
                const rName = String(r.name || '').toLowerCase();
                if (!rows.some(n => getLocationKey(n) === rKey && String(n.name || '').toLowerCase() === rName)) {
                    rows.push(r);
                }
            });
            return { items: rows, nearbyCount: nearbyItems.length };
        };

        const renderRows = (items, nearbyCount = 0) => {
            currentItems = items;
            const activeKey = getLocationKey(themePrefs.location);
            const activeName = String(themePrefs.location?.name || '').toLowerCase();
            syncClearBtn();
            if (!items.length) {
                listEl.innerHTML = `<div class="tlp-empty">${navigator.onLine ? 'No matching locality, city, state or country found.' : 'Offline · Reconnect to search worldwide locations.'}</div>`;
                picker._jumpTopRecord?.update?.();
                window.SharedJumpTop?.schedule?.();
                return;
            }
            const html = [];
            items.forEach((item, idx) => {
                if (nearbyCount > 0 && idx === 0) html.push('<div class="tlp-sec-tag">Nearby Your Location</div>');
                if (nearbyCount > 0 && idx === nearbyCount) html.push('<div class="tlp-sec-tag">Saved &amp; Recent Locations</div>');
                const isCur = getLocationKey(item) === activeKey && String(item.name || '').toLowerCase() === activeName;
                const region = formatLocRegion(item);
                const badges = [];
                if (item.isCurrentGps) badges.push('<span class="tlp-pill-gps">You</span>');
                if (typeof item.distKm === 'number' && Number.isFinite(item.distKm)) {
                    badges.push(`<span class="tlp-pill-meta">${item.distKm < 0.2 ? 'Here' : `${item.distKm.toFixed(1)} km`}</span>`);
                }
                html.push(`<button type="button" class="tlp-item${isCur ? ' is-active' : ''}" data-tlp-idx="${idx}"><div class="tlp-item-main"><div class="tlp-item-headrow"><span class="tlp-item-city">${esc(item.name)}</span>${badges.join('')}</div>${region ? `<span class="tlp-item-region">${esc(region)}</span>` : ''}</div>${isCur ? `<span class="tlp-item-check" aria-hidden="true">${SVG.check}</span>` : ''}</button>`);
            });
            listEl.innerHTML = html.join('');
            picker._jumpTopRecord?.update?.();
            window.SharedJumpTop?.schedule?.();
        };

        const renderDefaultView = () => {
            const merged = getMergedDefaultRows();
            renderRows(merged.items, merged.nearbyCount);
        };

        const triggerNearbyDetect = (force = false) => {
            if (!geo?.detectNearby) return;
            if (gpsBtn) gpsBtn.classList.add('is-busy');
            if (subEl && (force || !nearbyItems.length) && !(input?.value || '').trim()) {
                subEl.textContent = 'Detecting nearby localities…';
            }
            geo.detectNearby({ force, allowPrompt: true }).then(res => {
                if (gpsBtn) gpsBtn.classList.remove('is-busy');
                if (!picker.isConnected) return;
                if (res && res.status === 'ok' && Array.isArray(res.items) && res.items.length) {
                    nearbyItems = res.items;
                    if ((input?.value || '').trim().length < 2) {
                        if (subEl) subEl.textContent = 'Nearby & Recent Locations · Select One';
                        renderDefaultView();
                    }
                } else if ((input?.value || '').trim().length < 2 && subEl) {
                    subEl.textContent = res?.status === 'denied'
                        ? 'Location Blocked · Type to Search Anywhere'
                        : 'Current & Recent Locations · Type to Search Anywhere';
                }
            });
        };

        renderDefaultView();
        if (subEl) subEl.textContent = nearbyItems.length ? 'Nearby & Recent Locations · Select One' : 'Current & Recent Locations · Type to Search Anywhere';
        triggerNearbyDetect(false);

        const runSearch = query => {
            const q = String(query || '').trim();
            const ql = q.toLowerCase();
            const pool = getMergedDefaultRows().items;
            const localMatches = q
                ? pool.filter(it => `${it.name} ${it.state} ${it.country} ${it.postcode || ''}`.toLowerCase().includes(ql))
                : pool;
            if (q.length < 2) {
                if (subEl) subEl.textContent = q ? 'Matching Local & Recent' : (nearbyItems.length ? 'Nearby & Recent Locations · Select One' : 'Current & Recent Locations · Type to Search Anywhere');
                if (q) renderRows(localMatches, 0);
                else renderDefaultView();
                return;
            }
            if (!navigator.onLine) {
                if (subEl) subEl.textContent = 'Offline · Saved Locations Only';
                renderRows(localMatches, 0);
                return;
            }
            if (subEl) subEl.textContent = `Searching "${q}"…`;
            if (localMatches.length) renderRows(localMatches, 0);
            if (activeCtrl) activeCtrl.abort();
            activeCtrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timeoutId = activeCtrl ? setTimeout(() => activeCtrl.abort(), 5500) : 0;
            const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=en&format=json`;
            const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=12&lang=en`;
            Promise.allSettled([
                fetch(omUrl, { cache: 'no-store', signal: activeCtrl?.signal }).then(r => r.ok ? r.json() : null),
                fetch(photonUrl, { cache: 'no-store', signal: activeCtrl?.signal }).then(r => r.ok ? r.json() : null)
            ])
                .then(([omRes, phRes]) => {
                    if (!picker.isConnected || input.value.trim() !== q) return;
                    const seen = new Set();
                    const merged = [];
                    const pushLoc = raw => {
                        const clean = sanitizeLocationObj(raw);
                        const k = `${clean.name.toLowerCase()}|${getLocationKey(clean)}`;
                        if (seen.has(k)) return;
                        seen.add(k);
                        merged.push(clean);
                    };
                    const omData = omRes.status === 'fulfilled' ? omRes.value : null;
                    const phData = phRes.status === 'fulfilled' ? phRes.value : null;
                    const phFeatures = Array.isArray(phData?.features) ? phData.features : [];
                    const placeFirst = phFeatures.filter(f => ['place', 'boundary', 'highway', 'landuse'].includes(f?.properties?.osm_key));
                    const phOrdered = placeFirst.length ? [...placeFirst, ...phFeatures.filter(f => !placeFirst.includes(f))] : phFeatures;
                    phOrdered.forEach(feat => {
                        const p = feat?.properties || {};
                        const coords = feat?.geometry?.coordinates;
                        if (!Array.isArray(coords) || coords.length < 2) return;
                        const rawName = p.name || p.locality || p.district || p.city || p.state || p.country || '';
                        if (!rawName) return;
                        const parentCity = p.city && p.city !== rawName ? p.city : (p.county && p.county !== rawName ? p.county : '');
                        const stateJoin = [parentCity, p.state].filter(Boolean).join(', ');
                        pushLoc({
                            name: rawName,
                            state: stateJoin,
                            country: p.country || '',
                            postcode: p.postcode || '',
                            lat: Number(coords[1]),
                            lon: Number(coords[0])
                        });
                    });
                    (Array.isArray(omData?.results) ? omData.results : []).forEach(raw => pushLoc({
                        name: raw.name,
                        state: raw.admin1 || raw.state || '',
                        country: raw.country || '',
                        postcode: Array.isArray(raw.postcodes) && raw.postcodes[0] ? String(raw.postcodes[0]) : '',
                        lat: raw.latitude ?? raw.lat,
                        lon: raw.longitude ?? raw.lon
                    }));
                    localMatches.forEach(pushLoc);
                    if (subEl) subEl.textContent = merged.length ? `Live Results for "${q}"` : 'No Locations Found';
                    renderRows(merged, 0);
                })
                .catch(() => {
                    if (!picker.isConnected || input.value.trim() !== q) return;
                    if (subEl) subEl.textContent = localMatches.length ? 'Recent Locations' : 'Search Unavailable Offline';
                    renderRows(localMatches, 0);
                })
                .finally(() => { if (timeoutId) clearTimeout(timeoutId); });
        };

        input?.addEventListener('input', () => {
            if (searchTimer) clearTimeout(searchTimer);
            const q = input.value;
            searchTimer = setTimeout(() => runSearch(q), 240);
        });

        picker.addEventListener('click', event => {
            if (event.target === picker || event.target.closest('[data-tlp-close]')) {
                closeLocationPicker();
                return;
            }
            if (event.target.closest('[data-tlp-gps]')) {
                if (activeCtrl) activeCtrl.abort();
                if (searchTimer) clearTimeout(searchTimer);
                if (input) input.value = '';
                listEl.scrollTop = 0;
                triggerNearbyDetect(true);
                return;
            }
            if (event.target.closest('[data-tlp-reset]')) {
                if (activeCtrl) activeCtrl.abort();
                if (searchTimer) clearTimeout(searchTimer);
                if (input) input.value = '';
                listEl.scrollTop = 0;
                geo?.setLocMode?.('reset');
                applySelectedLocation({ ...DEFAULT_LOCATION }, { skipRemember: true, keepOpen: true });
                if (subEl) subEl.textContent = 'Default Location Active · Type to Search Anywhere';
                renderDefaultView();
                return;
            }
            if (event.target.closest('[data-tlp-clear-recent]')) {
                clearRecentLocations();
                if (activeCtrl) activeCtrl.abort();
                if (searchTimer) clearTimeout(searchTimer);
                if (input) input.value = '';
                listEl.scrollTop = 0;
                if (subEl) subEl.textContent = nearbyItems.length ? 'Nearby & Recent Locations · Select One' : 'Current & Recent Locations · Type to Search Anywhere';
                renderDefaultView();
                return;
            }
            const itemBtn = event.target.closest('[data-tlp-idx]');
            if (itemBtn) {
                const item = currentItems[Number(itemBtn.dataset.tlpIdx)];
                if (item) {
                    geo?.setLocMode?.(item.isGps ? 'gps' : 'manual');
                    applySelectedLocation(item);
                }
            }
        });
    };

    const renderFilterChips = selectedId => COLOR_FILTERS.map(f =>
        `<button type="button" class="tsm-chip${selectedId === f.id ? ' is-active' : ''}" data-tsm-filter-id="${f.id}"><span class="tsm-chip-dot" style="background:${f.dot}" aria-hidden="true"></span><span>${f.label}</span></button>`
    ).join('');

    const updateMenuWeatherCard = menu => {
        const box = menu?.querySelector('[data-tsm-weather]');
        if (!box) return;
        const loc = sanitizeLocationObj(themePrefs.location);
        const key = getLocationKey(loc);
        const regionTxt = [loc.state, loc.country].filter(Boolean).join(', ');
        const locBtnHtml = `<button type="button" class="tsm-loc-btn" data-open-location-picker aria-label="Change city, state or country"><span>📍 ${esc(loc.name)}${regionTxt ? `, ${esc(regionTxt)}` : ''} ▾</span></button>`;
        const w = cachedWeather && (!cachedWeather.locationKey || cachedWeather.locationKey === key) ? cachedWeather : null;
        if (!w || !Number.isFinite(Number(w.temp))) {
            box.innerHTML = `<div class="tsm-w-top"><div class="tsm-w-anim"><span class="tsm-w-glyph">🌦️</span></div><div class="tsm-w-meta">${locBtnHtml}<div class="tsm-w-temp">--°C</div><div class="tsm-w-desc">${navigator.onLine ? 'Loading live weather…' : 'Offline · Waiting for network'}</div></div><button type="button" data-tsm-weather-refresh class="tsm-w-refresh" aria-label="Refresh weather">${SVG.refresh}</button></div>`;
            return;
        }
        const info = describeWeatherAndFeeling(w);
        const aqiMeta = classifyAqi(w.aqi, w.aqiMsg);
        const details = buildWeatherDetailMetrics(w, info);
        const cardsHtml = [];
        if (info.feeling) {
            cardsHtml.push(`<div class="tsm-w-item"><span class="tsm-w-item-label">Feeling</span><span class="tsm-w-item-val">${info.feelingIcon || '🌡️'} ${esc(info.feeling)}</span></div>`);
        }
        details.forEach(item => {
            cardsHtml.push(`<div class="tsm-w-item"><span class="tsm-w-item-label">${esc(item.label)}</span><span class="tsm-w-item-val">${esc(item.card)}</span></div>`);
        });
        const pm25Txt = typeof w.pm25 === 'number' && Number.isFinite(w.pm25) ? `PM2.5 ${w.pm25.toFixed(1)} µg/m³` : '';
        box.innerHTML =
            `<div class="tsm-w-top"><div class="tsm-w-anim"><span class="tsm-w-glyph">${info.icon}</span></div><div class="tsm-w-meta">${locBtnHtml}<div class="tsm-w-temp"><span class="tsm-temp-group"><span class="tsm-temp-pill">${Math.round(Number(w.temp))}°C</span>${info.feelsText ? `<span class="tsm-feels-pill"><span class="rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(info.feelsText)}</span></span></span></span>` : ''}</span></div></div><button type="button" data-tsm-weather-refresh class="tsm-w-refresh" aria-label="Refresh weather">${SVG.refresh}</button></div>` +
            `<div class="tsm-w-grid">${cardsHtml.join('')}</div>` +
            `<span class="tsm-aqi-pill" style="${aqiMeta.vars}">${renderAqiBadgeInner(aqiMeta, pm25Txt)}</span>`;
        requestAnimationFrame(() => syncRtlMarquee(box));
    };

    function refreshAllWeatherViews() {
        const menu = document.getElementById('theme-switcher-menu');
        if (menu) updateMenuWeatherCard(menu);
        const notice = document.getElementById('summary-homework-popup');
        if (notice) renderNoticeWeather(notice, cachedWeather);
        updateBottomDockFlip(false);
    }

    function updateThemeControlsInMenu() {
        const menu = document.getElementById('theme-switcher-menu');
        if (!menu) return;
        const isDay = document.body.classList.contains('day-theme');
        menu.querySelectorAll('.theme-switch__checkbox').forEach(cb => {
            cb.checked = !isDay;
        });
        const curB = normalizeBrightnessVal(themePrefs.brightness);
        const autoPill = menu.querySelector('[data-tsm-auto-toggle]');
        if (autoPill) {
            autoPill.classList.toggle('is-on', themePrefs.autoNightEnabled);
            autoPill.textContent = themePrefs.autoNightEnabled ? 'ON' : 'OFF';
        }
        const sIn = menu.querySelector('[data-tsm-night-start]');
        const eIn = menu.querySelector('[data-tsm-night-end]');
        if (sIn && sIn.value !== themePrefs.nightStart) sIn.value = themePrefs.nightStart;
        if (eIn && eIn.value !== themePrefs.nightEnd) eIn.value = themePrefs.nightEnd;
        const bRange = menu.querySelector('[data-tsm-brightness]');
        const bVal = menu.querySelector('[data-tsm-bval]');
        const bReset = menu.querySelector('[data-tsm-brightness-reset]');
        if (bRange) bRange.value = curB.toFixed(2);
        if (bVal) bVal.textContent = `${curB.toFixed(2)}%`;
        if (bReset) bReset.classList.toggle('is-default', Math.abs(curB - 100) < 0.005);
        menu.querySelectorAll('[data-tsm-timefmt]').forEach(btn => {
            btn.classList.toggle('is-active', btn.dataset.tsmTimefmt === themePrefs.timeFormat);
        });
        const grp = menu.querySelector('[data-tsm-filter-group]');
        if (grp) grp.innerHTML = renderFilterChips(themePrefs.colorFilter);
        updateMenuWeatherCard(menu);
    }

    const closeThemeSwitcherMenu = () => {
        const menu = document.getElementById('theme-switcher-menu');
        menu?._jumpTopRecord?.cleanup?.();
        menu?.remove();
        syncSummaryOverlayLocks();
        syncDaySwitchBirds(document.body.classList.contains('day-theme'));
    };

    const openThemeSwitcherMenu = () => {
        if (document.getElementById('theme-switcher-menu')) return;
        try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
        let isAdmin = false;
        let acctName = 'Student';
        let canLogout = false;
        try {
            const token = localStorage.getItem('admin_token') || '';
            const student = localStorage.getItem('tracker_student_name') || '';
            isAdmin = Boolean(token);
            acctName = isAdmin ? 'Admin' : (student || 'Student');
            canLogout = Boolean(token || student);
        } catch {}
        const isDay = document.body.classList.contains('day-theme');
        const curB = normalizeBrightnessVal(themePrefs.brightness);
        const { timeText, dateText } = getFormattedClockParts();
        document.body.insertAdjacentHTML('beforeend', `
            <div id="theme-switcher-menu" role="dialog" aria-modal="true" aria-label="Display settings">
                <section class="tsm-card">
                    <header class="tsm-header">
                        <div class="tsm-user-group">
                            <span class="tsm-user-pill${isAdmin ? ' is-admin' : ''}" title="${esc(acctName)}">${isAdmin ? SVG.shield : SVG.user}<span style="overflow:hidden;text-overflow:ellipsis">${esc(acctName)}</span></span>
                            ${canLogout ? `<button type="button" data-tsm-logout class="tsm-logout-btn${isAdmin ? ' is-admin' : ''}" title="${esc(acctName)} · Logout" aria-label="Logout">${SVG.logout}</button>` : ''}
                        </div>
                        <div class="tsm-actions">
                            <div class="tsm-switch-slot">
                                <button type="button" data-tsm-theme-toggle class="keycap ts-keycap-switch ts-keycap-switch--menu" aria-label="Toggle Day or Night mode">
                                    <span class="letter">${buildThemeSwitchMarkup(!isDay)}</span>
                                </button>
                            </div>
                            <button type="button" data-tsm-reset class="tsm-btn-reset">Reset</button>
                            <button type="button" data-tsm-close class="tsm-btn-close" aria-label="Close">×</button>
                        </div>
                    </header>
                    <div class="tsm-section">
                        <div class="tsm-clock-bar">
                            <div class="tsm-clock-copy">
                                <span class="tsm-clock-time" data-tsm-clock-time>${esc(timeText)}</span>
                                <span class="tsm-clock-date" data-tsm-clock-date>${esc(dateText)}</span>
                            </div>
                            <div class="tsm-fmt-switch" role="group" aria-label="Time format">
                                <button type="button" class="tsm-fmt-btn${themePrefs.timeFormat === '12' ? ' is-active' : ''}" data-tsm-timefmt="12">12H</button>
                                <button type="button" class="tsm-fmt-btn${themePrefs.timeFormat === '24' ? ' is-active' : ''}" data-tsm-timefmt="24">24H</button>
                            </div>
                        </div>
                    </div>
                    <div class="tsm-section">
                        <div class="tsm-row-head">
                            <div>
                                <span class="tsm-label">${SVG.clock}<span>Auto Night Mode Timer</span></span>
                                <span class="tsm-sub">Default: 6:00 PM to 6:00 AM</span>
                            </div>
                            <button type="button" data-tsm-auto-toggle class="tsm-pill-toggle${themePrefs.autoNightEnabled ? ' is-on' : ''}">${themePrefs.autoNightEnabled ? 'ON' : 'OFF'}</button>
                        </div>
                        <div class="tsm-time-grid">
                            <label class="tsm-time-field"><span>Night ON</span><input type="time" data-tsm-night-start value="${esc(themePrefs.nightStart)}"></label>
                            <label class="tsm-time-field"><span>Night OFF</span><input type="time" data-tsm-night-end value="${esc(themePrefs.nightEnd)}"></label>
                        </div>
                    </div>
                    <div class="tsm-section">
                        <div class="tsm-slider-row">
                            <div class="tsm-row-head">
                                <span class="tsm-label">${SVG.sun}<span>Brightness</span></span>
                                <span class="tsm-b-controls">
                                    <button type="button" data-tsm-brightness-reset class="tsm-b-reset${Math.abs(curB - 100) < 0.005 ? ' is-default' : ''}" title="Reset brightness to 100%" aria-label="Reset brightness to 100%">${SVG.reset}<span>Reset</span></button>
                                    <span class="tsm-bval-badge" data-tsm-bval>${curB.toFixed(2)}%</span>
                                </span>
                            </div>
                            <input type="range" min="30" max="125" step="0.01" value="${curB.toFixed(2)}" data-tsm-brightness class="tsm-slider" aria-label="Brightness">
                        </div>
                    </div>
                    <div class="tsm-section">
                        <span class="tsm-label">${SVG.palette}<span>Colour Filter</span></span>
                        <div class="tsm-chips" data-tsm-filter-group>${renderFilterChips(themePrefs.colorFilter)}</div>
                    </div>
                    <div class="tsm-section">
                        <div class="tsm-weather-card" data-tsm-weather></div>
                    </div>
                </section>
            </div>
        `);

        const menu = document.getElementById('theme-switcher-menu');
        const menuCard = menu?.querySelector('.tsm-card');
        if (menuCard) {
            menu._jumpTopRecord = window.SharedJumpTop?.mount?.({
                scroller: menuCard,
                host: menu,
                threshold: 24,
                bottom: 'calc(18px + env(safe-area-inset-bottom))',
                color: '#38bdf8',
                label: 'Back to top of settings'
            }) || null;
        }
        syncSummaryOverlayLocks();
        updateMenuWeatherCard(menu);
        fetchWeather(false);
        syncDaySwitchBirds(isDay);

        const applyBrightnessUi = nextVal => {
            const normalized = normalizeBrightnessVal(nextVal);
            themePrefs.brightness = normalized;
            const badge = menu.querySelector('[data-tsm-bval]');
            const range = menu.querySelector('[data-tsm-brightness]');
            const rBtn = menu.querySelector('[data-tsm-brightness-reset]');
            if (badge) badge.textContent = `${normalized.toFixed(2)}%`;
            if (range && Number(range.value) !== normalized) range.value = normalized.toFixed(2);
            if (rBtn) rBtn.classList.toggle('is-default', Math.abs(normalized - 100) < 0.005);
            syncBrightnessOverlayOnly(normalized);
        };

        menu.addEventListener('click', async event => {
            if (event.target.closest('[data-open-location-picker]')) {
                event.preventDefault();
                event.stopPropagation();
                openLocationPicker();
                return;
            }
            if (event.target === menu || event.target.closest('[data-tsm-close]')) {
                closeThemeSwitcherMenu();
                return;
            }
            if (event.target.closest('[data-tsm-logout]')) {
                let token = '';
                let student = '';
                try {
                    token = localStorage.getItem('admin_token') || '';
                    student = localStorage.getItem('tracker_student_name') || '';
                } catch {}
                if (!token && !student) return;
                if (!confirm(token ? 'Logout Admin session?' : 'Logout? Your session will be closed.')) return;
                if (token) {
                    try {
                        await fetch('https://ankits-cloud.minaserver8457.workers.dev/?action=admin_logout', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                            body: JSON.stringify({ token }),
                            cache: 'no-store',
                            keepalive: true
                        });
                    } catch {}
                    try { localStorage.removeItem('admin_token'); } catch {}
                } else {
                    try {
                        localStorage.removeItem('tracker_student_name');
                        localStorage.removeItem('tracker_login_at');
                    } catch {}
                }
                closeThemeSwitcherMenu();
                location.href = 'index.html';
                return;
            }
            const modeBtn = event.target.closest('[data-tsm-theme-toggle]');
            if (modeBtn) {
                const wantDay = !getCurrentTargetDay();
                applyThemeState(wantDay, { recordManual: true, showToast: true, animate: true });
                return;
            }
            if (event.target.closest('[data-tsm-brightness-reset]')) {
                applyBrightnessUi(100);
                savePrefs();
                return;
            }
            const fmtBtn = event.target.closest('[data-tsm-timefmt]');
            if (fmtBtn) {
                themePrefs.timeFormat = fmtBtn.dataset.tsmTimefmt === '24' ? '24' : '12';
                savePrefs();
                updateThemeControlsInMenu();
                updateBottomDockFlip(false);
                const c = getFormattedClockParts();
                const tNode = menu.querySelector('[data-tsm-clock-time]');
                const dNode = menu.querySelector('[data-tsm-clock-date]');
                if (tNode) tNode.textContent = c.timeText;
                if (dNode) dNode.textContent = c.dateText;
                return;
            }
            const autoBtn = event.target.closest('[data-tsm-auto-toggle]');
            if (autoBtn) {
                themePrefs.autoNightEnabled = !themePrefs.autoNightEnabled;
                themePrefs.manualWindow = '';
                themePrefs.manualMode = '';
                savePrefs();
                autoBtn.classList.toggle('is-on', themePrefs.autoNightEnabled);
                autoBtn.textContent = themePrefs.autoNightEnabled ? 'ON' : 'OFF';
                if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(true);
                return;
            }
            const chip = event.target.closest('[data-tsm-filter-id]');
            if (chip) {
                themePrefs.colorFilter = chip.dataset.tsmFilterId;
                savePrefs();
                const grp = menu.querySelector('[data-tsm-filter-group]');
                if (grp) grp.innerHTML = renderFilterChips(themePrefs.colorFilter);
                syncThemeVisualAdjustments();
                return;
            }
            const refBtn = event.target.closest('[data-tsm-weather-refresh]');
            if (refBtn) {
                refBtn.classList.add('is-spinning');
                fetchWeather(true).finally(() => refBtn.classList.remove('is-spinning'));
                return;
            }
            if (event.target.closest('[data-tsm-reset]')) {
                const prevLocKey = getLocationKey(themePrefs.location);
                window.SharedLocationGeo?.setLocMode?.('reset');
                themePrefs = { ...DEFAULT_PREFS, location: { ...DEFAULT_LOCATION } };
                savePrefs();
                if (prevLocKey !== getLocationKey(DEFAULT_LOCATION)) {
                    cachedWeather = null;
                    lastWeatherFetchAt = 0;
                    try { localStorage.removeItem(WEATHER_CACHE_KEY); } catch {}
                    fetchWeather(true);
                }
                syncThemeVisualAdjustments();
                evaluateAutoNightSchedule(true);
                updateThemeControlsInMenu();
                updateBottomDockFlip(false);
                const c = getFormattedClockParts();
                const tNode = menu.querySelector('[data-tsm-clock-time]');
                const dNode = menu.querySelector('[data-tsm-clock-date]');
                if (tNode) tNode.textContent = c.timeText;
                if (dNode) dNode.textContent = c.dateText;
            }
        });

        let brightnessSaveTimer = 0;
        menu.addEventListener('input', event => {
            const t = event.target;
            if (!(t instanceof HTMLInputElement)) return;
            if (t.hasAttribute('data-tsm-brightness')) {
                applyBrightnessUi(t.value);
                clearTimeout(brightnessSaveTimer);
                brightnessSaveTimer = setTimeout(savePrefs, 180);
            } else if (t.hasAttribute('data-tsm-night-start')) {
                if (parseMinutes(t.value) !== null) {
                    themePrefs.nightStart = t.value;
                    themePrefs.manualWindow = '';
                    savePrefs();
                    if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(true);
                }
            } else if (t.hasAttribute('data-tsm-night-end')) {
                if (parseMinutes(t.value) !== null) {
                    themePrefs.nightEnd = t.value;
                    themePrefs.manualWindow = '';
                    savePrefs();
                    if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(true);
                }
            }
        });

        menu.addEventListener('change', event => {
            const t = event.target;
            if (t instanceof HTMLInputElement && t.hasAttribute('data-tsm-brightness')) {
                clearTimeout(brightnessSaveTimer);
                applyBrightnessUi(t.value);
                savePrefs();
            }
        });
    };

    // =========================================================================
    // Cross-Tab Sync Listener & Initialization
    // =========================================================================
    const syncFromSharedStorage = () => {
        if (themeCommitTimer) { clearTimeout(themeCommitTimer); themeCommitTimer = 0; }
        if (themePostTimer) { clearTimeout(themePostTimer); themePostTimer = 0; }
        pendingTargetDay = null;
        const prevLocKey = getLocationKey(themePrefs.location);
        themePrefs = loadPrefs();
        const nextLocKey = getLocationKey(themePrefs.location);
        try {
            const cached = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
            if (
                cached &&
                cached.locationKey === nextLocKey &&
                (!cachedWeather || cachedWeather.locationKey !== nextLocKey || (cached.fetchedAt || 0) > (cachedWeather.fetchedAt || 0))
            ) {
                cachedWeather = cached;
                lastWeatherFetchAt = cached.fetchedAt || 0;
            } else if (prevLocKey !== nextLocKey) {
                cachedWeather = null;
                lastWeatherFetchAt = 0;
            }
        } catch {}

        const desiredDay = getSavedDayMode();
        if (document.body.classList.contains('day-theme') !== desiredDay) {
            document.body.classList.toggle('day-theme', desiredDay);
            document.documentElement.classList.toggle('day-theme-active', desiredDay);
            document.documentElement.dataset.colorMode = desiredDay ? 'day' : 'night';
        }
        upgradeHeaderThemeButton(desiredDay);
        syncThemeVisualAdjustments(desiredDay);
        syncDaySwitchBirds(desiredDay);
        updateThemeControlsInMenu();
        refreshAllWeatherViews();
        if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(false);
        if (prevLocKey !== nextLocKey) fetchWeather(true);
    };

    const bindThemeButtonHold = () => {
        let holdTimer = 0;
        let holdStartX = 0;
        let holdStartY = 0;
        let holdActiveBtn = null;
        let suppressClickUntil = 0;

        const cancelHold = () => {
            if (holdTimer) {
                clearTimeout(holdTimer);
                holdTimer = 0;
            }
            if (holdActiveBtn) {
                holdActiveBtn.style.transform = '';
                holdActiveBtn = null;
            }
        };

        document.addEventListener('pointerdown', e => {
            const btn = e.target?.closest?.('#theme-btn');
            if (!btn || (typeof e.button === 'number' && e.button !== 0)) return;
            cancelHold();
            holdActiveBtn = btn;
            holdStartX = e.clientX || 0;
            holdStartY = e.clientY || 0;
            btn.style.transform = 'scale(0.92)';
            holdTimer = setTimeout(() => {
                holdTimer = 0;
                if (!holdActiveBtn || !holdActiveBtn.isConnected) return;
                holdActiveBtn.style.transform = '';
                holdActiveBtn.dataset.holdTriggeredUntil = String(Date.now() + 900);
                holdActiveBtn = null;
                suppressClickUntil = Date.now() + 900;
                try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
                openThemeSwitcherMenu();
            }, 460);
        }, { capture: true, passive: true });

        document.addEventListener('pointermove', e => {
            if (!holdActiveBtn) return;
            if (Math.hypot((e.clientX || 0) - holdStartX, (e.clientY || 0) - holdStartY) > 10) {
                cancelHold();
            }
        }, { capture: true, passive: true });

        ['pointerup', 'pointercancel'].forEach(ev =>
            document.addEventListener(ev, cancelHold, { capture: true, passive: true })
        );

        window.addEventListener('click', e => {
            const btn = e.target?.closest?.('#theme-btn');
            if (!btn) return;
            const until = Math.max(suppressClickUntil, Number(btn.dataset.holdTriggeredUntil || 0));
            if (Date.now() < until) {
                e.preventDefault();
                e.stopImmediatePropagation();
                e.stopPropagation();
                suppressClickUntil = 0;
                delete btn.dataset.holdTriggeredUntil;
            }
        }, { capture: true });

        window.addEventListener('contextmenu', e => {
            if (e.target?.closest?.('#theme-btn')) {
                e.preventDefault();
            }
        }, { capture: true });
    };

    const syncDockHeightVar = () => {
        const dock = document.getElementById('bottom-nav-dock');
        if (dock && dock.offsetHeight > 0) {
            document.documentElement.style.setProperty('--summary-dock-h', `${dock.offsetHeight}px`);
        }
    };

    const boot = () => {
        injectStyles();
        syncDockHeightVar();
        const initialDay = getSavedDayMode();
        document.body.classList.toggle('day-theme', initialDay);
        document.documentElement.classList.toggle('day-theme-active', initialDay);
        document.documentElement.dataset.colorMode = initialDay ? 'day' : 'night';
        upgradeHeaderThemeButton(initialDay);
        syncPageStateTheme(initialDay);
        syncThemeVisualAdjustments(initialDay);
        syncDaySwitchBirds(initialDay);
        evaluateAutoNightSchedule(false);
        bindThemeButtonHold();

        const dockBtn = document.getElementById('bottom-dock-weather-flip');
        dockBtn?.addEventListener('click', () => openThemeSwitcherMenu());

        updateBottomDockFlip(false);
        ensureClockTimers();
        const runBootGeo = () => {
            window.SharedLocationGeo?.checkGrantedOnBoot?.(themePrefs.location, DEFAULT_LOCATION, gpsLoc => {
                applySelectedLocation(gpsLoc, { skipRemember: false, keepOpen: true });
            });
        };
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => {
                fetchWeather(false);
                runBootGeo();
            }, { timeout: 220 });
        } else {
            setTimeout(() => {
                fetchWeather(false);
                runBootGeo();
            }, 60);
        }

        setInterval(() => {
            if (!document.hidden && navigator.onLine) fetchWeather(false);
        }, 5 * 60 * 1000);
        setInterval(() => {
            if (!document.hidden) evaluateAutoNightSchedule(false);
        }, 30000);

        window.addEventListener('online', () => fetchWeather(true), { passive: true });
        let resizeTimer = 0;
        window.addEventListener('resize', () => {
            if (resizeTimer) cancelAnimationFrame(resizeTimer);
            resizeTimer = requestAnimationFrame(() => {
                resizeTimer = 0;
                syncDockHeightVar();
                syncRtlMarquee(document);
                updateBottomDockFlip(false);
            });
        }, { passive: true });
        window.addEventListener('storage', e => {
            const pageKey = getPageStateKey();
            if (!e || !e.key || e.key === PREFS_KEY || e.key === COLOR_MODE_KEY || e.key === WEATHER_CACHE_KEY || e.key === pageKey || e.key === RECENT_LOCATIONS_KEY) {
                syncFromSharedStorage();
            }
        });
        document.addEventListener('visibilitychange', () => {
            document.body?.classList?.toggle('tracker-tab-hidden', Boolean(document.hidden));
            syncDaySwitchBirds(!document.hidden && Boolean(document.body?.classList?.contains('day-theme')));
            if (!document.hidden) {
                syncFromSharedStorage();
                fetchWeather(false);
                updateBottomDockFlip(false);
            } else {
                bottomFlipState.startedAt = 0;
                clearBottomFlipTimers();
            }
        }, { passive: true });
        let initialBootHandled = false;
        window.addEventListener('pageshow', e => {
            if (!initialBootHandled && !e?.persisted) {
                initialBootHandled = true;
                return;
            }
            syncFromSharedStorage();
            fetchWeather(false);
        }, { passive: true });
        window.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            if (document.getElementById('tracker-location-picker')) {
                closeLocationPicker();
                return;
            }
            if (document.getElementById('theme-switcher-menu')) {
                closeThemeSwitcherMenu();
            }
        });
    };

    // =========================================================================
    // Summary Immersive Fullscreen + Right-Edge Quick Controls Tray (Low-Spec Safe)
    // =========================================================================
    const initFullscreenTrayModule = () => {
        if (window.SummaryFullscreen) return;
        const injectTrayStyles = () => {
            if (document.getElementById('summary-fullscreen-tray-styles')) return;
            const st = document.createElement('style');
            st.id = 'summary-fullscreen-tray-styles';
            st.textContent = `
#fs-menu-fab{display:none;position:fixed;right:0;top:44%;transform:translate3d(0,-50%,0);z-index:999998;width:32px;height:52px;align-items:center;justify-content:center;flex-direction:column;gap:3px;border:1.5px solid rgba(56,189,248,0.48);border-right:0;border-radius:12px 0 0 12px;background:var(--card-bg,#111827);color:var(--title-color,#f1f5f9);cursor:pointer;touch-action:manipulation;opacity:.92;transition:transform .12s ease,opacity .15s ease}
body.summary-fullscreen #fs-menu-fab{display:inline-flex}
body.summary-fullscreen.summary-notice-open #fs-menu-fab,body.summary-fullscreen #fs-menu-fab.is-hidden-for-tray,body.summary-fullscreen:has(#theme-switcher-menu) #fs-menu-fab{opacity:0;pointer-events:none}
#fs-menu-fab:active{transform:translate3d(-2px,-50%,0)}
body.day-theme #fs-menu-fab{background:#ffffff;border-color:#0284c7;color:#0f172a}
#fs-tray-backdrop{position:fixed;inset:0;z-index:2147483642;background:rgba(2,6,23,0.62);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .18s ease,visibility .18s ease}
#fs-tray-backdrop.is-open{opacity:1;visibility:visible;pointer-events:auto}
#fs-quick-tray{position:fixed;top:0;right:0;bottom:0;z-index:2147483643;width:min(280px,84vw);max-width:100vw;display:flex;flex-direction:column;border-radius:16px 0 0 16px;background:var(--header-bg,#090d16);color:var(--title-color,#f1f5f9);border-left:1px solid var(--border-subtle,rgba(56,189,248,0.28));transform:translate3d(100%,0,0);visibility:hidden;transition:transform .18s ease-out,visibility .18s ease-out;padding:max(12px,env(safe-area-inset-top)) 11px max(12px,env(safe-area-inset-bottom));box-sizing:border-box;overflow-y:auto;-webkit-overflow-scrolling:touch}
#fs-quick-tray.is-open{transform:translate3d(0,0,0);visibility:visible}
body.day-theme #fs-quick-tray{background:#f1f5f9;color:#0f172a;border-left-color:#cbd5e1}
.fs-tray-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:10px;border-bottom:1px solid rgba(148,163,184,0.18)}
.fs-tray-sub{font-size:9px;font-weight:950;text-transform:uppercase;letter-spacing:.14em;color:var(--subtitle-color,#38bdf8);display:block}
.fs-tray-title{font-size:13px;font-weight:950;letter-spacing:.02em;color:var(--title-color,#f1f5f9)}
.fs-tray-hd-acts{display:flex;align-items:center;gap:6px;flex:none}
.fs-tray-pill-btn,.fs-tray-close{height:32px;border-radius:9px;border:1px solid rgba(148,163,184,0.24);background:linear-gradient(180deg,var(--key-top-1,#334155),var(--key-top-2,#1e293b));color:var(--title-color,#f1f5f9);display:inline-flex;align-items:center;justify-content:center;gap:5px;font-size:10px;font-weight:900;cursor:pointer;touch-action:manipulation;box-shadow:0 2px 0 rgba(2,6,23,0.8)}
.fs-tray-pill-btn{padding:0 10px;color:#7dd3fc}
.fs-tray-close{width:32px;font-size:16px}
body.day-theme .fs-tray-pill-btn,body.day-theme .fs-tray-close{background:linear-gradient(180deg,#ffffff,#e2e8f0);border-color:#94a3b8;color:#0f172a;box-shadow:0 2px 0 #cbd5e1}
body.day-theme .fs-tray-pill-btn{color:#0369a1}
.fs-tray-sec{margin-top:11px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.12)}
.fs-tray-sec:first-of-type{margin-top:10px;padding-top:0;border-top:0}
.fs-tray-sec-lbl{font-size:8.5px;font-weight:900;text-transform:uppercase;letter-spacing:.12em;color:var(--key-text,#94a3b8);opacity:.78;margin-bottom:6px;display:block}
.fs-tray-font-row{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.fs-tray-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
.fs-tray-btn{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:6px 8px;border-radius:10px;border:1px solid rgba(148,163,184,0.22);border-top-color:rgba(255,255,255,0.14);background:linear-gradient(180deg,var(--key-top-1,#283548),var(--key-top-2,#151e2e));color:var(--title-color,#f1f5f9);font-size:10.5px;font-weight:900;text-decoration:none;text-align:center;line-height:1.15;cursor:pointer;touch-action:manipulation;box-shadow:0 2px 0 rgba(2,6,23,0.85)}
.fs-tray-btn:active{transform:translateY(1px)}
.fs-tray-btn.is-disabled,.fs-tray-btn:disabled{opacity:.45;pointer-events:none;box-shadow:none}
body.day-theme .fs-tray-btn{background:linear-gradient(180deg,#ffffff,#e2e8f0);border-color:#94a3b8;color:#0f172a;box-shadow:0 2px 0 #cbd5e1}
#fs-quick-tray .summary-switch-key--science .summary-switch-icon{color:#4ade80}
#fs-quick-tray .summary-switch-key--sst .summary-switch-icon{color:#e879f9}
body.day-theme #fs-quick-tray .summary-switch-key--science .summary-switch-icon{color:#15803d}
body.day-theme #fs-quick-tray .summary-switch-key--sst .summary-switch-icon{color:#9333ea}
.fs-tray-badge{min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:#dc2626;color:#fff;font-size:9px;font-weight:950;display:inline-grid;place-items:center;line-height:1}
.fs-tray-badge[hidden]{display:none!important}
.fs-tray-nav-btn{min-height:40px;font-size:9.5px;text-transform:uppercase;letter-spacing:.03em;justify-content:space-between;padding:6px 9px}
.fs-tray-nav-btn .nav-btn-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fs-tray-weather{width:100%;min-height:38px;margin-top:6px;padding:5px 8px;border-radius:10px;border:1px solid rgba(56,189,248,0.34);background:linear-gradient(180deg,rgba(30,41,59,0.92),rgba(15,23,42,0.96));color:#e2e8f0;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:space-between;gap:6px;cursor:pointer;touch-action:manipulation;box-shadow:0 2px 0 rgba(2,6,23,0.85)}
.fs-tray-weather-slot{flex:1 1 auto;min-width:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
body.day-theme .fs-tray-weather{background:linear-gradient(180deg,#ffffff,#e2e8f0);border-color:#94a3b8;color:#0f172a;box-shadow:0 2px 0 #cbd5e1}
`;
            document.head.appendChild(st);
        };

        let fab = null, backdrop = null, tray = null;
        const closeTray = () => {
            if (!tray) return;
            tray.classList.remove('is-open');
            backdrop?.classList.remove('is-open');
            tray.setAttribute('aria-hidden', 'true');
            fab?.classList.remove('is-hidden-for-tray');
        };
        const ensureNodes = () => {
            if (fab && fab.isConnected) return;
            injectTrayStyles();
            fab = document.createElement('button');
            fab.type = 'button';
            fab.id = 'fs-menu-fab';
            fab.setAttribute('aria-label', 'Open quick menu');
            fab.title = 'Quick Menu (All Controls)';
            fab.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>`;

            backdrop = document.createElement('div');
            backdrop.id = 'fs-tray-backdrop';
            backdrop.setAttribute('aria-hidden', 'true');

            tray = document.createElement('aside');
            tray.id = 'fs-quick-tray';
            tray.setAttribute('role', 'dialog');
            tray.setAttribute('aria-modal', 'true');
            tray.setAttribute('aria-label', 'Fullscreen Quick Controls');
            tray.setAttribute('aria-hidden', 'true');

            const switchLink = document.querySelector('#bottom-nav-dock .summary-switch-key');
            const switchHref = switchLink?.getAttribute('href') || (location.pathname.includes('science') ? 'sst.html' : 'science.html');
            const switchModClass = switchLink?.classList.contains('summary-switch-key--science')
                ? 'summary-switch-key--science'
                : (switchLink?.classList.contains('summary-switch-key--sst') ? 'summary-switch-key--sst' : '');
            const switchIconHtml = switchLink?.querySelector('.summary-switch-icon')?.outerHTML || '';
            const switchLbl = switchLink?.querySelector('.summary-switch-label')?.textContent?.trim() || 'Switch';
            const subjSub = document.querySelector('header .tracking-\\[0\\.25em\\]')?.textContent?.trim() || 'SUMMARY';

            tray.innerHTML = `
                <div class="fs-tray-hd">
                    <div>
                        <span class="fs-tray-sub">${subjSub.replace(/[&<>]/g, '')}</span>
                        <span class="fs-tray-title">Screen Controls</span>
                    </div>
                    <div class="fs-tray-hd-acts">
                        <button type="button" id="fs-tray-exit" class="fs-tray-pill-btn" title="Exit Fullscreen"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg><span>Minimise</span></button>
                        <button type="button" id="fs-tray-close" class="fs-tray-close" aria-label="Close menu">&times;</button>
                    </div>
                </div>
                <div class="fs-tray-sec">
                    <span class="fs-tray-sec-lbl">Text Size</span>
                    <div class="fs-tray-font-row">
                        <button type="button" data-fs-cmd="font-down" class="fs-tray-btn">A&minus;</button>
                        <button type="button" data-fs-cmd="font-reset" class="fs-tray-btn"><span aria-hidden="true">&#8634;</span><span>Reset</span></button>
                        <button type="button" data-fs-cmd="font-up" class="fs-tray-btn">A+</button>
                    </div>
                </div>
                <div class="fs-tray-sec">
                    <span class="fs-tray-sec-lbl">Tools &amp; Updates</span>
                    <div class="fs-tray-grid">
                        <button type="button" data-fs-cmd="chapters" class="fs-tray-btn"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg><span>Chapters</span></button>
                        <button type="button" data-fs-cmd="search" class="fs-tray-btn"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Search</span></button>
                        <button type="button" data-fs-cmd="notices" class="fs-tray-btn"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg><span>Updates</span><span id="fs-tray-notice-badge" class="fs-tray-badge" hidden></span></button>
                        <button type="button" data-fs-cmd="details" class="fs-tray-btn"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg><span>Tracker Info</span></button>
                        <button type="button" data-fs-cmd="theme" class="fs-tray-btn"><span id="fs-tray-theme-icon" aria-hidden="true">🌙</span><span id="fs-tray-theme-label">Night Mode</span></button>
                        <button type="button" data-fs-cmd="settings" class="fs-tray-btn"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg><span>Settings</span></button>
                    </div>
                </div>
                <div class="fs-tray-sec">
                    <span class="fs-tray-sec-lbl">Chapter Navigation</span>
                    <div class="fs-tray-grid">
                        <button type="button" data-fs-cmd="prev" id="fs-tray-prev" class="fs-tray-btn fs-tray-nav-btn">&larr; Prev</button>
                        <button type="button" data-fs-cmd="next" id="fs-tray-next" class="fs-tray-btn fs-tray-nav-btn">Next &rarr;</button>
                    </div>
                </div>
                <div class="fs-tray-sec">
                    <span class="fs-tray-sec-lbl">Pages &amp; Live Status</span>
                    <div class="fs-tray-grid">
                        <a href="index.html" class="fs-tray-btn">Open H.W. Page</a>
                        <a href="${switchHref}" class="fs-tray-btn ${switchModClass}">${switchIconHtml}<span>${switchLbl}</span></a>
                    </div>
                    <button type="button" data-fs-cmd="settings" id="fs-tray-weather-btn" class="fs-tray-weather">
                        <span id="fs-tray-weather-txt" class="fs-tray-weather-slot">Live Time &amp; Weather</span>
                        <span aria-hidden="true">&#9881;</span>
                    </button>
                </div>
            `;

            document.body.appendChild(fab);
            document.body.appendChild(backdrop);
            document.body.appendChild(tray);

            fab.addEventListener('click', () => {
                syncTray();
                tray.classList.add('is-open');
                backdrop.classList.add('is-open');
                tray.setAttribute('aria-hidden', 'false');
                fab.classList.add('is-hidden-for-tray');
            });
            backdrop.addEventListener('click', closeTray);
            tray.querySelector('#fs-tray-close')?.addEventListener('click', closeTray);
            tray.querySelector('#fs-tray-exit')?.addEventListener('click', () => {
                closeTray();
                window.toggleSummaryFullscreen?.(false);
            });
            tray.addEventListener('click', e => {
                const btn = e.target.closest('[data-fs-cmd]');
                if (!btn) return;
                const cmd = btn.getAttribute('data-fs-cmd');
                if (cmd === 'font-down' || cmd === 'font-reset' || cmd === 'font-up') {
                    document.querySelector(`#main-content [data-action="${cmd}"]`)?.click();
                    syncTray();
                } else if (cmd === 'chapters') {
                    closeTray();
                    document.getElementById('menu-btn')?.click();
                } else if (cmd === 'search') {
                    closeTray();
                    const drawer = document.getElementById('header-search-drawer');
                    if (drawer && !drawer.classList.contains('open')) document.getElementById('summary-search-toggle')?.click();
                    setTimeout(() => document.getElementById('summary-search-input')?.focus(), 140);
                } else if (cmd === 'notices') {
                    closeTray();
                    document.querySelector('[data-summary-notifications]')?.click();
                } else if (cmd === 'details') {
                    closeTray();
                    document.querySelector('[data-view-tracker-more]')?.click();
                } else if (cmd === 'theme') {
                    document.getElementById('theme-btn')?.click();
                    setTimeout(syncTray, 60);
                    setTimeout(syncTray, 540);
                } else if (cmd === 'settings') {
                    closeTray();
                    openThemeSwitcherMenu();
                } else if (cmd === 'prev') {
                    const p = document.getElementById('fixed-prev-btn');
                    if (p && !p.classList.contains('is-disabled')) {
                        p.click();
                        setTimeout(syncTray, 60);
                    }
                } else if (cmd === 'next') {
                    const n = document.getElementById('fixed-next-btn');
                    if (n && !n.classList.contains('is-disabled')) {
                        n.click();
                        setTimeout(syncTray, 60);
                    }
                }
            });
        };

        const syncTray = () => {
            if (!document.body.classList.contains('summary-fullscreen')) {
                closeTray();
                return;
            }
            ensureNodes();
            const isDay = getCurrentTargetDay();
            const tIcon = tray.querySelector('#fs-tray-theme-icon');
            const tLbl = tray.querySelector('#fs-tray-theme-label');
            if (tIcon) tIcon.textContent = isDay ? '☀️' : '🌙';
            if (tLbl) tLbl.textContent = isDay ? 'Day Mode' : 'Night Mode';

            ['font-down', 'font-reset', 'font-up'].forEach(act => {
                const src = document.querySelector(`#main-content [data-action="${act}"]`);
                const dst = tray.querySelector(`[data-fs-cmd="${act}"]`);
                if (dst && src) dst.classList.toggle('is-disabled', src.classList.contains('font-control-limit'));
            });

            const noticeBtn = document.querySelector('[data-summary-notifications]');
            const trayNoticeBtn = tray.querySelector('[data-fs-cmd="notices"]');
            const trayBadge = tray.querySelector('#fs-tray-notice-badge');
            if (trayNoticeBtn && trayBadge) {
                const countText = noticeBtn?.querySelector('.summary-notification-count')?.textContent?.trim() || '';
                trayBadge.textContent = countText;
                trayBadge.hidden = !countText;
                trayNoticeBtn.disabled = !noticeBtn;
            }

            const detailsBtn = document.querySelector('[data-view-tracker-more]');
            const trayDetails = tray.querySelector('[data-fs-cmd="details"]');
            if (trayDetails) trayDetails.disabled = !detailsBtn;

            const syncNavBtn = (srcId, dstId) => {
                const src = document.getElementById(srcId);
                const dst = tray.querySelector(`#${dstId}`);
                if (!src || !dst) return;
                dst.classList.toggle('is-disabled', src.classList.contains('is-disabled'));
                dst.disabled = src.classList.contains('is-disabled');
                dst.innerHTML = src.querySelector('.letter')?.innerHTML || src.textContent;
            };
            syncNavBtn('fixed-prev-btn', 'fs-tray-prev');
            syncNavBtn('fixed-next-btn', 'fs-tray-next');

            const wf = document.getElementById('bottom-dock-weather-flip');
            const wfOut = tray.querySelector('#fs-tray-weather-txt');
            if (wf && wfOut) {
                const clone = wf.cloneNode(true);
                clone.querySelectorAll('[data-rtl-clone]').forEach(n => n.remove());
                const rawTxt = clone.textContent.replace(/\s+/g, ' ').trim();
                if (rawTxt && rawTxt !== '•••' && clone.children.length) {
                    wfOut.innerHTML = clone.innerHTML;
                    syncRtlMarquee(wfOut);
                } else {
                    wfOut.textContent = rawTxt && rawTxt !== '•••' ? rawTxt : 'Display & Weather Settings';
                }
            }
        };

        window.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            if (tray?.classList.contains('is-open')) {
                e.stopImmediatePropagation();
                e.stopPropagation();
                closeTray();
            } else if (document.body.classList.contains('summary-fullscreen') && !document.getElementById('theme-switcher-menu') && !document.getElementById('summary-homework-popup')) {
                window.toggleSummaryFullscreen?.(false);
            }
        });

        window.SummaryFullscreen = {
            sync: syncTray,
            closeTray
        };
    };
    initFullscreenTrayModule();

    window.SummaryDisplaySync = {
        openSettings: openThemeSwitcherMenu,
        closeSettings: closeThemeSwitcherMenu,
        syncLocks: syncSummaryOverlayLocks,
        openLocationPicker,
        renderNoticeWeather,
        fetchWeather,
        syncRtlMarquee,
        isDayMode: getCurrentTargetDay,
        onManualThemeToggle(isDay) {
            applyThemeState(isDay, { recordManual: true, showToast: false, animate: true });
        },
        syncInitialTheme() {
            syncFromSharedStorage();
        }
    };

    // Upgrade global notification helpers cleanly so inline modal calls stay in sync
    if (typeof window.summaryLiveWeather === 'function') {
        const origSummaryLiveWeather = window.summaryLiveWeather;
        window.summaryLiveWeather = (root, data) => {
            try { renderNoticeWeather(root, data); }
            catch { origSummaryLiveWeather(root, data); }
        };
    }
    if (typeof window.summaryLivePickCity === 'function') {
        window.summaryLivePickCity = () => openLocationPicker();
    }
    if (typeof window.closeSummaryHomeworkPopup === 'function') {
        const origCloseSummaryPopup = window.closeSummaryHomeworkPopup;
        window.closeSummaryHomeworkPopup = function() {
            const res = origCloseSummaryPopup.apply(this, arguments);
            syncSummaryOverlayLocks();
            return res;
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();

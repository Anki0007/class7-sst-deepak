(() => {
    'use strict';
    if (window.__sharedDisplaySyncLoaded) return;
    window.__sharedDisplaySyncLoaded = true;

    const PREFS_KEY = 'index-theme-preferences-v1';
    const COLOR_MODE_KEY = 'index-page-color-mode-v1';
    const WEATHER_CACHE_KEY = 'ranchi_weather_cache_v1';
    const PAGE_STATE_KEY = document.body?.classList?.contains('science-theme')
        ? 'science-study-studio'
        : 'sst-part2-studio';

    const DEFAULT_LOCATION = {
        name: 'Ranchi',
        state: 'Jharkhand',
        country: 'India',
        lat: 23.3775,
        lon: 85.3055
    };

    const PRESET_LOCATIONS = [
        DEFAULT_LOCATION,
        { name: 'New Delhi', state: 'Delhi', country: 'India', lat: 28.6139, lon: 77.2090 },
        { name: 'Mumbai', state: 'Maharashtra', country: 'India', lat: 19.0760, lon: 72.8777 },
        { name: 'Bengaluru', state: 'Karnataka', country: 'India', lat: 12.9716, lon: 77.5946 },
        { name: 'Kolkata', state: 'West Bengal', country: 'India', lat: 22.5726, lon: 88.3639 },
        { name: 'Patna', state: 'Bihar', country: 'India', lat: 25.5941, lon: 85.1376 },
        { name: 'London', state: 'England', country: 'United Kingdom', lat: 51.5072, lon: -0.1276 },
        { name: 'New York', state: 'New York', country: 'United States', lat: 40.7128, lon: -74.0060 }
    ];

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
            const st = JSON.parse(localStorage.getItem(PAGE_STATE_KEY) || '{}');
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
            const prev = JSON.parse(localStorage.getItem(PAGE_STATE_KEY) || '{}') || {};
            const nextTheme = isDay ? 'day' : 'night';
            if (prev.theme !== nextTheme) {
                prev.theme = nextTheme;
                localStorage.setItem(PAGE_STATE_KEY, JSON.stringify(prev));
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
.tsm-theme-seg{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;border:1px solid rgba(56,189,248,0.34);background:rgba(2,6,23,0.62)}
.tsm-theme-opt{display:inline-flex;align-items:center;gap:3px;padding:4px 7px;border-radius:999px;border:0;background:transparent;color:#94a3b8;font-size:9.5px;font-weight:900;cursor:pointer;touch-action:manipulation}
.tsm-theme-opt.is-active{background:linear-gradient(135deg,#0891b2,#0284c7);color:#ffffff}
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
.tsm-aqi-pill{align-self:flex-start;display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;font-size:10px;font-weight:900;border:1px solid var(--aqi-bd,rgba(56,189,248,0.4));border-left-width:3px;background:var(--aqi-bg,rgba(14,116,144,0.22));color:var(--aqi-fg,#bae6fd)}
.tsm-w-refresh{width:32px;height:32px;flex:0 0 32px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.78);color:#bae6fd;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
.tsm-w-refresh.is-spinning svg{animation:tsmSpin 0.8s linear infinite}
@keyframes tsmSpin{to{transform:rotate(360deg)}}
#tracker-location-picker{position:fixed;inset:0;z-index:2147483620;display:flex;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 10px max(14px,env(safe-area-inset-bottom));background:rgba(2,6,23,0.82);touch-action:none;overscroll-behavior:contain}
.tlp-card{width:min(100%,386px);max-height:min(86dvh,590px);display:flex;flex-direction:column;gap:10px;padding:13px;border-radius:20px;border:1px solid rgba(56,189,248,0.32);background:linear-gradient(165deg,#0d1526 0%,#060a13 100%);color:#f1f5f9}
.tlp-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tlp-title{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:950;color:#f8fafc;min-width:0}
.tlp-title svg{color:#38bdf8;flex:none}
.tlp-search-wrap{position:relative;display:flex;align-items:center}
.tlp-search-wrap svg{position:absolute;left:11px;color:#94a3b8;pointer-events:none}
.tlp-search{width:100%;padding:9px 12px 9px 32px;border-radius:12px;border:1px solid rgba(56,189,248,0.38);background:rgba(15,23,42,0.92);color:#f8fafc;font-size:13px;font-weight:750;outline:none;-webkit-user-select:text !important;user-select:text !important}
.tlp-search::placeholder{color:#94a3b8;font-weight:650}
.tlp-subhead{font-size:10px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;color:#94a3b8}
.tlp-list{flex:1 1 auto;min-height:140px;max-height:360px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:6px;touch-action:pan-y}
.tlp-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:12px;border:1px solid rgba(148,163,184,0.2);background:rgba(15,23,42,0.78);color:#f1f5f9;text-align:left;cursor:pointer;touch-action:manipulation}
.tlp-item.is-active{border-color:#38bdf8;background:rgba(8,145,178,0.26)}
.tlp-item-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.tlp-item-city{font-size:13px;font-weight:900;color:#f8fafc;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tlp-item-region{font-size:10.5px;font-weight:750;color:#94a3b8;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tlp-item-check{flex:none;color:#38bdf8}
.tlp-empty{padding:16px 8px;text-align:center;font-size:12px;font-weight:750;color:#94a3b8}
body.day-theme #theme-switcher-menu,body.day-theme #tracker-location-picker{background:rgba(15,23,42,0.5)}
body.day-theme #theme-switcher-menu .tsm-card,body.day-theme #tracker-location-picker .tlp-card{background:linear-gradient(165deg,#f8fbff 0%,#ebf1f8 100%);border-color:#94a3b8;color:#0f172a}
body.day-theme #theme-switcher-menu .tsm-header{border-bottom-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-user-pill{border-color:#0891b2;background:#e0f2fe;color:#0e7490}
body.day-theme #theme-switcher-menu .tsm-user-pill.is-admin{border-color:#d97706;background:#fef3c7;color:#92400e}
body.day-theme #theme-switcher-menu .tsm-logout-btn{border-color:#0891b2;background:#ffffff;color:#0369a1}
body.day-theme #theme-switcher-menu .tsm-logout-btn.is-admin{border-color:#d97706;background:#fffbeb;color:#b45309}
body.day-theme #theme-switcher-menu .tsm-theme-seg{background:#e2e8f0;border-color:#94a3b8}
body.day-theme #theme-switcher-menu .tsm-theme-opt{color:#475569}
body.day-theme #theme-switcher-menu .tsm-theme-opt.is-active{background:#0284c7;color:#ffffff}
body.day-theme #theme-switcher-menu .tsm-clock-time{color:#0b1628}
body.day-theme #theme-switcher-menu .tsm-clock-date{color:#475569}
body.day-theme #theme-switcher-menu .tsm-fmt-switch{background:#e2e8f0;border-color:#cbd5e1}
body.day-theme #theme-switcher-menu .tsm-fmt-btn{color:#475569}
body.day-theme #theme-switcher-menu .tsm-fmt-btn.is-active{background:#0284c7;color:#ffffff}
body.day-theme #theme-switcher-menu .tsm-btn-reset,body.day-theme #theme-switcher-menu .tsm-b-reset{background:#fef3c7;border-color:#f59e0b;color:#92400e}
body.day-theme #theme-switcher-menu .tsm-btn-close{background:#fee2e2;border-color:#ef4444;color:#b91c1c}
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
#summary-homework-popup .summary-live-aqi{flex:0 1 auto;max-width:58%;min-width:68px;display:inline-flex;align-items:center;gap:3px;padding:2.5px 8px;border-radius:999px;border:1px solid var(--aqi-bd,rgba(56,189,248,0.4));border-left-width:3px;background:var(--aqi-bg,rgba(14,116,144,0.24));color:var(--aqi-fg,#bae6fd);font-size:10px;font-weight:900;overflow:hidden;white-space:nowrap}
body.day-theme #summary-homework-popup .summary-live-aqi{background:var(--aqi-day-bg,#e0f2fe)!important;border-color:var(--aqi-day-bd,#38bdf8)!important;color:var(--aqi-day-fg,#0369a1)!important}
.hbw-aqi-prefix{flex:none;display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
.hbw-aqi-msg{flex:0 1 auto;min-width:0;max-width:100%}
#summary-homework-popup .summary-live-flip-box{flex:1 1 0%;min-width:clamp(84px,30%,140px);display:flex;align-items:center;justify-content:flex-end;overflow:hidden;white-space:nowrap}
#summary-homework-popup .summary-live-flip-text{display:block;flex:1 1 auto;min-width:0;max-width:100%;text-align:right;font-size:11px;font-weight:900;color:#bae6fd;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}
#summary-homework-popup .summary-live-flip-text.is-rtl-marquee{text-align:left}
body.day-theme #summary-homework-popup .summary-live-flip-text{color:#0369a1!important}
@media(max-width:360px){#summary-homework-popup .summary-live-weather{padding:6px 8px}}

/* Bottom Dock Compact Split Row */
.bottom-hw-sync-row{display:flex;align-items:stretch;gap:5px;width:100%;min-width:0}
.homework-tracker-link{flex:0 0 auto;min-height:38px;height:38px;padding:0 10px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center}
.homework-tracker-link .letter{font-size:10px;font-weight:950;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}
#bottom-nav-dock .summary-switch-key{flex:0 0 auto;min-height:38px;height:38px;min-width:52px;padding:0 9px 3px;border-radius:10px;text-decoration:none}
#bottom-nav-dock .summary-switch-key .letter{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.5px;line-height:1}
#bottom-nav-dock .summary-switch-icon{display:grid;place-items:center;line-height:1;flex:none}
#bottom-nav-dock .summary-switch-key--science .summary-switch-icon{color:#4ade80}
#bottom-nav-dock .summary-switch-key--sst .summary-switch-icon{color:#e879f9}
body.day-theme #bottom-nav-dock .summary-switch-key--science .summary-switch-icon{color:#15803d}
body.day-theme #bottom-nav-dock .summary-switch-key--sst .summary-switch-icon{color:#9333ea}
#bottom-nav-dock .summary-switch-label{font-size:9px;font-weight:950;letter-spacing:.02em;color:#f8fafc;white-space:nowrap}
body.day-theme #bottom-nav-dock .summary-switch-label{color:#0b1628}
.bottom-weather-flip{flex:1 1 0%;min-width:0;min-height:38px;height:38px;border-radius:10px;padding:0 8px;display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid rgba(56,189,248,0.28);background:linear-gradient(180deg,rgba(30,41,59,0.92),rgba(15,23,42,0.96));color:#e2e8f0;box-shadow:0 2px 0 rgba(2,6,23,0.9);cursor:pointer;touch-action:manipulation;transition:transform 0.08s ease}
.bottom-weather-flip:active{transform:translateY(1px)}
body.day-theme .bottom-weather-flip{border-color:#94a3b8;background:linear-gradient(180deg,#ffffff,#e2e8f0);color:#0f172a;box-shadow:0 2px 0 #cbd5e1}
.bdw-inner{display:flex;align-items:center;justify-content:center;gap:4px;width:100%;min-width:0;overflow:hidden;white-space:nowrap;font-size:10.5px;font-weight:900;line-height:1.15;font-variant-numeric:tabular-nums}
.bdw-clock-time{color:#f8fafc;font-weight:950;flex:none}
.bdw-clock-sep{opacity:0.65;flex:none}
.bdw-clock-date{color:#7dd3fc;font-weight:900;flex:none}
body.day-theme .bdw-clock-time{color:#0b1628}
body.day-theme .bdw-clock-date{color:#0369a1}
.bdw-temp-group{display:inline-flex;align-items:center;gap:3px;flex:none;padding:1.5px 2.5px;border-radius:999px;border:1px solid rgba(56,189,248,0.44);background:#10192b}
.bdw-temp-pill{flex:none;display:inline-flex;align-items:center;padding:1px 5.5px;border-radius:999px;border:1px solid rgba(251,191,36,0.62);background:linear-gradient(135deg,rgba(245,158,11,0.24),rgba(217,119,6,0.14));color:#fef08a;font-size:9.5px;font-weight:950}
.bdw-feels-pill{flex:none;display:inline-flex;align-items:center;padding:1px 5px;border-radius:999px;border:1px solid rgba(56,189,248,0.46);background:rgba(14,116,144,0.22);color:#bae6fd;font-size:9.5px;font-weight:850}
body.day-theme .bdw-temp-group{border-color:#0284c7;background:#f8fbff}
body.day-theme .bdw-temp-pill{border-color:#d97706;background:linear-gradient(135deg,#fef3c7,#fde68a);color:#92400e}
body.day-theme .bdw-feels-pill{border-color:#0284c7;background:#e0f2fe;color:#0369a1}
.bdw-msg-wrap{flex:0 1 auto;min-width:0;max-width:100%;font-size:10px;font-weight:900}
.bdw-aqi-pill{display:inline-flex;align-items:center;gap:3px;padding:1.5px 6.5px;border-radius:999px;flex:none;border:1px solid var(--aqi-bd,rgba(56,189,248,0.4));border-left-width:2.5px;background:var(--aqi-bg,rgba(14,116,144,0.24));color:var(--aqi-fg,#bae6fd);font-size:9.5px;font-weight:950;white-space:nowrap}
body.day-theme .bdw-aqi-pill{background:var(--aqi-day-bg,#e0f2fe);border-color:var(--aqi-day-bd,#38bdf8);color:var(--aqi-day-fg,#0369a1)}
@media(max-width:360px){.homework-tracker-link{padding:0 7px}.homework-tracker-link .letter{font-size:8.8px;letter-spacing:.02em}#bottom-nav-dock .summary-switch-key{min-width:46px;padding:0 7px 3px}#bottom-nav-dock .summary-switch-label{font-size:8.5px}.bdw-inner{font-size:9.5px}.bdw-temp-pill,.bdw-feels-pill,.bdw-aqi-pill{font-size:8.8px}}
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
            cEl.style.background = 'transparent';
            cEl.style.backdropFilter = 'grayscale(1)';
            cEl.style.webkitBackdropFilter = 'grayscale(1)';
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

    const classifyAqi = aqi => {
        const v = Number(aqi);
        if (!Number.isFinite(v)) {
            return {
                num: '--',
                msg: 'Unavailable',
                label: 'AQI -- · Unavailable',
                vars: '--aqi-bg:rgba(148,163,184,0.18);--aqi-bd:rgba(148,163,184,0.35);--aqi-fg:#cbd5e1;--aqi-day-bg:#e2e8f0;--aqi-day-bd:#94a3b8;--aqi-day-fg:#334155;'
            };
        }
        const n = Math.round(v);
        if (n <= 50) return { num: String(n), msg: 'Good Air 😊', label: `AQI ${n} · Good Air 😊`, vars: '--aqi-bg:rgba(22,163,74,0.24);--aqi-bd:rgba(74,222,128,0.52);--aqi-fg:#86efac;--aqi-day-bg:#dcfce7;--aqi-day-bd:#22c55e;--aqi-day-fg:#15803d;' };
        if (n <= 100) return { num: String(n), msg: 'Moderate Air 😐', label: `AQI ${n} · Moderate Air 😐`, vars: '--aqi-bg:rgba(202,138,4,0.24);--aqi-bd:rgba(250,204,21,0.55);--aqi-fg:#fde047;--aqi-day-bg:#fef9c3;--aqi-day-bd:#eab308;--aqi-day-fg:#a16207;' };
        if (n <= 150) return { num: String(n), msg: 'Sensitive Air ⚠️', label: `AQI ${n} · Sensitive Air ⚠️`, vars: '--aqi-bg:rgba(234,88,12,0.26);--aqi-bd:rgba(251,146,60,0.62);--aqi-fg:#fdba74;--aqi-day-bg:#ffedd5;--aqi-day-bd:#f97316;--aqi-day-fg:#c2410c;' };
        if (n <= 200) return { num: String(n), msg: 'Unhealthy Air 😷', label: `AQI ${n} · Unhealthy Air 😷`, vars: '--aqi-bg:rgba(220,38,38,0.28);--aqi-bd:rgba(248,113,113,0.65);--aqi-fg:#fca5a5;--aqi-day-bg:#fee2e2;--aqi-day-bd:#ef4444;--aqi-day-fg:#b91c1c;' };
        if (n <= 300) return { num: String(n), msg: 'Very Poor Air 🚨', label: `AQI ${n} · Very Poor Air 🚨`, vars: '--aqi-bg:rgba(147,51,234,0.28);--aqi-bd:rgba(192,132,252,0.62);--aqi-fg:#e9d5ff;--aqi-day-bg:#f3e8ff;--aqi-day-bd:#a855f7;--aqi-day-fg:#7e22ce;' };
        return { num: String(n), msg: 'Hazardous Air 🚨', label: `AQI ${n} · Hazardous Air 🚨`, vars: '--aqi-bg:rgba(153,27,27,0.38);--aqi-bd:rgba(248,113,113,0.75);--aqi-fg:#fecaca;--aqi-day-bg:#fecaca;--aqi-day-bd:#b91c1c;--aqi-day-fg:#7f1d1d;' };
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
    // RTL Marquee (Scroll only on overflow; 2 passes before flip)
    // =========================================================================
    const syncRtlMarquee = root => {
        (root || document).querySelectorAll('[data-rtl-marquee]').forEach(wrap => {
            const track = wrap.querySelector('[data-rtl-track]');
            const item = wrap.querySelector('[data-rtl-item]');
            if (!track || !item) return;
            wrap.classList.remove('is-rtl-marquee');
            track.querySelectorAll('[data-rtl-clone]').forEach(n => n.remove());
            track.style.removeProperty('--rtl-mq-dur');
            const wrapW = Math.floor(wrap.clientWidth);
            if (wrapW <= 0) return;
            const itemW = Math.ceil(item.getBoundingClientRect().width);
            if (itemW > wrapW + 1) {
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
    // Theme Switching & Auto-Night Schedule + Cross-Tab Sync
    // =========================================================================
    const applyThemeState = (isDay, opts = {}) => {
        const nextDay = Boolean(isDay);
        document.body.classList.toggle('day-theme', nextDay);
        document.documentElement.classList.toggle('day-theme-active', nextDay);
        document.documentElement.dataset.colorMode = nextDay ? 'day' : 'night';
        if (opts.recordManual && themePrefs.autoNightEnabled) {
            themePrefs.manualWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
            themePrefs.manualMode = nextDay ? 'day' : 'night';
            savePrefs();
        }
        syncPageStateTheme(nextDay);
        syncThemeVisualAdjustments(nextDay);
        updateThemeControlsInMenu();
        updateBottomDockFlip(false);
        const noticePopup = document.getElementById('summary-homework-popup');
        if (noticePopup) renderNoticeWeather(noticePopup, cachedWeather);
        if (opts.showToast && typeof window.toast === 'function') {
            window.toast(nextDay ? 'Day theme enabled' : 'Night theme enabled');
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
        if (
            !force &&
            cachedWeather &&
            cachedWeather.version === 2 &&
            cachedWeather.locationKey === locKey &&
            typeof cachedWeather.feels === 'number' &&
            typeof cachedWeather.aqi === 'number' &&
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
        const wttrCtrl = typeof AbortController === 'function' ? new AbortController() : null;
        const t1 = ctrl ? setTimeout(() => ctrl.abort(), 6500) : 0;
        const t2 = wttrCtrl ? setTimeout(() => wttrCtrl.abort(), 3500) : 0;
        try {
            const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,surface_pressure,cloud_cover,visibility,dew_point_2m,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto`;
            const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=us_aqi,european_aqi,pm2_5&timezone=auto`;
            const wttrUrl = `https://wttr.in/${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}?format=j1`;
            const [wRes, aRes, wtRes] = await Promise.allSettled([
                fetch(weatherUrl, { cache: 'no-store', signal: ctrl?.signal }),
                fetch(aqiUrl, { cache: 'no-store', signal: ctrl?.signal }),
                fetch(wttrUrl, { cache: 'no-store', signal: wttrCtrl?.signal })
            ]);
            if (wRes.status !== 'fulfilled' || !wRes.value.ok) throw new Error('Weather unavailable');
            const wData = await wRes.value.json();
            let aData = null;
            if (aRes.status === 'fulfilled' && aRes.value.ok) {
                try { aData = await aRes.value.json(); } catch {}
            }
            let wtData = null;
            if (wtRes.status === 'fulfilled' && wtRes.value.ok) {
                try { wtData = await wtRes.value.json(); } catch {}
            }
            const cur = wData?.current || {};
            const aCur = aData?.current || {};
            const wtCur = wtData?.current_condition?.[0] || null;
            const wtAstro = wtData?.weather?.[0]?.astronomy?.[0] || null;
            if (typeof cur.temperature_2m === 'number') {
                const wtPress = Number(wtCur?.pressure);
                const wtCloud = Number(wtCur?.cloudcover);
                const wtVis = Number(wtCur?.visibility);
                const wtDew = Number(wtData?.weather?.[0]?.hourly?.[0]?.DewPointC);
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
                    sourceDesc: wtCur?.weatherDesc?.[0]?.value ? String(wtCur.weatherDesc[0].value).trim() : '',
                    pressure: typeof cur.surface_pressure === 'number' ? cur.surface_pressure : (Number.isFinite(wtPress) ? wtPress : null),
                    cloudCover: typeof cur.cloud_cover === 'number' ? cur.cloud_cover : (Number.isFinite(wtCloud) ? wtCloud : null),
                    visKm: typeof cur.visibility === 'number' ? cur.visibility / 1000 : (Number.isFinite(wtVis) ? wtVis : null),
                    dewPoint: typeof cur.dew_point_2m === 'number' ? cur.dew_point_2m : (Number.isFinite(wtDew) ? wtDew : null),
                    sunrise: (Array.isArray(wData?.daily?.sunrise) ? wData.daily.sunrise[0] : '') || wtAstro?.sunrise || '',
                    sunset: (Array.isArray(wData?.daily?.sunset) ? wData.daily.sunset[0] : '') || wtAstro?.sunset || '',
                    max: Array.isArray(wData?.daily?.temperature_2m_max) ? wData.daily.temperature_2m_max[0] : null,
                    min: Array.isArray(wData?.daily?.temperature_2m_min) ? wData.daily.temperature_2m_min[0] : null,
                    aqi: typeof aCur.us_aqi === 'number'
                        ? aCur.us_aqi
                        : (typeof aCur.european_aqi === 'number' ? aCur.european_aqi : (cachedWeather?.locationKey === locKey ? (cachedWeather?.aqi ?? null) : null)),
                    pm25: typeof aCur.pm2_5 === 'number' ? aCur.pm2_5 : (cachedWeather?.pm25 ?? null),
                    fetchedAt: Date.now()
                };
                lastWeatherFetchAt = cachedWeather.fetchedAt;
                try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cachedWeather)); } catch {}
            }
        } catch {
        } finally {
            if (t1) clearTimeout(t1);
            if (t2) clearTimeout(t2);
            weatherFetchBusy = false;
            refreshAllWeatherViews();
        }
    };

    // =========================================================================
    // Notification Panel Weather (Index.html Exact Parity, NO High/Low Flip)
    // =========================================================================
    function renderNoticeWeather(root, data) {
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
        const aqiMeta = classifyAqi(ok ? w.aqi : null);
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
                `<span class="summary-live-aqi" style="${aqiMeta.vars}">` +
                    `<span class="hbw-aqi-prefix"><span>AQI</span><span>${esc(aqiMeta.num)}</span><span aria-hidden="true">·</span></span>` +
                    `<span class="hbw-aqi-msg rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(aqiMeta.msg)}</span></span></span>` +
                `</span>` +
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
    const bottomFlipState = {
        idx: 0,
        timer: 0,
        clockTickTimer: 0,
        track: null,
        onIter: null,
        lastMinuteKey: ''
    };

    const clearBottomFlipTimers = () => {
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
            bottomFlipState.lastMinuteKey = c.timeNoSec + '|' + c.numDateDay;
            btn.innerHTML =
                `<div class="bdw-inner">` +
                    `<span class="rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>` +
                        `<span class="bdw-clock-time">${esc(c.timeNoSec)}</span>` +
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

        const aqiMeta = classifyAqi(ok ? w.aqi : null);
        btn.innerHTML =
            `<div class="bdw-inner">` +
                `<span class="bdw-aqi-pill" style="${aqiMeta.vars}"><span>AQI</span><span>${esc(aqiMeta.num)}</span></span>` +
                `<span class="bdw-msg-wrap rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(aqiMeta.msg)}</span></span></span>` +
            `</div>`;
    }

    function updateBottomDockFlip(advance = false) {
        const btn = document.getElementById('bottom-dock-weather-flip');
        if (!btn || !btn.isConnected) {
            clearBottomFlipTimers();
            return;
        }
        clearBottomFlipTimers();
        if (advance) bottomFlipState.idx = (bottomFlipState.idx + 1) % 3;
        renderBottomDockSlotContent(btn);

        requestAnimationFrame(() => {
            if (!btn.isConnected) return;
            syncRtlMarquee(btn);
            if (document.hidden) return;
            const mqEl = btn.querySelector('[data-rtl-marquee]');
            const scrolling = Boolean(mqEl && mqEl.classList.contains('is-rtl-marquee'));
            const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
            if (scrolling && !reduced) {
                const track = mqEl.querySelector('[data-rtl-track]');
                if (track) {
                    const durMs = Math.max(2000, Math.round((parseFloat(track.style.getPropertyValue('--rtl-mq-dur')) || 6) * 1000));
                    let passes = 0;
                    const onIter = () => {
                        if (!btn.isConnected) return;
                        passes += 1;
                        if (passes >= 2) {
                            track.removeEventListener('animationiteration', onIter);
                            bottomFlipState.track = null;
                            bottomFlipState.onIter = null;
                            updateBottomDockFlip(true);
                        }
                    };
                    bottomFlipState.track = track;
                    bottomFlipState.onIter = onIter;
                    track.addEventListener('animationiteration', onIter);
                    bottomFlipState.timer = setTimeout(() => updateBottomDockFlip(true), durMs * 2 + 1200);
                    return;
                }
            }
            bottomFlipState.timer = setTimeout(() => updateBottomDockFlip(true), 2900);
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
            // Update bottom-dock clock only if currently on slot 0 and minute/date changed
            if ((bottomFlipState.idx % 3) === 0) {
                const btn = document.getElementById('bottom-dock-weather-flip');
                if (btn) {
                    const c = getFormattedClockParts();
                    const key = c.timeNoSec + '|' + c.numDateDay;
                    if (key !== bottomFlipState.lastMinuteKey) {
                        const tNode = btn.querySelector('.bdw-clock-time');
                        const dNode = btn.querySelector('.bdw-clock-date');
                        if (tNode) tNode.textContent = c.timeNoSec;
                        if (dNode) dNode.textContent = c.numDateDay;
                        bottomFlipState.lastMinuteKey = key;
                    }
                }
            }
        }, 1000);
    };

    // =========================================================================
    // Settings Menu (#theme-switcher-menu) & Location Picker (#tracker-location-picker)
    // =========================================================================
    const closeLocationPicker = () => {
        document.getElementById('tracker-location-picker')?.remove();
    };

    const applySelectedLocation = loc => {
        const next = sanitizeLocationObj(loc);
        const prevKey = getLocationKey(themePrefs.location);
        const nextKey = getLocationKey(next);
        themePrefs.location = next;
        savePrefs();
        if (prevKey !== nextKey) {
            cachedWeather = null;
            lastWeatherFetchAt = 0;
            try { localStorage.removeItem(WEATHER_CACHE_KEY); } catch {}
        }
        closeLocationPicker();
        refreshAllWeatherViews();
        fetchWeather(true);
    };

    const openLocationPicker = () => {
        if (document.getElementById('tracker-location-picker')) return;
        try { window.getSelection?.()?.removeAllRanges?.(); } catch {}
        document.body.insertAdjacentHTML('beforeend', `
            <div id="tracker-location-picker" role="dialog" aria-modal="true" aria-label="Select City, State or Country">
                <section class="tlp-card">
                    <header class="tlp-head">
                        <div class="tlp-title">${SVG.pin}<span>Select City / State / Country</span></div>
                        <button type="button" data-tlp-close class="tsm-btn-close" aria-label="Close">×</button>
                    </header>
                    <div class="tlp-search-wrap">
                        ${SVG.search}
                        <input id="tlp-search-input" class="tlp-search" type="search" placeholder="Type city, state or country…" autocomplete="off" autocorrect="off" spellcheck="false">
                    </div>
                    <div class="tlp-subhead" data-tlp-subhead>Popular & Quick Cities</div>
                    <div class="tlp-list" data-tlp-list></div>
                </section>
            </div>
        `);
        const picker = document.getElementById('tracker-location-picker');
        const input = picker.querySelector('#tlp-search-input');
        const listEl = picker.querySelector('[data-tlp-list]');
        const subEl = picker.querySelector('[data-tlp-subhead]');
        let currentItems = [];
        let searchTimer = 0;
        let activeCtrl = null;

        const renderRows = items => {
            currentItems = items;
            const activeKey = getLocationKey(themePrefs.location);
            if (!items.length) {
                listEl.innerHTML = `<div class="tlp-empty">${navigator.onLine ? 'No matching city, state or country found.' : 'Offline · Pick a preset city or clear search.'}</div>`;
                return;
            }
            listEl.innerHTML = items.map((item, idx) => {
                const isCur = getLocationKey(item) === activeKey;
                const region = [item.state, item.country].filter(Boolean).join(', ');
                return `<button type="button" class="tlp-item${isCur ? ' is-active' : ''}" data-tlp-idx="${idx}"><div class="tlp-item-main"><span class="tlp-item-city">${esc(item.name)}</span>${region ? `<span class="tlp-item-region">${esc(region)}</span>` : ''}</div>${isCur ? `<span class="tlp-item-check" aria-hidden="true">${SVG.check}</span>` : ''}</button>`;
            }).join('');
        };

        renderRows(PRESET_LOCATIONS);

        const runSearch = query => {
            const q = String(query || '').trim();
            const ql = q.toLowerCase();
            const localMatches = q
                ? PRESET_LOCATIONS.filter(it => `${it.name} ${it.state} ${it.country}`.toLowerCase().includes(ql))
                : PRESET_LOCATIONS;
            if (q.length < 2) {
                if (subEl) subEl.textContent = q ? 'Matching Quick Cities' : 'Popular & Quick Cities';
                renderRows(localMatches);
                return;
            }
            if (!navigator.onLine) {
                if (subEl) subEl.textContent = 'Offline Preset Matches';
                renderRows(localMatches);
                return;
            }
            if (subEl) subEl.textContent = `Searching "${q}"…`;
            if (localMatches.length) renderRows(localMatches);
            if (activeCtrl) activeCtrl.abort();
            activeCtrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timeoutId = activeCtrl ? setTimeout(() => activeCtrl.abort(), 5500) : 0;
            fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=12&language=en&format=json`, {
                cache: 'no-store',
                signal: activeCtrl?.signal
            })
                .then(res => res.ok ? res.json() : Promise.reject())
                .then(data => {
                    if (!picker.isConnected || input.value.trim() !== q) return;
                    const seen = new Set();
                    const merged = [];
                    const pushLoc = raw => {
                        const clean = sanitizeLocationObj({
                            name: raw.name,
                            state: raw.admin1 || raw.state || '',
                            country: raw.country || '',
                            lat: raw.latitude ?? raw.lat,
                            lon: raw.longitude ?? raw.lon
                        });
                        const k = getLocationKey(clean);
                        if (seen.has(k)) return;
                        seen.add(k);
                        merged.push(clean);
                    };
                    (Array.isArray(data?.results) ? data.results : []).forEach(pushLoc);
                    localMatches.forEach(pushLoc);
                    if (subEl) subEl.textContent = merged.length ? `Results for "${q}"` : 'No Locations Found';
                    renderRows(merged);
                })
                .catch(() => {
                    if (!picker.isConnected || input.value.trim() !== q) return;
                    if (subEl) subEl.textContent = localMatches.length ? 'Quick City Matches' : 'Search Unavailable Offline';
                    renderRows(localMatches);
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
            const itemBtn = event.target.closest('[data-tlp-idx]');
            if (itemBtn) {
                const item = currentItems[Number(itemBtn.dataset.tlpIdx)];
                if (item) applySelectedLocation(item);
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
        const aqiMeta = classifyAqi(w.aqi);
        const details = buildWeatherDetailMetrics(w, info);
        const cardsHtml = [];
        if (info.feeling) {
            cardsHtml.push(`<div class="tsm-w-item"><span class="tsm-w-item-label">Feeling</span><span class="tsm-w-item-val">${info.feelingIcon || '🌡️'} ${esc(info.feeling)}</span></div>`);
        }
        details.forEach(item => {
            cardsHtml.push(`<div class="tsm-w-item"><span class="tsm-w-item-label">${esc(item.label)}</span><span class="tsm-w-item-val">${esc(item.card)}</span></div>`);
        });
        const pm25Txt = typeof w.pm25 === 'number' && Number.isFinite(w.pm25) ? ` · PM2.5 ${w.pm25.toFixed(1)} µg/m³` : '';
        box.innerHTML =
            `<div class="tsm-w-top"><div class="tsm-w-anim"><span class="tsm-w-glyph">${info.icon}</span></div><div class="tsm-w-meta">${locBtnHtml}<div class="tsm-w-temp"><span class="tsm-temp-group"><span class="tsm-temp-pill">${Math.round(Number(w.temp))}°C</span>${info.feelsText ? `<span class="tsm-feels-pill"><span class="rtl-mq-wrap" data-rtl-marquee><span class="rtl-mq-track" data-rtl-track><span class="rtl-mq-item" data-rtl-item>${esc(info.feelsText)}</span></span></span></span>` : ''}</span></div></div><button type="button" data-tsm-weather-refresh class="tsm-w-refresh" aria-label="Refresh weather">${SVG.refresh}</button></div>` +
            `<div class="tsm-w-grid">${cardsHtml.join('')}</div>` +
            `<span class="tsm-aqi-pill" style="${aqiMeta.vars}"><span>${esc(aqiMeta.label)}${esc(pm25Txt)}</span></span>`;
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
        menu.querySelectorAll('[data-tsm-theme-mode]').forEach(btn => {
            btn.classList.toggle('is-active', (btn.dataset.tsmThemeMode === 'day') === isDay);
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
        document.getElementById('theme-switcher-menu')?.remove();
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
                            <div class="tsm-theme-seg" role="group" aria-label="Day or Night mode">
                                <button type="button" class="tsm-theme-opt${isDay ? ' is-active' : ''}" data-tsm-theme-mode="day">${SVG.sun}<span>Day</span></button>
                                <button type="button" class="tsm-theme-opt${!isDay ? ' is-active' : ''}" data-tsm-theme-mode="night">${SVG.moon}<span>Night</span></button>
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
        updateMenuWeatherCard(menu);
        fetchWeather(false);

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
            const modeBtn = event.target.closest('[data-tsm-theme-mode]');
            if (modeBtn) {
                const wantDay = modeBtn.dataset.tsmThemeMode === 'day';
                applyThemeState(wantDay, { recordManual: true, showToast: true });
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
                menu.querySelector('[data-tsm-clock-time]').textContent = c.timeText;
                menu.querySelector('[data-tsm-clock-date]').textContent = c.dateText;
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
                menu.querySelector('[data-tsm-clock-time]').textContent = c.timeText;
                menu.querySelector('[data-tsm-clock-date]').textContent = c.dateText;
            }
        });

        menu.addEventListener('input', event => {
            const t = event.target;
            if (!(t instanceof HTMLInputElement)) return;
            if (t.hasAttribute('data-tsm-brightness')) {
                applyBrightnessUi(t.value);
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
                applyBrightnessUi(t.value);
                savePrefs();
            }
        });
    };

    // =========================================================================
    // Cross-Tab Sync Listener & Initialization
    // =========================================================================
    const syncFromSharedStorage = () => {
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
        syncThemeVisualAdjustments(desiredDay);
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

    const boot = () => {
        injectStyles();
        const initialDay = getSavedDayMode();
        document.body.classList.toggle('day-theme', initialDay);
        document.documentElement.classList.toggle('day-theme-active', initialDay);
        document.documentElement.dataset.colorMode = initialDay ? 'day' : 'night';
        syncPageStateTheme(initialDay);
        syncThemeVisualAdjustments(initialDay);
        evaluateAutoNightSchedule(false);
        bindThemeButtonHold();

        const dockBtn = document.getElementById('bottom-dock-weather-flip');
        dockBtn?.addEventListener('click', () => openThemeSwitcherMenu());

        updateBottomDockFlip(false);
        ensureClockTimers();
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(() => fetchWeather(false), { timeout: 220 });
        } else {
            setTimeout(() => fetchWeather(false), 60);
        }

        setInterval(() => {
            if (!document.hidden && navigator.onLine) fetchWeather(false);
        }, 5 * 60 * 1000);
        setInterval(() => {
            if (!document.hidden) evaluateAutoNightSchedule(false);
        }, 30000);

        window.addEventListener('online', () => fetchWeather(true), { passive: true });
        window.addEventListener('resize', () => {
            syncRtlMarquee(document);
            updateBottomDockFlip(false);
        }, { passive: true });
        window.addEventListener('storage', e => {
            if (!e || !e.key || e.key === PREFS_KEY || e.key === COLOR_MODE_KEY || e.key === WEATHER_CACHE_KEY) {
                syncFromSharedStorage();
            }
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                syncFromSharedStorage();
                fetchWeather(false);
                updateBottomDockFlip(false);
            } else {
                clearBottomFlipTimers();
            }
        }, { passive: true });
        window.addEventListener('pageshow', () => {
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

    window.SummaryDisplaySync = {
        openSettings: openThemeSwitcherMenu,
        closeSettings: closeThemeSwitcherMenu,
        openLocationPicker,
        renderNoticeWeather,
        fetchWeather,
        syncRtlMarquee,
        onManualThemeToggle(isDay) {
            applyThemeState(isDay, { recordManual: true, showToast: false });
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

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();

/* Lazy-Loaded Movie Search & Cloudflare Request Portal
 * Blended with index.html (Day/Night synced via html.day-theme-active).
 * Strictly zero blur, low-end Android friendly. Loaded ONLY on first tap.
 */
(() => {
  if (window.MoviePortal && window.MoviePortal.__ready) return;

  function getTitleTypeLabel(item) {
    if (!item || item.typeUncertain) return "";
    const labels = { movie: "Movie", series: "Series", tv: "Series", anime: "Anime", "anime movie": "Anime Movie", episode: "Episode" };
    const key = String(item.type || "").trim().toLowerCase();
    return Object.hasOwn(labels, key) ? labels[key] : "";
  }

  const REQ_KEY = "cinespace_saved_requests_v3";
  const NOTIF_KEY = "cinespace_movie_notifs_v1";
  const HIST_KEY = "cinespace_recent_searches_v1";
  const TREND_CACHE_KEY = "cinespace_trending_v9";
  const DEV_ID_KEY = "cinespace_dev_id_v1";
  const QUOTA_KEY = "cinespace_req_quota_v1";
  const TREND_TTL_MS = 30 * 60 * 1000;
  try { localStorage.removeItem("cinespace_trending_v2"); localStorage.removeItem("cinespace_trending_v4"); localStorage.removeItem("cinespace_trending_v5"); localStorage.removeItem("cinespace_trending_v6"); } catch {}
  const MOVIE_REQ_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;
  const QUOTA_USER_LIMIT = 5;
  const QUOTA_DEVICE_LIMIT = 3;
  const IST_OFFSET_MS = 330 * 60 * 1000;
  function getIstDayBounds(refMs) {
    const dayIndex = Math.floor((Number(refMs || 0) + IST_OFFSET_MS) / 86400000);
    const dayStartMs = dayIndex * 86400000 - IST_OFFSET_MS;
    return { dayIndex, dayStartMs, nextResetAt: dayStartMs + 86400000 };
  }

  const castErrorQueue = new Set();
  const hydrateCastImgOnError = (img) => {
    const cName = String(img?.getAttribute?.("data-cast-name") || "").trim();
    if (!cName || img.dataset.castRetried || !navigator.onLine) { img.remove(); return; }
    img.dataset.castRetried = "1";
    const nk = normStr(cName);
    const cached = wikiCastPhotoCache.get(nk);
    if (cached && cached !== img.src) { img.src = cached; return; }
    if (castErrorQueue.has(nk)) { img.remove(); return; }
    castErrorQueue.add(nk);
    const roleHint = /director|writer|producer|creator/i.test(img.getAttribute("data-cast-role") || "") ? "filmmaker" : "actor";
    const tryWiki = fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cName)}&prop=pageimages&pithumbsize=240&redirects=1&format=json&origin=*`, null, 2800)
      .then(d => Object.values(d?.query?.pages || {}).find(p => p?.thumbnail?.source)?.thumbnail?.source || "")
      .catch(() => "");
    const tryWorker = fetchJSON(`${getWorkerBase()}?action=cast_photos&names=${encodeURIComponent(cName)}`, null, 2800)
      .then(r => {
        const map = r?.photos || {};
        return map[cName] || Object.values(map)[0] || "";
      }).catch(() => "");
    Promise.all([tryWiki, tryWorker]).then(async ([wUrl, wkUrl]) => {
      let picked = cleanImgUrl(wUrl) || cleanImgUrl(wkUrl);
      if (!picked) {
        const gRes = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${cName} ${roleHint}`)}&gsrlimit=3&prop=pageimages&pithumbsize=240&format=json&origin=*`, null, 2500).catch(() => null);
        picked = cleanImgUrl(Object.values(gRes?.query?.pages || {}).find(p => p?.thumbnail?.source && stringSimilarity(cName, p.title.replace(/\s*\([^)]*\)/g, "")) >= 0.72)?.thumbnail?.source || "");
      }
      if (picked && picked !== img.src && img.isConnected) {
        wikiCastPhotoCache.set(nk, picked);
        img.src = picked;
      } else if (img.isConnected) {
        img.remove();
      }
    }).catch(() => { if (img.isConnected) img.remove(); });
  };

  window.__movieImgFallback = function (img) {
    const raw = img.getAttribute("data-fallbacks");
    if (raw) {
      const list = raw.split("||").filter(Boolean);
      const next = list.shift();
      if (list.length) img.setAttribute("data-fallbacks", list.join("||"));
      else img.removeAttribute("data-fallbacks");
      if (next && next !== img.src) { img.src = next; return; }
    }
    if (img.hasAttribute("data-cast-name")) { hydrateCastImgOnError(img); return; }
    if (img.hasAttribute("data-mr-search-thumb")) window.__movieSuggestionThumbError?.(img);
    img.remove();
  };

  // ---------- Storage & Auth Helpers ----------
  const safeGetJSON = (k, fb) => {
    try { const r = localStorage.getItem(k); return r ? (JSON.parse(r) ?? fb) : fb; }
    catch { return fb; }
  };
  const pruneExpired = (list) => {
    const now = Date.now();
    return (Array.isArray(list) ? list : []).filter(r => {
      if (!r || typeof r !== "object") return false;
      const created = Number(r.createdAt || r.savedAt || 0);
      if (!Number.isFinite(created) || created <= 0) return false;
      const exactExp = Number(r.expiresAt || (created + MOVIE_REQ_TTL_MS));
      return now - created < MOVIE_REQ_TTL_MS && now < exactExp;
    });
  };
  let savedRequests = pruneExpired(safeGetJSON(REQ_KEY, []));
  let movieNotifs = pruneExpired(safeGetJSON(NOTIF_KEY, []));
  let recentSearches = safeGetJSON(HIST_KEY, []);
  if (!Array.isArray(recentSearches)) recentSearches = [];
  let omdbEnabled = true;

  const isAdminNow = () => {
    try { return Boolean(window.isAdmin && localStorage.getItem("admin_token")); }
    catch { return false; }
  };
  const currentStudentName = () => {
    if (isAdminNow()) return "";
    try { return String(window.studentName || localStorage.getItem("tracker_student_name") || "").trim(); }
    catch { return ""; }
  };
  const getWorkerBase = () => String(window.WORKER_URL || "https://ankits-cloud.minaserver8457.workers.dev/").replace(/\/+$/, "") + "/";

  const persistLocalRequests = () => {
    savedRequests = pruneExpired(savedRequests);
    movieNotifs = pruneExpired(movieNotifs);
    try { localStorage.setItem(REQ_KEY, JSON.stringify(savedRequests)); } catch {}
    try { localStorage.setItem(NOTIF_KEY, JSON.stringify(movieNotifs)); } catch {}
    window.syncMovieReqBadges?.();
  };
  const formatNotifLine = (n) => {
    const title = n.title || "Show";
    const actor = n.actor || "User";
    if (n.eventType === "approved") return `✅ Admin ne "${title}" approve kar diya!`;
    if (n.eventType === "disapproved") return `❌ Admin ne "${title}" rejected kar diya.`;
    if (n.eventType === "admin_deleted") return `🗑️ Admin ne "${title}" request delete kar di.`;
    if (n.eventType === "user_deleted") return `🗑️ ${actor} ne "${title}" request remove kar di.`;
    if (n.eventType === "created") return `📩 ${actor} ne "${title}" request ki hai.`;
    return `Update: "${title}"`;
  };

  // ---------- Device Identity & 24h Quota Mirror (Minimizes Cloudflare Load) ----------
  let cachedDevId = "";
  let cachedDevFp = "";
  const idbMetaOp = (mode, key, val) => new Promise((resolve) => {
    try {
      if (!window.indexedDB) { resolve(null); return; }
      const req = indexedDB.open("cinespace_meta_db", 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains("kv")) req.result.createObjectStore("kv"); };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction("kv", mode === "set" ? "readwrite" : "readonly");
          const store = tx.objectStore("kv");
          const op = mode === "set" ? store.put(val, key) : store.get(key);
          op.onsuccess = () => { resolve(mode === "set" ? true : (op.result ?? null)); try { db.close(); } catch {} };
          op.onerror = () => { resolve(null); try { db.close(); } catch {} };
        } catch { resolve(null); }
      };
    } catch { resolve(null); }
  });
  const readDevCookie = () => {
    try {
      const m = document.cookie.match(/(?:^|;\s*)cs_dev_id=([A-Za-z0-9_-]{12,64})/);
      return m ? m[1] : "";
    } catch { return ""; }
  };
  const writeDevCookie = (id) => {
    try {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `cs_dev_id=${id}; Max-Age=31536000; Path=/; SameSite=Lax${secure}`;
    } catch {}
  };
  async function ensureDeviceId() {
    if (cachedDevId) return cachedDevId;
    let id = "";
    try { id = String(localStorage.getItem(DEV_ID_KEY) || ""); } catch {}
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) id = readDevCookie();
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) {
      const fromIdb = await idbMetaOp("get", "dev_id");
      if (typeof fromIdb === "string" && /^[A-Za-z0-9_-]{12,64}$/.test(fromIdb)) id = fromIdb;
    }
    if (!/^[A-Za-z0-9_-]{12,64}$/.test(id)) {
      id = "dv_" + (crypto?.randomUUID ? crypto.randomUUID().replaceAll("-", "") : (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2))).slice(0, 32);
    }
    cachedDevId = id;
    try { localStorage.setItem(DEV_ID_KEY, id); } catch {}
    writeDevCookie(id);
    idbMetaOp("set", "dev_id", id);
    return id;
  }
  function fallbackHash64Hex(str) {
    let h1 = 0x811c9dc5, h2 = 0x9e3779b1, h3 = 0x85ebca6b, h4 = 0xc2b2ae35;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (c << 3), 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 ^ (c * 31), 0x27d4eb2f) >>> 0;
    }
    const hex = n => n.toString(16).padStart(8, "0");
    return (hex(h1) + hex(h2) + hex(h3) + hex(h4)).repeat(2);
  }
  function getDeviceShape() {
    const sw = Math.min(screen?.width || 0, screen?.height || 0) || 360;
    const sh = Math.max(screen?.width || 0, screen?.height || 0) || 800;
    const dpr = Number(window.devicePixelRatio || 1).toFixed(2).replace(/\.00$/, "");
    const cores = Number(navigator.hardwareConcurrency || 0) || 4;
    return `${sw}x${sh}x${dpr}|${cores}`;
  }
  async function getDeviceFingerprint() {
    if (cachedDevFp) return cachedDevFp;
    let canvasSig = "";
    try {
      const cv = document.createElement("canvas");
      cv.width = 120; cv.height = 26;
      const ctx = cv.getContext("2d");
      if (ctx) {
        ctx.textBaseline = "top";
        ctx.font = "14px Arial, sans-serif";
        ctx.fillStyle = "#f60";
        ctx.fillRect(10, 2, 42, 16);
        ctx.fillStyle = "#069";
        ctx.fillText("CineDev#9", 4, 4);
        canvasSig = cv.toDataURL().slice(-48);
      }
    } catch {}
    let glRenderer = "";
    try {
      const glCv = document.createElement("canvas");
      const gl = glCv.getContext("webgl") || glCv.getContext("experimental-webgl");
      if (gl) {
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        if (dbg) glRenderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "").slice(0, 64);
      }
    } catch {}
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
    const raw = [
      screen?.width || 0, screen?.height || 0, screen?.colorDepth || 0,
      Number(window.devicePixelRatio || 1).toFixed(2),
      navigator.hardwareConcurrency || 0, navigator.deviceMemory || 0,
      navigator.maxTouchPoints || 0, navigator.platform || "",
      tz, glRenderer, canvasSig
    ].join("|");
    try {
      if (window.crypto?.subtle) {
        const dig = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
        cachedDevFp = [...new Uint8Array(dig)].map(b => b.toString(16).padStart(2, "0")).join("");
      }
    } catch {}
    if (!cachedDevFp || cachedDevFp.length < 32) cachedDevFp = fallbackHash64Hex(raw);
    return cachedDevFp;
  }
  async function getDeviceContext() {
    const [deviceId, deviceFp] = await Promise.all([ensureDeviceId(), getDeviceFingerprint()]);
    return { deviceId, deviceFp, deviceShape: getDeviceShape() };
  }

  let quotaCache = safeGetJSON(QUOTA_KEY, null);
  (async () => {
    if (!quotaCache) {
      const fromIdb = await idbMetaOp("get", "quota");
      if (fromIdb && typeof fromIdb === "object") {
        quotaCache = fromIdb;
        try { localStorage.setItem(QUOTA_KEY, JSON.stringify(quotaCache)); } catch {}
      }
    }
  })();
  function saveQuotaState(nextObj) {
    if (!nextObj || typeof nextObj !== "object") return;
    quotaCache = nextObj;
    try { localStorage.setItem(QUOTA_KEY, JSON.stringify(nextObj)); } catch {}
    idbMetaOp("set", "quota", nextObj);
  }
  function formatHoursMinutesLeft(ms) {
    const totalMins = Math.max(1, Math.ceil(Math.max(0, Number(ms || 0)) / 60000));
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs > 0 && mins > 0) return `${hrs} ghante ${mins} minute`;
    if (hrs > 0) return `${hrs} ghante`;
    return `${mins} minute`;
  }
  function formatExactClockLeft(ms) {
    const totalSecs = Math.max(1, Math.ceil(Math.max(0, Number(ms || 0)) / 1000));
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
    if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
    return `${s}s`;
  }
  function formatClockHMS(ms) {
    const totalSecs = Math.max(0, Math.ceil(Math.max(0, Number(ms || 0)) / 1000));
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  function renderWatchHTML(ms, attrs = "", variant = "") {
    const hms = formatClockHMS(ms);
    const cls = variant ? ` ${variant}` : "";
    return `<span class="mr-watch-clock${cls}" ${attrs}><span class="mr-watch-ico" aria-hidden="true">⏱</span><span class="mr-watch-digits" data-mr-wt>${hms}</span></span>`;
  }
  function patchWatchEl(el, ms) {
    if (!el) return;
    const hms = formatClockHMS(ms);
    const wt = el._wt || (el._wt = el.querySelector("[data-mr-wt]") || el);
    if (wt.textContent !== hms) wt.textContent = hms;
  }
  function pruneQuotaArr(arr, refNow) {
    const { dayStartMs } = getIstDayBounds(refNow);
    return (Array.isArray(arr) ? arr : []).map(Number).filter(t => Number.isFinite(t) && t >= dayStartMs && t <= refNow + 60000).sort((a, b) => a - b);
  }
  const ICON_DEVICE_CREDIT = `<svg class="mr-qchip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>`;
  const ICON_ACCOUNT_CREDIT = `<svg class="mr-qchip-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`;
  let creditRollSeq = 0;
  let creditRollState = { devDir: 0, userDir: 0, seq: 0, until: 0 };
  let creditRollClearTid = 0;
  let pendingOptimisticDelta = null;

  function scheduleCreditRollClear() {
    if (creditRollClearTid) clearTimeout(creditRollClearTid);
    creditRollClearTid = window.setTimeout(() => {
      creditRollClearTid = 0;
      if (Date.now() >= creditRollState.until) {
        creditRollState = { devDir: 0, userDir: 0, seq: creditRollState.seq, until: 0 };
      }
    }, 900);
  }
  function clearOptimisticCreditPreview() {
    pendingOptimisticDelta = null;
    creditRollState = { devDir: 0, userDir: 0, seq: creditRollState.seq, until: 0 };
    if (creditRollClearTid) { clearTimeout(creditRollClearTid); creditRollClearTid = 0; }
    document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
  }
  function spawnCreditFloatPopup(delta, anchorEl = null) {
    if (isAdminNow() || !delta) return;
    document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
    const pop = document.createElement("div");
    pop.className = `mr-credit-float-pop ${delta > 0 ? "is-plus" : "is-minus"}`;
    const absN = Math.abs(delta);
    const icoSvg = delta > 0
      ? `<svg class="mr-credit-float-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>`
      : `<svg class="mr-credit-float-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>`;
    const txtSpan = document.createElement("span");
    txtSpan.textContent = `${delta > 0 ? `+${delta}` : delta} ${absN === 1 ? "Credit" : "Credits"}`;
    pop.innerHTML = icoSvg;
    pop.appendChild(txtSpan);
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 640;
    let cx = vw / 2, cy = Math.min(120, vh * 0.25);
    const rect = anchorEl?.getBoundingClientRect?.();
    if (rect && (rect.width > 0 || rect.height > 0)) {
      cx = Math.max(54, Math.min(vw - 54, rect.left + rect.width / 2));
      cy = Math.max(46, Math.min(vh - 30, rect.top - 12));
    }
    pop.style.left = `${Math.round(cx)}px`;
    pop.style.top = `${Math.round(cy)}px`;
    document.body.appendChild(pop);
    window.setTimeout(() => { if (pop.isConnected) pop.remove(); }, 1220);
  }
  function estimatePendingSameDayRefund(reqList, ownerKey = "") {
    if (isAdminNow() || !Array.isArray(reqList) || !reqList.length) return 0;
    const qSnap = getClientQuotaSnapshot(ownerKey);
    if (!qSnap || qSnap.unlimited || !qSnap.known) return 0;
    const curDayIdx = getIstDayBounds(getAlignedClientNow()).dayIndex;
    let elig = 0;
    for (const r of reqList) {
      if (!r || (r.status || "pending") !== "pending" || r.everApproved || r.reviewedBy || r.reviewedAt || r.sheetAutoApproved) continue;
      if (window.MovieSheetSync?.hasShow?.(r)) continue;
      const cAt = Number(r.createdAt || 0);
      if (cAt > 0 && getIstDayBounds(cAt).dayIndex === curDayIdx) elig++;
    }
    return Math.min(elig, Number(qSnap.deviceUsed || 0));
  }
  function applyOptimisticCreditPop(delta, anchorEl = null, ownerKey = "") {
    if (isAdminNow() || !delta) return;
    spawnCreditFloatPopup(delta, anchorEl);
    pendingOptimisticDelta = { delta, ownerKey, until: Date.now() + 15000 };
    refreshVisibleQuotaUI();
  }
  function triggerCreditDeltaIfChanged(prevSnap, nextSnap) {
    if (isAdminNow() || !prevSnap?.known || !nextSnap?.known) return;
    if (prevSnap.dayIndex != null && nextSnap.dayIndex != null && Number(prevSnap.dayIndex) !== Number(nextSnap.dayIndex)) return;
    const dDelta = Number(nextSnap.deviceRemaining ?? 0) - Number(prevSnap.deviceRemaining ?? 0);
    const uDelta = Number(nextSnap.userRemaining ?? 0) - Number(prevSnap.userRemaining ?? 0);
    const opt = pendingOptimisticDelta && Date.now() < pendingOptimisticDelta.until ? pendingOptimisticDelta : null;
    pendingOptimisticDelta = null;
    if (!dDelta && !uDelta) {
      if (opt) clearOptimisticCreditPreview();
      return;
    }
    creditRollSeq += 1;
    creditRollState = {
      devDir: dDelta > 0 ? 1 : (dDelta < 0 ? -1 : 0),
      userDir: uDelta > 0 ? 1 : (uDelta < 0 ? -1 : 0),
      seq: creditRollSeq,
      until: Date.now() + 850
    };
    scheduleCreditRollClear();
  }

  function syncQuotaFromServer(serverQuota, ownerKey = "", serverCooldowns = null) {
    const hasQ = serverQuota && typeof serverQuota === "object" && !serverQuota.unlimited;
    const hasCd = serverCooldowns && typeof serverCooldowns === "object";
    if (!hasQ && !hasCd) return null;
    const sNow = Number(serverQuota?.serverNow || Date.now());
    const localNow = Date.now();
    const prev = (quotaCache && typeof quotaCache === "object") ? quotaCache : {};
    const prevUsers = (prev.users && typeof prev.users === "object") ? { ...prev.users } : {};
    const prevCooldowns = (prev.cooldowns && typeof prev.cooldowns === "object") ? { ...prev.cooldowns } : {};
    const uk = ownerKey || currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const prevSnap = hasQ ? getClientQuotaSnapshot(uk) : null;
    if (hasQ && uk) {
      prevUsers[uk] = {
        limit: Number(serverQuota.userLimit || QUOTA_USER_LIMIT),
        used: Number(serverQuota.userUsed || 0),
        remaining: Number(serverQuota.userRemaining ?? QUOTA_USER_LIMIT),
        nextUnlockAt: serverQuota.userNextUnlockAt || null,
        localAddedTs: []
      };
    }
    if (hasCd && uk) {
      const cleanCd = {};
      for (const [uidKey, uAt] of Object.entries(serverCooldowns)) {
        const ts = Number(uAt || 0);
        if (ts > sNow) cleanCd[uidKey] = ts;
      }
      prevCooldowns[uk] = cleanCd;
    }
    const curDay = getIstDayBounds(sNow);
    const merged = {
      clockOffsetMs: hasQ ? (sNow - localNow) : Number(prev.clockOffsetMs || 0),
      lastClientAt: localNow,
      lastSyncAt: hasQ ? localNow : Number(prev.lastSyncAt || 0),
      syncedForUser: uk || prev.syncedForUser || "",
      serverNow: hasQ ? sNow : Number(prev.serverNow || sNow),
      dayIndex: hasQ ? Number(serverQuota.dayIndex ?? curDay.dayIndex) : Number(prev.dayIndex ?? curDay.dayIndex),
      dayResetAt: hasQ ? Number(serverQuota.dayResetAt || curDay.nextResetAt) : Number(prev.dayResetAt || curDay.nextResetAt),
      device: hasQ ? {
        limit: Number(serverQuota.deviceLimit || QUOTA_DEVICE_LIMIT),
        used: Number(serverQuota.deviceUsed || 0),
        remaining: Number(serverQuota.deviceRemaining ?? QUOTA_DEVICE_LIMIT),
        nextUnlockAt: serverQuota.deviceNextUnlockAt || null,
        localAddedTs: []
      } : (prev.device || { limit: QUOTA_DEVICE_LIMIT, used: 0, remaining: QUOTA_DEVICE_LIMIT, localAddedTs: [] }),
      users: prevUsers,
      cooldowns: prevCooldowns
    };
    saveQuotaState(merged);
    if (!hasQ) return null;
    const nextSnap = getClientQuotaSnapshot(uk);
    triggerCreditDeltaIfChanged(prevSnap, nextSnap);
    return nextSnap;
  }
  function setLocalDisapproveCooldown(uid, unlockAt, ownerKey = "", serverNow = null) {
    if (!uid || !unlockAt) return;
    const localNow = Date.now();
    const prev = (quotaCache && typeof quotaCache === "object") ? quotaCache : { clockOffsetMs: 0, lastClientAt: localNow, users: {}, device: {}, cooldowns: {} };
    const uk = ownerKey || currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    if (!uk) return;
    const cooldowns = { ...(prev.cooldowns || {}) };
    cooldowns[uk] = { ...(cooldowns[uk] || {}), [uid]: Number(unlockAt) };
    saveQuotaState({
      ...prev,
      clockOffsetMs: serverNow ? (Number(serverNow) - localNow) : Number(prev.clockOffsetMs || 0),
      lastClientAt: localNow,
      serverNow: serverNow ? Number(serverNow) : prev.serverNow,
      cooldowns
    });
  }
  function clearLocalDisapproveCooldown(uid, ownerKey = "") {
    if (!uid || !quotaCache?.cooldowns) return;
    const uk = ownerKey || currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    if (!uk || !quotaCache.cooldowns[uk] || !(uid in quotaCache.cooldowns[uk])) return;
    const nextCd = { ...quotaCache.cooldowns[uk] };
    delete nextCd[uid];
    saveQuotaState({ ...quotaCache, cooldowns: { ...quotaCache.cooldowns, [uk]: nextCd } });
  }
  function getAlignedClientNow() {
    const nowLocal = Date.now();
    const q = quotaCache;
    if (!q || typeof q !== "object") return nowLocal;
    const estNow = nowLocal + Number(q.clockOffsetMs || 0);
    return (nowLocal + 60000 < Number(q.lastClientAt || 0))
      ? Math.max(estNow, Number(q.serverNow || 0))
      : estNow;
  }
  function recordOfflineQuotaHit(ownerKey = "") {
    const nowLocal = Date.now();
    const prev = (quotaCache && typeof quotaCache === "object") ? quotaCache : { clockOffsetMs: 0, lastClientAt: nowLocal, users: {}, device: { localAddedTs: [] } };
    const estNow = nowLocal + Number(prev.clockOffsetMs || 0);
    const uk = ownerKey || currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const prevSnap = getClientQuotaSnapshot(uk);
    const users = { ...(prev.users || {}) };
    if (uk) {
      const u = users[uk] || { used: 0, remaining: QUOTA_USER_LIMIT, localAddedTs: [] };
      const uTs = pruneQuotaArr([...(u.localAddedTs || []), estNow], estNow);
      users[uk] = { ...u, localAddedTs: uTs };
    }
    const dev = prev.device || { used: 0, remaining: QUOTA_DEVICE_LIMIT, localAddedTs: [] };
    const dTs = pruneQuotaArr([...(dev.localAddedTs || []), estNow], estNow);
    saveQuotaState({ ...prev, lastClientAt: nowLocal, users, device: { ...dev, localAddedTs: dTs } });
    triggerCreditDeltaIfChanged(prevSnap, getClientQuotaSnapshot(uk));
  }
  function refundOfflineQuotaHit(ownerKey = "") {
    if (!quotaCache || typeof quotaCache !== "object") return;
    const nowLocal = Date.now();
    const estNow = nowLocal + Number(quotaCache.clockOffsetMs || 0);
    const uk = ownerKey || currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const prevSnap = getClientQuotaSnapshot(uk);
    const users = { ...(quotaCache.users || {}) };
    if (uk && users[uk]) {
      const u = users[uk];
      const uTs = pruneQuotaArr(u.localAddedTs || [], estNow);
      if (uTs.length) users[uk] = { ...u, localAddedTs: uTs.slice(0, -1) };
      else if (Number(u.used || 0) > 0) users[uk] = { ...u, used: Math.max(0, Number(u.used) - 1), remaining: Math.min(QUOTA_USER_LIMIT, Number(u.remaining || 0) + 1), nextUnlockAt: null };
    }
    const dev = { ...(quotaCache.device || {}) };
    const dTs = pruneQuotaArr(dev.localAddedTs || [], estNow);
    if (dTs.length) dev.localAddedTs = dTs.slice(0, -1);
    else if (Number(dev.used || 0) > 0) {
      dev.used = Math.max(0, Number(dev.used) - 1);
      dev.remaining = Math.min(QUOTA_DEVICE_LIMIT, Number(dev.remaining || 0) + 1);
      dev.nextUnlockAt = null;
    }
    saveQuotaState({ ...quotaCache, lastClientAt: nowLocal, users, device: dev });
    triggerCreditDeltaIfChanged(prevSnap, getClientQuotaSnapshot(uk));
  }
  function getClientQuotaSnapshot(ownerKey = "") {
    if (isAdminNow()) return { unlimited: true, userRemaining: 99, deviceRemaining: 99, effectiveRemaining: 99 };
    const q = quotaCache;
    if (!q || typeof q !== "object") {
      return { known: false, userLimit: QUOTA_USER_LIMIT, userRemaining: QUOTA_USER_LIMIT, deviceLimit: QUOTA_DEVICE_LIMIT, deviceRemaining: QUOTA_DEVICE_LIMIT, effectiveRemaining: QUOTA_DEVICE_LIMIT, suspiciousClock: false };
    }
    const nowLocal = Date.now();
    const estNow = (nowLocal + 60000 < Number(q.lastClientAt || 0))
      ? Math.max(nowLocal + Number(q.clockOffsetMs || 0), Number(q.serverNow || 0))
      : (nowLocal + Number(q.clockOffsetMs || 0));
    const { dayIndex: curDayIdx, nextResetAt } = getIstDayBounds(estNow);
    const storedDayIdx = Number(q.dayIndex ?? (q.serverNow ? getIstDayBounds(Number(q.serverNow)).dayIndex : curDayIdx));
    const sameDay = storedDayIdx === curDayIdx;
    const uk = ownerKey || currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const dev = q.device || {};
    const devLocal = pruneQuotaArr(dev.localAddedTs, estNow);
    let devBaseUsed = sameDay ? Number(dev.used || 0) : 0;
    if (dev.nextUnlockAt && estNow >= Number(dev.nextUnlockAt)) devBaseUsed = 0;
    const devUsed = Math.min(QUOTA_DEVICE_LIMIT, devBaseUsed + devLocal.length);
    const devRem = Math.max(0, QUOTA_DEVICE_LIMIT - devUsed);
    const devUnlock = devRem <= 0 ? (sameDay && dev.nextUnlockAt && estNow < Number(dev.nextUnlockAt) ? Number(dev.nextUnlockAt) : nextResetAt) : null;

    const u = uk && q.users ? (q.users[uk] || {}) : {};
    const uLocal = pruneQuotaArr(u.localAddedTs, estNow);
    let uBaseUsed = sameDay ? Number(u.used || 0) : 0;
    if (u.nextUnlockAt && estNow >= Number(u.nextUnlockAt)) uBaseUsed = 0;
    const uUsed = Math.min(QUOTA_USER_LIMIT, uBaseUsed + uLocal.length);
    const uRem = Math.max(0, QUOTA_USER_LIMIT - uUsed);
    const uUnlock = uRem <= 0 ? (sameDay && u.nextUnlockAt && estNow < Number(u.nextUnlockAt) ? Number(u.nextUnlockAt) : nextResetAt) : null;

    const blockedBy = devRem <= 0 && devUnlock && estNow < devUnlock ? "device"
      : (uRem <= 0 && uUnlock && estNow < uUnlock ? "user" : null);
    const nextUnlockAt = blockedBy === "device" ? devUnlock : (blockedBy === "user" ? uUnlock : (devUnlock || uUnlock || null));
    const retryAfterMs = blockedBy && nextUnlockAt ? Math.max(1000, nextUnlockAt - estNow) : 0;
    return {
      known: true,
      unlimited: false,
      userLimit: QUOTA_USER_LIMIT,
      userUsed: uUsed,
      userRemaining: uRem,
      userNextUnlockAt: uUnlock,
      deviceLimit: QUOTA_DEVICE_LIMIT,
      deviceUsed: devUsed,
      deviceRemaining: devRem,
      deviceNextUnlockAt: devUnlock,
      effectiveRemaining: Math.min(uRem, devRem),
      blockedBy,
      nextUnlockAt,
      retryAfterMs,
      serverNow: estNow
    };
  }
  function formatQuotaBlockedMsg(q) {
    const wait = formatHoursMinutesLeft(q?.retryAfterMs || QUOTA_WINDOW_MS);
    if (q?.blockedBy === "device") {
      const lim = Number(q?.deviceLimit || QUOTA_DEVICE_LIMIT);
      return `⏳ Daily limit reached on this device. Try again in ${wait}.`;
    }
    const lim = Number(q?.userLimit || QUOTA_USER_LIMIT);
    return `⏳ Maximum limit reached on your account. Try again in ${wait}.`;
  }
  function formatQuotaSuccessMsg(title, quota, duplicate = false) {
    if (duplicate) return `"${title}" is already in your Request List.`;
    if (!quota || quota.unlimited) return `✅ "${title}" sent to Admin!`;
    const uRem = Number(quota.userRemaining ?? 0);
    const uLim = Number(quota.userLimit || QUOTA_USER_LIMIT);
    const dRem = Number(quota.deviceRemaining ?? 0);
    const dLim = Number(quota.deviceLimit || QUOTA_DEVICE_LIMIT);
    if (dRem <= 0) {
      const wait = formatHoursMinutesLeft((quota.deviceNextUnlockAt || 0) - (quota.serverNow || Date.now()));
      return `✅ "${title}" requested! You've used all ${dLim} daily credits on this device. Try again in ${wait}.`;
    }
    if (uRem <= 0) {
      const wait = formatHoursMinutesLeft((quota.userNextUnlockAt || 0) - (quota.serverNow || Date.now()));
      return `✅ "${title}" requested! You've used all ${uLim} daily credits on your account. Try again in ${wait}.`;
    }
    return `✅ "${title}" requested! Credits left today — ${dRem}/${dLim} on this device · ${uRem}/${uLim} on your account.`;
  }
  function buildQuotaSummaryHTML(qSnap, compact = false) {
    if (!qSnap || qSnap.unlimited || !qSnap.known) return "";
    const cls = `mr-quota-banner${compact ? " is-compact" : ""}${qSnap.blockedBy ? " is-full" : ""}`;
    const dRem = Number(qSnap.deviceRemaining ?? 0);
    const uRem = Number(qSnap.userRemaining ?? 0);
    const devStateCls = dRem <= 0 ? " is-zero" : (dRem === 1 ? " is-low" : "");
    const accStateCls = uRem <= 0 ? " is-zero" : (uRem === 1 ? " is-low" : "");
    const devChip = `<span class="mr-qchip is-dev${devStateCls}" title="Device daily credits">${ICON_DEVICE_CREDIT}<b><span class="mr-qnum" data-mr-qnum="dev">${qSnap.deviceRemaining}</span>/${qSnap.deviceLimit}</b></span>`;
    const accChip = `<span class="mr-qchip is-acc${accStateCls}" title="Account daily credits">${ICON_ACCOUNT_CREDIT}<b><span class="mr-qnum" data-mr-qnum="acc">${qSnap.userRemaining}</span>/${qSnap.userLimit}</b></span>`;
    if (qSnap.blockedBy === "device" || qSnap.blockedBy === "user") {
      return `<div class="${cls}"><span class="mr-quota-chips">${devChip}${accChip}</span><span>Resets in ${renderWatchHTML(qSnap.retryAfterMs, "data-mr-quota-banner-cd")}</span></div>`;
    }
    return `<div class="${cls}"><span class="mr-quota-lead">Credits left</span><span class="mr-quota-chips">${devChip}${accChip}</span></div>`;
  }
  function buildQuotaDetailSlots(qSnap) {
    if (!qSnap || qSnap.unlimited || !qSnap.blockedBy) return { topHtml: "" };
    const isDev = qSnap.blockedBy === "device";
    const lim = isDev ? qSnap.deviceLimit : qSnap.userLimit;
    const headTxt = isDev
      ? `Daily limit reached on this device.`
      : `Maximum limit reached on your account.`;
    return {
      topHtml: `<div class="mr-quota-top-box mr-warn-ptr-box has-btn-arrow is-${esc(qSnap.blockedBy)}"><div class="mr-quota-top-head"><span class="mr-quota-top-k">${headTxt}</span><span class="mr-quota-top-try">TRY AGAIN IN</span>${renderWatchHTML(qSnap.retryAfterMs, "data-mr-quota-cd")}</div><span class="mr-warn-ptr-down" aria-hidden="true"></span></div>`
    };
  }

  let detailBackdropObserver = null, detailBackdropObservedHero = null;
  function stopDetailBackdropObserver() {
    detailBackdropObserver?.disconnect();
    detailBackdropObserver = null;
    detailBackdropObservedHero = null;
  }
  function updateDetailBackdropBounds(hero) {
    if (!hero?.isConnected) return;
    const anchor = hero.querySelector('.mr-backdrop-anchor');
    const cta = hero.querySelector('.mr-cta-row');
    if (!anchor || !cta) return;
    const heroTop = hero.getBoundingClientRect().top;
    const anchorTop = anchor.getBoundingClientRect().top;
    const buttonHeight = cta.getBoundingClientRect().height;
    const buttonGap = parseFloat(getComputedStyle(cta).marginTop) || 0;
    // The anchor stays before notices, even when a notice pushes the buttons down.
    const height = Math.max(1, Math.round(anchorTop - heroTop + buttonGap + buttonHeight * 0.25));
    const value = height + 'px';
    if (hero.style.getPropertyValue('--mr-backdrop-height') !== value) {
      hero.style.setProperty('--mr-backdrop-height', value);
    }
    const poster = hero.querySelector('.mr-hero-poster');
    if (poster) {
      const splitPx = Math.max(0, Math.round(poster.getBoundingClientRect().right - hero.getBoundingClientRect().left - 34));
      const splitVal = splitPx + 'px';
      if (hero.style.getPropertyValue('--mr-hero-split') !== splitVal) {
        hero.style.setProperty('--mr-hero-split', splitVal);
      }
    }
  }
  function watchDetailBackdrop(hero) {
    if (!hero?.isConnected) return;
    if (detailBackdropObservedHero === hero) return;
    stopDetailBackdropObserver();
    if (!hero || typeof ResizeObserver === 'undefined') return;
    detailBackdropObservedHero = hero;
    detailBackdropObserver = new ResizeObserver(() => updateDetailBackdropBounds(hero));
    hero.querySelectorAll('.mr-cinema-row, .mr-genre-row, .mr-cta-row').forEach(el => detailBackdropObserver.observe(el));
  }
  function alignDetailWarningArrows(body) {
    if (!body) return;
    const fadeHero = body.querySelector('.mr-cinema-hero.has-detail-fade-anchor');
    if (fadeHero) {
      updateDetailBackdropBounds(fadeHero);
      watchDetailBackdrop(fadeHero);
    }
    if (!window.__mrArrowResizeBound) {
      window.__mrArrowResizeBound = true;
      window.addEventListener("resize", () => {
        const b = document.querySelector("#movie-detail-sheet:not(.hidden) [data-mr-det-body]");
        if (b && (b.querySelector(".mr-warn-ptr-box.has-btn-arrow") || b.querySelector(".mr-cinema-hero.has-detail-fade-anchor"))) alignDetailWarningArrows(b);
      }, { passive: true });
    }
    const reqBtn = body.querySelector("[data-mr-det-req]");
    if (!reqBtn) return;
    const br = reqBtn.getBoundingClientRect();
    if (!br.width) return;
    const targetX = br.left + br.width / 2;
    body.querySelectorAll(".mr-warn-ptr-box.has-btn-arrow").forEach(box => {
      const bx = box.getBoundingClientRect();
      if (!bx.width) return;
      const px = Math.max(16, Math.min(bx.width - 16, targetX - bx.left));
      box.style.setProperty("--mr-arrow-x", `${px.toFixed(1)}px`);
    });
  }

  async function callMovieWorker(action, method = "GET", payload = null) {
    if (!navigator.onLine) return { ok: false, offline: true, error: "Offline — internet connect karein." };
    const admin = isAdminNow();
    const token = admin ? (localStorage.getItem("admin_token") || "") : "";
    const student = admin ? "" : currentStudentName();
    if (!admin && !student) return { ok: false, authError: true, error: "Please login first to sync requests." };

    const headers = {};
    if (method === "POST") headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    else if (student) headers["X-Student-Key"] = encodeURIComponent(student);

    let reqUrl = getWorkerBase() + "?action=" + encodeURIComponent(action);
    let bodyObj = payload ? { ...payload } : {};
    if (!admin && (action === "movie_requests_list" || action === "movie_request_create" || action === "movie_request_delete")) {
      const devCtx = await getDeviceContext().catch(() => null);
      if (devCtx) {
        if (method === "GET") {
          reqUrl += `&did=${encodeURIComponent(devCtx.deviceId)}&fp=${encodeURIComponent(devCtx.deviceFp)}&ds=${encodeURIComponent(devCtx.deviceShape)}`;
        } else {
          bodyObj.deviceId = devCtx.deviceId;
          bodyObj.deviceFp = devCtx.deviceFp;
          bodyObj.deviceShape = devCtx.deviceShape;
        }
      }
    }

    try {
      const fetcher = window.trackerFetchWithTimeout || ((u, o) => fetch(u, o));
      const res = await fetcher(reqUrl, {
        method,
        headers,
        body: method === "POST" ? JSON.stringify(bodyObj) : undefined,
        cache: "no-store"
      }, 10000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 && admin) window.expireAdminSession?.();
        return { ok: false, status: res.status, data, error: data?.error || ("Cloud error (" + res.status + ")") };
      }
      return { ok: true, data };
    } catch (err) {
      return { ok: false, networkErr: true, error: err?.message || "Cloud unreachable (check origin/network)." };
    }
  }

  // ---------- Toast ----------
  let toastTimer = 0;
  function showToast(text, durationMs = 3200) {
    let el = document.getElementById("movie-action-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "movie-action-toast";
      el.className = "hbw-live-toast movie-action-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      el.addEventListener("click", () => el.remove());
      document.body.appendChild(el);
    }
    el.innerHTML = `<span class="hbw-live-toast-dot" aria-hidden="true"></span><span class="hbw-live-toast-txt"></span>`;
    const txt = el.querySelector(".hbw-live-toast-txt");
    if (txt) txt.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.remove(), durationMs);
  }

  // ---------- Caches & Queues ----------
  const searchCache = new Map();
  const enrichCache = new Map();
  const seasonImdbCache = new Map();
  const wikiCastPhotoCache = new Map();
  const epHydrateCache = new Map();
  const wikiInfoboxCache = new Map();
  const trendingRankMap = new Map();
  let trendingFeed = { india: [], world: [], indiaSource: "", worldSource: "", indiaFailed: false, loaded: false, loading: false };

  let imdbActive = 0;
  const imdbQueue = [];
  function runIMDbPriority(fn, highPriority = false) {
    return new Promise((resolve, reject) => {
      const task = () => {
        imdbActive++;
        Promise.resolve().then(fn).then(resolve, reject).finally(() => {
          imdbActive--;
          if (imdbQueue.length && imdbActive < 3) imdbQueue.shift()();
        });
      };
      if (imdbActive < 3) task();
      else if (highPriority) imdbQueue.unshift(task);
      else imdbQueue.push(task);
    });
  }
  function withCap(promise, ms) {
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; resolve(null); } }, ms);
      Promise.resolve(promise)
        .then(v => { if (!done) { done = true; clearTimeout(timer); resolve(v); } })
        .catch(() => { if (!done) { done = true; clearTimeout(timer); resolve(null); } });
    });
  }

  // ---------- Utilities ----------
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const cssEsc = (s) => (window.CSS && typeof window.CSS.escape === "function") ? window.CSS.escape(String(s)) : String(s).replace(/["\\]/g, "\\$&");
  function extractYouTubeId(raw) {
    if (!raw) return "";
    const s = String(raw).trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    const m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    return m ? m[1] : "";
  }
  const stripHtml = (h) => String(h || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  const normStr = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\b([a-z])\.(?=[a-z](?:\.|\b))/g, "$1").replace(/&/g, " and ").replace(/['’`]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const tokenize = (s) => normStr(s).split(" ").filter(Boolean);
  const stripSeasonSuffix = (t) => String(t || "").replace(/\s*[,:\-–—(]\s*(?:the\s+)?(?:complete\s+|full\s+)?(?:season|series|vol(?:ume)?\.?|part|book|chapter)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth).*$/i, "").replace(/\s*\((?:uncensored|extended|original|uk|us|hindi|english|subbed|dubbed|\d{4})\)\s*$/i, "").trim();
  const isValidImgUrl = (u) => { if (!u || typeof u !== "string") return false; const s = u.trim(); return s.length > 8 && s !== "N/A" && !s.startsWith("data:") && !/nopicture|placeholder|no_image/i.test(s); };
  const cleanImgUrl = (raw) => { if (!isValidImgUrl(raw)) return null; let u = raw.trim(); if (u.startsWith("//")) u = "https:" + u; else if (/^http:\/\/(?!(?:127\.0\.0\.1|localhost)(?:[:/]|$))/i.test(u)) u = u.replace(/^http:\/\//i, "https://"); return u; };
  function visualImgKey(rawUrl) {
    const u = cleanImgUrl(rawUrl);
    if (!u) return "";
    const amz = u.match(/(MV5[A-Za-z0-9]+)[._]/i);
    if (amz) return `amz_${amz[1].toLowerCase()}`;
    const tmdb = u.match(/image\.tmdb\.org\/t\/p\/[^/]+(\/[^?]+)/i);
    if (tmdb) return `tmdb_${tmdb[1].toLowerCase()}`;
    const mh = u.match(/images\.metahub\.space\/(poster|background)\/[^/]+\/(tt\d+)/i);
    if (mh) return `mh_${mh[1].toLowerCase()}_${mh[2].toLowerCase()}`;
    const tvm = u.match(/static\.tvmaze\.com\/uploads\/images\/[^/]+\/(.+?)(?:\?|$)/i);
    if (tvm) return `tvm_${tvm[1].toLowerCase()}`;
    return u.split("?")[0].toLowerCase();
  }
  function resizeMediaUrl(rawUrl, targetWidth = 360) {
    const url = cleanImgUrl(rawUrl);
    if (!url) return null;
    if (/media-amazon\.com\/images\/M\//i.test(url)) {
      return url.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, `._V1_QL75_UX${targetWidth}_.$1`);
    }
    if (/mzstatic\.com/i.test(url)) {
      return url.replace(/\/\d+x\d+bb\./i, targetWidth >= 320 ? "/400x600bb." : "/300x300bb.");
    }
    return url;
  }
  function shuffleUnpredictable(arr) {
    const out = Array.isArray(arr) ? [...arr] : [];
    for (let i = out.length - 1; i > 0; i--) {
      let r = Math.random();
      try {
        if (window.crypto?.getRandomValues) {
          const buf = new Uint32Array(1);
          window.crypto.getRandomValues(buf);
          r = buf[0] / 4294967296;
        }
      } catch {}
      const j = Math.floor(r * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  const predecodedUrlSet = new Set();
  const predecodeInFlight = new Map();
  function predecodeImg(url, minW = 20, aspectMode = "any") {
    const u = cleanImgUrl(url);
    if (!u) return Promise.resolve(false);
    const cacheKey = `${aspectMode}|${u}`;
    if (predecodedUrlSet.has(cacheKey)) return Promise.resolve(true);
    if (predecodeInFlight.has(cacheKey)) return predecodeInFlight.get(cacheKey);
    const p = new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        predecodeInFlight.delete(cacheKey);
        if (ok) {
          if (predecodedUrlSet.size > 220) predecodedUrlSet.delete(predecodedUrlSet.values().next().value);
          predecodedUrlSet.add(cacheKey);
        }
        resolve(ok);
      };
      try {
        const im = new Image();
        im.referrerPolicy = "no-referrer";
        im.decoding = "async";
        const t = window.setTimeout(() => done(false), 7500);
        im.onload = () => {
          window.clearTimeout(t);
          if (!im.naturalWidth || im.naturalWidth < minW || !im.naturalHeight) { done(false); return; }
          if (aspectMode === "portrait" && im.naturalHeight < im.naturalWidth * 1.04) { done(false); return; }
          if (aspectMode === "landscape" && im.naturalWidth < im.naturalHeight * 1.06) { done(false); return; }
          if (typeof im.decode === "function") im.decode().then(() => done(true)).catch(() => done(true));
          else done(true);
        };
        im.onerror = () => { window.clearTimeout(t); done(false); };
        im.src = u;
      } catch { done(false); }
    });
    predecodeInFlight.set(cacheKey, p);
    return p;
  }
  function collectDistinctPosters(rawInput, targetWidth = 360, shuffleAll = true, limit = 45) {
    const map = new Map();
    const list = Array.isArray(rawInput) ? rawInput : [rawInput];
    for (const raw of list) {
      const sized = resizeMediaUrl(raw, targetWidth);
      if (!sized) continue;
      const vk = visualImgKey(sized);
      if (!vk || map.has(vk)) continue;
      map.set(vk, sized);
      if (map.size >= limit) break;
    }
    const allVals = [...map.values()];
    const portraitPref = allVals.filter(u => !/mzstatic\.com/i.test(u));
    const squareTail = allVals.filter(u => /mzstatic\.com/i.test(u));
    if (shuffleAll && portraitPref.length > 1) return [...shuffleUnpredictable(portraitPref), ...squareTail];
    if (shuffleAll && allVals.length > 1) return shuffleUnpredictable(allVals);
    return [...portraitPref, ...squareTail];
  }

  function moderatedArtwork(raw) {
    if (!raw) return raw;
    // Recover original URLs saved while artwork moderation was enabled.
    let original = raw;
    try {
      const u = new URL(raw, location.href);
      if (u.searchParams.get("action") === "moderate_artwork" && u.searchParams.get("url")) {
        original = u.searchParams.get("url");
      }
    } catch {}
    // Proxying is opt-in until the Worker model has been verified in production.
    if (window.MOVIE_ARTWORK_MODERATION !== true || isAdminNow()) return original;
    return getWorkerBase() + "?action=moderate_artwork&url=" + encodeURIComponent(original);
  }
  function buildImageCandidates(itemOrUrl, targetWidth = 240, imdbId = null) {
    const urls = [];
    const add = (u) => { const c = cleanImgUrl(u); if (c && !urls.includes(c)) urls.push(c); };
    for (const raw of (Array.isArray(itemOrUrl) ? itemOrUrl : [itemOrUrl])) {
      const url = cleanImgUrl(raw);
      if (!url) continue;
      if (/media-amazon\.com\/images\/M\//i.test(url)) {
        const resized = url.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, `._V1_QL75_UX${targetWidth}_.$1`);
        add(resized); if (resized !== url) add(url);
      } else if (/mzstatic\.com/i.test(url)) {
        add(url.replace(/\/\d+x\d+bb\./i, targetWidth >= 320 ? "/400x600bb." : "/300x300bb."));
        add(url);
      } else add(url);
    }
    if (imdbId && /^tt\d{6,10}$/i.test(imdbId)) {
      add(`https://images.metahub.space/poster/medium/${imdbId}/img`);
      add(`https://images.metahub.space/poster/small/${imdbId}/img`);
    }
    return urls.map(moderatedArtwork);
  }
  function fallbackTone(title) {
    let h = 0; const s = String(title || "X");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return `linear-gradient(155deg, hsl(${h}, 32%, 28%), hsl(${(h + 28) % 360}, 28%, 16%))`;
  }
  let heroSlideTimer = 0;
  let heroBackdropStop = null;
  const clearHeroSlideTimer = () => { if (heroSlideTimer) { clearInterval(heroSlideTimer); heroSlideTimer = 0; } if (heroBackdropStop) { heroBackdropStop(); heroBackdropStop = null; } };

  function isExplicitMediaText(text) {
    return Boolean(text && TRENDING_EXPLICIT_TEXT_RE.test(String(text)));
  }
  function getAdultBlurState(item) {
    if (isAdminNow() || !item || typeof item !== "object") return { blur: false, strict: false };
    const titleStr = String(item.title || "");
    const plotStr = String(item.plot || "");
    const explicitHit = isRestrictedExplicitTitle(item)
      || TRENDING_EXPLICIT_TITLE_RE.test(titleStr)
      || (item.altTitle && TRENDING_EXPLICIT_TITLE_RE.test(String(item.altTitle)))
      || isExplicitMediaText(`${titleStr} ${plotStr}`)
      || (Array.isArray(item.genres) && item.genres.some(g => TRENDING_EXPLICIT_GENRE_RE.test(String(g || "").trim())))
      ;
    return { blur: explicitHit, strict: explicitHit };
  }
  function getEpisodeBlurState(ep, showItem) {
    if (isAdminNow()) return false;
    if (showItem && getAdultBlurState(showItem).blur) return true;
    if (!ep) return false;
    return isExplicitMediaText(`${ep.name || ""} ${ep.summary || ""}`);
  }
  function renderPosterInner(rawUrls, fallbackText, subText = "", targetWidth = 240, imdbId = null, adultItem = null, imgOpts = null) {
    const init = (String(fallbackText || "?").trim()[0] || "?").toUpperCase();
    const fb = `<div class="mr-poster-fb" style="background:${fallbackTone(fallbackText)}"><b>${esc(init)}</b>${subText ? `<span>${esc(subText)}</span>` : ""}</div>`;
    const keepOrd = Boolean(imgOpts?.preserveOrder);
    const distinctRot = collectDistinctPosters(rawUrls, targetWidth, !keepOrd);
    const cands = buildImageCandidates(distinctRot.length ? [...distinctRot, ...(Array.isArray(rawUrls) ? rawUrls : [rawUrls])] : rawUrls, targetWidth, imdbId);
    const ad = adultItem ? getAdultBlurState(adultItem) : { blur: false };
    if (!cands.length) return fb;
    const rest = cands.slice(1);
    const eager = Boolean(imgOpts?.eager);
    const searchThumbAttr = imgOpts?.searchSuggestion ? ' data-mr-search-thumb onload="window.__movieSuggestionThumbLoad(this)"' : "";
    const rotAttr = distinctRot.length > 1 && !imgOpts?.searchSuggestion ? ` data-mr-rot-pool="${esc(JSON.stringify(distinctRot.map(moderatedArtwork)))}"` : "";
    return `${fb}<img src="${esc(cands[0])}"${rest.length ? ` data-fallbacks="${esc(rest.join("||"))}"` : ""}${rotAttr}${searchThumbAttr} class="${ad.blur ? "mr-adult-blur" : ""}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="${eager ? "sync" : "async"}" referrerpolicy="no-referrer" onerror="window.__movieImgFallback(this)" />`;
  }
  function renderCastPhoto(rawUrlOrList, name, role = "") {
    const init = esc((String(name || "?").trim()[0] || "?").toUpperCase());
    const nk = normStr(name);
    const cachedUrl = wikiCastPhotoCache.get(nk) || "";
    const base = `<span class="mr-cast-init">${init}</span>`;
    const listIn = [...(Array.isArray(rawUrlOrList) ? rawUrlOrList : [rawUrlOrList]), cachedUrl].filter(Boolean);
    const cands = buildImageCandidates(listIn, 220, null);
    if (!cands.length) return base;
    const rest = cands.slice(1);
    return `${base}<img src="${esc(cands[0])}"${rest.length ? ` data-fallbacks="${esc(rest.join("||"))}"` : ""} data-cast-name="${esc(name)}"${role ? ` data-cast-role="${esc(role)}"` : ""} alt="${esc(name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="window.__movieImgFallback(this)" />`;
  }
  function renderThumbImg(rawUrl, code, blurAdult = false, imgOpts = null) {
    const base = `<span>${esc(code)}</span>`;
    const cands = buildImageCandidates(rawUrl, 200, null);
    if (!cands.length) return base;
    const rest = cands.slice(1);
    const useBlur = Boolean(!isAdminNow() && blurAdult);
    const eager = Boolean(imgOpts?.eager);
    return `${base}<img src="${esc(cands[0])}"${rest.length ? ` data-fallbacks="${esc(rest.join("||"))}"` : ""} class="${useBlur ? "mr-adult-blur" : ""}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="${eager ? "sync" : "async"}" referrerpolicy="no-referrer" onerror="window.__movieImgFallback(this)" />`;
  }

  const PRESERVABLE_IMG_SEL = ".mr-req-poster img:not(.mr-rot-standby), .mr-ep-thumb img, .mr-hero-poster img:not(.mr-rot-standby), .mr-card-poster img:not(.mr-rot-standby)";
  function collectLoadedImgMap(rootEl, poolOut = null) {
    const pool = poolOut || new Map();
    if (!rootEl || typeof rootEl.querySelectorAll !== "function") return pool;
    rootEl.querySelectorAll(PRESERVABLE_IMG_SEL).forEach(img => {
      const src = img.getAttribute("src") || "";
      if (!src || !img.complete || img.naturalWidth <= 0) return;
      let arr = pool.get(src);
      if (!arr) { arr = []; pool.set(src, arr); }
      arr.push(img);
    });
    return pool;
  }
  function mountHtmlPreservingLoadedImgs(container, nextHtml, externalPool = null) {
    if (!container) return;
    const pool = new Map();
    if (externalPool && externalPool.size) {
      externalPool.forEach((arr, k) => { if (arr?.length) pool.set(k, [...arr]); });
    }
    collectLoadedImgMap(container, pool);
    const tmp = document.createElement("div");
    tmp.innerHTML = nextHtml;
    if (pool.size) {
      tmp.querySelectorAll(PRESERVABLE_IMG_SEL).forEach(newImg => {
        const src = newImg.getAttribute("src") || "";
        const q = pool.get(src);
        const oldImg = q && q.length ? q.shift() : null;
        if (!oldImg) return;
        oldImg.className = newImg.className;
        oldImg.alt = newImg.alt || "";
        if (newImg.hasAttribute("data-fallbacks")) oldImg.setAttribute("data-fallbacks", newImg.getAttribute("data-fallbacks"));
        else oldImg.removeAttribute("data-fallbacks");
        if (newImg.hasAttribute("data-mr-rot-pool") && !oldImg.hasAttribute("data-mr-rot-pool")) oldImg.setAttribute("data-mr-rot-pool", newImg.getAttribute("data-mr-rot-pool"));
        oldImg.setAttribute("loading", newImg.getAttribute("loading") || "eager");
        oldImg.setAttribute("decoding", newImg.getAttribute("decoding") || "sync");
        newImg.replaceWith(oldImg);
      });
    }
    container.replaceChildren(...tmp.childNodes);
  }

  function parseVoteCount(raw) {
    if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
    const text = String(raw ?? "").trim().replace(/,/g, "");
    const match = text.match(/^(\d+(?:\.\d+)?)\s*([KMB])?$/i);
    if (!match) return null;
    const factor = ({ K: 1e3, M: 1e6, B: 1e9 })[String(match[2] || "").toUpperCase()] || 1;
    const value = Number(match[1]) * factor;
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  }
  function formatVotes(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num <= 0) return "";
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M votes`;
    if (num >= 1000) return `${Math.round(num / 1000)}K votes`;
    return `${num} votes`;
  }
  function parseDurationToMinutes(val) {
    if (val == null || val === "") return null;
    if (typeof val === "number") { if (!Number.isFinite(val) || val <= 0) return null; return val > 500 ? Math.round(val / 60) : Math.round(val); }
    const s = String(val).trim();
    const iso = s.match(/^PT(?:(\d+)H)?(?:(\d+)M)?/i);
    if (iso) { const mins = (iso[1] ? parseInt(iso[1], 10) * 60 : 0) + (iso[2] ? parseInt(iso[2], 10) : 0); return mins > 0 ? mins : null; }
    const hm = s.match(/(\d+)\s*h(?:ours?|rs?)?\s*(\d+)?\s*m?/i);
    if (hm) return parseInt(hm[1], 10) * 60 + (hm[2] ? parseInt(hm[2], 10) : 0);
    const mm = s.match(/(\d+)\s*(?:min|m\b)/i);
    if (mm) return parseInt(mm[1], 10);
    const num = Number(s);
    if (Number.isFinite(num) && num > 0) return num > 500 ? Math.round(num / 60) : Math.round(num);
    return null;
  }
  function formatRuntimeMinutes(val) {
    const n = parseDurationToMinutes(val);
    if (!n) return typeof val === "string" && /[a-z]/i.test(val) && val !== "N/A" ? val : null;
    return n >= 60 ? `${Math.floor(n / 60)}h ${n % 60 ? `${n % 60}m` : ""}`.trim() : `${n}m`;
  }
  function isUpcomingDate(airdate) {
    if (!airdate) return true;
    const m = String(airdate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      return `${m[1]}-${m[2]}-${m[3]}` > today;
    }
    const yOnly = String(airdate).match(/^(\d{4})$/);
    if (yOnly) return parseInt(yOnly[1], 10) > new Date().getFullYear();
    return true;
  }

  function buildEpReleaseProbe(parentItem, epData) {
    return {
      type: "episode",
      _isEpisodeCheck: true,
      title: epData?.name || "",
      airDate: epData?.airdate || epData?.airDate || "",
      parentYear: parentItem?.year || null,
      parentStatus: parentItem?.status || "",
      parentStatusKey: parentItem?.statusObj?.key || ""
    };
  }

  function getUnreleasedInfo(item) {
    const ok = { blocked: false, reason: "", label: "", btnText: "", msg: "" };
    if (!item) return ok;
    const now = new Date();
    const curYr = now.getFullYear();
    const todayIso = `${curYr}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const parseIsoDay = (raw) => {
      const m = String(raw || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
    };
    const parseYear = (raw) => {
      const m = String(raw || "").trim().match(/^(\d{4})(?:-\d{2}-\d{2})?$/);
      return m ? parseInt(m[1], 10) : 0;
    };
    const isEp = item.type === "episode" || item._isEpisodeCheck === true;
    const rawAir = String(item.airDate || item.airdate || item.released || "").trim();
    const airIso = parseIsoDay(rawAir);
    const airYr = parseYear(rawAir);

    if (isEp) {
      const titleStr = String(item.title || item.name || "").trim();
      const parentStKey = String(item.parentStatusKey || item.statusObj?.key || "").toLowerCase();
      const parentStatusRaw = String(item.parentStatus || item.status || "").trim();
      const parentYr = parseInt(item.parentYear || item.year || 0, 10) || 0;
      const isTbaName = /^(?:tba|tbd|to be announced)$/i.test(titleStr);
      let blocked = false;
      let dateLabel = "";
      if (airIso) {
        if (airIso > todayIso) {
          blocked = true;
          dateLabel = formatShortDate(airIso) || airIso;
        }
      } else if (airYr) {
        if (airYr > curYr) {
          blocked = true;
          dateLabel = String(airYr);
        }
      } else {
        const parentTbd = parentStKey === "tbd" || /\b(upcoming|in development|planned|announced|tbd)\b/i.test(parentStatusRaw);
        if (parentTbd || parentYr > curYr || (isTbaName && parentStKey !== "ended")) {
          blocked = true;
          if (parentYr > curYr) dateLabel = String(parentYr);
        }
      }
      if (!blocked) return ok;
      const whenTxt = dateLabel ? ` (${dateLabel} ko release hoga)` : "";
      return {
        blocked: true,
        reason: "episode-unreleased",
        dateLabel,
        label: dateLabel ? `Unreleased (${dateLabel})` : "Unreleased episode",
        btnText: "⏳ Soon",
        msg: `⏳ Ye episode abhi release nahi hua hai${whenTxt}. Release hone ke baad hi request kar sakte hain.`
      };
    }

    const eps = Array.isArray(item._episodes) ? item._episodes : [];
    const hasAiredEp = eps.some(ep => {
      const d = parseIsoDay(ep?.airdate || ep?.airDate);
      if (d) return d <= todayIso;
      const ey = parseYear(ep?.airdate || ep?.airDate);
      return ey > 0 && ey < curYr;
    });
    if (hasAiredEp) return ok;

    const hasFutureEp = eps.some(ep => {
      const d = parseIsoDay(ep?.airdate || ep?.airDate);
      if (d) return d > todayIso;
      const ey = parseYear(ep?.airdate || ep?.airDate);
      return ey > curYr;
    });
    const yr = parseInt(item.year || 0, 10) || 0;
    const rawStatus = String(item.status || item.releaseInfo || "").trim();
    const stKey = String(item.statusObj?.key || "").toLowerCase();
    const kindWord = item.type === "movie" ? "movie" : "show";
    let blocked = false;
    let dateLabel = "";

    if (airIso && airIso > todayIso) {
      blocked = true;
      dateLabel = formatShortDate(airIso) || airIso;
    } else if (airYr && airYr > curYr) {
      blocked = true;
      dateLabel = String(airYr);
    } else if (yr > curYr) {
      blocked = true;
      dateLabel = String(yr);
    } else if (stKey === "tbd" || /\b(in development|in production|post production|pre-production|planned|rumored|announced|upcoming|to be determined)\b/i.test(rawStatus)) {
      blocked = true;
      if (airIso) dateLabel = formatShortDate(airIso) || airIso;
      else if (yr >= curYr) dateLabel = String(yr);
    } else if ((item.type === "series" || item.type === "anime") && eps.length > 0 && (hasFutureEp || yr >= curYr)) {
      blocked = true;
      const firstFuture = eps.find(ep => {
        const d = parseIsoDay(ep?.airdate || ep?.airDate);
        return d && d > todayIso;
      });
      if (firstFuture) dateLabel = formatShortDate(firstFuture.airdate || firstFuture.airDate) || "";
      else if (yr >= curYr) dateLabel = String(yr);
    }

    if (!blocked) return ok;
    const whenTxt = dateLabel ? ` (${dateLabel})` : "";
    return {
      blocked: true,
      reason: "title-unreleased",
      dateLabel,
      label: dateLabel ? `Upcoming (${dateLabel})` : "Not yet released",
      btnText: dateLabel ? `⏳ Upcoming (${dateLabel})` : "⏳ Upcoming",
      msg: `⏳ Ye ${kindWord} abhi theaters ya OTT pe release nahi hui hai${whenTxt}. Release hone ke baad hi request kar sakte hain.`
    };
  }
  function formatShortDate(dateStr) {
    if (!dateStr) return "TBA";
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }
  function formatExpiryLeft(expiresAt, createdAt, nowMs = Date.now()) {
    const created = Number(createdAt || 0);
    const exp = created > 0 ? Math.min(Number(expiresAt) || (created + MOVIE_REQ_TTL_MS), created + MOVIE_REQ_TTL_MS) : (Number(expiresAt) || (nowMs + MOVIE_REQ_TTL_MS));
    const rem = exp - nowMs;
    if (rem <= 0) return "Expired";
    const hrs = Math.floor(rem / 3600000);
    if (hrs >= 24) {
      const days = Math.floor(hrs / 24);
      const rH = hrs % 24;
      return `${days}d ${rH}h left`;
    }
    if (hrs >= 1) {
      const rM = Math.floor((rem % 3600000) / 60000);
      return `${hrs}h ${rM}m left`;
    }
    const mins = Math.floor(rem / 60000);
    if (mins >= 1) return `${mins}m left`;
    return `${Math.max(1, Math.ceil(rem / 1000))}s left`;
  }
  function formatReqDateMMDDYY(ts) {
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return "--/--/--";
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const yy = String(d.getFullYear()).slice(-2);
    return `${mm}/${dd}/${yy}`;
  }
  function formatReqTimeHHMMSS(ts) {
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return "--:--:--";
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mi}:${ss}`;
  }
  function getFlipSlotText(createdAt, expiresAt, phase = 0, nowMs = Date.now()) {
    const p = ((phase % 3) + 3) % 3;
    if (p === 1) return `📅 ${formatReqDateMMDDYY(createdAt)}`;
    if (p === 2) return `🕒 ${formatReqTimeHHMMSS(createdAt)}`;
    return `⏱ ${formatExpiryLeft(expiresAt, createdAt, nowMs)}`;
  }
  function renderReqTimeFlipSlotHTML(createdAt, expiresAt) {
    const cTs = Number(createdAt || Date.now());
    const eTs = cTs + MOVIE_REQ_TTL_MS;
    const exp = Number(expiresAt) ? Math.min(Number(expiresAt), eTs) : eTs;
    const txt = getFlipSlotText(cTs, exp, 0);
    return `<span class="mr-ep-flip-slot" data-mr-ep-flip data-req-created="${cTs}" data-req-exp="${exp}" data-flip-phase="0" title="Auto-delete left · Date (MM/DD/YY) · Time (HH:MM:SS)"><span class="mr-ep-flip-val">${esc(txt)}</span></span>`;
  }
  function formatReqTime(ts) {
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
  }
  function formatYearDisplay(item) {
    if (!item.year) return item.releaseInfo || "";
    if (item.endYear && item.endYear !== item.year) return `${item.year}–${item.endYear}`;
    if (item.releaseInfo && /[–-]/.test(item.releaseInfo)) return item.releaseInfo;
    return String(item.year);
  }
  function formatSeasonsEpsShort(item) {
    const p = [];
    if (item.seasonsCount) p.push(`${item.seasonsCount}S`);
    if (item.episodesCount) p.push(`${item.episodesCount} Eps`);
    return p.join(" · ");
  }
  function parseYearFromReleaseInfo(info) {
    if (!info) return { year: null, endYear: null };
    const m = String(info).match(/(\d{4})(?:\s*[–-]\s*(\d{4})?)?/);
    return m ? { year: parseInt(m[1], 10), endYear: m[2] ? parseInt(m[2], 10) : null } : { year: null, endYear: null };
  }

  function showStatusStrength(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return 0;
    if (/\b(running|returning|returning series|airing|currently airing|ongoing|continuing|releasing|in series|ended|finished|completed|complete|concluded|finished airing)\b/.test(s) || /cancel+ed/.test(s)) return 3;
    if (/in production|planned|upcoming|not yet aired|not yet released|post production|pre-production|announced|hiatus/.test(s)) return 2;
    if (/to be determined|to be decided|\btbd\b|\btba\b/.test(s)) return 1;
    return 1;
  }
  function normalizeShowStatus(raw, item = null) {
    const s = String(raw || "").trim().toLowerCase();
    if (/\b(ended|finished|completed|complete|concluded|finished airing)\b/.test(s)) return { key: "ended", label: "Ended", cls: "st-ended" };
    if (/cancel+ed/.test(s)) return { key: "cancelled", label: "Cancelled", cls: "st-ended" };
    if (/\b(running|returning|returning series|airing|currently airing|ongoing|continuing|releasing|in series)\b/.test(s)) return { key: "ongoing", label: "Ongoing", cls: "st-ongoing" };
    if (item && (item.type === "series" || item.type === "anime") && /to be determined|to be decided|\btbd\b|\btba\b/.test(s)) {
      const curYrT = new Date().getFullYear();
      if (item.releaseInfo && /[–-]\s*$/.test(item.releaseInfo) && (!item.year || item.year <= curYrT) && (Number(item.seasonsCount) >= 2 || (Array.isArray(item._episodes) && item._episodes.length >= 2))) {
        return { key: "ongoing", label: "Ongoing", cls: "st-ongoing" };
      }
    }
    if (/to be determined|to be decided|\btbd\b|\btba\b|in development|in production|planned|not yet aired|not yet released|upcoming|post production|pre-production|announced|hiatus/.test(s)) {
      return { key: "tbd", label: /upcoming|not yet|announced|planned|post/.test(s) ? "Upcoming" : "To Be Decided", cls: "st-tbd" };
    }
    if (item && (item.type === "series" || item.type === "anime")) {
      const curYr = new Date().getFullYear();
      if (item.endYear && item.endYear < curYr) return { key: "ended", label: "Ended", cls: "st-ended" };
      if (item.year && item.year > curYr) return { key: "tbd", label: "Upcoming", cls: "st-tbd" };
      if (item.releaseInfo && /[–-]\s*$/.test(item.releaseInfo)) return { key: "ongoing", label: "Ongoing", cls: "st-ongoing" };
      if (item.releaseInfo && /\d{4}\s*[–-]\s*\d{4}/.test(item.releaseInfo)) {
        const m = item.releaseInfo.match(/[–-]\s*(\d{4})/);
        if (m) {
          const ey = parseInt(m[1], 10);
          const hasFuture = Array.isArray(item._episodes) && item._episodes.some(ep => ep?.airdate && isUpcomingDate(ep.airdate));
          if (ey < curYr || (ey === curYr && !hasFuture)) return { key: "ended", label: "Ended", cls: "st-ended" };
        }
      }
      if (Array.isArray(item._episodes) && item._episodes.some(ep => ep?.airdate && isUpcomingDate(ep.airdate))) return { key: "ongoing", label: "Ongoing", cls: "st-ongoing" };
    }
    if (item && item.type === "movie") {
      const curYr = new Date().getFullYear();
      if (item.year && item.year > curYr) return { key: "tbd", label: "Upcoming", cls: "st-tbd" };
      if (item.airDate && isUpcomingDate(item.airDate)) return { key: "tbd", label: "Upcoming", cls: "st-tbd" };
      if (/released/.test(s)) return { key: "released", label: "Released", cls: "st-released" };
    }
    return null;
  }


  const FORCE_CLOSE_MS = 50 * 24 * 60 * 60 * 1000;
  let ageCountdownTimer = 0;
  const clearAgeCountdownTimer = () => { if (ageCountdownTimer) { clearInterval(ageCountdownTimer); ageCountdownTimer = 0; } };

  function agePriorityFromSource(src) {
    const s = String(src || "").trim();
    if (/imdb\s*in\b/i.test(s)) return 110;
    if (/imdb/i.test(s)) return 100;
    if (/justwatch\s*in|cbfc\s*\(?in\)?/i.test(s)) return 85;
    if (/justwatch/i.test(s)) return 80;
    if (/omdb/i.test(s)) return 70;
    if (/tmdb|cinemeta/i.test(s)) return 60;
    if (/mpa|bbfc|fsk|ifco|kijk|kavi|wikidata/i.test(s)) return 50;
    return 40;
  }
  function normalizeAge(raw, src = "") {
    if (!raw) return null;
    const s = String(raw).trim();
    if (!s) return null;
    const clean = s
      .replace(/^(?:india|in|usa|us|united states|uk|gb|united kingdom|canada|ca|australia|au|germany|de|france|fr|japan|jp|ireland|ie|cbfc|mpa|mpaa|bbfc|fsk|ifco|cert(?:ificate)?|rated)\s*[:\-–]\s*/i, "")
      .replace(/^rated\s+/i, "")
      .replace(/\s*\([^)]*(?:violence|language|nudity|profanity|sex|drugs|mild|moderate|strong|gore|thematic|tv|film|re-rated|edited|extended|certificate)[^)]*\)\s*/gi, " ")
      .replace(/\s+/g, " ").trim();
    const u = clean.toUpperCase().replace(/\s+/g, " ");
    if (!u || /^(N\/A|NA|NOT RATED|UNRATED|NR|UNKNOWN|NONE|TBC|TBA|UNCLASSIFIED|EXEMPT|PENDING|NOT APPLICABLE|TV-NR|E|CLEAN|EXPLICIT|UNSPECIFIED|-|—)$/i.test(u)) return null;
    if (/^(?:[QP]\d{3,}|(?:TT|NM)\d{5,})$/i.test(u) || /https?:\/\/|wikidata\.org|[{}<>[\]=]/i.test(s) || (/^\d+$/.test(u) && Number(u) > 21)) return null;
    const prio = agePriorityFromSource(src);
    const makeAge = (short, minAge, tier, meaning, guide) => ({ short, minAge, tier, meaning, guide, prio, src: src || "", raw: s });
    if (/^(?:R|TV-MA|MA17|R-17|NC-17)$/.test(u)) {
      const minimum = u === "NC-17" ? 18 : 17;
      return makeAge(u, minimum, "adult", "Mature certificate", "Age guidance varies by country and provider.");
    }
    if (u.includes("RX") || u.includes("NC-17") || u.includes("NC17") || u.includes("TV-MA") || u === "TVMA" || u.includes("R-17") || u.includes("R18") || u.includes("18+") || u === "18" || u === "18A" || u === "R" || u === "A" || u === "X" || u === "M18" || u === "R21" || u.includes("FSK 18") || u.includes("U/A 18") || u.includes("UA 18") || u.includes("UA18") || u.includes("17+") || u.includes("ADULT") || u === "S" || u.startsWith("R -") || u.startsWith("R+") || u === "BBFC 18" || u === "MA17") {
      if (u === "A" || u.includes("U/A 18") || u.includes("UA 18") || u.includes("UA18")) {
        return makeAge("A (18+)", 18, "adult", "Adults Only — 18+ ke liye", "Sirf Adults (18+ viewers) ke liye suitable hai.");
      }
      if (u.includes("R-17") || u.includes("17+") || u.startsWith("R -") || u === "MA17") {
        return makeAge("17+", 17, "adult", "Mature — 17+ viewers ke liye", "17 saal ya usse bade viewers ke liye suitable hai.");
      }
      return makeAge("18+", 18, "adult", "Adults Only — Mature content", "Sirf Adults (18+ viewers) ke liye suitable hai.");
    }
    if (u.includes("U/A 16") || u.includes("UA 16") || u.includes("UA16") || u.includes("U/A16") || u.includes("U/A-16") || u === "16" || u === "16+" || u === "15" || u === "15+" || u === "15A" || u.includes("MA15") || u.includes("MA 15") || u.includes("R15") || u.includes("R16") || u.includes("FSK 16") || u === "BBFC 15" || u === "VM14") {
      const is15 = u.includes("15") && !u.includes("16");
      const code = (u.includes("UA") || u.includes("U/A")) ? "U/A 16+" : (is15 ? "15+" : "16+");
      const minAge = is15 ? 15 : 16;
      return makeAge(code, minAge, "teen", `${minAge}+ Teens & Adults ke liye`, `${minAge} saal aur usse bade viewers dekh sakte hain.`);
    }
    if (u.includes("PG-13") || u === "PG13" || u.includes("TV-14") || u === "TV14" || u.includes("TV-13") || u.includes("U/A 13") || u.includes("UA 13") || u.includes("UA13") || u.includes("U/A13") || u.includes("U/A-13") || u.includes("U/A 12") || u.includes("UA12") || u === "UA" || u === "U/A" || u === "12" || u === "12A" || u === "12+" || u === "13" || u === "13+" || u === "14" || u === "14+" || u === "14A" || u.includes("PG-12") || u === "PG12" || u === "M" || u === "M/PG" || u.includes("FSK 12") || u.includes("TEENS 13") || u.includes("BBFC 12") || u === "R13" || u === "10+" || u === "11+") {
      if (u.includes("TV-14") || u === "TV14" || u === "14+" || u === "14A" || u === "14") {
        return makeAge("14+", 14, "teen", "14+ Teens — Parental guidance", "14 saal aur usse bade viewers dekh sakte hain (guidance advised).");
      }
      if (u === "UA" || u === "U/A" || u.includes("U/A 13") || u.includes("UA 13") || u.includes("UA13") || u.includes("U/A13") || u.includes("U/A-13") || u.includes("U/A 12") || u.includes("UA12")) {
        return makeAge(u === "UA" || u === "U/A" ? "U/A" : "U/A 13+", 13, "teen", "Parental Guidance — 13+ suitable", "13+ bacche parents ke guidance me dekh sakte hain.");
      }
      if (u === "12A" || u === "12" || u === "12+" || u.includes("PG-12") || u === "PG12" || u.includes("FSK 12") || u === "BBFC 12") {
        return makeAge("12+", 12, "teen", "12+ Pre-teens — Guidance advised", "12 saal aur usse bade viewers dekh sakte hain.");
      }
      return makeAge("13+", 13, "teen", "13+ Teens — Parental guidance", "13+ teens aur adults dekh sakte hain (parental guidance advised).");
    }
    if (u.includes("U/A 7") || u.includes("UA 7") || u.includes("UA7") || u.includes("U/A7") || u.includes("U/A-7") || u.includes("TV-Y7") || u === "TVY7" || u.includes("TV-PG") || u === "TVPG" || u === "PG" || u.startsWith("PG -") || u === "PG-8" || u === "7+" || u === "7" || u === "6" || u.includes("FSK 6") || u === "U/PG") {
      const code = (u.includes("U/A") || u.includes("UA")) ? "U/A 7+" : (u.includes("PG") ? "PG (7+)" : "7+");
      return makeAge(code, 7, "all", "Family Friendly — 7+ safe", "7+ bachche family ke saath aaram se dekh sakte hain.");
    }
    if (u === "G" || u === "U" || u.includes("TV-G") || u === "TVG" || u.includes("TV-Y") || u === "TVY" || u.includes("ALL AGES") || u.includes("FSK 0") || u === "AL" || u === "APPROVED" || u === "PASSED" || u === "GP" || u === "0+" || u === "0" || u === "L") {
      return makeAge(u === "U" ? "U (All Ages)" : "All Ages", 0, "all", "Universal — Sabhi age ke liye", "Sabhi age ke log (kids & family) bina dikkat dekh sakte hain.");
    }
    if (/^(?:[A-Z]{1,4}\s*[-\/]?\s*\d{1,2}\+?|\d{1,2}\+|U\/A(?:\s*\d{1,2}\+?)?|[A-Z]{1,3}-\d{1,2})$/i.test(u)) {
      return makeAge(clean.slice(0, 28), 13, "teen", `Certificate: ${clean.slice(0, 16)}`, `Ye title ${clean} category me listed hai.`);
    }
    return null;
  }
  function sanitizeAgeDisplay(age) {
    if (!age) return null;
    if (typeof age === "string") return normalizeAge(age);
    const rawBlob = `${age.raw || ""} ${age.short || ""} ${age.meaning || ""} ${age.guide || ""}`;
    if (/\b(?:[QP]\d{3,}|(?:tt|nm)\d{5,})\b/i.test(rawBlob) || /https?:\/\//i.test(rawBlob)) return null;
    const cleanedShort = String(age.short || "").replace(/\s*\((?:TV-MA|TV-14|TV-PG|TV-Y7|TV-G|PG-13|NC-17|R|PG)\)/gi, "").trim();
    if (/TV-MA|OMDb|TMDB|IMDb|Cinemeta|Wikidata|JustWatch/i.test(`${age.short || ""} ${age.meaning || ""} ${age.guide || ""}`) || typeof age.minAge !== "number") {
      const reparsed = normalizeAge(age.raw || cleanedShort || age.short, age.src || "");
      if (reparsed) return reparsed;
    }
    return {
      short: cleanedShort || age.short || "U/A",
      minAge: typeof age.minAge === "number" ? age.minAge : 0,
      tier: age.tier || "teen",
      meaning: age.meaning || age.guide || "",
      guide: age.guide || age.meaning || "",
      prio: typeof age.prio === "number" ? age.prio : agePriorityFromSource(age.src || ""),
      src: age.src || "",
      raw: age.raw || ""
    };
  }
  function getAgeCountdownParts(nowDate, unlockDate) {
    if (!nowDate || !unlockDate || nowDate >= unlockDate) return null;
    let years = unlockDate.getFullYear() - nowDate.getFullYear();
    let months = unlockDate.getMonth() - nowDate.getMonth();
    let test = new Date(nowDate.getFullYear() + years, nowDate.getMonth() + months, nowDate.getDate(), nowDate.getHours(), nowDate.getMinutes(), nowDate.getSeconds());
    if (test > unlockDate) {
      months -= 1;
      if (months < 0) { years -= 1; months += 12; }
      test = new Date(nowDate.getFullYear() + years, nowDate.getMonth() + months, nowDate.getDate(), nowDate.getHours(), nowDate.getMinutes(), nowDate.getSeconds());
    }
    if (months < 0) { years -= 1; months += 12; }
    const remMs = Math.max(0, unlockDate.getTime() - test.getTime());
    const secTotal = Math.floor(remMs / 1000);
    const weeks = Math.floor(secTotal / (7 * 86400));
    let r = secTotal % (7 * 86400);
    const days = Math.floor(r / 86400); r %= 86400;
    const hours = Math.floor(r / 3600); r %= 3600;
    const minutes = Math.floor(r / 60);
    const seconds = r % 60;
    return { years, months, weeks, days, hours, minutes, seconds };
  }
  function getMediaTypeLabel(item, forParent = false) {
    const type = String(item?.type || "").trim().toLowerCase();
    if (type === "episode" && forParent) {
      const parent = String(item?.parentType || "").trim().toLowerCase();
      return parent === "anime" ? "anime" : "series";
    }
    return ({movie:"movie", series:"series", anime:"anime", "anime movie":"anime movie", episode:"episode"})[type] || "show";
  }
  function displayMediaType(item, forParent = false) {
    const label = getMediaTypeLabel(item, forParent);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  function formatAgeCountdownText(nowDate, unlockDate, typeLabel = "show") {
    const p = getAgeCountdownParts(nowDate, unlockDate);
    if (!p) return "";
    const parts = [];
    const push = (n, s, pl) => { if (n > 0) parts.push(`${n} ${n === 1 ? s : pl}`); };
    push(p.years, "year", "years");
    push(p.months, "month", "months");
    push(p.weeks, "week", "weeks");
    push(p.days, "day", "days");
    push(p.hours, "hour", "hours");
    push(p.minutes, "minute", "minutes");
    parts.push(`${p.seconds} ${p.seconds === 1 ? "second" : "seconds"}`);
    return `You can request this ${typeLabel} in ${parts.join(" ")}`;
  }
  function buildAgeDatePills(p) {
    if (!p) return [];
    const pills = [];
    if (p.years > 0) pills.push({ v: p.years, l: p.years === 1 ? "year" : "years" });
    if (p.months > 0) pills.push({ v: p.months, l: p.months === 1 ? "month" : "months" });
    if (p.weeks > 0) pills.push({ v: p.weeks, l: p.weeks === 1 ? "week" : "weeks" });
    if (p.days > 0) pills.push({ v: p.days, l: p.days === 1 ? "day" : "days" });
    return pills;
  }
  function renderAgeCountdownInnerHTML(nowDate, unlockDate) {
    const p = getAgeCountdownParts(nowDate, unlockDate);
    if (!p) return "";
    const pills = buildAgeDatePills(p);
    const sig = pills.map(x => `${x.v}${x.l[0]}`).join(",");
    const sep = `<span class="mr-age-sep" aria-hidden="true">·</span>`;
    const dateHtml = pills.length
      ? pills.map(x => `<span class="mr-age-part"><b>${x.v}</b> ${x.l}</span>`).join(sep) + sep
      : "";
    const hms = `${String(p.hours).padStart(2, "0")}:${String(p.minutes).padStart(2, "0")}:${String(p.seconds).padStart(2, "0")}`;
    return `<div class="mr-age-cd-bar" data-mr-cd-sig="${sig}"><span class="mr-watch-ico" aria-hidden="true">⏱</span>${dateHtml}<span class="mr-age-hms" data-mr-age-watch data-mr-wt>${hms}</span></div>`;
  }
  function patchAgeCountdownEl(el, gate) {
    if (!el || !gate?.unlockDate) return;
    const p = getAgeCountdownParts(new Date(), gate.unlockDate);
    if (!p) return;
    const pills = buildAgeDatePills(p);
    const sig = pills.map(x => `${x.v}${x.l[0]}`).join(",");
    const bar = el._bar || (el._bar = el.querySelector("[data-mr-cd-sig]"));
    if (!bar || bar.getAttribute("data-mr-cd-sig") !== sig) {
      el._bar = null;
      el._ageWatch = null;
      el.innerHTML = renderAgeCountdownInnerHTML(new Date(), gate.unlockDate);
      return;
    }
    const wEl = el._ageWatch || (el._ageWatch = bar.querySelector("[data-mr-age-watch]"));
    const hms = `${String(p.hours).padStart(2, "0")}:${String(p.minutes).padStart(2, "0")}:${String(p.seconds).padStart(2, "0")}`;
    if (wEl && wEl.textContent !== hms) wEl.textContent = hms;
  }
  function buildAgeGateBoxHTML(gate) {
    const isAgeLock = gate.state === "locked";
    const titleTxt = gate.state === "force"
      ? `Almost Eligible (${gate.minAge}+) · Force Request:`
      : `Age Restricted (${gate.minAge}+):`;
    const mediaLabel = esc(String(gate.typeLabel || "show").toUpperCase());
    return `<div class="mr-age-gate-box mr-warn-ptr-box${isAgeLock ? " has-btn-arrow" : " is-close"}"><div class="mr-age-gate-head"><span class="mr-age-gate-title">${titleTxt}</span> <span class="mr-age-cd-sub">YOU CAN REQUEST THIS ${mediaLabel} IN</span></div><div class="mr-age-gate-cd" data-mr-age-cd>${renderAgeCountdownInnerHTML(new Date(), gate.unlockDate)}</div>${isAgeLock ? `<span class="mr-warn-ptr-down" aria-hidden="true"></span>` : ""}</div>`;
  }
  // Verified release-specific fallback when upstream certificates are unavailable.
  const titleCertificateFallbacks = {
    tt33764258: {title:"The Odyssey", year:2026, country:"IN", certificate:"A",
      source:"India report", trailer:"xlPPOEWhxjI"}
  };
  function applyTitleCertificateFallback(item) {
    if (!item) return null;
    const id = String(item.imdbId || "").toLowerCase();
    const entry = titleCertificateFallbacks[id];
    if (!entry || item.type === "episode" || (item.year && Number(item.year) !== entry.year)) return null;
    const age = normalizeAge(entry.certificate, entry.source + " " + entry.country);
    if (age && (!item.age || certificateRegion(item.age.src) !== entry.country ||
        compareCertificates(age, item.age) > 0)) item.age = age;
    return entry;
  }
  function getAgeGateInfo(item) {
    applyTitleCertificateFallback(item);
    const age = sanitizeAgeDisplay(item?.age) || normalizeAge(item?.certification || item?.contentRating || item?.rated || "");
    const rawAge = normalizeAge(age?.raw || age?.short || item?.certification || item?.contentRating || item?.rated || "");
    return { state: "allowed", minAge: Math.max(Number(age?.minAge || 0), Number(rawAge?.minAge || 0)), text: "" };
  }
  function needsMatureConsent(item) {
    return !isAdminNow() && getAgeGateInfo(item).minAge >= 15;
  }
  const consentLanguages = {
    hi: ["Content की उम्र सीमा", "इस {type} की age rating {r} है। इसमें mature content हो सकता है। ज़रूरत होने पर माता-पिता या guardian की permission और निगरानी लें। Admin आपकी ओर से यह फैसला नहीं करता।", "मैं समझता हूँ और अपनी मर्ज़ी से इस {type} की request करता हूँ। देखने के फैसले की ज़िम्मेदारी मैं स्वीकार करता हूँ।", "वापस जाएँ", "Accept करके Request करें", "English"],
    en: ["Content age warning", "This {type} is rated {r}. It may contain mature content. If required, get permission and supervision from your parent or guardian. The admin does not make this choice for you.", "I understand and choose to request this {type}. I accept responsibility for my decision to watch it.", "Cancel", "Accept & Request", "हिंदी"],
    ta: ["வயது எச்சரிக்கை", "இந்தப் படைப்பின் வயது மதிப்பீடு {r}. இதில் பெரியவர்களுக்கான உள்ளடக்கம் இருக்கலாம். தேவைப்பட்டால் பெற்றோர் அல்லது பாதுகாவலரின் அனுமதியும் கண்காணிப்பும் பெறுங்கள். Admin உங்களுக்காக முடிவு செய்வதில்லை.", "நான் இதைப் புரிந்துகொண்டு விருப்பத்துடன் கோருகிறேன். பார்ப்பதற்கான முடிவின் பொறுப்பை ஏற்கிறேன்.", "திரும்பு", "ஏற்று கோரவும்", "தமிழ்"],
    te: ["వయస్సు హెచ్చరిక", "ఈ కంటెంట్ వయస్సు రేటింగ్ {r}. ఇందులో పెద్దల కోసం కంటెంట్ ఉండవచ్చు. అవసరమైతే తల్లిదండ్రులు లేదా సంరక్షకుల అనుమతి, పర్యవేక్షణ తీసుకోండి. Admin మీ తరఫున నిర్ణయం తీసుకోరు.", "నేను అర్థం చేసుకుని స్వచ్ఛందంగా కోరుతున్నాను. చూసే నిర్ణయానికి బాధ్యత నాదే.", "వెనక్కి", "అంగీకరించి కోరండి", "తెలుగు"],
    bn: ["বয়স সংক্রান্ত সতর্কতা", "এই কনটেন্টের বয়স রেটিং {r}। এতে প্রাপ্তবয়স্কদের বিষয় থাকতে পারে। প্রয়োজনে অভিভাবকের অনুমতি ও নজরদারি নিন। Admin আপনার হয়ে সিদ্ধান্ত নেন না।", "আমি বুঝে নিজের ইচ্ছায় অনুরোধ করছি। দেখার সিদ্ধান্তের দায়িত্ব আমি নিচ্ছি।", "ফিরুন", "সম্মতি দিয়ে অনুরোধ", "বাংলা"],
    mr: ["वयाची सूचना", "या कंटेंटचे वय रेटिंग {r} आहे. यात प्रौढांसाठी मजकूर असू शकतो. गरज असल्यास पालकांची परवानगी आणि देखरेख घ्या. Admin तुमच्यासाठी निर्णय घेत नाही.", "मला हे समजले आहे आणि मी स्वतःहून विनंती करत आहे. पाहण्याच्या निर्णयाची जबाबदारी मी स्वीकारतो/स्वीकारते.", "मागे जा", "मान्य करून विनंती", "मराठी"],
    ml: ["പ്രായ മുന്നറിയിപ്പ്", "ഈ ഉള്ളടക്കത്തിന്റെ പ്രായ റേറ്റിംഗ് {r} ആണ്. മുതിർന്നവർക്കുള്ള ഉള്ളടക്കം ഉണ്ടായേക്കാം. ആവശ്യമെങ്കിൽ രക്ഷിതാവിന്റെ അനുമതിയും മേൽനോട്ടവും തേടുക. Admin നിങ്ങൾക്കായി തീരുമാനിക്കുന്നില്ല.", "ഇത് മനസ്സിലാക്കി ഞാൻ സ്വമേധയാ ആവശ്യപ്പെടുന്നു. കാണാനുള്ള തീരുമാനത്തിന്റെ ഉത്തരവാദിത്തം ഞാൻ ഏറ്റെടുക്കുന്നു.", "തിരികെ", "അംഗീകരിച്ച് ആവശ്യപ്പെടുക", "മലയാളം"],
    kn: ["ವಯಸ್ಸಿನ ಎಚ್ಚರಿಕೆ", "ಈ ವಿಷಯದ ವಯಸ್ಸಿನ ರೇಟಿಂಗ್ {r}. ಇದರಲ್ಲಿ ವಯಸ್ಕರ ವಿಷಯ ಇರಬಹುದು. ಅಗತ್ಯವಿದ್ದರೆ ಪೋಷಕರ ಅನುಮತಿ ಮತ್ತು ಮೇಲ್ವಿಚಾರಣೆ ಪಡೆಯಿರಿ. Admin ನಿಮಗಾಗಿ ನಿರ್ಧರಿಸುವುದಿಲ್ಲ.", "ನಾನು ಇದನ್ನು ಅರ್ಥಮಾಡಿಕೊಂಡು ಸ್ವಯಂ ವಿನಂತಿಸುತ್ತಿದ್ದೇನೆ. ನೋಡುವ ನಿರ್ಧಾರದ ಜವಾಬ್ದಾರಿಯನ್ನು ಒಪ್ಪುತ್ತೇನೆ.", "ಹಿಂದಕ್ಕೆ", "ಒಪ್ಪಿ ವಿನಂತಿಸಿ", "ಕನ್ನಡ"],
    gu: ["ઉંમરની ચેતવણી", "આ કન્ટેન્ટનું વય રેટિંગ {r} છે. તેમાં પુખ્તો માટેનું કન્ટેન્ટ હોઈ શકે છે. જરૂર હોય તો માતાપિતા અથવા વાલીની પરવાનગી અને દેખરેખ લો. Admin તમારા વતી નિર્ણય લેતા નથી.", "હું સમજીને સ્વેચ્છાએ વિનંતી કરું છું. જોવાના નિર્ણયની જવાબદારી સ્વીકારું છું.", "પાછા જાઓ", "સ્વીકારી વિનંતી કરો", "ગુજરાતી"],
    pa: ["ਉਮਰ ਸੰਬੰਧੀ ਚੇਤਾਵਨੀ", "ਇਸ ਦੀ ਉਮਰ ਰੇਟਿੰਗ {r} ਹੈ। ਇਸ ਵਿੱਚ ਬਾਲਗਾਂ ਲਈ ਸਮੱਗਰੀ ਹੋ ਸਕਦੀ ਹੈ। ਲੋੜ ਪੈਣ ਤੇ ਮਾਪਿਆਂ ਦੀ ਇਜਾਜ਼ਤ ਅਤੇ ਨਿਗਰਾਨੀ ਲਵੋ। Admin ਤੁਹਾਡੇ ਵੱਲੋਂ ਫੈਸਲਾ ਨਹੀਂ ਕਰਦਾ।", "ਮੈਂ ਸਮਝ ਕੇ ਆਪਣੀ ਮਰਜ਼ੀ ਨਾਲ ਬੇਨਤੀ ਕਰਦਾ/ਕਰਦੀ ਹਾਂ। ਦੇਖਣ ਦੇ ਫੈਸਲੇ ਦੀ ਜ਼ਿੰਮੇਵਾਰੀ ਲੈਂਦਾ/ਲੈਂਦੀ ਹਾਂ।", "ਵਾਪਸ", "ਮਨਜ਼ੂਰ ਕਰਕੇ ਬੇਨਤੀ", "ਪੰਜਾਬੀ"],
    ur: ["عمر کی تنبیہ", "اس مواد کی عمر کی درجہ بندی {r} ہے۔ اس میں بالغوں کے لیے مواد ہو سکتا ہے۔ ضرورت ہو تو والدین یا سرپرست کی اجازت اور نگرانی حاصل کریں۔ Admin آپ کی طرف سے فیصلہ نہیں کرتا۔", "میں سمجھ کر اپنی مرضی سے درخواست کرتا/کرتی ہوں اور دیکھنے کے فیصلے کی ذمہ داری قبول کرتا/کرتی ہوں۔", "واپس", "قبول کرکے درخواست", "اردو"]
  };
  function consentLanguage(item) {
    const aliases = {hindi:"hi",hin:"hi",hindustani:"hi","हिन्दी":"hi","हिंदी":"hi",english:"en",eng:"en",tamil:"ta",tam:"ta",telugu:"te",tel:"te",bengali:"bn",bangla:"bn",ben:"bn",marathi:"mr",mar:"mr",malayalam:"ml",mal:"ml",kannada:"kn",kan:"kn",gujarati:"gu",guj:"gu",punjabi:"pa",pan:"pa",urdu:"ur",urd:"ur",pnb:"pa"};
    const codes = value => (Array.isArray(value) ? value : [value]).flatMap(v => String(v || "").split(/[,;/|]/))
      .map(v => v.trim().toLowerCase().replace(/\s*\([^)]*\)$/, ""))
      .map(v => aliases[v] || (consentLanguages[v] ? v : "")).filter(Boolean);
    const original = codes(item.originalLanguage || item.original_language);
    const spoken = codes(item.languages || item.language);
    if (original.includes("hi") || spoken.includes("hi")) return "hi";
    if (original.length) return original[0];
    // English is often an additional language in aggregated metadata.
    return spoken.find(c => c !== "en") || spoken[0] || "en";
  }
  async function confirmMatureRequest(item) {
    if (document.querySelector(".mr-consent-backdrop")) return false;
    let showPoster = item.type === "episode" ? (item.parentPoster || "") : (item.poster || "");
    let languageItem = item;
    let showRatingItem = item.type === "episode"
      ? {rating:item.parentRating, ratingSource:item.parentRatingSource, ratings:item.parentRatings || []} : item;
    // The request page already has the show's language. Keep it when building
    // an episode request and only consult IMDb when that information is absent.
    const hasLanguage = Boolean(item.originalLanguage || item.original_language ||
      (Array.isArray(item.languages) ? item.languages.length : item.languages || item.language));
    if (item.imdbId && (!hasLanguage || !showPoster)) {
      const d = await withCap(fetchIMDbDetails(item.imdbId, null, false), 1800).catch(() => null);
      if (d) {
        if (!hasLanguage && d.languages?.length) languageItem = {...item, languages:d.languages};
        if (item.type === "episode") {
          if (d.type === "series") showPoster = showPoster || d.poster || "";
          if (!showRatingItem?.rating && d.type === "series") showRatingItem = d;
        } else {
          if (d.type === "series") showPoster = d.poster || showPoster;
        }
      }
    }
    const age = sanitizeAgeDisplay(item.age) || normalizeAge(item.certification || item.contentRating || item.rated || "");
    const rating = age?.short || String(age?.minAge || "Mature");
    const originalLang = consentLanguage(languageItem);
    const lang = originalLang;
    return new Promise(resolve => {
      if (document.querySelector(".mr-consent-backdrop")) { resolve(false); return; }
      const previous = document.activeElement;
      const native = typeof HTMLDialogElement !== "undefined" && typeof HTMLDialogElement.prototype.showModal === "function";
      let overlay = document.createElement(native ? "dialog" : "div");
      overlay.className = "mr-consent-backdrop";
      if ((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)) overlay.classList.add("low-power");
      overlay.innerHTML = `<section class="mr-consent-panel" role="dialog" aria-modal="true" aria-labelledby="mr-consent-title">
        <header class="mr-consent-head"><span class="mr-consent-alert" aria-hidden="true"><svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3.5a1.2 1.2 0 0 1 2 0l7 12a1.2 1.2 0 0 1-1 1.8H3a1.2 1.2 0 0 1-1-1.8zM10 8v4M10 14.5h.01"/></svg></span><h2 id="mr-consent-title"><span data-consent-title></span><span data-consent-age></span></h2><button type="button" data-consent-lang><svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="8"/><path d="M2 10h16M10 2c-5 4-5 12 0 16M10 2c5 4 5 12 0 16"/></svg><span data-consent-lang-code></span></button></header>
        <div class="mr-consent-media"><div class="mr-consent-show"><div class="mr-consent-poster"></div><div class="mr-consent-info"><strong data-consent-name></strong><div data-consent-meta></div><div data-consent-ratings></div></div></div>
        <div data-consent-episode></div></div>
        <p data-consent-text></p>
        <div class="mr-consent-check-area"><label class="mr-consent-check"><input type="checkbox" data-consent-check><span data-consent-label></span></label><div class="mr-consent-error" role="status" aria-live="polite" hidden></div></div>
        <div class="mr-consent-actions"><button type="button" data-consent-cancel></button><button type="button" class="mr-consent-primary" data-consent-ok aria-disabled="true"></button></div>
      </section>`;
      const panel = overlay.firstElementChild;
      const q = sel => panel.querySelector(sel);
      const isEp = item.type === "episode";
      const showType = getMediaTypeLabel(item, true);
      const series = ["series", "anime"].includes(showType);
      const ep = isEp ? {name:item.title, image:{medium:item.poster}, airdate:item.airDate || "", runtime:item.runtime, season:item.seasonNum, number:item.episodeNum, rating:{average:item.rating,source:item.ratingSource}, ratings:item.ratings || []}
        : series && Array.isArray(item._episodes) ? (item._episodes.find(e => e.season === item.matchedSeasonNum && e.number === item.episodeNum) || item._episodes.find(e => e.image?.medium) || item._episodes[0]) : null;
      const showName = isEp ? item.parentShow || item.title : item.title;
      const showYear = isEp ? item.parentYear : item.year;
      const end = item.endYear;
      const years = showYear ? String(showYear) + (series && end && end !== showYear ? " – " + end : series && item.statusObj?.key === "ongoing" ? " – " : "") : "";
      q(".mr-consent-poster").innerHTML = renderPosterInner(showPoster ? [showPoster] : [], showName, "", 120, null, isEp ? {...item, title:item.parentShow || item.title} : item, {preserveOrder:true});
      q("[data-consent-name]").textContent = showName || "Untitled";
      q("[data-consent-meta]").textContent = [years, displayMediaType(item, true)].filter(Boolean).join(" · ");
      function putImdbCorner(container, obj) {
        if (!container) return;
        container.querySelector(".mr-consent-imdb-corner")?.remove();
        const r = bestRating(obj);
        if (!r) return;
        const badge = document.createElement("span");
        badge.className = "mr-consent-imdb-corner mr-image-rating is-" + r.kind;
        badge.setAttribute("aria-label", r.source + " " + imageRatingText(r));
        badge.textContent = imageRatingText(r);
        container.appendChild(badge);
      }
      putImdbCorner(q(".mr-consent-poster"), showRatingItem);
      if (item.imdbId && bestRating(showRatingItem)?.kind !== "imdb") {
        Promise.allSettled([fetchIMDbDetails(item.imdbId, null, false), fetchOMDbById(item.imdbId, null, false)]).then(results => {
          const entries = results.filter(x => x.status === "fulfilled" && x.value).map(x => x.value);
          const candidates = [showRatingItem, ...entries].filter(Boolean).flatMap(x => [
            ...(Array.isArray(x.ratings) ? x.ratings : []), ...(x.rating ? [{value:x.rating?.average ?? x.rating, source:x.rating?.source || x.ratingSource}] : [])
          ]);
          if (panel.isConnected) putImdbCorner(q(".mr-consent-poster"), {ratings:candidates});
        }).catch(() => {});
      }
      q("[data-consent-ratings]").innerHTML = "";
      if (ep) {
        panel.classList.add("has-episode");
        const box = q("[data-consent-episode]");
        box.className = "mr-consent-show mr-consent-ep";
        box.innerHTML = '<div class="mr-consent-ep-img"></div><div class="mr-consent-info"><strong data-ep-name></strong><div data-ep-date></div><div data-ep-ratings></div></div>';
        box.querySelector(".mr-consent-ep-img").innerHTML = renderPosterInner([ep.image?.medium, ep.image?.original].filter(Boolean), ep.name, "", 160);
        box.querySelector("[data-ep-name]").textContent = ep.name || "Episode";
        const updateEpisodeMeta = () => {
          box.querySelector("[data-ep-date]").textContent = [
            ep.season && ep.number ? "S" + ep.season + " E" + ep.number : "",
            ep.airdate ? String(ep.airdate) : "",
            formatRuntimeMinutes(ep.runtime)
          ].filter(Boolean).join(" · ");
        };
        updateEpisodeMeta();
        if (getEpisodeBlurState(ep, item)) box.querySelector(".mr-consent-ep-img img")?.classList.add("mr-adult-blur");
        putImdbCorner(box.querySelector(".mr-consent-ep-img"), ep);
        box.querySelector("[data-ep-ratings]").innerHTML = "";
        if (bestRating(ep)?.kind !== "imdb" && item.imdbId && ep.season && ep.number) {
          fetchIMDbSeasonEpisodes(item.imdbId, ep.season, null).then(episodes => {
            const match = episodes?.find(e => Number(e.number) === Number(ep.number) && Number(e.season) === Number(ep.season));
            if (!match || !box.isConnected) return;
            if (!formatRuntimeMinutes(ep.runtime) && match.runtime) { ep.runtime = match.runtime; updateEpisodeMeta(); }
            const existing = bestRating(ep), incoming = bestRating(match);
            if (incoming && (!existing || ratingRank(incoming.source) < ratingRank(existing.source))) {
              putImdbCorner(box.querySelector(".mr-consent-ep-img"), match);
            }
          }).catch(() => {});
        }
      }
      const text = q("[data-consent-text]"), langBtn = q("[data-consent-lang]"), check = q("[data-consent-check]"), ok = q("[data-consent-ok]");
      let current = lang;
      function translate() {
        const t = consentLanguages[current] || consentLanguages.en;
        panel.setAttribute("lang", current);
        q("[data-consent-title]").textContent = "CONTENT AGE WARNING";
        q("[data-consent-age]").textContent = rating;
        const typeWord = getMediaTypeLabel(item, true);
        const fill = value => value.replace("{r}", rating).replace("{type}", typeWord);
        text.textContent = fill(t[1]);
        q("[data-consent-label]").textContent = fill(t[2]);
        q("[data-consent-cancel]").textContent = "Close";
        ok.textContent = "Accept & Request";
        const target = current === "en" ? (originalLang === "en" ? "hi" : originalLang) : "en";
        q("[data-consent-lang-code]").textContent = "Translate";
        const targetName = target === "en" ? "English" : (consentLanguages[target]?.[5] || "Hindi");
        langBtn.setAttribute("aria-label", "Translate to " + targetName);
        langBtn.title = "Translate to " + targetName;
        if (!error.hidden) error.textContent = checkMessage();
      }
      function syncDock() {
        const bgScroller = (() => {
          const sels = ['#movie-detail-sheet .mr-sheet-scroll', '#movie-detail-sheet .mr-inline-mount', '#movie-portal-overlay .mr-inline-mount', '#movie-detail-sheet', '#movie-portal-overlay', '#subject-overview-popup .overflow-y-auto'];
          for (const s of sels) {
            const el = document.querySelector(s);
            if (el && el.scrollHeight > el.clientHeight + 4 && el.scrollTop > 12) return el;
          }
          const root = document.scrollingElement || document.documentElement;
          return (root && root.scrollHeight > root.clientHeight + 4 && root.scrollTop > 12) ? root : null;
        })();
        const selfScrollable = panel.scrollHeight > panel.clientHeight + 4 && panel.scrollTop > 12;
        const activeSc = selfScrollable ? panel : bgScroller;
        const topBtnEl = overlay.querySelector('[data-mr-dock-top]');
        const ringEl = overlay.querySelector('[data-mr-dock-ring]');
        const max = activeSc ? Math.max(0, activeSc.scrollHeight - activeSc.clientHeight) : 0;
        const active = Boolean(activeSc && max > 0 && activeSc.scrollTop > 12);
        topBtnEl?.classList.toggle('is-active', active);
        if (ringEl) {
          const prog = (activeSc && max > 0) ? Math.min(1, activeSc.scrollTop / max) : 0;
          ringEl.style.strokeDashoffset = (59.69 * (1 - prog)).toFixed(2);
        }
        return activeSc;
      }
      function close(value) {
        if (native && overlay.open) overlay.close();
        overlay.remove();
        previous?.focus?.();
        resolve(value);
      }
      langBtn.onclick = () => { current = current === "en" ? (originalLang === "en" ? "hi" : originalLang) : "en"; translate(); };
      const error = q(".mr-consent-error"), checkLabel = q(".mr-consent-check"), checkArea = q(".mr-consent-check-area");
      const checkMessage = () => current === "hi" ? "पहले checkbox पर tick करें।" : "Tick the checkbox first.";
      let errorTimer;
      const syncConsent = () => {
        ok.setAttribute("aria-disabled", String(!check.checked));
        if (check.checked) {
          clearTimeout(errorTimer); checkLabel.classList.remove("needs-check"); checkArea.classList.remove("needs-check");
          error.hidden = true; error.textContent = "";
        }
      };
      check.addEventListener("change", syncConsent);
      check.addEventListener("input", syncConsent);
      q("[data-consent-cancel]").onclick = () => close(false);
      ok.onclick = () => {
        if (check.checked) { close(true); return; }
        try { navigator.vibrate?.(80); } catch {}
        error.textContent = checkMessage();
        error.hidden = false;
        checkLabel.classList.remove("needs-check"); checkArea.classList.remove("needs-check");
        void checkArea.offsetWidth;
        checkLabel.classList.add("needs-check"); checkArea.classList.add("needs-check");
        clearTimeout(errorTimer);
        errorTimer = setTimeout(() => {
          checkLabel.classList.remove("needs-check"); checkArea.classList.remove("needs-check");
          error.hidden = true; error.textContent = "";
        }, 5000);
      };
      overlay.addEventListener("cancel", e => { e.preventDefault(); close(false); });
      overlay.addEventListener("click", e => { e.stopPropagation(); });
      for (const type of ["pointerdown", "pointerup", "touchstart", "touchend"]) overlay.addEventListener(type, e => e.stopPropagation(), {passive:true});
      overlay.addEventListener("keydown", e => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); close(false); }
        if (e.key === "Tab") {
          const f = Array.from(overlay.querySelectorAll("button:not(:disabled),input:not(:disabled)"));
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length-1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length-1]) { e.preventDefault(); f[0].focus(); }
        }
      });
      const consentDock = document.createElement("div");
      consentDock.className = "mr-consent-dock";
      consentDock.setAttribute("data-mr-consent-dock", "");
      consentDock.innerHTML = `<div class="mr-foot-theme-slot" data-mr-foot-theme></div><button type="button" class="mr-dock-top-btn" data-mr-dock-top aria-label="Back to top" title="Back to top"><span class="mr-dock-ring-wrap"><svg class="mr-dock-ring" viewBox="0 0 24 24" aria-hidden="true"><circle class="mr-dock-ring-track" cx="12" cy="12" r="9.5"></circle><circle class="mr-dock-ring-prog" data-mr-dock-ring cx="12" cy="12" r="9.5" stroke-dasharray="59.69" stroke-dashoffset="59.69"></circle></svg><svg class="mr-dock-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6M12 8v10"></path></svg></span><span>Top</span></button>`;
      const consentMirror = window.createThemeSwitchMirror?.("night-mode-checkbox-mr-consent");
      if (consentMirror) consentDock.querySelector("[data-mr-foot-theme]")?.appendChild(consentMirror);
      consentDock.querySelector("[data-mr-dock-top]")?.addEventListener("click", ev => {
        ev.preventDefault();
        ev.stopPropagation();
        const sc = syncDock();
        if (!sc) return;
        try {
          if (typeof sc.scrollTo === "function") sc.scrollTo({ top: 0, behavior: "smooth" });
          else sc.scrollTop = 0;
        } catch { sc.scrollTop = 0; }
        setTimeout(syncDock, 180);
      });
      panel.addEventListener("scroll", syncDock, { passive: true });
      overlay.appendChild(consentDock);
      translate();
      document.body.appendChild(overlay);
      syncDock();
      if (native) { try { overlay.showModal(); } catch { overlay.setAttribute("open",""); } }
      langBtn.focus();
    });
  }
  function renderProviderBrand(source, large = false) {
    const name = String(source || "Rating");
    const isImdb = /imdb/i.test(name);
    const isTvmaze = /tvmaze/i.test(name);
    if (isImdb) return `<span class="mr-imdb-logo mr-rating-brand mr-rating-brand-imdb${large ? " lg" : ""}">IMDb</span>`;
    if (isTvmaze) return `<span class="mr-rating-brand mr-rating-brand-tvmaze${large ? " lg" : ""}"><b>TV</b>maze</span>`;
    return `<span class="mr-rating-brand mr-rating-brand-generic${large ? " lg" : ""}">${esc(name)}</span>`;
  }
  function renderProviderScore(rating, source) {
    const num = Number(rating);
    if (!Number.isFinite(num) || num <= 0) return `<span class="mr-provider-score is-unrated">Unrated</span>`;
    const isImdb = /imdb/i.test(String(source || ""));
    const isTvmaze = /tvmaze/i.test(String(source || ""));
    const score = num.toFixed(1);
    const star = isImdb || !isTvmaze ? `<span class="mr-provider-star" aria-hidden="true">&#9733;</span>` : "";
    const scale = isImdb || !isTvmaze ? `<small class="mr-provider-scale">/10</small>` : "";
    return `<span class="mr-provider-score${isImdb ? " is-imdb" : isTvmaze ? " is-tvmaze" : " is-generic"}">${star}<span class="mr-provider-score-value">${score}</span>${scale}</span>`;
  }
  function renderProviderVotes(votes) {
    const count = formatVotes(votes);
    return count ? `<span class="mr-provider-votes">(${esc(count)})</span>` : "";
  }
  function renderImdbBadgeInline(rating, source, votes = null, large = false) {
    return `${renderProviderBrand(source, large)}${renderProviderScore(rating, source)}${renderProviderVotes(votes)}`;
  }
  function certificateRegion(src) {
    const s = String(src || "").toLowerCase();
    if (/\b(?:in|india|cbfc)\b/.test(s)) return "IN";
    if (/\b(?:us|usa|mpa|mpaa)\b/.test(s)) return "US";
    if (/\b(?:gb|uk|bbfc)\b/.test(s)) return "GB";
    if (/\b(?:au|australia)\b/.test(s)) return "AU";
    return "";
  }
  function compareCertificates(a, b) {
    const regionRank = x => ({IN:4, US:2, GB:2, AU:2}[certificateRegion(x?.src)] || 1);
    const ra = regionRank(a), rb = regionRank(b);
    if (ra !== rb) return ra - rb;
    // Within one jurisdiction prefer the stricter certificate when sources disagree.
    if (certificateRegion(a.src) && certificateRegion(a.src) === certificateRegion(b.src) && a.minAge !== b.minAge) return a.minAge - b.minAge;
    return Number(a.prio || 0) - Number(b.prio || 0);
  }
  function pickFirstValidAge(cands, src = "") {
    const ages = [];
    for (const c of cands || []) {
      const p = c && typeof c === "object" && c.val != null
        ? normalizeAge(c.val, c.src || src) : normalizeAge(c, src);
      if (p) ages.push(p);
    }
    return ages.sort((a,b) => compareCertificates(b,a))[0] || null;
  }
  function deepScanCertificates(root, depth = 0, out = [], seen = new Set(), insideCert = false) {
    if (!root || typeof root !== "object" || depth > 7 || seen.has(root)) return out;
    seen.add(root);
    if (Array.isArray(root)) { for (const el of root.slice(0, 40)) deepScanCertificates(el, depth + 1, out, seen, insideCert); return out; }
    for (const [k, v] of Object.entries(root)) {
      const kl = k.toLowerCase();
      const isCertKey = kl.includes("certif") || kl.includes("contentrating") || kl.includes("agerating") || kl === "rated" || kl === "maturityrating" || kl === "mpaa";
      if ((isCertKey || (insideCert && (kl === "rating" || kl === "value" || kl === "text"))) && v != null) {
        if (typeof v === "string" || typeof v === "number") out.push({ val: String(v), src: root.country?.id ? `IMDb ${root.country.id}` : "IMDb" });
        else if (typeof v === "object") {
          if (typeof v.rating === "string") out.push({ val: v.rating, src: v.country?.id ? `IMDb ${v.country.id}` : "IMDb" });
          if (typeof v.value === "string") out.push({ val: v.value, src: "IMDb" });
          if (typeof v.text === "string") out.push({ val: v.text, src: "IMDb" });
          deepScanCertificates(v, depth + 1, out, seen, true);
        }
      } else if (v && typeof v === "object" && !/cast|actor|review|trivia|quotes|images|photos|videos|episodes/.test(kl)) {
        deepScanCertificates(v, depth + 1, out, seen, insideCert || isCertKey);
      }
    }
    return out;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (a.length > 40) a = a.slice(0, 40);
    if (b.length > 40) b = b.slice(0, 40);
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev2 = new Array(n + 1).fill(0);
    let prev = new Array(n + 1);
    let curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          v = Math.min(v, prev2[j - 2] + cost);
        }
        curr[j] = v;
      }
      const tmp = prev2; prev2 = prev; prev = curr; curr = tmp;
    }
    return prev[n];
  }
  function foldMediaNumbers(s) {
    return String(s || "")
      .replace(/\bii\b/g, "2")
      .replace(/\biii\b/g, "3")
      .replace(/\biv\b/g, "4")
      .replace(/\bvi\b/g, "6")
      .replace(/\bvii\b/g, "7");
  }
  function phoneticNorm(s) {
    return normStr(s)
      .replace(/ph/g, "f")
      .replace(/gh/g, "g")
      .replace(/kh/g, "k")
      .replace(/bh/g, "b")
      .replace(/dh/g, "d")
      .replace(/th/g, "t")
      .replace(/chh/g, "ch")
      .replace(/ck/g, "k")
      .replace(/q/g, "k")
      .replace(/w/g, "v")
      .replace(/z/g, "j")
      .replace(/aa+/g, "a")
      .replace(/ee+/g, "i")
      .replace(/oo+|uu+/g, "u")
      .replace(/([a-z])\1+/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  }
  function consonantSkeleton(s) {
    const p = phoneticNorm(s).replace(/\s+/g, "");
    if (p.length < 4) return p;
    return p[0] + p.slice(1).replace(/[aeiouyh]/g, "");
  }
  function stringSimilarity(a, b) { const na = normStr(a), nb = normStr(b); if (!na || !nb) return 0; if (na === nb) return 1; return Math.max(0, 1 - levenshtein(na, nb) / Math.max(na.length, nb.length)); }
  function bestPhoneticSimilarity(a, b) {
    const na = foldMediaNumbers(normStr(a)), nb = foldMediaNumbers(normStr(b));
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const sa = na.replace(/\s+/g, ""), sb = nb.replace(/\s+/g, "");
    if (sa && sb && sa === sb) return 0.99;
    let best = Math.max(0, 1 - levenshtein(na, nb) / Math.max(na.length, nb.length));
    if (sa && sb && Math.min(sa.length, sb.length) >= 4) {
      best = Math.max(best, (1 - levenshtein(sa, sb) / Math.max(sa.length, sb.length)) * 0.97);
    }
    const pa = phoneticNorm(na), pb = phoneticNorm(nb);
    if (pa && pb) {
      if (pa === pb) best = Math.max(best, 0.96);
      else best = Math.max(best, (1 - levenshtein(pa, pb) / Math.max(pa.length, pb.length)) * 0.95);
    }
    const ca = consonantSkeleton(na), cb = consonantSkeleton(nb);
    if (ca.length >= 4 && cb.length >= 4) {
      if (ca === cb) best = Math.max(best, 0.89);
      else {
        const cd = 1 - levenshtein(ca, cb) / Math.max(ca.length, cb.length);
        if (cd >= 0.72) best = Math.max(best, cd * 0.88);
      }
    }
    return best;
  }
  function tokenMatchScore(q, t) {
    const qt = foldMediaNumbers(normStr(q)).split(" ").filter(Boolean);
    const tt = foldMediaNumbers(normStr(t)).split(" ").filter(Boolean);
    if (!qt.length || !tt.length) return 0;
    let matched = 0;
    for (const a of qt) {
      const pa = phoneticNorm(a);
      let best = 0;
      for (const b of tt) {
        if (b === a) { best = 1; break; }
        if (b.startsWith(a) && a.length >= 2) best = Math.max(best, 0.90);
        else {
          const pb = phoneticNorm(b);
          if (pa && pb && pa === pb && pa.length >= 3) best = Math.max(best, 0.91);
          else if (pa && pb && pa.length >= 3 && pb.startsWith(pa)) best = Math.max(best, 0.84);
          else if (a.length >= 3 && b.length >= 3) {
            const sim = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
            const pSim = (pa && pb) ? (1 - levenshtein(pa, pb) / Math.max(pa.length, pb.length)) : 0;
            const maxS = Math.max(sim, pSim * 0.96);
            if (maxS >= 0.69) best = Math.max(best, maxS * 0.90);
          }
        }
      }
      matched += best;
    }
    return matched / qt.length;
  }
  function fetchJSON(url, signal, ms = 3600, options = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    const onOuterAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) { clearTimeout(timer); return Promise.reject(new DOMException("Aborted", "AbortError")); }
      signal.addEventListener("abort", onOuterAbort, { once: true });
    }
    return fetch(url, { ...options, signal: ctrl.signal })
      .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .finally(() => { clearTimeout(timer); if (signal) signal.removeEventListener("abort", onOuterAbort); });
  }

  // ---------- Query Parser ----------
  function parseSmartQuery(rawInput) {
    const raw = String(rawInput || "").trim();
    const parsed = { raw, imdbId: null, year: null, season: null, episode: null, baseTitle: raw, wantsEpisode: false, wantsSeries: false };
    const imdbMatch = raw.match(/\b(tt\d{6,10})\b/i);
    if (imdbMatch) { parsed.imdbId = imdbMatch[1].toLowerCase(); parsed.baseTitle = raw.replace(imdbMatch[0], "").trim(); return parsed; }
    let work = raw;
    const seMatch = work.match(/\b(?:s|season)\s*0?(\d{1,2})\s*[-._:\s]*\s*(?:e|ep|episode)\s*0?(\d{1,3})\b/i) || work.match(/\b(\d{1,2})x0?(\d{1,3})\b/i);
    if (seMatch) { parsed.season = parseInt(seMatch[1], 10); parsed.episode = parseInt(seMatch[2], 10); parsed.wantsEpisode = true; parsed.wantsSeries = true; work = work.replace(seMatch[0], " "); }
    else {
      const sMatch = work.match(/\b(?:season\s*0?(\d{1,2})|s0?(\d{1,2}))\b/i);
      if (sMatch) { const rest = work.replace(sMatch[0], " ").trim(); if (rest.length >= 2) { parsed.season = parseInt(sMatch[1] || sMatch[2], 10); parsed.wantsSeries = true; work = rest; } }
      const eMatch = work.match(/\b(?:(?:episode|ep\.?)\s*0?(\d{1,4})|e0?(\d{1,3}))\b/i);
      if (eMatch) { const num = parseInt(eMatch[1] || eMatch[2], 10); const rest = work.replace(eMatch[0], " ").trim(); if (rest.length >= 2 && num <= 2000) { parsed.episode = num; parsed.wantsEpisode = true; parsed.wantsSeries = true; work = rest; } }
    }
    const yrs = [...work.matchAll(/(?:\(|\b)(19\d{2}|20[0-3]\d)(?:\)|\b)/g)];
    if (yrs.length) {
      const last = yrs[yrs.length - 1];
      const wy = work.replace(last[0], " ").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
      if (wy.length >= 2 && !/^(movie|film|series|show|anime|web series|season|part)$/i.test(wy)) { parsed.year = parseInt(last[1], 10); work = wy; }
    }
    let cleaned = work.replace(/[()[\]]+/g, " ").replace(/\s+/g, " ").trim();
    const st = cleaned.replace(/\s+(?:full\s+)?(?:movie|film|web\s*series|tv\s*show|series|hindi\s+dubbed|dubbed|hd|4k)$/i, "").trim();
    if (st.length >= 2) cleaned = st;
    parsed.baseTitle = cleaned || raw;
    return parsed;
  }

  // ---------- Multi-Source Adapters (Same proven engine from movie searc.html) ----------
  function cleanWikiValue(raw) {
    return String(raw || "")
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "").replace(/<ref[^>]*\/>/gi, "").replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\{\{\s*(?:Plain\s*list|ubl|unbulleted\s*list|flat\s*list|h\s*list|comma\s*separated\s*entries|cslist|br\s*separated\s*entries|ordered\s*list|collapsible\s*list)\s*(?:\|([^}]*))?\}\}/gi, (_, inner) => inner ? `, ${inner.replace(/\|/g, ", ")} ` : " ")
      .replace(/\{\{\s*(?:Plain\s*list|ubl|unbulleted\s*list|flat\s*list|h\s*list|comma\s*separated\s*entries|cslist)\s*\|/gi, " ")
      .replace(/\{\{[^}]*\}\}/g, " ").replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/'''?|''/g, "").replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]*>/g, " ").replace(/\n\s*\*+\s*/g, ", ").replace(/\n+/g, ", ")
      .replace(/[|{}[\]]+/g, " ").replace(/\s*,\s*(?:,\s*)+/g, ", ").replace(/^[\s,*]+|[\s,*]+$/g, "").replace(/\s+/g, " ").trim();
  }
  function splitWikiList(raw) {
    const cleaned = cleanWikiValue(raw); if (!cleaned) return [];
    return cleaned.split(/\s*,\s*/).map(s => s.replace(/\s*\([^)]*\)\s*/g, "").trim())
      .filter(s => s.length >= 2 && s.length <= 48 && !/^\d+$/.test(s) && !/^(?:plain\s*list|unbulleted\s*list|flat\s*list|h\s*list|ubl|hlist|collapsible\s*list|br\s*separated\s*entries|ordered\s*list|small|nowrap|none|n\/a|unknown|various|see\s*below|citation\s*needed)$/i.test(s))
      .slice(0, 150);
  }
  function extractWikiField(wt, fields) {
    for (const f of fields) {
      const m = wt.match(new RegExp(`\\|\\s*${f}\\s*=([\\s\\S]*?)(?=\\n\\s*\\|\\s*[a-zA-Z_]+\\s*=|\\n\\s*\\}\\}|$)`, "i"));
      if (m && m[1] && cleanWikiValue(m[1])) return m[1];
    }
    return "";
  }
  function extractWikiCastSection(wt) {
    const m = String(wt || "").match(/==+\s*(?:Cast(?:\s+and\s+characters)?|Voice\s+cast|Starring|Main\s+cast|Recurring\s+cast)\s*==+\s*([\s\S]*?)(?=\n==+[^=]|\n\[\[Category:|$)/i);
    if (!m?.[1]) return [];
    const lines = m[1].split(/\n/).slice(0, 160);
    const out = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!/^\*+/.test(line)) continue;
      let cleaned = cleanWikiValue(line.replace(/^\*+\s*/, ""));
      if (!cleaned || cleaned.length < 2) continue;
      let actorName = "", roleName = "";
      const splitM = cleaned.match(/^([^:–—\-]{2,50}?)\s+(?:as|–|—|-|:)\s+(.{2,64})$/i);
      if (splitM) {
        actorName = splitM[1].trim();
        roleName = splitM[2].replace(/\s*\([^)]*\)\s*/g, " ").trim();
      } else {
        actorName = cleaned.split(",")[0].replace(/\s*\([^)]*\)\s*/g, "").trim();
      }
      if (!actorName || actorName.length < 2 || actorName.length > 48 || /^\d+$/.test(actorName) || /^(?:main|recurring|guest|supporting|cameo|cast|voice)/i.test(actorName)) continue;
      out.push({ name: actorName, role: roleName || "Cast", photo: null });
    }
    return out;
  }
  function hasMediaIdentityConflict(a, b) {
    if (!a || !b) return false;
    const idA = a.imdbId && /^tt\d{6,10}$/i.test(a.imdbId) ? a.imdbId.toLowerCase() : "";
    const idB = b.imdbId && /^tt\d{6,10}$/i.test(b.imdbId) ? b.imdbId.toLowerCase() : "";
    if (idA && idB && idA !== idB) return true;
    const tmA = Number(a.tmdbId || 0), tmB = Number(b.tmdbId || 0);
    if (tmA && tmB && tmA !== tmB) return true;
    const isAnimGenres = (gs) => Array.isArray(gs) && gs.some(g => /\b(?:animation|animated|anime)\b/i.test(String(g || "")));
    if (Array.isArray(a.genres) && a.genres.length && Array.isArray(b.genres) && b.genres.length) {
      if (isAnimGenres(a.genres) !== isAnimGenres(b.genres)) return true;
    }
    const dirA = (Array.isArray(a.directors) ? a.directors : []).map(normStr).filter(Boolean);
    const dirB = (Array.isArray(b.directors) ? b.directors : []).map(normStr).filter(Boolean);
    if (dirA.length && dirB.length) {
      const shareDir = dirA.some(da => dirB.some(db => da === db || da.includes(db) || db.includes(da)));
      if (!shareDir) return true;
    }
    const langA = (Array.isArray(a.languages) ? a.languages : []).map(l => cleanLangLabel(l).toLowerCase()).filter(Boolean);
    const langB = (Array.isArray(b.languages) ? b.languages : []).map(l => cleanLangLabel(l).toLowerCase()).filter(Boolean);
    if (langA.length && langB.length && !langA.some(l => langB.includes(l))) return true;
    const ctryA = (Array.isArray(a.countries) ? a.countries : []).map(c => cleanCountryLabel(c).toLowerCase()).filter(Boolean);
    const ctryB = (Array.isArray(b.countries) ? b.countries : []).map(c => cleanCountryLabel(c).toLowerCase()).filter(Boolean);
    if (ctryA.length && ctryB.length && !ctryA.some(c => ctryB.includes(c))) return true;
    return false;
  }
  async function fetchWikipediaShowInfo(title, year, type, signal, hintItem = null) {
    const dirHint = Array.isArray(hintItem?.directors) && hintItem.directors[0] ? normStr(hintItem.directors[0]) : "";
    const ctryHint = Array.isArray(hintItem?.countries) && hintItem.countries[0] ? cleanCountryLabel(hintItem.countries[0]) : "";
    const key = `wiki_box_v3_${normStr(title)}_${year || ""}_${type}_${dirHint}_${ctryHint}`;
    if (wikiInfoboxCache.has(key)) return wikiInfoboxCache.get(key);
    try {
      const isTV = type === "series" || type === "anime";
      const q = year ? `${title} ${year} ${ctryHint && /^(?:India|Japan|South Korea)$/i.test(ctryHint) ? ctryHint + " " : ""}${isTV ? "TV series" : "film"}` : `${title} ${isTV ? "TV series" : "film"}`;
      const sr = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=5&format=json&origin=*`, signal, 3000);
      const nT = normStr(title);
      const cands = (sr?.query?.search || []).filter(h => { const ht = normStr(h.title.replace(/\s*\([^)]*\)/g, "")); return ht === nT || stringSimilarity(nT, ht) >= 0.78; }).slice(0, 3);
      let wt = "";
      for (const pick of cands) {
        const parsed = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(pick.title)}&prop=wikitext&redirects=1&format=json&origin=*`, signal, 3200);
        const candWt = parsed?.parse?.wikitext?.["*"] || ""; if (!candWt) continue;
        const hasFilmBox = /\{\{\s*Infobox\s+film\b/i.test(candWt);
        const hasTvBox = /\{\{\s*Infobox\s+(?:television|animanga|anime)\b/i.test(candWt);
        if (isTV && hasFilmBox && !hasTvBox) continue;
        if (!isTV && type === "movie" && hasTvBox && !hasFilmBox) continue;
        if (hintItem) {
          const candBox = candWt.slice(0, 6500);
          const candDirs = splitWikiList(extractWikiField(candBox, ["director", "directors", "directed by"]));
          const candCtrys = splitWikiList(extractWikiField(candBox, ["country", "countries"])).slice(0, 3);
          const candLangs = splitWikiList(extractWikiField(candBox, ["language", "languages"])).slice(0, 3);
          const isAnimWiki = /\banimated\s+(?:film|feature|comedy|series)\b/i.test(candWt.slice(0, 1800));
          const candGenres = isAnimWiki ? ["Animation"] : [];
          if (hasMediaIdentityConflict(hintItem, { directors: candDirs, countries: candCtrys, languages: candLangs, genres: candGenres })) continue;
        }
        wt = candWt;
        break;
      }
      if (!wt) return null;
      const introBox = wt.slice(0, 6500);
      const infoboxCast = splitWikiList(extractWikiField(introBox, ["starring", "voices"]));
      const sectionCast = extractWikiCastSection(wt);
      const castDetailed = mergeCastDetailed(
        infoboxCast.map(name => ({ name, role: "Cast", photo: null })),
        sectionCast
      );
      const directors = splitWikiList(extractWikiField(introBox, ["director", "directors", "directed by"]));
      const writers = splitWikiList(extractWikiField(introBox, ["writer", "writers", "creator", "created by", "screenplay", "written by"]));
      const networkClean = cleanWikiValue(extractWikiField(introBox, ["network", "channel", "distributor", "released by"])).split(",")[0] || null;
      const countries = splitWikiList(extractWikiField(introBox, ["country", "countries"])).slice(0, 3);
      const languages = splitWikiList(extractWikiField(introBox, ["language", "languages"])).slice(0, 3);
      const sNum = (!isTV && type === "movie") ? null : (cleanWikiValue(extractWikiField(introBox, ["num_seasons", "seasons"])).replace(/,/g, "").match(/\d+/) || [])[0];
      const eNum = (!isTV && type === "movie") ? null : (cleanWikiValue(extractWikiField(introBox, ["num_episodes", "episodes"])).replace(/,/g, "").match(/\d+/) || [])[0];
      const rtClean = formatRuntimeMinutes(cleanWikiValue(extractWikiField(introBox, ["runtime", "running time"])));
      const certRaw = extractWikiField(introBox, ["rating", "certificate", "content_rating", "age_rating"]);
      const ageFromBox = certRaw ? normalizeAge(cleanWikiValue(certRaw), "Wikipedia") : null;
      let ageFromText = null;
      if (!ageFromBox) {
        const plainIntro = cleanWikiValue(introBox.slice(introBox.indexOf("}}") > 0 ? introBox.indexOf("}}") + 2 : 0));
        const am = plainIntro.match(/\b(U\/A\s*16\+|UA\s*16\+|U\/A\s*13\+|UA\s*13\+|U\/A\s*7\+|TV-MA|TV-14|TV-PG|PG-13|NC-17|18\+|16\+|CBFC\s+(?:U\/A|U|A))\b/i);
        if (am) ageFromText = normalizeAge(am[1], "Wikipedia");
      }
      const wikiRatings = [];
      const rtWikiM = wt.match(/Rotten\s*Tomatoes[^.\n]{0,180}?\b(\d{1,3})\s*%/i) || wt.match(/\|\s*(?:rt|rotten[\s_]*tomatoes)\s*=\s*(\d{1,3})\s*%?/i);
      if (rtWikiM) {
        const rv = Number(rtWikiM[1]);
        if (Number.isFinite(rv) && rv > 0 && rv <= 100) wikiRatings.push({ source: "Rotten Tomatoes", value: rv });
      }
      const mcWikiM = wt.match(/Metacritic[^.\n]{0,180}?(?:score\s*(?:of\s*)?|average\s*(?:score\s*(?:of\s*)?)?|rating\s*(?:of\s*)?)(\d{1,3})\s*(?:out of 100|\/\s*100)/i) || wt.match(/\|\s*(?:mc|metacritic)\s*=\s*(\d{1,3})\b/i);
      if (mcWikiM) {
        const mv = Number(mcWikiM[1]);
        if (Number.isFinite(mv) && mv > 0 && mv <= 100) wikiRatings.push({ source: "Metacritic", value: mv });
      }
      const res = {
        cast: castDetailed.map(c => c.name), castDetailed, directors, writers,
        network: networkClean && networkClean.length <= 36 ? networkClean : null, countries, languages,
        runtime: rtClean && rtClean.length <= 24 ? rtClean : null,
        seasonsCount: sNum ? parseInt(sNum, 10) : null, episodesCount: eNum ? parseInt(eNum, 10) : null,
        countPrio: 10, age: ageFromBox || ageFromText,
        ...(wikiRatings.length ? { ratings: wikiRatings } : {}),
        sources: ["Wiki"]
      };
      wikiInfoboxCache.set(key, res);
      return res;
    } catch { return null; }
  }
  async function fillCastPhotosFromWikipedia(castList, signal, onBatchReady = null) {
    if (!Array.isArray(castList) || !castList.length) return castList;
    const missing = castList.filter(c => c?.name && !c.photo).slice(0, 140);
    if (!missing.length) return castList;
    const toQuery = [];
    let resolvedAny = false;
    for (const c of missing) {
      const nk = normStr(c.name);
      if (wikiCastPhotoCache.has(nk)) {
        const u = wikiCastPhotoCache.get(nk);
        if (u) {
          c.photo = u;
          c.photos = Array.isArray(c.photos) ? [...new Set([u, ...c.photos])] : [u];
          resolvedAny = true;
        }
      } else toQuery.push(c);
    }
    if (resolvedAny) onBatchReady?.();
    if (!toQuery.length || signal?.aborted) return castList;

    // 1. Batched Wikipedia pageimages + Batched Worker (IMDb + TMDB + TVMaze + Wiki) in chunks of 14 across all missing artists
    const chunks = [];
    for (let i = 0; i < toQuery.length; i += 14) chunks.push(toQuery.slice(i, i + 14));
    await Promise.allSettled(chunks.flatMap(chunk => [
      fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.map(c => c.name.trim()).join("|"))}&prop=pageimages&pithumbsize=240&redirects=1&format=json&origin=*`, signal, 3400)
        .then(data => {
          const q = data?.query || {}, normMap = new Map(), redirMap = new Map();
          (q.normalized || []).forEach(n => normMap.set(n.to, n.from));
          (q.redirects || []).forEach(r => redirMap.set(r.to, r.from));
          let hitNow = false;
          Object.values(q.pages || {}).forEach(p => {
            if (!p?.thumbnail?.source) return;
            const src = cleanImgUrl(p.thumbnail.source); if (!src) return;
            const targets = new Set([p.title]);
            if (redirMap.has(p.title)) targets.add(redirMap.get(p.title));
            [...targets].forEach(t => { if (normMap.has(t)) targets.add(normMap.get(t)); });
            for (const c of chunk) for (const t of targets) {
              if (castPersonKey(c.name) === castPersonKey(t.replace(/\s*\([^)]*\)/g, ""))) {
                c.photo = c.photo || src;
                c.photos = Array.isArray(c.photos) ? (c.photos.includes(src) ? c.photos : [...c.photos, src]) : [src];
                wikiCastPhotoCache.set(normStr(c.name), c.photo);
                hitNow = true;
              }
            }
          });
          if (hitNow) onBatchReady?.();
        }).catch(() => {}),
      fetchJSON(`${getWorkerBase()}?action=cast_photos&names=${encodeURIComponent(chunk.map(c => c.name.trim()).join("|"))}`, signal, 3800)
        .then(res => {
          const map = res?.photos || {};
          let hitNow = false;
          for (const c of chunk) {
            const u = cleanImgUrl(map[c.name] || Object.entries(map).find(([k]) => castPersonKey(k) === castPersonKey(c.name))?.[1]);
            if (u) {
              c.photo = c.photo || u;
              c.photos = Array.isArray(c.photos) ? (c.photos.includes(u) ? c.photos : [...c.photos, u]) : [u];
              wikiCastPhotoCache.set(normStr(c.name), c.photo);
              hitNow = true;
            }
          }
          if (hitNow) onBatchReady?.();
        }).catch(() => {})
    ]));

    // 2. Fallback across ALL still-missing people in polite waves of 8 (role-aware Wikipedia search + TVMaze People)
    const stillMissing = toQuery.filter(c => !c.photo);
    for (let wi = 0; wi < stillMissing.length && !signal?.aborted; wi += 8) {
      const wave = stillMissing.slice(wi, wi + 8);
      let waveHit = false;
      await Promise.allSettled(wave.map(async c => {
        const kw = /director|writer|producer|creator/i.test(c.role || "") ? "filmmaker" : "actor";
        try {
          const d = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${c.name} ${kw}`)}&gsrlimit=3&prop=pageimages&pithumbsize=240&format=json&origin=*`, signal, 2600);
          const hit = Object.values(d?.query?.pages || {}).find(p => p?.thumbnail?.source && stringSimilarity(c.name, p.title.replace(/\s*\([^)]*\)/g, "")) >= 0.72);
          if (hit?.thumbnail?.source) {
            const src = cleanImgUrl(hit.thumbnail.source);
            if (src) {
              c.photo = src;
              c.photos = Array.isArray(c.photos) ? (c.photos.includes(src) ? c.photos : [...c.photos, src]) : [src];
              wikiCastPhotoCache.set(normStr(c.name), src);
              waveHit = true;
              return;
            }
          }
        } catch {}
        try {
          const ppl = await fetchJSON(`https://api.tvmaze.com/search/people?q=${encodeURIComponent(c.name)}`, signal, 2400);
          const pHit = (Array.isArray(ppl) ? ppl : []).find(x => x?.person?.image?.medium && castPersonKey(x.person.name) === castPersonKey(c.name))
            || (Array.isArray(ppl) ? ppl : []).find(x => x?.person?.image?.medium && stringSimilarity(c.name, x.person.name) >= 0.78);
          if (pHit?.person?.image?.medium) {
            c.photo = cleanImgUrl(pHit.person.image.medium);
            if (c.photo) {
              c.photos = Array.isArray(c.photos) ? (c.photos.includes(c.photo) ? c.photos : [...c.photos, c.photo]) : [c.photo];
              wikiCastPhotoCache.set(normStr(c.name), c.photo);
              waveHit = true;
            }
          }
        } catch {}
      }));
      if (waveHit) onBatchReady?.();
    }
    return castList;
  }

  function castPersonKey(val) {
    return normStr(val).replace(/\b([a-z])\s+(?=[a-z]\b)/g, "$1");
  }
  function mergeCastDetailed(existing, incoming) {
    const map = new Map();
    const cleanRoleStr = (r) => String(r || "").replace(/\s*\(uncredited\)/gi, "").replace(/\s+/g, " ").trim();
    const add = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const c of arr) {
        if (!c?.name) continue;
        const cleanNm = String(c.name).trim();
        if (!cleanNm || /^(?:plain\s*list|unbulleted\s*list|flat\s*list|h\s*list|ubl|hlist|none|n\/a|unknown|various)$/i.test(cleanNm)) continue;
        const k = castPersonKey(cleanNm); if (!k) continue;
        const incRole = cleanRoleStr(c.role);
        const incPhotos = [...new Set([
          ...(Array.isArray(c.photos) ? c.photos : []),
          c.photo
        ].map(cleanImgUrl).filter(Boolean))];
        const prev = map.get(k);
        if (!prev) {
          map.set(k, { name: cleanNm, role: incRole, photo: incPhotos[0] || null, photos: incPhotos });
        } else {
          if (cleanNm.length > prev.name.length && cleanNm.length <= 48 && normStr(cleanNm).includes(normStr(prev.name))) prev.name = cleanNm;
          for (const pu of incPhotos) {
            if (!prev.photos.includes(pu)) prev.photos.push(pu);
          }
          if (!prev.photo && prev.photos.length) prev.photo = prev.photos[0];
          if (incRole && (!prev.role || /^(?:cast|actor|actress)$/i.test(prev.role))) {
            prev.role = incRole;
          } else if (incRole && prev.role && normStr(incRole) !== normStr(prev.role)) {
            const np = normStr(prev.role), ni = normStr(incRole);
            if (/^(?:cast|actor|actress)$/i.test(ni)) { /* keep richer existing role */ }
            else if (ni.includes(np) && incRole.length <= 54) prev.role = incRole;
            else if (/^(director|writer|creator|producer)$/i.test(incRole) && !new RegExp(`\\b${incRole}\\b`, "i").test(prev.role)) {
              prev.role = `${prev.role} · ${incRole}`;
            } else if (!np.includes(ni) && `${prev.role} / ${incRole}`.length <= 64) {
              prev.role = `${prev.role} / ${incRole}`;
            }
          }
        }
      }
    };
    add(existing); add(incoming);
    // Secondary pass: deduplicate identical (character + similar-name) entries across different sources without dropping distinct actors
    const deduped = [];
    const seenCharKeys = new Map();
    for (const c of map.values()) {
      const cr = normStr(c.role);
      const isGenericRole = !cr || /^(cast|actor|actress|guest|director|writer|creator|producer|self)$/i.test(cr);
      if (!isGenericRole) {
        const dup = seenCharKeys.get(cr);
        if (dup && (castPersonKey(dup.name).includes(castPersonKey(c.name)) || castPersonKey(c.name).includes(castPersonKey(dup.name)) || stringSimilarity(dup.name, c.name) >= 0.72)) {
          for (const pu of (c.photos || [])) if (!dup.photos.includes(pu)) dup.photos.push(pu);
          if (!dup.photo && dup.photos.length) dup.photo = dup.photos[0];
          if (c.name.length > dup.name.length) dup.name = c.name;
          continue;
        }
        seenCharKeys.set(cr, c);
      }
      deduped.push(c);
    }
    const isCrewRole = (r) => /^(director|writer|creator|producer)$/i.test(String(r || "").trim());
    return deduped.sort((a, b) => {
      const ac = isCrewRole(a.role) ? 1 : 0, bc = isCrewRole(b.role) ? 1 : 0;
      return ac - bc;
    }).slice(0, 180);
  }
  function classifyEpisodeScheme(arr) {
    if (!Array.isArray(arr) || !arr.length) return { kind: "empty", seasons: 0, count: 0, yearSeasons: 0 };
    const sSet = new Set();
    let count = 0;
    for (const ep of arr) {
      const sn = Number(ep?.season), en = Number(ep?.number);
      if (Number.isFinite(sn) && Number.isFinite(en) && sn > 0 && en > 0) { sSet.add(sn); count++; }
    }
    if (!sSet.size) return { kind: "empty", seasons: 0, count: 0, yearSeasons: 0 };
    let yearSeasons = 0;
    for (const sn of sSet) if (sn >= 1950 && sn <= 2050) yearSeasons++;
    const isYear = yearSeasons >= Math.max(1, Math.ceil(sSet.size * 0.6));
    const kind = isYear ? "year" : (sSet.size === 1 ? "single" : "multi");
    return { kind, seasons: sSet.size, count, yearSeasons };
  }
  function ratingKind(source) {
    const n = String(source || "").toLowerCase().replace(/[^a-z]/g, "");
    if (n.includes("imdb")) return "imdb";
    if (n.includes("rotten") || n.includes("tomato")) return "tomato";
    if (n.includes("metacritic") || n === "metascore") return "metacritic";
    if (n.includes("tmdb") || n.includes("themoviedb")) return "tmdb";
    if (n.includes("tvmaze")) return "tvmaze";
    if (n.includes("anilist")) return "anilist";
    if (n === "mal" || n.includes("myanimelist")) return "mal";
    if (n.includes("letterboxd")) return "";
    return n ? "generic" : "";
  }
  function ratingRank(source) {
    return ({imdb:0,tomato:1,metacritic:2,tvmaze:3,tmdb:4,anilist:5,mal:6,generic:7})[ratingKind(source)] ?? 8;
  }
  function bestRating(obj) {
    if (!obj) return null;
    const list = [];
    const add = (v, source) => {
      const kind = ratingKind(source), n = Number(v);
      const max = kind === "tomato" || kind === "metacritic" ? 100 : 10;
      if (kind && Number.isFinite(n) && n > 0 && n <= max) list.push({value:n, source:String(source), kind});
    };
    add(obj.rating?.average ?? obj.rating, obj.rating?.source || obj.ratingSource);
    if (Array.isArray(obj.ratings)) obj.ratings.forEach(r => add(r.value ?? r.rating, r.source));
    add(obj.imdbRating, "IMDb"); add(obj.tomatoRating, "Rotten Tomatoes");
    add(obj.metascore, "Metacritic"); add(obj.tvmazeRating, "TVMaze");
    add(obj.tmdbRating, "TMDB"); add(obj.anilistRating, "AniList"); add(obj.malRating, "MAL");
    return list.sort((a,b) => ratingRank(a.source) - ratingRank(b.source))[0] || null;
  }
  function imageRatingText(r) {
    if (!r) return "";
    if (r.kind === "tomato") return Math.round(r.value) + "%";
    if (r.kind === "metacritic") return String(Math.round(r.value));
    return r.value.toFixed(1);
  }
  function updateImageScore(el, obj) {
    const r = bestRating(obj);
    if (!el || !r) return;
    for (const kind of ["imdb","tomato","metacritic","letterboxd","tmdb","tvmaze","anilist","mal","generic"]) el.classList.remove("is-" + kind);
    el.classList.remove("is-empty");
    el.classList.add("mr-image-rating", "is-" + r.kind);
    el.textContent = imageRatingText(r);
    el.setAttribute("aria-label", r.source + " " + imageRatingText(r));
    el.dataset.ratingSource = r.source;
  }
  function imageRatingHTML(obj, extraClass = "") {
    const r = bestRating(obj);
    return r ? `<span class="mr-image-rating is-${r.kind} ${extraClass}" aria-label="${esc(r.source)} ${imageRatingText(r)}">${imageRatingText(r)}</span>` : "";
  }
  const posterScoreCache = new Map();
  const STRIP_PRIORITY = ["tomato", "metacritic", "imdb", "tmdb", "tvmaze", "anilist", "mal", "generic"];
  const STRIP_META = {
    tomato: { name: "Rotten Tomatoes", icon: "🍅" },
    metacritic: { name: "Metacritic", icon: "m" },
    imdb: { name: "IMDb", icon: "IMDb" },
    tmdb: { name: "TMDB", icon: "TMDB" },
    tvmaze: { name: "TVMaze", icon: "TVm" },
    anilist: { name: "AniList", icon: "AL" },
    mal: { name: "MyAnimeList", icon: "MAL" }
  };
  function collectPosterScores(item, excludeSource = "") {
    if (!item) return [];
    const bySlot = new Map();
    const add = (value, source, canonical = false) => {
      const srcStr = String(source || "").trim();
      const kind = ratingKind(srcStr);
      if (!kind) return;
      const n = Number(value);
      const max = (kind === "tomato" || kind === "metacritic") ? 100 : 10;
      if (!Number.isFinite(n) || n <= 0 || n > max) return;
      const slot = kind === "generic" ? `generic:${srcStr.toLowerCase()}` : kind;
      const prev = bySlot.get(slot);
      if (!prev || (canonical && !prev.canonical)) {
        bySlot.set(slot, { kind, source: srcStr, value: n, canonical: Boolean(canonical) });
      }
    };
    add(item.rating?.average ?? item.rating, item.rating?.source || item.ratingSource, Boolean(item._imdbRatingVerified));
    if (Array.isArray(item.ratings)) {
      item.ratings.forEach(r => add(r?.value ?? r?.rating, r?.source, Boolean(r?.canonical)));
    }
    add(item.imdbRating, "IMDb");
    add(item.tomatoRating, "Rotten Tomatoes");
    add(item.metascore, "Metacritic");
    add(item.tvmazeRating, "TVMaze");
    add(item.tmdbRating, "TMDB");
    add(item.anilistRating, "AniList");
    add(item.malRating, "MAL");
    const key = item.imdbId || item.uid || "";
    if (key) {
      const prev = posterScoreCache.get(key);
      if (prev && typeof prev === "object") {
        for (const [slot, rec] of Object.entries(prev)) {
          if (!bySlot.has(slot) && rec && Number.isFinite(rec.value)) bySlot.set(slot, { ...rec });
        }
      }
      if (bySlot.size) {
        const snap = {};
        for (const [slot, rec] of bySlot.entries()) snap[slot] = { kind: rec.kind, source: rec.source, value: rec.value };
        posterScoreCache.delete(key);
        posterScoreCache.set(key, snap);
        if (posterScoreCache.size > 120) posterScoreCache.delete(posterScoreCache.keys().next().value);
      }
    }
    const exKind = excludeSource ? ratingKind(excludeSource) : "";
    const exSrcNorm = String(excludeSource || "").trim().toLowerCase();
    const list = [...bySlot.values()].filter(entry => {
      if (!exKind) return true;
      if (exKind === "generic") return entry.kind !== "generic" || entry.source.toLowerCase() !== exSrcNorm;
      return entry.kind !== exKind;
    });
    list.sort((a, b) => {
      const ia = STRIP_PRIORITY.indexOf(a.kind), ib = STRIP_PRIORITY.indexOf(b.kind);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return list;
  }
  let scoreFlipTimer = 0;
  function stopScoreFlipTicker() {
    if (scoreFlipTimer) { clearInterval(scoreFlipTimer); scoreFlipTimer = 0; }
  }
  function tickPosterScoreFlips() {
    if (document.hidden) return;
    const detSh = document.getElementById("movie-detail-sheet");
    const ov = document.getElementById("movie-portal-overlay");
    const subPop = document.getElementById("subject-overview-popup");
    const detOpen = Boolean(detSh && !detSh.classList.contains("hidden"));
    const ovOpen = Boolean(ov && !ov.classList.contains("hidden"));
    const subOpen = Boolean(subPop && subPop.classList.contains("is-movie-search-open"));
    const scope = detOpen ? detSh : (ovOpen ? ov : (subOpen ? subPop : null));
    if (!scope) { stopScoreFlipTicker(); return; }
    const strips = [...scope.querySelectorAll(".mr-poster-score-strip.is-multi[data-mr-score-pages]")];
    if (!strips.length) {
      if (!document.querySelector(".mr-poster-score-strip.is-multi[data-mr-score-pages]")) stopScoreFlipTicker();
      return;
    }
    for (const strip of strips) {
      const pages = strip.querySelectorAll(":scope > .mr-poster-score-page");
      if (pages.length < 2) continue;
      const cur = Number(strip.dataset.mrScorePage || 0);
      const next = (cur + 1) % pages.length;
      pages[cur]?.classList.remove("is-active");
      pages[next]?.classList.add("is-active");
      strip.dataset.mrScorePage = String(next);
    }
  }
  function ensureScoreFlipTicker() {
    if (scoreFlipTimer) return;
    scoreFlipTimer = window.setInterval(tickPosterScoreFlips, 2800);
  }
  function posterRatingStripHTML(item, opts = {}) {
    if (!item) return "";
    const list = collectPosterScores(item, opts.excludeSource || "");
    if (!list.length) return "";
    const compact = Boolean(opts.compact);
    const GENERIC_ICON_ALIAS = { allmovie: "AM", filmaffinity: "FA", rogerebert: "RE", kinopoisk: "KP", douban: "DB", allocine: "AC" };
    const renderScoreBadge = (r, rowCount = list.length) => {
      const meta = STRIP_META[r.kind];
      const name = meta ? meta.name : r.source;
      const srcSlug = String(r.source || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const icon = meta ? meta.icon : (GENERIC_ICON_ALIAS[srcSlug] || srcSlug.slice(0, 4).toUpperCase() || "★");
      const val = r.kind === "tomato"
        ? Math.round(r.value) + "%"
        : (r.kind === "metacritic"
          ? String(Math.round(r.value))
          : ((compact || rowCount >= 2) ? r.value.toFixed(1) : r.value.toFixed(1) + "/10"));
      return `<span class="mr-poster-score is-${r.kind}" aria-label="${esc(name)} ${val}"><b aria-hidden="true">${esc(icon)}</b>${val}</span>`;
    };
    const sig = list.map(r => `${r.kind}:${r.value}`).join(",");
    const clsParts = ["mr-poster-score-strip"];
    if (compact) clsParts.push("is-compact");
    if (list.length === 1) {
      clsParts.push("is-single");
      return `<div class="${clsParts.join(" ")}" data-mr-strip-sig="${esc(sig)}">${renderScoreBadge(list[0], 1)}</div>`;
    }
    if (list.length === 2) {
      clsParts.push("is-pair");
      return `<div class="${clsParts.join(" ")}" data-mr-strip-sig="${esc(sig)}">${list.map(r => renderScoreBadge(r, 2)).join("")}</div>`;
    }
    const pages = [];
    for (let i = 0; i < list.length; i += 2) pages.push(list.slice(i, i + 2));
    clsParts.push("is-multi", "is-pair");
    window.setTimeout(ensureScoreFlipTicker, 0);
    return `<div class="${clsParts.join(" ")}" data-mr-strip-sig="${esc(sig)}" data-mr-score-pages="${pages.length}" data-mr-score-page="0">${pages.map((chunk, idx) => `<span class="mr-poster-score-page${idx === 0 ? " is-active" : ""} is-cnt-${chunk.length}">${chunk.map(r => renderScoreBadge(r, chunk.length)).join("")}</span>`).join("")}</div>`;
  }
  function updatePosterContainerStrip(container, item, opts = {}) {
    if (!container || !item) return;
    const html = posterRatingStripHTML(item, opts);
    const old = container.querySelector(":scope > .mr-poster-score-strip");
    const nextSig = html ? (html.match(/data-mr-strip-sig="([^"]*)"/)?.[1] || html) : "";
    const prevSig = old ? (old.dataset.mrStripSig || "") : "";
    if (Boolean(old) === Boolean(html) && prevSig === nextSig) return;
    if (old) old.remove();
    if (html) container.insertAdjacentHTML("beforeend", html);
    container._scoreStripHTML = html;
  }
  function refreshPosterRatingStrip(item) {
    if (!item) return;
    collectPosterScores(item);
    const active = state.activeDetailItem;
    if (!active || (active !== item && (!item.uid || active.uid !== item.uid))) return;
    const sh = document.getElementById("movie-detail-sheet");
    if (!sh) return;
    const ratingRow = sh.querySelector(".mr-hero-rating-row");
    if (ratingRow && active.rating) {
      const shownSrc = ratingRow.dataset.mrHeroRatingSource || "";
      const shownVal = ratingRow.dataset.mrHeroRatingVal || "";
      const nextSrc = String(active.ratingSource || "Rating");
      const nextVal = Number(active.rating).toFixed(1);
      if (shownSrc !== nextSrc || shownVal !== nextVal) {
        const slot = ratingRow.querySelector("[data-mr-hero-rating-slot]");
        if (slot) slot.innerHTML = `${renderProviderBrand(nextSrc, true)}${renderProviderScore(active.rating, nextSrc)}`;
        ratingRow.dataset.mrHeroRatingSource = nextSrc;
        ratingRow.dataset.mrHeroRatingVal = nextVal;
      }
    }
    const posterBox = sh.querySelector("[data-mr-hero-poster]") || sh.querySelector(".mr-hero-art");
    if (!posterBox) return;
    updatePosterContainerStrip(posterBox, active, { excludeSource: active.rating ? active.ratingSource : "" });
  }
  function normalizeEpRecord(ep) {
    const sn = Number(ep?.season), en = Number(ep?.number);
    if (!Number.isFinite(sn) || !Number.isFinite(en) || sn <= 0 || en <= 0) return null;
    const key = `${sn}_${en}`;
    const chosen = bestRating(ep);
    const rVal = chosen?.value || null, rSrc = chosen?.source || null;
    const dur = parseDurationToMinutes(ep.runtime);
    return {
      id: ep.id || `ep_${key}`, season: sn, number: en, name: ep.name || `Episode ${en}`,
      airdate: ep.airdate || null, runtime: dur || null,
      rating: rVal ? { average: rVal, source: rSrc } : null,
      summary: stripHtml(ep.summary || ""), image: ep.image?.medium ? { medium: ep.image.medium } : null, imdbId: ep.imdbId || null
    };
  }
  function mergeEpFields(prev, inc) {
    const isGen = n => !n || /^episode\s*\d+$/i.test(String(n).trim()) || /^tba$/i.test(String(n).trim());
    if (isGen(prev.name) && !isGen(inc.name)) prev.name = inc.name;
    if (!prev.airdate && inc.airdate) prev.airdate = inc.airdate;
    if (!prev.runtime && inc.runtime) prev.runtime = inc.runtime;
    if (!prev.image?.medium && inc.image?.medium) prev.image = { medium: inc.image.medium };
    if (!prev.imdbId && inc.imdbId) prev.imdbId = inc.imdbId;
    if ((inc.summary || "").length > (prev.summary || "").length) prev.summary = inc.summary;
    const rVal = inc.rating?.average ? Number(inc.rating.average) : null;
    const rSrc = inc.rating?.source || null;
    if (rVal && rSrc && (!prev.rating?.average || ratingRank(rSrc) < ratingRank(prev.rating?.source))) prev.rating = { average: rVal, source: rSrc };
  }
  function enrichByTitleOrAirdate(canonicalArr, suppArr) {
    const byDate = new Map(), byName = new Map();
    for (const c of canonicalArr) {
      if (c.airdate) {
        const list = byDate.get(c.airdate) || [];
        list.push(c);
        byDate.set(c.airdate, list);
      }
      const nn = normStr(c.name);
      if (nn && nn.length >= 4 && !/^episode\s*\d+$/.test(nn) && !byName.has(nn)) byName.set(nn, c);
    }
    for (const raw of suppArr) {
      const inc = normalizeEpRecord(raw); if (!inc) continue;
      let target = null;
      if (inc.airdate && byDate.has(inc.airdate)) {
        const cands = byDate.get(inc.airdate);
        if (cands.length === 1) target = cands[0];
        else {
          const nn = normStr(inc.name);
          target = cands.find(x => normStr(x.name) === nn) || cands[0];
        }
      }
      if (!target) {
        const nn = normStr(inc.name);
        if (nn && byName.has(nn)) target = byName.get(nn);
      }
      if (target) mergeEpFields(target, inc);
    }
    return canonicalArr;
  }
  function countEpisodeOverlap(aArr, bArr) {
    const bDates = new Set(), bNames = new Set();
    for (const b of bArr) {
      if (b.airdate) bDates.add(String(b.airdate).slice(0, 10));
      const nn = normStr(b.name);
      if (nn && nn.length >= 5 && !/^episode\s*\d+$/.test(nn)) bNames.add(nn);
    }
    let hits = 0, tested = 0;
    const step = Math.max(1, Math.floor(aArr.length / 60));
    for (let i = 0; i < aArr.length; i += step) {
      const a = aArr[i]; tested++;
      const d = a.airdate ? String(a.airdate).slice(0, 10) : "";
      const nn = normStr(a.name);
      if ((d && bDates.has(d)) || (nn && bNames.has(nn))) hits++;
    }
    return tested ? hits / tested : 0;
  }
  function mergeEpisodes(existingArr, incomingArr) {
    const exClean = [];
    const exMap = new Map();
    if (Array.isArray(existingArr)) {
      for (const raw of existingArr) {
        const n = normalizeEpRecord(raw); if (!n) continue;
        const k = `${n.season}_${n.number}`;
        const prev = exMap.get(k);
        if (prev) mergeEpFields(prev, n);
        else { exMap.set(k, n); exClean.push(n); }
      }
    }
    const incClean = [];
    const incMap = new Map();
    if (Array.isArray(incomingArr)) {
      for (const raw of incomingArr) {
        const n = normalizeEpRecord(raw); if (!n) continue;
        const k = `${n.season}_${n.number}`;
        const prev = incMap.get(k);
        if (prev) mergeEpFields(prev, n);
        else { incMap.set(k, n); incClean.push(n); }
      }
    }
    if (!exClean.length) return incClean.sort((a, b) => a.season - b.season || a.number - b.number);
    if (!incClean.length) return exClean.sort((a, b) => a.season - b.season || a.number - b.number);

    const exSch = classifyEpisodeScheme(exClean), incSch = classifyEpisodeScheme(incClean);
    // Case 1: Year-numbered seasons (1999..2026) vs sequential seasons (1..23) -> NEVER mix both! Prefer sequential!
    if (exSch.kind === "year" && incSch.kind !== "year") {
      return enrichByTitleOrAirdate(incClean, exClean).sort((a, b) => a.season - b.season || a.number - b.number);
    }
    if (incSch.kind === "year" && exSch.kind !== "year") {
      return enrichByTitleOrAirdate(exClean, incClean).sort((a, b) => a.season - b.season || a.number - b.number);
    }
    // Case 2: Continuous single-season absolute list (>35 eps) vs multi-season split (>=3 seasons, >=40 eps) -> prefer multi-season & enrich!
    if (exSch.kind === "single" && exSch.count > 35 && incSch.kind === "multi" && incSch.seasons >= 3 && incSch.count >= 40) {
      if (countEpisodeOverlap(incClean, exClean) >= 0.12) {
        return enrichByTitleOrAirdate(incClean, exClean).sort((a, b) => a.season - b.season || a.number - b.number);
      }
    }
    if (incSch.kind === "single" && incSch.count > 35 && exSch.kind === "multi" && exSch.seasons >= 3 && exSch.count >= 40) {
      if (countEpisodeOverlap(exClean, incClean) >= 0.12) {
        return enrichByTitleOrAirdate(exClean, incClean).sort((a, b) => a.season - b.season || a.number - b.number);
      }
    }

    // Compatible schemes -> standard season_episode merge
    for (const n of incClean) {
      const k = `${n.season}_${n.number}`;
      const prev = exMap.get(k);
      if (prev) mergeEpFields(prev, n);
      else { exMap.set(k, n); exClean.push(n); }
    }
    return exClean.sort((a, b) => a.season - b.season || a.number - b.number);
  }

  const TRENDING_EXPLICIT_TITLE_RE = /(?:^(?:(?:the\s+next|another)\s+)?365\s*(?:days|dni|din)(?:\s*[:\-]|$)|\b(fifty\s*shades|50\s*shades|mastram|mast\s+ram|sex\s*\/\s*life|sex\s+life|dark\s+desire|gandii?\s*baat|charmsukh|palang\s*tod|kavita\s*bhabhi|ullu|alt\s*balaji|hate\s+story|grand\s+masti|great\s+grand\s+masti|kyaa?\s*kool\s*hain?\s*hum|mastizaade|jism\s*2?|ragini\s*mms|raagini\s*mms|b\.?\s*a\.?\s*pass|one\s+night\s+stand|ishq\s+junoon|wajah\s+tum\s+ho|rasbhari|kamasutra|kama\s*sutra|emmanuelle|caligula|nymphomaniac|showgirls|shortbus|bitter\s+moon|blue\s+is\s+the\s+warmest|xxx|porn|hentai|erotic[a]?|softcore|hardcore|playboy|brazzers|sex\s*tape)\b)/i;
  const TRENDING_EXPLICIT_TEXT_RE = /\b(erotic[a]?|softcore|hardcore|porn|pornograph\w*|xxx|hentai|ecchi|nsfw|explicit\s+sex|explicit\s+sexual\s+(?:acts|content|scenes)|primarily\s+(?:about|depicting)\s+sex|sex\s+addict\w*|sex\s+slave|striptease|strip\s+tease|strip\s+club|escort\s+service|brothel|camgirl|onlyfans|swingers?|threesome|orgy|fetish|bdsm|sadomasoch\w*|adult\s+(?:film|movie|web\s*series|drama)|365\s+days\s+to\s+fall|imprisons\s+a\s+woman|mafia\s+boss\s+imprisons|falls\s+in\s+love\s+with\s+her\s+captor|steamy\s+romance|unabashed\s+sex)\b/i;
  const TRENDING_EXPLICIT_GENRE_RE = /^(?:adult|erotic[a]?|hentai|ecchi|softcore|pornography|xxx|nsfw)$/i;
  const TRENDING_EXPLICIT_CERT_RE = /^(?:nc-?17|x|xx|xxx|rx|r18\+?|adult\s*only)$/i;

  function isRestrictedExplicitTitle(item) {
    if (!item) return false;
    const titles = [item.title, item.altTitle, item.parentShow].filter(Boolean).map(t => String(t).normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
    const known = /^(?:365 days|365 dni|365 din|the next 365 days|another 365 days|fifty shades(?: of (?:grey|gray|darkness|freed))?|50 shades(?: of (?:grey|gray|darkness|freed))?|mastram|mast ram)(?:\s+(?:season|s)\s*\d+)?$/i;
    if (titles.some(t => known.test(t) || /^(?:365 days|365 dni|the next 365 days|another 365 days|fifty shades|50 shades|mastram)\b/.test(t))) return true;
    const genres = Array.isArray(item.genres) ? item.genres : [];
    const explicitGenre = /^(?:erotica|erotic|erotic thriller|hentai|softcore|hardcore|pornography|xxx|nsfw|sex comedy)$/i;
    const explicitPlot = /\b(?:pornographic|pornography|sexually explicit|explicit sexual (?:acts|content|scenes)|primarily (?:about|depicting) sex|erotic (?:film|series|drama|thriller)|softcore|hardcore)\b/i;
    return genres.some(g => explicitGenre.test(String(g).trim()))
      || titles.some(t => /\b(?:hentai|pornography|pornographic|softcore|hardcore|erotica)\b/i.test(t))
      || explicitPlot.test(String(item.plot || ""));
  }
  function isSafeForTrending(item) {
    if (!item || !item.title) return false;
    if (isAdminNow()) return true;
    const titleStr = String(item.title || "");
    const plotStr = String(item.plot || "");
    if (TRENDING_EXPLICIT_TITLE_RE.test(titleStr)) return false;
    if (item.altTitle && TRENDING_EXPLICIT_TITLE_RE.test(String(item.altTitle))) return false;
    if (TRENDING_EXPLICIT_TEXT_RE.test(`${titleStr} ${plotStr}`)) return false;
    if (Array.isArray(item.genres) && item.genres.some(g => TRENDING_EXPLICIT_GENRE_RE.test(String(g || "").trim()))) return false;
    const certRaw = String(item.age?.raw || item.certification || item.contentRating || "").trim();
    if (certRaw && TRENDING_EXPLICIT_CERT_RE.test(certRaw)) return false;
    if (item.isAdult === true) return false;
    return true;
  }

  function trendingTitleKey(item) {
    const title = normStr(item?.title || "");
    return title ? `${title}:${Number(item?.year) || ""}` : "";
  }
  function interleaveUnique(listA, listB, limit = 12) {
    const out = [], seen = new Set();
    const maxLen = Math.max(listA.length, listB.length);
    for (let i = 0; i < maxLen && out.length < limit; i++) {
      for (const arr of [listA, listB]) {
        const it = arr[i];
        if (!it || !it.uid || !isSafeForTrending(it)) continue;
        const titleKey = trendingTitleKey(it);
        const imdbKey = String(it.imdbId || '').toLowerCase();
        if ((titleKey && seen.has(`title:${titleKey}`)) || (imdbKey && seen.has(`imdb:${imdbKey}`))) continue;
        if (titleKey) seen.add(`title:${titleKey}`);
        if (imdbKey) seen.add(`imdb:${imdbKey}`);
        out.push({ ...it, displayRank: out.length + 1 });
        if (out.length >= limit) break;
      }
    }
    return out;
  }
  function mapCinemetaTrending(m, type, idx, sourceName = "Cinemeta", boostRank = true) {
    const id = m?.id && /^tt\d+/i.test(m.id) ? m.id : null;
    if (boostRank && id && (!trendingRankMap.has(id) || idx + 1 < trendingRankMap.get(id))) trendingRankMap.set(id, idx + 1);
    const { year, endYear } = parseYearFromReleaseInfo(m?.releaseInfo);
    const rVal = m?.imdbRating && !isNaN(Number(m.imdbRating)) ? Number(m.imdbRating) : null;
    return {
      uid: id ? `imdb_${id}` : `tr_${type}_${normStr(m?.name || "")}`,
      title: m?.name || "", year, endYear, releaseInfo: m?.releaseInfo || null, type, imdbId: id,
      poster: m?.poster || (id ? `https://images.metahub.space/poster/medium/${id}/img` : null),
      posterPool: m?.poster ? [m.poster] : [], rating: rVal, ratingSource: rVal ? "IMDb" : null,
      genres: Array.isArray(m?.genres) ? m.genres : [], plot: m?.description || "",
      certification: m?.certification || m?.contentRating || "", isAdult: m?.adult === true,
      trendingRank: idx + 1, sources: [sourceName]
    };
  }
  async function fetchAppleIndiaTopMovies() {
    try {
      const rss = await fetchJSON("https://itunes.apple.com/in/rss/topmovies/limit=30/json", null, 3400);
      const entries = Array.isArray(rss?.feed?.entry) ? rss.feed.entry : [];
      return entries.map((e, i) => {
        const rawTitle = String(e?.["im:name"]?.label || "").trim();
        if (!rawTitle) return null;
        const yearInTitle = rawTitle.match(/\(((?:19|20)\d{2})\)\s*$/);
        const title = rawTitle.replace(/\s*\((?:19|20)\d{2}\)\s*$/g, "").trim() || rawTitle;
        const imgs = Array.isArray(e?.["im:image"]) ? e["im:image"] : [];
        const poster = cleanImgUrl(imgs[imgs.length - 1]?.label || imgs[0]?.label || "");
        const rel = e?.["im:releaseDate"]?.label || "";
        const relYear = rel ? parseInt(rel.slice(0, 4), 10) : NaN;
        const year = Number.isFinite(relYear) ? relYear : (yearInTitle ? parseInt(yearInTitle[1], 10) : null);
        const genre = e?.category?.attributes?.label || "";
        const rawId = e?.id?.attributes?.["im:id"] || `${normStr(title)}_${year || i}`;
        return {
          uid: `in_itunes_${rawId}`, title, year: Number.isFinite(year) ? year : null,
          type: "movie", imdbId: null, poster, posterPool: poster ? [poster] : [],
          rating: null, ratingSource: null, genres: genre ? [genre] : [],
          plot: e?.summary?.label || "", trendingRank: i + 1, sources: ["iTunes IN"]
        };
      }).filter(it => it && isSafeForTrending(it)).slice(0, 20).map((it, i) => ({ ...it, displayRank: i + 1 }));
    } catch { return []; }
  }
  async function fetchIndiaTrendingFeed() {
    const appleMoviesPromise = fetchAppleIndiaTopMovies();
    // 1. Primary: IndiaStreams public Stremio catalog (Netflix/Prime/Hotstar/SonyLIV/ZEE5 India)
    try {
      const base = "https://indiastreams.rdata.in";
      const manifest = await fetchJSON(`${base}/manifest.json`, null, 3400);
      const cats = Array.isArray(manifest?.catalogs) ? manifest.catalogs : [];
      const scoreCat = (c) => {
        const hay = `${c?.id || ""} ${c?.name || ""}`.toLowerCase();
        let sc = 0;
        if (/trending|hot|top|popular/.test(hay)) sc += 5;
        if (/india|hindi|bollywood|ott/.test(hay)) sc += 3;
        if (/netflix|prime|hotstar|jio|sonyliv|zee5/.test(hay)) sc += 2;
        if (/adult|18\+|search/.test(hay)) sc -= 10;
        return sc;
      };
      const pickCat = (type) => cats
        .filter(c => {
          const hay = `${c?.id || ""} ${c?.name || ""}`;
          return c?.type === type && c?.id
            && /\b(?:trending|trend|hot|most[ _-]?watched|most[ _-]?viewed)\b/i.test(hay)
            && !(Array.isArray(c.extra) && c.extra.some(e => e?.name === "search" && e?.isRequired))
            && !/adult|18\+|search/i.test(hay);
        })
        .sort((a, b) => scoreCat(b) - scoreCat(a))[0] || null;
      const mCat = pickCat("movie");
      const sCat = pickCat("series");
      const reqs = [];
      if (mCat) reqs.push(fetchJSON(`${base}/catalog/movie/${encodeURIComponent(mCat.id)}.json`, null, 3600).then(d => (Array.isArray(d?.metas) ? d.metas : []).slice(0, 35).map((m, i) => mapCinemetaTrending(m, "movie", i, "IndiaStreams"))));
      if (sCat) reqs.push(fetchJSON(`${base}/catalog/series/${encodeURIComponent(sCat.id)}.json`, null, 3600).then(d => (Array.isArray(d?.metas) ? d.metas : []).slice(0, 35).map((m, i) => mapCinemetaTrending(m, "series", i, "IndiaStreams"))));
      if (reqs.length) {
        const settled = await Promise.allSettled(reqs);
        const movs = settled[0]?.status === "fulfilled" ? settled[0].value : [];
        const sers = settled[1]?.status === "fulfilled" ? settled[1].value : [];
        const combined = interleaveUnique(movs.filter(x => x.title), sers.filter(x => x.title), 20);
        if (combined.length) {
          const appleMovies = await appleMoviesPromise;
          const allIndiaItems = interleaveUnique(combined, appleMovies, 20);
          return { items: allIndiaItems.length ? allIndiaItems : combined, source: appleMovies.length ? "India OTT + Movie Chart" : "India OTT Trending" };
        }
      }
    } catch {}

    const appleMovies = await appleMoviesPromise;
    if (appleMovies.length) return { items: appleMovies.slice(0, 20), source: "India Top Movies (Apple)" };
    return { items: [], source: "" };
  }
  async function loadTrendingFeeds(forceRetryIndia = false) {
    if (trendingFeed.loading) return;
    if (trendingFeed.loaded && !forceRetryIndia) return;

    if (!forceRetryIndia) {
      const cached = safeGetJSON(TREND_CACHE_KEY, null);
      if (cached && Number(cached.savedAt) > 0 && Date.now() - Number(cached.savedAt) < TREND_TTL_MS && (cached.india?.length || cached.world?.length)) {
        trendingFeed.india = (Array.isArray(cached.india) ? cached.india : []).filter(isSafeForTrending).map((it, i) => ({ ...it, displayRank: i + 1 }));
        trendingFeed.world = (Array.isArray(cached.world) ? cached.world : []).filter(isSafeForTrending).map((it, i) => ({ ...it, displayRank: i + 1 }));
        trendingFeed.indiaSource = cached.indiaSource || "";
        trendingFeed.worldSource = cached.worldSource || "";
        trendingFeed.indiaFailed = trendingFeed.india.length === 0;
        [...trendingFeed.india, ...trendingFeed.world].forEach((it, idx) => {
          const r = it.trendingRank || idx + 1;
          if (it.imdbId && (!trendingRankMap.has(it.imdbId) || r < trendingRankMap.get(it.imdbId))) trendingRankMap.set(it.imdbId, r);
        });
        trendingFeed.loaded = true;
        if (state.searchMount && !(state.activeInput?.value || "").trim()) renderSearchHome();
        return;
      }
    }

    trendingFeed.loading = true;
    if (forceRetryIndia) { trendingFeed.indiaFailed = false; if (state.searchMount && !(state.activeInput?.value || "").trim()) renderSearchHome(); }
    try {
      const workerBase = getWorkerBase();
      const includeWorld = !forceRetryIndia || !trendingFeed.world.length;
      const tasks = [fetchIndiaTrendingFeed()];
      if (includeWorld) tasks.push(workerBase ? fetchJSON(`${workerBase}?action=trending_feed`, null, 4500) : Promise.resolve(null));
      const res = await Promise.allSettled(tasks);
      if (res[0]?.status === "fulfilled" && res[0].value) {
        trendingFeed.india = res[0].value.items || [];
        trendingFeed.indiaSource = res[0].value.source || "";
        trendingFeed.indiaFailed = trendingFeed.india.length === 0;
      } else {
        trendingFeed.indiaFailed = trendingFeed.india.length === 0;
      }

      if (includeWorld) {
        const liveWorld = res[1]?.status === "fulfilled" ? res[1].value : null;
        const liveItems = Array.isArray(liveWorld?.items) ? liveWorld.items.filter(isSafeForTrending) : [];
        const theatricalIndia = Array.isArray(liveWorld?.theatricalIndia) ? liveWorld.theatricalIndia.filter(isSafeForTrending) : [];
        const theatricalWorld = Array.isArray(liveWorld?.theatricalWorld) ? liveWorld.theatricalWorld.filter(isSafeForTrending) : [];
        if (liveWorld?.success) {
          const indiaMix = interleaveUnique(trendingFeed.india, theatricalIndia, 20);
          if (indiaMix.length) {
            trendingFeed.india = indiaMix;
            trendingFeed.indiaSource = theatricalIndia.length ? "India OTT + Theater" : trendingFeed.indiaSource;
            trendingFeed.indiaFailed = false;
          }
          const worldMix = interleaveUnique(liveItems, theatricalWorld, 20);
          if (worldMix.length) {
            trendingFeed.world = worldMix;
            trendingFeed.worldSource = theatricalWorld.length ? "TMDB Daily + Theater" : (liveWorld.source || "TMDB Daily");
          }
        }
        if (!trendingFeed.world.length) {
          const fallbackResults = await Promise.allSettled([
            fetchJSON("https://v3-cinemeta.strem.io/catalog/movie/top.json", null, 3800),
            fetchJSON("https://v3-cinemeta.strem.io/catalog/series/top.json", null, 3800)
          ]);
          const movData = fallbackResults[0]?.status === "fulfilled" ? fallbackResults[0].value : null;
          const serData = fallbackResults[1]?.status === "fulfilled" ? fallbackResults[1].value : null;
          const movList = Array.isArray(movData?.metas) ? movData.metas.slice(0, 35).map((m, i) => mapCinemetaTrending(m, "movie", i, "Cinemeta")) : [];
          const serList = Array.isArray(serData?.metas) ? serData.metas.slice(0, 35).map((m, i) => mapCinemetaTrending(m, "series", i, "Cinemeta")) : [];
          const fallbackWorld = interleaveUnique(movList, serList, 20).filter(isSafeForTrending);
          if (fallbackWorld.length) {
            trendingFeed.world = fallbackWorld;
            trendingFeed.worldSource = "Cinemeta";
          }
        }
      }      trendingFeed.india = trendingFeed.india.map((it, i) => ({ ...it, displayRank: i + 1, trendingRank: i + 1 }));
      trendingFeed.world = trendingFeed.world.map((it, i) => ({ ...it, displayRank: i + 1, trendingRank: i + 1 }));
      trendingRankMap.clear();
      for (const it of trendingFeed.india) {
        if (it.imdbId && !trendingRankMap.has(it.imdbId)) trendingRankMap.set(it.imdbId, it.displayRank);
      }
      for (const it of trendingFeed.world) {
        if (it.imdbId && !trendingRankMap.has(it.imdbId)) trendingRankMap.set(it.imdbId, it.displayRank);
      }
      trendingFeed.loaded = trendingFeed.india.length > 0 || trendingFeed.world.length > 0;
      if (trendingFeed.loaded) {
        const cacheStamp = (trendingFeed.india.length > 0 && trendingFeed.world.length > 0) ? Date.now() : (Date.now() - TREND_TTL_MS + 15 * 60 * 1000);
        try {
          localStorage.setItem(TREND_CACHE_KEY, JSON.stringify({
            savedAt: cacheStamp,
            india: trendingFeed.india,
            world: trendingFeed.world,
            indiaSource: trendingFeed.indiaSource,
            worldSource: trendingFeed.worldSource
          }));
        } catch {}
      }
      if (state.searchMount && !(state.activeInput?.value || "").trim()) renderSearchHome();
    } catch {}
    finally {
      trendingFeed.loading = false;
      if (state.searchMount && !(state.activeInput?.value || "").trim()) renderSearchHome();
    }
  }

  async function fetchIMDb(query, signal, highPriority = false) {
    try {
      const data = await runIMDbPriority(() => fetchJSON(`https://imdb.iamidiotareyoutoo.com/search?q=${encodeURIComponent(query)}`, signal, 3800), highPriority);
      return (Array.isArray(data?.description) ? data.description : []).map(x => {
        const id = x["#IMDB_ID"] || null, title = x["#TITLE"] || ""; if (!title) return null;
        const yr = x["#YEAR"] ? parseInt(x["#YEAR"], 10) : null, aka = x["#AKA"] ? String(x["#AKA"]).trim() : null;
        return {
          uid: id ? `imdb_${id}` : `imdb_${normStr(title)}_${yr || ""}`, title,
          altTitle: aka && normStr(aka) !== normStr(title) ? aka : null, year: Number.isFinite(yr) ? yr : null,
          endYear: null, type: null, typeUncertain: true, imdbId: id,
          poster: x["#IMG_POSTER"] || null, posterPool: x["#IMG_POSTER"] ? [x["#IMG_POSTER"]] : [],
          rating: x["#RATING"] ? Number(x["#RATING"]) : null, ratingSource: x["#RATING"] ? "IMDb" : null,
          age: pickFirstValidAge([x["#CONTENT_RATING"], x["#CERTIFICATE"], x["#RATED"]], "IMDb"),
          cast: x["#ACTORS"] ? x["#ACTORS"].split(",").map(s => s.trim()).filter(Boolean) : [], castDetailed: [],
          genres: [], plot: "", sources: ["IMDb"], imdbRank: x["#RANK"] || 999999
        };
      }).filter(Boolean);
    } catch { return []; }
  }
  async function fetchIMDbDetails(imdbId, signal, highPriority = false) {
    if (!imdbId) return null;
    const key = `imdb_detail_${imdbId}`; if (enrichCache.has(key)) return enrichCache.get(key);
    try {
      const data = await runIMDbPriority(() => fetchJSON(`https://imdb.iamidiotareyoutoo.com/search?tt=${encodeURIComponent(imdbId)}`, signal, 4400), highPriority);
      const s = data?.short || {}, top = data?.top || {}, main = data?.main || {}, fake = data?.fake || {}, story = data?.storyLine || {}, alt = data?.imdb || {};
      const ratingVal = s?.aggregateRating?.ratingValue ?? top?.ratingsSummary?.aggregateRating ?? main?.ratingsSummary?.aggregateRating ?? alt?.rating ?? null;
      const ratingVotesRaw = s?.aggregateRating?.ratingCount ?? top?.ratingsSummary?.voteCount ?? main?.ratingsSummary?.voteCount ?? alt?.votes ?? null;
      const ratingVotes = parseVoteCount(ratingVotesRaw);
      const ratingNumber = Number(ratingVal);
      const hasValidRating = Number.isFinite(ratingNumber) && ratingNumber > 0 && ratingNumber <= 10;
      const certCands = [
        { val: s?.contentRating, src: "IMDb" }, { val: top?.certificate?.rating, src: "IMDb" },
        { val: main?.certificate?.rating, src: "IMDb" }, { val: story?.certificate?.rating, src: "IMDb" },
        { val: fake?.["#CONTENT_RATING"], src: "IMDb" }, { val: alt?.certificate, src: "IMDb" }
      ];
      for (const edges of [top?.certificates?.edges, main?.certificates?.edges, data?.certificates?.edges]) {
        if (Array.isArray(edges)) {
          [...edges].sort((a, b) => {
            const r = c => c === "IN" ? 0 : c === "US" ? 1 : c === "GB" ? 2 : 3;
            return r(a?.node?.country?.id || "") - r(b?.node?.country?.id || "");
          }).forEach(e => { if (e?.node?.rating) certCands.push({ val: e.node.rating, src: e?.node?.country?.id ? `IMDb ${e.node.country.id}` : "IMDb" }); });
        }
      }
      const age = pickFirstValidAge([...certCands, ...deepScanCertificates(data)], "IMDb");
      const typeStr = String(s?.["@type"] || top?.titleType?.id || alt?.type || "").toLowerCase();
      const isSeries = typeStr.includes("series") || typeStr.includes("tv");
      const rawSeasonsArr = main?.episodes?.seasons || top?.episodes?.seasons || [];
      const cleanSeasonsArr = Array.isArray(rawSeasonsArr)
        ? rawSeasonsArr.filter(snObj => {
            const rawN = String(snObj?.number ?? snObj?.name ?? snObj ?? "").trim();
            const n = Number(rawN);
            return Number.isFinite(n) && n > 0 && n < 1950;
          })
        : [];
      const yearSeasonsArr = Array.isArray(rawSeasonsArr) && !cleanSeasonsArr.length
        ? rawSeasonsArr.filter(snObj => {
            const n = Number(String(snObj?.number ?? snObj?.name ?? snObj ?? "").trim());
            return Number.isFinite(n) && n >= 1950 && n <= 2050;
          })
        : [];
      const seasonsArrLen = cleanSeasonsArr.length || yearSeasonsArr.length;
      const castEdges = main?.cast?.edges || top?.cast?.edges || [];
      const castDetailed = Array.isArray(castEdges) ? castEdges.slice(0, 160).map(e => ({
        name: e?.node?.name?.nameText?.text || "", role: e?.node?.characters?.[0]?.name || "", photo: e?.node?.name?.primaryImage?.url || null
      })).filter(c => c.name) : [];
      const dirSet = new Map();
      const writSet = new Map();
      const pushCrewName = (m, nm) => { const s = String(nm || "").trim(); if (s) m.set(normStr(s), s); };
      if (Array.isArray(s?.director)) s.director.forEach(d => pushCrewName(dirSet, d?.name));
      if (Array.isArray(s?.creator)) s.creator.filter(w => w?.["@type"] === "Person").forEach(w => pushCrewName(writSet, w?.name));
      if (Array.isArray(s?.author)) s.author.filter(w => w?.["@type"] === "Person").forEach(w => pushCrewName(writSet, w?.name));
      for (const pc of (Array.isArray(main?.principalCredits) ? main.principalCredits : (Array.isArray(top?.principalCredits) ? top.principalCredits : []))) {
        const cat = String(pc?.category?.text || pc?.category?.id || "");
        const creds = Array.isArray(pc?.credits) ? pc.credits : [];
        for (const cr of creds) {
          const nm = cr?.name?.nameText?.text || "";
          const photo = cr?.name?.primaryImage?.url || null;
          if (!nm) continue;
          if (/director/i.test(cat)) {
            pushCrewName(dirSet, nm);
            castDetailed.push({ name: nm, role: "Director", photo });
          } else if (/writer|creator/i.test(cat)) {
            pushCrewName(writSet, nm);
            castDetailed.push({ name: nm, role: /creator/i.test(cat) ? "Creator" : "Writer", photo });
          }
        }
      }
      const gallery = [];
      const imdbPosters = [];
      const imdbBgs = [];
      const pushImdbPoster = (raw) => {
        const u = resizeMediaUrl(raw, 380);
        if (u && imdbPosters.length < 40 && !imdbPosters.some(x => visualImgKey(x) === visualImgKey(u))) imdbPosters.push(u);
      };
      const pushImdbBg = (raw) => {
        const u = resizeMediaUrl(raw, 800);
        if (u && imdbBgs.length < 60 && !imdbBgs.some(x => visualImgKey(x) === visualImgKey(u))) imdbBgs.push(u);
        if (u && gallery.length < 60 && !gallery.some(x => visualImgKey(x) === visualImgKey(u))) gallery.push(u);
      };
      const pushPrimaryCandidate = (url, w, h) => {
        if (!url) return;
        if (w && h && w > h * 1.1) pushImdbBg(url);
        else pushImdbPoster(url);
      };
      pushPrimaryCandidate(s?.image, 0, 0);
      pushPrimaryCandidate(top?.primaryImage?.url, Number(top?.primaryImage?.width || 0), Number(top?.primaryImage?.height || 0));
      pushPrimaryCandidate(main?.primaryImage?.url, Number(main?.primaryImage?.width || 0), Number(main?.primaryImage?.height || 0));
      pushImdbPoster(fake?.["#IMG_POSTER"]);
      pushImdbPoster(alt?.poster);
      if (s?.trailer?.thumbnailUrl) pushImdbBg(s.trailer.thumbnailUrl);
      for (const edges of [main?.titleMainImages?.edges, top?.titleMainImages?.edges, data?.images?.edges]) {
        if (Array.isArray(edges)) {
          for (const e of edges) {
            const node = e?.node || e;
            const rawU = cleanImgUrl(node?.url || "");
            if (!rawU) continue;
            const w = Number(node?.width || 0), h = Number(node?.height || 0);
            if (w && h && h >= w * 1.12) {
              pushImdbPoster(rawU);
            } else {
              pushImdbBg(rawU);
            }
          }
        }
      }
      const mcRaw = Number(main?.metacritic?.metascore?.score ?? top?.metacritic?.metascore?.score ?? alt?.metascore ?? 0);
      const imdbRatings = [];
      if (hasValidRating) imdbRatings.push({ source: "IMDb", value: ratingNumber, canonical: true });
      if (Number.isFinite(mcRaw) && mcRaw > 0 && mcRaw <= 100) imdbRatings.push({ source: "Metacritic", value: Math.round(mcRaw) });
      const res = {
        rating: hasValidRating ? ratingNumber : null, ratingSource: hasValidRating ? "IMDb" : null, ratingVotes: hasValidRating ? ratingVotes : null, ratingIsCanonical: hasValidRating,
        ...(imdbRatings.length ? { ratings: imdbRatings } : {}), age,
        year: Number(top?.releaseYear?.year || alt?.year || (s?.datePublished ? String(s.datePublished).slice(0, 4) : 0)) || null,
        endYear: Number(top?.releaseYear?.endYear || 0) || null, type: isSeries ? "series" : (/^(movie|featurefilm|shortfilm|tvmovie)$/.test(typeStr) ? "movie" : null),
        seasonsCount: isSeries && seasonsArrLen ? seasonsArrLen : null,
        episodesCount: isSeries ? (main?.episodes?.episodes?.total ?? top?.episodes?.episodes?.total ?? null) : null,
        isYearSeasonScheme: Boolean(isSeries && !cleanSeasonsArr.length && yearSeasonsArr.length),
        countPrio: 90,
        cast: castDetailed.length ? castDetailed.map(c => c.name) : (Array.isArray(s?.actor) ? s.actor.map(a => a?.name).filter(Boolean) : []),
        castDetailed,
        directors: [...dirSet.values()],
        writers: [...writSet.values()],
        genres: Array.isArray(s?.genre) ? s.genre : (typeof s?.genre === "string" ? [s.genre] : (top?.genres?.genres || []).map(g => g.text).filter(Boolean)),
        runtime: (top?.runtime?.seconds || main?.runtime?.seconds) ? formatRuntimeMinutes(Math.round((top?.runtime?.seconds || main?.runtime?.seconds) / 60)) : formatRuntimeMinutes(s?.duration),
        plot: stripHtml(top?.plot?.plotText?.plainText || s?.description || alt?.plot || ""),
        poster: imdbPosters[0] || null,
        posterPool: imdbPosters,
        backgrounds: imdbBgs,
        gallery,
        trailerUrl: s?.trailer?.url || s?.trailer?.embedUrl || null,
        countries: Array.isArray(top?.countriesOfOrigin?.countries) ? top.countriesOfOrigin.countries.map(c => c?.text || c?.id).filter(Boolean) : [],
        languages: Array.isArray(top?.spokenLanguages?.spokenLanguages) ? top.spokenLanguages.spokenLanguages.map(l => l?.text || l?.id).filter(Boolean) : [],
        statusRaw: top?.productionStatus?.currentProductionStage?.text || top?.seriesStatus?.text || (isSeries && top?.releaseYear?.endYear ? "Ended" : null),
        airDate: s?.datePublished || null, sources: ["IMDb"]
      };
      if (res.rating || res.age || res.poster || res.castDetailed.length || res.plot) enrichCache.set(key, res);
      return res;
    } catch { return null; }
  }
  async function fetchIMDbSeasonEpisodes(imdbId, seasonNum, signal, tmdbId = null) {
    const cleanImdb = imdbId && /^tt\d{6,10}$/i.test(imdbId) ? imdbId : "";
    const cleanTmdb = tmdbId ? String(tmdbId).replace(/\D/g, "") : "";
    if ((!cleanImdb && !cleanTmdb) || !seasonNum) return [];
    const key = `${cleanImdb || ("tmdb_" + cleanTmdb)}_lsn_${seasonNum}`;
    if (seasonImdbCache.has(key)) return seasonImdbCache.get(key);
    try {
      const workerSeasonP = navigator.onLine
        ? fetchJSON(`${getWorkerBase()}?action=tmdb_season&id=${encodeURIComponent(cleanImdb)}&tmdb=${encodeURIComponent(cleanTmdb)}&s=${encodeURIComponent(seasonNum)}`, signal, 4200)
            .then(d => Array.isArray(d?.episodes) ? d.episodes : [])
            .catch(() => [])
        : Promise.resolve([]);
      const imdbDirectP = cleanImdb
        ? runIMDbPriority(() => fetchJSON(`https://imdb.iamidiotareyoutoo.com/search?tt=${encodeURIComponent(cleanImdb)}&lsn=${encodeURIComponent(seasonNum)}`, signal, 3800), true)
            .then(data => {
              const out = [];
              const collect = node => {
                if (!node || typeof node !== "object") return;
                const en = node.episodeNumber ?? node.number ?? node.series?.episodeNumber?.episodeNumber;
                const sn = node.seasonNumber ?? node.season ?? node.series?.episodeNumber?.seasonNumber ?? seasonNum;
                const title = node.titleText?.text || node.originalTitleText?.text || node.name || node.title || "";
                if (en != null && Number.isFinite(Number(en)) && (title || node.ratingsSummary || node.releaseDate)) {
                  const rd = node.releaseDate;
                  const airdate = typeof rd === "string" ? rd.slice(0, 10) : (rd?.year ? (rd.month && rd.day ? `${rd.year}-${String(rd.month).padStart(2, "0")}-${String(rd.day).padStart(2, "0")}` : String(rd.year)) : null);
                  const rVal = node.ratingsSummary?.aggregateRating ?? node.rating?.average ?? (typeof node.rating === "number" ? node.rating : null);
                  const rt = node.runtime?.seconds ? Math.round(node.runtime.seconds / 60) : parseDurationToMinutes(node.runtime);
                  const img = node.primaryImage?.url || node.image?.medium || node.image?.url || null;
                  out.push({
                    id: node.id || `${cleanImdb}_s${sn}e${en}`, imdbId: node.id && /^tt\d+/i.test(node.id) ? node.id : null,
                    season: Number(sn), number: Number(en), name: title || `Episode ${en}`, airdate, runtime: rt,
                    rating: rVal ? { average: Number(rVal), source: "IMDb" } : null, ratingSource: rVal ? "IMDb" : null,
                    summary: stripHtml(node.plot?.plotText?.plainText || node.summary || node.description || ""), image: img ? { medium: img } : null
                  });
                }
              };
              for (const arr of [data?.main?.episodes?.episodes?.edges, data?.top?.episodes?.episodes?.edges, data?.episodes?.edges, data?.episodes, data?.data?.episodes, data?.description, data?.main?.episodes?.items]) {
                if (Array.isArray(arr)) arr.forEach(x => collect(x?.node || x));
              }
              return out;
            }).catch(() => [])
        : Promise.resolve([]);
      const [wRes, iRes] = await Promise.allSettled([workerSeasonP, imdbDirectP]);
      const wEps = wRes.status === "fulfilled" ? wRes.value : [];
      const iEps = iRes.status === "fulfilled" ? iRes.value : [];
      const eps = mergeEpisodes(wEps, iEps);
      if (eps.length) seasonImdbCache.set(key, eps);
      return eps;
    } catch { return []; }
  }
  async function fetchCinemetaGenreCatalog(type, genre, signal) {
    if (!genre) return [];
    const t = (type === "series" || type === "anime") ? "series" : "movie";
    const key = `cm_gen_${t}_${normStr(genre)}`;
    if (enrichCache.has(key)) return enrichCache.get(key);
    try {
      const data = await fetchJSON(`https://v3-cinemeta.strem.io/catalog/${t}/top/genre=${encodeURIComponent(genre)}.json`, signal, 3000);
      const out = (Array.isArray(data?.metas) ? data.metas : []).slice(0, 20).map((m, idx) => {
        const id = m.id && /^tt\d+/i.test(m.id) ? m.id : null;
        const { year, endYear } = parseYearFromReleaseInfo(m.releaseInfo);
        const poster = cleanImgUrl(m.poster) || null;
        const rVal = m.imdbRating && !isNaN(Number(m.imdbRating)) ? Number(m.imdbRating) : null;
        return {
          uid: id ? `imdb_${id}` : `cmg_${t}_${normStr(m.name)}_${year || ""}`, title: m.name || "", year, endYear,
          releaseInfo: m.releaseInfo || null, type: t, imdbId: id,
          poster, posterPool: poster ? [poster] : [], rating: rVal, ratingSource: rVal ? "IMDb" : null,
          genres: Array.isArray(m.genres) ? m.genres : [], plot: m.description || "",
          cast: Array.isArray(m.cast) ? m.cast : [], directors: Array.isArray(m.director) ? m.director : [],
          trendingRank: id ? (trendingRankMap.get(id) || null) : null, cinemetaPos: idx + 1, sources: ["Cinemeta"]
        };
      }).filter(x => x.title);
      if (out.length) enrichCache.set(key, out);
      return out;
    } catch { return []; }
  }
  async function fetchCinemetaSearch(query, type, signal) {
    try {
      const data = await fetchJSON(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(query)}.json`, signal, 3200);
      return (Array.isArray(data?.metas) ? data.metas : []).map((m, idx) => {
        const id = m.id && /^tt\d+/i.test(m.id) ? m.id : null;
        const { year, endYear } = parseYearFromReleaseInfo(m.releaseInfo);
        const poster = m.poster || (id ? `https://images.metahub.space/poster/medium/${id}/img` : null);
        const rVal = m.imdbRating && !isNaN(Number(m.imdbRating)) ? Number(m.imdbRating) : null;
        return {
          uid: id ? `imdb_${id}` : `cm_${type}_${normStr(m.name)}_${year || ""}`, title: m.name || "", year, endYear,
          releaseInfo: m.releaseInfo || null, type: type === "series" ? "series" : "movie", imdbId: id,
          poster, posterPool: poster ? [poster] : [], rating: rVal, ratingSource: rVal ? "IMDb" : null,
          age: pickFirstValidAge([m.certification, m.contentRating], "Cinemeta"),
          cast: Array.isArray(m.cast) ? m.cast : [], castDetailed: [], directors: Array.isArray(m.director) ? m.director : [],
          genres: Array.isArray(m.genres) ? m.genres : [], runtime: formatRuntimeMinutes(m.runtime), plot: m.description || "",
          awards: m.awards || null, trendingRank: id ? (trendingRankMap.get(id) || null) : null, cinemetaPos: idx + 1, sources: ["Cinemeta"]
        };
      }).filter(x => x.title);
    } catch { return []; }
  }
  async function fetchTMDBAddonMeta(imdbId, itemType, signal, timeoutMs = 3400) {
    if (!imdbId || !/^tt\d+/i.test(imdbId)) return null;
    const types = (itemType === "series" || itemType === "anime") ? ["series", "movie"] : ["movie", "series"];
    for (const t of types) {
      const key = `tmdb_pub_${t}_${imdbId}`; if (enrichCache.has(key)) return enrichCache.get(key);
      try {
        const data = await fetchJSON(`https://94c8cb9f702d-tmdb-addon.baby-beamup.club/meta/${t}/${encodeURIComponent(imdbId)}.json`, signal, timeoutMs);
        const m = data?.meta; if (!m?.name) continue;
        const certCands = [
          { val: m.certification, src: "TMDB-Pub" }, { val: m.ageRating, src: "TMDB-Pub" },
          { val: m.contentRating, src: "TMDB-Pub" }, { val: m.rated, src: "TMDB-Pub" },
          { val: m.mpaa, src: "TMDB-Pub" }, { val: m.maturityRating, src: "TMDB-Pub" }
        ];
        if (Array.isArray(m.links)) m.links.forEach(lk => { if (lk?.category && /cert|rating|age|maturity/i.test(lk.category) && lk.name) certCands.push({ val: lk.name, src: "TMDB-Pub" }); });
        const age = pickFirstValidAge(certCands, "TMDB-Pub");
        const castDetailed = Array.isArray(m.app_extras?.cast) ? m.app_extras.cast.slice(0, 160).map(c => ({ name: c?.name || "", role: c?.character || c?.role || "", photo: cleanImgUrl(c?.photo || c?.image || null) })).filter(c => c.name) : [];
        const rVal = m.imdbRating && !isNaN(Number(m.imdbRating)) ? Number(m.imdbRating) : null;
        const { year, endYear } = parseYearFromReleaseInfo(m.releaseInfo);
        const extractMetaTrailerIds = (metaObj) => {
          const out = [], push = (raw) => { const x = extractYouTubeId(raw); if (x && !out.includes(x)) out.push(x); };
          const trs = Array.isArray(metaObj?.trailers) ? metaObj.trailers : [];
          const sts = Array.isArray(metaObj?.trailerStreams) ? metaObj.trailerStreams : [];
          trs.filter(tr => /trailer/i.test(String(tr?.type || ""))).forEach(tr => push(tr?.source));
          sts.forEach(tr => push(tr?.ytId || tr?.source));
          trs.forEach(tr => push(tr?.source));
          return out;
        };
        const trailerIds = extractMetaTrailerIds(m);
        const ytId = trailerIds[0] || "";
        let episodes = [], seasonsCount = null;
        if (Array.isArray(m.videos) && m.videos.length) {
          episodes = m.videos.filter(v => Number(v.season) > 0 && Number(v.episode || v.number) > 0).map(v => ({
            id: v.id || `${imdbId}_${v.season}_${v.episode || v.number}`, season: Number(v.season), number: Number(v.episode || v.number),
            name: v.name || v.title || `Episode ${v.episode || v.number}`, airdate: v.released ? String(v.released).slice(0, 10) : null,
            runtime: parseDurationToMinutes(v.runtime) || null, rating: v.rating && !isNaN(Number(v.rating)) ? { average: Number(v.rating), source: "TMDB" } : null,
            summary: stripHtml(v.overview || v.description || ""), image: v.thumbnail ? { medium: v.thumbnail } : null
          }));
          if (episodes.length) seasonsCount = new Set(episodes.map(e => e.season)).size;
        }
        const res = {
          title: m.name, rating: rVal, ratingSource: rVal ? "IMDb" : null, age, year, endYear, releaseInfo: m.releaseInfo || null,
          type: t, poster: m.poster || null, posterPool: [m.poster, ...(Array.isArray(m.posters) ? m.posters : [])].filter(Boolean),
          background: cleanImgUrl(m.background) || null,
          backgrounds: [m.background, ...(Array.isArray(m.backgrounds) ? m.backgrounds : []), ...(Array.isArray(m.backdrops) ? m.backdrops : [])].map(cleanImgUrl).filter(Boolean),

          plot: stripHtml(m.description || ""), genres: Array.isArray(m.genres) ? m.genres : [],
          runtime: formatRuntimeMinutes(m.runtime), cast: castDetailed.length ? castDetailed.map(c => c.name) : (Array.isArray(m.cast) ? m.cast : []),
          castDetailed, directors: Array.isArray(m.director) ? m.director : (typeof m.director === "string" ? [m.director] : []),
          writers: Array.isArray(m.writer) ? m.writer : [], countries: m.country ? String(m.country).split(",").map(s => s.trim()).filter(Boolean) : [],
          languages: m.language ? String(m.language).split(",").map(s => s.trim()).filter(Boolean) : [],
          trailerUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : null, trailerYtId: ytId || null, trailerIds, statusRaw: m.status || null,
          seasonsCount: t === "series" ? seasonsCount : null, episodesCount: t === "series" ? (episodes.length || null) : null,
          episodes: t === "series" ? episodes : [], countPrio: 80, sources: ["TMDB-Pub"]
        };
        enrichCache.set(key, res);
        return res;
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted) return null;
      }
    }
    return null;
  }
  async function fetchCinemetaMeta(imdbId, itemType, signal) {
    if (!imdbId || !/^tt\d+/i.test(imdbId)) return null;
    const types = itemType === "series" || itemType === "anime" ? ["series", "movie"] : ["movie", "series"];
    for (const t of types) {
      const key = `cinemeta_meta_${t}_${imdbId}`; if (enrichCache.has(key)) return enrichCache.get(key);
      try {
        const data = await fetchJSON(`https://v3-cinemeta.strem.io/meta/${t}/${encodeURIComponent(imdbId)}.json`, signal, 3400);
        const m = data?.meta; if (!m?.name) continue;
        const rVal = m.imdbRating && !isNaN(Number(m.imdbRating)) ? Number(m.imdbRating) : null;
        const { year, endYear } = parseYearFromReleaseInfo(m.releaseInfo);
        const trailers = Array.isArray(m.trailers) ? m.trailers : [];
        const streams = Array.isArray(m.trailerStreams) ? m.trailerStreams : [];
        const trailerIds = [];
        const pushTr = (raw) => { const x = extractYouTubeId(raw); if (x && !trailerIds.includes(x)) trailerIds.push(x); };
        trailers.filter(tr => /trailer/i.test(String(tr?.type || ""))).forEach(tr => pushTr(tr?.source));
        streams.forEach(tr => pushTr(tr?.ytId || tr?.source));
        trailers.forEach(tr => pushTr(tr?.source));
        const ytId = trailerIds[0] || "";
        let episodes = [], seasonsCount = null;
        if (Array.isArray(m.videos) && m.videos.length) {
          episodes = m.videos.filter(v => Number(v.season) > 0 && Number(v.episode || v.number) > 0).map(v => ({
            id: v.id || `${imdbId}_${v.season}_${v.episode || v.number}`, season: Number(v.season), number: Number(v.episode || v.number),
            name: v.name || v.title || `Episode ${v.episode || v.number}`, airdate: v.released ? String(v.released).slice(0, 10) : null,
            runtime: parseDurationToMinutes(v.runtime) || null, rating: v.rating && !isNaN(Number(v.rating)) ? { average: Number(v.rating), source: "IMDb" } : null,
            summary: stripHtml(v.overview || v.description || ""), image: v.thumbnail ? { medium: v.thumbnail } : null
          }));
          if (episodes.length) seasonsCount = new Set(episodes.map(e => e.season)).size;
        }
        const rawExtraCast = Array.isArray(m.app_extras?.cast) ? m.app_extras.cast : (Array.isArray(m.credits_cast) ? m.credits_cast : []);
        const linkCast = Array.isArray(m.links)
          ? m.links.filter(lk => lk?.name && /cast|actor|actress|director|writer|creator/i.test(String(lk?.category || ""))).map(lk => ({
              name: lk.name,
              role: /director/i.test(lk.category) ? "Director" : (/writer|creator/i.test(lk.category) ? "Writer" : "Cast"),
              photo: null
            }))
          : [];
        const castDetailed = mergeCastDetailed(
          rawExtraCast.slice(0, 160).map(c => ({
            name: c?.name || "", role: c?.character || c?.role || "", photo: cleanImgUrl(c?.photo || c?.image || null)
          })).filter(c => c.name),
          linkCast
        );
        const res = {
          title: m.name, rating: rVal, ratingSource: rVal ? "IMDb" : null, age: pickFirstValidAge([m.certification, m.contentRating, m.rated], "Cinemeta"),
          year, endYear, releaseInfo: m.releaseInfo || null, type: t, poster: m.poster || `https://images.metahub.space/poster/medium/${imdbId}/img`,
          posterPool: [m.poster, ...(Array.isArray(m.posters) ? m.posters : []), `https://images.metahub.space/poster/medium/${imdbId}/img`].filter(Boolean),
          background: cleanImgUrl(m.background) || `https://images.metahub.space/background/medium/${imdbId}/img`,
          backgrounds: [m.background, ...(Array.isArray(m.backgrounds) ? m.backgrounds : []), ...(Array.isArray(m.backdrops) ? m.backdrops : []), `https://images.metahub.space/background/medium/${imdbId}/img`].map(cleanImgUrl).filter(Boolean),

          plot: stripHtml(m.description || ""), genres: Array.isArray(m.genres) ? m.genres : [], runtime: formatRuntimeMinutes(m.runtime),
          cast: castDetailed.length ? castDetailed.map(c => c.name) : (Array.isArray(m.cast) ? m.cast : []), castDetailed,
          directors: Array.isArray(m.director) ? m.director : (typeof m.director === "string" ? [m.director] : []),
          writers: Array.isArray(m.writer) ? m.writer : [], awards: m.awards || null,
          countries: m.country ? String(m.country).split(",").map(s => s.trim()).filter(Boolean) : [],
          languages: m.language ? String(m.language).split(",").map(s => s.trim()).filter(Boolean) : [],
          trailerUrl: ytId ? `https://www.youtube.com/watch?v=${ytId}` : null, trailerYtId: ytId || null, trailerIds, statusRaw: m.status || null,
          seasonsCount: t === "series" ? seasonsCount : null, episodesCount: t === "series" ? (episodes.length || null) : null,
          episodes: t === "series" ? episodes : [], countPrio: 80, sources: ["Cinemeta"]
        };
        enrichCache.set(key, res);
        return res;
      } catch {}
    }
    return null;
  }
  async function fetchItunes(query, country, entity, signal, limit = 35) {
    try {
      const data = await fetchJSON(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=${country}&entity=${entity}&limit=${limit}`, signal, 2800);
      return (Array.isArray(data?.results) ? data.results : []).map(x => {
        const isEp = x.kind === "tv-episode", isSeason = x.collectionType === "TV Season" || x.wrapperType === "collection";
        const rawTitle = isEp ? (x.trackName || "") : (isSeason ? (x.artistName || x.collectionName || "") : (x.trackName || x.collectionName || ""));
        if (!rawTitle) return null;
        const title = isSeason ? stripSeasonSuffix(rawTitle) : rawTitle;
        const yr = x.releaseDate ? parseInt(x.releaseDate.slice(0, 4), 10) : null;
        const poster = x.artworkUrl100 || x.artworkUrl60 || null;
        const isDir = !isEp && !isSeason && x.artistName;
        return {
          uid: `itunes_${x.trackId || x.collectionId || normStr(title)}`, title, year: Number.isFinite(yr) ? yr : null,
          type: isEp ? "episode" : (isSeason ? "series" : "movie"), parentShow: isEp ? (x.artistName || "") : null,
          poster, posterPool: poster ? [poster] : [], age: normalizeAge(x.contentAdvisoryRating, `iTunes ${country}`),
          cast: [], directors: isDir ? [x.artistName] : [], genres: x.primaryGenreName ? [x.primaryGenreName] : [],
          episodesCount: isSeason && x.trackCount ? x.trackCount : null, runtime: x.trackTimeMillis ? formatRuntimeMinutes(Math.round(x.trackTimeMillis / 60000)) : null,
          plot: x.longDescription || x.shortDescription || "", sources: ["iTunes"]
        };
      }).filter(Boolean);
    } catch { return []; }
  }
  async function fetchItunesMetadataForItem(item, signal) {
    const dirHint = Array.isArray(item.directors) && item.directors[0] ? normStr(item.directors[0]) : "";
    const key = `itunes_meta_v2_${normStr(item.title)}_${item.year || ""}_${item.type}_${dirHint}`; if (enrichCache.has(key)) return enrichCache.get(key);
    const isTV = item.type === "series" || item.type === "anime";
    const calls = isTV ? [fetchItunes(item.title, "US", "tvSeason", signal, 10), fetchItunes(item.title, "GB", "tvSeason", signal, 10)] : [fetchItunes(item.title, "IN", "movie", signal, 10), fetchItunes(item.title, "US", "movie", signal, 10)];
    const all = (await Promise.allSettled(calls)).flatMap(s => s.status === "fulfilled" ? s.value : []);
    const nTarget = normStr(stripSeasonSuffix(item.title));
    const titleMatchedCands = all.filter(cand => {
      const nCand = normStr(stripSeasonSuffix(cand.type === "episode" && cand.parentShow ? cand.parentShow : cand.title));
      if (stringSimilarity(nTarget, nCand) < 0.78 && nCand !== nTarget) return false;
      if (!isTV && item.year && cand.year && Math.abs(item.year - cand.year) > 2) return false;
      if (isTV && item.year && cand.year && cand.year < item.year - 1) return false;
      return true;
    });
    const uniqueDirs = new Set(titleMatchedCands.flatMap(c => c.directors || []).map(normStr).filter(Boolean));
    const itemHasDirs = Array.isArray(item.directors) && item.directors.length > 0;
    let bestAge = null, bestPoster = null, bestRuntime = null, bestGenres = [];
    for (const cand of titleMatchedCands) {
      if (hasMediaIdentityConflict(item, cand)) continue;
      if (cand.genres?.some(g => /\b(?:kids|family|animation)\b/i.test(String(g))) && Array.isArray(item.genres) && item.genres.length && !item.genres.some(g => /\b(?:kids|family|animation|anime)\b/i.test(String(g)))) continue;
      if (uniqueDirs.size > 1 && !itemHasDirs) continue;
      if (!bestAge && cand.age) bestAge = cand.age;
      if (!bestPoster && !item.poster && !item.imdbId && cand.poster) bestPoster = cand.poster;
      if (!bestRuntime && cand.runtime && cand.type !== "episode") bestRuntime = cand.runtime;
      if (!bestGenres.length && cand.genres?.length) bestGenres = cand.genres;
      if (bestAge && (bestPoster || item.poster || item.imdbId)) break;
    }
    const res = { age: bestAge, poster: bestPoster, runtime: bestRuntime, genres: bestGenres, sources: bestAge ? ["iTunes"] : [] };
    if (res.age || res.poster) enrichCache.set(key, res);
    return res;
  }
  async function fetchTVMaze(query, parsed, signal) {
    let shows = [];
    try {
      if (parsed.imdbId) { const single = await fetchJSON(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(parsed.imdbId)}`, signal, 3000); if (single?.id) shows = [{ show: single }]; }
      else { const data = await fetchJSON(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`, signal, 3000); shows = Array.isArray(data) ? data : []; }
    } catch { return []; }
    const results = shows.map(({ show: s }) => {
      if (!s?.name) return null;
      const rVal = s.rating?.average ? Number(s.rating.average) : null;
      return {
        uid: s.externals?.imdb ? `imdb_${s.externals.imdb}` : `tvmaze_${s.id}`, tvmazeId: s.id, title: s.name,
        year: s.premiered ? parseInt(s.premiered.slice(0, 4), 10) : null, endYear: s.ended ? parseInt(s.ended.slice(0, 4), 10) : null,
        type: "series", imdbId: s.externals?.imdb || null, poster: s.image?.medium || s.image?.original || null,
        posterPool: [s.image?.medium, s.image?.original].filter(Boolean), rating: rVal, ratingSource: rVal ? "TVMaze" : null,
        genres: Array.isArray(s.genres) ? s.genres : [], runtime: s.averageRuntime ? `${s.averageRuntime}m/ep` : null,
        statusRaw: s.status || null, network: s.network?.name || s.webChannel?.name || null, languages: s.language ? [s.language] : [],
        countries: s.network?.country?.name ? [s.network.country.name] : [], plot: stripHtml(s.summary || ""), tvmazeWeight: s.weight || 0, sources: ["TVMaze"]
      };
    }).filter(Boolean);
    if (results.length && (parsed.season !== null || parsed.episode !== null)) {
      const top = results[0];
      if (Math.max(stringSimilarity(parsed.baseTitle, top.title), tokenMatchScore(parsed.baseTitle, top.title)) >= 0.55) {
        if (parsed.season !== null && parsed.episode !== null) {
          try {
            const ep = await fetchJSON(`https://api.tvmaze.com/shows/${top.tvmazeId}/episodebynumber?season=${parsed.season}&number=${parsed.episode}`, signal, 2600);
            if (ep?.name) results.unshift({
              uid: `tvmaze_ep_${ep.id}`, tvmazeId: top.tvmazeId, title: ep.name, parentShow: top.title,
              year: ep.airdate ? parseInt(ep.airdate.slice(0, 4), 10) : top.year, airDate: ep.airdate || null,
              type: "episode", seasonNum: ep.season, episodeNum: ep.number, imdbId: top.imdbId,
              poster: ep.image?.medium || top.poster, posterPool: [ep.image?.medium, top.poster].filter(Boolean),
              rating: ep.rating?.average ? Number(ep.rating.average) : null, ratingSource: ep.rating?.average ? "TVMaze" : null,
              genres: top.genres, runtime: ep.runtime ? `${ep.runtime}m` : top.runtime, plot: stripHtml(ep.summary || ""), sources: ["TVMaze"], isExactEpisodeHit: true
            });
          } catch {}
        } else {
          try {
            const eps = await fetchJSON(`https://api.tvmaze.com/shows/${top.tvmazeId}/episodes`, signal, 2800);
            if (Array.isArray(eps) && eps.length) {
              top.seasonsCount = new Set(eps.map(e => e.season)).size; top.episodesCount = eps.length;
              top._episodes = eps.map(e => ({ ...e, rating: e.rating?.average ? { average: Number(e.rating.average), source: "TVMaze" } : null }));
              if (parsed.season !== null) {
                const sEps = eps.filter(e => e.season === parsed.season);
                if (sEps.length) { top.matchedSeasonInfo = `Season ${parsed.season} (${sEps[0].airdate ? sEps[0].airdate.slice(0, 4) : "TBA"} · ${sEps.length} eps)`; top.matchedSeasonNum = parsed.season; }
              } else if (parsed.episode !== null) {
                const ep = eps[parsed.episode - 1] || eps.find(e => e.number === parsed.episode);
                if (ep) results.unshift({
                  uid: `tvmaze_ep_${ep.id}`, tvmazeId: top.tvmazeId, title: ep.name, parentShow: top.title,
                  year: ep.airdate ? parseInt(ep.airdate.slice(0, 4), 10) : top.year, airDate: ep.airdate || null,
                  type: "episode", seasonNum: ep.season, episodeNum: ep.number, imdbId: top.imdbId,
                  poster: ep.image?.medium || top.poster, posterPool: [ep.image?.medium, top.poster].filter(Boolean),
                  rating: ep.rating?.average ? Number(ep.rating.average) : null, ratingSource: ep.rating?.average ? "TVMaze" : null,
                  genres: top.genres, runtime: ep.runtime ? `${ep.runtime}m` : null, plot: stripHtml(ep.summary || ""), sources: ["TVMaze"], isExactEpisodeHit: true
                });
              }
            }
          } catch {}
        }
      }
    }
    return results;
  }
  async function fetchTVMazeFull(tvmazeId, signal) {
    if (!tvmazeId) return null;
    const key = `tvmaze_full_${tvmazeId}`; if (enrichCache.has(key)) return enrichCache.get(key);
    try {
      const data = await fetchJSON(`https://api.tvmaze.com/shows/${tvmazeId}?embed[]=cast&embed[]=crew&embed[]=seasons&embed[]=episodes&embed[]=images`, signal, 3600);
      const emb = data?._embedded || {};
      const seasons = Array.isArray(emb.seasons) ? emb.seasons : [];
      const episodes = Array.isArray(emb.episodes) ? emb.episodes.map(e => ({ ...e, rating: e.rating?.average ? { average: Number(e.rating.average), source: "TVMaze" } : null })) : [];
      const tvCast = Array.isArray(emb.cast) ? emb.cast.slice(0, 160).map(c => ({ name: c?.person?.name || "", role: c?.character?.name || "", photo: c?.person?.image?.medium || c?.person?.image?.original || null })).filter(c => c.name) : [];
      const tvCrew = Array.isArray(emb.crew) ? emb.crew.slice(0, 60).map(cr => ({ name: cr?.person?.name || "", role: cr?.type || "Crew", photo: cr?.person?.image?.medium || cr?.person?.image?.original || null })).filter(c => c.name) : [];
      const castDetailed = mergeCastDetailed(tvCast, tvCrew);
      const tvDirs = tvCrew.filter(c => /director/i.test(c.role)).map(c => c.name);
      const tvWrits = tvCrew.filter(c => /writer|creator/i.test(c.role)).map(c => c.name);
      const tvPosters = [data?.image?.medium, data?.image?.original].filter(Boolean);
      const tvBackdrops = [];
      const tvImages = [];
      if (Array.isArray(emb.images)) {
        for (const im of emb.images) {
          if (!im || im.type === "typography") continue;
          const uOrig = cleanImgUrl(im?.resolutions?.original?.url || "");
          const uMed = cleanImgUrl(im?.resolutions?.medium?.url || "");
          if (im.type === "poster") {
            const pu = uMed || uOrig;
            if (pu && !tvPosters.some(x => visualImgKey(x) === visualImgKey(pu))) tvPosters.push(pu);
          } else if (im.type === "background" || im.type === "banner") {
            const bu = uOrig || uMed;
            if (bu && !tvBackdrops.some(x => visualImgKey(x) === visualImgKey(bu))) tvBackdrops.push(bu);
          } else {
            const gu = uOrig || uMed;
            if (gu && !tvImages.some(x => visualImgKey(x) === visualImgKey(gu))) tvImages.push(gu);
          }
        }
      }

      for (const ep of episodes) {
        const epImg = cleanImgUrl(ep?.image?.original || ep?.image?.medium || "");
        if (epImg && tvBackdrops.length < 40 && !tvBackdrops.some(x => visualImgKey(x) === visualImgKey(epImg))) tvBackdrops.push(epImg);
      }
      const epSch = classifyEpisodeScheme(episodes);
      const rVal = data?.rating?.average ? Number(data.rating.average) : null;
      const validSeasonsLen = seasons.filter(s => { const n = Number(s?.number); return Number.isFinite(n) && n > 0; }).length;
      const rawSeasonCnt = epSch.kind === "year" ? epSch.seasons : (epSch.seasons || validSeasonsLen || seasons.length || null);
      const res = {
        tvmazeId, seasonsCount: rawSeasonCnt,
        episodesCount: epSch.count || episodes.length || null,
        isYearSeasonScheme: epSch.kind === "year",
        countPrio: epSch.kind === "year" ? 30 : 55,
        episodes, castDetailed, cast: castDetailed.map(c => c.name),
        directors: tvDirs, writers: tvWrits,
        rating: rVal, ratingSource: rVal ? "TVMaze" : null, imdbId: data?.externals?.imdb || null,
        poster: tvPosters[0] || null, posterPool: tvPosters, backgrounds: tvBackdrops, gallery: tvImages,
        network: data?.network?.name || data?.webChannel?.name || null, statusRaw: data?.status || null,
        languages: data?.language ? [data.language] : [], countries: data?.network?.country?.name ? [data.network.country.name] : [], tvmazeWeight: data?.weight || 0, sources: ["TVMaze"]
      };
      enrichCache.set(key, res);
      return res;
    } catch { return null; }
  }
  async function fetchTVMazePersonCreditsById(tvmId, personName, personKey, signal) {
    if (!tvmId || !navigator.onLine) return { items: [], roles: [], knownFor: [] };
    const showMap = new Map();
    const roleSet = new Set();
    const knownFor = [];
    const mapShowBase = (s, roleLabel, roleKind = "cast") => {
      if (!s?.id || !s?.name) return;
      const uid = s.externals?.imdb ? `imdb_${s.externals.imdb}` : `tvmaze_${s.id}`;
      if (roleLabel) roleSet.add(roleLabel.replace(/\s*\([^)]*\)$/, "").trim() || roleKind);
      const yr = s.premiered ? parseInt(s.premiered.slice(0, 4), 10) : null;
      if (knownFor.length < 8 && !knownFor.some(k => normStr(k.title) === normStr(s.name))) {
        knownFor.push({ title: s.name, year: yr, role: roleLabel || roleKind, uid, imdbId: s.externals?.imdb || null });
      }
      const prev = showMap.get(uid);
      const rVal = s.rating?.average ? Number(s.rating.average) : null;
      if (!prev) {
        showMap.set(uid, {
          uid, tvmazeId: s.id, title: s.name,
          year: Number.isFinite(yr) ? yr : null,
          endYear: s.ended ? parseInt(s.ended.slice(0, 4), 10) : null,
          type: "series", imdbId: s.externals?.imdb || null,
          poster: s.image?.medium || s.image?.original || null,
          posterPool: [s.image?.medium, s.image?.original].filter(Boolean),
          rating: rVal, ratingSource: rVal ? "TVMaze" : null,
          genres: Array.isArray(s.genres) ? s.genres : [],
          runtime: s.averageRuntime ? `${s.averageRuntime}m/ep` : null,
          statusRaw: s.status || null, network: s.network?.name || s.webChannel?.name || null,
          languages: s.language ? [s.language] : [],
          countries: s.network?.country?.name ? [s.network.country.name] : [],
          plot: stripHtml(s.summary || ""), tvmazeWeight: s.weight || 0,
          cast: roleKind === "cast" ? [personName] : [],
          directors: roleKind === "director" ? [personName] : [],
          writers: roleKind === "writer" ? [personName] : [],
          _creditMatch: true, matchedCreditPerson: personName, matchedCreditRole: roleLabel || "Cast",
          personKeys: personKey ? [personKey] : [],
          personRolesByKey: personKey ? { [personKey]: roleLabel || "Cast" } : {},
          sources: ["TVMaze"]
        });
      } else {
        if (roleKind === "cast" && !prev.cast.includes(personName)) prev.cast.push(personName);
        if (roleKind === "director" && !prev.directors.includes(personName)) prev.directors.push(personName);
        if (roleKind === "writer" && !prev.writers.includes(personName)) prev.writers.push(personName);
      }
    };
    await withCap(Promise.allSettled([
      fetchJSON(`https://api.tvmaze.com/people/${tvmId}/castcredits?embed=show`, signal, 3000).then(arr => {
        if (!Array.isArray(arr)) return;
        for (const c of arr) {
          const role = c?._links?.character?.name ? `Cast (${c._links.character.name})` : "Cast";
          roleSet.add("Actor");
          mapShowBase(c?._embedded?.show, role, "cast");
        }
      }).catch(() => {}),
      fetchJSON(`https://api.tvmaze.com/people/${tvmId}/crewcredits?embed=show`, signal, 3000).then(arr => {
        if (!Array.isArray(arr)) return;
        for (const c of arr) {
          const crType = String(c?.type || "Crew").trim();
          const rk = /director|creator|showrunner/i.test(crType) ? "director" : (/writer/i.test(crType) ? "writer" : "cast");
          if (crType) roleSet.add(crType);
          mapShowBase(c?._embedded?.show, crType, rk);
        }
      }).catch(() => {}),
      fetchJSON(`https://api.tvmaze.com/people/${tvmId}/guestcastcredits?embed=episode`, signal, 3000).then(arr => {
        if (!Array.isArray(arr)) return;
        for (const g of arr) {
          const ep = g?._embedded?.episode;
          const sLink = ep?._links?.show;
          const sid = sLink?.href ? Number(String(sLink.href).match(/\/shows\/(\d+)/)?.[1]) : null;
          if (!sid || !sLink?.name) continue;
          roleSet.add("Guest Cast");
          const uid = `tvmaze_${sid}`;
          if (!showMap.has(uid)) {
            const charN = g?._links?.character?.name || "Supporting / Guest";
            const yr = ep?.airdate ? parseInt(ep.airdate.slice(0, 4), 10) : null;
            if (knownFor.length < 8 && !knownFor.some(k => normStr(k.title) === normStr(sLink.name))) {
              knownFor.push({ title: sLink.name, year: Number.isFinite(yr) ? yr : null, role: `Guest (${charN})`, uid });
            }
            showMap.set(uid, {
              uid, tvmazeId: sid, title: sLink.name, year: Number.isFinite(yr) ? yr : null,
              type: "series", poster: ep?.image?.medium || null, posterPool: ep?.image?.medium ? [ep.image.medium] : [],
              rating: null, genres: [], runtime: ep?.runtime ? `${ep.runtime}m/ep` : null,
              cast: [personName], directors: [], writers: [],
              _creditMatch: true, matchedCreditPerson: personName, matchedCreditRole: `Guest (${charN})`,
              personKeys: personKey ? [personKey] : [],
              personRolesByKey: personKey ? { [personKey]: `Guest (${charN})` } : {},
              sources: ["TVMaze"]
            });
          }
        }
      }).catch(() => {})
    ]), 3200);
    return { items: [...showMap.values()], roles: [...roleSet], knownFor };
  }
  async function fetchTVMazePersonShows(query, signal) {
    if (!query || query.length < 2 || !navigator.onLine) return { personDetected: false, people: [], items: [] };
    try {
      const ppl = await fetchJSON(`https://api.tvmaze.com/search/people?q=${encodeURIComponent(query)}`, signal, 2800);
      if (!Array.isArray(ppl) || !ppl.length) return { personDetected: false, people: [], items: [] };
      const nq = normStr(query);
      const qWords = nq.split(" ").filter(Boolean);
      const matchedPpl = ppl.filter(e => {
        const nm = normStr(e?.person?.name || "");
        if (!nm) return false;
        if (nm === nq) return true;
        const nWords = nm.split(" ").filter(Boolean);
        if (qWords.length === 1 && nq.length >= 3 && (nWords.some(w => w.startsWith(nq)) || nm.startsWith(nq + " "))) return true;
        if (qWords.length >= 2 && tokenMatchScore(nq, nm) >= 0.82) return true;
        return qWords.length >= 2 && stringSimilarity(nq, nm) >= 0.82;
      }).slice(0, 6);
      if (!matchedPpl.length) return { personDetected: false, people: [], items: [] };

      const peopleOut = matchedPpl.map(entry => {
        const p = entry.person;
        return {
          key: `tvm_${p.id}`,
          tvmazePersonId: p.id,
          name: p.name,
          photo: cleanImgUrl(p.image?.medium || p.image?.original || ""),
          birthday: p.birthday || "",
          deathday: p.deathday || "",
          country: p.country?.name || "",
          gender: p.gender || "",
          roles: [],
          knownFor: [],
          creditCount: 0,
          _deepLoaded: false
        };
      });

      // Fetch full TV credits upfront only for top 2 people to stay fast on low-end devices; remaining profiles load on tap
      const itemsAll = [];
      await Promise.allSettled(peopleOut.slice(0, 2).map(async (pObj) => {
        const cr = await fetchTVMazePersonCreditsById(pObj.tvmazePersonId, pObj.name, pObj.key, signal);
        pObj.roles = cr.roles;
        pObj.knownFor = cr.knownFor;
        pObj.creditCount = cr.items.length;
        pObj._deepLoaded = true;
        itemsAll.push(...cr.items);
      }));

      return { personDetected: true, people: peopleOut, items: itemsAll };
    } catch { return { personDetected: false, people: [], items: [] }; }
  }
  async function fetchWikidataCerts(imdbId, signal, timeoutMs = 3400) {
    if (!imdbId || !/^tt\d{6,10}$/i.test(imdbId)) return null;
    const key = `wd_cert_v2_${imdbId}`; if (enrichCache.has(key)) return enrichCache.get(key);
    const sparql = `SELECT DISTINCT ?cbfcLabel ?mpaaLabel ?bbfcLabel ?fskLabel ?ifcoLabel ?kijkLabel ?kaviLabel ?revScore ?revSrcLabel WHERE { ?item wdt:P345 "${imdbId}". OPTIONAL { ?item wdt:P6452 ?cbfc. } OPTIONAL { ?item wdt:P1657 ?mpaa. } OPTIONAL { ?item wdt:P2629 ?bbfc. } OPTIONAL { ?item wdt:P1981 ?fsk. } OPTIONAL { ?item wdt:P7573 ?ifco. } OPTIONAL { ?item wdt:P2684 ?kijk. } OPTIONAL { ?item wdt:P5152 ?kavi. } OPTIONAL { ?item p:P444 ?st. ?st ps:P444 ?revScore. OPTIONAL { ?st pq:P447 ?revSrc. } } SERVICE wikibase:label { bd:serviceParam wikibase:language "[AUTO_LANGUAGE],en,hi,mul". } } LIMIT 60`;
    try {
      const data = await fetchJSON(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, signal, timeoutMs, { headers: { Accept: "application/sparql-results+json" } });
      const cands = [];
      const ratingMap = new Map();
      const pushWd = (val, src) => {
        const clean = String(val || "").trim();
        if (!clean || /^[QP]\d+$/i.test(clean) || /^https?:\/\//i.test(clean)) return;
        cands.push({ val: clean, src });
      };
      const pushWdScore = (rawScore, rawSrc) => {
        const txt = String(rawScore || "").trim();
        const srcRaw = String(rawSrc || "").trim();
        if (!txt || !srcRaw || /^[QP]\d+$/i.test(srcRaw) || /^https?:\/\//i.test(srcRaw)) return;
        const sl = srcRaw.toLowerCase();
        let srcName = "";
        if (sl.includes("rotten tomato")) srcName = "Rotten Tomatoes";
        else if (sl.includes("metacritic")) srcName = "Metacritic";
        else if (sl === "imdb" || sl.includes("internet movie database")) srcName = "IMDb";
        else if (sl.includes("tmdb") || sl.includes("movie database")) srcName = "TMDB";
        else if (sl.includes("tvmaze")) srcName = "TVMaze";
        else if (sl.includes("anilist")) srcName = "AniList";
        else if (sl.includes("myanimelist") || sl === "mal") srcName = "MAL";
        else if (sl.includes("allmovie")) srcName = "AllMovie";
        else if (sl.includes("filmaffinity")) srcName = "FilmAffinity";
        else if (sl.includes("rogerebert")) srcName = "RogerEbert";
        else if (sl.includes("kinopoisk")) srcName = "Kinopoisk";
        else if (sl.includes("douban")) srcName = "Douban";
        else if (sl.includes("allocin")) srcName = "AlloCiné";
        else return;
        const fracM = txt.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
        const pctM = txt.match(/^(\d+(?:\.\d+)?)\s*%$/);
        const plainM = txt.match(/^(\d+(?:\.\d+)?)$/);
        let val = NaN, isPct = false;
        if (pctM) {
          val = Number(pctM[1]);
          isPct = true;
        } else if (fracM) {
          const num = Number(fracM[1]), den = Number(fracM[2]);
          if (den > 0) {
            if (srcName === "Rotten Tomatoes" || srcName === "Metacritic") val = den === 100 ? num : (num / den) * 100;
            else val = (num / den) * 10;
          }
        } else if (plainM) {
          val = Number(plainM[1]);
        }
        if (!Number.isFinite(val) || val <= 0) return;
        if (srcName === "Rotten Tomatoes" || srcName === "Metacritic") {
          if (val > 100) return;
          val = Math.round(val);
        } else {
          if (isPct && val <= 100) val = val / 10;
          if (val > 10) return;
          val = Number(val.toFixed(1));
        }
        const prev = ratingMap.get(srcName);
        if (!prev || (srcName === "Rotten Tomatoes" && isPct && !prev._isPct)) {
          ratingMap.set(srcName, { source: srcName, value: val, _isPct: isPct });
        }
      };
      for (const r of (data?.results?.bindings || [])) {
        if (r.cbfcLabel?.value) pushWd(r.cbfcLabel.value, "CBFC (IN)");
        if (r.mpaaLabel?.value) pushWd(r.mpaaLabel.value, "MPA (US)");
        if (r.bbfcLabel?.value) pushWd(r.bbfcLabel.value, "BBFC (UK)");
        if (r.fskLabel?.value) pushWd(r.fskLabel.value, "FSK (DE)");
        if (r.ifcoLabel?.value) pushWd(r.ifcoLabel.value, "IFCO (IE)");
        if (r.kijkLabel?.value) pushWd(r.kijkLabel.value, "Kijkwijzer");
        if (r.kaviLabel?.value) pushWd(r.kaviLabel.value, "KAVI");
        if (r.revScore?.value && r.revSrcLabel?.value) pushWdScore(r.revScore.value, r.revSrcLabel.value);
      }
      const age = pickFirstValidAge(cands, "Wikidata");
      const ratings = [...ratingMap.values()].map(x => ({ source: x.source, value: x.value }));
      if (!age && !ratings.length) return null;
      const res = {
        ...(age ? { age } : {}),
        ...(ratings.length ? { ratings } : {}),
        sources: ["Wikidata"]
      };
      enrichCache.set(key, res);
      return res;
    } catch { return null; }
  }
  async function fetchAniList(query, signal) {
    const gql = `query ($search: String) { Page(perPage: 25) { media(type: ANIME, search: $search, sort: SEARCH_MATCH) { id title { romaji english } seasonYear format episodes duration averageScore popularity isAdult status genres description(asHtml: false) bannerImage coverImage { extraLarge large medium } studios(isMain: true) { nodes { name } } trailer { id site } } } }`;
    try {
      const data = await fetchJSON("https://graphql.anilist.co", signal, 3000, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: gql, variables: { search: query } }) });
      return (data?.data?.Page?.media || []).map(a => {
        const title = a.title?.english || a.title?.romaji || ""; if (!title) return null;
        const popNorm = a.popularity ? Math.min(45, Math.round(Number(a.popularity) / 4000)) : 0;
        const isMinorFmt = Boolean(a.format && !/^(?:TV|MOVIE|OVA|ONA)$/i.test(a.format));
        return {
          uid: `anilist_${a.id}`, title, altTitle: a.title?.romaji && a.title.romaji !== title ? a.title.romaji : null, year: a.seasonYear || null,
          type: a.format === "MOVIE" ? "anime movie" : "anime", poster: a.coverImage?.extraLarge || a.coverImage?.large || a.coverImage?.medium || null,
          posterPool: [a.coverImage?.extraLarge, a.coverImage?.large, a.coverImage?.medium].filter(Boolean),
          backgrounds: a.bannerImage ? [a.bannerImage] : [],
          rating: a.averageScore ? Number((a.averageScore / 10).toFixed(1)) : null, ratingSource: a.averageScore ? "AniList" : null, ratingVotes: null,
          popularity: popNorm, isSpecial: isMinorFmt,
          age: a.isAdult ? normalizeAge("18+", "AniList") : null, cast: (a.studios?.nodes || []).map(n => n.name).filter(Boolean),
          genres: (a.genres || []).slice(0, 3), seasonsCount: a.format === "TV" ? 1 : null, episodesCount: a.episodes || null, countPrio: 25, runtime: a.duration ? `${a.duration}m` : null,
          statusRaw: a.status || null, plot: stripHtml(a.description || ""), trailerUrl: a.trailer?.site === "youtube" && a.trailer?.id ? `https://www.youtube.com/watch?v=${a.trailer.id}` : null, sources: ["AniList"]
        };
      }).filter(Boolean);
    } catch { return []; }
  }
  async function fetchAnimeExtraMedia(title, year, signal) {
    if (!title || !navigator.onLine) return null;
    const key = `anime_media_${normStr(title)}_${year || ""}`;
    if (enrichCache.has(key)) return enrichCache.get(key);
    try {
      const nT = normStr(title);
      const outPosters = [], outBgs = [];
      const [ali, jik] = await Promise.allSettled([fetchAniList(title, signal), fetchJikan(title, signal)]);
      if (ali.status === "fulfilled") {
        const hit = (ali.value || []).find(a => (normStr(a.title) === nT || stringSimilarity(normStr(a.title), nT) >= 0.84) && (!year || !a.year || Math.abs(year - a.year) <= 2));
        if (hit) {
          if (Array.isArray(hit.posterPool)) outPosters.push(...hit.posterPool);
          if (Array.isArray(hit.backgrounds)) outBgs.push(...hit.backgrounds);
        }
      }
      if (jik.status === "fulfilled") {
        const jHit = (jik.value || []).find(a => (normStr(a.title) === nT || stringSimilarity(normStr(a.title), nT) >= 0.84) && (!year || !a.year || Math.abs(year - a.year) <= 2));
        if (jHit) {
          if (Array.isArray(jHit.posterPool)) outPosters.push(...jHit.posterPool);
          const malId = String(jHit.uid || "").replace(/^mal_/, "");
          if (/^\d+$/.test(malId)) {
            const pics = await fetchJSON(`https://api.jikan.moe/v4/anime/${malId}/pictures`, signal, 2600).catch(() => null);
            for (const p of (pics?.data || [])) {
              const u = cleanImgUrl(p?.jpg?.large_image_url || p?.jpg?.image_url || p?.webp?.large_image_url || "");
              if (u) outPosters.push(u);
            }
          }
        }
      }
      if (!outPosters.length && !outBgs.length) return null;
      const res = { poster: outPosters[0] || null, posterPool: outPosters, backgrounds: outBgs, sources: ["AniList/Jikan"] };
      enrichCache.set(key, res);
      return res;
    } catch { return null; }
  }
  async function fetchJikan(query, signal) {
    try {
      const data = await fetchJSON(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=25`, signal, 2800);
      return (data?.data || []).map(a => {
        const title = a.title_english || a.title || ""; if (!title) return null;
        const yr = a.year || (a.aired?.from ? parseInt(a.aired.from.slice(0, 4), 10) : null);
        return {
          uid: `mal_${a.mal_id}`, title, altTitle: a.title && a.title !== title ? a.title : null, year: Number.isFinite(yr) ? yr : null,
          endYear: a.aired?.to ? parseInt(a.aired.to.slice(0, 4), 10) : null, type: a.type === "Movie" ? "anime movie" : "anime",
          poster: a.images?.jpg?.image_url || a.images?.webp?.image_url || null, posterPool: [a.images?.jpg?.large_image_url, a.images?.jpg?.image_url].filter(Boolean),
          rating: a.score ? Number(a.score) : null, ratingSource: a.score ? "MAL" : null, ratingVotes: a.scored_by || null,
          age: normalizeAge(a.rating, "MAL"), cast: (a.studios || []).map(st => st.name).filter(Boolean), genres: (a.genres || []).map(g => g.name).slice(0, 3),
          seasonsCount: a.type === "TV" ? 1 : null, episodesCount: a.episodes || null, countPrio: 25, runtime: a.duration || null, statusRaw: a.status || null, trailerUrl: a.trailer?.url || null, plot: a.synopsis || "", sources: ["MAL"]
        };
      }).filter(Boolean);
    } catch { return []; }
  }
  async function fetchWikipedia(query, signal) {
    try {
      const nq = normStr(query);
      const qWords = nq.split(" ").filter(Boolean);
      const runCreditSearch = query.trim().length >= 3;
      const calls = [
        fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=30&srinfo=suggestion&format=json&origin=*`, signal, 2800)
      ];
      if (runCreditSearch) {
        const creditQ = `"${query.trim()}" (film OR movie OR "television series" OR "web series" OR anime OR directed OR starring OR written OR cast)`;
        calls.push(fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(creditQ)}&srlimit=45&format=json&origin=*`, signal, 2800));
      }
      const resArr = await Promise.allSettled(calls);
      const plainData = resArr[0]?.status === "fulfilled" ? resArr[0].value : null;
      const credData = resArr[1]?.status === "fulfilled" ? resArr[1].value : null;
      const suggestion = plainData?.query?.searchinfo?.suggestion || null;

      const mediaRe = /\b(film|movie|television series|tv series|web series|miniseries|anime|sitcom|drama series|directed by|starring|released in)\b/i;
      const bioRe = /\b(actor|actress|filmmaker|film director|screenwriter|writer|producer|comedian|playback singer|composer|animator|politician|born \d{4})\b/i;
      const noiseDescRe = /\b(actor|actress|filmmaker|film director|screenwriter|writer|producer|comedian|singer|politician|company|studio|production company|soundtrack|album|discography|award|ceremony|disambiguation|list of|index of|fictional character|organization|newspaper|franchise|media franchise|video game)\b/i;

      const candMap = new Map();
      const personCandMap = new Map(); // wikiTitle -> { title, pageid, snippet, filmographyTitle }
      let personPageTitle = "";
      let filmographyPageTitle = "";
      let personDetected = false;

      const extractWikiRoles = (txt) => {
        const out = [];
        const mAll = String(txt || "").match(/\b(actor|actress|filmmaker|film director|director|screenwriter|writer|producer|comedian|playback singer|composer|animator|showrunner|creator|cinematographer|editor|host|presenter)\b/gi) || [];
        for (const w of mAll) {
          const cap = /^actress$/i.test(w) ? "Actor / Actress" : (/^film director$/i.test(w) ? "Director" : (w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
          if (!out.includes(cap)) out.push(cap);
        }
        return out;
      };

      const inspectHits = (list, fromCreditQuery) => {
        for (const h of (list || [])) {
          if (!h?.title) continue;
          const cleanSnip = stripHtml(h.snippet || "");
          const cleanHTitle = h.title.replace(/\s*\([^)]*\)\s*$/g, "").trim();
          const nt = normStr(cleanHTitle);
          if (qWords.length >= 1 && (nt === `${nq} filmography` || (/filmography$/i.test(h.title) && nt.includes(nq)))) {
            filmographyPageTitle = filmographyPageTitle || h.title;
            personDetected = true;
            continue;
          }
          const hWords = nt.split(" ").filter(Boolean);
          const nameHit = nt === nq
            || (qWords.length >= 2 && (nt.includes(nq) || stringSimilarity(nq, nt) >= 0.85 || tokenMatchScore(nq, nt) >= 0.85));
          const cinemaBioRe = /\b(actor|actress|filmmaker|film director|screenwriter|playback singer|composer|animator|cinematographer)\b/i;
          const explicitPersonParen = /\((?:actor|actress|director|filmmaker|writer|screenwriter|producer|composer|singer|presenter|entertainer|voice actor|comedian)\b[^)]*\)/i.test(h.title);
          if ((nameHit || explicitPersonParen) && (cinemaBioRe.test(cleanSnip) || explicitPersonParen) && !/\((?:\d{4}\s+)?(?:film|TV|web|series|miniseries|anime|album|song)\b|\bdisambiguation\b/i.test(h.title)) {
            personPageTitle = personPageTitle || h.title;
            personDetected = true;
            if (!personCandMap.has(h.title) && personCandMap.size < 6) {
              personCandMap.set(h.title, { title: h.title, pageid: h.pageid || null, snippet: cleanSnip });
            }
            continue;
          }
          if (/\b(?:list of|awards|filmography)\b/i.test(h.title)) continue;
          if (!mediaRe.test(h.title) && !mediaRe.test(cleanSnip)) continue;
          if (!candMap.has(h.title)) {
            candMap.set(h.title, {
              title: h.title, pageid: h.pageid || null, snippet: cleanSnip,
              fromCredit: fromCreditQuery && !nt.includes(nq)
            });
          }
        }
      };

      inspectHits(plainData?.query?.search, false);
      inspectHits(credData?.query?.search, true);

      // Parse Wikipedia Person / Filmography tables so top person's full filmography loads fast
      const parseTarget = filmographyPageTitle || personPageTitle;
      const primaryWikiPersonKey = personCandMap.size ? (`wiki_${normStr(personPageTitle || query)}`) : null;
      if (parseTarget && !signal?.aborted) {
        try {
          const pData = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(parseTarget)}&prop=text&format=json&origin=*`, signal, 2800);
          const ht = pData?.parse?.text?.["*"] || "";
          const tables = ht.match(/<table[^>]*wikitable[^>]*>[\s\S]*?<\/table>/gi) || [];
          const tabHtml = tables.join("\n");
          const pushLinkTitle = (rawTitle) => {
            const cleanedTitle = String(rawTitle || "").replace(/&#0*39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim();
            if (!cleanedTitle || /filmography|awards?|academy|national film|page does not exist/i.test(cleanedTitle)) return;
            if (!candMap.has(cleanedTitle)) {
              candMap.set(cleanedTitle, {
                title: cleanedTitle, pageid: null, snippet: "", fromCredit: true,
                personKey: (personCandMap.size <= 1 ? primaryWikiPersonKey : null)
              });
            }
          };
          for (const m of tabHtml.matchAll(/<i[^>]*>\s*(?:<b[^>]*>\s*)?<a href="\/wiki\/[^"#?:]+"[^>]*title="([^"]+)"/gi)) pushLinkTitle(m[1]);
          for (const m of tabHtml.matchAll(/<a href="\/wiki\/[^"#?:]+"[^>]*title="([^"]+)"[^>]*>\s*<i[^>]*>/gi)) pushLinkTitle(m[1]);
        } catch {}
      }

      // Fetch rich profile info (photo, description, intro extract/bio) for ALL matched Wikipedia person pages in 1 single batch call
      const wikiPeople = [];
      const personTitlesList = [...personCandMap.keys()];
      if (personTitlesList.length) {
        try {
          const pMetaRes = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(personTitlesList.join("|"))}&prop=pageimages|description|extracts&exintro=1&explaintext=1&exsentences=3&pithumbsize=260&format=json&origin=*`, signal, 2600);
          Object.values(pMetaRes?.query?.pages || {}).forEach(p => {
            if (!p?.title || p.missing) return;
            const cand = personCandMap.get(p.title);
            const desc = String(p.description || "").trim();
            const ext = String(p.extract || "").replace(/\s+/g, " ").trim();
            const fullTxt = `${desc} ${ext} ${cand?.snippet || ""}`;
            if (noiseDescRe.test(desc) && !bioRe.test(fullTxt)) return;
            if (!bioRe.test(fullTxt)) return;
            const bornM = ext.match(/\bborn\s+(?:[A-Z][a-z]+\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Z][a-z]+\s+\d{4}|(?:19|20)\d{2})/i)
              || desc.match(/\bborn\s+((?:19|20)\d{2})/i);
            const diedM = ext.match(/(?:–|-|died)\s*(?:[A-Z][a-z]+\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Z][a-z]+\s+\d{4})/i);
            const parenTag = p.title.match(/\(([^)]+)\)\s*$/)?.[1] || "";
            const roles = extractWikiRoles(`${desc} ${parenTag} ${ext.slice(0, 180)}`);
            const cleanPName = p.title.replace(/\s*\([^)]+\)\s*$/, "").trim();
            wikiPeople.push({
              key: `wiki_${p.pageid || normStr(p.title)}`,
              wikiTitle: p.title,
              wikiPageId: p.pageid || null,
              name: cleanPName,
              subtitle: parenTag || desc || "",
              photo: p.thumbnail?.source || null,
              bio: ext || desc || "",
              birthday: bornM ? bornM[0].replace(/^born\s+/i, "").trim() : "",
              deathday: diedM ? diedM[0].replace(/^(?:–|-|died)\s*/i, "").trim() : "",
              roles,
              filmographyTitle: (normStr(p.title) === normStr(personPageTitle) && filmographyPageTitle) ? filmographyPageTitle : ""
            });
          });
        } catch {}
      }

      // Batch-fetch verified descriptions & thumbnails cleanly (max 50 titles per Wikipedia query chunk)
      const allCandTitles = [...candMap.keys()].slice(0, 90);
      const pageMetaByTitle = new Map();
      if (allCandTitles.length) {
        const chunks = [];
        for (let i = 0; i < allCandTitles.length; i += 45) chunks.push(allCandTitles.slice(i, i + 45));
        await Promise.allSettled(chunks.map(async ch => {
          try {
            const metaRes = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(ch.join("|"))}&prop=pageimages|description&pithumbsize=260&format=json&origin=*`, signal, 2600);
            Object.values(metaRes?.query?.pages || {}).forEach(p => {
              if (p?.title && !p.missing) pageMetaByTitle.set(p.title, p);
            });
          } catch {}
        }));
      }

      const items = [];
      for (const cand of candMap.values()) {
        const pm = pageMetaByTitle.get(cand.title);
        const desc = String(pm?.description || "").trim();
        if (desc && noiseDescRe.test(desc)) continue;
        const okByDesc = desc && /\b(?:film|movie|television|tv\s+series|web\s+series|miniseries|anime|sitcom|drama|comedy|thriller|short\s+film|documentary)\b/i.test(desc);
        const okByTitleOrSnip = /\((?:\d{4}\s+)?(?:film|TV series|web series|miniseries|anime|Indian TV series)\)/i.test(cand.title) || (!cand.fromCredit && mediaRe.test(cand.snippet));
        if (!okByDesc && !okByTitleOrSnip) continue;

        if (/\((?:franchise|video game|novel|soundtrack|album)\)/i.test(cand.title)) continue;
        const cleanTitle = cand.title.replace(/\s*\([^)]*(?:film|series|anime|season|episode|miniseries|tv|serial)[^)]*\)\s*$/i, "").trim();
        if (!cleanTitle || (qWords.length >= 2 && normStr(cleanTitle) === nq && !okByDesc)) continue;
        const yrD = desc.match(/\b(19\d{2}|20[0-3]\d)\b/), yrT = cand.title.match(/\((\d{4})\s+(?:film|TV|web|series)/i), yrS = cand.snippet.match(/\b(19\d{2}|20[0-3]\d)\b/);
        const yr = yrD ? parseInt(yrD[1], 10) : (yrT ? parseInt(yrT[1], 10) : (yrS ? parseInt(yrS[1], 10) : null));
        const isTv = /\b(series|miniseries|sitcom|season|television|tv)\b/i.test(desc + " " + cand.title + " " + cand.snippet);
        const poster = pm?.thumbnail?.source || null;
        const isCreditHit = Boolean(cand.fromCredit);
        const pKeys = cand.personKey ? [cand.personKey] : (wikiPeople.length === 1 && isCreditHit ? [wikiPeople[0].key] : []);
        items.push({
          uid: `wiki_${pm?.pageid || cand.pageid || normStr(cleanTitle)}`,
          title: cleanTitle,
          year: Number.isFinite(yr) ? yr : null,
          type: /\banime\b/i.test(desc + " " + cand.title) ? "anime" : (isTv ? "series" : null),
          typeUncertain: true,
          poster, posterPool: poster ? [poster] : [],
          plot: desc || cand.snippet || "",
          cast: isCreditHit ? [wikiPeople[0]?.name || query.trim()] : [],
          _creditMatch: isCreditHit,
          matchedCreditPerson: isCreditHit ? (wikiPeople[0]?.name || query.trim()) : null,
          personKeys: pKeys,
          sources: ["Wiki"],
          isWikiFallback: true
        });
      }
      return { suggestion, personDetected, people: wikiPeople, items };
    } catch { return { suggestion: null, personDetected: false, people: [], items: [] }; }
  }
  function mapOMDb(x) {
    const yr = x.Year ? parseInt(String(x.Year).slice(0, 4), 10) : null, poster = x.Poster && x.Poster !== "N/A" ? x.Poster : null;
    let rVal = x.imdbRating && x.imdbRating !== "N/A" ? Number(x.imdbRating) : null;
    const omdbRatings = [];
    if (Array.isArray(x.Ratings)) {
      for (const r of x.Ratings) {
        if (r.Source === "Rotten Tomatoes") {
          const v = parseFloat(r.Value);
          if (Number.isFinite(v) && v > 0 && v <= 100) omdbRatings.push({ source: "Rotten Tomatoes", value: v });
        } else if (r.Source === "Metacritic") {
          const v = parseFloat(r.Value);
          if (Number.isFinite(v) && v > 0 && v <= 100) omdbRatings.push({ source: "Metacritic", value: v });
        } else if (r.Source === "Internet Movie Database" && !rVal) {
          const v = parseFloat(r.Value);
          if (Number.isFinite(v) && v > 0 && v <= 10) rVal = v;
        }
      }
    }
    if (Number(x.Metascore) > 0 && !omdbRatings.some(r => r.source === "Metacritic")) {
      omdbRatings.push({ source: "Metacritic", value: Number(x.Metascore) });
    }
    if (Number.isFinite(rVal) && rVal > 0 && rVal <= 10) {
      omdbRatings.push({ source: "IMDb", value: rVal });
    }
    return {
      uid: x.imdbID ? `imdb_${x.imdbID}` : `omdb_${normStr(x.Title)}`, title: x.Title, year: Number.isFinite(yr) ? yr : null,
      releaseInfo: x.Year && x.Year !== "N/A" ? x.Year : null, type: ["movie", "series", "episode"].includes(x.Type) ? x.Type : null,
      imdbId: x.imdbID || null, poster, posterPool: poster ? [poster] : [], rating: rVal, ratingSource: rVal ? "IMDb" : null,
      ratings: omdbRatings,
      ratingVotes: x.imdbVotes && x.imdbVotes !== "N/A" ? Number(String(x.imdbVotes).replace(/,/g, "")) : null, age: normalizeAge(x.Rated, "OMDb"),
      cast: x.Actors && x.Actors !== "N/A" ? x.Actors.split(",").map(s => s.trim()) : [],
      directors: x.Director && x.Director !== "N/A" ? x.Director.split(",").map(s => s.trim()) : [],
      writers: x.Writer && x.Writer !== "N/A" ? x.Writer.split(",").map(s => s.trim()) : [],
      genres: x.Genre && x.Genre !== "N/A" ? x.Genre.split(",").map(s => s.trim()) : [],
      seasonsCount: x.Type === "series" && x.totalSeasons && x.totalSeasons !== "N/A" ? parseInt(x.totalSeasons, 10) : null, countPrio: 40,
      runtime: x.Runtime && x.Runtime !== "N/A" ? formatRuntimeMinutes(x.Runtime) : null,
      awards: x.Awards && x.Awards !== "N/A" ? x.Awards : null,
      countries: x.Country && x.Country !== "N/A" ? x.Country.split(",").map(s => s.trim()) : [],
      languages: x.Language && x.Language !== "N/A" ? x.Language.split(",").map(s => s.trim()) : [],
      plot: x.Plot && x.Plot !== "N/A" ? x.Plot : "", sources: ["OMDb"]
    };
  }
  async function fetchOmdbViaWorker(params, signal, timeout = 5000) {
    if (!omdbEnabled) return null;
    const url = new URL(getWorkerBase());
    url.searchParams.set("action", "omdb_lookup");
    for (const [k,v] of Object.entries(params)) if (v != null && v !== "") url.searchParams.set(k, String(v));
    try {
      const data = await fetchJSON(url.toString(), signal, timeout);
      if (data?.configured === false) { omdbEnabled = false; return null; }
      return data;
    } catch { return null; }
  }
  async function fetchOMDb(query, parsed, signal) {
    if (!omdbEnabled) return [];
    try {
      if (parsed.imdbId) { const d = await fetchOmdbViaWorker({i:parsed.imdbId,plot:"full"}, signal); return d?.Response === "True" ? [mapOMDb(d)] : []; }
      const d = await fetchOmdbViaWorker({s:query,y:parsed.year}, signal);
      return d?.Response === "True" && Array.isArray(d.Search) ? d.Search.map(mapOMDb) : [];
    } catch { return []; }
  }
  async function fetchWorkerPersonAndOla(query, parsed, signal, opts = {}) {
    const nmOnly = String(opts?.nm || "").trim().toLowerCase();
    const tmdbOnly = Number(opts?.tmdb || 0) || 0;
    if (!nmOnly && !tmdbOnly && (!query || query.length < 2)) return { personFound: false, people: [], items: [] };
    if (!navigator.onLine) return { personFound: false, people: [], items: [] };
    const k = `w_pc_${nmOnly || ""}_${tmdbOnly || ""}_${normStr(query || "")}`;
    if (enrichCache.has(k)) return enrichCache.get(k);
    try {
      const qs = new URLSearchParams({ action: "person_credits" });
      if (query) qs.set("q", query);
      if (nmOnly) qs.set("nm", nmOnly);
      if (tmdbOnly) qs.set("tmdb", String(tmdbOnly));
      const data = await fetchJSON(`${getWorkerBase()}?${qs.toString()}`, signal, 3800);
      if (!data || data.error) return { personFound: false, people: [], items: [] };
      const pName = String(data.personName || query || "").trim();
      const people = Array.isArray(data.people) ? data.people : [];
      const out = [];
      for (const t of (Array.isArray(data.titleItems) ? data.titleItems : [])) {
        if (!t?.title) continue;
        out.push({
          uid: t.imdbId ? `imdb_${t.imdbId}` : `sg_${normStr(t.title)}_${t.year || ""}`,
          title: t.title, year: t.year || null, type: t.type || null, typeUncertain: !t.type, imdbId: t.imdbId || null,
          poster: t.poster || null, posterPool: t.poster ? [t.poster] : [],
          imdbRank: t.imdbRank || 999999, cast: Array.isArray(t.cast) ? t.cast : [],
          sources: ["IMDb"]
        });
      }
      for (const c of (Array.isArray(data.creditItems) ? data.creditItems : [])) {
        if (!c?.title) continue;
        const nq = normStr(query || ""), nt = normStr(c.title);
        const titleMatched = Boolean(nq && (nt === nq || (nq.length >= 3 && nt.includes(nq))));
        const itemPersonName = String(c.personName || pName || "").trim();
        const itemPersonKey = String(c.personKey || (data.personId ? `imdb_${data.personId}` : "")).trim();
        const isCredit = Boolean(itemPersonKey || (data.personFound && !titleMatched));
        out.push({
          uid: c.imdbId ? `imdb_${c.imdbId}` : `credit_${normStr(c.title)}_${c.year || ""}`,
          title: c.title, year: c.year || null, type: c.type || null, typeUncertain: !c.type, imdbId: c.imdbId || null,
          poster: c.poster || null, posterPool: c.poster ? [c.poster] : [],
          rating: c.rating || null, ratingSource: c.rating ? "IMDb" : null, ratingVotes: c.ratingVotes || null,
          popularity: c.popularity || null, imdbRank: c.imdbRank || null, genres: Array.isArray(c.genres) ? c.genres : [],
          cast: itemPersonName ? [itemPersonName] : [],
          _creditMatch: isCredit,
          matchedCreditPerson: isCredit ? itemPersonName : null,
          matchedCreditRole: c.matchedCreditRole || data.personRole || "",
          personKeys: itemPersonKey ? [itemPersonKey] : [],
          personRolesByKey: (itemPersonKey && c.matchedCreditRole) ? { [itemPersonKey]: c.matchedCreditRole } : {},
          sources: [c.imdbId && /^tt/i.test(c.imdbId) ? "IMDb" : "StreamDB"]
        });
      }
      const res = { personFound: Boolean(data.personFound || people.length), people, items: out };
      if (out.length || people.length) enrichCache.set(k, res);
      return res;
    } catch { return { personFound: false, people: [], items: [] }; }
  }
  async function fetchWorkerTMDBSearch(query, signal) {
    const clean = String(query || "").trim();
    if (clean.length < 2 || !navigator.onLine) return [];
    const k = `w_tmdbs_${clean.toLowerCase()}`;
    if (enrichCache.has(k)) return enrichCache.get(k);
    try {
      const data = await fetchJSON(`${getWorkerBase()}?action=tmdb_search&q=${encodeURIComponent(clean)}`, signal, 3800);
      const items = Array.isArray(data?.items) ? data.items : [];
      if (items.length) enrichCache.set(k, items);
      return items;
    } catch { return []; }
  }
  async function fetchWorkerShowCredits(imdbId, itemType, signal, tmdbId = null) {
    const validImdb = imdbId && /^tt\d{6,10}$/i.test(imdbId) ? imdbId : "";
    const validTmdb = tmdbId ? String(tmdbId).replace(/\D/g, "") : "";
    if ((!validImdb && !validTmdb) || !navigator.onLine) return null;
    const effT = (itemType === "series" || itemType === "anime" || itemType === "tv") ? "series" : (itemType === "movie" ? "movie" : "");
    const key = `w_sc_v3_${validImdb || ("tmdb_" + validTmdb)}_${effT}`;
    if (enrichCache.has(key)) return enrichCache.get(key);
    try {
      const qs = new URLSearchParams({ action: "show_credits" });
      if (validImdb) qs.set("id", validImdb);
      if (validTmdb) qs.set("tmdb", validTmdb);
      if (effT) qs.set("t", effT);
      const data = await fetchJSON(`${getWorkerBase()}?${qs.toString()}`, signal, 4800);
      if (!data?.success) return null;
      const castDetailed = Array.isArray(data.castDetailed) ? data.castDetailed.filter(c => c?.name) : [];
      const directors = Array.isArray(data.directors) ? data.directors : [];
      const writers = Array.isArray(data.writers) ? data.writers : [];
      const age = Array.isArray(data.certs) && data.certs.length ? pickFirstValidAge(data.certs, "TMDB") : null;
      const scPosters = Array.isArray(data.posters) ? data.posters.map(cleanImgUrl).filter(Boolean) : [];
      const scBgs = Array.isArray(data.backgrounds) ? data.backgrounds.map(cleanImgUrl).filter(Boolean) : [];
      const res = {
        imdbId: data.imdbId || validImdb || null,
        tmdbId: data.tmdbId || (validTmdb ? Number(validTmdb) : null),
        title: data.title || null,
        type: data.type || null,
        statusRaw: data.statusRaw || null,
        year: data.year || null,
        endYear: data.endYear || null,
        releaseInfo: data.releaseInfo || null,
        seasonsCount: data.seasonsCount || null,
        episodesCount: data.episodesCount || null,
        runtime: data.runtime || null,
        genres: Array.isArray(data.genres) ? data.genres : [],
        countries: Array.isArray(data.countries) ? data.countries : [],
        languages: Array.isArray(data.languages) ? data.languages : [],
        plot: data.plot || "",
        tagline: data.tagline || null,
        poster: cleanImgUrl(data.poster) || scPosters[0] || null,
        posterPool: scPosters,
        background: cleanImgUrl(data.background) || scBgs[0] || null,
        backgrounds: scBgs,
        rating: data.rating || null,
        ratingSource: data.ratingSource || null,
        ratingVotes: data.ratingVotes || null,
        ratings: Array.isArray(data.ratings) ? data.ratings : [],
        age,
        countPrio: data.seasonsCount ? 75 : 50,
        cast: castDetailed.map(c => c.name),
        castDetailed,
        directors,
        writers,
        sources: Array.isArray(data.sources) && data.sources.length ? data.sources : ["WorkerCredits"]
      };
      if (castDetailed.length || res.tmdbId || res.imdbId || res.statusRaw || res.ratings.length || age) enrichCache.set(key, res);
      return res;
    } catch { return null; }
  }
  async function fetchOMDbById(imdbId, signal, fullPlot = false) {
    if (!omdbEnabled || !imdbId) return null;
    const key = `omdb_i_${imdbId}${fullPlot ? "_full" : ""}`; if (enrichCache.has(key)) return enrichCache.get(key);
    try {
      const d = await fetchOmdbViaWorker({i:imdbId,plot:fullPlot ? "full" : ""}, signal);
      if (d?.Response === "True") { const mapped = mapOMDb(d); enrichCache.set(key, mapped); return mapped; }
      return null;
    } catch { return null; }
  }

  // ---------- Merge & Trending Ranking ----------
  function mergePosterPools(target, incoming) {
    const pool = Array.isArray(target.posterPool) ? [...target.posterPool] : [];
    const seen = new Set(pool.map(visualImgKey).filter(Boolean));
    const pushP = (raw) => {
      const c = cleanImgUrl(raw);
      if (!c) return;
      const vk = visualImgKey(c);
      if (!vk || seen.has(vk) || pool.length >= 100) return;
      seen.add(vk);
      pool.push(c);
    };
    pushP(target.poster);
    if (Array.isArray(incoming.posterPool)) incoming.posterPool.forEach(pushP);
    pushP(incoming.poster);
    target.posterPool = pool;
    if (!target.poster && pool.length) target.poster = pool[0];
  }
  function mergeItemRatings(target, data) {
    if (!target) return;
    const bySlot = new Map();
    const pushR = (val, src, canonical = false) => {
      const s = String(src || "").trim();
      const kind = ratingKind(s);
      if (!kind) return;
      const n = Number(val);
      const max = (kind === "tomato" || kind === "metacritic") ? 100 : 10;
      if (!Number.isFinite(n) || n <= 0 || n > max) return;
      const slot = kind === "generic" ? `generic:${s.toLowerCase()}` : kind;
      const prev = bySlot.get(slot);
      if (!prev || (canonical && !prev.canonical)) {
        bySlot.set(slot, { source: s, value: n, canonical: Boolean(canonical) });
      }
    };
    if (Array.isArray(target.ratings)) target.ratings.forEach(r => pushR(r?.value ?? r?.rating, r?.source, Boolean(r?.canonical)));
    if (target.rating && target.ratingSource) pushR(target.rating, target.ratingSource, Boolean(target._imdbRatingVerified));
    if (data) {
      if (Array.isArray(data.ratings)) data.ratings.forEach(r => pushR(r?.value ?? r?.rating, r?.source, Boolean(r?.canonical)));
      if (data.rating && data.ratingSource) pushR(data.rating, data.ratingSource, Boolean(data.ratingIsCanonical));
    }
    if (bySlot.size) target.ratings = [...bySlot.values()];
  }
  function applyEnrichmentToItem(item, data) {
    if (!data) return;
    if (data.title && !item.title) item.title = data.title;
    const prevRatingSrc = item.ratingSource || "";
    mergeItemRatings(item, data);
    const preferred = bestRating({rating:item.rating, ratingSource:item.ratingSource, ratings:[...(item.ratings || []), ...(data.ratings || []), ...(data.rating ? [{value:data.rating,source:data.ratingSource}] : [])]});
    if (data.rating && data.ratingIsCanonical && /imdb/i.test(String(data.ratingSource || ""))) {
      item.rating = Number(data.rating);
      item.ratingSource = "IMDb";
      item.ratingVotes = parseVoteCount(data.ratingVotes);
      item._imdbRatingVerified = true;
    } else if (data.rating && !item._imdbRatingVerified && (!item.rating || (data.ratingSource === "IMDb" && item.ratingSource !== "IMDb"))) {
      item.rating = Number(data.rating);
      item.ratingSource = data.ratingSource || "Rating";
      if (data.ratingSource !== prevRatingSrc) item.ratingVotes = parseVoteCount(data.ratingVotes);
      else if (data.ratingVotes && !item.ratingVotes) item.ratingVotes = parseVoteCount(data.ratingVotes);
    }
    if (preferred && (!item.rating || ratingRank(preferred.source) < ratingRank(item.ratingSource))) {
      item.rating = preferred.value; item.ratingSource = preferred.source;
    }
    refreshPosterRatingStrip(item);
    if (data.ratingVotes && !item._imdbRatingVerified) {
      const incSrc = data.ratingSource || "";
      const curSrc = item.ratingSource || "";
      const sameFamily = (!curSrc || !incSrc || curSrc === incSrc || (/imdb/i.test(curSrc) && /imdb/i.test(incSrc)));
      if (sameFamily && (!item.ratingVotes || data.ratingVotes > item.ratingVotes)) item.ratingVotes = parseVoteCount(data.ratingVotes);
    }
    if (data.age) {
      if (!item.age || compareCertificates(data.age, item.age) > 0) item.age = data.age;
    }
    if (data.year && !item.year) item.year = data.year;
    if (data.endYear && !item.endYear) item.endYear = data.endYear;
    if (data.releaseInfo && !item.releaseInfo) item.releaseInfo = data.releaseInfo;
    if (data.type && !data.typeUncertain && (item.typeUncertain || !item.type)) { item.type = data.type; item.typeUncertain = false; }

    const isMovieLock = (item.type === "movie" || item.type === "anime movie") && !item.typeUncertain;
    if (!isMovieLock) {
      const incCPrio = Number(data.countPrio || 50);
      const curCPrio = Number(item._countPrio || 0);
      const incSch = classifyEpisodeScheme(data.episodes);
      const curSch = classifyEpisodeScheme(item._episodes);

      if (data.episodes?.length) {
        item._episodes = mergeEpisodes(item._episodes, data.episodes);
        const mergedSch = classifyEpisodeScheme(item._episodes);
        item._seasonsAreYear = mergedSch.kind === "year";
        // Authoritative full episode catalog owns counts accurately without double-counting schemes
        const isFullCatalog = data.episodes.length >= 2 || mergedSch.count >= 2;
        if (isFullCatalog) {
          item.episodesCount = mergedSch.count || item.episodesCount;
          item.seasonsCount = mergedSch.seasons || item.seasonsCount;
          item._countPrio = Math.max(curCPrio, incCPrio, incSch.kind !== "year" ? 80 : 30);
        }
      }
      if (!data.isYearSeasonScheme || !item._episodes?.length || item._seasonsAreYear) {
        const replaceYearWithSeq = item._seasonsAreYear && !data.isYearSeasonScheme && incCPrio >= 40;
        const canAcceptCounts = incCPrio > curCPrio || (!item.seasonsCount && !item.episodesCount) || replaceYearWithSeq;
        if (data.seasonsCount && (!item._episodes?.length || incCPrio > curCPrio || replaceYearWithSeq) && canAcceptCounts) {
          if (!(item._episodes?.length && curSch.kind === "multi" && incSch.kind === "empty" && data.seasonsCount === 1)) {
            item.seasonsCount = data.seasonsCount;
          }
        }
        if (data.episodesCount && (!item._episodes?.length || incCPrio > curCPrio || replaceYearWithSeq) && canAcceptCounts) {
          item.episodesCount = data.episodesCount;
        }
        if (canAcceptCounts) item._countPrio = Math.max(curCPrio, incCPrio);
      }
      if (item._episodes?.length) {
        const finalSch = classifyEpisodeScheme(item._episodes);
        if (finalSch.kind !== "year" && finalSch.seasons > 0) {
          if (item.seasonsCount && item.seasonsCount > finalSch.seasons * 1.4 + 4) item.seasonsCount = finalSch.seasons;
          if (item.episodesCount && item.episodesCount > finalSch.count * 1.35 + 10) item.episodesCount = finalSch.count;
        }
      }
    }
    const mergePeopleList = (cur, inc) => {
      const m = new Map();
      const pushN = (arr) => {
        if (!Array.isArray(arr)) return;
        for (const raw of arr) {
          const clean = String(raw || "").trim();
          if (!clean || /^(?:plain\s*list|unbulleted\s*list|flat\s*list|h\s*list|ubl|hlist|none|n\/a|unknown|various)$/i.test(clean)) continue;
          const k = normStr(clean);
          if (k && !m.has(k)) m.set(k, clean);
        }
      };
      pushN(cur); pushN(inc);
      return [...m.values()];
    };
    if (data.castDetailed?.length) item.castDetailed = mergeCastDetailed(item.castDetailed, data.castDetailed);
    if (data.cast?.length) item.cast = mergePeopleList(item.cast, data.cast);
    if (data.directors?.length) item.directors = mergePeopleList(item.directors, data.directors);
    if (data.writers?.length) item.writers = mergePeopleList(item.writers, data.writers);
    if (data.genres?.length && !item.genres?.length) item.genres = data.genres;
    if (data.countries?.length) item.countries = [...new Set([...(item.countries || []), ...data.countries].map(s => String(s || "").trim()).filter(Boolean))];
    if (data.languages?.length) item.languages = [...new Set([...(item.languages || []), ...data.languages].map(s => String(s || "").trim()).filter(Boolean))];
    if (data.awards && !item.awards) item.awards = data.awards;
    if (data.tagline) {
      const cleanTag = String(data.tagline).trim();
      if (cleanTag && (!item.tagline || data.fromOlaMovies)) item.tagline = cleanTag;
    }
    if (Array.isArray(data.olaBackdrops) && data.olaBackdrops.length) {
      item.olaBackdrops = Array.isArray(item.olaBackdrops) ? item.olaBackdrops : [];
      for (const raw of data.olaBackdrops) {
        const u = cleanImgUrl(raw);
        if (u && !item.olaBackdrops.some(x => visualImgKey(x) === visualImgKey(u)) && item.olaBackdrops.length < 160) item.olaBackdrops.push(u);
      }
    }
    const mergeTrailerIdList = (rawArr) => {
      if (!Array.isArray(item.trailerIds)) item.trailerIds = [];
      for (const raw of rawArr) {
        const x = extractYouTubeId(raw);
        if (x && !item.trailerIds.includes(x)) item.trailerIds.push(x);
      }
    };
    mergeTrailerIdList([item.olaTrailerYtId, item.trailerYtId, item.trailerUrl]);
    if (data.olaTrailerYtId) {
      const olaYt = extractYouTubeId(data.olaTrailerYtId);
      if (olaYt) {
        item.olaTrailerYtId = olaYt;
        item.trailerYtId = olaYt;
        item.trailerUrl = `https://www.youtube.com/watch?v=${olaYt}`;
        mergeTrailerIdList([olaYt]);
      }
    }
    const incYt = data.trailerYtId || extractYouTubeId(data.trailerUrl);
    const curYt = item.trailerYtId || extractYouTubeId(item.trailerUrl);
    if (incYt && !curYt) {
      item.trailerYtId = incYt;
      item.trailerUrl = `https://www.youtube.com/watch?v=${incYt}`;
    } else if (data.trailerUrl && !item.trailerUrl) {
      item.trailerUrl = data.trailerUrl;
    }
    mergeTrailerIdList([data.trailerYtId, data.trailerUrl, ...(Array.isArray(data.trailerIds) ? data.trailerIds : [])]);
    if (data.airDate && !item.airDate) item.airDate = data.airDate;
    if (data.runtime && !item.runtime) item.runtime = data.runtime;
    if (data.plot && data.plot.length > (item.plot || "").length) item.plot = data.plot;
    if (data.poster || data.posterPool?.length) mergePosterPools(item, { poster: data.poster, posterPool: data.posterPool });

    {
      item.backgrounds = Array.isArray(item.backgrounds) ? item.backgrounds : [];
      const seenBgs = new Set(item.backgrounds.map(visualImgKey).filter(Boolean));
      const pushBg = (raw) => {
        const bg = cleanImgUrl(raw);
        if (!bg) return;
        const vk = visualImgKey(bg);
        if (!vk || seenBgs.has(vk) || item.backgrounds.length >= 160) return;
        seenBgs.add(vk);
        item.backgrounds.push(bg);
      };
      if (data.background) pushBg(data.background);
      if (Array.isArray(data.backgrounds)) data.backgrounds.forEach(pushBg);
      if (Array.isArray(data.backdrops)) data.backdrops.forEach(pushBg);
      if (Array.isArray(data.episodes) && data.episodes.length) {
        for (const ep of data.episodes) {
          if (ep?.airdate && isUpcomingDate(ep.airdate)) continue;
          const epBg = ep?.image?.original || ep?.image?.medium || "";
          if (epBg) pushBg(epBg);
        }
      }
    }
    if (Array.isArray(data.gallery) && data.gallery.length) {
      item.gallery = Array.isArray(item.gallery) ? item.gallery : [];
      const seenGal = new Set(item.gallery.map(visualImgKey).filter(Boolean));
      for (const raw of data.gallery) {
        const u = cleanImgUrl(raw);
        if (!u) continue;
        const vk = visualImgKey(u);
        if (vk && !seenGal.has(vk) && item.gallery.length < 50) { seenGal.add(vk); item.gallery.push(u); }
      }
    }
    if (data.imdbId && !item.imdbId) item.imdbId = data.imdbId;
    if (data.tvmazeId && !item.tvmazeId) item.tvmazeId = data.tvmazeId;
    if (data.tmdbId && !item.tmdbId) item.tmdbId = data.tmdbId;
    if (data.network && !item.network) item.network = data.network;
    if (data.cinemetaPos && (!item.cinemetaPos || data.cinemetaPos < item.cinemetaPos)) item.cinemetaPos = data.cinemetaPos;
    if (data.tvmazeWeight && (!item.tvmazeWeight || data.tvmazeWeight > item.tvmazeWeight)) item.tvmazeWeight = data.tvmazeWeight;
    if (data.popularity && (!item.popularity || data.popularity > item.popularity)) item.popularity = data.popularity;
    if (data.statusRaw) {
      const curStr = showStatusStrength(item.statusRaw);
      const incStr = showStatusStrength(data.statusRaw);
      if (!item.statusRaw || incStr > curStr || (incStr === curStr && Boolean(data.tvmazeId || /returning|ended|canceled/i.test(data.statusRaw)) && !/returning|continuing|running|ended|canceled/i.test(String(item.statusRaw || "")))) {
        item.statusRaw = data.statusRaw;
      }
    }
    if (item.imdbId && !item.trendingRank && trendingRankMap.has(item.imdbId)) item.trendingRank = trendingRankMap.get(item.imdbId);
    item.statusObj = normalizeShowStatus(item.statusRaw, item);
    if (Array.isArray(data.sources)) item.sources = [...new Set([...(item.sources || []), ...data.sources])];
  }
  function hasPositiveIdentityMatch(a, b) {
    if (!a || !b) return false;
    const dA = (Array.isArray(a.directors) ? a.directors : []).map(normStr).filter(Boolean);
    const dB = (Array.isArray(b.directors) ? b.directors : []).map(normStr).filter(Boolean);
    if (dA.length && dB.length && dA.some(x => dB.some(y => x === y || x.includes(y) || y.includes(x)))) return true;
    const cA = (Array.isArray(a.cast) ? a.cast : []).slice(0, 8).map(c => normStr(typeof c === "string" ? c : c?.name)).filter(n => n.includes(" "));
    const cB = (Array.isArray(b.cast) ? b.cast : []).slice(0, 8).map(c => normStr(typeof c === "string" ? c : c?.name)).filter(n => n.includes(" "));
    if (cA.length && cB.length && cA.some(x => cB.includes(x))) return true;
    return false;
  }
  function mergeItems(rawItems) {
    // Detect ambiguous (title, isTv) buckets that have >=2 distinct IMDb/TMDB identities so same-name/same-year shows NEVER cross-contaminate!
    const idsByBucket = new Map();
    const recordBucket = (it) => {
      if (!it || !it.title || it.type === "episode") return;
      const isTv = it.type === "series" || it.type === "anime";
      for (const rawT of [it.title, it.altTitle]) {
        const nt = normStr(rawT);
        if (!nt) continue;
        const bk = `${nt}|${isTv ? 1 : 0}`;
        let rec = idsByBucket.get(bk);
        if (!rec) { rec = { imdbs: new Set(), tmdbs: new Set(), items: [] }; idsByBucket.set(bk, rec); }
        if (it.imdbId && /^tt\d{6,10}$/i.test(it.imdbId)) rec.imdbs.add(it.imdbId.toLowerCase());
        if (it.tmdbId) rec.tmdbs.add(Number(it.tmdbId));
        rec.items.push(it);
      }
    };
    rawItems.forEach(recordBucket);
    const isAmbiguousTitleBucket = (titleStr, isTv, yrA, yrB) => {
      const nt = normStr(titleStr);
      if (!nt) return false;
      const rec = idsByBucket.get(`${nt}|${isTv ? 1 : 0}`);
      if (!rec) return false;
      if (rec.imdbs.size >= 2 || rec.tmdbs.size >= 2) return true;
      for (let i = 0; i < rec.items.length; i++) {
        for (let j = i + 1; j < rec.items.length; j++) {
          const x = rec.items[i], y = rec.items[j];
          if ((!yrA || !x.year || Math.abs(x.year - yrA) <= 2) && (!yrB || !y.year || Math.abs(y.year - yrB) <= 2)) {
            if (hasMediaIdentityConflict(x, y)) return true;
          }
        }
      }
      return false;
    };

    // Sort ID-bearing items first so canonical imdbId/tmdbId entries anchor cleanly before fallback sources arrive
    const orderedRaw = [...rawItems].sort((a, b) => {
      const rankId = x => (x?.imdbId ? 2 : 0) + (x?.tmdbId ? 1 : 0);
      return rankId(b) - rankId(a);
    });

    const merged = [];
    for (const item of orderedRaw) {
      if (!item || !item.title) continue;
      const nTitle = normStr(item.title); if (!nTitle) continue;
      const existing = merged.find(m => {
        if (item.type === "episode" || m.type === "episode") return item.type === "episode" && m.type === "episode" && normStr(m.title) === nTitle && normStr(m.parentShow || "") === normStr(item.parentShow || "");
        if (item.imdbId && m.imdbId) return item.imdbId.toLowerCase() === m.imdbId.toLowerCase();
        if (item.tmdbId && m.tmdbId) return Number(item.tmdbId) === Number(m.tmdbId);
        const mt = normStr(m.title);
        if (!(mt === nTitle || (item.altTitle && normStr(item.altTitle) === mt) || (m.altTitle && normStr(m.altTitle) === nTitle))) return false;
        const mTv = m.type === "series" || m.type === "anime";
        const iTv = item.type === "series" || item.type === "anime";
        if (!item.typeUncertain && !m.typeUncertain && mTv !== iTv) return false;
        if (m.year && item.year && Math.abs(m.year - item.year) > 1) return false;
        if (hasMediaIdentityConflict(m, item)) return false;
        const ambiguous = isAmbiguousTitleBucket(m.title, mTv, m.year, item.year) || isAmbiguousTitleBucket(item.title, iTv, m.year, item.year);
        if (ambiguous) {
          // If one side has tmdbId without imdbId and the other has imdbId without tmdbId, OR one side is unlinked (iTunes/Wiki),
          // NEVER fuse them without positive director/cast proof!
          if ((m.imdbId && !item.imdbId) || (m.tmdbId && !item.tmdbId) || (item.tmdbId && !m.tmdbId)) {
            if (!hasPositiveIdentityMatch(m, item)) return false;
          }
          if (!item.imdbId && !item.tmdbId && !hasPositiveIdentityMatch(m, item)) return false;
        }
        return true;
      });
      if (!existing) {
        const copy = {
          ...item,
          sources: [...new Set(item.sources || [])],
          personKeys: [...new Set(item.personKeys || [])],
          personRolesByKey: { ...(item.personRolesByKey || {}) }
        };
        mergeItemRatings(copy, item);
        mergePosterPools(copy, item);
        if (copy.imdbId && trendingRankMap.has(copy.imdbId)) copy.trendingRank = trendingRankMap.get(copy.imdbId);
        copy.statusObj = normalizeShowStatus(copy.statusRaw, copy);
        merged.push(copy);
      } else {
        applyEnrichmentToItem(existing, item);
        if (item._episodes?.length && !((existing.type === "movie" || existing.type === "anime movie") && !existing.typeUncertain)) {
          existing._episodes = mergeEpisodes(existing._episodes, item._episodes);
          const sch = classifyEpisodeScheme(existing._episodes);
          if (sch.count >= 2) { existing.episodesCount = sch.count; existing.seasonsCount = sch.seasons; }
        }
        if (item._creditMatch) existing._creditMatch = true;
        if (item.matchedCreditPerson && !existing.matchedCreditPerson) existing.matchedCreditPerson = item.matchedCreditPerson;
        if (item.matchedCreditRole && !existing.matchedCreditRole) existing.matchedCreditRole = item.matchedCreditRole;
        if (Array.isArray(item.personKeys) && item.personKeys.length) {
          existing.personKeys = [...new Set([...(existing.personKeys || []), ...item.personKeys])];
        }
        if (item.personRolesByKey) {
          existing.personRolesByKey = { ...(item.personRolesByKey || {}), ...(existing.personRolesByKey || {}) };
        }
        if (item.matchedSeasonInfo && !existing.matchedSeasonInfo) { existing.matchedSeasonInfo = item.matchedSeasonInfo; existing.matchedSeasonNum = item.matchedSeasonNum; }
        if (item.imdbRank && (!existing.imdbRank || item.imdbRank < existing.imdbRank)) existing.imdbRank = item.imdbRank;
        existing.isWikiFallback = existing.isWikiFallback && item.isWikiFallback;
      }
    }
    return merged;
  }
  function computePopularityScore(item) {
    let p = 0;
    if (item.trendingRank) p += Math.max(320, 1050 - item.trendingRank * 6);
    if (item.imdbRank && item.imdbRank < 25000) p += Math.max(40, 920 - Math.log10(Math.max(1, item.imdbRank)) * 195);
    if (item.ratingVotes) p += Math.min(520, Math.log10(Math.max(1, item.ratingVotes)) * 84);
    if (item.cinemetaPos) p += Math.max(30, 260 - item.cinemetaPos * 20);
    if (item.tvmazeWeight) p += Math.min(240, item.tvmazeWeight * 2.2);
    if (item.popularity) p += Math.min(260, item.popularity * 2.4);
    p += Math.max(0, ((item.sources || []).length - 1) * 95);
    if (item.rating && item.rating >= 7.5 && ((item.sources || []).length >= 2 || item.imdbId)) p += 65;
    if (item.year && item.year >= new Date().getFullYear() - 3) p += 40;
    return p;
  }
  const LANG_NAME_MAP = { hi: "Hindi", hin: "Hindi", en: "English", eng: "English", ta: "Tamil", tam: "Tamil", te: "Telugu", tel: "Telugu", ml: "Malayalam", mal: "Malayalam", kn: "Kannada", kan: "Kannada", mr: "Marathi", mar: "Marathi", bn: "Bengali", ben: "Bengali", pa: "Punjabi", pan: "Punjabi", gu: "Gujarati", guj: "Gujarati", ur: "Urdu", urd: "Urdu", ja: "Japanese", jpn: "Japanese", ko: "Korean", kor: "Korean", es: "Spanish", spa: "Spanish", fr: "French", fre: "French", de: "German", ger: "German", zh: "Chinese", zho: "Chinese" };
  const COUNTRY_NAME_MAP = { in: "India", ind: "India", us: "USA", usa: "USA", "united states": "USA", "united states of america": "USA", gb: "UK", uk: "UK", "united kingdom": "UK", "great britain": "UK", jp: "Japan", jpn: "Japan", kr: "South Korea", kor: "South Korea", "south korea": "South Korea", ca: "Canada", au: "Australia", fr: "France", de: "Germany", es: "Spain", cn: "China" };
  function cleanLangLabel(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    return LANG_NAME_MAP[s.toLowerCase()] || s;
  }
  function cleanCountryLabel(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    return COUNTRY_NAME_MAP[s.toLowerCase()] || s;
  }
  function formatLangCountryMeta(item) {
    if (!item) return "";
    const rawLangs = Array.isArray(item.languages) ? item.languages : [];
    const rawCtrys = Array.isArray(item.countries) ? item.countries : [];
    const langs = [...new Set(rawLangs.map(cleanLangLabel).filter(Boolean))].slice(0, 2);
    const ctrys = [...new Set(rawCtrys.map(cleanCountryLabel).filter(Boolean))].slice(0, 2);
    if (!langs.length && (item.type === "anime" || item.type === "anime movie")) langs.push("Japanese");
    if (!ctrys.length && (item.type === "anime" || item.type === "anime movie")) ctrys.push("Japan");
    return [item.year ? String(item.year) : "", langs.join("/"), ctrys.join("/")].filter(Boolean).join(" · ");
  }
  function matchesIndiaFilter(item) {
    if (!item) return false;
    const ctrys = Array.isArray(item.countries) ? item.countries : [];
    if (ctrys.some(c => /^(?:in|ind|india)$/i.test(String(c || "").trim()))) return true;
    const hay = `${item.plot || ""} ${(item.sources || []).join(" ")} ${item.network || ""}`;
    if (/\b(?:indian\s+(?:film|movie|television|tv|web\s*series|drama|cinema)|bollywood|tollywood|kollywood|indiastreams)\b/i.test(hay)) return true;
    if (Array.isArray(item.languages) && item.languages.some(l => /^(?:hindi|hi|hin|hindustani|tamil|ta|tam|telugu|te|tel|malayalam|ml|mal|kannada|kn|kan|marathi|mr|mar|bengali|bn|ben|punjabi|pa|pan|gujarati|gu|guj|bhojpuri)$/i.test(String(l || "").trim()))) return true;
    return false;
  }
  function matchesHindiFilter(item) {
    if (!item) return false;
    const langs = Array.isArray(item.languages) ? item.languages : [];
    if (langs.some(l => /^(?:hindi|hi|hin|hindustani)$/i.test(String(l || "").trim()))) return true;
    const txt = `${item.title || ""} ${item.altTitle || ""} ${item.plot || ""}`;
    return /[\u0900-\u097F]|\b(?:hindi[\s-]*(?:language|dubbed|film|movie|series)|bollywood)\b/i.test(txt);
  }
  const SEARCH_STOP_WORDS = new Set(["the", "a", "an", "of", "and", "or", "in", "on", "at", "to", "for", "by", "movie", "film", "series", "show"]);
  function scoreAndFilter(items, parsed, correctedQuery = null, personModeHint = false) {
    const qMain = parsed.baseTitle;
    const nq = foldMediaNumbers(normStr(qMain));
    const nqNoSpace = nq.replace(/\s+/g, "");
    const rawCorr = correctedQuery ? foldMediaNumbers(normStr(correctedQuery)) : null;
    const useCorr = Boolean(rawCorr && rawCorr !== nq && nq.length >= 3 && (bestPhoneticSimilarity(nq, rawCorr) >= 0.50 || tokenMatchScore(nq, rawCorr) >= 0.62));
    const nCorr = useCorr ? rawCorr : null;
    const qTokensAll = nq.split(" ").filter(Boolean);
    const qTokensFiltered = qTokensAll.filter(w => !SEARCH_STOP_WORDS.has(w));
    const qKeyTokens = qTokensFiltered.length ? qTokensFiltered : qTokensAll;
    const userAskedNoise = /\b(?:making of|behind the scenes|soundtrack|featurette|interview|parody|blooper|recap|shorts)\b/i.test(qMain);
    const qChars = new Set(nqNoSpace.split(""));
    const sharesAnyCharWithQ = (txt) => {
      if (!qChars.size) return false;
      const clean = normStr(txt).replace(/\s+/g, "");
      for (let i = 0; i < clean.length; i++) if (qChars.has(clean[i])) return true;
      return false;
    };
    const hasWordOrPrefixMatch = (nt, qStr) => {
      if (!nt || !qStr || qStr.length < 2) return false;
      if (nt === qStr || nt.startsWith(qStr + " ") || nt.includes(" " + qStr + " ") || nt.endsWith(" " + qStr)) return true;
      const words = nt.split(" ").filter(Boolean);
      return words.some(w => w.startsWith(qStr));
    };
    const maxSingleTokenScore = (qTok, tWords) => {
      const pq = phoneticNorm(qTok);
      let best = 0;
      for (const tw of tWords) {
        if (tw === qTok) return 1;
        if (qTok.length >= 2 && tw.startsWith(qTok)) best = Math.max(best, 0.90);
        else {
          const ptw = phoneticNorm(tw);
          if (pq && ptw && pq === ptw && pq.length >= 3) best = Math.max(best, 0.91);
          else if (pq && ptw && pq.length >= 3 && ptw.startsWith(pq)) best = Math.max(best, 0.84);
          else if (qTok.length >= 3 && tw.length >= 3) {
            const d = 1 - levenshtein(qTok, tw) / Math.max(qTok.length, tw.length);
            const pd = (pq && ptw) ? (1 - levenshtein(pq, ptw) / Math.max(pq.length, ptw.length)) : 0;
            best = Math.max(best, d, pd * 0.96);
          }
        }
      }
      return best;
    };
    const scored = [];
    for (const item of items) {
      if (parsed.imdbId && item.imdbId === parsed.imdbId) {
        scored.push({ ...item, _score: 900000, _rel: 9000, _relTier: 7, _credTier: 1, _effRating: Number(item.rating || 0), _pop: computePopularityScore(item), _exact: true });
        continue;
      }
      if (item.isExactEpisodeHit) {
        scored.push({ ...item, _score: 820000, _rel: 8200, _relTier: 6, _credTier: 1, _effRating: Number(item.rating || 0), _pop: computePopularityScore(item), _exact: true });
        continue;
      }
      const stripLeadArt = (s) => String(s || "").replace(/^(?:the|a|an)\s+/, "").trim();
      const titles = [item.title];
      if (item.altTitle) titles.push(item.altTitle);
      if (item.parentShow) titles.push(`${item.parentShow} ${item.title}`);
      let bestSim = 0, bestTok = 0, exactMain = false, exactCoreMain = false, exactCorr = false, startsMain = false, startsAny = false, phraseMain = false, phraseAny = false, wordHitMain = false, wordHitAny = false;
      let bestMatchedTitle = item.title || "";
      let bestCoveredCount = 0, bestMinTok = 0;
      const qTests = nCorr ? [qMain, correctedQuery] : [qMain];
      for (const qTest of qTests) {
        const isCorr = qTest === correctedQuery;
        const nqt = foldMediaNumbers(normStr(qTest)); if (!nqt) continue;
        const nqtNoSp = nqt.replace(/\s+/g, "");
        const nqtCore = stripLeadArt(nqt);
        const qtAll = nqt.split(" ").filter(Boolean);
        const qtClean = qtAll.filter(w => !SEARCH_STOP_WORDS.has(w));
        const keyToks = qtClean.length ? qtClean : qtAll;
        const pen = isCorr ? 0.94 : 1;
        for (const t of titles) {
          const nt = foldMediaNumbers(normStr(t)); if (!nt) continue;
          const ntNoSp = nt.replace(/\s+/g, "");
          const ntCore = stripLeadArt(nt);
          const tWords = nt.split(" ").filter(Boolean);
          if (nt === nqt || (nqtNoSp.length >= 4 && ntNoSp === nqtNoSp)) { if (!isCorr) exactMain = true; else exactCorr = true; }
          if (!isCorr && nqtCore && ntCore && nt !== nqt && (ntCore === nqtCore || (nqtCore.replace(/\s+/g, "").length >= 4 && ntCore.replace(/\s+/g, "") === nqtCore.replace(/\s+/g, "")))) {
            exactCoreMain = true;
          }
          if (nt.startsWith(nqt + " ") || (nqtCore && ntCore.startsWith(nqtCore + " ")) || (nqt.length >= 2 && ntNoSp.startsWith(nqtNoSp) && Math.abs(ntNoSp.length - nqtNoSp.length) <= 16)) {
            if (!isCorr) startsMain = true; startsAny = true;
          }
          if (nt === nqt || nt.startsWith(nqt + " ") || nt.includes(" " + nqt + " ") || nt.endsWith(" " + nqt)) {
            if (!isCorr) phraseMain = true; phraseAny = true;
          }
          if (hasWordOrPrefixMatch(nt, nqt)) { if (!isCorr) wordHitMain = true; wordHitAny = true; }
          const s = Math.max(bestPhoneticSimilarity(nqt, nt), (nqtCore && ntCore && ntCore !== nt) ? bestPhoneticSimilarity(nqtCore, ntCore) * 0.98 : 0) * pen;
          const tk = tokenMatchScore(keyToks.join(" "), nt) * pen;
          if (s > bestSim) { bestSim = s; bestMatchedTitle = t; }
          if (tk > bestTok) bestTok = tk;
          if (keyToks.length >= 2) {
            let cov = 0, minT = 1;
            for (const qk of keyToks) {
              const sc = maxSingleTokenScore(qk, tWords);
              if (sc >= 0.65) cov++;
              if (sc < minT) minT = sc;
            }
            if (cov > bestCoveredCount || (cov === bestCoveredCount && minT > bestMinTok)) {
              bestCoveredCount = cov;
              bestMinTok = minT;
            }
          }
        }
      }

      const titleBlob = titles.join(" ");
      const creditList = [...(item.cast || []), ...(item.directors || []), ...(item.writers || [])];
      const matchesCreditField = nq.length >= 3 && creditList.some(c => {
        const nc = normStr(c);
        return nc === nq || nc.startsWith(nq + " ") || nc.includes(" " + nq) || (nq.split(" ").length >= 2 && (nc.includes(nq) || tokenMatchScore(nq, nc) >= 0.85));
      });
      const mcp = normStr(item.matchedCreditPerson || "");
      const creditPersonOk = Boolean(item._creditMatch && mcp && (mcp === nq || mcp.startsWith(nq + " ") || (nq.length >= 4 && (mcp.includes(nq) || bestPhoneticSimilarity(nq, mcp) >= 0.78 || tokenMatchScore(nq, mcp) >= 0.82))));
      const isCreditMatch = Boolean(creditPersonOk || matchesCreditField);

      const hasOverlap = sharesAnyCharWithQ(titleBlob) || (isCreditMatch && sharesAnyCharWithQ(creditList.join(" ") + " " + mcp));
      if (!hasOverlap && !nCorr) continue;

      // Drop obvious non-show noise unless specifically requested
      if (!userAskedNoise && /\b(?:making of|behind the scenes|soundtrack album|featurette|blooper|unofficial parody|#shorts)\b/i.test(item.title || "")) {
        continue;
      }

      if (!exactMain && !exactCoreMain && !exactCorr && !item.isSeasonEpHit && !isCreditMatch) {
        if (nq.length === 1) {
          const hit1 = titles.some(t => tokenize(t).some(w => w.startsWith(nq)));
          if (!hit1) continue;
        } else if (nq.length === 2) {
          const hit2 = startsMain || phraseMain || titles.some(t => tokenize(t).some(w => w.startsWith(nq))) || bestSim >= 0.70;
          if (!hit2) continue;
        } else if (qKeyTokens.length >= 2 && !startsMain && !phraseMain) {
          // Multi-word coherence gate: prevent 1-word mismatches ("Chocolate Factory" for "Kota Factory")
          const fullSpacelessMatch = nqNoSpace.length >= 5 && bestSim >= 0.72;
          const allTokensFound = qKeyTokens.length <= 3
            ? (bestCoveredCount === qKeyTokens.length && bestMinTok >= 0.50)
            : (bestCoveredCount >= Math.ceil(qKeyTokens.length * 0.75) && bestTok >= 0.74);
          if (!allTokensFound && !fullSpacelessMatch) continue;
        } else {
          const strongFuzzy = bestTok >= 0.72 || bestSim >= 0.62;
          if (!startsAny && !phraseAny && !wordHitAny && !strongFuzzy) continue;
        }
      }

      const normBestT = stripLeadArt(foldMediaNumbers(normStr(bestMatchedTitle)));
      const bestWords = normBestT.split(" ").filter(Boolean);
      const extraWords = Math.max(0, bestWords.length - Math.max(1, qKeyTokens.length));

      const rawRate = Number(item.rating || 0);
      const votes = Number(item.ratingVotes || 0);
      const isPopularHit = Boolean(
        item.trendingRank
        || (item.imdbRank && item.imdbRank <= 2500)
        || votes >= 8000
        || (item.popularity && item.popularity >= 22)
        || (item.cinemetaPos && item.cinemetaPos <= 2 && item.imdbId)
        || ((item.sources || []).length >= 2 && (rawRate >= 7.2 || Boolean(item.imdbId)))
      );
      const obscureUnvotedNamesake = !isPopularHit && (!votes || votes < 1500) && (!rawRate || rawRate < 7.0 || (item.year && item.year < 1995));

      let relTier = 0;
      if (exactMain || exactCoreMain || exactCorr || (startsMain && bestTok >= 0.85)) {
        relTier = (obscureUnvotedNamesake && !exactCorr) ? 3 : 4;
      } else if (phraseMain && isPopularHit && (startsMain || (item.popularity && item.popularity >= 38) || votes >= 12000 || item.trendingRank)) {
        relTier = 4;
      } else if (phraseMain || bestSim >= 0.80 || (qKeyTokens.length >= 2 && bestCoveredCount === qKeyTokens.length) || startsAny || (wordHitMain && bestTok >= 0.78)) {
        relTier = 3;
      } else if (wordHitAny || bestTok >= 0.70 || bestSim >= 0.62) {
        relTier = 2;
      } else if (isCreditMatch) {
        relTier = 1;
      }
      if (parsed.year && item.year === parsed.year && relTier >= 2 && relTier < 4) relTier = Math.min(4, relTier + 1);
      if (item.isWikiFallback && !item.imdbId && relTier > 2) relTier = 2;

      const isVerifiedMedia = Boolean(
        item.imdbId
        || item.tmdbId
        || item.tvmazeId
        || item.malId
        || (item.sources || []).some(s => /IMDb|Cinemeta|TMDB|AniList|MAL|TVMaze|OMDb/i.test(String(s || "")))
      );
      const credTier = (isVerifiedMedia && !item.isWikiFallback) ? 1 : ((item.poster && item.rating) ? 1 : 0);

      const effRating = (rawRate > 0 && votes > 0 && votes < 35)
        ? ((rawRate * votes + 6.4 * 35) / (votes + 35))
        : (credTier === 0 && rawRate > 6.6 ? 6.6 : rawRate);

      // Netflix/Prime style Fame & Popularity: Trending + Most Searched (Cinemeta/IMDb/TMDB) + Most Voted + Multi-Source
      const pop = computePopularityScore(item);
      const trBoost = item.trendingRank ? Math.max(220, 760 - item.trendingRank * 8) : 0;
      const imdbSearchBoost = (item.imdbRank && item.imdbRank < 60000) ? Math.max(30, 520 - Math.log10(Math.max(1, item.imdbRank)) * 96) : 0;
      const cinemetaBoost = (item.cinemetaPos && item.cinemetaPos <= 15) ? Math.max(35, 340 - (item.cinemetaPos - 1) * 32) : 0;
      const votedBoost = votes > 0 ? Math.min(540, Math.log10(Math.max(1, votes)) * 96) : 0;
      const srcFame = Math.min(180, Math.max(0, (item.sources || []).length - 1) * 55)
        + (item.tvmazeWeight ? Math.min(90, item.tvmazeWeight * 0.9) : 0)
        + (item.popularity ? Math.min(280, item.popularity * 2.2) : 0)
        - (item.isSpecial ? 140 : 0);
      const fameScore = trBoost + imdbSearchBoost + cinemetaBoost + votedBoost + srcFame;
      const lovedScore = effRating * 30;

      // Let major trending/most-voted hits naturally rise above obscure namesakes
      const lowRatedObscureExact = obscureUnvotedNamesake || (rawRate > 0 && rawRate < 5.0 && votes < 5000 && !item.trendingRank && (!item.imdbRank || item.imdbRank > 15000));
      let closeness = bestTok * 75 + bestSim * 75 - Math.min(42, extraWords * 7);
      if (exactMain) closeness += lowRatedObscureExact ? 35 : 220;
      else if (exactCoreMain) closeness += lowRatedObscureExact ? 30 : 190;
      else if (exactCorr) closeness += 190;
      else if (startsMain) closeness += 135;
      else if (phraseMain) closeness += 90;
      if (isCreditMatch && relTier === 1) closeness += 75;
      if (parsed.year) { if (item.year === parsed.year) closeness += 160; else if (item.year && Math.abs(item.year - parsed.year) === 1) closeness += 40; else if (item.year) closeness -= 85; }
      if (parsed.wantsEpisode && item.type === "episode") closeness += 90;
      if (parsed.wantsSeries && (item.type === "series" || item.type === "anime")) closeness += 70;
      if (item.matchedSeasonInfo) closeness += 80;
      if (item.isWikiFallback && !item.imdbId) closeness -= 90;
      if (!item.poster && !item.imdbId) closeness -= 60;

      const tierTotal = closeness + lovedScore + fameScore;
      const score = relTier * 100000 + credTier * 15000 + Math.max(0, tierTotal);
      scored.push({
        ...item,
        _creditMatch: isCreditMatch,
        _score: score,
        _rel: closeness,
        _relTier: relTier,
        _credTier: credTier,
        _effRating: effRating,
        _fame: fameScore,
        _pop: pop,
        _exact: exactMain || exactCoreMain,
        _isTrending: Boolean((item.trendingRank && item.trendingRank <= 60) || (item.imdbRank && item.imdbRank <= 300) || votes >= 80000)
      });
    }
    scored.sort((a, b) =>
      (b._relTier - a._relTier)
      || (b._credTier - a._credTier)
      || (b._score - a._score)
      || ((Number(b.ratingVotes) || 0) - (Number(a.ratingVotes) || 0))
      || ((a.poster ? 0 : 1) - (b.poster ? 0 : 1))
    );
    return scored;
  }
  function buildSpellingSuggestions(parsed, rankedItems, wikiSuggestion) {
    if (parsed.imdbId || rankedItems.some(x => x._creditMatch)) return [];
    const nq = normStr(parsed.baseTitle);
    if (nq.length < 3 || rankedItems.some(x => normStr(x.title) === nq && !x.isWikiFallback)) return [];
    const pool = [...rankedItems.slice(0, 20), ...(trendingFeed.india || []), ...(trendingFeed.world || [])];
    const cands = [], seen = new Set();
    for (const item of pool) {
      if (!item?.title || item.type === "episode") continue;
      const nt = normStr(item.title); if (!nt || nt === nq) continue;
      const sim = bestPhoneticSimilarity(nq, nt);
      const tok = tokenMatchScore(nq, nt);
      const isWikiMatch = wikiSuggestion && normStr(wikiSuggestion.replace(/\s*\([^)]*\)\s*/g, "")) === nt;
      if (sim >= 0.48 || tok >= 0.60 || isWikiMatch) {
        const k = `${nt}_${item.year || ""}`;
        if (!seen.has(k)) {
          seen.add(k);
          const matchRank = Math.max(sim, tok * 0.95) + (isWikiMatch ? 0.15 : 0) + (item.imdbId ? 0.06 : 0) + (Number(item.rating || 0) * 0.008);
          cands.push({ title: item.title, year: item.year, languages: item.languages || [], countries: item.countries || [], itemRef: item, _s: matchRank });
        }
      }
    }
    if (wikiSuggestion) {
      const clean = wikiSuggestion.replace(/\s*\([^)]*\)\s*/g, "").trim(), ns = normStr(clean);
      const wikiClose = ns && ns !== nq && (bestPhoneticSimilarity(nq, ns) >= 0.44 || tokenMatchScore(nq, ns) >= 0.55);
      const coveredByCand = cands.some(c => {
        const cn = normStr(c.title);
        return cn === ns || cn.startsWith(`${ns} `) || (c.languages?.length && cn.includes(ns));
      });
      if (wikiClose && !coveredByCand) {
        const matchObj = pool.find(r => normStr(r.title) === ns) || pool.find(r => normStr(r.title).startsWith(`${ns} `)) || null;
        cands.push({
          title: matchObj?.title || clean,
          year: matchObj?.year || null,
          languages: matchObj?.languages || [],
          countries: matchObj?.countries || [],
          itemRef: matchObj,
          _s: Math.max(bestPhoneticSimilarity(nq, ns), tokenMatchScore(nq, ns) * 0.95) + 0.22 + (matchObj?.imdbId ? 0.06 : 0)
        });
      }
    }
    cands.sort((a, b) => b._s - a._s);
    return cands.slice(0, 3);
  }

  async function enrichCardFast(item, signal) {
    const jobs = [];
    if (!item.imdbId && item.tmdbId) {
      await withCap(fetchWorkerShowCredits(null, item.type, signal, item.tmdbId).then(d => { if (d) applyEnrichmentToItem(item, d); }), 2400);
    }
    if (!item.imdbId && !item.tmdbId && item.type !== "episode" && item.title) {
      const qIm = item.year ? `${item.title} ${item.year}` : item.title;
      await withCap(fetchIMDb(qIm, signal, false).then(hits => {
        const nT = normStr(item.title);
        const wantTv = item.type === "series" || item.type === "anime";
        const m = (hits || []).find(h => {
          if (!h?.imdbId) return false;
          if (!h.typeUncertain && h.type) {
            const hTv = h.type === "series" || h.type === "anime";
            if (wantTv !== hTv) return false;
          }
          const simOk = stringSimilarity(nT, normStr(h.title)) >= 0.78 || tokenMatchScore(item.title, h.title) >= 0.90;
          return simOk && (!item.year || !h.year || Math.abs(item.year - h.year) <= 2);
        });
        if (m) applyEnrichmentToItem(item, m);
      }).catch(() => {}), 2200);
    }
    if (item.imdbId) {
      jobs.push(fetchCinemetaMeta(item.imdbId, item.type, signal).then(d => applyEnrichmentToItem(item, d)));
      jobs.push(fetchTMDBAddonMeta(item.imdbId, item.type, signal).then(d => applyEnrichmentToItem(item, d)));
      jobs.push(fetchIMDbDetails(item.imdbId, signal, false).then(d => applyEnrichmentToItem(item, d)));
      jobs.push(fetchWikidataCerts(item.imdbId, signal).then(d => applyEnrichmentToItem(item, d)));
    }
    if (item.tvmazeId) jobs.push(fetchTVMazeFull(item.tvmazeId, signal).then(d => applyEnrichmentToItem(item, d)));
    if (omdbEnabled && item.imdbId) jobs.push(fetchOMDbById(item.imdbId, signal, false).then(d => { if (d) applyEnrichmentToItem(item, d); }));
    if (!item.age && !item.imdbId && item.type !== "episode") jobs.push(fetchItunesMetadataForItem(item, signal).then(d => applyEnrichmentToItem(item, d)));
    if (!item.age && (item.imdbId || item.title) && navigator.onLine) {
      jobs.push(fetchWorkerCerts(item, signal, 3000).then(wc => { if (wc) applyEnrichmentToItem(item, wc); }));
    }
    if (item.imdbId && !item.poster) mergePosterPools(item, { poster: `https://images.metahub.space/poster/medium/${item.imdbId}/img` });
    await withCap(Promise.allSettled(jobs), 3200);
    item.statusObj = normalizeShowStatus(item.statusRaw, item);
    item._infoReady = true;
    return item;
  }
  async function fetchOlaMoviesMedia(itemOrId, signal, timeoutMs = 5200) {
    if (!navigator.onLine) return null;
    const isObj = itemOrId && typeof itemOrId === "object";
    const imdbId = isObj ? String(itemOrId.imdbId || "").trim() : String(itemOrId || "").trim();
    const validId = /^tt\d{6,10}$/i.test(imdbId) ? imdbId.toLowerCase() : "";
    const tmdbQ = isObj && itemOrId.tmdbId ? String(itemOrId.tmdbId).replace(/\D/g, "") : "";
    const titleQ = isObj ? String(itemOrId.title || "").trim() : "";
    const yearQ = isObj && itemOrId.year ? String(itemOrId.year).trim() : "";
    const typeQ = isObj && itemOrId.type ? String(itemOrId.type).trim() : "";
    if (!validId && !tmdbQ && titleQ.length < 1) return null;
    const k = `ola_media_v2_${validId || normStr(titleQ)}_${tmdbQ}_${yearQ}_${typeQ}`;
    if (enrichCache.has(k)) {
      const cached = enrichCache.get(k);
      if (isObj) { itemOrId._olaChecked = true; itemOrId._olaUnknownAction = false; }
      return cached;
    }
    try {
      const qs = new URLSearchParams({ action: "olamovies_media" });
      if (validId) qs.set("id", validId);
      if (tmdbQ) qs.set("tmdb", tmdbQ);
      if (titleQ) qs.set("q", titleQ);
      if (yearQ) qs.set("y", yearQ);
      if (typeQ) qs.set("t", typeQ);
      const data = await fetchJSON(`${getWorkerBase()}?${qs.toString()}`, signal, timeoutMs);
      if (data?.error === "Unknown action") {
        if (isObj) { itemOrId._olaChecked = true; itemOrId._olaUnknownAction = true; }
        return null;
      }
      if (isObj) { itemOrId._olaChecked = true; itemOrId._olaUnknownAction = false; }
      const rawDrops = Array.isArray(data?.backdrops) ? data.backdrops : [];
      const olaBackdrops = [];
      for (const raw of rawDrops) {
        const u = cleanImgUrl(raw);
        if (u && !olaBackdrops.includes(u) && olaBackdrops.length < 100) olaBackdrops.push(u);
      }
      const rawPosters = Array.isArray(data?.posters) ? data.posters : [];
      const olaPosters = collectDistinctPosters(rawPosters, 360, false, 100);
      const olaIds = [];
      const addOlaId = (raw) => { const x = extractYouTubeId(raw); if (x && !olaIds.includes(x)) olaIds.push(x); };
      addOlaId(data?.trailerYtId || "");
      if (Array.isArray(data?.trailerYtIds)) data.trailerYtIds.forEach(addOlaId);
      const olaYt = olaIds[0] || "";
      const tagline = data?.tagline ? String(data.tagline).trim() : "";
      if (!olaBackdrops.length && !olaPosters.length && !olaYt && !tagline) return null;
      const res = {
        fromOlaMovies: true,

        olaBackdrops,
        poster: olaPosters[0] || null,
        posterPool: olaPosters,
        olaTrailerYtId: olaYt || null,
        trailerYtId: olaYt || null,
        trailerIds: olaIds,
        trailerUrl: olaYt ? `https://www.youtube.com/watch?v=${olaYt}` : null,
        tagline: tagline || null,
        sources: [data?.source && !/olamovies/i.test(data.source) ? data.source : "StreamDB"]
      };
      enrichCache.set(k, res);
      return res;
    } catch { return null; }
  }
  async function fetchWorkerTrailerIds(query, signal, meta = null) {
    if (!query || !navigator.onLine) return [];
    const titleStr = String(meta?.title || "").replace(/\s*\(\s*(?:19|20)\d{2}\s*\)\s*$/, "").trim();
    const yearStr = meta?.year ? String(meta.year).trim() : "";
    const typeStr = meta?.type ? String(meta.type).trim().toLowerCase() : "";
    const k = `w_tr_v4_${normStr(query)}_${typeStr}_${yearStr}_${meta?.imdbId || ""}`;
    if (enrichCache.has(k)) return enrichCache.get(k);
    try {
      const qs = new URLSearchParams({ action: "trailer_search", q: query, v: "3" });
      if (titleStr) qs.set("title", titleStr);
      if (yearStr) qs.set("y", yearStr);
      if (meta?.endYear) qs.set("end", String(meta.endYear));
      if (typeStr) qs.set("t", typeStr);
      if (meta?.network) qs.set("network", String(meta.network).slice(0,80));
      if (meta?.cast?.length) qs.set("cast", meta.cast.slice(0,6).map(c => typeof c === "string" ? c : c?.name || "").filter(Boolean).join("|"));
      if (/^tt\d{6,10}$/.test(meta?.imdbId || "")) qs.set("imdb", meta.imdbId);
      const data = await fetchJSON(`${getWorkerBase()}?${qs.toString()}`, signal, 7000);
      const ids = Array.isArray(data?.ytIds) ? data.ytIds.map(extractYouTubeId).filter(Boolean) : [];
      ids.catalogIds = Array.isArray(data?.catalogIds) ? data.catalogIds.map(extractYouTubeId).filter(Boolean) : [];
      if (ids.length) enrichCache.set(k, ids);
      return ids;
    } catch { return []; }
  }
  async function fetchWorkerCerts(itemOrId, signal, timeoutMs = 4500) {
    if (!navigator.onLine) return null;
    const isObj = itemOrId && typeof itemOrId === "object";
    const imdbId = isObj ? String(itemOrId.imdbId || "").trim() : String(itemOrId || "").trim();
    const validId = /^tt\d{6,10}$/i.test(imdbId) ? imdbId.toLowerCase() : "";
    const titleQ = isObj ? String(itemOrId.title || "").trim() : "";
    const yearQ = isObj && itemOrId.year ? String(itemOrId.year).trim() : "";
    const typeQ = isObj && itemOrId.type ? String(itemOrId.type).trim() : "";
    if (!validId && titleQ.length < 2) return null;
    const k = `w_cert_v5_${validId || normStr(titleQ)}_${yearQ}_${typeQ}`;
    if (enrichCache.has(k)) return enrichCache.get(k);
    try {
      const qs = new URLSearchParams({ action: "cert_lookup" });
      if (validId) qs.set("id", validId);
      if (titleQ) qs.set("q", titleQ);
      if (yearQ) qs.set("y", yearQ);
      if (typeQ) qs.set("t", typeQ);
      const data = await fetchJSON(`${getWorkerBase()}?${qs.toString()}`, signal, timeoutMs);
      if (isObj && data?.checked) itemOrId._workerCertChecked = true;
      const certs = Array.isArray(data?.certs) ? data.certs : [];
      const baseSrc = data?.source || "Cert";
      const age = pickFirstValidAge(
        certs.filter(c => c?.rating).map(c => ({
          val: c.rating,
          src: [c.source || baseSrc, c.country].filter(Boolean).join(" ")
        })),
        baseSrc
      );
      const ratings = [];
      for (const r of (Array.isArray(data?.ratings) ? data.ratings : [])) {
        const src = String(r?.source || "").trim();
        const kind = ratingKind(src);
        const val = Number(r?.value);
        const max = (kind === "tomato" || kind === "metacritic") ? 100 : 10;
        if (kind && Number.isFinite(val) && val > 0 && val <= max) {
          ratings.push({ source: src, value: (kind === "tomato" || kind === "metacritic") ? Math.round(val) : Number(val.toFixed(1)) });
        }
      }
      if (age || ratings.length) {
        const res = {
          ...(age ? { age } : {}),
          ...(ratings.length ? { ratings } : {}),
          sources: [baseSrc || "Cert"]
        };
        enrichCache.set(k, res);
        return res;
      }
      return null;
    } catch { return null; }
  }

  const isBulkSeriesItem = (it) => Boolean(it && !it.episodeNum && (it.type === "series" || it.type === "anime"));
  const hasMultiEpisodePlaylist = (it, sMap = null) => {
    if (!it) return false;
    if (isBulkSeriesItem(it)) return true;
    if (sMap && sMap.size > 0) return true;
    if (Array.isArray(it._episodes) && it._episodes.length > 1) return true;
    if ((it.type === "series" || it.type === "anime") && it.type !== "episode" && Number(it.episodesCount || 0) !== 1) return true;
    return false;
  };

  function buildSheetMediaButtonsHTML(imdbId, seasonNum = null, episodeNum = null, meta = {}) {
    const idLow = String(imdbId || "").trim().toLowerCase();
    if (!/^tt\d{6,10}$/.test(idLow)) return "";
    const matches = window.MovieSheetSync?.getMatchesForShow?.(idLow, seasonNum, episodeNum) || [];
    if (!matches.length) return "";
    const rows = matches.slice(0, 6).map(m => {
      const epCode = (seasonNum && episodeNum)
        ? `S${String(seasonNum).padStart(2, "0")}E${String(episodeNum).padStart(2, "0")}`
        : (seasonNum ? `S${String(seasonNum).padStart(2, "0")}` : "");
      const info = window.classifyMediaEntry
        ? window.classifyMediaEntry(m)
        : { embedLinks: [], nativeLinks: [m.url].filter(Boolean), primaryDriveId: m.driveId || "", downloadUrl: m.downloadUrl, hasDownload: Boolean(m.downloadUrl), hasNative: true, hasEmbed: false, playMode: "native-only" };
      const posterGuess = cleanImgUrl(meta.poster || meta.parentPoster || state.activeDetailItem?.poster || "") || `https://images.metahub.space/poster/medium/${idLow}/img`;
      const payload = JSON.stringify({
        label: m.label || "File",
        kind: m.kind || "video",
        iconClass: m.iconClass || "fa-solid fa-file-video",
        size: m.size || "",
        url: m.url,
        sources: Array.isArray(m.sources) && m.sources.length ? m.sources : [m.url].filter(Boolean),
        embedUrls: Array.isArray(m.embedUrls) ? m.embedUrls : [],
        downloadUrl: info.downloadUrl || "",
        driveId: info.primaryDriveId || "",
        imdbId: idLow,
        seasonNum: seasonNum ? Number(seasonNum) : null,
        episodeNum: episodeNum ? Number(episodeNum) : null,
        title: meta.title || m.label || "Show",
        showTitle: meta.showTitle || meta.title || "Movies",
        episodeCode: epCode,
        poster: posterGuess
      });
      const epEnc = esc(payload);
      const embedOnly = info.playMode === "embed-only";
      const hasDownloadBtn = Boolean(info.hasDownload && info.downloadUrl);
      const singlePlayOnly = embedOnly || !hasDownloadBtn;
      const midLabel = m.size ? String(m.size).trim() : (m.hasCustomType && m.label ? String(m.label).trim() : "HD");
      const midIconSvg = m.kind === "audio"
        ? `<svg class="mr-sheet-vid-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`
        : `<svg class="mr-sheet-vid-ico" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M7 4v16M17 4v16M2 9.5h5M17 9.5h5M2 14.5h5M17 14.5h5"/><polygon points="10.2 9.2 15.2 12 10.2 14.8" fill="currentColor" stroke="none"/></svg>`;
      const playSvg = `<svg class="mr-sheet-btn-ico" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 4.2a1.3 1.3 0 0 1 1.97-1.11l11.6 7.8a1.3 1.3 0 0 1 0 2.22l-11.6 7.8A1.3 1.3 0 0 1 6.5 19.8V4.2Z"/></svg>`;
      const dlIcoSvg = `<svg class="mr-sheet-btn-ico mr-dl-ico" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>`;
      const dlSpinSvg = `<svg class="mr-sheet-btn-ico mr-dl-spin" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity="0.28"/><path d="M21 12a9 9 0 0 0-9-9" stroke-linecap="round"/></svg>`;
      const dlTickSvg = `<svg class="mr-sheet-btn-ico mr-dl-tick" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>`;
      const customHint = (m.hasCustomType && m.label) ? ` (${m.label})` : "";
      if (embedOnly) {
        return `<div class="mr-sheet-media-unit is-embed-only">
          <button type="button" class="mr-sheet-btn is-play" data-mr-sheet-source="${epEnc}" title="Play on source" aria-label="Play on source">${playSvg}<span class="mr-sheet-lbl">Play</span></button>
        </div>`;
      }
      if (!hasDownloadBtn) {
        return `<div class="mr-sheet-media-unit is-no-dl">
          <button type="button" class="mr-sheet-btn is-play" data-mr-sheet-play="${epEnc}" title="Play${esc(customHint)}" aria-label="Play${esc(customHint)}">${playSvg}<span class="mr-sheet-lbl">Play</span></button>
          <div class="mr-sheet-media-mid" title="${esc(midLabel)}${esc(customHint)}">${midIconSvg}<span class="mr-sheet-sz">${esc(midLabel)}</span></div>
        </div>`;
      }
      return `<div class="mr-sheet-media-unit">
        <button type="button" class="mr-sheet-btn is-play" data-mr-sheet-play="${epEnc}" title="Play${esc(customHint)}" aria-label="Play${esc(customHint)}">${playSvg}<span class="mr-sheet-lbl">Play</span></button>
        <div class="mr-sheet-media-mid" title="${esc(midLabel)}${esc(customHint)}">${midIconSvg}<span class="mr-sheet-sz">${esc(midLabel)}</span></div>
        <button type="button" class="mr-sheet-btn is-dl" data-mr-sheet-dl="${epEnc}" title="Download${esc(customHint)}" aria-label="Download${esc(customHint)}">${dlIcoSvg}${dlSpinSvg}${dlTickSvg}<span class="mr-sheet-lbl" data-mr-dl-state>Download</span></button>
      </div>`;
    }).join("");
    return `<div class="mr-sheet-media-wrap">${rows}</div>`;
  }

  const MR_EP_CACHE_KEY = "mr_ep_meta_cache_v1";
  const _readPersistedEpCache = () => {
    try {
      const obj = JSON.parse(localStorage.getItem(MR_EP_CACHE_KEY) || "{}");
      return (obj && typeof obj === "object") ? obj : {};
    } catch { return {}; }
  };
  const _writePersistedEpCache = (imdbId, map) => {
    try {
      if (!imdbId || !map || !map.size) return;
      const store = _readPersistedEpCache();
      const rec = {};
      for (const [k, v] of map.entries()) {
        if (k === "_showPoster") rec._p = v;
        else if (k === "_tmdbId") rec._t = v;
        else if (/^\d+:\d+$/.test(k) && v && (v.name || v.thumb)) rec[k] = { n: v.name || "", t: v.thumb || "" };
      }
      if (!Object.keys(rec).length) return;
      delete store[imdbId];
      store[imdbId] = rec;
      const keys = Object.keys(store);
      while (keys.length > 12) delete store[keys.shift()];
      localStorage.setItem(MR_EP_CACHE_KEY, JSON.stringify(store));
    } catch {}
  };
  const _mrEpFetchDone = new Map();
  window.__mrGetEpisodeMetaMap = function(imdbId) {
    const map = new Map();
    const idLow = String(imdbId || "").trim().toLowerCase();
    const persisted = _readPersistedEpCache()[idLow];
    if (persisted && typeof persisted === "object") {
      if (persisted._p) map.set("_showPoster", persisted._p);
      if (persisted._t) map.set("_tmdbId", persisted._t);
      for (const [k, v] of Object.entries(persisted)) {
        if (/^\d+:\d+$/.test(k) && v) map.set(k, { name: String(v.n || ""), thumb: String(v.t || "") });
      }
    }
    const searchPool = state.cachedLists && typeof state.cachedLists === "object"
      ? Object.values(state.cachedLists).flatMap(v => Array.isArray(v) ? v : [])
      : [];
    const candidates = [state.activeDetailItem, ...(state.currentResults || []), ...searchPool].filter(Boolean);
    let showPoster = map.get("_showPoster") || "";
    let showTmdbId = map.get("_tmdbId") || "";
    for (const item of candidates) {
      if (String(item.imdbId || "").trim().toLowerCase() !== idLow) continue;
      const itemPoster = cleanImgUrl(item.poster || item.parentPoster || "") || "";
      if (!showPoster && itemPoster) showPoster = itemPoster;
      if (!showTmdbId && item.tmdbId) showTmdbId = String(item.tmdbId);
      if (Array.isArray(item._episodes)) {
        for (const ep of item._episodes) {
          const s = Number(ep?.season || 0), n = Number(ep?.number || 0);
          if (!s || !n) continue;
          const k = `${s}:${n}`;
          const epNm = String(ep.name || "").trim();
          const epThumb = cleanImgUrl(ep.image?.medium || ep.image?.original || "") || itemPoster || showPoster;
          const prev = map.get(k);
          if (!prev || (!prev.thumb && epThumb) || (!prev.name && epNm)) {
            map.set(k, {
              name: epNm || prev?.name || "",
              thumb: epThumb || prev?.thumb || ""
            });
          }
        }
      }
    }
    if (showPoster) map.set("_showPoster", showPoster);
    if (showTmdbId) map.set("_tmdbId", showTmdbId);
    _writePersistedEpCache(idLow, map);
    return map;
  };
  window.__mrEnsureSeasonMeta = async function(imdbId, seasonNum, cb) {
    const idLow = String(imdbId || "").trim().toLowerCase();
    const sNum = Number(seasonNum || 0);
    if (!/^tt\d{6,10}$/.test(idLow) || !sNum) return;
    const key = `${idLow}:${sNum}`;
    if (_mrEpFetchDone.has(key)) {
      try { cb?.(window.__mrGetEpisodeMetaMap(idLow)); } catch {}
      return;
    }
    const existingMap = window.__mrGetEpisodeMetaMap(idLow);
    const tmdbId = existingMap.get("_tmdbId") || null;
    const p = Promise.resolve().then(async () => {
      try {
        const eps = await fetchIMDbSeasonEpisodes(idLow, sNum, null, tmdbId);
        if (Array.isArray(eps) && eps.length) {
          const targets = [state.activeDetailItem, ...(state.currentResults || [])].filter(it => it && String(it.imdbId || "").trim().toLowerCase() === idLow);
          for (const t of targets) {
            t._episodes = mergeEpisodes(t._episodes, eps);
          }
          const m2 = window.__mrGetEpisodeMetaMap(idLow);
          for (const ep of eps) {
            const s = Number(ep?.season || 0), n = Number(ep?.number || 0);
            if (!s || !n) continue;
            const k = `${s}:${n}`;
            const cur = m2.get(k) || {};
            m2.set(k, {
              name: String(ep.name || cur.name || "").trim(),
              thumb: cleanImgUrl(ep.image?.medium || ep.image?.original || "") || cur.thumb || m2.get("_showPoster") || ""
            });
          }
          _writePersistedEpCache(idLow, m2);
          return m2;
        }
      } catch {}
      return window.__mrGetEpisodeMetaMap(idLow);
    });
    _mrEpFetchDone.set(key, p);
    const finalMap = await p;
    try { cb?.(finalMap); } catch {}
  };

  window.__mrGetShowCardData = function(imdbId, seasonNum = null, episodeNum = null) {
    const idLow = String(imdbId || "").trim().toLowerCase();
    const searchPool = state.cachedLists && typeof state.cachedLists === "object"
      ? Object.values(state.cachedLists).flatMap(v => Array.isArray(v) ? v : [])
      : [];
    const candidates = [state.activeDetailItem, ...(state.currentResults || []), ...searchPool].filter(Boolean);
    let showItem = null;
    for (const it of candidates) {
      if (String(it.imdbId || "").trim().toLowerCase() === idLow) {
        if (!showItem || (Array.isArray(it._episodes) && it._episodes.length > (showItem._episodes?.length || 0))) showItem = it;
      }
    }
    const epMap = window.__mrGetEpisodeMetaMap(idLow);
    const s = Number(seasonNum || 0), n = Number(episodeNum || 0);
    const showName = showItem ? (showItem.parentShow || showItem.title || "") : "";
    const showPoster = cleanImgUrl(showItem?.poster || showItem?.parentPoster || "") || epMap.get("_showPoster") || (idLow ? `https://images.metahub.space/poster/medium/${idLow}/img` : "");
    const showType = showItem ? getMediaTypeLabel(showItem, true) : (s && n ? "series" : "movie");
    const isSeries = ["series", "anime"].includes(showType);
    const yr = showItem ? (showItem.parentYear || showItem.year || "") : "";
    const endYr = showItem?.endYear || "";
    const years = yr ? String(yr) + (isSeries && endYr && endYr !== yr ? " \u2013 " + endYr : isSeries && showItem?.statusObj?.key === "ongoing" ? " \u2013 " : "") : "";
    const typeLabel = showItem ? displayMediaType(showItem, true) : (s && n ? "Series" : "Movie");
    const showR = showItem ? bestRating(showItem) : null;
    let epName = "", epThumb = "", epDate = "", epRuntime = "", epR = null;
    if (s && n) {
      const epObj = Array.isArray(showItem?._episodes)
        ? showItem._episodes.find(e => Number(e?.season) === s && Number(e?.number) === n)
        : null;
      const cachedEp = epMap.get(`${s}:${n}`) || {};
      epName = String(epObj?.name || cachedEp.name || "").trim();
      epThumb = cleanImgUrl(epObj?.image?.medium || epObj?.image?.original || "") || cachedEp.thumb || showPoster;
      epDate = epObj?.airdate ? String(epObj.airdate) : "";
      epRuntime = epObj?.runtime ? formatRuntimeMinutes(epObj.runtime) : "";
      epR = epObj ? bestRating(epObj) : null;
    }
    return {
      showName,
      metaLine: [years, typeLabel].filter(Boolean).join(" · "),
      showPoster,
      showRating: showR ? imageRatingText(showR) : "",
      showRatingKind: showR?.kind || "",
      epName,
      epThumb,
      epMeta: [s && n ? `S${s} E${n}` : "", epDate, epRuntime].filter(Boolean).join(" · "),
      epRating: epR ? imageRatingText(epR) : "",
      epRatingKind: epR?.kind || ""
    };
  };

  function handleSheetMediaClick(e) {
    const sourceBtn = e.target.closest("[data-mr-sheet-source]");
    if (sourceBtn) {
      e.stopPropagation();
      try {
        const entry = JSON.parse(sourceBtn.dataset.mrSheetSource || "{}");
        window.openSourcePlayer?.(window.getSourcePlayerLinks(entry), { epEntry: entry, epMeta: entry, serverPref: { type: "embed", typeOccurrence: 0 } });
      } catch {}
      return true;
    }
    const playBtn = e.target.closest("[data-mr-sheet-play]");
    if (playBtn) {
      e.stopPropagation();
      try {
        const entry = JSON.parse(playBtn.dataset.mrSheetPlay || "{}");
        const info = window.classifyMediaEntry ? window.classifyMediaEntry(entry) : null;
        if (info && (info.allSources || []).length > 1 && window.openPlaySourcePicker) {
          window.openPlaySourcePicker(entry, entry);
        } else if (info && info.playMode === "embed-only") {
          window.openSourcePlayer?.(info.embedLinks, { epEntry: entry, epMeta: entry, serverPref: { type: "embed", typeOccurrence: 0 } });
        } else {
          window.MovieSheetSync?.directPlay?.(entry, entry);
        }
      } catch {}
      return true;
    }
    const dlBtn = e.target.closest("[data-mr-sheet-dl]");
    if (dlBtn) {
      e.stopPropagation();
      try {
        const entry = JSON.parse(dlBtn.dataset.mrSheetDl || "{}");
        window.MovieSheetSync?.directDownload?.(dlBtn, entry, entry);
      } catch {}
      return true;
    }
    return false;
  }

  async function enrichDetailFull(item, signal, targetSeason = null) {
    const rawLookup = (item.type === "episode" && item.parentShow) ? item.parentShow : item.title;
    const yrInTitle = String(rawLookup || "").match(/\(((?:19|20)\d{2})\)\s*$/);
    const lookupTitle = String(rawLookup || "").replace(/\s*\((?:19|20)\d{2}\)\s*$/g, "").trim() || rawLookup;
    if (lookupTitle && lookupTitle !== item.title && item.type !== "episode") item.title = lookupTitle;
    const lookupYear = ((item.type === "episode" && item.parentYear) ? item.parentYear : item.year) || (yrInTitle ? parseInt(yrInTitle[1], 10) : null);
    if (!item.imdbId && item.tmdbId) {
      const scPre = await withCap(fetchWorkerShowCredits(null, item.type, signal, item.tmdbId), 3200);
      if (scPre) applyEnrichmentToItem(item, scPre);
    }
    if (!item.imdbId && lookupTitle) {
      const cmType = (item.type === "series" || item.type === "anime" || item.type === "episode") ? "series" : "movie";
      const [cmH, imH, omH, tmH] = await withCap(Promise.allSettled([
        fetchCinemetaSearch(lookupTitle, cmType, signal),
        fetchIMDb(lookupYear ? `${lookupTitle} ${lookupYear}` : lookupTitle, signal, true),
        omdbEnabled ? fetchOMDb(lookupTitle, { year: lookupYear }, signal) : Promise.resolve([]),
        fetchWorkerTMDBSearch(lookupTitle, signal)
      ]), 3400) || [];
      const hits = [...(omH?.value || []), ...(tmH?.value || []), ...(cmH?.value || []), ...(imH?.value || [])];
      const nT = normStr(lookupTitle);
      const wantSeries = item.type === "series" || item.type === "anime" || item.type === "episode";
      const matchHit = (h) => {
        if (!item.typeUncertain && h.type) {
          const hSeries = h.type === "series" || h.type === "anime";
          if (wantSeries !== hSeries) return false;
        }
        return (stringSimilarity(nT, normStr(h.title)) >= 0.78 || tokenMatchScore(lookupTitle, h.title) >= 0.90) && (!lookupYear || !h.year || Math.abs(lookupYear - h.year) <= 2);
      };
      const candHits = hits.filter(h => h.imdbId && matchHit(h));
      candHits.sort((a, b) => {
        const sc = x => (x.rating ? 4 : 0) + (x.poster ? 2 : 0) + (lookupYear && x.year === lookupYear ? 3 : 0) + (x.cinemetaPos === 1 ? 2 : 0) + ((x.sources || []).includes("OMDb") ? 2 : 0) + (x.popularity ? Math.min(3, Math.round(x.popularity / 30)) : 0);
        return sc(b) - sc(a);
      });
      if (candHits[0]) {
        applyEnrichmentToItem(item, candHits[0]);
      } else {
        const tmdbHit = (tmH?.value || []).find(h => h.tmdbId && matchHit(h));
        if (tmdbHit) {
          applyEnrichmentToItem(item, tmdbHit);
          const scTmdb = await withCap(fetchWorkerShowCredits(null, tmdbHit.type || item.type, signal, tmdbHit.tmdbId), 3000);
          if (scTmdb) applyEnrichmentToItem(item, scTmdb);
        }
      }
    }
    const jobs = [];
    const effType = item.type === "episode" ? "series" : (item.type || "movie");
    const effTitle = (item.type === "episode" && item.parentShow) ? item.parentShow : item.title;
    const effYear = (item.type === "episode" && item.parentYear) ? item.parentYear : item.year;
    const notifyMedia = () => { try { item._onMediaProgress?.(item); } catch {} };
    if (item.imdbId) {
      // IMDb prioritized first; Worker multi-source credits (TMDB/TVMaze/Wikidata/IMDb fullcredits) + Cinemeta + TMDB-Pub run alongside
      jobs.push(fetchIMDbDetails(item.imdbId, signal, true).then(d => { applyEnrichmentToItem(item, d); notifyMedia(); }));
      jobs.push(fetchWorkerShowCredits(item.imdbId, effType, signal, item.tmdbId).then(d => { if (d) { applyEnrichmentToItem(item, d); notifyMedia(); } }));
      jobs.push(fetchCinemetaMeta(item.imdbId, effType, signal).then(d => { applyEnrichmentToItem(item, d); notifyMedia(); }));
      jobs.push(fetchTMDBAddonMeta(item.imdbId, effType, signal).then(d => { applyEnrichmentToItem(item, d); notifyMedia(); }));
      jobs.push(fetchWikidataCerts(item.imdbId, signal).then(d => applyEnrichmentToItem(item, d)));
    } else if (item.tmdbId) {
      jobs.push(fetchWorkerShowCredits(null, effType, signal, item.tmdbId).then(d => { if (d) { applyEnrichmentToItem(item, d); notifyMedia(); } }));
    }
    if (item.imdbId || effTitle) {
      jobs.push(fetchOlaMoviesMedia({ imdbId: item.imdbId, tmdbId: item.tmdbId, title: effTitle, year: effYear, type: effType }, signal).then(d => { if (d) { applyEnrichmentToItem(item, d); notifyMedia(); } }));
    }
    if (item.tvmazeId) jobs.push(fetchTVMazeFull(item.tvmazeId, signal).then(d => { applyEnrichmentToItem(item, d); notifyMedia(); }));
    else if ((effType === "series" || effType === "anime") && item.imdbId) {
      jobs.push(fetchJSON(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(item.imdbId)}`, signal, 2800)
        .then(tv => tv?.id ? fetchTVMazeFull(tv.id, signal).then(full => { applyEnrichmentToItem(item, full); notifyMedia(); }) : null)
        .catch(() => {}));
    }
    if (item.type === "anime" || item.type === "anime movie") {
      jobs.push(fetchAnimeExtraMedia(effTitle, effYear, signal).then(d => { if (d) { applyEnrichmentToItem(item, d); notifyMedia(); } }));
    }
    if (!item.imdbId) {
      jobs.push(fetchWikipediaShowInfo(effTitle, effYear, effType, signal, item).then(w => { if (w) applyEnrichmentToItem(item, w); }));
      if ((!item.age || !item.poster) && effType !== "episode") jobs.push(fetchItunesMetadataForItem({ ...item, title: effTitle, year: effYear, type: effType }, signal).then(d => { applyEnrichmentToItem(item, d); notifyMedia(); }));
    }
    if (omdbEnabled && item.imdbId) jobs.push(fetchOMDbById(item.imdbId, signal, true).then(d => { if (d) { applyEnrichmentToItem(item, d); notifyMedia(); } }));
    if ((!item.age || collectPosterScores(item, item.rating ? item.ratingSource : "").length < 2) && (item.imdbId || item.title) && !signal?.aborted) {
      jobs.push(fetchWorkerCerts(item, signal, 4200).then(wc => { if (wc) applyEnrichmentToItem(item, wc); }));
    }
    let jobsSettled = false;
    const allJobsDone = Promise.allSettled(jobs).then(() => { jobsSettled = true; });
    await withCap(allJobsDone, 3400);
    if (item.imdbId && (!item.age || !item.castDetailed?.length || !item.poster) && !signal?.aborted) {
      const p2 = [fetchWikipediaShowInfo(effTitle, effYear, effType, signal, item).then(w => { if (w) applyEnrichmentToItem(item, w); })];
      if (!item.age && effType !== "episode") p2.push(fetchItunesMetadataForItem({ ...item, title: effTitle, year: effYear, type: effType }, signal).then(d => { if (d) { applyEnrichmentToItem(item, d); notifyMedia(); } }));
      await withCap(Promise.allSettled(p2), 1800);
    }
    if ((!item.age || collectPosterScores(item, item.rating ? item.ratingSource : "").length < 2) && (item.imdbId || item.title) && !item._workerCertChecked && !signal?.aborted) {
      const wc = await withCap(fetchWorkerCerts(item, signal, 3800), 4000);
      if (wc) applyEnrichmentToItem(item, wc);
    }

    const rebuildMergedCast = () => {
      if (item.cast?.length) item.castDetailed = mergeCastDetailed(item.castDetailed, item.cast.map(name => ({ name, role: "", photo: null })));
      if (item.directors?.length) item.castDetailed = mergeCastDetailed(item.castDetailed, item.directors.map(name => ({ name, role: "Director", photo: null })));
      if (item.writers?.length) item.castDetailed = mergeCastDetailed(item.castDetailed, item.writers.map(name => ({ name, role: "Writer", photo: null })));
    };
    rebuildMergedCast();

    const f2 = [];
    let photoBgPromise = null;
    if (item.castDetailed?.length) {
      photoBgPromise = fillCastPhotosFromWikipedia(item.castDetailed, signal, item._onCastProgress || null);
      f2.push(photoBgPromise);
    }
    if (!item.tvmazeId && item.imdbId && (item.type === "series" || item.type === "anime") && effType !== "series" && effType !== "anime") {
      f2.push(fetchJSON(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(item.imdbId)}`, signal, 2400).then(tv => tv?.id ? fetchTVMazeFull(tv.id, signal).then(full => applyEnrichmentToItem(item, full)) : null).catch(() => {}));
    }
    if ((item.imdbId || item.tmdbId) && (item.type === "series" || item.type === "anime" || item.seasonsCount || item._episodes?.length)) {
      const sNum = targetSeason || item.matchedSeasonNum || item.seasonNum || (item._episodes?.length ? Math.min(...item._episodes.map(e => e.season)) : 1);
      f2.push(fetchIMDbSeasonEpisodes(item.imdbId, sNum, signal, item.tmdbId).then(eps => {
        if (eps.length) {
          item._episodes = mergeEpisodes(item._episodes, eps);
          const mergedSch = classifyEpisodeScheme(item._episodes);
          if (mergedSch.count > 0) {
            item.episodesCount = item.episodesCount ? Math.max(item.episodesCount, mergedSch.count) : mergedSch.count;
            item.seasonsCount = item.seasonsCount ? Math.max(item.seasonsCount, mergedSch.seasons) : mergedSch.seasons;
            if (item.seasonsCount > mergedSch.seasons * 1.4 + 4) item.seasonsCount = mergedSch.seasons;
          }
        }
      }));
    }
    if (f2.length) await withCap(Promise.allSettled(f2), 900);
    // Keep reference to any still-running cast/photo jobs so openDetail patches Cast & Crew live when they finish
    item._pendingCastContinuation = (!jobsSettled || photoBgPromise)
      ? Promise.allSettled([allJobsDone, photoBgPromise || Promise.resolve()]).then(async () => {
          if (signal?.aborted) return;
          rebuildMergedCast();
          if (item.castDetailed?.some(c => !c.photo)) {
            await fillCastPhotosFromWikipedia(item.castDetailed, signal, item._onCastProgress || null);
          }
          item._fullCastChecked = true;
        })
      : null;
    if (jobsSettled && !item.castDetailed?.some(c => !c.photo)) item._fullCastChecked = true;
    if (item.imdbId && !item.poster) mergePosterPools(item, { poster: `https://images.metahub.space/poster/medium/${item.imdbId}/img` });
    item.statusObj = normalizeShowStatus(item.statusRaw, item);
    item._infoReady = true;
    item._detailLoaded = true;
    return item;
  }

  // ---------- Portal State ----------
  const AUTO_NEXT_TRAILER_KEY = "mr_trailer_autonext_v1";
  const loadTrailerAutoNextPref = () => {
    try { return localStorage.getItem(AUTO_NEXT_TRAILER_KEY) !== "0"; } catch { return true; }
  };
  let searchReturnContext = null; // null | { type: "requests" } | { type: "detail", detailOpenedFromRequests: boolean }
  let detailOpenedFromRequests = false;
  const state = {
    mode: null, // 'home-search' | 'requests'
    searchMount: null,
    activeInput: null,
    activeClearBtn: null,
    activeController: null,
    enrichController: null,
    detailController: null,
    seasonController: null,
    trailerAutoNext: loadTrailerAutoNextPref(),
    searchId: 0,
    debounceTimer: 0,
    lastQuery: "",
    currentResults: [],
    resultsLimit: 0,
    activeSort: "best",
    activeFilter: "all",
    filterIndia: false,
    filterHindi: false,
    activeReqFilter: "all",
    adminNameFilter: "",
    reqLoading: false,
    reqSyncStatus: "idle", // 'synced' | 'offline' | 'error'
    reqSyncNote: "",
    activeDetailItem: null,
    activeDetailState: { season: null, epFilter: "", epSort: "asc", epLimit: 30, plotExpanded: false, trailerOpen: false, trailerIds: [], trailerIdx: 0 }
  };

  // ---------- SVG Icons ----------
  const ICON_SEARCH = `<svg class="mr-pill-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.2"/><polygon points="9.2,7.9 13.4,10.5 9.2,13.1" fill="currentColor" stroke="none"/><path d="m20 20-4.8-4.8"/></svg>`;
  const ICON_PLUS = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
  const ICON_LOCK = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
  const ICON_LIST = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6.5h9.5M9.5 12h9.5M9.5 17.5h9.5"/><circle cx="5.2" cy="6.5" r="1.25" fill="currentColor" stroke="none"/><circle cx="5.2" cy="12" r="1.25" fill="currentColor" stroke="none"/><circle cx="5.2" cy="17.5" r="1.25" fill="currentColor" stroke="none"/></svg>`;
  const ICON_CHECK = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M20 6 9 17l-5-5"/></svg>`;
  const ICON_TRASH = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2m-9 4v8m4-8v8m4-8v8M5 6l1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/></svg>`;
  const ICON_REFRESH = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`;

  const matchesTypeFilter = (item, f) => !f || f === "all" ? true : (f === "anime" ? (item.type === "anime" || item.type === "anime movie") : item.type === f);
  const getRawUserReqForUid = (uid) => {
    const admin = isAdminNow();
    const myKey = currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    return savedRequests.find(r => r.uid === uid && (admin || !r.requesterKey || r.requesterKey === myKey)) || null;
  };
  function getShowReqState(uid) {
    const rawReq = getRawUserReqForUid(uid);
    if (isAdminNow()) {
      return rawReq ? { state: "active", req: rawReq, unlockAt: 0, remainingMs: 0 } : { state: "none", req: null, unlockAt: 0, remainingMs: 0 };
    }
    if (rawReq && rawReq.status !== "disapproved") {
      return { state: "active", req: rawReq, unlockAt: 0, remainingMs: 0 };
    }
    const myKey = currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const storedUnlock = myKey ? Number(quotaCache?.cooldowns?.[myKey]?.[uid] || 0) : 0;
    const disAt = rawReq?.status === "disapproved" ? Number(rawReq.reviewedAt || rawReq.updatedAt || rawReq.createdAt || 0) : 0;
    const unlockAt = Math.max(storedUnlock, disAt > 0 ? disAt + QUOTA_WINDOW_MS : 0);
    if (!unlockAt) return { state: "none", req: rawReq, unlockAt: 0, remainingMs: 0 };
    const estNow = getAlignedClientNow();
    if (estNow < unlockAt) return { state: "cooldown", req: rawReq, unlockAt, remainingMs: unlockAt - estNow };
    return { state: "ready", req: rawReq, unlockAt, remainingMs: 0 };
  }
  const isRequested = (uid) => getShowReqState(uid).state === "active";
  const getUserReqForUid = (uid) => {
    const st = getShowReqState(uid);
    return st.state === "active" ? st.req : null;
  };
  function resolveActionBtnMeta(uid, itemForGate, opts = {}) {
    const st = getShowReqState(uid);
    if (st.state === "active") {
      return { state: "active", cls: "saved", icon: opts.savedTxt || ICON_CHECK, label: "Requested", req: st.req, reqState: st };
    }
    if (st.state === "cooldown") {
      return { state: "cooldown", cls: "cooldown", icon: "⏳", label: `Re-request in ${formatExactClockLeft(st.remainingMs)}`, req: st.req, reqState: st };
    }
    const unrelTarget = opts.unreleasedItem || itemForGate;
    const unrel = unrelTarget ? getUnreleasedInfo(unrelTarget) : { blocked: false };
    if (unrel.blocked) {
      return {
        state: "unreleased",
        cls: "locked is-unreleased",
        icon: opts.unreleasedTxt || "⏳",
        label: unrel.label || "Not yet released",
        req: st.req,
        reqState: st,
        unreleased: unrel
      };
    }
    const gate = itemForGate ? getAgeGateInfo(itemForGate) : { state: "allowed" };
    if (gate.state === "locked") return { state: "locked", cls: "locked", icon: ICON_LOCK, label: "Age restricted", req: st.req, reqState: st };
    const qSnap = !isAdminNow() ? getClientQuotaSnapshot() : null;
    if (qSnap?.blockedBy) {
      const iconTxt = gate.state === "force" ? (opts.forceTxt || "⚡") : (st.state === "ready" ? (opts.readyTxt || "↻") : (opts.defaultTxt || ICON_PLUS));
      return {
        state: "quota-locked",
        cls: gate.state === "force" ? "force quota-locked" : "quota-locked",
        icon: iconTxt,
        label: qSnap.blockedBy === "device" ? "Daily device credits exhausted" : "Daily account credits exhausted",
        req: st.req, reqState: st, quota: qSnap
      };
    }
    if (isBulkSeriesItem(itemForGate)) {
      return { state: "pick-episode", cls: "", icon: opts.defaultTxt || ICON_PLUS, label: "Choose episode (1 credit)", req: null, reqState: st };
    }
    if (gate.state === "force") return { state: "force", cls: "force", icon: opts.forceTxt || "⚡", label: "Force Request Now", req: st.req, reqState: st };
    if (st.state === "ready") return { state: "ready", cls: "", icon: opts.readyTxt || "↻", label: "Request Again", req: st.req, reqState: st };
    return { state: "allowed", cls: "", icon: opts.defaultTxt || ICON_PLUS, label: "Request Now", req: null, reqState: st };
  }
  function getDetailReqButtonState(item) {
    const stPre = item ? getShowReqState(item.uid) : { state: "none" };
    if (stPre.state !== "active") {
      const unrel = getUnreleasedInfo(item);
      if (unrel.blocked) {
        return {
          cls: "locked is-unreleased",
          text: unrel.btnText || "⏳ Upcoming",
          reqState: stPre,
          gate: { state: "allowed", text: "" },
          quota: null,
          unreleased: unrel
        };
      }
    }
    if (isBulkSeriesItem(item)) {
      const gate = getAgeGateInfo(item);
      if (gate.state === "locked") return { cls: "locked", text: `🔒 Locked (${gate.minAge}+)`, reqState: { state: "none" }, gate, quota: null };
      const qSnap = !isAdminNow() ? getClientQuotaSnapshot() : null;
      if (qSnap?.blockedBy) {
        const baseCls = gate.state === "force" ? "force" : "primary";
        return {
          cls: `${baseCls} is-quota-locked`,
          text: `Wait ${formatClockHMS(qSnap.retryAfterMs)}`,
          html: `Wait ${renderWatchHTML(qSnap.retryAfterMs, "data-mr-btn-watch", "is-btn")}`,
          reqState: { state: "none" }, gate, quota: qSnap
        };
      }
      if (gate.state === "force") return { cls: "force", text: "⚡ Force Episode (1 Credit)", reqState: { state: "none" }, gate, quota: null };
      return { cls: "primary", text: "+ Request Now", reqState: { state: "none" }, gate, quota: null };
    }
    const st = getShowReqState(item.uid);
    if (st.state === "active") {
      return { cls: "disapprove", text: "Remove Request", reqState: st, gate: { state: "allowed", text: "" }, quota: null };
    }
    if (st.state === "cooldown") {
      return {
        cls: "cooldown",
        text: `Re-request in ${formatClockHMS(st.remainingMs)}`,
        html: `Re-request in ${renderWatchHTML(st.remainingMs, "data-mr-cd-watch", "is-btn")}`,
        reqState: st, gate: { state: "allowed", text: "" }, quota: null
      };
    }
    const gate = getAgeGateInfo(item);
    if (gate.state === "locked") return { cls: "locked", text: `🔒 Locked (${gate.minAge}+)`, reqState: st, gate, quota: null };
    const qSnap = !isAdminNow() ? getClientQuotaSnapshot() : null;
    if (qSnap?.blockedBy) {
      const baseCls = gate.state === "force" ? "force" : "primary";
      return {
        cls: `${baseCls} is-quota-locked`,
        text: `Wait ${formatClockHMS(qSnap.retryAfterMs)}`,
        html: `Wait ${renderWatchHTML(qSnap.retryAfterMs, "data-mr-btn-watch", "is-btn")}`,
        reqState: st, gate, quota: qSnap
      };
    }
    if (gate.state === "force") return { cls: "force", text: "⚡ Force Request Now", reqState: st, gate, quota: null };
    if (st.state === "ready") return { cls: "primary", text: "↻ Request Again", reqState: st, gate, quota: null };
    return { cls: "primary", text: "+ Request Now", reqState: st, gate, quota: null };
  }
  function isSearchSuggestionAdultItem(item) {
    if (!item || typeof item !== 'object') return false;
    const title = String(item.title || ''), plot = String(item.plot || '');
    return item.isAdult === true
      || TRENDING_EXPLICIT_TITLE_RE.test(title)
      || (item.altTitle && TRENDING_EXPLICIT_TITLE_RE.test(String(item.altTitle)))
      || isExplicitMediaText(`${title} ${plot}`)
      || (Array.isArray(item.genres) && item.genres.some(g => TRENDING_EXPLICIT_GENRE_RE.test(String(g || '').trim())))
      || TRENDING_EXPLICIT_CERT_RE.test(String(item.age?.raw || item.certification || item.contentRating || '').trim());
  }
  function getVisibleResults(items) {
    const list = items.filter(it =>
      (isAdminNow() || !isRestrictedExplicitTitle(it))
      && matchesTypeFilter(it, state.activeFilter)
      && (!state.filterIndia || matchesIndiaFilter(it))
      && (!state.filterHindi || matchesHindiFilter(it))
    );
    if (state.activeSort === "trending") {
      list.sort((a, b) => (b._pop || 0) - (a._pop || 0) || (b._score || 0) - (a._score || 0));
    } else if (state.activeSort === "rating") {
      list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b._relTier || 0) - (a._relTier || 0) || (b._score || 0) - (a._score || 0));
    } else if (state.activeSort === "newest") {
      list.sort((a, b) => (b.year || 0) - (a.year || 0) || (b._score || 0) - (a._score || 0));
    } else if (state.activeSort === "series") {
      list.sort((a, b) => (((b.type === "series" || b.type === "episode" || b.type === "anime") ? 1 : 0) - ((a.type === "series" || a.type === "episode" || a.type === "anime") ? 1 : 0)) || (b._score || 0) - (a._score || 0));
    } else {
      // Default ("best"): closest match + most searched, trending, loved (rating), and most voted
      list.sort((a, b) =>
        ((b._relTier || 0) - (a._relTier || 0))
        || ((b._credTier || 0) - (a._credTier || 0))
        || ((b._score || 0) - (a._score || 0))
        || ((b._rel || 0) - (a._rel || 0))
      );
    }
    // Merge/enrichment can replace result objects after the poster has already failed or loaded.
    // Carry the rendered card's thumbnail state into those fresh objects before grouping.
    const domThumbStates = new Map();
    const resultRoot = sEl('[data-mr-results]');
    if (resultRoot) {
      resultRoot.querySelectorAll('.mr-card[data-mr-uid][data-mr-thumb-state]').forEach(card => {
        if (card.dataset.mrUid && card.dataset.mrThumbState) domThumbStates.set(card.dataset.mrUid, card.dataset.mrThumbState);
      });
    }
    const originalOrder = new Map(list.map((item, index) => [item, index]));
    const safetyTier = new Map();
    for (const item of list) {
      const domThumbState = domThumbStates.get(item.uid) || '';
      const thumbState = String(domThumbState || item._mrSuggestionThumbState || '');
      if (domThumbState) item._mrSuggestionThumbState = domThumbState;
      const hasThumbnail = thumbState === 'missing' ? false : (thumbState === 'loaded' ? true : Boolean(item._mrSuggestionThumbUrl
        || cleanImgUrl(item.poster)
        || (Array.isArray(item.posterPool) && item.posterPool.some(url => cleanImgUrl(url)))));
      const isBlurred = Boolean(getAdultBlurState(item).blur || isSearchSuggestionAdultItem(item));
      const tier = !hasThumbnail ? 2 : (isBlurred ? 1 : 0);
      safetyTier.set(item, tier);
    }
    list.sort((a, b) => (safetyTier.get(a) - safetyTier.get(b)) || (originalOrder.get(a) - originalOrder.get(b)));
    return list;
  }

  // ---------- Card Rendering ----------
  // Pack tiles in result order while keeping each tile at its natural height.
  let tileLoadRoot = null, tileScrollHost = null, tileLoadFrame = 0;
  let tileWindowObserver = null, tileWindowMargin = 0;
  const tileWindowNodes = new Set();
  // Off-screen tiles retain their grid space without retaining their images or content.
  function syncSearchTileWindow(root) {
    if (!root || typeof IntersectionObserver === 'undefined' || typeof ResizeObserver === 'undefined') return;
    const host = root.closest('.mr-scroll');
    if (!host) return;
    const margin = Math.round(Math.min(1200, Math.max(240, searchTileViewport(root).stride * 3)));
    if (!tileWindowObserver || tileWindowObserver._host !== host || tileWindowObserver._root !== root || tileWindowMargin !== margin) {
      tileWindowObserver?.disconnect();
      tileWindowNodes.clear();
      tileWindowMargin = margin;
      tileWindowObserver = new IntersectionObserver(entries => {
        if (tileLoadRoot !== root || !root.isConnected || !root.getClientRects().length) return;
        let byUid = null, changed = false, needsPosterLookup = false;
        const replaceNode = (oldNode, newNode) => {
          tileWindowObserver.unobserve(oldNode); tileWindowNodes.delete(oldNode);
          if (observedSearchTiles.delete(oldNode)) searchTileObserver?.unobserve(oldNode);
          dirtySearchTiles.delete(oldNode);
          oldNode.replaceWith(newNode);
          tileWindowNodes.add(newNode); tileWindowObserver.observe(newNode);
          if (newNode.classList.contains('mr-card')) {
            observedSearchTiles.add(newNode); dirtySearchTiles.add(newNode);
            searchTileObserver?.observe(newNode);
          }
        };
        for (const entry of entries) {
          const node = entry.target;
          if (node.parentElement !== root) continue;
          const placeholder = node.classList.contains('mr-tile-placeholder');
          if (entry.isIntersecting && placeholder) {
            if (!byUid) byUid = new Map(state.currentResults.map(item => [String(item.uid), item]));
            const item = byUid.get(node.dataset.mrUid);
            if (!item) continue;
            const temp = document.createElement('div');
            temp.innerHTML = buildCardHTML(item, !item._infoReady).trim();
            const card = temp.firstElementChild;
            if (!card) continue;
            card.style.gridRowEnd = node.style.gridRowEnd;
            replaceNode(node, card);
            if (!card.querySelector('.mr-poster img')) needsPosterLookup = true;
            changed = true;
          } else if (!entry.isIntersecting && !placeholder && node.classList.contains('mr-card')) {
            if (node.contains(document.activeElement)) continue;
            const span = Number((node.style.gridRowEnd.match(/\d+/) || [])[0]);
            if (!span) continue;
            const spacer = document.createElement('div');
            spacer.className = 'mr-tile-placeholder';
            spacer.dataset.mrUid = node.dataset.mrUid;
            spacer.setAttribute('aria-hidden', 'true');
            spacer.style.cssText = 'box-sizing:border-box;align-self:start;pointer-events:none;height:' + Math.max(1, span * 4 - 8) + 'px';
            spacer.style.gridRowEnd = node.style.gridRowEnd;
            replaceNode(node, spacer);
            changed = true;
          }
        }
        if (changed) {
          queueSearchTileLayout();
          if (needsPosterLookup) observeMissingSuggestionPosters(root, state.currentResults);
        }
      }, {root: host, rootMargin: margin + 'px 0px', threshold: 0});
      tileWindowObserver._host = host; tileWindowObserver._root = root;
    }
    for (const node of tileWindowNodes) {
      if (node.parentElement !== root) {
        tileWindowObserver.unobserve(node); tileWindowNodes.delete(node);
      }
    }
    for (const node of root.children) {
      if (tileWindowNodes.has(node)) continue;
      tileWindowNodes.add(node); tileWindowObserver.observe(node);
    }
  }
  function stopSearchTileLoading() {
    tileWindowObserver?.disconnect(); tileWindowObserver = null; tileWindowMargin = 0; tileWindowNodes.clear();
    searchTileObserver?.disconnect(); searchTileObserver = null; searchTileRoot = null;
    observedSearchTiles.clear(); dirtySearchTiles.clear();
    if (tileLoadFrame) cancelAnimationFrame(tileLoadFrame);
    if (searchTileFrame) cancelAnimationFrame(searchTileFrame);
    tileLoadFrame = searchTileFrame = 0;
    tileScrollHost?.removeEventListener('scroll', scheduleSearchTileLoad);
    window.removeEventListener('resize', scheduleSearchTileLoad);
    tileLoadRoot = tileScrollHost = null;
  }
  function searchTileViewport(root) {
    const host = root?.closest('.mr-scroll');
    const bottom = host ? Math.min(window.innerHeight, host.getBoundingClientRect().bottom) : window.innerHeight;
    const columns = root ? getComputedStyle(root).gridTemplateColumns.split(' ').filter(Boolean).length : 3;
    const cols = Math.max(3, columns || 3);
    const stride = Math.max(80, (root?.clientWidth || window.innerWidth) / cols * 1.5 + 75);
    return {host, bottom, cols, stride};
  }
  function getSearchTileLimit(root) {
    if (state.resultsLimit > 0) return state.resultsLimit;
    const {bottom, cols, stride} = searchTileViewport(root);
    const top = root?.getBoundingClientRect().top ?? 0;
    // Keep a few rows ready below the viewport for smooth scrolling.
    state.resultsLimit = cols * (Math.max(1, Math.ceil(Math.max(0, bottom - top) / stride)) + 3);
    return state.resultsLimit;
  }
  function scheduleSearchTileLoad() {
    if (tileLoadFrame) return;
    tileLoadFrame = requestAnimationFrame(() => {
      tileLoadFrame = 0;
      const root = tileLoadRoot;
      if (!root?.isConnected || !root.getClientRects().length || !state.currentResults.length) return;
      const {bottom, cols, stride} = searchTileViewport(root);
      const scrollRemaining = tileScrollHost && tileScrollHost !== window
        ? tileScrollHost.scrollHeight - tileScrollHost.scrollTop - tileScrollHost.clientHeight : Infinity;
      const remaining = Math.min(root.getBoundingClientRect().bottom - bottom, scrollRemaining);
      if (remaining > stride * 2) return;
      const all = getVisibleResults(state.currentResults);
      const count = root.children.length;
      if (count >= all.length) return;
      const rows = Math.min(3, Math.max(1, Math.ceil((stride * 3 - remaining) / stride)));
      const next = Math.min(all.length, count + rows * cols);
      state.resultsLimit = Math.max(state.resultsLimit, next);
      const frag = document.createDocumentFragment(), temp = document.createElement('div');
      for (const item of all.slice(count, next)) {
        temp.innerHTML = buildCardHTML(item, !item._infoReady).trim();
        if (temp.firstElementChild) frag.appendChild(temp.firstElementChild);
      }
      root.appendChild(frag);
      syncSearchTileLayout(root);
      observeMissingSuggestionPosters(root, all.slice(0, next));
    });
  }
  function setupSearchTileLoading(root) {
    if (!root) return;
    const host = root.closest('.mr-scroll') || window;
    if (tileLoadRoot !== root || tileScrollHost !== host) {
      tileScrollHost?.removeEventListener('scroll', scheduleSearchTileLoad);
      window.removeEventListener('resize', scheduleSearchTileLoad);
      tileLoadRoot = root; tileScrollHost = host;
      host.addEventListener('scroll', scheduleSearchTileLoad, {passive:true});
      window.addEventListener('resize', scheduleSearchTileLoad, {passive:true});
    }
  }
  let searchTileObserver = null, searchTileRoot = null, searchTileFrame = 0;
  const observedSearchTiles = new Set(), dirtySearchTiles = new Set();
  function syncSearchTileLayout(root) {
    setupSearchTileLoading(root);
    if (!root) return;
    if (typeof ResizeObserver === 'undefined') { scheduleSearchTileLoad(); return; }
    if (searchTileRoot !== root) {
      searchTileObserver?.disconnect();
      if (searchTileFrame) cancelAnimationFrame(searchTileFrame);
      searchTileFrame = 0; searchTileRoot = root;
      observedSearchTiles.clear(); dirtySearchTiles.clear();
      searchTileObserver = new ResizeObserver(entries => {
        for (const entry of entries) dirtySearchTiles.add(entry.target);
        queueSearchTileLayout();
      });
    }
    root.classList.add('is-packed');
    syncSearchTileWindow(root);
    for (const tile of observedSearchTiles) {
      if (tile.parentElement !== root) {
        searchTileObserver.unobserve(tile); observedSearchTiles.delete(tile); dirtySearchTiles.delete(tile);
      }
    }
    for (const tile of root.children) {
      if (tile.classList.contains('mr-tile-placeholder') || observedSearchTiles.has(tile)) continue;
      observedSearchTiles.add(tile); dirtySearchTiles.add(tile); searchTileObserver.observe(tile);
    }
    queueSearchTileLayout();
  }
  function queueSearchTileLayout() {
    if (searchTileFrame) return;
    searchTileFrame = requestAnimationFrame(() => {
      searchTileFrame = 0;
      if (!searchTileRoot?.isConnected) return;
      const spans = [];
      for (const tile of dirtySearchTiles) {
        if (tile.parentElement === searchTileRoot) spans.push([tile, Math.max(1, Math.ceil((tile.offsetHeight + 8) / 4))]);
      }
      dirtySearchTiles.clear();
      for (const [tile, span] of spans) {
        const value = 'span ' + span;
        if (tile.style.gridRowEnd !== value) tile.style.gridRowEnd = value;
      }
      scheduleSearchTileLoad();
    });
  }
  let searchSuggestionSafetyTimer = 0;
  function scheduleSearchSuggestionSafetyReorder() {
    if (searchSuggestionSafetyTimer) return;
    searchSuggestionSafetyTimer = window.setTimeout(() => {
      searchSuggestionSafetyTimer = 0;
      if (!state.searchMount || !state.currentResults?.length) return;
      reorderDOMCards(getVisibleResults(state.currentResults));
    }, 140);
  }
  function setSearchSuggestionThumbState(img, nextState) {
    const card = img?.closest?.('.mr-card');
    if (!card) return;
    const previous = card.dataset.mrThumbState || '';
    card.dataset.mrThumbState = nextState;
    const item = state.currentResults.find(result => result.uid === card.dataset.mrUid);
    if (item) item._mrSuggestionThumbState = nextState;
    if ((previous === 'missing') !== (nextState === 'missing')) scheduleSearchSuggestionSafetyReorder();
  }
  window.__movieSuggestionThumbLoad = (img) => setSearchSuggestionThumbState(img, 'loaded');
  window.__movieSuggestionThumbError = (img) => { setSearchSuggestionThumbState(img, 'missing'); const card = img.closest('.mr-card'); if (card) suggestionPosterObserver?.observe(card); };
  function getSearchSuggestionStatus(item) {
    const st = item.statusObj || normalizeShowStatus(item.statusRaw, item);
    const key = String(st?.key || '').toLowerCase();
    if (key === 'ongoing') return { key: 'ongoing', label: 'Ongoing' };
    if (key === 'ended' || key === 'cancelled') return { key: 'finished', label: 'Finished' };
    if (key === 'tbd') return { key: 'tbd', label: 'To Be Decided' };
    return null;
  }
  function formatSearchSuggestionYear(item, status) {
    const release = parseYearFromReleaseInfo(item.releaseInfo);
    const start = Number(item.year) || release.year || null;
    const end = Number(item.endYear) || release.endYear || null;
    if (!start) return '';
    const showLike = item.type === 'series' || item.type === 'anime' || item.type === 'episode';
    if (showLike && end && end !== start) return `${start} - ${end}`;
    if (showLike && status?.key === 'ongoing') return `${start} -`;
    return String(start);
  }
  function renderSearchSuggestionRating(item) {
    return posterRatingStripHTML(item, { compact: true });
  }
  function renderSearchSuggestionAge(item) {
    applyTitleCertificateFallback(item);
    const age = sanitizeAgeDisplay(item?.age);
    return age?.short ? `<span class="mr-suggestion-age-badge">${esc(age.short)}</span>` : '';
  }
  function renderSearchSuggestionTitle(title) {
    const text = String(title || '');
    if (isAdminNow() || !text) return esc(text);
    const pattern = new RegExp(`(?:${TRENDING_EXPLICIT_TITLE_RE.source})|(?:${TRENDING_EXPLICIT_TEXT_RE.source})`, 'gi');
    let html = '', last = 0, match;
    while ((match = pattern.exec(text))) {
      if (match.index > last) html += esc(text.slice(last, match.index));
      html += `<span class="mr-suggest-adult-word">${esc(match[0])}</span>`;
      last = pattern.lastIndex;
    }
    return html + esc(text.slice(last));
  }
  function buildCardBodyHTML(item) {
    const status = getSearchSuggestionStatus(item);
    const yearStr = formatSearchSuggestionYear(item, status);
    const rawRank = Number(item.trendingRank || (item.imdbId ? trendingRankMap.get(item.imdbId) : 0)) || 0;
    const isTrending = Boolean(item._isTrending || (rawRank > 0 && rawRank <= 60));
    const trendPrefix = isTrending
      ? `<span class="mr-suggest-trend-mark">${String.fromCodePoint(0x1F525)}${rawRank > 0 && rawRank <= 10 ? `${rawRank}` : ''}</span>`
      : '';
    const typeLabel = getTitleTypeLabel(item);
    const statusHtml = status
      ? `<span class="mr-suggest-status is-${status.key}" role="img" aria-label="${esc(status.label)}"><i aria-hidden="true"></i></span>`
      : '';
    return `
      ${statusHtml}
      <div class="mr-card-title">${trendPrefix}${renderSearchSuggestionTitle(item.title)}${yearStr ? ` <span class="mr-card-year">(${esc(yearStr)})</span>` : ''} ${typeLabel ? `<span class="mr-card-type-inline">${String.fromCodePoint(0x00B7)} ${esc(typeLabel)}</span>` : ""}</div>`;
  }
  const buildCardLoadingHTML = () => `<div class="mr-load-panel"><div class="mr-load-row"><span class="mr-spin"></span><span>Loading info...</span></div><div class="mr-skel w70"></div><div class="mr-skel w50"></div><div class="mr-skel w85"></div></div>`;
  function syncSearchSuggestionPosterBadges(card, item) {
    const poster = card?.querySelector('.mr-poster');
    if (!poster) return;
    const ageHtml = renderSearchSuggestionAge(item);
    const stripHtml = renderSearchSuggestionRating(item);
    const stripSig = stripHtml ? (stripHtml.match(/data-mr-strip-sig="([^"]*)"/)?.[1] || stripHtml) : "";
    const curAgeEl = poster.querySelector('.mr-suggestion-age-badge');
    const curStripEl = poster.querySelector('.mr-poster-score-strip');
    const ageSame = (curAgeEl ? curAgeEl.outerHTML : "") === ageHtml;
    const stripSame = Boolean(curStripEl) === Boolean(stripHtml) && (curStripEl ? (curStripEl.dataset.mrStripSig || "") : "") === stripSig;
    if (ageSame && stripSame) return;
    if (!ageSame) {
      poster.querySelectorAll('.mr-suggestion-age-badge').forEach(node => node.remove());
      if (ageHtml) poster.insertAdjacentHTML('beforeend', ageHtml);
    }
    if (!stripSame) {
      poster.querySelectorAll('.mr-suggestion-rating, .mr-poster-rating, .mr-image-rating, .mr-poster-score-strip').forEach(node => node.remove());
      if (stripHtml) poster.insertAdjacentHTML('beforeend', stripHtml);
    }
  }
  function pickSearchSuggestionThumbnail(item) {
    if (!item) return { url: "" };
    const portraitPool = collectDistinctPosters([...(Array.isArray(item.posterPool) ? item.posterPool : []), item.poster], 240, false);
    const cachedUrl = String(item._mrSuggestionThumbUrl || "");
    if (cachedUrl && portraitPool.includes(cachedUrl)) return { url: cachedUrl };
    const url = portraitPool[0] || "";
    item._mrSuggestionThumbUrl = url;
    return { url };
  }
  function buildCardHTML(item, forceLoading = false) {
    const showLoad = forceLoading || !item._infoReady;
    const thumb = pickSearchSuggestionThumbnail(item);
    const hasImageCandidate = Boolean(thumb.url || (item.imdbId && /^tt\d{6,10}$/i.test(item.imdbId)));
    if (item._mrSuggestionThumbState !== 'loaded' && item._mrSuggestionThumbState !== 'missing') {
      item._mrSuggestionThumbState = hasImageCandidate ? 'pending' : 'missing';
    }
    return `<article class="mr-card ${item.isExactEpisodeHit ? "is-ep-hit" : ""}" data-mr-uid="${esc(item.uid)}" data-mr-thumb-state="${item._mrSuggestionThumbState}">
      <div class="mr-poster">
        ${renderPosterInner([thumb.url, ...(item.posterPool || []), item.poster].filter(Boolean), item.title, item.year || item.type, 240, item.imdbId, item, { preserveOrder: true, searchSuggestion: true })}
        ${renderSearchSuggestionAge(item)}${renderSearchSuggestionRating(item)}
      </div>
      <div class="mr-card-body" data-mr-body>${showLoad ? buildCardLoadingHTML() : buildCardBodyHTML(item)}</div>
    </article>`;
  }
  // ---------- Unified Top Search Pill & Search Panel Rendering ----------
  function buildSearchPillMarkup(opts = {}) {
    const inpAttr = opts.inputAttr ? ` ${opts.inputAttr}` : " data-mr-search";
    const clrAttr = opts.clearAttr ? ` ${opts.clearAttr}` : " data-mr-search-clear";
    const goAttr = opts.goAttr ? ` ${opts.goAttr}` : " data-mr-search-go";
    const ph = opts.placeholder || "Search movie, series, anime...";
    return `<div class="mr-pill-search-wrap">${ICON_SEARCH}<input type="search" class="mr-pill-input"${inpAttr} placeholder="${esc(ph)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" /><button type="button" class="mr-pill-clear"${clrAttr} aria-label="Clear">×</button><button type="button" class="mr-pill-go"${goAttr}>Go</button></div>`;
  }
  function buildSearchPanelMarkup(includeQuota = false) {
    const qHtml = (includeQuota && !isAdminNow()) ? buildQuotaSummaryHTML(getClientQuotaSnapshot(), true) : "";
    return `
      <div class="mr-panel-root" data-mr-search-panel>
        <div class="mr-progress" data-mr-progress></div>
        <div class="mr-scroll" data-mr-scroll>
          ${includeQuota ? `<div data-mr-quota-search style="${qHtml ? "" : "display:none;"}">${qHtml}</div>` : ""}
          <div class="mr-parsed-bar" data-mr-parsed></div>
          <div class="mr-spell-box" data-mr-spell><span>Did you mean:</span><div class="mr-chip-wrap" data-mr-spell-pills></div></div>
          <div class="mr-controls-row hidden" data-mr-controls>
            <div class="mr-chip-strip" data-mr-sortbar>
              <button type="button" class="mr-pill-btn ${state.activeSort === "trending" ? "active" : ""}" data-mr-sort="trending">🔥 Trending</button>
              <button type="button" class="mr-pill-btn ${state.activeSort === "rating" ? "active" : ""}" data-mr-sort="rating">★ Rating</button>
              <button type="button" class="mr-pill-btn ${state.filterIndia ? "active" : ""}" data-mr-toggle-attr="india">🇮🇳 India</button>
              <button type="button" class="mr-pill-btn ${state.filterHindi ? "active" : ""}" data-mr-toggle-attr="hindi">Hindi</button>
              <button type="button" class="mr-pill-btn ${state.activeSort === "newest" ? "active" : ""}" data-mr-sort="newest">Newest</button>
              <button type="button" class="mr-pill-btn ${state.activeSort === "series" ? "active" : ""}" data-mr-sort="series">Series</button>
              <button type="button" class="mr-pill-btn ${state.activeFilter === "all" ? "active" : ""}" data-mr-filter="all">All</button>
              <button type="button" class="mr-pill-btn ${state.activeFilter === "movie" ? "active" : ""}" data-mr-filter="movie">Movies</button>
              <button type="button" class="mr-pill-btn ${state.activeFilter === "series" ? "active" : ""}" data-mr-filter="series">Series</button>
              <button type="button" class="mr-pill-btn ${state.activeFilter === "anime" ? "active" : ""}" data-mr-filter="anime">Anime</button>
            </div>
            <div class="mr-meta-bar"><span data-mr-count></span><span data-mr-latency></span></div>
          </div>
          <div class="mr-center-box hidden" data-mr-init-load><span class="mr-spin lg"></span><div class="mr-center-title">Searching sources...</div><div class="mr-center-desc">Best match aur rating order load ho rahe hain</div></div>
          <div data-mr-home></div>
          <div class="mr-results" data-mr-results></div>
        </div>
      </div>`;
  }
  const sEl = (sel) => state.searchMount?.querySelector(sel) || null;

  function renderTrendStripCards(items) {
    return items.map((it, idx) => {
      const rank = it.displayRank || idx + 1;
      const rankCls = rank === 1 ? " is-r1" : (rank === 2 ? " is-r2" : (rank === 3 ? " is-r3" : ""));
      return `
      <div class="mr-trend-card" data-mr-trend="${esc(it.uid)}">
        <div class="mr-trend-poster">
          <span class="mr-trend-rank${rankCls}">#${rank}</span>
          ${renderPosterInner(it.posterPool || it.poster, it.title, it.year || "", 220, it.imdbId, it)}
          ${posterRatingStripHTML(it, { compact: true })}
        </div>
        <div class="mr-trend-title">${esc(it.title)}</div>
        <div class="mr-trend-sub">${esc([it.year, getTitleTypeLabel(it)].filter(Boolean).join(" · "))}</div>
      </div>`;
    }).join("");
  }
  // ---------- Reusable Circular Cast & Crew Strip + Lightweight Hydrator ----------
  function collectCircleCastCrew(item, limit = 10) {
    if (!item) return [];
    const seen = new Set();
    const out = [];
    const pushPerson = (name, role, photo) => {
      const cleanN = String(name || "").trim();
      if (!cleanN) return;
      const k = normStr(cleanN);
      if (!k || seen.has(k)) {
        const ex = out.find(x => normStr(x.name) === k);
        if (ex) {
          if (!ex.photo && isValidImgUrl(photo)) ex.photo = cleanImgUrl(photo);
          if (!ex.role && role) ex.role = role;
        }
        return;
      }
      seen.add(k);
      out.push({ name: cleanN, role: String(role || "").trim(), photo: isValidImgUrl(photo) ? cleanImgUrl(photo) : null });
    };
    const cd = Array.isArray(item.castDetailed) ? item.castDetailed : [];
    for (const c of cd) {
      if (out.length >= limit) break;
      pushPerson(c?.name, c?.role || "Cast", c?.photo);
    }
    for (const n of (Array.isArray(item.cast) ? item.cast : [])) {
      if (out.length >= limit) break;
      pushPerson(n, "Cast", null);
    }
    for (const d of (Array.isArray(item.directors) ? item.directors : [])) {
      if (out.length >= limit) break;
      pushPerson(d, "Director", null);
    }
    for (const w of (Array.isArray(item.writers) ? item.writers : [])) {
      if (out.length >= limit) break;
      pushPerson(w, "Writer", null);
    }
    return out.slice(0, limit);
  }
  function buildCircleCastStripHTML(item, limit = 10, extraCls = "") {
    const people = collectCircleCastCrew(item, limit);
    if (!people.length) return "";
    return `<div class="mr-cc-strip${extraCls ? ` ${extraCls}` : ""}">${people.map(c => {
      const ini = (c.name || "?").split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase();
      const roleTxt = c.role || "Cast";
      return `<button type="button" class="mr-cc-item" data-mr-cc-person="${esc(c.name)}" title="${esc(`${c.name} — ${roleTxt}`)}">
        <span class="mr-cc-avatar">
          <span class="mr-cc-init">${esc(ini)}</span>
          ${c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()" />` : ""}
        </span>
        <span class="mr-cc-name">${esc(c.name)}</span>
        <span class="mr-cc-role">${esc(roleTxt)}</span>
      </button>`;
    }).join("")}</div>`;
  }
  const inFlightCastHydrate = new Map();
  async function hydrateItemCircleCast(item, onUpdate, signal = null) {
    if (!item || !navigator.onLine) return item;
    const isEp = item.type === "episode";
    const baseTitle = (isEp && item.parentShow) ? item.parentShow : item.title;
    const lookupType = isEp ? "series" : (item.type || "movie");
    const cKey = isEp ? `cc_epgrp_${item.imdbId || normStr(baseTitle)}` : `cc_${item.uid || item.imdbId || normStr(baseTitle)}`;
    if (enrichCache.has(cKey)) {
      applyEnrichmentToItem(item, enrichCache.get(cKey));
      item._ccHydrated = true;
      onUpdate?.(item);
      return item;
    }
    if (item._ccHydrated) return item;
    if (inFlightCastHydrate.has(cKey)) {
      await inFlightCastHydrate.get(cKey);
      if (enrichCache.has(cKey)) {
        applyEnrichmentToItem(item, enrichCache.get(cKey));
        item._ccHydrated = true;
        onUpdate?.(item);
      }
      return item;
    }
    const workPromise = (async () => {
    try {
      let imdbId = item.imdbId && /^tt\d+/i.test(item.imdbId) ? item.imdbId : "";
      const jobs = [];
      if (!imdbId && baseTitle) {
        const sr = await withCap(fetchIMDb(baseTitle, signal, false), 2200).catch(() => []);
        const best = (sr || []).find(x => x.imdbId && normStr(x.title) === normStr(baseTitle)) || sr?.[0];
        if (best) {
          applyEnrichmentToItem(item, best);
          imdbId = item.imdbId || "";
        }
      }
      if (imdbId) {
        jobs.push(fetchIMDbDetails(imdbId, signal, true).then(d => { if (d) applyEnrichmentToItem(item, d); }));
        jobs.push(fetchTMDBAddonMeta(imdbId, lookupType, signal).then(d => { if (d) applyEnrichmentToItem(item, d); }));
        jobs.push(fetchCinemetaMeta(imdbId, lookupType, signal).then(d => { if (d) applyEnrichmentToItem(item, d); }));
      }
      if (item.tvmazeId) {
        jobs.push(fetchTVMazeFull(item.tvmazeId, signal).then(d => { if (d) applyEnrichmentToItem(item, d); }));
      }
      if (omdbEnabled && imdbId) {
        jobs.push(fetchOMDbById(imdbId, signal, false).then(d => { if (d) applyEnrichmentToItem(item, d); }));
      }
      if (jobs.length) await withCap(Promise.allSettled(jobs), 3800);
      // ALWAYS merge item.cast BEFORE adding directors/writers so ALL actors + crew get photos via fillCastPhotosFromWikipedia!
      const castFirst = Array.isArray(item.cast) ? item.cast.slice(0, 10).map(name => ({ name, role: "Cast", photo: null })) : [];
      const dirWriteCands = [
        ...(Array.isArray(item.directors) ? item.directors.slice(0, 2).map(name => ({ name, role: "Director", photo: null })) : []),
        ...(Array.isArray(item.writers) ? item.writers.slice(0, 2).map(name => ({ name, role: "Writer", photo: null })) : [])
      ];
      item.castDetailed = mergeCastDetailed(item.castDetailed || [], [...castFirst, ...dirWriteCands]);
      if (item.castDetailed?.length) {
        await withCap(fillCastPhotosFromWikipedia(item.castDetailed, signal), 3200);
        // Re-sort so lead cast with photos stay cleanly ordered before crew
        item.castDetailed = mergeCastDetailed(item.castDetailed, []);
      }
      item._ccHydrated = true;
      enrichCache.set(cKey, {
        imdbId: item.imdbId || null,
        cast: item.cast || [],
        castDetailed: item.castDetailed || [],
        directors: item.directors || [],
        writers: item.writers || [],
        genres: item.genres || [],
        runtime: item.runtime || null
      });
      onUpdate?.(item);
    } catch {}
    })();
    inFlightCastHydrate.set(cKey, workPromise);
    try { await workPromise; } finally { inFlightCastHydrate.delete(cKey); }
    return item;
  }

  function renderSearchHome() {
    const home = sEl("[data-mr-home]"); if (!home) return;
    const spot = trendingFeed.india[0] || trendingFeed.world[0] || null;
    const spotSourceLabel = trendingFeed.india.length ? "#1 TRENDING IN INDIA" : "#1 TRENDING IN WORLD";

    const spotHtml = spot ? `
      <div class="mr-spot-card" data-mr-trend="${esc(spot.uid)}">
        <div class="mr-spot-main">
          <div class="mr-spot-poster" data-mr-spot-poster="${esc(spot.uid)}">${renderPosterInner(spot.posterPool || spot.poster, spot.title, spot.year || "", 240, spot.imdbId, spot)}${posterRatingStripHTML(spot, { excludeSource: spot.rating ? spot.ratingSource : "", compact: true })}</div>
          <div class="mr-spot-info">
            <div class="mr-spot-eyebrow"><span class="mr-tricolor-bar" aria-hidden="true"></span><span>${spotSourceLabel}</span></div>
            <div class="mr-spot-title">${esc(spot.title)}</div>
            <div class="mr-spot-meta">
              <span data-mr-spot-rate>${spot.rating ? `${renderProviderBrand(spot.ratingSource)}${renderProviderScore(spot.rating, spot.ratingSource)}${renderProviderVotes(spot.ratingVotes)}` : ""}</span>
              <span>${esc([spot.year, getTitleTypeLabel(spot)].filter(Boolean).join(" · "))}</span>
            </div>
            <span class="mr-spot-cta">View Details &amp; Trailer →</span>
          </div>
        </div>

      </div>` : "";
    const indiaHeading = "Trending in India";
    const indiaHtml = trendingFeed.india.length
      ? `<div class="mr-section">
          <div class="mr-ed-head" style="margin-bottom:7px;">
            <span class="mr-ed-title">${esc(indiaHeading)}</span>
            
          </div>
          <div class="mr-trend-strip">${renderTrendStripCards(trendingFeed.india)}</div>
        </div>`
      : (trendingFeed.loading
        ? `<div class="mr-section"><div class="mr-ed-head"><span class="mr-ed-title">${esc(indiaHeading)}</span><span class="mr-ed-meta">Loading...</span></div><div class="mr-trend-empty"><span class="mr-spin" style="width:12px;height:12px;flex-basis:12px;"></span><span>Trending list load ho rahi hai...</span></div></div>`
        : (trendingFeed.indiaFailed
          ? `<div class="mr-section"><div class="mr-ed-head"><span class="mr-ed-title">${esc(indiaHeading)}</span><button type="button" class="mr-link-btn" data-mr-retry-india>Retry</button></div><div class="mr-trend-empty"><span>India trending abhi load nahi hua.</span></div></div>`
          : ""));
    const worldHeading = "Trending in World";
    const worldHtml = trendingFeed.world.length
      ? `<div class="mr-section">
          <div class="mr-ed-head" style="margin-bottom:7px;">
            <span class="mr-ed-title">${esc(worldHeading)}</span>
            
          </div>
          <div class="mr-trend-strip">${renderTrendStripCards(trendingFeed.world)}</div>
        </div>`
      : "";
    const recentHtml = recentSearches.length ? `<div class="mr-section">
      <div class="mr-ed-head" style="margin-bottom:6px;"><span class="mr-ed-title">Recent Searches</span><button type="button" class="mr-link-btn danger" data-mr-clear-recent>Clear</button></div>
      <div class="mr-chip-wrap">${recentSearches.map(r => `<button type="button" class="mr-quick-chip" data-mr-quick="${esc(r)}">↺ ${esc(r)}</button>`).join("")}</div>
    </div>` : "";
    home.innerHTML = (spotHtml || indiaHtml || worldHtml || recentHtml)
      ? `${spotHtml}${indiaHtml}${worldHtml}${recentHtml}`
      : `<div class="mr-empty-hero"><div class="mr-empty-ico">${ICON_SEARCH}</div><div class="mr-center-title">Discover Movies &amp; Shows</div><div class="mr-center-desc">Sirf 1 letter type karein — posters, ratings, trailer aur episodes turant khul jayenge!</div></div>`;
    home.classList.remove("hidden");
    if (spot && spot.imdbId && navigator.onLine && collectPosterScores(spot, spot.rating ? spot.ratingSource : "").length < 2) {
      const spotUid = spot.uid;
      const onSpotHydrated = (d) => {
        if (!d || !home.isConnected) return;
        applyEnrichmentToItem(spot, d);
        const box = home.querySelector(`[data-mr-spot-poster="${cssEsc(spotUid)}"]`);
        if (!box) return;
        const rSlot = home.querySelector("[data-mr-spot-rate]");
        if (rSlot && spot.rating) {
          rSlot.innerHTML = `${renderProviderBrand(spot.ratingSource)}${renderProviderScore(spot.rating, spot.ratingSource)}${renderProviderVotes(spot.ratingVotes)}`;
        }
        updatePosterContainerStrip(box, spot, { excludeSource: spot.rating ? spot.ratingSource : "", compact: true });
      };
      fetchWikidataCerts(spot.imdbId, null, 3400).then(onSpotHydrated).catch(() => {});
      if (omdbEnabled && !enrichCache.has(`omdb_i_${spot.imdbId}`)) {
        fetchOMDbById(spot.imdbId, null, false).then(onSpotHydrated).catch(() => {});
      }
      if (!spot._workerCertChecked) {
        fetchWorkerCerts(spot, null, 3600).then(onSpotHydrated).catch(() => {});
      }
    }
  }
  function renderParsedChips(p) {
    const bar = sEl("[data-mr-parsed]"); if (!bar) return;
    const chips = [];
    if (p.imdbId) chips.push(`IMDb: ${p.imdbId}`);
    if (p.year) chips.push(`Year: ${p.year}`);
    if (p.season !== null) chips.push(`S${p.season}`);
    if (p.episode !== null) chips.push(`Ep ${p.episode}`);
    bar.innerHTML = chips.map(c => `<span class="mr-parsed-chip">${esc(c)}</span>`).join("");
    bar.classList.toggle("visible", chips.length > 0);
  }
  function renderSpellBox(suggestions) {
    const box = sEl("[data-mr-spell]"), pills = sEl("[data-mr-spell-pills]");
    if (!box || !pills) return;
    if (!suggestions.length) { box.classList.remove("visible"); pills.innerHTML = ""; return; }
    pills.innerHTML = suggestions.map(s => {
      const metaStr = formatLangCountryMeta(s);
      const fillTxt = s.year ? `${s.title} ${s.year}` : s.title;
      return `<button type="button" class="mr-spell-pill" data-mr-fill="${esc(fillTxt)}"><span>${esc(s.title)}</span>${metaStr ? `<span class="mr-spell-meta">(${esc(metaStr)})</span>` : ""}</button>`;
    }).join("");
    box.classList.add("visible");
  }
  function reorderDOMCards(items) {
    const listEl = sEl("[data-mr-results]"); if (!listEl) return;
    const cap = getSearchTileLimit(sEl("[data-mr-results]"));
    const vis = items.slice(0, cap);
    const map = new Map();
    Array.from(listEl.children).forEach(el => { const u = el.getAttribute("data-mr-uid"); if (u) map.set(u, el); });
    const frag = document.createDocumentFragment(), temp = document.createElement("div");
    for (const it of vis) {
      const prev = map.get(it.uid);
      if (prev) {
        if (prev.classList.contains('mr-tile-placeholder')) { frag.appendChild(prev); continue; }
        if (prev.dataset.mrThumbState) it._mrSuggestionThumbState = prev.dataset.mrThumbState;
        syncSearchSuggestionPosterBadges(prev, it);
        if (it._infoReady && prev.querySelector(".mr-load-panel")) {
          const b = prev.querySelector("[data-mr-body]");
          if (b) b.innerHTML = buildCardBodyHTML(it);
        }
        frag.appendChild(prev);
      }
      else { temp.innerHTML = buildCardHTML(it, !it._infoReady).trim(); if (temp.firstElementChild) frag.appendChild(temp.firstElementChild); }
    }
    listEl.innerHTML = "";
    listEl.appendChild(frag);
    syncSearchTileLayout(listEl);
  }
  // ---------- Person Profile Removed (Direct Results) ----------
  function revealCardBodyInPlace(item) {
    const listEl = sEl("[data-mr-results]"); if (!listEl) return;
    const card = listEl.querySelector(`.mr-card[data-mr-uid="${cssEsc(item.uid)}"]`);
    if (!card) return;
    const body = card.querySelector("[data-mr-body]");
    syncSearchSuggestionPosterBadges(card, item);
    if (!isAdminNow() && isRestrictedExplicitTitle(item)) { card.remove(); return; }
    if (body) body.innerHTML = buildCardBodyHTML(item);
    const poster = card.querySelector(".mr-poster");
    if (poster) {
      const ad = getAdultBlurState(item);
      const thumb = pickSearchSuggestionThumbnail(item);
      const pIm = poster.querySelector("img:not(.mr-rot-standby)");
      poster.classList.toggle("is-landscape", Boolean(thumb.isLandscape && !poster.classList.contains("wide")));
      if (pIm) {
        pIm.classList.toggle("mr-adult-blur", ad.blur);
        if (thumb.url && cleanImgUrl(pIm.getAttribute("src") || "") !== thumb.url) pIm.src = moderatedArtwork(thumb.url);
        pIm.removeAttribute("data-mr-rot-pool");
      }
    }
  }
  let suggestionPosterObserver = null;
  const posterPending = new Set();
  let posterJobs = 0;
  function observeMissingSuggestionPosters(root, items) {
    suggestionPosterObserver?.disconnect();
    if (!navigator.onLine || typeof IntersectionObserver === "undefined") return;
    const byUid = new Map(items.map(it => [it.uid, it]));
    suggestionPosterObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || posterJobs >= 2) continue;
        const card = entry.target;
        const item = byUid.get(card.dataset.mrUid);
        suggestionPosterObserver.unobserve(card);
        if (!item || item._posterLookupDone || posterPending.has(item.uid)) continue;
        item._posterLookupDone = true;
        posterPending.add(item.uid);
        posterJobs++;
        fetchOlaMoviesMedia(item, null, 4500).then(data => {
          if (!data || !card.isConnected) return;
          applyEnrichmentToItem(item, data);
          const urls = collectDistinctPosters([...(item.posterPool || []), item.poster], 240, false);
          const poster = card.querySelector(".mr-poster");
          if (urls.length && poster) {
            poster.querySelectorAll("img, .mr-poster-fb").forEach(el => el.remove());
            poster.insertAdjacentHTML("afterbegin", renderPosterInner(urls, item.title, item.year || item.type, 240, item.imdbId, item, {preserveOrder:true, searchSuggestion:true}));
          }
        }).catch(() => {}).finally(() => {
          posterJobs--;
          posterPending.delete(item.uid);
          // Reobserve visible cards skipped while both slots were busy.
          root.querySelectorAll('.mr-card[data-mr-thumb-state="missing"]').forEach(el => {
            if (!byUid.get(el.dataset.mrUid)?._posterLookupDone) suggestionPosterObserver?.observe(el);
          });
        });
      }
    }, {rootMargin:"100px"});
    root.querySelectorAll('.mr-card').forEach(card => {
      if (!card.querySelector(".mr-poster img")) suggestionPosterObserver.observe(card);
    });
  }
  function renderResultsList(items, ms, loadingMode = false) {
    const home = sEl("[data-mr-home]"), listEl = sEl("[data-mr-results]"), controls = sEl("[data-mr-controls]"), cnt = sEl("[data-mr-count]"), lat = sEl("[data-mr-latency]");
    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = "";
      const hasAttrFilter = Boolean(state.filterIndia || state.filterHindi || (state.activeFilter && state.activeFilter !== "all"));
      if (state.currentResults.length && hasAttrFilter && home) {
        controls?.classList.remove("hidden");
        const activeLabels = [
          state.filterIndia ? "India" : "",
          state.filterHindi ? "Hindi" : "",
          state.activeFilter !== "all" ? state.activeFilter : ""
        ].filter(Boolean).join(" · ");
        if (cnt) cnt.textContent = `0 ${activeLabels} matches`;
        home.innerHTML = `<div class="mr-center-box"><div class="mr-center-title">Is filter (${esc(activeLabels)}) mein koi match nahi</div><div class="mr-center-desc">Filter chips off karein ya "All" tap karein sabhi results dekhne ke liye.</div></div>`;
        home.classList.remove("hidden");
      }
      return;
    }
    home?.classList.add("hidden");
    controls?.classList.remove("hidden");
    if (cnt) cnt.textContent = loadingMode ? `Loading ${items.length} matches...` : `${items.length} result${items.length > 1 ? "s" : ""}`;
    if (lat) lat.textContent = ms ? `${(ms / 1000).toFixed(1)}s` : "";
    const cap = getSearchTileLimit(sEl("[data-mr-results]"));
    const vis = items.slice(0, cap);
    listEl.innerHTML = vis.map(it => buildCardHTML(it, loadingMode && !it._infoReady)).join("");
    syncSearchTileLayout(listEl);
    observeMissingSuggestionPosters(listEl, vis);
    if (listEl.querySelector("img[data-mr-rot-pool]")) ensureGlobalPosterTicker();
  }
  function resetSearchUI() {
    stopSearchTileLoading();
    if (state.activeController) state.activeController.abort();
    if (state.enrichController) state.enrichController.abort();
    state.searchId++;
    sEl("[data-mr-progress]")?.classList.remove("active");
    sEl("[data-mr-init-load]")?.classList.add("hidden");
    sEl("[data-mr-parsed]")?.classList.remove("visible");
    sEl("[data-mr-spell]")?.classList.remove("visible");
    sEl("[data-mr-controls]")?.classList.add("hidden");
    const r = sEl("[data-mr-results]"); if (r) r.innerHTML = "";
    state.lastQuery = "";
    state.currentResults = [];
    renderSearchHome();
  }
  function saveRecentSearch(q) {
    const clean = q.trim(); if (clean.length < 3) return;
    recentSearches = [clean, ...recentSearches.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(recentSearches)); } catch {}
  }

  async function runSearch(rawQuery, isManual = false) {
    if (!state.searchMount) return;
    const q = String(rawQuery || "").trim();
    if (!q) { resetSearchUI(); return; }
    const parsed = parseSmartQuery(q);
    renderParsedChips(parsed);
    if (!isManual && !parsed.imdbId && parsed.baseTitle.length < 1) return;
    if (parsed.baseTitle.length < 1 && !parsed.imdbId) return;

    if (state.activeController) state.activeController.abort();
    if (state.enrichController) state.enrichController.abort();
    state.activeController = new AbortController();
    state.enrichController = new AbortController();
    const signal = state.activeController.signal, enrichSig = state.enrichController.signal;
    const searchId = ++state.searchId, t0 = performance.now();
    state.lastQuery = q;
    if (isManual) saveRecentSearch(q);

    const cacheKey = q.toLowerCase();
    state.resultsLimit = 0;
    if (searchCache.has(cacheKey)) {
      const cached = searchCache.get(cacheKey);
      state.currentResults = cached.ranked;
      sEl("[data-mr-init-load]")?.classList.add("hidden");
      sEl("[data-mr-home]")?.classList.add("hidden");
      sEl("[data-mr-progress]")?.classList.remove("active");
      renderSpellBox(cached.spellSuggestions);
      renderResultsList(getVisibleResults(cached.ranked), Math.round(performance.now() - t0), false);
      return;
    }

    sEl("[data-mr-home]")?.classList.add("hidden");
    sEl("[data-mr-spell]")?.classList.remove("visible");
    sEl("[data-mr-controls]")?.classList.add("hidden");
    const listEl = sEl("[data-mr-results]"); if (listEl) listEl.innerHTML = "";
    sEl("[data-mr-init-load]")?.classList.remove("hidden");
    sEl("[data-mr-progress]")?.classList.add("active");

    const collected = [];
    let wikiSuggestion = null, personDetected = false;
    const searchTerm = parsed.imdbId || parsed.baseTitle;
    if (!trendingFeed.loaded) loadTrendingFeeds().catch(() => {});

    const startedEnrichUids = new Set();
    const enrichedByUid = new Map();
    const inFlightEnrich = new Map();
    const hasBasicCardInfo = (it) => Boolean(it && (it.rating || sanitizeAgeDisplay(it.age) || (it.cast && it.cast.length) || (it.genres && it.genres.length) || it.seasonsCount || it.plot));
    let flushTimer = 0, tasksSettled = false;

    const flushStream = (forceSync = false) => {
      clearTimeout(flushTimer);
      flushTimer = 0;
      if (searchId !== state.searchId) return;
      const ranked = scoreAndFilter(mergeItems(collected), parsed, wikiSuggestion, personDetected);
      if (!ranked.length) return;
      ranked.forEach(it => {
        const prevEn = enrichedByUid.get(it.uid);
        if (prevEn) applyEnrichmentToItem(it, prevEn);
        if (!it._infoReady && (prevEn?._infoReady || hasBasicCardInfo(it))) it._infoReady = true;
      });
      sEl("[data-mr-init-load]")?.classList.add("hidden");
      sEl("[data-mr-controls]")?.classList.remove("hidden");
      state.currentResults = ranked;
      const nextVis = getVisibleResults(ranked);
      const nextSig = nextVis.slice(0, getSearchTileLimit(sEl("[data-mr-results]"))).map(x => `${x.uid}:${x._infoReady ? 1 : 0}`).join("|");
      const listElNow = sEl("[data-mr-results]");
      if (!listElNow?.children.length) {
        renderResultsList(nextVis, Math.round(performance.now() - t0), !tasksSettled);
        if (listElNow) listElNow._mrLastVisSig = nextSig;
      } else if (listElNow._mrLastVisSig !== nextSig) {
        listElNow._mrLastVisSig = nextSig;
        reorderDOMCards(nextVis);
      }

      const vis = getVisibleResults(ranked);
      const cnt = sEl("[data-mr-count]");
      if (cnt) cnt.textContent = tasksSettled ? `${vis.length} result${vis.length > 1 ? "s" : ""}` : `${vis.length} result${vis.length > 1 ? "s" : ""} (loading more...)`;
      const lat = sEl("[data-mr-latency]");
      if (lat) lat.textContent = `${((performance.now() - t0) / 1000).toFixed(1)}s`;

      // Enrich top visible cards immediately as they appear (reveal each card individually when its info loads!)
      for (const item of ranked.slice(0, 12)) {
        if (startedEnrichUids.has(item.uid) || enrichSig.aborted) continue;
        startedEnrichUids.add(item.uid);
        const pEnrich = enrichCardFast(item, enrichSig).then(() => {
          if (searchId !== state.searchId || enrichSig.aborted) return;
          item._infoReady = true;
          enrichedByUid.set(item.uid, item);
          const curMatch = state.currentResults.find(x => x.uid === item.uid);
          if (curMatch && curMatch !== item) {
            applyEnrichmentToItem(curMatch, item);
            curMatch._infoReady = true;
          }
          revealCardBodyInPlace(curMatch || item);
        }).catch(() => {});
        inFlightEnrich.set(item.uid, pEnrich);
      }
      if (forceSync) {
        ranked.forEach(it => { if (!it._infoReady) { it._infoReady = true; revealCardBodyInPlace(it); } });
      }
    };

    const scheduleStreamFlush = () => {
      if (searchId !== state.searchId) return;
      if (!sEl("[data-mr-results]")?.children.length) {
        flushStream(false);
        return;
      }
      if (!flushTimer) flushTimer = setTimeout(() => flushStream(false), 180);
    };

    const tasks = [];
    if (parsed.imdbId) {
      tasks.push(fetchCinemetaMeta(parsed.imdbId, "movie", signal).then(m => { if (m) { collected.push({ uid: `imdb_${parsed.imdbId}`, imdbId: parsed.imdbId, ...m, sources: ["Cinemeta"] }); scheduleStreamFlush(); } }));
      tasks.push(fetchIMDb(parsed.imdbId, signal, true).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchTVMaze(parsed.imdbId, parsed, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      if (omdbEnabled) tasks.push(fetchOMDb(parsed.imdbId, parsed, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
    } else {
      tasks.push(fetchWorkerTMDBSearch(searchTerm, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchCinemetaSearch(searchTerm, "movie", signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchCinemetaSearch(searchTerm, "series", signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchIMDb(searchTerm, signal, true).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchTVMaze(searchTerm, parsed, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchItunes(searchTerm, "IN", "movie", signal, 35).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchItunes(searchTerm, "US", "movie", signal, 35).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchItunes(searchTerm, "US", "tvSeason", signal, 35).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchAniList(searchTerm, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchJikan(searchTerm, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
      tasks.push(fetchWikipedia(searchTerm, signal).then(res => {
        if (res.suggestion) wikiSuggestion = res.suggestion;
        if (res.personDetected) personDetected = true;
        collected.push(...res.items);
        if (res.items.length) scheduleStreamFlush();
      }));
      if (searchTerm.length >= 2) {
        tasks.push(fetchWorkerPersonAndOla(searchTerm, parsed, signal).then(res => {
          if (res.personFound) personDetected = true;
          collected.push(...res.items);
          if (res.items.length) scheduleStreamFlush();
        }));
        tasks.push(fetchTVMazePersonShows(searchTerm, signal).then(res => {
          if (res.personDetected) personDetected = true;
          collected.push(...res.items);
          if (res.items.length) scheduleStreamFlush();
        }));
      }
      if (omdbEnabled && searchTerm.length >= 3) tasks.push(fetchOMDb(searchTerm, parsed, signal).then(r => { collected.push(...r); if (r.length) scheduleStreamFlush(); }));
    }

    await withCap(Promise.allSettled(tasks), 4100);
    clearTimeout(flushTimer); flushTimer = 0;
    if (searchId !== state.searchId) return;

    let bestCorrQuery = wikiSuggestion;
    let rankedNow = scoreAndFilter(mergeItems(collected), parsed, bestCorrQuery, personDetected);
    if (!rankedNow.some(x => x._relTier >= 4 || x._creditMatch) && !parsed.imdbId) {
      const nBase = normStr(parsed.baseTitle);
      const candPool = [];
      const pushCorr = (rawT, bonus = 0) => {
        const cleanT = String(rawT || "").replace(/\s*\([^)]*\)\s*$/g, "").trim();
        const nt = normStr(cleanT);
        if (!cleanT || !nt || nt === nBase) return;
        const sim = bestPhoneticSimilarity(nBase, nt);
        const tok = tokenMatchScore(nBase, nt);
        const score = Math.max(sim, tok * 0.95) + bonus;
        if (sim >= 0.50 || tok >= 0.62) candPool.push({ title: cleanT, score });
      };
      if (wikiSuggestion) pushCorr(wikiSuggestion, 0.14);
      for (const s of buildSpellingSuggestions(parsed, rankedNow, null)) pushCorr(s.title, 0.10);
      for (const item of [...collected, ...(trendingFeed.india || []), ...(trendingFeed.world || []), ...(savedRequests || [])]) {
        if (item?.title && item.type !== "episode") pushCorr(item.title, item.imdbId ? 0.08 : 0);
      }
      candPool.sort((a, b) => b.score - a.score);
      bestCorrQuery = candPool[0]?.title || null;
      if (bestCorrQuery && normStr(bestCorrQuery) !== normStr(searchTerm)) {
        await withCap(Promise.allSettled([
          fetchWorkerTMDBSearch(bestCorrQuery, signal).then(r => collected.push(...r)),
          fetchCinemetaSearch(bestCorrQuery, "movie", signal).then(r => collected.push(...r)),
          fetchCinemetaSearch(bestCorrQuery, "series", signal).then(r => collected.push(...r)),
          fetchIMDb(bestCorrQuery, signal, true).then(r => collected.push(...r)),
          omdbEnabled ? fetchOMDb(bestCorrQuery, {year:parsed.year}, signal).then(r => collected.push(...r)) : Promise.resolve()
        ]), 2600);
        if (searchId !== state.searchId) return;
        rankedNow = scoreAndFilter(mergeItems(collected), parsed, bestCorrQuery, personDetected);
      }
    }

    sEl("[data-mr-init-load]")?.classList.add("hidden");
    if (!rankedNow.length) {
      sEl("[data-mr-progress]")?.classList.remove("active");
      sEl("[data-mr-controls]")?.classList.add("hidden");
      if (listEl) listEl.innerHTML = "";
      const home = sEl("[data-mr-home]");
      if (home) { home.innerHTML = `<div class="mr-center-box"><div class="mr-center-title">Koi match nahi mila</div><div class="mr-center-desc">Spelling check karein, artist/director name try karein ya IMDb ID paste karein.</div></div>`; home.classList.remove("hidden"); }
      return;
    }

    rankedNow.forEach(it => {
      const prevEn = enrichedByUid.get(it.uid);
      if (prevEn) applyEnrichmentToItem(it, prevEn);
      it._infoReady = Boolean(it._infoReady || prevEn?._infoReady || hasBasicCardInfo(it));
    });
    state.currentResults = rankedNow;
    const visNow = getVisibleResults(rankedNow);
    reorderDOMCards(visNow);
    sEl("[data-mr-controls]")?.classList.remove("hidden");
    const cnt = sEl("[data-mr-count]");
    if (cnt) cnt.textContent = `${visNow.length} result${visNow.length === 1 ? "" : "s"}`;
    let spellSuggestions = buildSpellingSuggestions(parsed, rankedNow, bestCorrQuery);
    renderSpellBox(spellSuggestions);

    const enrichCap = (state.filterIndia || state.filterHindi) ? 14 : 8;
    const remainingTop = rankedNow.slice(0, enrichCap).filter(it => !startedEnrichUids.has(it.uid));
    let extraSpellEnrich = 0;
    for (const sp of spellSuggestions) {
      const ref = sp?.itemRef;
      if (!ref || !ref.uid || startedEnrichUids.has(ref.uid) || remainingTop.some(x => x.uid === ref.uid)) continue;
      if ((!ref.languages?.length || !ref.countries?.length) && extraSpellEnrich < 2) {
        remainingTop.push(ref);
        extraSpellEnrich++;
      }
    }
    const enrichUids = new Set(remainingTop.map(x => x.uid));
    const pendingInFlight = [];
    for (const it of rankedNow.slice(0, enrichCap)) {
      if (inFlightEnrich.has(it.uid)) pendingInFlight.push(inFlightEnrich.get(it.uid));
    }
    for (const sp of spellSuggestions) {
      const u = sp?.itemRef?.uid;
      if (u && inFlightEnrich.has(u)) pendingInFlight.push(inFlightEnrich.get(u));
    }
    rankedNow.forEach(it => { if (!enrichUids.has(it.uid) && !inFlightEnrich.has(it.uid)) { it._infoReady = true; revealCardBodyInPlace(it); } });
    if (remainingTop.length || pendingInFlight.length) {
      const newJobs = remainingTop.map(async item => {
        startedEnrichUids.add(item.uid);
        await enrichCardFast(item, enrichSig);
        if (searchId !== state.searchId) return;
        item._infoReady = true;
        enrichedByUid.set(item.uid, item);
        const matchRanked = rankedNow.find(x => x.uid === item.uid);
        if (matchRanked && matchRanked !== item) {
          applyEnrichmentToItem(matchRanked, item);
          matchRanked._infoReady = true;
        }
        revealCardBodyInPlace(matchRanked || item);
      });
      await withCap(Promise.allSettled([...newJobs, ...pendingInFlight]), 2600);
    }
    if (searchId !== state.searchId) return;

    tasksSettled = true;
    rankedNow.forEach(it => {
      const prevEn = enrichedByUid.get(it.uid);
      if (prevEn) applyEnrichmentToItem(it, prevEn);
    });
    const finalRanked = scoreAndFilter(mergeItems(rankedNow), parsed, bestCorrQuery, personDetected);
    finalRanked.forEach(it => {
      const prevEn = enrichedByUid.get(it.uid);
      if (prevEn) applyEnrichmentToItem(it, prevEn);
      it._infoReady = true;
    });
    state.currentResults = finalRanked;
    const visFinal = getVisibleResults(finalRanked);
    reorderDOMCards(visFinal);
    spellSuggestions = buildSpellingSuggestions(parsed, finalRanked, bestCorrQuery);
    renderSpellBox(spellSuggestions);
    sEl("[data-mr-progress]")?.classList.remove("active");
    if (cnt) cnt.textContent = `${visFinal.length} result${visFinal.length === 1 ? "" : "s"}`;
    const lat = sEl("[data-mr-latency]"); if (lat) lat.textContent = `${((performance.now() - t0) / 1000).toFixed(1)}s`;
    searchCache.set(cacheKey, { ranked: finalRanked, spellSuggestions });
    if (searchCache.size > 30) searchCache.delete(searchCache.keys().next().value);
  }

  let bannerQuotaTimer = 0;
  let flipCycleTick = 0;
  function clearBannerQuotaTimer() {
    if (bannerQuotaTimer) { clearInterval(bannerQuotaTimer); bannerQuotaTimer = 0; }
  }
  function syncBannerQuotaTimer() {
    clearBannerQuotaTimer();
    flipCycleTick = 0;
    const bannerEls = [...document.querySelectorAll("[data-mr-quota-banner-cd]")];
    const disEls = [...document.querySelectorAll("[data-mr-dis-cd]")];
    const flipEls = [...document.querySelectorAll("[data-mr-ep-flip]")];
    if (!bannerEls.length && !disEls.length && !flipEls.length) return;
    bannerQuotaTimer = window.setInterval(() => {
      if (document.hidden) return;
      const liveBanners = bannerEls.filter(el => el.isConnected);
      const liveDis = disEls.filter(el => el.isConnected);
      const liveFlips = flipEls.filter(el => el.isConnected);
      if (!liveBanners.length && !liveDis.length && !liveFlips.length) { clearBannerQuotaTimer(); return; }
      flipCycleTick = (flipCycleTick + 1) % 3000;
      if (liveBanners.length && !isAdminNow()) {
        const freshQ = getClientQuotaSnapshot();
        if (!freshQ.blockedBy) {
          clearBannerQuotaTimer();
          refreshVisibleQuotaUI();
          refreshSearchToggleButtons();
          return;
        }
        for (let i = 0; i < liveBanners.length; i++) patchWatchEl(liveBanners[i], freshQ.retryAfterMs);
      }
      let anyDisExpired = false;
      for (let i = 0; i < liveDis.length; i++) {
        const el = liveDis[i];
        const uid = el._uid || (el._uid = el.getAttribute("data-mr-dis-cd"));
        const st = uid ? getShowReqState(uid) : null;
        if (!st || st.state !== "cooldown") anyDisExpired = true;
        else patchWatchEl(el, st.remainingMs);
      }
      if (liveFlips.length) {
        const nowMs = Date.now();
        let anyEpExpired = false;
        const doPhaseFlip = (flipCycleTick % 3) === 0;
        const nextPhase = doPhaseFlip ? Math.floor(flipCycleTick / 3) % 3 : null;
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        for (let i = 0; i < liveFlips.length; i++) {
          const fl = liveFlips[i];
          const cTs = Number(fl.dataset.reqCreated || 0);
          const eTs = Number(fl.dataset.reqExp || (cTs + MOVIE_REQ_TTL_MS));
          if (eTs > 0 && nowMs >= eTs) {
            anyEpExpired = true;
            continue;
          }
          const curPhase = doPhaseFlip ? nextPhase : Number(fl.dataset.flipPhase || 0);
          const valEl = fl.firstElementChild;
          if (!valEl) continue;
          const nextTxt = getFlipSlotText(cTs, eTs, curPhase, nowMs);
          if (doPhaseFlip) {
            fl.dataset.flipPhase = String(curPhase);
            if (reduced) {
              valEl.textContent = nextTxt;
            } else {
              valEl.classList.add("is-flip-out");
              window.setTimeout(() => {
                if (!valEl.isConnected) return;
                valEl.textContent = nextTxt;
                valEl.classList.remove("is-flip-out");
              }, 130);
            }
          } else if (curPhase === 0 && valEl.textContent !== nextTxt) {
            valEl.textContent = nextTxt;
          }
        }
        if (anyEpExpired) {
          persistLocalRequests();
          if (state.mode === "requests") { renderRequestsContent(); return; }
        }
      }
      if (anyDisExpired && state.mode === "requests") renderRequestsContent();
    }, 1000);
  }
  function refreshVisibleQuotaUI() {
    const admin = isAdminNow();
    const qSnap = !admin ? getClientQuotaSnapshot() : null;
    const triggerChipRoll = (chipEl, numEl, delta) => {
      if (!chipEl || !numEl || !delta) return;
      chipEl.classList.remove("is-anim-up", "is-anim-down");
      numEl.classList.remove("is-roll-fwd", "is-roll-back");
      chipEl.removeAttribute("data-chip-delta");
      clearTimeout(chipEl._mrDeltaTid);
      void numEl.offsetWidth;
      chipEl.setAttribute("data-chip-delta", delta > 0 ? `+${delta}` : String(delta));
      chipEl.classList.add(delta > 0 ? "is-anim-up" : "is-anim-down");
      numEl.classList.add(delta > 0 ? "is-roll-fwd" : "is-roll-back");
      chipEl._mrDeltaTid = window.setTimeout(() => {
        if (chipEl.isConnected) chipEl.removeAttribute("data-chip-delta");
      }, 900);
    };
    const setQuotaSlot = (box, html) => {
      if (!box) return;
      const shell = box.closest(".mr-search-credit-shell");
      const subjPop = box.closest("#subject-overview-popup");
      if (html && qSnap) {
        box.style.display = "";
        box.classList.remove("hidden");
        if (shell) shell.classList.add("has-credits");
        if (subjPop) subjPop.classList.add("has-credits");
        const prevShown = box._mrLastShown || null;
        const dRem = Number(qSnap.deviceRemaining ?? 0);
        const uRem = Number(qSnap.userRemaining ?? 0);
        const changed = box._mrBaseHtml !== html;
        if (changed) {
          box.innerHTML = html;
          box._mrBaseHtml = html;
          if (prevShown) {
            const dDelta = dRem - prevShown.dRem;
            const uDelta = uRem - prevShown.uRem;
            if (dDelta) triggerChipRoll(box.querySelector(".mr-qchip.is-dev"), box.querySelector("[data-mr-qnum='dev']"), dDelta);
            if (uDelta) triggerChipRoll(box.querySelector(".mr-qchip.is-acc"), box.querySelector("[data-mr-qnum='acc']"), uDelta);
          }
        }
        box._mrLastShown = { dRem, uRem };
      } else {
        box.style.display = "none";
        box.classList.add("hidden");
        box._mrLastShown = null;
        box._mrBaseHtml = "";
        if (shell) shell.classList.remove("has-credits");
        if (subjPop) subjPop.classList.remove("has-credits");
        if (box.innerHTML) box.innerHTML = "";
      }
    };
    const compactHtml = !admin ? buildQuotaSummaryHTML(qSnap, true) : "";
    document.querySelectorAll("[data-mr-quota-search]").forEach(sBox => setQuotaSlot(sBox, compactHtml));
    document.querySelectorAll("#movie-detail-sheet [data-mr-quota-detail]").forEach(detQBox => setQuotaSlot(detQBox, compactHtml));
    document.querySelectorAll("[data-mr-quota-req]").forEach(rBox => setQuotaSlot(rBox, compactHtml));
    syncBannerQuotaTimer();
    if (state.activeDetailItem) {
      const detBody = document.querySelector("#movie-detail-sheet [data-mr-det-body]");
      if (detBody && detBody.querySelector("[data-mr-det-req]")) {
        patchDetailAgeUI(state.activeDetailItem, detBody, Boolean(state.activeDetailItem._ageRetrying));
      }
    }
  }
  function refreshSearchToggleButtons() {
    if (!state.searchMount) return;
    state.searchMount.querySelectorAll(".mr-card").forEach(card => {
      const uid = card.getAttribute("data-mr-uid");
      const btn = card.querySelector("[data-mr-toggle]");
      if (!btn || !uid) return;
      const item = state.currentResults.find(x => x.uid === uid);
      const m = resolveActionBtnMeta(uid, item);
      btn.classList.remove("saved", "locked", "is-unreleased", "force", "cooldown", "quota-locked");
      if (m.cls) m.cls.split(/\s+/).filter(Boolean).forEach(c => btn.classList.add(c));
      btn.innerHTML = m.icon;
      btn.setAttribute("aria-label", m.label);
    });
  }

  // ---------- Cloud Request Actions ----------
  let reqFetchInFlight = null;
  function ensureQuotaSynced() {
    if (isAdminNow() || !navigator.onLine) return;
    const myKey = currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    if (!myKey) return;
    const stale = !quotaCache?.known || quotaCache?.syncedForUser !== myKey || (Date.now() - Number(quotaCache?.lastSyncAt || 0) > 45000);
    if (stale) syncRequestsFromCloud({ quiet: true });
  }
  async function submitMovieRequest(item, userNote = "", options = {}) {
    if (!item || !item.title) return false;
    const unrel = getUnreleasedInfo(item);
    if (unrel.blocked) {
      showToast(unrel.msg, 4600);
      return false;
    }
    if (isBulkSeriesItem(item)) {
      showToast("Poori series ya season ek saath request nahi kar sakte. 1 episode chunein (1 episode = 1 credit).", 4200);
      return false;
    }
    const reqSt = getShowReqState(item.uid);
    if (reqSt.state === "active") {
      showToast(`"${item.title}" is already in your Request List.`);
      return true;
    }
    if (reqSt.state === "cooldown") {
      showToast(`⏳ "${item.title}" rejected hua tha. Exact ${formatExactClockLeft(reqSt.remainingMs)} (${formatHoursMinutesLeft(reqSt.remainingMs)}) baad dobara request kar sakte hain.`, 5200);
      return false;
    }
    const gate = getAgeGateInfo(item);
    if (gate.state === "locked") {
      showToast(gate.text);
      return false;
    }
    const admin = isAdminNow();
    const requester = admin ? "Admin" : currentStudentName();
    if (!admin && !requester) {
      showToast("Request karne ke liye pehle login karein.");
      return false;
    }
    const requesterKey = admin ? "admin" : requester.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    if (!admin) {
      const qSnap = getClientQuotaSnapshot(requesterKey);
      if (qSnap.blockedBy) {
        showToast(formatQuotaBlockedMsg(qSnap), 5200);
        return false;
      }
    }
    if (gate.state === "force" && !options.confirmedForce) {
      const okForce = confirm(`${gate.text}\n\nAap is age (${gate.minAge}+) ke close ho. Kya aap Force Request Now karna chahte hain?`);
      if (!okForce) return false;
    }
    if (needsMatureConsent(item) && !(await confirmMatureRequest(item))) return false;
    if (!admin) applyOptimisticCreditPop(-1, options.anchorEl || null, requesterKey);

    const now = Date.now();
    const payload = {
      uid: item.uid,
      title: item.title,
      parentShow: item.parentShow || "",
      parentType: item.parentType || "",
      parentPoster: cleanImgUrl(item.parentPoster) || "",
      parentYear: item.parentYear || null,
      type: item.typeUncertain ? null : (item.type || null),
      year: item.year || null,
      endYear: item.endYear || null,
      releaseInfo: item.releaseInfo || "",
      seasonNum: item.seasonNum || null,
      episodeNum: item.episodeNum || null,
      airDate: item.airDate || "",
      seasonsCount: item.seasonsCount || null,
      episodesCount: item.episodesCount || null,
      imdbId: item.imdbId || "",
      tvmazeId: item.tvmazeId || null,
      tmdbId: item.tmdbId || null,
      poster: cleanImgUrl(item.poster) || "",
      posters: collectDistinctPosters([...(item.posterPool || []), item.poster], 360, false).slice(0, 24),
      backdrop: cleanImgUrl(item.olaBackdrops?.[0] || item.backgrounds?.[0] || item.backdrop || "") || "",
      backdrops: [...new Set([...(Array.isArray(item.olaBackdrops) ? item.olaBackdrops : []), ...(Array.isArray(item.backgrounds) ? item.backgrounds : []), ...(Array.isArray(item.backdrops) ? item.backdrops : [])].map(cleanImgUrl).filter(Boolean))].slice(0, 28),
      tagline: String(item.tagline || "").trim().slice(0, 220),
      rating: item.rating || null,
      ratingVotes: item.ratingVotes || null,
      ratingSource: item.ratingSource || "",
      age: item.age || null,
      matureConsent: needsMatureConsent(item),
      runtime: item.runtime || "",
      network: item.network || "",
      statusObj: item.statusObj || null,
      genres: (item.genres || []).slice(0, 4),
      cast: (item.cast || []).slice(0, 18),
      directors: (item.directors || []).slice(0, 8),
      writers: (item.writers || []).slice(0, 8),
      castDetailed: (Array.isArray(item.castDetailed) ? item.castDetailed : []).slice(0, 18).map(c => ({
        name: String(c?.name || "").trim().slice(0, 48),
        role: String(c?.role || "").trim().slice(0, 48),
        photo: cleanImgUrl(c?.photo || "") || ""
      })).filter(c => c.name),
      plot: String(item.plot || "").slice(0, 2400),
      parentPlot: String(item.parentPlot || "").slice(0, 2400),
      trailerUrl: cleanImgUrl(item.trailerUrl) || "",
      userNote: String(userNote || "").trim().slice(0, 300)
    };

    const res = await callMovieWorker("movie_request_create", "POST", { item: payload, student: requester });
    if (res.ok && res.data?.request) {
      const savedRec = res.data.request;
      savedRequests = [savedRec, ...savedRequests.filter(r => r.id !== savedRec.id && r.id !== res.data.replacedId && !(r.uid === savedRec.uid && r.requesterKey === savedRec.requesterKey))];
      clearLocalDisapproveCooldown(savedRec.uid, requesterKey);
      if (res.data.quota) syncQuotaFromServer(res.data.quota, requesterKey);
      persistLocalRequests();
      refreshSearchToggleButtons();
      refreshVisibleQuotaUI();
      if (state.mode === "requests") renderRequestsContent();
      const toastMsg = formatQuotaSuccessMsg(item.title, res.data.quota, Boolean(res.data.duplicate));
      showToast(toastMsg, res.data.quota && !res.data.duplicate ? 5200 : 3200);
      return true;
    }

    if (res.data?.quota) {
      syncQuotaFromServer(res.data.quota, requesterKey);
      refreshSearchToggleButtons();
      refreshVisibleQuotaUI();
    } else if (!admin && pendingOptimisticDelta) {
      clearOptimisticCreditPreview();
      refreshVisibleQuotaUI();
    }
    if (res.status === 429 && res.data?.code === "DISAPPROVED_COOLDOWN" && res.data?.unlockAt) {
      setLocalDisapproveCooldown(item.uid, res.data.unlockAt, requesterKey, res.data.serverNow);
      refreshSearchToggleButtons();
    }
    if (res.status === 429 || res.status === 400 || res.status === 401 || res.status === 403 || res.status === 507 || res.authError) {
      if (!admin) clearOptimisticCreditPreview();
      refreshVisibleQuotaUI();
      if (state.mode === "requests") renderRequestsContent();
      showToast(res.error || "Request submit nahi hui.", res.status === 429 ? 5400 : 3400);
      return false;
    }

    // Offline / network unreachable fallback ONLY (respects local device/user quota!)
    if (!admin) {
      const qOffline = getClientQuotaSnapshot(requesterKey);
      if (qOffline.blockedBy) {
        showToast(formatQuotaBlockedMsg(qOffline), 5200);
        return false;
      }
      recordOfflineQuotaHit(requesterKey);
    }
    const afterOffQ = !admin ? getClientQuotaSnapshot(requesterKey) : null;
    const fallbackRec = {
      ...payload,
      id: "loc_" + now + "_" + Math.random().toString(36).slice(2, 8),
      requester,
      requesterKey,
      status: "pending",
      adminMessage: "",
      reviewedAt: null,
      createdAt: now,
      expiresAt: now + MOVIE_REQ_TTL_MS,
      _pendingSync: true
    };
    savedRequests = [fallbackRec, ...savedRequests.filter(r => !(r.uid === fallbackRec.uid && r.requesterKey === requesterKey))];
    clearLocalDisapproveCooldown(fallbackRec.uid, requesterKey);
    persistLocalRequests();
    refreshSearchToggleButtons();
    refreshVisibleQuotaUI();
    if (state.mode === "requests") renderRequestsContent();
    showToast(afterOffQ
      ? `Saved offline (will sync online) · Credits left today: ${afterOffQ.deviceRemaining}/${afterOffQ.deviceLimit} device · ${afterOffQ.userRemaining}/${afterOffQ.userLimit} account.`
      : `Saved locally — will sync to Admin once online.`, 4600);
    return true;
  }

  async function syncRequestsFromCloud(opts = {}) {
    if (reqFetchInFlight) return reqFetchInFlight;
    const quiet = opts?.quiet === true;
    reqFetchInFlight = (async () => {
      if (!quiet) {
        state.reqLoading = true;
        const overlay = document.getElementById("movie-portal-overlay");
        const panelEl = overlay?.querySelector("[data-mr-req-panel]");
        if (overlay && state.mode === "requests" && panelEl && !panelEl.children.length) renderRequestsContent();
      }

      // Flush any pending offline-created items first
      const pendingItems = savedRequests.filter(r => r._pendingSync && !r.id?.startsWith("mr_"));
      for (const p of pendingItems.slice(0, 10)) {
        const up = await callMovieWorker("movie_request_create", "POST", { item: p, student: currentStudentName() });
        if (up.ok && up.data?.request) {
          p._pendingSync = false;
          p.id = up.data.request.id;
          clearLocalDisapproveCooldown(p.uid, p.requesterKey);
          if (up.data.quota) syncQuotaFromServer(up.data.quota, p.requesterKey);
        } else if (up.status === 429 || up.status === 400) {
          if (up.data?.quota) syncQuotaFromServer(up.data.quota, p.requesterKey);
          if (up.data?.code === "DISAPPROVED_COOLDOWN" && up.data?.unlockAt) {
            setLocalDisapproveCooldown(p.uid, up.data.unlockAt, p.requesterKey, up.data.serverNow);
          }
          savedRequests = savedRequests.filter(x => x.id !== p.id);
          if (up.status === 429) break;
        } else if (up.offline || up.networkErr || up.status === 403 || up.authError) {
          break;
        }
      }

      const res = await callMovieWorker("movie_requests_list", "GET");
      state.reqLoading = false;
      const overlay = document.getElementById("movie-portal-overlay");
      if (res.ok && Array.isArray(res.data?.requests)) {
        const prevById = new Map(savedRequests.map(r => [r.id, r]));
        const localPending = savedRequests.filter(r => r._pendingSync && !res.data.requests.some(sr => sr.uid === r.uid && sr.requesterKey === r.requesterKey));
        const mergedServer = res.data.requests.map(sr => {
          const prev = prevById.get(sr.id);
          const cachedCc = enrichCache.get(`cc_${sr.uid || sr.imdbId || normStr(sr.title)}`);
          const epHydKey = sr.seasonNum && sr.episodeNum ? `${sr.imdbId || normStr(sr.parentShow || sr.title)}_s${Number(sr.seasonNum)}_e${Number(sr.episodeNum)}` : "";
          const epHyd = epHydKey ? epHydrateCache.get(epHydKey) : null;
          if (!prev && !cachedCc && !epHyd) return sr;
          const copy = { ...sr };
          const src = (prev && prev.castDetailed?.some(c => c?.photo)) ? prev : (cachedCc || prev || null);
          if (src) {
            if (!copy.castDetailed?.some(c => c?.photo) && src.castDetailed?.length) copy.castDetailed = src.castDetailed;
            if ((!copy.cast || copy.cast.length < (src.cast?.length || 0)) && src.cast?.length) copy.cast = src.cast;
            if (!copy.directors?.length && src.directors?.length) copy.directors = src.directors;
            if (!copy.writers?.length && src.writers?.length) copy.writers = src.writers;
            if (!copy.genres?.length && src.genres?.length) copy.genres = src.genres;
            if (!copy.runtime && src.runtime) copy.runtime = src.runtime;
            if (copy.castDetailed?.some(c => c?.photo)) copy._ccHydrated = true;
          }
          // Preserve locally hydrated plot / parentPlot / rating / backdrops so cloud sync never erases them after 1-2s!
          const bestPlot = [sr.plot, prev?.plot, epHyd?.plot].filter(Boolean).sort((a, b) => b.length - a.length)[0] || "";
          if (bestPlot) copy.plot = bestPlot;
          const bestPPlot = [sr.parentPlot, prev?.parentPlot].filter(Boolean).sort((a, b) => b.length - a.length)[0] || "";
          if (bestPPlot) copy.parentPlot = bestPPlot;
          if (!copy.rating && (prev?.rating || epHyd?.rating)) copy.rating = prev?.rating || epHyd?.rating;
          if (!copy.ratingVotes && prev?.ratingVotes) copy.ratingVotes = prev.ratingVotes;
          if (!copy.backdrop && prev?.backdrop) copy.backdrop = prev.backdrop;
          if ((!copy.backdrops || !copy.backdrops.length) && prev?.backdrops?.length) copy.backdrops = prev.backdrops;
          if (!copy.tagline && prev?.tagline) copy.tagline = prev.tagline;
          if (!copy.age && prev?.age) copy.age = prev.age;
          return copy;
        });
        savedRequests = [...localPending, ...mergedServer];
        if (res.data.quota || res.data.disapproveCooldowns) {
          syncQuotaFromServer(res.data.quota, "", res.data.disapproveCooldowns);
        }
        if (isAdminNow() && Array.isArray(res.data.notifications)) {
          const prevUnreadIds = new Set(movieNotifs.filter(n => !n.read).map(n => n.id));
          movieNotifs = pruneExpired(res.data.notifications).filter(n => n.eventType === "user_deleted");
          const freshUnread = movieNotifs.filter(n => !n.read && !prevUnreadIds.has(n.id));
          if (freshUnread.length && state.mode !== "requests") showToast(formatNotifLine(freshUnread[0]));
        } else if (!isAdminNow()) {
          movieNotifs = [];
        }
        state.reqSyncStatus = "synced";
        state.reqSyncNote = "";
        persistLocalRequests();
      } else if (!quiet) {
        state.reqSyncStatus = res.offline ? "offline" : "error";
        state.reqSyncNote = res.error || "Cloud offline";
        persistLocalRequests();
      }
      refreshSearchToggleButtons();
      refreshVisibleQuotaUI();
      if (overlay && !overlay.classList.contains("hidden") && state.mode === "requests") renderRequestsContent();
    })().finally(() => { reqFetchInFlight = null; });
    return reqFetchInFlight;
  }

  async function reviewMovieRequest(id, status, message) {
    if (!isAdminNow()) return;
    const res = await callMovieWorker("movie_request_review", "POST", { id, status, message: String(message || "").trim() });
    if (!res.ok || !res.data?.request) {
      showToast(res.error || "Update fail ho gaya.");
      return false;
    }
    const idx = savedRequests.findIndex(r => r.id === id);
    if (idx >= 0) savedRequests[idx] = res.data.request;
    persistLocalRequests();
    renderRequestsContent();
    const trimmedMsg = String(message || "").trim();
    showToast(status === "approved"
      ? (trimmedMsg ? "Approved! Message user ko bhej diya." : "Approved!")
      : (trimmedMsg ? "Rejected! Message user ko bhej diya." : "Rejected!"));
    return true;
  }

  async function deleteMovieRequest(reqObj, skipConfirm = false, anchorEl = null) {
    if (!reqObj) return;
    const admin = isAdminNow();
    const isApprovedReq = !admin && Boolean(reqObj.status === "approved" || reqObj.everApproved || reqObj.sheetAutoApproved || window.MovieSheetSync?.hasShow?.(reqObj));
    if (!skipConfirm) {
      const msg = admin
        ? `"${reqObj.title}" (${reqObj.requester || "User"}) ko admin aur user dono ke account se delete karein?`
        : (isApprovedReq
          ? `"${reqObj.title}" approve ho chuka hai — remove karne par iska credit wapas nahi milega. Remove karein?`
          : `"${reqObj.title}" request remove karein?`);
      if (!confirm(msg)) return;
    }
    const expRefund = (!admin && !isApprovedReq) ? estimatePendingSameDayRefund([reqObj], reqObj.requesterKey) : 0;
    if (expRefund > 0) applyOptimisticCreditPop(expRefund, anchorEl, reqObj.requesterKey);
    if (reqObj._pendingSync || String(reqObj.id || "").startsWith("loc_") || !String(reqObj.id || "").startsWith("mr_")) {
      if (!admin && !isApprovedReq && reqObj.status === "pending") refundOfflineQuotaHit(reqObj.requesterKey);
      savedRequests = savedRequests.filter(r => r.id !== reqObj.id && !(r.uid === reqObj.uid && r.requesterKey === reqObj.requesterKey));
      persistLocalRequests();
      refreshSearchToggleButtons();
      refreshVisibleQuotaUI();
      if (state.mode === "requests") renderRequestsContent();
      showToast(`"${reqObj.title}" removed.`);
      return;
    }
    const res = await callMovieWorker("movie_request_delete", "POST", { id: reqObj.id });
    if (!res.ok) {
      if (expRefund > 0) {
        clearOptimisticCreditPreview();
        document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
        refreshVisibleQuotaUI();
      }
      showToast(res.error || "Delete fail ho gaya.");
      return;
    }
    const actualRefund = Number(res.data?.refundedCredits || 0);
    if (!admin && actualRefund <= 0 && expRefund > 0) {
      clearOptimisticCreditPreview();
      document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
    }
    if (!admin && res.data?.quota) syncQuotaFromServer(res.data.quota, reqObj.requesterKey);
    if (!admin && reqObj.status === "disapproved" && reqObj.uid) {
      const dAt = Number(reqObj.reviewedAt || reqObj.updatedAt || reqObj.createdAt || 0);
      if (dAt > 0 && dAt + QUOTA_WINDOW_MS > getAlignedClientNow()) {
        setLocalDisapproveCooldown(reqObj.uid, dAt + QUOTA_WINDOW_MS, reqObj.requesterKey);
      }
    }
    savedRequests = savedRequests.filter(r => r.id !== reqObj.id);
    persistLocalRequests();
    refreshSearchToggleButtons();
    refreshVisibleQuotaUI();
    if (state.mode === "requests") renderRequestsContent();
    const wasApprovedOnServer = !admin && (isApprovedReq || Number(res.data?.approvedNoRefundCount || 0) > 0);
    const refMsg = (!admin && actualRefund > 0)
      ? " (+1 credit returned)"
      : (wasApprovedOnServer ? " (Approved request — credit wapas nahi milega)" : "");
    showToast(admin ? "Admin & User dono se delete ho gaya!" : `"${reqObj.title}" removed.${refMsg}`);
  }

  async function deleteMovieSeason(ids = [], label = "Season", anchorEl = null) {
    const idList = [...new Set((ids || []).map(x => String(x || "").trim()).filter(Boolean))];
    if (!idList.length) return;
    const admin = isAdminNow();
    const msg = admin
      ? `"${label}" (${idList.length} ${idList.length === 1 ? "episode" : "episodes"}) admin aur user dono ke account se delete karein?`
      : `"${label}" ke ${idList.length} ${idList.length === 1 ? "episode" : "episodes"} request list se remove karein? (Approved episodes ke credits wapas nahi milenge)`;
    if (!confirm(msg)) return;
    const targets = savedRequests.filter(r => idList.includes(r.id));
    const ownerSample = targets.find(t => t.requesterKey)?.requesterKey || "";
    const expRefund = !admin ? estimatePendingSameDayRefund(targets, ownerSample) : 0;
    if (expRefund > 0) applyOptimisticCreditPop(expRefund, anchorEl, ownerSample);
    const cloudIds = targets.filter(r => !r._pendingSync && String(r.id || "").startsWith("mr_")).map(r => r.id);
    let serverQuotaAfter = null;
    let refundedCnt = 0;
    if (cloudIds.length) {
      const res = await callMovieWorker("movie_request_delete", "POST", { ids: cloudIds });
      if (!res.ok) {
        if (expRefund > 0) {
          clearOptimisticCreditPreview();
          document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
          refreshVisibleQuotaUI();
        }
        showToast(res.error || "Season delete fail ho gaya.");
        return;
      }
      serverQuotaAfter = res.data?.quota || null;
      refundedCnt = Number(res.data?.refundedCredits || 0);
      if (!admin && refundedCnt <= 0 && expRefund > 0) {
        clearOptimisticCreditPreview();
        document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
      }
    }
    if (!admin) {
      targets.filter(r => r._pendingSync && (r.status || "pending") === "pending" && !r.everApproved && !r.sheetAutoApproved && !window.MovieSheetSync?.hasShow?.(r)).forEach(r => refundOfflineQuotaHit(r.requesterKey || ownerSample));
      if (serverQuotaAfter) syncQuotaFromServer(serverQuotaAfter, ownerSample);
      for (const r of targets) {
        if (r.status === "disapproved" && r.uid) {
          const dAt = Number(r.reviewedAt || r.updatedAt || r.createdAt || 0);
          if (dAt > 0 && dAt + QUOTA_WINDOW_MS > getAlignedClientNow()) {
            setLocalDisapproveCooldown(r.uid, dAt + QUOTA_WINDOW_MS, r.requesterKey);
          }
        }
      }
    }
    const delSet = new Set(idList);
    savedRequests = savedRequests.filter(r => !delSet.has(r.id));
    persistLocalRequests();
    refreshSearchToggleButtons();
    refreshVisibleQuotaUI();
    if (state.mode === "requests") renderRequestsContent();
    const refNote = (!admin && refundedCnt > 0) ? ` (+${refundedCnt} credit${refundedCnt > 1 ? "s" : ""} returned)` : "";
    showToast(`${label} (${idList.length} ${idList.length === 1 ? "ep" : "eps"}) deleted!${refNote}`);
  }

  async function clearMovieNotifs(mode = "read", id = "") {
    if (mode === "read") movieNotifs = movieNotifs.map(n => (!id || n.id === id) ? { ...n, read: true } : n);
    else movieNotifs = id ? movieNotifs.filter(n => n.id !== id) : [];
    persistLocalRequests();
    if (state.mode === "requests") renderRequestsContent();
    await callMovieWorker("movie_notif_clear", "POST", { mode, ...(id ? { id } : {}) });
  }

  async function deleteAllRequestsPrompt(anchorEl = null) {
    const admin = isAdminNow();
    const myKey = currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const targets = admin ? savedRequests : savedRequests.filter(r => !r.requesterKey || r.requesterKey === myKey);
    if (!targets.length) return;
    if (admin) {
      if (!confirm(`Kya aap sabhi ${targets.length} requests admin aur sabhi users ke account se delete all karna chahte hain?`)) return;
      const res = await callMovieWorker("movie_request_delete", "POST", { all: true });
      if (!res.ok) { showToast(res.error || "Delete fail ho gaya."); return; }
      savedRequests = [];
      persistLocalRequests();
      refreshSearchToggleButtons();
      renderRequestsContent();
      showToast("Saari requests delete ho gayi.");
      return;
    }
    const hasAppr = targets.some(r => r.status === "approved" || r.everApproved || r.sheetAutoApproved || window.MovieSheetSync?.hasShow?.(r));
    const askMsg = hasAppr
      ? `Kya aap apni sabhi ${targets.length} requests delete all karna chahte hain? (Sirf pending requests ke credits wapas milenge — approved requests ke credits wapas nahi milenge.)`
      : `Kya aap apni sabhi ${targets.length} requests delete all karna chahte hain?`;
    if (!confirm(askMsg)) return;
    const expRefund = estimatePendingSameDayRefund(targets, myKey);
    if (expRefund > 0) applyOptimisticCreditPop(expRefund, anchorEl, myKey);
    const hasCloud = targets.some(r => !r._pendingSync && String(r.id || "").startsWith("mr_"));
    let refundedCnt = 0;
    if (hasCloud) {
      const res = await callMovieWorker("movie_request_delete", "POST", { all: true, scope: "mine" });
      if (!res.ok) {
        if (expRefund > 0) {
          clearOptimisticCreditPreview();
          document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
          refreshVisibleQuotaUI();
        }
        showToast(res.error || "Delete fail ho gaya.");
        return;
      }
      refundedCnt = Number(res.data?.refundedCredits || 0);
      if (refundedCnt <= 0 && expRefund > 0) {
        clearOptimisticCreditPreview();
        document.querySelectorAll(".mr-credit-float-pop").forEach(el => el.remove());
      }
      if (res.data?.quota) syncQuotaFromServer(res.data.quota, myKey);
    }
    targets.filter(r => r._pendingSync && (r.status || "pending") === "pending" && !r.everApproved && !r.sheetAutoApproved && !window.MovieSheetSync?.hasShow?.(r)).forEach(r => refundOfflineQuotaHit(r.requesterKey || myKey));
    for (const r of targets) {
      if (r.status === "disapproved" && r.uid) {
        const dAt = Number(r.reviewedAt || r.updatedAt || r.createdAt || 0);
        if (dAt > 0 && dAt + QUOTA_WINDOW_MS > getAlignedClientNow()) {
          setLocalDisapproveCooldown(r.uid, dAt + QUOTA_WINDOW_MS, r.requesterKey);
        }
      }
    }
    const delIds = new Set(targets.map(r => r.id));
    savedRequests = savedRequests.filter(r => !delIds.has(r.id));
    persistLocalRequests();
    refreshSearchToggleButtons();
    refreshVisibleQuotaUI();
    if (state.mode === "requests") renderRequestsContent();
    const refNote = refundedCnt > 0 ? ` (+${refundedCnt} credit${refundedCnt > 1 ? "s" : ""} returned)` : "";
    showToast(`Saari ${targets.length} requests delete ho gayi!${refNote}`);
  }

  // ---------- Search Binding (Shared by Subject Pill Bar & Home Overlay) ----------
  function attachSearchEvents(panelEl, inputEl, clearBtnEl, goBtnEl) {
    state.searchMount = panelEl;
    state.activeInput = inputEl;
    state.activeClearBtn = clearBtnEl;

    const triggerInput = () => {
      const val = inputEl.value;
      clearBtnEl?.classList.toggle("visible", val.length > 0);
      clearTimeout(state.debounceTimer);
      const trimmed = val.trim();
      if (!trimmed) { resetSearchUI(); return; }
      const parsed = parseSmartQuery(trimmed);
      renderParsedChips(parsed);
      if (parsed.imdbId || parsed.baseTitle.length >= 1) {
        state.debounceTimer = setTimeout(() => runSearch(trimmed, false), 220);
      }
    };

    inputEl.oninput = triggerInput;
    inputEl.onkeydown = (e) => {
      if (e.key === "Enter") { e.preventDefault(); clearTimeout(state.debounceTimer); runSearch(inputEl.value, true); inputEl.blur(); }
    };
    if (goBtnEl) goBtnEl.onclick = () => { clearTimeout(state.debounceTimer); runSearch(inputEl.value, true); inputEl.blur(); };
    if (clearBtnEl) clearBtnEl.onclick = () => { clearTimeout(state.debounceTimer); inputEl.value = ""; clearBtnEl.classList.remove("visible"); resetSearchUI(); inputEl.focus(); };

    panelEl.onclick = (e) => {
      const ccPerson = e.target.closest("[data-mr-cc-person]");
      if (ccPerson) {
        e.stopPropagation();
        const pName = String(ccPerson.dataset.mrCcPerson || "").trim();
        if (pName) {
          inputEl.value = pName;
          clearBtnEl?.classList.add("visible");
          runSearch(pName, true);
        }
        return;
      }
      const trend = e.target.closest("[data-mr-trend]");
      if (trend) {
        const f = [...trendingFeed.india, ...trendingFeed.world].find(x => x.uid === trend.dataset.mrTrend);
        if (f) openDetailSheet(f);
        return;
      }
      if (e.target.closest("[data-mr-retry-india]")) {
        loadTrendingFeeds(true);
        return;
      }
      const quick = e.target.closest("[data-mr-quick]");
      if (quick) { inputEl.value = quick.dataset.mrQuick; clearBtnEl?.classList.add("visible"); runSearch(quick.dataset.mrQuick, true); return; }
      if (e.target.closest("[data-mr-clear-recent]")) { recentSearches = []; try { localStorage.removeItem(HIST_KEY); } catch {} renderSearchHome(); return; }
      const sp = e.target.closest("[data-mr-fill]");
      if (sp) { inputEl.value = sp.dataset.mrFill; clearBtnEl?.classList.add("visible"); sEl("[data-mr-spell]")?.classList.remove("visible"); runSearch(sp.dataset.mrFill, true); return; }
      const sb = e.target.closest("[data-mr-sort]");
      if (sb) {
        const nextSort = sb.dataset.mrSort;
        state.activeSort = (state.activeSort === nextSort) ? "best" : nextSort;
        state.resultsLimit = 0;
        panelEl.querySelectorAll("[data-mr-sort]").forEach(p => p.classList.toggle("active", p.dataset.mrSort === state.activeSort));
        if (state.currentResults.length) renderResultsList(getVisibleResults(state.currentResults), 0, false);
        return;
      }
      const ab = e.target.closest("[data-mr-toggle-attr]");
      if (ab) {
        const attr = ab.dataset.mrToggleAttr;
        if (attr === "india") state.filterIndia = !state.filterIndia;
        else if (attr === "hindi") state.filterHindi = !state.filterHindi;
        state.resultsLimit = 0;
        panelEl.querySelectorAll("[data-mr-toggle-attr]").forEach(p => {
          const a = p.dataset.mrToggleAttr;
          p.classList.toggle("active", (a === "india" && state.filterIndia) || (a === "hindi" && state.filterHindi));
        });
        if (state.currentResults.length) {
          renderResultsList(getVisibleResults(state.currentResults), 0, false);
          if ((state.filterIndia || state.filterHindi) && state.searchMount) {
            const needEnrich = state.currentResults.slice(0, 18).filter(it => !it._attrHydrated && (!it.countries?.length || !it.languages?.length)).slice(0, 8);
            if (needEnrich.length) {
              const sid = state.searchId;
              const ctrl = state.enrichController || new AbortController();
              if (!state.enrichController) state.enrichController = ctrl;
              withCap(Promise.allSettled(needEnrich.map(it => {
                it._attrHydrated = true;
                return enrichCardFast(it, ctrl.signal);
              })), 2400).then(() => {
                if (sid === state.searchId && state.searchMount) {
                  renderResultsList(getVisibleResults(state.currentResults), 0, false);
                }
              }).catch(() => {});
            }
          }
        }
        return;
      }
      const fb = e.target.closest("[data-mr-filter]");
      if (fb) {
        state.activeFilter = fb.dataset.mrFilter;
        state.resultsLimit = 0;
        panelEl.querySelectorAll("[data-mr-filter]").forEach(p => p.classList.toggle("active", p === fb));
        if (state.currentResults.length) renderResultsList(getVisibleResults(state.currentResults), 0, false);
        return;
      }
      const tog = e.target.closest("[data-mr-toggle]");
      if (tog) {
        e.stopPropagation();
        const uid = tog.dataset.mrToggle;
        const existing = getUserReqForUid(uid);
        if (existing) deleteMovieRequest(existing, false, tog);
        else {
          const f = state.currentResults.find(x => x.uid === uid);
          if (f) {
            const unrel = getUnreleasedInfo(f);
            if (unrel.blocked) {
              showToast(unrel.msg, 4600);
              return;
            }
            if (isBulkSeriesItem(f)) {
              showToast("📺 1 episode = 1 credit. Episode list se single episode select karein.", 3800);
              openDetailSheet(f, false, { scrollToEpisodes: true });
            } else {
              submitMovieRequest(f, "", { anchorEl: tog });
            }
          }
        }
        return;
      }
      const card = e.target.closest(".mr-card[data-mr-uid]");
      if (card) {
        const f = state.currentResults.find(x => x.uid === card.dataset.mrUid);
        if (f) openDetailSheet(f);
      }
    };

    if (inputEl.value.trim().length >= 1 && !state.currentResults.length) runSearch(inputEl.value, false);
    else if (state.currentResults.length) renderResultsList(getVisibleResults(state.currentResults), 0, false);
    else renderSearchHome();
    if (!trendingFeed.loaded) loadTrendingFeeds();
  }

  let _heroStretchTmp1 = null, _heroStretchTmp2 = null, _heroStretchTmp3 = null;
  function paintHeroStretchCanvas(slideEl, imgEl) {
    const cvs = slideEl?.querySelector("[data-mr-hero-bg-stretch]");
    if (!cvs || !imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;
    try {
      const nw = imgEl.naturalWidth, nh = imgEl.naturalHeight;
      if (!_heroStretchTmp1) {
        _heroStretchTmp1 = document.createElement("canvas");
        _heroStretchTmp1.width = 16;
        _heroStretchTmp1.height = 48;
      }
      if (!_heroStretchTmp2) {
        _heroStretchTmp2 = document.createElement("canvas");
        _heroStretchTmp2.width = 4;
        _heroStretchTmp2.height = 24;
      }
      if (!_heroStretchTmp3) {
        _heroStretchTmp3 = document.createElement("canvas");
        _heroStretchTmp3.width = cvs.width || 48;
        _heroStretchTmp3.height = cvs.height || 64;
      }
      const c1 = _heroStretchTmp1.getContext("2d");
      const c2 = _heroStretchTmp2.getContext("2d");
      const c3 = _heroStretchTmp3.getContext("2d");
      const out = cvs.getContext("2d");
      if (!c1 || !c2 || !c3 || !out) return;
      if (_heroStretchTmp3.width !== cvs.width) _heroStretchTmp3.width = cvs.width;
      if (_heroStretchTmp3.height !== cvs.height) _heroStretchTmp3.height = cvs.height;
      c1.imageSmoothingEnabled = true;
      c2.imageSmoothingEnabled = true;
      c3.imageSmoothingEnabled = true;
      out.imageSmoothingEnabled = true;
      // Seamless progressive blur-stretch from 0px screen edge to the image seam (zero hard step).
      const spanW = Math.max(12, Math.round(nw * 0.18));
      const farW = Math.max(6, Math.round(nw * 0.09));
      c1.clearRect(0, 0, 16, 48);
      c1.save();
      c1.translate(16, 0);
      c1.scale(-1, 1);
      c1.drawImage(imgEl, 0, 0, spanW, nh, 0, 0, 16, 48);
      c1.restore();
      c2.clearRect(0, 0, 4, 24);
      c2.save();
      c2.translate(4, 0);
      c2.scale(-1, 1);
      c2.drawImage(imgEl, 0, 0, farW, nh, 0, 0, 4, 24);
      c2.restore();
      const cw = cvs.width, ch = cvs.height;
      c3.globalCompositeOperation = "source-over";
      c3.clearRect(0, 0, cw, ch);
      c3.drawImage(_heroStretchTmp1, 0, 0, 16, 48, 0, 0, cw, ch);
      c3.globalCompositeOperation = "destination-in";
      const grad = c3.createLinearGradient(0, 0, cw, 0);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.42, "rgba(0,0,0,0.28)");
      grad.addColorStop(0.76, "rgba(0,0,0,0.78)");
      grad.addColorStop(1, "rgba(0,0,0,1)");
      c3.fillStyle = grad;
      c3.fillRect(0, 0, cw, ch);
      c3.globalCompositeOperation = "source-over";
      out.clearRect(0, 0, cw, ch);
      out.globalAlpha = 1;
      out.drawImage(_heroStretchTmp2, 0, 0, 4, 24, 0, 0, cw, ch);
      out.drawImage(_heroStretchTmp3, 0, 0, cw, ch, 0, 0, cw, ch);
      cvs.dataset.mrPaintedSrc = imgEl.currentSrc || imgEl.getAttribute("src") || "";
    } catch {}
  }
  function mountPortalFooterDock(footEl, getScrollerFn, suffix) {
    if (!footEl) return () => {};
    if (!footEl.dataset.mrDockInit) {
      footEl.dataset.mrDockInit = "1";
      footEl.innerHTML = `<div class="mr-foot-theme-slot" data-mr-foot-theme></div><button type="button" class="mr-dock-top-btn" data-mr-dock-top aria-label="Back to top" title="Back to top"><span class="mr-dock-ring-wrap"><svg class="mr-dock-ring" viewBox="0 0 24 24" aria-hidden="true"><circle class="mr-dock-ring-track" cx="12" cy="12" r="9.5"></circle><circle class="mr-dock-ring-prog" data-mr-dock-ring cx="12" cy="12" r="9.5" stroke-dasharray="59.69" stroke-dashoffset="59.69"></circle></svg><svg class="mr-dock-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6M12 8v10"></path></svg></span><span>Top</span></button>`;
      const themeSlot = footEl.querySelector("[data-mr-foot-theme]");
      const mirror = window.createThemeSwitchMirror?.(`night-mode-checkbox-mr-${suffix || "portal"}`);
      if (themeSlot && mirror) themeSlot.appendChild(mirror);
      const topBtn = footEl.querySelector("[data-mr-dock-top]");
      const ringEl = footEl.querySelector("[data-mr-dock-ring]");
      const circum = 59.69;
      let rafId = 0;
      let lastActive = false;
      const sync = () => {
        rafId = 0;
        if (!footEl.isConnected) return;
        const sc = getScrollerFn?.();
        const top = Math.max(0, Number(sc?.scrollTop) || 0);
        const max = sc ? Math.max(0, sc.scrollHeight - sc.clientHeight) : 0;
        const active = max > 0 && top > 24;
        if (active !== lastActive) {
          lastActive = active;
          topBtn?.classList.toggle("is-active", active);
        }
        if (ringEl) {
          const prog = max > 0 ? Math.min(1, top / max) : 0;
          ringEl.style.strokeDashoffset = (circum * (1 - prog)).toFixed(2);
        }
      };
      const sched = () => {
        const sc = getScrollerFn?.();
        if (sc && footEl.isConnected) {
          const active = (sc.scrollHeight > sc.clientHeight) && sc.scrollTop > 24;
          if (active !== lastActive) {
            lastActive = active;
            topBtn?.classList.toggle("is-active", active);
          }
        }
        if (!rafId) rafId = requestAnimationFrame(sync);
      };
      footEl.parentElement?.addEventListener("scroll", sched, { capture: true, passive: true });
      window.addEventListener("resize", sched, { passive: true });
      topBtn?.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const sc = getScrollerFn?.();
        if (!sc) return;
        try {
          if (typeof sc.scrollTo === "function") sc.scrollTo({ top: 0, behavior: "smooth" });
          else sc.scrollTop = 0;
        } catch { sc.scrollTop = 0; }
        sched();
      });
      footEl._syncDock = sync;
    }
    const syncFn = footEl._syncDock || (() => {});
    syncFn();
    return syncFn;
  }

  // ---------- Portal Overlay (Home Search & Request List) ----------
  function handlePortalOverlayDismiss() {
    if (searchReturnContext) returnFromSearchOverlay();
    else closePortalOverlay();
  }
  function ensurePortalOverlay() {
    let ov = document.getElementById("movie-portal-overlay");
    if (ov) return ov;
    ov = document.createElement("div");
    ov.id = "movie-portal-overlay";
    ov.className = "hidden";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("data-ui-overlay", "true");
    ov.innerHTML = `<div class="mr-ambient-glow" aria-hidden="true"></div><div class="mr-overlay-head" data-mr-ov-head></div><div class="mr-inline-mount" data-mr-ov-body></div><div class="mr-portal-foot" data-mr-portal-foot="ov"></div>`;
    ov.addEventListener("click", (e) => { if (e.target === ov) handlePortalOverlayDismiss(); });
    document.body.appendChild(ov);
    ov._syncDock = mountPortalFooterDock(ov.querySelector("[data-mr-portal-foot='ov']"), () => (ov.querySelector("[data-mr-req-panel] .mr-scroll")) || ov.querySelector(".mr-scroll"), "overlay");
    return ov;
  }
  function clearSearchState(clearDom = false) {
    stopSearchTileLoading();
    state.lastQuery = "";
    state.currentResults = [];
    state.resultsLimit = 0;
    state.activeSort = "best";
    state.activeFilter = "all";
    state.filterIndia = false;
    state.filterHindi = false;
    if (clearDom) {
      if (state.activeInput) state.activeInput.value = "";
      state.activeClearBtn?.classList.remove("visible");
      if (state.searchMount) resetSearchUI();
    }
  }
  function returnFromSearchOverlay() {
    const ctx = searchReturnContext;
    searchReturnContext = null;
    if (!ctx) { closePortalOverlay(); return false; }
    clearBannerQuotaTimer();
    if (state.activeController) state.activeController.abort();
    if (state.enrichController) state.enrichController.abort();
    clearTimeout(state.debounceTimer);
    clearSearchState(true);
    const ov = document.getElementById("movie-portal-overlay");
    if (ctx.type === "requests") {
      openRequestsView({ skipPush: true });
      return true;
    }
    if (ctx.type === "detail") {
      const sh = document.getElementById("movie-detail-sheet");
      if (ctx.detailOpenedFromRequests) {
        openRequestsView({ skipPush: true, backgroundPaused: true });
      } else if (ov) {
        ov.classList.add("hidden");
        state.mode = null;
        state.searchMount = null;
        state.activeInput = null;
        state.activeClearBtn = null;
      }
      if (sh && state.activeDetailItem) {
        sh.classList.remove("hidden");
        detailOpenedFromRequests = Boolean(ctx.detailOpenedFromRequests);
        refreshVisibleQuotaUI();
        sh._syncDock?.();
      }
      window.SceneActivity?.refresh?.();
      window.SharedJumpTop?.schedule?.();
      return true;
    }
    closePortalOverlay();
    return true;
  }
  function closePortalOverlay() {
    searchReturnContext = null;
    closeDetailSheet();
    clearBannerQuotaTimer();
    stopRequestThemeObserver?.();
    stopRequestThemeObserver = null;
    stopGlobalPosterTicker();
    stopScoreFlipTicker();
    const ov = document.getElementById("movie-portal-overlay");
    if (!ov || ov.classList.contains("hidden")) return;
    if (state.activeController) state.activeController.abort();
    if (state.enrichController) state.enrichController.abort();
    clearTimeout(state.debounceTimer);
    clearSearchState(true);
    ov.classList.add("hidden");
    ov.classList.remove("is-bg-paused");
    if (state.mode === "home-search" || state.mode === "requests") {
      state.mode = null;
      state.searchMount = null;
      state.activeInput = null;
      state.activeClearBtn = null;
    }
    window.SceneActivity?.refresh?.();
    window.SharedJumpTop?.schedule?.();
  }

  function closeSubjectSearch() {
    const popup = document.getElementById("subject-overview-popup");
    if (!popup) return false;
    const pill = popup.querySelector(".subject-popup-pill");
    const wasOpen = popup.classList.contains("is-movie-search-open") || pill?.classList.contains("is-movie-search-open");
    if (!wasOpen) return false;
    popup.classList.remove("is-movie-search-open", "has-credits");
    pill?.classList.remove("is-movie-search-open");
    pill?.querySelector(".mr-pill-search-wrap")?.remove();
    pill?.parentElement?.querySelector("[data-mr-quota-search]")?.remove();
    const mp = popup.querySelector("#movie-inline-panel");
    if (mp) { mp.classList.add("hidden"); mp.innerHTML = ""; }
    return true;
  }
  function openSubjectSearch(opts = {}) {
    openHomeSearch(opts);
  }

  // ---------- Unified Trending Search Overlay (Single Search Bar Everywhere) ----------
  function openHomeSearch(opts = {}) {
    const optObj = (opts && typeof opts === "object") ? opts : {};
    const prefill = String(optObj.prefill || "").trim();
    const returnTo = optObj.returnTo || (state.mode === "requests" ? "requests" : null);
    if (returnTo === "detail") {
      const sh = document.getElementById("movie-detail-sheet");
      sh?.classList.add("hidden");
      searchReturnContext = { type: "detail", detailOpenedFromRequests };
    } else if (returnTo === "requests") {
      searchReturnContext = { type: "requests" };
    } else {
      searchReturnContext = null;
    }
    closeSubjectSearch();
    const ov = ensurePortalOverlay();
    ov.classList.remove("is-bg-paused");
    const head = ov.querySelector("[data-mr-ov-head]");
    const body = ov.querySelector("[data-mr-ov-body]");
    clearSearchState(false);
    const closeLabel = searchReturnContext?.type === "detail"
      ? "Back to show"
      : (searchReturnContext?.type === "requests" ? "Back to requests" : "Close search");
    head.innerHTML = `<div class="mr-search-credit-shell"><div class="mr-overlay-pill is-movie-search-open">${buildSearchPillMarkup()}<button type="button" class="mr-circle-btn is-close" data-mr-close-ov aria-label="${closeLabel}" title="${closeLabel}">×</button></div><div class="mr-det-quota-bar hidden" data-mr-quota-search></div></div>`;
    body.innerHTML = buildSearchPanelMarkup(false);
    ov.classList.remove("hidden");
    state.mode = "home-search";
    head.querySelector("[data-mr-close-ov]").onclick = handlePortalOverlayDismiss;
    const inp = head.querySelector(".mr-pill-input");
    const clr = head.querySelector(".mr-pill-clear");
    if (inp) inp.value = prefill;
    clr?.classList.toggle("visible", Boolean(prefill));
    attachSearchEvents(body, inp, clr, head.querySelector(".mr-pill-go"));
    if (prefill && optObj.autoSearch !== false) {
      runSearch(prefill, true);
    }
    refreshVisibleQuotaUI();
    pushPortalHistory("movie-search-home");
    syncBannerQuotaTimer();
    ensureQuotaSynced();
    ov._syncDock?.();
    window.SceneActivity?.refresh?.();
    window.SharedJumpTop?.schedule?.();
    if (!prefill || optObj.autoSearch === false) {
      try { inp?.focus({ preventScroll: true }); } catch {}
      setTimeout(() => { try { if (inp && document.activeElement !== inp) inp.focus({ preventScroll: true }); } catch {} }, 60);
    }
  }

  // ---------- Requests Overlay (User & Admin) ----------
  function openRequestsView(opts = {}) {
    if (!opts?.backgroundPaused) closeDetailSheet();
    searchReturnContext = null;
    const ov = ensurePortalOverlay();
    const head = ov.querySelector("[data-mr-ov-head]");
    const body = ov.querySelector("[data-mr-ov-body]");
    const prevLoadedImgs = collectLoadedImgMap(body);
    clearSearchState(false);
    head.innerHTML = `<div class="mr-search-credit-shell"><div class="mr-overlay-pill is-movie-search-open">${buildSearchPillMarkup({ inputAttr: "data-mr-req-search", clearAttr: "data-mr-req-clear", goAttr: "data-mr-req-go" })}<button type="button" class="mr-circle-btn" data-mr-req-refresh aria-label="Refresh requests" title="Refresh">${ICON_REFRESH}</button><button type="button" class="mr-circle-btn is-close" data-mr-close-ov aria-label="Close requests">×</button></div><div class="mr-det-quota-bar hidden" data-mr-quota-req></div></div>`;
    body.innerHTML = `<div class="mr-panel-root" data-mr-req-panel></div>`;
    ov.classList.remove("hidden");
    ov.classList.toggle("is-bg-paused", Boolean(opts?.backgroundPaused));
    state.mode = "requests";
    if (!opts?.skipPush) pushPortalHistory("movie-requests");

    const reqInp = head.querySelector("[data-mr-req-search]");
    const reqGo = head.querySelector("[data-mr-req-go]");
    const launchReqSearch = (autoSearch = false) => {
      const val = String(reqInp?.value || "");
      if (reqInp) reqInp.value = "";
      openHomeSearch({ prefill: val, autoSearch, returnTo: "requests" });
    };
    reqInp.addEventListener("click", () => launchReqSearch(false));
    reqInp.addEventListener("input", () => { if (reqInp.value.trim()) launchReqSearch(false); });
    reqGo.addEventListener("click", () => launchReqSearch(true));

    head.querySelector("[data-mr-close-ov]").onclick = closePortalOverlay;
    head.querySelector("[data-mr-req-refresh]").onclick = () => syncRequestsFromCloud();
    renderRequestsContent({ imgPool: prevLoadedImgs });
    refreshVisibleQuotaUI();
    ensureQuotaSynced();
    ov._syncDock?.();
    window.SceneActivity?.refresh?.();
    window.SharedJumpTop?.schedule?.();
    syncRequestsFromCloud();
    window.MovieSheetSync?.refreshIndex?.().then(() => {
      if (state.mode === "requests" && document.getElementById("movie-portal-overlay") && !document.getElementById("movie-portal-overlay").classList.contains("hidden")) {
        renderRequestsContent();
      }
    }).catch(() => {});
  }

  let detailEpLayoutRaf = 0;
  let _plotMeasureCtx = null;
  function getPlotMeasureCtx(plotEl) {
    if (!_plotMeasureCtx) {
      const cv = document.createElement("canvas");
      _plotMeasureCtx = cv.getContext("2d");
    }
    try {
      const cs = window.getComputedStyle(plotEl);
      _plotMeasureCtx.font = `${cs.fontWeight || "400"} ${cs.fontSize || "11px"} ${cs.fontFamily || "sans-serif"}`;
    } catch {}
    return _plotMeasureCtx;
  }
  function syncSingleLineTitleBoxes(rootEl) {
    if (!rootEl || !rootEl.isConnected) return;
    const boxes = [...rootEl.querySelectorAll("[data-mr-ep-title-scroll]")];
    if (!boxes.length) return;
    // Phase 1: Batch reset classes so reads happen cleanly without interleaved writes
    const plans = [];
    for (const box of boxes) {
      box.classList.remove("is-overflowing");
    }
    // Phase 2: Pure Read pass
    for (const box of boxes) {
      const clip = box.querySelector(".mr-ep-name-clip") || box;
      const clipW = clip.clientWidth;
      if (clipW <= 0) continue;
      const hit = box.querySelector(".mr-ep-name-hit");
      if (!hit) continue;
      const singleW = Math.ceil(hit.scrollWidth);
      plans.push({ box, overflow: singleW > clipW + 2, loopDist: singleW + 28 });
    }
    // Phase 3: Pure Write pass
    for (const p of plans) {
      if (p.overflow) {
        p.box.style.setProperty("--mr-ep-loop-dx", `-${p.loopDist}px`);
        p.box.style.setProperty("--mr-ep-dur", `${Math.max(4.5, Math.min(14, p.loopDist / 34)).toFixed(2)}s`);
        p.box.classList.add("is-overflowing");
      } else {
        p.box.style.removeProperty("--mr-ep-loop-dx");
        p.box.style.removeProperty("--mr-ep-dur");
      }
    }
  }
  function setFloatPlotText(plotEl, textVal, linkLabel, isLess) {
    plotEl.textContent = "";
    plotEl.appendChild(document.createTextNode(textVal));
    if (linkLabel) {
      const lnk = document.createElement("span");
      lnk.className = `mr-plot-more-link${isLess ? " is-less" : ""}`;
      lnk.textContent = linkLabel;
      plotEl.appendChild(lnk);
    }
  }
  function updateHydratedPlotEl(plotEl, nextText) {
    if (!plotEl) return false;
    const clean = String(nextText || "").trim();
    const curFull = String(plotEl.dataset.mrFullPlot || plotEl.textContent || "").trim();
    if (!clean || (!plotEl.classList.contains("is-empty") && clean.length <= curFull.length)) return false;
    plotEl.dataset.mrFullPlot = clean;
    delete plotEl._mrTrimCache;
    plotEl.textContent = clean;
    plotEl.classList.remove("is-empty");
    return true;
  }
  function applyOneFloatFlowBlock(flow, imgSel, plotSel, fallbackLineH = 14) {
    if (!flow || !flow.isConnected) return;
    const img = flow.querySelector(imgSel);
    const plot = flow.querySelector(plotSel);
    if (!plot || plot.classList.contains("is-empty")) {
      flow.style.removeProperty("--mr-flow-max");
      return;
    }
    if (plot.dataset.mrFullPlot === undefined) plot.dataset.mrFullPlot = String(plot.textContent || "").trim();
    const fullText = String(plot.dataset.mrFullPlot || "").trim();
    if (!fullText) {
      flow.style.removeProperty("--mr-flow-max");
      return;
    }
    const flowRect = flow.getBoundingClientRect();
    const imgRect = img ? img.getBoundingClientRect() : null;
    const plotRect = plot.getBoundingClientRect();
    if (!imgRect || imgRect.height <= 0 || plotRect.width <= 0) return;
    const plotCs = window.getComputedStyle(plot);
    const imgCs = window.getComputedStyle(img);
    const lineH = parseFloat(plotCs.lineHeight || "") || fallbackLineH;
    const imgMarginB = parseFloat(imgCs.marginBottom || "") || 0;
    const imgMarginR = parseFloat(imgCs.marginRight || "") || 8;
    const imgTopRel = Math.max(0, imgRect.top - flowRect.top);
    const plotTopRel = Math.max(0, plotRect.top - flowRect.top);
    const floatBottom = imgTopRel + imgRect.height + imgMarginB;
    const linesAboveBelow = floatBottom > plotTopRel + 2 ? Math.max(0, Math.ceil((floatBottom - plotTopRel - 1) / lineH)) : 0;
    const targetLines = linesAboveBelow + 1;
    const flowMax = Math.max(Math.ceil(imgTopRel + imgRect.height + 2), Math.floor(plotTopRel + targetLines * lineH));
    flow.style.setProperty("--mr-flow-max", `${flowMax}px`);

    const isExpanded = flow.classList.contains("is-flow-expanded")
      || Boolean(flow.closest(".mr-req-ep-card.is-ep-expanded, .mr-ep-card.expanded"));
    const cacheKey = `${flowMax}:${Math.round(plotRect.width)}:${fullText.length}`;
    let cache = plot._mrTrimCache && plot._mrTrimCache.key === cacheKey ? plot._mrTrimCache : null;
    if (!cache) {
      plot.textContent = fullText;
      const fullTopRel = Math.max(0, plot.getBoundingClientRect().top - flowRect.top);
      const fullH = plot.scrollHeight || plot.getBoundingClientRect().height;
      const overflows = fullTopRel + fullH > flowMax + 2;
      let trimmed = fullText;
      if (overflows) {
        const words = fullText.split(/\s+/).filter(Boolean);
        if (words.length > 1) {
          // Canvas pre-estimation narrows the word cut window to ~1-3 DOM height checks instead of ~10 reflows
          const ctx = getPlotMeasureCtx(plot);
          const narrowW = Math.max(48, plotRect.width - imgRect.width - imgMarginR - 4);
          const fullW = Math.max(80, plotRect.width - 4);
          const sideLines = Math.max(1, linesAboveBelow);
          const availTextPx = sideLines * narrowW + Math.max(0, fullW - 68);
          let estIdx = 1;
          let accPx = 0;
          if (ctx) {
            const spacePx = ctx.measureText(" ").width || 3.5;
            for (let w = 0; w < words.length; w++) {
              accPx += ctx.measureText(words[w]).width + spacePx;
              if (accPx <= availTextPx * 0.96) estIdx = w + 1;
              else break;
            }
          } else {
            estIdx = Math.max(1, Math.min(words.length - 1, Math.floor(words.length * 0.45)));
          }

          plot.textContent = "";
          const txtNode = document.createTextNode("");
          const moreSpan = document.createElement("span");
          moreSpan.className = "mr-plot-more-link";
          moreSpan.textContent = "read more";
          plot.appendChild(txtNode);
          plot.appendChild(moreSpan);

          const fitsAt = (idx) => {
            const prefix = words.slice(0, idx).join(" ").replace(/[.,;:\s]+$/, "");
            txtNode.nodeValue = `${prefix}... `;
            return fullTopRel + (plot.scrollHeight || plot.getBoundingClientRect().height) <= flowMax + 1;
          };

          let lo = 1, hi = words.length - 1, best = 0;
          if (estIdx >= 1 && estIdx < words.length) {
            if (fitsAt(estIdx)) { best = estIdx; lo = estIdx + 1; hi = Math.min(words.length - 1, estIdx + 10); }
            else { hi = estIdx - 1; lo = Math.max(1, estIdx - 12); }
          }
          if (lo > 1 && !fitsAt(lo)) lo = 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (fitsAt(mid)) { best = mid; lo = mid + 1; }
            else { hi = mid - 1; }
          }
          trimmed = best > 0 ? `${words.slice(0, best).join(" ").replace(/[.,;:\s]+$/, "")}... ` : "... ";
        } else {
          trimmed = `${fullText.slice(0, Math.max(12, Math.floor(fullText.length * 0.5))).trim()}... `;
        }
      }
      cache = { key: cacheKey, overflows, trimmed };
      plot._mrTrimCache = cache;
    }
    plot.classList.toggle("is-trunc", Boolean(cache.overflows));
    if (!cache.overflows) {
      if (plot.textContent !== fullText || plot.querySelector(".mr-plot-more-link")) plot.textContent = fullText;
    } else if (isExpanded) {
      setFloatPlotText(plot, `${fullText} `, "show less", true);
    } else {
      setFloatPlotText(plot, cache.trimmed, "read more", false);
    }
  }
  function clampFloatFlowBlocks(rootEl, containerSel, imgSel, plotSel, fallbackLineH = 14) {
    if (!rootEl || !rootEl.isConnected) return;
    const list = [...rootEl.querySelectorAll(containerSel)];
    const immediate = list.slice(0, 12);
    for (const flow of immediate) applyOneFloatFlowBlock(flow, imgSel, plotSel, fallbackLineH);
    if (list.length > 12) {
      const rest = list.slice(12);
      const stepRest = () => {
        if (!rootEl.isConnected) return;
        const batch = rest.splice(0, 12);
        for (const flow of batch) {
          if (flow.isConnected) applyOneFloatFlowBlock(flow, imgSel, plotSel, fallbackLineH);
        }
        if (rest.length) requestAnimationFrame(stepRest);
      };
      requestAnimationFrame(stepRest);
    }
  }
  function syncDetailEpLayouts(rootEl) {
    if (!rootEl || !rootEl.isConnected) return;
    syncSingleLineTitleBoxes(rootEl);
    clampFloatFlowBlocks(rootEl, ".mr-ep-card .mr-ep-flow", ".mr-ep-thumb", ".mr-ep-plot", 14);
  }
  function scheduleDetailEpLayoutSync(rootEl) {
    if (!rootEl || !rootEl.isConnected) return;
    if (detailEpLayoutRaf) cancelAnimationFrame(detailEpLayoutRaf);
    detailEpLayoutRaf = requestAnimationFrame(() => {
      detailEpLayoutRaf = 0;
      syncDetailEpLayouts(rootEl);
    });
  }

  function formatSummaryForCopy(item) {
    const st = item.status || "pending";
    const parts = [getTitleTypeLabel(item).toUpperCase()].filter(Boolean);
    if (item.seasonNum && item.episodeNum) parts.push(`S${String(item.seasonNum).padStart(2, "0")}E${String(item.episodeNum).padStart(2, "0")}`);
    if (item.rating) parts.push(`★${Number(item.rating).toFixed(1)}`);
    if (item.age?.short) parts.push(item.age.short);
    return `${item.title}${item.year ? ` (${item.year})` : ""} [${st.toUpperCase()}]${item.requester ? ` — by ${item.requester}` : ""}\n${parts.join(" · ")}${item.adminMessage ? `\nAdmin: ${item.adminMessage}` : ""}`;
  }
  function copyText(text, okMsg = "Copied!") {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
    else fallbackCopy(text, okMsg);
  }
  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); showToast(okMsg); } catch { showToast("Copy failed"); }
    ta.remove();
  }

  function renderRequestsContent(renderOpts = {}) {
    const panel = document.querySelector("[data-mr-req-panel]");
    if (!panel) return;
    savedRequests = pruneExpired(savedRequests);
    const admin = isAdminNow();
    const myKey = currentStudentName().normalize("NFKC").replace(/\s+/g, "").toLowerCase();
    const baseList = admin ? savedRequests : savedRequests.filter(r => !r.requesterKey || r.requesterKey === myKey);
    const unreadNotifCount = admin ? movieNotifs.filter(n => !n.read).length : 0;
    const sheetMatchSigFor = (imdbId, sNum, eNum) => {
      const ms = window.MovieSheetSync?.getMatchesForShow?.(imdbId, sNum, eNum) || [];
      return ms.slice(0, 6).map(m => `${m.url || ""}|${m.label || ""}|${m.size || ""}|${m.driveId || ""}`).join(",");
    };
    const seenSigs = new Set();
    const reqSig = [
      admin ? 1 : 0,
      myKey,
      state.activeReqFilter,
      state.adminNameFilter,
      unreadNotifCount,
      admin ? movieNotifs.slice(0, 12).map(n => `${n.id}:${n.read ? 1 : 0}:${n.expiresAt || 0}`).join(",") : "",
      baseList.map(r => {
        const isEp = r.type === "episode" || Boolean(r.seasonNum && r.episodeNum);
        const hK = `reqh_${r.imdbId || normStr(isEp ? (r.parentShow || r.title) : r.title)}`;
        const hMeta = enrichCache.get(hK);
        const epHyd = isEp ? epHydrateCache.get(`${r.imdbId || normStr(r.parentShow || r.title)}_s${Number(r.seasonNum || 1)}_e${Number(r.episodeNum || 1)}`) : null;
        let smSig = "";
        const smKey = `${r.imdbId || ""}|${r.seasonNum || ""}|${r.episodeNum || ""}`;
        if (r.imdbId && !seenSigs.has(smKey)) {
          seenSigs.add(smKey);
          smSig = isEp
            ? `${sheetMatchSigFor(r.imdbId, r.seasonNum, r.episodeNum)}~${sheetMatchSigFor(r.imdbId, r.seasonNum, null)}`
            : sheetMatchSigFor(r.imdbId, null, null);
        }
        return `${r.id}|${r.status || ""}|${r.title || ""}|${r.parentShow || ""}|${r.poster || ""}|${r.parentPoster || ""}|${r.seasonNum || ""}|${r.episodeNum || ""}|${r.rating || ""}|${r.tagline || ""}|${r.adminMessage || ""}|${r.userNote || ""}|${r._pendingSync ? 1 : 0}|${r.expiresAt || ""}|${String(r.plot || "").length}|${String(r.parentPlot || "").length}|${hMeta ? (hMeta.tagline || "") + ":" + (hMeta.rating || "") + ":" + String(hMeta.plot || "").length : ""}|${epHyd ? (epHyd.rating || "") + ":" + String(epHyd.plot || "").length : ""}|${smSig}`;
      }).join(";")
    ].join("||");
    if (!renderOpts.force && panel._lastReqSig === reqSig && panel.querySelector(".mr-kpi-grid")) return;
    panel._lastReqSig = reqSig;
    const prevReqScrollTop = panel.querySelector("[data-mr-req-list]")?.scrollTop || 0;
    const counts = { total: baseList.length, pending: 0, approved: 0, disapproved: 0 };
    baseList.forEach(r => { if (r.status === "approved") counts.approved++; else if (r.status === "disapproved") counts.disapproved++; else counts.pending++; });
    const dotCls = (state.reqSyncStatus === "offline" || state.reqLoading) ? "warn" : (state.reqSyncStatus === "error" ? "err" : "");
    const rawNote = String(state.reqSyncNote || "").trim();
    const hasSyncErr = state.reqLoading || state.reqSyncStatus === "offline" || state.reqSyncStatus === "error";
    const syncText = state.reqLoading
      ? "Syncing..."
      : (hasSyncErr
        ? (/failed to fetch|load failed|networkerror/i.test(rawNote) ? "Cloud offline" : (rawNote || "Offline"))
        : "");

    const renderStatusAnimSVG = (st) => {
      if (st === "approved") {
        return `<svg class="mr-status-svg is-approved" width="11" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle class="mr-st-ring" cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path class="mr-st-check" d="M4.8 8.3 L7.1 10.6 L11.4 5.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" pathLength="10" stroke-dasharray="10"/></svg>`;
      }
      if (st === "disapproved" || st === "rejected") {
        return `<svg class="mr-status-svg is-rejected" width="11" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle class="mr-st-ring" cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path class="mr-st-x1" d="M5.4 5.4 L10.6 10.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" pathLength="10" stroke-dasharray="10"/><path class="mr-st-x2" d="M10.6 5.4 L5.4 10.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" pathLength="10" stroke-dasharray="10"/></svg>`;
      }
      return `<svg class="mr-sand-svg" width="11" height="12" viewBox="0 0 16 18" aria-hidden="true" focusable="false"><rect x="2.4" y="1" width="11.2" height="1.7" rx="0.85" fill="currentColor"/><rect x="2.4" y="15.3" width="11.2" height="1.7" rx="0.85" fill="currentColor"/><path d="M4.1 2.7 L11.9 2.7 L11.9 5 L8.9 9 L11.9 13 L11.9 15.3 L4.1 15.3 L4.1 13 L7.1 9 L4.1 5 Z" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/><g class="mr-sand-top"><path d="M4.9 3.7 L11.1 3.7 L8 8.1 Z" fill="currentColor"/></g><rect class="mr-sand-stream" x="7.5" y="8.2" width="1" height="5.8" rx="0.5" fill="currentColor"/><g class="mr-sand-bot"><path d="M8 9.9 L11.1 14.3 L4.9 14.3 Z" fill="currentColor"/></g></svg>`;
    };
    const renderStatusBadgeHTML = (st, opts = {}) => {
      const normSt = st === "approved" ? "approved" : (st === "disapproved" ? "disapproved" : "pending");
      const word = normSt === "approved" ? "Approved" : (normSt === "disapproved" ? "Rejected" : "Pending");
      const cnt = Number(opts.count || 0);
      const showCnt = cnt > 0 && (Boolean(opts.forceCount) || cnt > 1);
      const title = opts.title || (cnt > 0 ? `${cnt} ${word}` : word);
      const countPart = showCnt ? `<b class="mr-sand-cnt">${cnt}</b>` : "";
      return `<span class="mr-req-status is-xs ${normSt} is-sandclock${showCnt ? " has-st-cnt" : ""}" role="img" aria-label="${esc(title)}" title="${esc(title)}">${renderStatusAnimSVG(normSt)}${countPart}</span>`;
    };

      const buildCardsHtml = () => {
      const nameFilter = state.adminNameFilter.trim().toLowerCase();
      const visible = baseList.filter(r => {
        if (state.activeReqFilter !== "all" && (r.status || "pending") !== state.activeReqFilter) return false;
        if (admin && nameFilter && !`${r.requester || ""} ${r.title || ""} ${r.parentShow || ""}`.toLowerCase().includes(nameFilter)) return false;
        return true;
      });
      if (!visible.length) {
        return `<div class="mr-empty-hero">
          <div class="mr-empty-ico is-ticket">${ICON_LIST}</div>
          <div class="mr-center-title">${baseList.length ? "Is status mein koi request nahi" : "Abhi koi active request nahi hai"}</div>
          <div class="mr-center-desc">${admin ? "Jab koi student movie, series ya episode request karega, uska naam aur details yahan turant dikhengi." : "Apni pasand ki movie ya web series ka episode dhoondhein aur + Request Now dabayein (1 episode = 1 credit)."}</div>
          ${!baseList.length ? `<button type="button" class="mr-btn mr-cta-req primary" style="margin-top:6px;flex:0 0 auto;padding:0 18px;height:36px;" data-mr-empty-discover>Discover Shows</button>` : ""}
        </div>`;
      }

      // Group same web-series episode requests into ONE parent Series card with attached Season/Episode cards
      const entries = [];
      const seriesMap = new Map();
      for (const req of visible) {
        const isEp = req.type === "episode" || Boolean(req.seasonNum && req.episodeNum);
        if (!isEp) {
          entries.push({ kind: "single", req });
          continue;
        }
        const showBase = String(req.imdbId || normStr(req.parentShow || req.title)).toLowerCase();
        const grpKey = admin ? `${req.requesterKey || ""}::${showBase}` : showBase;
        let grp = seriesMap.get(grpKey);
        if (!grp) {
          grp = {
            kind: "series",
            key: grpKey,
            imdbId: req.imdbId || "",
            showTitle: req.parentShow || req.title,
            poster: req.parentPoster || req.poster || "",
            year: req.parentYear || req.year || null,
            age: req.age || null,
            genres: Array.isArray(req.genres) && req.genres.length ? req.genres : [],
            rating: req.rating || null,
            parentPlot: req.parentPlot || "",
            requester: req.requester || "User",
            requesterKey: req.requesterKey || "",
            firstReq: req,
            episodes: [],
            latestCreatedAt: 0,
            earliestExp: null
          };
          seriesMap.set(grpKey, grp);
          entries.push(grp);
        }
        grp.episodes.push(req);
        if (req.parentPoster && (!grp.poster || grp.poster === grp.firstReq.poster)) grp.poster = req.parentPoster;
        if (req.parentYear && !grp.year) grp.year = req.parentYear;
        if (req.parentPlot && !grp.parentPlot) grp.parentPlot = req.parentPlot;
        if (!grp.genres.length && req.genres?.length) grp.genres = req.genres;
        if (!grp.age && req.age) grp.age = req.age;
        if (Number(req.createdAt || 0) > grp.latestCreatedAt) grp.latestCreatedAt = Number(req.createdAt || 0);
        const expAt = Number(req.expiresAt || (Number(req.createdAt || 0) + MOVIE_REQ_TTL_MS));
        if (expAt && (!grp.earliestExp || expAt < grp.earliestExp)) grp.earliestExp = expAt;
      }

      const renderPosterCornerRatingHTML = (best, extraAttr = "", cornerCls = "") => {
        const base = "mr-poster-imdb-corner" + (cornerCls ? " " + cornerCls : "");
        if (!best) return extraAttr ? `<span class="${base} is-empty" ${extraAttr}></span>` : "";
        return `<span class="${base} mr-image-rating is-${best.kind}" data-rating-source="${esc(best.source)}" ${extraAttr} aria-label="${esc(best.source)} ${imageRatingText(best)}">${imageRatingText(best)}</span>`;
      };

      const renderSingleCard = (req) => {
        const heroMeta = enrichCache.get(`reqh_${req.imdbId || normStr(req.title)}`) || {};
        const st = req.status || "pending";
        const stLabel = st === "approved" ? "Approved" : (st === "disapproved" ? "Rejected" : "Pending");
        const singleStHtml = renderStatusBadgeHTML(st, { title: stLabel });
        const typeLabel = getMediaTypeLabel(req).toUpperCase();
        const yearStr = req.year ? formatYearDisplay(req) : "";
        const cleanReqAge = sanitizeAgeDisplay(req.age || heroMeta.age);
        const taglineTxt = String(req.tagline || heroMeta.tagline || "").trim();
        const reqBest = [bestRating(req), bestRating(heroMeta)].filter(Boolean).sort((a,b) => ratingRank(a.source) - ratingRank(b.source))[0];
        const ratingVal = reqBest?.value || null;
        const genresArr = (req.genres?.length ? req.genres : (heroMeta.genres || [])).slice(0, 3);
        const showSt = req.statusObj || heroMeta.statusObj || null;
        const mPlotTxt = String([req.plot, heroMeta.plot].filter(Boolean).sort((a, b) => b.length - a.length)[0] || "").trim();
        const genreHtml = genresArr.map(g => `<span class="mr-genre-pill" role="button" tabindex="0" data-mr-open-req="${esc(req.id)}">${esc(g)}</span>`).join("");
        const eyebrowText = [typeLabel, yearStr, req.runtime].filter(Boolean).map(esc).join(" · ");

        const adminMsgBlock = req.adminMessage
          ? `<div class="mr-admin-msg-box ${st}"><b>${admin ? "💬 Message sent to user" : "💬 Admin Message"}</b><span>${esc(req.adminMessage)}</span></div>`
          : "";

        const adminCtrl = admin ? `
        <div class="mr-admin-controls is-ep-compact">
          <input type="text" class="mr-admin-msg-inp" data-mr-msg-for="${esc(req.id)}" value="${esc(req.adminMessage || "")}" placeholder="User ko message likhein (optional)..." />
          <div class="mr-admin-btn-row">
            <button type="button" class="mr-btn approve" data-mr-review="approved" data-mr-id="${esc(req.id)}">✓ Approve</button>
            <button type="button" class="mr-btn disapprove" data-mr-review="disapproved" data-mr-id="${esc(req.id)}">× Rejected</button>
            <button type="button" class="mr-btn danger-icon" data-mr-del="${esc(req.id)}" aria-label="Delete request" title="Delete">${ICON_TRASH}</button>
          </div>
        </div>` : "";

        const userDelBtn = !admin ? `<button type="button" class="mr-ep-del-btn" data-mr-del="${esc(req.id)}" aria-label="Remove" title="Remove request">${ICON_TRASH}</button>` : "";
        let reReqHtml = "";
        if (!admin && st === "disapproved" && req.uid) {
          const cdSt = getShowReqState(req.uid);
          if (cdSt.state === "cooldown") {
            reReqHtml = `<div class="mr-dis-cooldown">Exact 24h baad ${renderWatchHTML(cdSt.remainingMs, `data-mr-dis-cd="${esc(req.uid)}"`)} par firse request kar sakte hain</div>`;
          } else if (cdSt.state === "ready" || cdSt.state === "none") {
            reReqHtml = `<button type="button" class="mr-btn primary mr-rereq-btn" data-mr-rereq="${esc(req.id)}">↻ 24h Poore Hue · Request Again</button>`;
          }
        }
        const sheetMediaHtml = buildSheetMediaButtonsHTML(req.imdbId, null, null, { title: req.title, showTitle: req.title });
        const hKey = req.imdbId || `id_${req.id}`;
        const sHeroMeta = enrichCache.get(`reqh_${req.imdbId || normStr(req.title)}`) || {};
        const reqOwnPortrait = (req.type === "episode") ? req.parentPoster : (req.parentPoster || req.poster);
        const reqPosterList = [...(sHeroMeta.posters || []), ...(req.posters || []), reqOwnPortrait].filter(Boolean);

        return `<article class="mr-req-card is-hero-card status-${st}" data-mr-req-id="${esc(req.id)}" data-mr-hero-key="${esc(hKey)}">
        <div class="mr-req-hero" data-mr-hero-expand="${esc(req.id)}">
          <div class="mr-req-hero-row is-float-flow">
            <div class="mr-req-poster" role="button" tabindex="0" data-mr-open-req="${esc(req.id)}" aria-label="Open ${esc(req.title)} details">
              ${renderPosterInner(reqPosterList, req.title, yearStr || req.type, 240, req.imdbId, req, { eager: true })}
              ${posterRatingStripHTML({ imdbId: req.imdbId, uid: req.uid, rating: req.rating, ratingSource: req.ratingSource, ratings: [...(req.ratings || []), ...(heroMeta.ratings || []), ...(heroMeta.rating ? [{ source: heroMeta.ratingSource, value: heroMeta.rating }] : [])] }, { compact: true })}
            </div>
            <div class="mr-req-hero-top">
              <div class="mr-req-top-left">
                ${singleStHtml}
                ${admin ? `<span class="mr-req-user-pill" data-mr-user-scroll><span class="mr-req-user-txt">👤 ${esc(req.requester || "User")}</span></span>` : ""}
                ${req._pendingSync ? `<span class="mr-badge st-tbd">Offline</span>` : ""}
              </div>
              <div class="mr-req-hero-rtools">
                ${renderReqTimeFlipSlotHTML(req.createdAt, req.expiresAt)}
                ${userDelBtn}
              </div>
            </div>
            <div class="mr-hero-eyebrow">
              <span class="mr-hero-eyebrow-hit" role="button" tabindex="0" data-mr-open-req="${esc(req.id)}">${eyebrowText}${showSt ? ` <span class="mr-status-dot ${showSt.cls}">● ${esc(showSt.label)}</span>` : ""}</span>
            </div>
            <div class="mr-req-title" data-mr-req-title="${esc(hKey)}"><span class="mr-req-title-hit" role="button" tabindex="0" data-mr-open-req="${esc(req.id)}">${esc(req.title)}${cleanReqAge?.short ? ` <span class="mr-age-chip ${cleanReqAge.tier} is-inline-title">${esc(cleanReqAge.short)}</span>` : ""}</span></div>
            <p class="mr-hero-tagline mr-req-tagline${taglineTxt ? "" : " hidden"}" data-mr-req-tagline="${esc(hKey)}"><span class="mr-req-tagline-hit" role="button" tabindex="0" data-mr-open-req="${esc(req.id)}">${esc(taglineTxt)}</span></p>
            ${genreHtml ? `<div class="mr-genre-row" data-mr-req-genres="${esc(hKey)}">${genreHtml}</div>` : `<div class="mr-genre-row hidden" data-mr-req-genres="${esc(hKey)}"></div>`}
            <div class="mr-req-hero-plot${mPlotTxt ? "" : " is-empty"}" data-mr-req-mplot="${esc(hKey)}" data-mr-full-plot="${esc(mPlotTxt)}" data-mr-plot-toggle>${esc(mPlotTxt)}</div>
          </div>
        </div>
        ${(sheetMediaHtml || req.userNote || adminMsgBlock || reReqHtml || adminCtrl) ? `<div class="mr-req-below">
          ${sheetMediaHtml}
          ${req.userNote ? `<div class="mr-req-note"><b>Note:</b>${esc(req.userNote)}</div>` : ""}
          ${adminMsgBlock}
          ${reReqHtml}
          ${adminCtrl}
        </div>` : ""}
      </article>`;
      };

      const renderSeriesGroupCard = (grp) => {
        const eps = grp.episodes;
        const heroMeta = enrichCache.get(`reqh_${grp.imdbId || normStr(grp.showTitle)}`) || {};
        let pCnt = 0, aCnt = 0, dCnt = 0;
        eps.forEach(ep => {
          if (ep.status === "approved") aCnt++;
          else if (ep.status === "disapproved") dCnt++;
          else pCnt++;
        });
        const aggSt = aCnt === eps.length ? "approved" : (dCnt === eps.length ? "disapproved" : "pending");
        const sumPills = [];
        if (aCnt) sumPills.push(renderStatusBadgeHTML("approved", { count: aCnt, forceCount: true, title: `${aCnt} Approved` }));
        if (pCnt) sumPills.push(renderStatusBadgeHTML("pending", { count: pCnt, forceCount: true, title: `${pCnt} Pending` }));
        if (dCnt) sumPills.push(renderStatusBadgeHTML("disapproved", { count: dCnt, forceCount: true, title: `${dCnt} Rejected` }));

        // Arrange episodes strictly by Season ASC, Episode ASC
        const seasonBuckets = new Map();
        for (const ep of eps) {
          const sNum = Math.max(1, Number(ep.seasonNum || 1));
          if (!seasonBuckets.has(sNum)) seasonBuckets.set(sNum, []);
          seasonBuckets.get(sNum).push(ep);
        }
        const sortedSeasons = [...seasonBuckets.keys()].sort((a, b) => a - b);
        const yearStr = grp.year ? String(grp.year) : (heroMeta.year ? String(heroMeta.year) : "");
        const cleanGrpAge = sanitizeAgeDisplay(grp.age || heroMeta.age);
        const taglineTxt = String(grp.tagline || grp.firstReq?.tagline || heroMeta.tagline || "").trim();
        const grpBest = [bestRating(grp), bestRating(grp.firstReq), bestRating(heroMeta)].filter(Boolean).sort((a,b) => ratingRank(a.source) - ratingRank(b.source))[0];
        const ratingVal = grpBest?.value || null;
        const showSt = grp.firstReq?.statusObj || heroMeta.statusObj || null;
        const genresArr = (grp.genres?.length ? grp.genres : (heroMeta.genres || [])).slice(0, 3);
        const genreHtml = genresArr.map(g => `<span class="mr-genre-pill" role="button" tabindex="0" data-mr-open-parent="${esc(grp.firstReq.id)}">${esc(g)}</span>`).join("");
        const sPlotTxt = String([heroMeta.plot, grp.parentPlot, grp.firstReq?.parentPlot].filter(Boolean).sort((a, b) => b.length - a.length)[0] || "").trim();
        const sTypeWord = getMediaTypeLabel(grp.firstReq, true).toUpperCase();
        const hKey = grp.imdbId || `grp_${normStr(grp.showTitle)}`;

        const seasonsHtml = sortedSeasons.map(sNum => {
          const sEps = seasonBuckets.get(sNum).slice().sort((a, b) => Number(a.episodeNum || 0) - Number(b.episodeNum || 0));
          const seasonIds = sEps.map(x => x.id).filter(Boolean);
          const sCode = `S${String(sNum).padStart(2, "0")}`;
          const seasonMediaHtml = buildSheetMediaButtonsHTML(grp.imdbId, sNum, null, { title: `${grp.showTitle} ${sCode}`, showTitle: grp.showTitle });

          const epRowsHtml = sEps.map(ep => {
            const st = ep.status || "pending";
            const stLabel = st === "approved" ? "Approved" : (st === "disapproved" ? "Rejected" : "Pending");
            const epStHtml = renderStatusBadgeHTML(st, { withText: false, title: stLabel });
            const epCode = `S${String(ep.seasonNum || sNum).padStart(2, "0")}E${String(ep.episodeNum || 1).padStart(2, "0")}`;
            const epHyd = epHydrateCache.get(`${ep.imdbId || grp.imdbId || normStr(grp.showTitle)}_s${Number(ep.seasonNum || sNum)}_e${Number(ep.episodeNum || 1)}`) || {};
            const epBest = [bestRating(ep), bestRating(epHyd)].filter(Boolean).sort((a,b) => ratingRank(a.source) - ratingRank(b.source))[0];
            const epRate = epBest?.value || "";
            const epDate = ep.airDate ? formatShortDate(ep.airDate) : formatReqTime(ep.createdAt);
            const epPlot = String(ep.plot || epHyd.plot || "").trim();
            const epMediaHtml = buildSheetMediaButtonsHTML(ep.imdbId || grp.imdbId, ep.seasonNum || sNum, ep.episodeNum, { title: `${grp.showTitle} ${epCode} · ${ep.title}`, showTitle: grp.showTitle });
            const epAdminMsg = ep.adminMessage
              ? `<div class="mr-admin-msg-box ${st} is-ep"><b>${admin ? "💬 Sent" : "💬 Admin"}</b><span>${esc(ep.adminMessage)}</span></div>`
              : "";
            let epReReq = "";
            if (!admin && st === "disapproved" && ep.uid) {
              const cdSt = getShowReqState(ep.uid);
              if (cdSt.state === "cooldown") {
                epReReq = `<div class="mr-dis-cooldown">Exact 24h baad ${renderWatchHTML(cdSt.remainingMs, `data-mr-dis-cd="${esc(ep.uid)}"`)} par firse request kar sakte hain</div>`;
              } else if (cdSt.state === "ready" || cdSt.state === "none") {
                epReReq = `<button type="button" class="mr-btn primary mr-rereq-btn" data-mr-rereq="${esc(ep.id)}">↻ 24h Poore Hue · Request Again</button>`;
              }
            }
            const epAdminCtrl = admin ? `
              <div class="mr-admin-controls is-ep-compact">
                <input type="text" class="mr-admin-msg-inp" data-mr-msg-for="${esc(ep.id)}" value="${esc(ep.adminMessage || "")}" placeholder="Message to user (approved/rejected)..." />
                <div class="mr-admin-btn-row">
                  <button type="button" class="mr-btn approve" data-mr-review="approved" data-mr-id="${esc(ep.id)}">✓ Approve</button>
                  <button type="button" class="mr-btn disapprove" data-mr-review="disapproved" data-mr-id="${esc(ep.id)}">× Rejected</button>
                  <button type="button" class="mr-btn danger-icon" data-mr-del="${esc(ep.id)}" aria-label="Delete episode" title="Delete episode">${ICON_TRASH}</button>
                </div>
              </div>` : "";
            const userEpDel = !admin ? `<button type="button" class="mr-ep-del-btn" data-mr-del="${esc(ep.id)}" aria-label="Remove ${epCode}" title="Remove ${epCode}">${ICON_TRASH}</button>` : "";

            return `<div class="mr-req-ep-card status-${st}" data-mr-req-id="${esc(ep.id)}" data-mr-ep-expandable>
              <div class="mr-req-ep-flow">
                <div class="mr-ep-thumb mr-req-ep-thumb" role="button" tabindex="0" data-mr-open-req="${esc(ep.id)}" aria-label="Open ${esc(ep.title)}">
                  ${renderThumbImg(ep.poster, epCode, getAdultBlurState(ep).blur, { eager: true })}
                  ${renderPosterCornerRatingHTML(epBest, `data-mr-req-ep-rate="${esc(ep.id)}"`, "is-ep-br")}
                </div>
                <div class="mr-req-rtools-top">
                  ${epStHtml}
                  ${userEpDel}
                </div>
                <div class="mr-ep-name mr-req-ep-title" data-mr-ep-title-scroll><span class="mr-ep-code" role="button" tabindex="0" data-mr-open-req="${esc(ep.id)}">${epCode}</span><span class="mr-ep-name-clip"><span class="mr-ep-name-track"><span class="mr-ep-name-hit" role="button" tabindex="0" data-mr-open-req="${esc(ep.id)}">${esc(ep.title)}</span><span class="mr-ep-name-dup" aria-hidden="true">${esc(ep.title)}</span></span></span></div>
                ${renderReqTimeFlipSlotHTML(ep.createdAt, ep.expiresAt)}
                ${(ep.runtime || epDate) ? `<div class="mr-req-ep-metaline">
                  <span class="mr-req-ep-chips">
                    ${ep.runtime ? `<span class="mr-ep-chip" role="button" tabindex="0" data-mr-open-req="${esc(ep.id)}">⏱ ${esc(ep.runtime)}</span>` : ""}
                    ${epDate ? `<span class="mr-ep-chip" role="button" tabindex="0" data-mr-open-req="${esc(ep.id)}">${esc(epDate)}</span>` : ""}
                  </span>
                </div>` : ""}
                <div class="mr-ep-plot mr-req-ep-plot${epPlot ? "" : " is-empty"}" data-mr-req-ep-plot="${esc(ep.id)}" data-mr-full-plot="${esc(epPlot)}">${esc(epPlot)}</div>
              </div>
              ${epMediaHtml}
              ${epAdminMsg}
              ${epReReq}
              ${epAdminCtrl}
            </div>`;
          }).join("");

          return `<div class="mr-req-season-blk" data-mr-season-blk="${sNum}">
            <div class="mr-req-season-head">
              <div class="mr-req-season-title"><span>SEASON ${String(sNum).padStart(2, "0")}</span><b>${sEps.length} ${sEps.length === 1 ? "Episode" : "Episodes"}</b></div>
              <button type="button" class="mr-req-sdel-btn" data-mr-del-season="${esc(`${grp.showTitle} · Season ${sNum}`)}" data-del-ids="${esc(seasonIds.join(","))}">${ICON_TRASH}<span>Del ${sCode}</span></button>
            </div>
            ${seasonMediaHtml}
            <div class="mr-req-ep-list">${epRowsHtml}</div>
          </div>`;
        }).join("");

        return `<article class="mr-req-card is-hero-card is-series-group status-${aggSt}" data-mr-series-grp="${esc(grp.key)}" data-mr-hero-key="${esc(hKey)}">
          <div class="mr-req-hero" data-mr-hero-expand="${esc(grp.firstReq.id)}">
            <div class="mr-req-hero-row is-float-flow">
              <div class="mr-req-poster" role="button" tabindex="0" data-mr-open-parent="${esc(grp.firstReq.id)}" aria-label="Open ${esc(grp.showTitle)} series details">
                ${renderPosterInner([...(heroMeta.posters || []), ...(grp.posters || []), ...(grp.firstReq?.posters || []), grp.firstReq?.parentPoster || (grp.firstReq?.type !== "episode" ? grp.poster : ""), ...eps.map(e => e.parentPoster)].filter(Boolean), grp.showTitle, yearStr || "Series", 240, grp.imdbId, grp.firstReq, { eager: true })}
                ${posterRatingStripHTML({ imdbId: grp.imdbId, uid: grp.firstReq?.uid, rating: grpBest?.value || grp.rating || grp.firstReq?.parentRating || grp.firstReq?.rating, ratingSource: grpBest?.source || grp.ratingSource || grp.firstReq?.parentRatingSource || grp.firstReq?.ratingSource, ratings: [...(grp.ratings || []), ...(grp.firstReq?.parentRatings || []), ...(grp.firstReq?.ratings || []), ...(heroMeta.ratings || []), ...(heroMeta.rating ? [{ source: heroMeta.ratingSource, value: heroMeta.rating }] : [])] }, { compact: true })}
              </div>
              <div class="mr-req-hero-top">
                <div class="mr-req-top-left">
                  ${sumPills.join("")}
                  ${admin ? `<span class="mr-req-user-pill" data-mr-user-scroll><span class="mr-req-user-txt">👤 ${esc(grp.requester)}</span></span>` : ""}
                </div>
              </div>
              <div class="mr-hero-eyebrow">
                <span class="mr-hero-eyebrow-hit" role="button" tabindex="0" data-mr-open-parent="${esc(grp.firstReq.id)}">${sTypeWord} · ${sortedSeasons.length}S · ${eps.length} ${eps.length === 1 ? "EP" : "EPS"}${yearStr ? ` · ${esc(yearStr)}` : ""}${showSt ? ` <span class="mr-status-dot ${showSt.cls}">● ${esc(showSt.label)}</span>` : ""}</span>
              </div>
              <div class="mr-req-title" data-mr-req-title="${esc(hKey)}"><span class="mr-req-title-hit" role="button" tabindex="0" data-mr-open-parent="${esc(grp.firstReq.id)}">${esc(grp.showTitle)}${cleanGrpAge?.short ? ` <span class="mr-age-chip ${cleanGrpAge.tier} is-inline-title">${esc(cleanGrpAge.short)}</span>` : ""}</span></div>
              <p class="mr-hero-tagline mr-req-tagline${taglineTxt ? "" : " hidden"}" data-mr-req-tagline="${esc(hKey)}"><span class="mr-req-tagline-hit" role="button" tabindex="0" data-mr-open-parent="${esc(grp.firstReq.id)}">${esc(taglineTxt)}</span></p>
              ${genreHtml ? `<div class="mr-genre-row" data-mr-req-genres="${esc(hKey)}">${genreHtml}</div>` : `<div class="mr-genre-row hidden" data-mr-req-genres="${esc(hKey)}"></div>`}
              <div class="mr-req-hero-plot${sPlotTxt ? "" : " is-empty"}" data-mr-req-mplot="${esc(hKey)}" data-mr-full-plot="${esc(sPlotTxt)}" data-mr-plot-toggle>${esc(sPlotTxt)}</div>
            </div>
          </div>
          <div class="mr-req-series-attach">${seasonsHtml}</div>
        </article>`;
      };

      return entries.map(e => e.kind === "series" ? renderSeriesGroupCard(e) : renderSingleCard(e.req)).join("");
    };

    const notifHtml = (admin && movieNotifs.length) ? `
      <div class="mr-notif-box">
        <div class="mr-notif-head">
          <span>🔔 Updates ${unreadNotifCount ? `<b class="mr-notif-pill">${unreadNotifCount} NEW</b>` : ""}</span>
          <span class="mr-sync-actions">
            ${unreadNotifCount ? `<button type="button" class="mr-link-btn" data-mr-notif-read-all>Mark Read</button>` : ""}
            <button type="button" class="mr-link-btn danger" data-mr-notif-clear-all>Clear</button>
          </span>
        </div>
        <div class="mr-notif-list">
          ${movieNotifs.slice(0, 12).map(n => `
            <div class="mr-notif-item ev-${esc(n.eventType || "info")}${n.read ? "" : " is-unread"}">
              <div class="mr-notif-main">
                <div class="mr-notif-txt">${esc(formatNotifLine(n))}</div>
                ${n.message ? `<div class="mr-notif-msg">${esc(n.message)}</div>` : ""}
                <div class="mr-notif-time">${esc(formatReqTime(n.createdAt))} · ${esc(formatExpiryLeft(n.expiresAt, n.createdAt))}</div>
              </div>
              <button type="button" class="mr-notif-x" data-mr-notif-del="${esc(n.id)}" aria-label="Dismiss notification">×</button>
            </div>`).join("")}
        </div>
      </div>` : "";

    const nextPanelHtml = `
      ${notifHtml}
      <div class="mr-kpi-grid"${notifHtml ? "" : ' style="margin-top:6px;"'}>
        <button type="button" class="mr-kpi-card is-all${counts.total === 0 ? " is-zero" : ""}${state.activeReqFilter === "all" ? " active" : ""}" data-mr-req-filter="all"><div class="mr-kpi-top"><svg class="mr-kpi-all-ico" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1.2"/><rect x="9" y="2" width="5" height="5" rx="1.2"/><rect x="2" y="9" width="5" height="5" rx="1.2"/><rect x="9" y="9" width="5" height="5" rx="1.2"/></svg><b>${counts.total}</b></div><span class="mr-kpi-lbl">All</span></button>
        <button type="button" class="mr-kpi-card is-pend${counts.pending === 0 ? " is-zero" : ""}${state.activeReqFilter === "pending" ? " active" : ""}" data-mr-req-filter="pending"><div class="mr-kpi-top">${renderStatusAnimSVG("pending")}<b>${counts.pending}</b></div><span class="mr-kpi-lbl">Pending</span></button>
        <button type="button" class="mr-kpi-card is-ok${counts.approved === 0 ? " is-zero" : ""}${state.activeReqFilter === "approved" ? " active" : ""}" data-mr-req-filter="approved"><div class="mr-kpi-top">${renderStatusAnimSVG("approved")}<b>${counts.approved}</b></div><span class="mr-kpi-lbl">Approved</span></button>
        <button type="button" class="mr-kpi-card is-no${counts.disapproved === 0 ? " is-zero" : ""}${state.activeReqFilter === "disapproved" ? " active" : ""}" data-mr-req-filter="disapproved"><div class="mr-kpi-top">${renderStatusAnimSVG("disapproved")}<b>${counts.disapproved}</b></div><span class="mr-kpi-lbl">Rejected</span></button>
      </div>
      ${admin && baseList.length > 0 ? `<input type="search" class="mr-admin-search" data-mr-admin-search placeholder="User name ya show filter karein..." value="${esc(state.adminNameFilter)}" />` : ""}
      <div class="mr-scroll" data-mr-req-list>${buildCardsHtml()}</div>`;
    mountHtmlPreservingLoadedImgs(panel, nextPanelHtml, renderOpts.imgPool || null);
    if (prevReqScrollTop > 0) {
      const nextListEl = panel.querySelector("[data-mr-req-list]");
      if (nextListEl) nextListEl.scrollTop = prevReqScrollTop;
    }

    let reqLayoutRaf = 0;
    const syncRequestCardLayouts = (rootEl) => {
      if (!rootEl || !rootEl.isConnected) return;
      const pills = [...rootEl.querySelectorAll("[data-mr-user-scroll]")];
      if (pills.length) {
        const pillPlans = [];
        for (const pill of pills) {
          pill.classList.remove("is-overflowing");
          pill.style.removeProperty("--mr-user-dx");
        }
        for (const pill of pills) {
          const txt = pill.querySelector(".mr-req-user-txt");
          if (!txt) continue;
          const overflow = Math.ceil(txt.scrollWidth - pill.clientWidth + 8);
          if (overflow > 3) pillPlans.push({ pill, overflow });
        }
        for (const p of pillPlans) {
          p.pill.style.setProperty("--mr-user-dx", `-${p.overflow}px`);
          p.pill.classList.add("is-overflowing");
        }
      }
      clampFloatFlowBlocks(rootEl, ".mr-req-hero-row.is-float-flow", ".mr-req-poster", ".mr-req-hero-plot", 14);
      clampFloatFlowBlocks(rootEl, ".mr-req-ep-flow", ".mr-req-ep-thumb", ".mr-req-ep-plot", 14);
      syncSingleLineTitleBoxes(rootEl);
    };
    const scheduleReqLayoutSync = (rootEl) => {
      if (!rootEl || !rootEl.isConnected) return;
      if (reqLayoutRaf) cancelAnimationFrame(reqLayoutRaf);
      reqLayoutRaf = requestAnimationFrame(() => {
        reqLayoutRaf = 0;
        syncRequestCardLayouts(rootEl);
      });
    };

    const admInput = panel.querySelector("[data-mr-admin-search]");
    const listBox = panel.querySelector("[data-mr-req-list]");
    if (admInput && listBox) {
      admInput.addEventListener("input", () => {
        state.adminNameFilter = admInput.value;
        mountHtmlPreservingLoadedImgs(listBox, buildCardsHtml());
        syncBannerQuotaTimer();
        syncRequestCardLayouts(panel);
      });
    }
    refreshVisibleQuotaUI();
    syncBannerQuotaTimer();
    syncRequestCardLayouts(panel);
    scheduleReqLayoutSync(panel);
    if (document.fonts?.status === "loading") {
      document.fonts.ready.then(() => { if (panel.isConnected) scheduleReqLayoutSync(panel); }).catch(() => {});
    }

    // Theme only cards near the viewport. Keep the first poster's palette.
    {
      stopRequestThemeObserver?.();
      const jobs = new Map();
      const queue = [];
      let busy = false;
      let stopped = false;
      const schedule = () => {
        if (busy || stopped || !queue.length) return;
        busy = true;
        const run = async () => {
          const job = queue.shift();
          try {
            if (!stopped && job?.card.isConnected) {
              const rect = job.card.getBoundingClientRect();
              if (observer && (rect.bottom < -200 || rect.top > window.innerHeight + 200)) {
                jobs.set(job.card, job);
                observer.observe(job.card);
                busy = false;
                schedule();
                return;
              }
              const pal = requestInitialPosterThemes.get(job.key) ||
                await samplePaletteForPosterUrl(job.poster, "", 5000);
              if (pal && !stopped && job.card.isConnected) {
                if (job.key) {
                  if (requestInitialPosterThemes.size >= 500) requestInitialPosterThemes.delete(requestInitialPosterThemes.keys().next().value);
                  requestInitialPosterThemes.set(job.key, pal);
                }
                setSheetSpatialTheme(job.card, pal);
              }
            }
          } catch {}
          busy = false;
          schedule();
        };
        if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 700 });
        else setTimeout(run, 32);
      };
      const enqueue = card => {
        const job = jobs.get(card);
        if (!job) return;
        jobs.delete(card);
        queue.push(job);
        schedule();
      };
      panel.querySelectorAll('.mr-req-card.is-hero-card').forEach(card => {
        const poster = card.querySelector('.mr-req-poster img:not(.mr-rot-standby)')?.getAttribute('src') || '';
        if (poster) jobs.set(card, { card, poster, key: card.getAttribute('data-mr-hero-key') || '' });
      });
      let observer = null;
      let onScroll = null;
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(entries => {
          for (const entry of entries) if (entry.isIntersecting) {
            observer.unobserve(entry.target);
            enqueue(entry.target);
          }
        }, { rootMargin: '200px 0px' });
        jobs.forEach((_, card) => observer.observe(card));
      } else {
        let frame = 0;
        onScroll = () => {
          if (frame) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            if (stopped) return;
            jobs.forEach((_, card) => {
              const rect = card.getBoundingClientRect();
              if (rect.bottom >= -200 && rect.top <= window.innerHeight + 200) enqueue(card);
            });
          });
        };
        window.addEventListener('scroll', onScroll, true);
        onScroll();
      }
      stopRequestThemeObserver = () => {
        stopped = true;
        observer?.disconnect();
        if (onScroll) window.removeEventListener('scroll', onScroll, true);
        jobs.clear(); queue.length = 0;
      };
      if (panel.querySelector('img[data-mr-rot-pool]')) ensureGlobalPosterTicker(true);
    }


    // Lightweight background hydration for Request Card hero (backdrop image, tagline/quote, votes, genres — zero cast strip)
    if (navigator.onLine) {
      const heroPending = [];
      const seenHeroK = new Set();
      panel.querySelectorAll("[data-mr-hero-key]").forEach(cardEl => {
        const hk = cardEl.getAttribute("data-mr-hero-key") || "";
        if (!hk || seenHeroK.has(hk)) return;
        const sampleId = cardEl.getAttribute("data-mr-req-id") || cardEl.querySelector("[data-mr-open-req],[data-mr-open-parent]")?.dataset?.mrOpenReq || cardEl.querySelector("[data-mr-open-parent]")?.dataset?.mrOpenParent;
        const refReq = savedRequests.find(x => x.id === sampleId) || baseList.find(x => (x.imdbId || `grp_${normStr(x.parentShow || x.title)}`) === hk);
        if (!refReq) return;
        const cK = `reqh_${refReq.imdbId || normStr(refReq.parentShow || refReq.title)}`;
        const isSerRef = refReq.type === "episode" || refReq.type === "series" || refReq.type === "anime";
        const grpEpsCheck = isSerRef ? baseList.filter(r => r && (r.type === "episode" || r.seasonNum) && (!refReq.imdbId || r.imdbId === refReq.imdbId) && normStr(r.parentShow || r.title) === normStr(refReq.parentShow || refReq.title)) : [];
        const epsNeedHydrate = grpEpsCheck.some(e => !String(e.plot || "").trim() || !e.rating);
        const heroPlotShort = !String((isSerRef ? (refReq.parentPlot || "") : (refReq.plot || "")) || "").trim();
        if (enrichCache.has(cK)) {
          const cachedH = enrichCache.get(cK);
          if (Array.isArray(cachedH?.posters) && cachedH.posters.length > 1) {
            panel.querySelectorAll(`[data-mr-hero-key="${cssEsc(hk)}"] .mr-req-poster img:not(.mr-rot-standby)`).forEach(im => {
              applyRotPoolToImg(im, cachedH.posters, 240);
            });
          }
          if (cachedH?.ratings?.length || cachedH?.rating) {
            panel.querySelectorAll(`[data-mr-hero-key="${cssEsc(hk)}"] .mr-req-poster`).forEach(pBox => {
              updatePosterContainerStrip(pBox, { imdbId: refReq.imdbId, uid: refReq.uid, rating: cachedH.rating || refReq.rating, ratingSource: cachedH.ratingSource || refReq.ratingSource, ratings: [...(refReq.ratings || []), ...(cachedH.ratings || [])] }, { compact: true });
            });
          }
          // Re-apply cached hero/episode plots & ratings immediately if syncRequestsFromCloud refreshed the list
          let touchedCached = false;
          if (cachedH?.plot) {
            panel.querySelectorAll(`[data-mr-req-mplot="${cssEsc(hk)}"]`).forEach(mpEl => {
              if (updateHydratedPlotEl(mpEl, cachedH.plot)) touchedCached = true;
            });
          }
          if (grpEpsCheck.length && Array.isArray(cachedH?.episodes) && cachedH.episodes.length) {
            for (const reqEp of grpEpsCheck) {
              const mEp = cachedH.episodes.find(x => Number(x.season) === Number(reqEp.seasonNum) && Number(x.number) === Number(reqEp.episodeNum));
              if (!mEp) continue;
              const epK = `${refReq.imdbId || normStr(refReq.parentShow || refReq.title)}_s${Number(reqEp.seasonNum)}_e${Number(reqEp.episodeNum)}`;
              if (mEp.summary && stripHtml(mEp.summary).length > String(reqEp.plot || "").trim().length) {
                reqEp.plot = stripHtml(mEp.summary).slice(0, 2400);
                const prevH = epHydrateCache.get(epK) || {};
                epHydrateCache.set(epK, { ...prevH, plot: reqEp.plot });
                const pEl = panel.querySelector(`[data-mr-req-ep-plot="${cssEsc(reqEp.id)}"]`);
                if (updateHydratedPlotEl(pEl, reqEp.plot)) touchedCached = true;
              }
              if (mEp.rating?.average && ratingRank(mEp.rating.source) < ratingRank(reqEp.ratingSource)) {
                reqEp.rating = Number(mEp.rating.average);
                reqEp.ratingSource = mEp.rating.source;
                const prevH = epHydrateCache.get(epK) || {};
                epHydrateCache.set(epK, { ...prevH, rating: reqEp.rating, ratingSource: reqEp.ratingSource });
                const rEl = panel.querySelector(`[data-mr-req-ep-rate="${cssEsc(reqEp.id)}"]`);
                if (rEl) updateImageScore(rEl, reqEp);
              }
            }
          }
          if (touchedCached) scheduleReqLayoutSync(panel);
          if (!epsNeedHydrate && (!heroPlotShort || cachedH?.plot)) return;
        } else if (refReq.tagline && refReq.ratingVotes && !epsNeedHydrate && !heroPlotShort) {
          enrichCache.set(cK, { tagline: refReq.tagline, rating: refReq.rating, ratingVotes: refReq.ratingVotes, ratingSource: refReq.ratingSource, genres: refReq.genres, age: refReq.age, statusObj: refReq.statusObj, plot: isSerRef ? refReq.parentPlot : refReq.plot });
          return;
        }
        seenHeroK.add(hk);
        heroPending.push({ hk, cK, refReq });
      });
      if (heroPending.length) {
        let hPos = 0;
        const runHeroWorker = async () => {
          while (hPos < Math.min(heroPending.length, 6)) {
            const { hk, cK, refReq } = heroPending[hPos++];
            if (!panel.isConnected) break;
            const isSer = refReq.type === "episode" || refReq.type === "series" || refReq.type === "anime";
            const tQ = isSer ? (refReq.parentShow || refReq.title) : refReq.title;
            const yQ = isSer ? (refReq.parentYear || refReq.year) : refReq.year;
            const tType = isSer ? "series" : "movie";
            const tmp = { imdbId: refReq.imdbId || "", title: tQ, year: yQ, type: tType, tagline: refReq.tagline || "", genres: refReq.genres || [] };
            try {
              const jobs = [];
              if (!String(tmp.tagline || "").trim()) jobs.push(fetchOlaMoviesMedia(tmp, null, 4200));
              if (tmp.imdbId) {
                jobs.push(fetchIMDbDetails(tmp.imdbId, null, false));
                jobs.push(fetchCinemetaMeta(tmp.imdbId, tType, null));
                jobs.push(fetchTMDBAddonMeta(tmp.imdbId, tType, null));
                jobs.push(fetchWikidataCerts(tmp.imdbId, null, 3200));
                if (omdbEnabled) jobs.push(fetchOMDbById(tmp.imdbId, null, false));
              }
              const groupEps = isSer ? baseList.filter(r => r && (r.type === "episode" || r.seasonNum) && (!tmp.imdbId || r.imdbId === tmp.imdbId) && normStr(r.parentShow || r.title) === normStr(tQ)) : [];
              const seasonsNeeded = [...new Set(groupEps.filter(e => (!String(e.plot || "").trim() || bestRating(e)?.kind !== "imdb") && e.seasonNum).map(e => Number(e.seasonNum)))].slice(0, 4);
              if (tmp.imdbId && seasonsNeeded.length) {
                for (const sn of seasonsNeeded) {
                  jobs.push(fetchIMDbSeasonEpisodes(tmp.imdbId, sn, null).then(eps => { if (eps?.length) tmp._epHydrateList = [...(tmp._epHydrateList || []), ...eps]; }));
                }
              }
              if (seasonsNeeded.length && refReq.tvmazeId) {
                jobs.push(fetchTVMazeFull(refReq.tvmazeId, null).then(tv => { if (tv?.episodes?.length) tmp._epHydrateList = [...(tmp._epHydrateList || []), ...tv.episodes]; }));
              } else if (isSer && tmp.imdbId) {
                jobs.push(fetchJSON(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(tmp.imdbId)}`, null, 2600)
                  .then(tv => tv?.id ? fetchTVMazeFull(tv.id, null).then(full => { if (full?.episodes?.length) tmp._epHydrateList = [...(tmp._epHydrateList || []), ...full.episodes]; return full; }) : null)
                  .catch(() => null));
              }
              const resArr = await withCap(Promise.allSettled(jobs), 3800);
              for (const r of (resArr || [])) if (r?.status === "fulfilled" && r.value) applyEnrichmentToItem(tmp, r.value);
              const fetchedEps = mergeEpisodes(tmp._episodes, tmp._epHydrateList);
              if (groupEps.length && fetchedEps.length && panel.isConnected) {
                let updatedEpAny = false;
                for (const reqEp of groupEps) {
                  const matchEp = fetchedEps.find(x => Number(x.season) === Number(reqEp.seasonNum) && Number(x.number) === Number(reqEp.episodeNum));
                  if (!matchEp) continue;
                  const epK = `${tmp.imdbId || normStr(tQ)}_s${Number(reqEp.seasonNum)}_e${Number(reqEp.episodeNum)}`;
                  const epHydCur = epHydrateCache.get(epK) || {};
                  const cleanP = stripHtml(matchEp.summary || "").slice(0, 2400);
                  if (cleanP && cleanP.length > String(reqEp.plot || "").trim().length) {
                    reqEp.plot = cleanP;
                    epHydCur.plot = cleanP;
                    updatedEpAny = true;
                    const pEl = panel.querySelector(`[data-mr-req-ep-plot="${cssEsc(reqEp.id)}"]`);
                    if (updateHydratedPlotEl(pEl, cleanP)) scheduleReqLayoutSync(panel);
                  }
                  const mRate = bestRating(matchEp);
                  if (mRate && ratingRank(mRate.source) < ratingRank(reqEp.ratingSource)) {
                    reqEp.rating = mRate.value; reqEp.ratingSource = mRate.source;
                    epHydCur.rating = mRate.value; epHydCur.ratingSource = mRate.source;
                    updatedEpAny = true;
                    const rEl = panel.querySelector(`[data-mr-req-ep-rate="${cssEsc(reqEp.id)}"]`);
                    if (rEl) {
                      updateImageScore(rEl, reqEp);
                    }
                  }
                  if (epHydCur.plot || epHydCur.rating) epHydrateCache.set(epK, epHydCur);
                }
                if (updatedEpAny) persistLocalRequests();
              }
              const fullHeroPlot = String(tmp.plot || (!isSer ? refReq.plot : (refReq.parentPlot || "")) || "").trim().slice(0, 2400);
              const refOwnPortrait = (refReq.type === "episode") ? refReq.parentPoster : (refReq.parentPoster || refReq.poster);
              const collectedPosters = collectDistinctPosters([
                ...(tmp.posterPool || []), tmp.poster, ...(refReq.posters || []), refOwnPortrait
              ], 240, true).slice(0, 30);
              const meta = {
                tagline: String(tmp.tagline || "").trim(),
                plot: fullHeroPlot,
                episodes: fetchedEps,
                posters: collectedPosters,
                rating: tmp.rating || refReq.rating || null,
                ratingVotes: tmp.ratingVotes || refReq.ratingVotes || null,
                ratingSource: tmp.ratingSource || refReq.ratingSource || "IMDb",
                ratings: tmp.ratings || [],
                genres: (tmp.genres || []).slice(0, 3),
                age: tmp.age || refReq.age || null,
                statusObj: normalizeShowStatus(tmp.statusRaw, tmp),
                year: tmp.year || null
              };
              if (meta.tagline || meta.ratingVotes || meta.plot || meta.genres.length || fetchedEps.length || meta.posters.length > 1) enrichCache.set(cK, meta);
              if (!panel.isConnected) break;
              let needRelayout = false;
              panel.querySelectorAll(`[data-mr-hero-key="${cssEsc(hk)}"]`).forEach(cardEl => {
                if (meta.posters.length > 1) {
                  const pImg = cardEl.querySelector(".mr-req-poster img:not(.mr-rot-standby)");
                  if (pImg) applyRotPoolToImg(pImg, meta.posters, 240);
                }
                if (meta.tagline) {
                  const tlEl = cardEl.querySelector(`[data-mr-req-tagline="${cssEsc(hk)}"]`);
                  const tlHit = tlEl?.querySelector(".mr-req-tagline-hit") || tlEl;
                  if (tlEl && tlHit) { tlHit.textContent = meta.tagline; tlEl.classList.remove("hidden"); needRelayout = true; }
                }
                if (meta.plot) {
                  const mpEl = cardEl.querySelector(`[data-mr-req-mplot="${cssEsc(hk)}"]`);
                  if (updateHydratedPlotEl(mpEl, meta.plot)) needRelayout = true;
                }
                if (meta.rating || meta.ratings?.length) {
                  const pBox = cardEl.querySelector(".mr-req-poster");
                  if (pBox) {
                    updatePosterContainerStrip(pBox, { imdbId: refReq.imdbId, uid: refReq.uid, rating: meta.rating || refReq.rating, ratingSource: meta.ratingSource || refReq.ratingSource, ratings: [...(refReq.ratings || []), ...(meta.ratings || [])] }, { compact: true });
                  }
                }
                if (meta.age) {
                  const cAge = sanitizeAgeDisplay(meta.age);
                  const titleEl = cardEl.querySelector(`[data-mr-req-title="${cssEsc(hk)}"]`);
                  const titleHit = titleEl?.querySelector(".mr-req-title-hit") || titleEl;
                  if (cAge?.short && titleHit && !titleHit.querySelector(".mr-age-chip")) {
                    const chip = document.createElement("span");
                    chip.className = `mr-age-chip ${cAge.tier} is-inline-title`;
                    chip.textContent = cAge.short;
                    titleHit.appendChild(document.createTextNode(" "));
                    titleHit.appendChild(chip);
                    needRelayout = true;
                  }
                }
                if (meta.genres?.length) {
                  const gEl = cardEl.querySelector(`[data-mr-req-genres="${cssEsc(hk)}"]`);
                  if (gEl && (!gEl.children.length)) {
                    const openAttr = cardEl.classList.contains("is-series-group")
                      ? `data-mr-open-parent="${esc(refReq.id)}"`
                      : `data-mr-open-req="${esc(refReq.id)}"`;
                    gEl.innerHTML = meta.genres.map(g => `<span class="mr-genre-pill" role="button" tabindex="0" ${openAttr}>${esc(g)}</span>`).join("");
                    gEl.classList.remove("hidden");
                    needRelayout = true;
                  }
                }
              });
              if (needRelayout) scheduleReqLayoutSync(panel);
            } catch {}
          }
        };
        Promise.allSettled([runHeroWorker(), runHeroWorker()]).finally(() => {
          if (panel.isConnected) scheduleReqLayoutSync(panel);
        }).catch(() => {});
      }
    }

    if (!panel._mrHoldBound) {
      panel._mrHoldBound = true;
      let holdState = null;
      const clearHoldState = () => {
        if (!holdState) return;
        clearTimeout(holdState.timer);
        holdState.btn?.classList.remove("is-hold-arming");
        holdState = null;
      };
      panel.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const delTarget = e.target.closest("[data-mr-del], [data-mr-del-season]");
        if (!delTarget) return;
        clearHoldState();
        delTarget.classList.add("is-hold-arming");
        const st = {
          btn: delTarget,
          x: e.clientX,
          y: e.clientY,
          fired: false,
          timer: window.setTimeout(() => {
            if (!holdState || holdState.btn !== delTarget) return;
            holdState.fired = true;
            delTarget.classList.remove("is-hold-arming");
            delTarget._mrSuppressClickUntil = Date.now() + 850;
            try { navigator.vibrate?.(25); } catch {}
            deleteAllRequestsPrompt(delTarget);
          }, 580)
        };
        holdState = st;
      }, { passive: true });
      panel.addEventListener("pointermove", (e) => {
        if (!holdState) return;
        if (Math.hypot((e.clientX || 0) - holdState.x, (e.clientY || 0) - holdState.y) > 12) clearHoldState();
      }, { passive: true });
      panel.addEventListener("pointerup", clearHoldState, { passive: true });
      panel.addEventListener("pointercancel", clearHoldState, { passive: true });
      panel.addEventListener("scroll", clearHoldState, { capture: true, passive: true });
      panel.addEventListener("contextmenu", (e) => {
        if (e.target.closest("[data-mr-del], [data-mr-del-season]")) e.preventDefault();
      });
    }

    panel.onclick = async (e) => {
      if (handleSheetMediaClick(e)) return;
      const plotTgl = e.target.closest("[data-mr-ep-plot-toggle]");
      if (plotTgl) {
        e.stopPropagation();
        plotTgl.classList.toggle("is-expanded");
        return;
      }
      const delSeasonBtn = e.target.closest("[data-mr-del-season]");
      if (delSeasonBtn) {
        e.stopPropagation();
        if (delSeasonBtn._mrSuppressClickUntil && Date.now() < delSeasonBtn._mrSuppressClickUntil) return;
        const ids = String(delSeasonBtn.dataset.delIds || "").split(",").map(s => s.trim()).filter(Boolean);
        await deleteMovieSeason(ids, delSeasonBtn.dataset.mrDelSeason || "Season", delSeasonBtn);
        return;
      }
      const ccBtn = e.target.closest("[data-mr-cc-person]");
      if (ccBtn) {
        e.stopPropagation();
        const pName = String(ccBtn.dataset.mrCcPerson || "").trim();
        if (pName) openHomeSearch({ prefill: pName, autoSearch: true, returnTo: "requests" });
        return;
      }
      if (e.target.closest("[data-mr-empty-discover]")) {
        openHomeSearch({ returnTo: "requests" });
        return;
      }
      if (e.target.closest("[data-mr-notif-read-all]")) { clearMovieNotifs("read"); return; }
      if (e.target.closest("[data-mr-notif-clear-all]")) { clearMovieNotifs("clear"); return; }
      const nDel = e.target.closest("[data-mr-notif-del]");
      if (nDel) { clearMovieNotifs("clear", nDel.dataset.mrNotifDel); return; }
      const fBtn = e.target.closest("[data-mr-req-filter]");
      if (fBtn) { state.activeReqFilter = fBtn.dataset.mrReqFilter; renderRequestsContent(); return; }
      const revBtn = e.target.closest("[data-mr-review]");
      if (revBtn) {
        const id = revBtn.dataset.mrId, status = revBtn.dataset.mrReview;
        const ta = panel.querySelector(`[data-mr-msg-for="${cssEsc(id)}"]`);
        revBtn.disabled = true;
        const ok = await reviewMovieRequest(id, status, ta?.value || "");
        if (!ok && revBtn.isConnected) revBtn.disabled = false;
        return;
      }
      const reReqBtn = e.target.closest("[data-mr-rereq]");
      if (reReqBtn) {
        e.stopPropagation();
        const found = savedRequests.find(r => r.id === reReqBtn.dataset.mrRereq);
        if (found) {
          reReqBtn.disabled = true;
          await submitMovieRequest({ ...found }, found.userNote || "", { anchorEl: reReqBtn });
          if (reReqBtn.isConnected) reReqBtn.disabled = false;
        }
        return;
      }
      const delBtn = e.target.closest("[data-mr-del]");
      if (delBtn) {
        e.stopPropagation();
        if (delBtn._mrSuppressClickUntil && Date.now() < delBtn._mrSuppressClickUntil) return;
        const found = savedRequests.find(r => r.id === delBtn.dataset.mrDel);
        if (found) deleteMovieRequest(found, false, delBtn);
        return;
      }
      const heroPlotEl = e.target.closest("[data-mr-plot-toggle]");
      if (heroPlotEl) {
        e.stopPropagation();
        const flow = heroPlotEl.closest(".mr-req-hero-row.is-float-flow");
        const exp = !(flow ? flow.classList.contains("is-flow-expanded") : heroPlotEl.classList.contains("is-plot-expanded"));
        flow?.classList.toggle("is-flow-expanded", exp);
        heroPlotEl.classList.toggle("is-plot-expanded", exp);
        if (flow) applyOneFloatFlowBlock(flow, ".mr-req-poster", ".mr-req-hero-plot", 14);
        return;
      }
      const openParent = e.target.closest("[data-mr-open-parent]");
      if (openParent) {
        const found = savedRequests.find(r => r.id === openParent.dataset.mrOpenParent);
        if (found) {
          const pItem = {
            uid: found.imdbId ? `imdb_${found.imdbId}` : `ser_${normStr(found.parentShow || found.title)}`,
            imdbId: found.imdbId || "",
            tvmazeId: found.tvmazeId || null,
            tmdbId: found.tmdbId || null,
            title: found.parentShow || found.title,
            type: "series",
            poster: found.parentPoster || found.poster || "",
            year: found.parentYear || found.year || null,
            rating: found.rating || null,
            age: found.age || null,
            genres: found.genres || [],
            // Clear stale DB cast arrays so Detail Sheet loads exact verified Series Cast & Crew
            cast: [],
            directors: [],
            writers: [],
            castDetailed: [],
            matchedSeasonNum: found.seasonNum || 1
          };
          openDetailSheet(pItem, true);
        }
        return;
      }
      const openCard = e.target.closest("[data-mr-open-req]");
      if (openCard) {
        const found = savedRequests.find(r => r.id === openCard.dataset.mrOpenReq);
        if (found) {
          const isEpReq = found.type === "episode" || Boolean(found.seasonNum && found.episodeNum);
          if (isEpReq) {
            const pItem = {
              uid: found.imdbId ? `imdb_${found.imdbId}` : `ser_${normStr(found.parentShow || found.title)}`,
              imdbId: found.imdbId || "",
              tvmazeId: found.tvmazeId || null,
              tmdbId: found.tmdbId || null,
              title: found.parentShow || found.title,
              type: "series",
              poster: found.parentPoster || found.poster || "",
              year: found.parentYear || found.year || null,
              rating: found.rating || null,
              age: found.age || null,
              genres: found.genres || [],
              cast: [],
              directors: [],
              writers: [],
              castDetailed: [],
              matchedSeasonNum: found.seasonNum || 1,
              highlightSeasonNum: found.seasonNum || null,
              highlightEpisodeNum: found.episodeNum || null
            };
            openDetailSheet(pItem, true, { scrollToEpisodes: Boolean(found.seasonNum || found.episodeNum) });
          } else {
            openDetailSheet({ ...found }, false);
          }
        }
        return;
      }
      // Tapping vacant space inside a Hero card or its description expands/collapses description without leaving card
      const heroExpEl = e.target.closest("[data-mr-hero-expand]");
      if (heroExpEl && !e.target.closest("button, a, input, textarea, select, [data-mr-open-req], [data-mr-open-parent]")) {
        e.stopPropagation();
        const flow = heroExpEl.querySelector(".mr-req-hero-row.is-float-flow");
        const mp = heroExpEl.querySelector(".mr-req-hero-plot");
        if (mp && !mp.classList.contains("is-empty")) {
          const exp = !(flow ? flow.classList.contains("is-flow-expanded") : mp.classList.contains("is-plot-expanded"));
          flow?.classList.toggle("is-flow-expanded", exp);
          mp.classList.toggle("is-plot-expanded", exp);
          if (flow) applyOneFloatFlowBlock(flow, ".mr-req-poster", ".mr-req-hero-plot", 14);
        }
        return;
      }
      // Tapping anywhere else on an episode card (not inputs/buttons/thumb/title/chips) stretches that episode card to reveal full description
      const expCard = e.target.closest("[data-mr-ep-expandable]");
      if (expCard && !e.target.closest("button, a, input, textarea, select, [data-mr-open-req]")) {
        expCard.classList.toggle("is-ep-expanded");
        const epFlow = expCard.querySelector(".mr-req-ep-flow");
        if (epFlow) applyOneFloatFlowBlock(epFlow, ".mr-req-ep-thumb", ".mr-req-ep-plot", 14);
      }
    };
    panel.onkeydown = (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const target = e.target.closest("[data-mr-open-req], [data-mr-open-parent]");
      if (target) { e.preventDefault(); target.click(); }
    };
  }

  // ---------- Detail Sheet ----------
  let detailHistoryStack = [];
  function pushPortalHistory(tag) {
    if (window.AppHistory?.push) {
      window.AppHistory.push(tag);
      return;
    }
    try {
      if (!window.__mrStandalonePopBound) {
        window.__mrStandalonePopBound = true;
        window.addEventListener("popstate", () => {
          const closed = handlePortalBack();
          if (closed && hasOpenPortalLayer() && !window.history.state?.__mrGuard) {
            try { window.history.pushState({ __mrGuard: true, tag: "rearm" }, "", location.href); } catch {}
          }
        });
      }
      if (!window.history.state?.__mrGuard) {
        window.history.pushState({ __mrGuard: true, tag }, "", location.href);
      }
    } catch {}
  }
  function ensureDetailSheet() {
    let sh = document.getElementById("movie-detail-sheet");
    if (sh) return sh;
    sh = document.createElement("div");
    sh.id = "movie-detail-sheet";
    sh.className = "hidden";
    sh.setAttribute("role", "dialog");
    sh.setAttribute("aria-modal", "true");
    sh.setAttribute("data-ui-overlay", "true");
    sh.innerHTML = `<div class="mr-detail-head-wrap"><div class="mr-search-credit-shell"><div class="mr-overlay-pill is-movie-search-open">${buildSearchPillMarkup({ inputAttr: "data-mr-det-search", clearAttr: "data-mr-det-clear", goAttr: "data-mr-det-go" })}<button type="button" class="mr-circle-btn is-amber" data-mr-det-reqs aria-label="Request List" title="Request List">${ICON_LIST}<span class="mr-det-req-badge" data-movie-req-count hidden>0</span></button><button type="button" class="mr-circle-btn is-close" data-mr-det-close aria-label="Close details">×</button></div><div class="mr-det-quota-bar hidden" data-mr-quota-detail></div></div></div><div class="mr-detail-scroll" data-mr-det-body></div><div class="mr-portal-foot" data-mr-portal-foot="det"></div>`;
    sh.querySelector("[data-mr-det-close]").onclick = closeDetailSheet;
    sh.querySelector("[data-mr-det-reqs]").onclick = () => { detailOpenedFromRequests = false; closeDetailSheet(); openRequestsView(); };
    const detInp = sh.querySelector("[data-mr-det-search]");
    const detGo = sh.querySelector("[data-mr-det-go]");
    const detBody = sh.querySelector("[data-mr-det-body]");

    const launchDetSearch = (autoSearch = false) => {
      const val = String(detInp?.value || "");
      if (detInp) detInp.value = "";
      openHomeSearch({ prefill: val, autoSearch, returnTo: "detail" });
    };
    detInp.addEventListener("click", () => launchDetSearch(false));
    detInp.addEventListener("input", () => { if (detInp.value.trim()) launchDetSearch(false); });
    detGo.addEventListener("click", () => launchDetSearch(true));

    sh._syncDock = mountPortalFooterDock(sh.querySelector("[data-mr-portal-foot='det']"), () => detBody, "detail");
    document.body.appendChild(sh);
    window.syncMovieReqBadges?.();
    return sh;
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s: s * 100, l: l * 100 };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(100, s)) / 100;
    l = Math.max(0, Math.min(100, l)) / 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function relLuminance(r, g, b) {
    const f = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function pickZoneColor(data, w, h, x0f, x1f, y0f, y1f) {
    const x0 = Math.round(x0f * w), x1 = Math.min(w, Math.round(x1f * w));
    const y0 = Math.round(y0f * h), y1 = Math.min(h, Math.round(y1f * h));
    let r = 0, g = 0, b = 0, count = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * w + x) * 4;
        const a = data[i + 3] / 255;
        r += data[i] * a; g += data[i + 1] * a; b += data[i + 2] * a;
        count += a;
      }
    }
    if (!count) return null;
    const hsl = rgbToHsl(r / count, g / count, b / count);
    return { ...hsl, mono: hsl.s < 7 };
  }
  function makeSpatialBackdrop(pal, day) {
    const grid = pal._posterGrid;
    if (!grid) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = grid.size;
    canvas.className = 'mr-poster-grid ' + (day ? 'mr-poster-grid-day' : 'mr-poster-grid-night');
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const image = ctx.createImageData(grid.size, grid.size);
    for (let i = 0; i < grid.size * grid.size; i++) {
      const p = i * 4;
      const z = rgbToHsl(grid.data[p], grid.data[p + 1], grid.data[p + 2]);
      let light = day ? 66 + z.l * 0.14 : 8 + z.l * 0.24;
      const rgb = hslToRgb(z.h, z.s, light);
      image.data[p] = rgb[0]; image.data[p + 1] = rgb[1];
      image.data[p + 2] = rgb[2]; image.data[p + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  function extractPosterSpatialPalette(cvData, w, h) {
    // True 3x3 grid color composition mapping across exact poster regions
    const tl = pickZoneColor(cvData, w, h, 0, (1/3), 0, (1/3));
    const top = pickZoneColor(cvData, w, h, (1/3), (2/3), 0, (1/3));
    const tr = pickZoneColor(cvData, w, h, (2/3), 1, 0, (1/3));
    const left = pickZoneColor(cvData, w, h, 0, (1/3), (1/3), (2/3));
    const center = pickZoneColor(cvData, w, h, (1/3), (2/3), (1/3), (2/3));
    const right = pickZoneColor(cvData, w, h, (2/3), 1, (1/3), (2/3));
    const bl = pickZoneColor(cvData, w, h, 0, (1/3), (2/3), 1);
    const bottom = pickZoneColor(cvData, w, h, (1/3), (2/3), (2/3), 1);
    const br = pickZoneColor(cvData, w, h, (2/3), 1, (2/3), 1);
    const full = pickZoneColor(cvData, w, h, 0, 1, 0, 1);
    if (!full) return null;
    const norm = (z) => z || full;
    return {
      tl: norm(tl || left || top),
      tr: norm(tr || right || top),
      left: norm(left || tl || bl),
      center: norm(center),
      right: norm(right || tr || br),
      bl: norm(bl || left || bottom),
      br: norm(br || right || bottom),
      top: norm(top || center),
      bottom: norm(bottom || center),
      full
    };
  }
  const ZONE_THEME_PROPS = [
    "--mr-show-h", "--mr-show-s", "--mr-show-h2", "--mr-show-s2",
    "--mr-dk-tl", "--mr-dk-tr", "--mr-dk-ml", "--mr-dk-c", "--mr-dk-mr", "--mr-dk-bl", "--mr-dk-br",
    "--mr-dk-top-base", "--mr-dk-mid-base", "--mr-dk-bot-base",
    "--mr-dk-bar-l", "--mr-dk-bar-m", "--mr-dk-bar-r", "--mr-dk-bar-bd",
    "--mr-dk-surf-l", "--mr-dk-surf-m", "--mr-dk-surf-r",
    "--mr-dk-bot-l", "--mr-dk-bot-r", "--mr-dk-bot-bd",
    "--mr-dk-acc-l", "--mr-dk-acc-c", "--mr-dk-acc-r", "--mr-dk-acc-text",
    "--mr-dk-cta-grad", "--mr-dk-cta-ink", "--mr-dk-cta-bd",
    "--mr-dy-tl", "--mr-dy-tr", "--mr-dy-ml", "--mr-dy-c", "--mr-dy-mr", "--mr-dy-bl", "--mr-dy-br",
    "--mr-dy-top-base", "--mr-dy-mid-base", "--mr-dy-bot-base",
    "--mr-dy-bar-l", "--mr-dy-bar-m", "--mr-dy-bar-r", "--mr-dy-bar-bd",
    "--mr-dy-surf-l", "--mr-dy-surf-m", "--mr-dy-surf-r",
    "--mr-dy-bot-l", "--mr-dy-bot-r", "--mr-dy-bot-bd",
    "--mr-dy-acc-l", "--mr-dy-acc-c", "--mr-dy-acc-r", "--mr-dy-acc-text",
    "--mr-dy-cta-grad", "--mr-dy-cta-ink", "--mr-dy-cta-bd"
  ];
  const activeSpatialPaletteMap = new WeakMap();
  const spatialTweenMap = new WeakMap();
  function clearShowThemeColor(sh) {
    if (!sh) return;
    const tw = spatialTweenMap.get(sh);
    if (tw) { clearInterval(tw); spatialTweenMap.delete(sh); }
    activeSpatialPaletteMap.delete(sh);
    sh.classList.remove("has-show-theme");
    sh.classList.remove('has-poster-grid');
    sh.querySelectorAll('.mr-poster-grid').forEach(node => node.remove());
    for (const p of ZONE_THEME_PROPS) sh.style.removeProperty(p);
  }
  function lerpPaletteZone(a, b, t) {
    if (!a || !b) return b || a;
    let dh = ((b.h - a.h + 540) % 360) - 180;
    const h = Math.round(((a.h + dh * t) + 360) % 360);
    const s = Math.round(a.s + (b.s - a.s) * t);
    const l = Math.round(a.l + (b.l - a.l) * t);
    const mono = (t >= 0.5) ? Boolean(b.mono) : Boolean(a.mono);
    return { h, s, l, mono, w: b.w || 1 };
  }
  function interpolateSpatialPalettes(fromPal, toPal, t) {
    const keys = ["tl", "tr", "left", "center", "right", "bl", "br", "top", "bottom", "full"];
    const out = {};
    for (const k of keys) out[k] = lerpPaletteZone(fromPal[k], toPal[k], t);
    return out;
  }
  function transitionShowSpatialTheme(el, targetPal, durationMs = 680) {
    if (!el || !targetPal) return;
    const prevTw = spatialTweenMap.get(el);
    if (prevTw) { clearInterval(prevTw); spatialTweenMap.delete(el); }
    const fromPal = activeSpatialPaletteMap.get(el);
    if (!fromPal || document.hidden || !el.classList.contains("has-show-theme")) {
      setSheetSpatialTheme(el, targetPal);
      return;
    }
    const steps = 10;
    const stepMs = Math.max(48, Math.round(durationMs / steps));
    let step = 0;
    const id = window.setInterval(() => {
      if (!el.isConnected || document.hidden) {
        clearInterval(id);
        spatialTweenMap.delete(el);
        if (el.isConnected) setSheetSpatialTheme(el, targetPal);
        return;
      }
      step++;
      const rawT = Math.min(1, step / steps);
      const easedT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
      if (step >= steps) {
        clearInterval(id);
        spatialTweenMap.delete(el);
        setSheetSpatialTheme(el, targetPal);
        return;
      }
      const midPal = interpolateSpatialPalettes(fromPal, targetPal, easedT);
      setSheetSpatialTheme(el, midPal, true);
      activeSpatialPaletteMap.set(el, midPal);
    }, stepMs);
    spatialTweenMap.set(el, id);
  }
  function setSheetSpatialTheme(sh, pal, _isMidTween = false) {
    if (!sh || !pal) return;
    if (!_isMidTween) {
      const prevTw = spatialTweenMap.get(sh);
      if (prevTw) { clearInterval(prevTw); spatialTweenMap.delete(sh); }
    }
    const previousPalette = activeSpatialPaletteMap.get(sh);
    activeSpatialPaletteMap.set(sh, pal);
    if ((sh.id === "movie-detail-sheet" || sh.matches('.mr-req-card.is-hero-card')) && !_isMidTween &&
        (previousPalette !== pal || !sh.classList.contains('has-poster-grid'))) {
      try {
        const night = makeSpatialBackdrop(pal, false);
        const day = makeSpatialBackdrop(pal, true);
        if (night && day) {
          sh.querySelectorAll('.mr-poster-grid').forEach(node => node.remove());
          sh.prepend(night, day);
          sh.classList.add('has-poster-grid');
        }
      } catch {}
    }
    const isMono = z => Boolean(z?.mono);
    const dkSat = (z, mul = 0.86, min = 42, max = 78) => isMono(z) ? Math.min(18, z.s) : Math.round(Math.max(min, Math.min(max, z.s * mul)));
    const dySat = (z, mul = 0.90, min = 52, max = 88) => isMono(z) ? Math.min(18, z.s) : Math.round(Math.max(min, Math.min(max, z.s * mul)));
    // Keep Day spatial fills genuinely vibrant yet mathematically guaranteed >= 8:1 contrast against #071020 ink
    const dySafeLum = (h, s, targetL = 76) => {
      let l = targetL;
      while (l < 92 && relLuminance(...hslToRgb(h, s, l)) < 0.44) l += 2;
      return l;
    };
    const dySpot = (z, targetL = 75, alpha = 0.84) => {
      const sat = dySat(z, 0.95, 58, 90);
      return rgbaHsl(z.h, sat, dySafeLum(z.h, sat, targetL), alpha);
    };
    const dyTint = (z, targetL = 87, alpha = 0.84) => {
      const sat = dySat(z, 0.78, 42, 74);
      return rgbaHsl(z.h, sat, dySafeLum(z.h, sat, targetL), alpha);
    };

    // Keep dark glow spots rich & distinctly color-graded while preserving #fff/#f1f5f9 readability
    const dkGlowLum = (z, target = 28) => {
      if (isMono(z)) return 20;
      const warmPenalty = (z.h >= 38 && z.h <= 165) ? 4 : 0;
      return Math.max(18, Math.min(32, target - warmPenalty));
    };
    const hslaStr = (h, s, l, a = 1) => a >= 0.999 ? `hsl(${h}, ${s}%, ${l}%)` : `hsla(${h}, ${s}%, ${l}%, ${a.toFixed(2)})`;
    const rgbaHsl = (h, s, l, a) => {
      const [r, g, b] = hslToRgb(h, s, l);
      return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
    };
    // Build crisp vivid CTA stop capped to ensure >= 4.5:1 contrast with white (or dark ink if mono silver)
    const vividCtaStop = (z, baseL = 42) => {
      const h = z.h, s = isMono(z) ? 14 : Math.max(66, Math.min(88, z.s));
      let l = baseL;
      while (l > 24 && relLuminance(...hslToRgb(h, s, l)) > 0.20) l -= 3;
      return `hsl(${h}, ${s}%, ${l}%)`;
    };
    const vividAccentTextDk = (z) => {
      const h = z.h, s = isMono(z) ? 16 : Math.max(72, Math.min(92, z.s));
      let l = 76;
      while (l < 86 && relLuminance(...hslToRgb(h, s, l)) < 0.42) l += 2;
      return `hsl(${h}, ${s}%, ${l}%)`;
    };
    const vividAccentTextDy = (z) => {
      const h = z.h, s = isMono(z) ? 18 : Math.max(72, Math.min(90, z.s));
      let l = 33;
      while (l > 20 && relLuminance(...hslToRgb(h, s, l)) > 0.14) l -= 2;
      return `hsl(${h}, ${s}%, ${l}%)`;
    };

    const { tl, tr, left, center, right, bl, br, top, bottom } = pal;

    // Night spatial palette tokens (full 3x3 grid color grading)
    const vars = {
      "--mr-show-h": String(left.h),
      "--mr-show-s": `${dkSat(left, 0.90, 48, 86)}%`,
      "--mr-show-h2": String(right.h),
      "--mr-show-s2": `${dkSat(right, 0.90, 48, 86)}%`,
      "--mr-dk-tl": rgbaHsl(tl.h, dkSat(tl, 0.95, 52, 88), dkGlowLum(tl, 29), 0.68),
      "--mr-dk-tr": rgbaHsl(tr.h, dkSat(tr, 0.95, 52, 88), dkGlowLum(tr, 29), 0.68),
      "--mr-dk-ml": rgbaHsl(left.h, dkSat(left, 0.92, 48, 84), dkGlowLum(left, 25), 0.56),
      "--mr-dk-c": rgbaHsl(center.h, dkSat(center, 0.92, 48, 84), dkGlowLum(center, 25), 0.62),
      "--mr-dk-mr": rgbaHsl(right.h, dkSat(right, 0.92, 48, 84), dkGlowLum(right, 25), 0.56),
      "--mr-dk-bl": rgbaHsl(bl.h, dkSat(bl, 0.92, 48, 86), dkGlowLum(bl, 27), 0.66),
      "--mr-dk-br": rgbaHsl(br.h, dkSat(br, 0.92, 48, 86), dkGlowLum(br, 27), 0.66),
      "--mr-dk-top-base": hslaStr(top.h, dkSat(top, 0.72, 34, 62), 11),
      "--mr-dk-mid-base": hslaStr(center.h, dkSat(center, 0.68, 30, 58), 10),
      "--mr-dk-bot-base": hslaStr(bottom.h, dkSat(bottom, 0.72, 34, 62), 11),
      "--mr-dk-bar-l": rgbaHsl(tl.h, dkSat(tl, 0.76, 32, 66), 16, 0.86),
      "--mr-dk-bar-m": rgbaHsl(top.h, dkSat(top, 0.68, 28, 60), 14, 0.86),
      "--mr-dk-bar-r": rgbaHsl(tr.h, dkSat(tr, 0.76, 32, 66), 16, 0.86),
      "--mr-dk-bar-bd": rgbaHsl(center.h, dkSat(center, 0.84, 42, 78), 58, 0.46),
      "--mr-dk-surf-l": rgbaHsl(left.h, dkSat(left, 0.68, 30, 60), 14, 0.80),
      "--mr-dk-surf-m": rgbaHsl(center.h, dkSat(center, 0.64, 28, 56), 13, 0.80),
      "--mr-dk-surf-r": rgbaHsl(right.h, dkSat(right, 0.68, 30, 60), 14, 0.80),
      "--mr-dk-bot-l": rgbaHsl(bl.h, dkSat(bl, 0.68, 30, 60), 14, 0.82),
      "--mr-dk-bot-r": rgbaHsl(br.h, dkSat(br, 0.68, 30, 60), 14, 0.82),
      "--mr-dk-bot-bd": rgbaHsl(bottom.h, dkSat(bottom, 0.72, 36, 72), 56, 0.34),
      "--mr-dk-acc-l": hslaStr(left.h, isMono(left) ? 18 : 82, 58),
      "--mr-dk-acc-c": hslaStr(center.h, isMono(center) ? 18 : 84, 58),
      "--mr-dk-acc-r": hslaStr(right.h, isMono(right) ? 18 : 84, 56),
      "--mr-dk-acc-text": vividAccentTextDk(center),
      "--mr-dk-cta-grad": `linear-gradient(135deg, ${vividCtaStop(left, 44)} 0%, ${vividCtaStop(center, 41)} 52%, ${vividCtaStop(right, 40)} 100%)`,
      "--mr-dk-cta-ink": "#ffffff",
      "--mr-dk-cta-bd": rgbaHsl(center.h, isMono(center) ? 24 : 86, 74, 0.52),

      // Day mode vibrant spatial palette (full 3x3 grid color grading with >= 8:1 dark ink contrast)
      "--mr-dy-tl": dySpot(tl, 73, 0.86),
      "--mr-dy-tr": dySpot(tr, 73, 0.86),
      "--mr-dy-ml": dySpot(left, 75, 0.76),
      "--mr-dy-c": dySpot(center, 76, 0.82),
      "--mr-dy-mr": dySpot(right, 75, 0.76),
      "--mr-dy-bl": dySpot(bl, 74, 0.85),
      "--mr-dy-br": dySpot(br, 74, 0.85),
      "--mr-dy-top-base": hslaStr(top.h, dySat(top, 0.68, 42, 70), dySafeLum(top.h, dySat(top, 0.68, 42, 70), 85)),
      "--mr-dy-mid-base": hslaStr(center.h, dySat(center, 0.64, 38, 66), dySafeLum(center.h, dySat(center, 0.64, 38, 66), 86)),
      "--mr-dy-bot-base": hslaStr(bottom.h, dySat(bottom, 0.68, 42, 70), dySafeLum(bottom.h, dySat(bottom, 0.68, 42, 70), 85)),
      "--mr-dy-bar-l": dyTint(tl, 88, 0.88),
      "--mr-dy-bar-m": dyTint(top, 90, 0.86),
      "--mr-dy-bar-r": dyTint(tr, 88, 0.88),
      "--mr-dy-bar-bd": hslaStr(center.h, dySat(center, 0.72, 42, 72), 52),
      "--mr-dy-surf-l": dyTint(left, 88, 0.84),
      "--mr-dy-surf-m": dyTint(center, 90, 0.84),
      "--mr-dy-surf-r": dyTint(right, 88, 0.84),
      "--mr-dy-bot-l": dyTint(bl, 87, 0.84),
      "--mr-dy-bot-r": dyTint(br, 87, 0.84),
      "--mr-dy-bot-bd": rgbaHsl(bottom.h, dySat(bottom, 0.68, 38, 68), 54, 0.62),
      "--mr-dy-acc-l": hslaStr(left.h, isMono(left) ? 20 : 82, 38),
      "--mr-dy-acc-c": hslaStr(center.h, isMono(center) ? 20 : 82, 36),
      "--mr-dy-acc-r": hslaStr(right.h, isMono(right) ? 20 : 82, 36),
      "--mr-dy-acc-text": vividAccentTextDy(center),
      "--mr-dy-cta-grad": `linear-gradient(135deg, ${vividCtaStop(left, 38)} 0%, ${vividCtaStop(center, 35)} 52%, ${vividCtaStop(right, 34)} 100%)`,
      "--mr-dy-cta-ink": "#ffffff",
      "--mr-dy-cta-bd": hslaStr(center.h, isMono(center) ? 24 : 80, 26)
    };
    for (const [k, v] of Object.entries(vars)) sh.style.setProperty(k, v);
    sh.classList.add("has-show-theme");
    if (sh.id === "movie-detail-sheet" && !_isMidTween) {
      requestAnimationFrame(() => {
        if (!sh.isConnected) return;
        const body = sh.querySelector("[data-mr-det-body]");
        if (body?.querySelector(".mr-cinema-hero.has-detail-fade-anchor")) alignDetailWarningArrows(body);
      });
    }
  }
  function toTinySampleUrl(rawUrl) {
    if (typeof rawUrl === "string" && /^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(rawUrl.trim())) return rawUrl.trim();
    const u = cleanImgUrl(rawUrl);
    if (!u) return "";
    if (/media-amazon\.com\/images\/M\//i.test(u)) return u.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, "._V1_QL65_UX128_.$1");
    if (/images\.metahub\.space\/poster\/(?:medium|large)\//i.test(u)) return u.replace(/\/poster\/(?:medium|large)\//i, "/poster/small/");
    if (/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\//i.test(u)) return u.replace(/\/t\/p\/(?:w\d+|original)\//i, "/t/p/w185/");
    return u;
  }
  function buildPosterThemeProbes(item) {
    const probes = [];
    const seen = new Set();
    const isDirectCorsUrl = (u) => {
      if (u.startsWith("data:") || u.startsWith("blob:")) return true;
      try {
        const parsed = new URL(u, location.href);
        if (parsed.origin === location.origin) return true;
        return /^(?:image\.tmdb\.org|upload\.wikimedia\.org|is\d+-ssl\.mzstatic\.com)$/i.test(parsed.hostname);
      } catch { return false; }
    };
    const isKnownBlockedCors = (u) => /(?:images\.metahub\.space|media-amazon\.com|static\.tvmaze\.com)/i.test(u);
    const workerBase = getWorkerBase();
    const canUseWorkerProxy = (() => {
      try {
        if (!/^https?:/i.test(location.protocol)) return false;
        const wo = new URL(workerBase).origin;
        // Live Cloudflare Worker allows production ALLOWED_ORIGIN (or same-origin dev)
        return location.origin === wo || /anki0007\.github\.io$/i.test(location.hostname);
      } catch { return false; }
    })();
    const pushUrl = (raw) => {
      const tiny = toTinySampleUrl(raw);
      if (!tiny) return;
      if (isDirectCorsUrl(tiny)) {
        if (!seen.has(tiny)) { seen.add(tiny); probes.push(tiny); }
        return;
      }
      if (canUseWorkerProxy) {
        const proxied = `${workerBase}?action=proxy_img&url=${encodeURIComponent(tiny)}`;
        if (!seen.has(proxied)) { seen.add(proxied); probes.push(proxied); }
      }
      // On non-production localhost harnesses (e.g. test servers with ACAO:*), only try non-blocked URLs directly
      if (!canUseWorkerProxy || !isKnownBlockedCors(tiny)) {
        if (!seen.has(tiny)) { seen.add(tiny); probes.push(tiny); }
      }
    };
    // Exact order rendered by .mr-hero-poster so extracted theme always matches visible poster
    if (Array.isArray(item.posterPool)) item.posterPool.forEach(pushUrl);
    if (item.poster) pushUrl(item.poster);
    if (item.imdbId && /^tt\d{6,10}$/i.test(item.imdbId)) pushUrl(`https://images.metahub.space/poster/small/${item.imdbId}/img`);
    return probes;
  }
  const posterPaletteCache = new Map();
  const requestInitialPosterThemes = new Map();
  let stopRequestThemeObserver = null;
  function loadAndSamplePosterUrl(srcUrl, signal) {
    if (srcUrl && posterPaletteCache.has(srcUrl)) return Promise.resolve(posterPaletteCache.get(srcUrl));
    return new Promise((resolve) => {
      if (signal?.aborted) { resolve(null); return; }
      let done = false;
      const finish = (val) => {
        if (!done) {
          done = true;
          if (val && srcUrl) {
            if (posterPaletteCache.size > 40) posterPaletteCache.delete(posterPaletteCache.keys().next().value);
            posterPaletteCache.set(srcUrl, val);
          }
          resolve(val);
        }
      };
      try {
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.referrerPolicy = "no-referrer";
        const onAbort = () => finish(null);
        signal?.addEventListener("abort", onAbort, { once: true });
        im.onload = () => {
          signal?.removeEventListener("abort", onAbort);
          try {
            const cw = 24, ch = 24;
            const cv = document.createElement("canvas");
            cv.width = cw; cv.height = ch;
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            if (!ctx) { finish(null); return; }
            ctx.drawImage(im, 0, 0, cw, ch);
            const pixels = ctx.getImageData(0, 0, cw, ch).data;
            const pal = extractPosterSpatialPalette(pixels, cw, ch);
            if (pal) pal._posterGrid = { size: cw, data: pixels };
            finish(pal || null);
          } catch {
            finish(null);
          }
        };
        im.onerror = () => { signal?.removeEventListener("abort", onAbort); finish(null); };
        im.src = srcUrl;
      } catch {
        finish(null);
      }
    });
  }
  async function extractShowSpatialTheme(item, signal, maxWaitMs = 1200) {
    if (!item || signal?.aborted) return null;
    const probes = buildPosterThemeProbes(item);
    if (!probes.length) return null;
    const triedUrls = new Set();
    const runProbes = async () => {
      for (const u of probes) {
        if (signal?.aborted) return null;
        triedUrls.add(u);
        const pal = await loadAndSamplePosterUrl(u, signal);
        if (pal) {
          pal._sampledUrl = u;
          pal._triedUrls = triedUrls;
          return pal;
        }
      }
      return null;
    };
    return await withCap(runProbes(), maxWaitMs).catch(() => null);
  }
  async function samplePaletteForPosterUrl(rawUrl, imdbId = "", maxWaitMs = 1500) {
    if (!rawUrl) return null;
    // Only sample this poster. An IMDb fallback can depict a different image.
    const probes = buildPosterThemeProbes({ poster: rawUrl, posterPool: [rawUrl] });
    for (const p of probes) {
      if (posterPaletteCache.has(p)) return posterPaletteCache.get(p);
    }
    const runner = new Promise(resolve => {
      let remaining = probes.length;
      if (!remaining) { resolve(null); return; }
      for (const p of probes) {
        loadAndSamplePosterUrl(p, null).then(pal => {
          if (pal) { pal._sampledUrl = p; resolve(pal); }
          if (--remaining === 0) resolve(null);
        }).catch(() => { if (--remaining === 0) resolve(null); });
      }
    });
    return await withCap(runner, maxWaitMs).catch(() => null);
  }

  let posterRotatorTimer = 0;
  let posterRotatorEarlyTimer = 0;
  const posterRetryAfter = new Map();
  function stopGlobalPosterTicker() {
    if (posterRotatorTimer) { clearInterval(posterRotatorTimer); posterRotatorTimer = 0; }
    if (posterRotatorEarlyTimer) { clearTimeout(posterRotatorEarlyTimer); posterRotatorEarlyTimer = 0; }
  }
  function applyRotPoolToImg(imgEl, rawPool, targetWidth = 360) {
    if (!imgEl || !Array.isArray(rawPool) || !rawPool.length) return;
    let existing = [];
    try { existing = JSON.parse(imgEl.getAttribute("data-mr-rot-pool") || "[]"); } catch {}
    const curSrc = imgEl.getAttribute("src") || "";
    const merged = collectDistinctPosters([curSrc, ...existing, ...rawPool].filter(Boolean), targetWidth, false);
    if (merged.length > 1) {
      const head = merged[0];
      const tail = existing.length <= 1 ? shuffleUnpredictable(merged.slice(1)) : merged.slice(1);
      const nextPool = [head, ...tail];
      imgEl.setAttribute("data-mr-rot-pool", JSON.stringify(nextPool));
      ensureGlobalPosterTicker(existing.length <= 1);
    }
  }
  async function rotateOnePosterImg(imgEl) {
    if (!imgEl || !imgEl.isConnected || imgEl.dataset.mrRotBusy === "1") return;
    const lastAt = Number(imgEl.dataset.mrLastRotAt || 0);
    if (lastAt && (Date.now() - lastAt < 3000)) return;
    const box = imgEl.parentElement;
    if (!box) return;
    let pool = [];
    try { pool = JSON.parse(imgEl.getAttribute("data-mr-rot-pool") || "[]"); } catch {}
    if (!Array.isArray(pool) || pool.length < 2) return;
    imgEl.dataset.mrRotBusy = "1";
    const isPortraitSlot = !box.classList.contains("wide");
    try {
      const curSrc = imgEl.getAttribute("src") || "";
      let curIdx = pool.indexOf(curSrc);
      if (curIdx < 0) {
        const ck = visualImgKey(curSrc);
        curIdx = pool.findIndex(u => visualImgKey(u) === ck);
      }
      let nextUrl = "";
      const failedThisTick = new Set();
      const baseIdx = curIdx >= 0 ? curIdx : pool.length - 1;
      const attempts = Math.min(4, pool.length - 1);
      for (let attempt = 0; attempt < attempts; attempt++) {
        const nextIdx = (baseIdx + attempt + 1) % pool.length;
        const candUrl = pool[nextIdx];
        const candKey = visualImgKey(candUrl || "");
        if (!candUrl || candUrl === curSrc || candKey === visualImgKey(curSrc) || failedThisTick.has(candKey)) continue;
        if (Number(posterRetryAfter.get(candKey) || 0) > Date.now()) continue;
        const ok = await predecodeImg(candUrl, 20, isPortraitSlot ? "portrait" : "any");
        if (!imgEl.isConnected || document.hidden) { imgEl.dataset.mrRotBusy = "0"; return; }
        if (ok) {
          posterRetryAfter.delete(candKey);
          nextUrl = candUrl;
          break;
        }
        failedThisTick.add(candKey);
        posterRetryAfter.set(candKey, Date.now() + 15000);
        if (posterRetryAfter.size > 120) posterRetryAfter.delete(posterRetryAfter.keys().next().value);
      }
      if (pool.length > 1) imgEl.setAttribute("data-mr-rot-pool", JSON.stringify(pool));
      else imgEl.removeAttribute("data-mr-rot-pool");
      if (!nextUrl) { imgEl.dataset.mrRotBusy = "0"; return; }
      const detSheet = box.closest("[data-mr-hero-poster]") ? document.getElementById("movie-detail-sheet") : null;
      let standby = box.querySelector(":scope > .mr-rot-standby");
      if (!standby) {
        standby = document.createElement("img");
        standby.className = "mr-rot-standby";
        standby.alt = "";
        standby.setAttribute("aria-hidden", "true");
        standby.decoding = "async";
        standby.referrerPolicy = "no-referrer";
        imgEl.insertAdjacentElement("afterend", standby);
      }
      if (imgEl.classList.contains("mr-adult-blur")) standby.classList.add("mr-adult-blur");
      else standby.classList.remove("mr-adult-blur");
      standby.classList.add("no-trans");
      standby.classList.remove("is-rot-in");
      standby.src = nextUrl;
      try { if (typeof standby.decode === "function") await standby.decode(); } catch {}
      if (!imgEl.isConnected || !box.isConnected) { imgEl.dataset.mrRotBusy = "0"; return; }
      void standby.offsetWidth;
      standby.classList.remove("no-trans");
      requestAnimationFrame(() => {
        if (!standby.isConnected) { imgEl.dataset.mrRotBusy = "0"; return; }
        standby.classList.add("is-rot-in");
        imgEl.dataset.mrLastRotAt = String(Date.now());
        window.setTimeout(() => {
          if (!imgEl.isConnected || !standby.isConnected) return;
          imgEl.src = nextUrl;
          if (detSheet && state.activeDetailItem) {
            state.activeDetailItem._curHeroPosterSrc = nextUrl;
            refreshPosterRatingStrip(state.activeDetailItem);
          }
          const finishSwap = () => {
            if (!standby.isConnected) return;
            standby.classList.add("no-trans");
            standby.classList.remove("is-rot-in");
            void standby.offsetWidth;
            standby.classList.remove("no-trans");
            imgEl.dataset.mrRotBusy = "0";
          };
          if (typeof imgEl.decode === "function") imgEl.decode().then(finishSwap).catch(finishSwap);
          else finishSwap();
        }, 760);
      });
    } catch {
      imgEl.dataset.mrRotBusy = "0";
    }
  }
  function tickGlobalPosterRotator() {
    if (document.hidden) return;
    const sh = document.getElementById("movie-detail-sheet");
    const ov = document.getElementById("movie-portal-overlay");
    const detOpen = Boolean(sh && !sh.classList.contains("hidden"));
    const ovOpen = Boolean(ov && !ov.classList.contains("hidden"));
    if (!detOpen && !ovOpen) { stopGlobalPosterTicker(); return; }
    const root = detOpen ? sh : ov;
    const imgs = [...root.querySelectorAll("img[data-mr-rot-pool]:not(.mr-rot-standby)")];
    if (!imgs.length) return;
    const vh = window.innerHeight || 800;
    const vw = window.innerWidth || 400;
    const visible = imgs.filter(im => {
      const box = im.parentElement;
      if (!box) return false;
      const r = box.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > -40 && r.top < vh + 40 && r.right > -40 && r.left < vw + 40;
    });
    const picks = [];
    const rest = visible.filter(im => !im.closest("[data-mr-hero-poster]"));
    if (!visible.length && !picks.length) return;
    if (rest.length) {
      const rotStart = (Number(root.dataset.mrRotCursor || 0)) % rest.length;
      const maxOther = detOpen ? 1 : 2;
      for (let k = 0; k < Math.min(maxOther, rest.length); k++) {
        picks.push(rest[(rotStart + k) % rest.length]);
      }
      root.dataset.mrRotCursor = String((rotStart + maxOther) % rest.length);
    }
    picks.forEach(im => rotateOnePosterImg(im));
  }
  function prewarmVisiblePosters() {
    if (document.hidden) return;
    const sh = document.getElementById("movie-detail-sheet");
    const ov = document.getElementById("movie-portal-overlay");
    const detOpen = Boolean(sh && !sh.classList.contains("hidden"));
    const root = detOpen ? sh : (ov && !ov.classList.contains("hidden") ? ov : null);
    if (!root) return;
    const firstHero = detOpen ? root.querySelector("[data-mr-hero-poster] img[data-mr-rot-pool]:not(.mr-rot-standby)") : root.querySelector("img[data-mr-rot-pool]:not(.mr-rot-standby)");
    if (!firstHero) return;
    try {
      const pool = JSON.parse(firstHero.getAttribute("data-mr-rot-pool") || "[]");
      const nextU = pool[1];
      if (nextU) {
        predecodeImg(nextU, 20, "portrait").then(ok => {
          if (ok && (detOpen || firstHero.closest(".mr-req-card.is-hero-card"))) {
            samplePaletteForPosterUrl(nextU, detOpen ? (state.activeDetailItem?.imdbId || "") : "", 1100);
          }
        }).catch(() => {});
      }
    } catch {}
  }
  function ensureGlobalPosterTicker(kickSoon = false) {
    if (!posterRotatorTimer) {
      posterRotatorTimer = window.setInterval(tickGlobalPosterRotator, 1500);
    }
    if (kickSoon) {
      window.setTimeout(prewarmVisiblePosters, 80);
      if (posterRotatorEarlyTimer) clearTimeout(posterRotatorEarlyTimer);
      posterRotatorEarlyTimer = window.setTimeout(() => {
        posterRotatorEarlyTimer = 0;
        tickGlobalPosterRotator();
      }, 1300);
    }
  }

  let ageRetryTimer = 0;
  const clearAgeRetryTimer = () => { if (ageRetryTimer) { clearTimeout(ageRetryTimer); ageRetryTimer = 0; } };

  function buildAgeCellInnerHTML(cleanAge, retrying = false) {
    if (cleanAge) {
      return `<span class="mr-score-k">Age</span><span class="mr-score-v">${esc(cleanAge.short)}</span><span class="mr-score-sub">${esc(cleanAge.src || "Certificate source unavailable")}</span>`;
    }
    if (retrying) {
      return `<span class="mr-score-k">Age</span><span class="mr-score-v mr-age-checking"><span class="mr-spin" style="width:10px;height:10px;flex-basis:10px;"></span>Checking...</span><span class="mr-score-sub">Cert verify ho raha hai</span>`;
    }
    return `<span class="mr-score-k">Age</span><span class="mr-score-v">Not Listed</span><span class="mr-score-sub">Certificate abhi available nahi hai</span>`;
  }

  function startAgeCountdown(item, body) {
    clearAgeCountdownTimer();
    if (!item || !body) return;
    const saved = isRequested(item.uid);
    const gate = saved ? { state: "allowed", minAge: 0, text: "" } : getAgeGateInfo(item);
    const detReqSt = getShowReqState(item.uid);
    const qInit = !isAdminNow() ? getClientQuotaSnapshot() : null;
    const needsAgeTick = !saved && gate.state !== "allowed";
    const needsCdTick = detReqSt.state === "cooldown";
    const needsQuotaTick = Boolean(!saved && qInit?.blockedBy && gate.state !== "locked" && detReqSt.state !== "cooldown");
    if (!needsAgeTick && !needsCdTick && !needsQuotaTick) return;
    const ageCdEl = needsAgeTick ? body.querySelector("[data-mr-age-cd]") : null;
    const cdWatchEl = needsCdTick ? body.querySelector("[data-mr-cd-watch]") : null;
    const qCdEl = needsQuotaTick ? body.querySelector("[data-mr-quota-cd]") : null;
    const btnWatchEl = needsQuotaTick ? body.querySelector("[data-mr-btn-watch]") : null;
    const reqBtnEl = (needsCdTick || needsQuotaTick) ? body.querySelector("[data-mr-det-req]") : null;
    ageCountdownTimer = window.setInterval(() => {
      if (!state.activeDetailItem || state.activeDetailItem.uid !== item.uid || !body.isConnected) { clearAgeCountdownTimer(); return; }
      if (document.hidden) return;
      let changedMode = false;
      if (needsAgeTick) {
        const fresh = getAgeGateInfo(item);
        if (fresh.state === "allowed" || (fresh.state === "force" && gate.state !== "force")) changedMode = true;
        else if (ageCdEl) patchAgeCountdownEl(ageCdEl, fresh);
      }
      if (needsCdTick) {
        const freshSt = getShowReqState(item.uid);
        if (freshSt.state !== "cooldown") {
          changedMode = true;
          refreshSearchToggleButtons();
        } else {
          if (cdWatchEl) patchWatchEl(cdWatchEl, freshSt.remainingMs);
          else if (reqBtnEl) reqBtnEl.textContent = `Re-request in ${formatClockHMS(freshSt.remainingMs)}`;
        }
      }
      if (needsQuotaTick) {
        const freshQ = getClientQuotaSnapshot();
        if (!freshQ.blockedBy) {
          changedMode = true;
          refreshSearchToggleButtons();
          refreshVisibleQuotaUI();
        } else {
          patchWatchEl(qCdEl, freshQ.retryAfterMs);
          if (btnWatchEl) patchWatchEl(btnWatchEl, freshQ.retryAfterMs);
          else if (reqBtnEl && reqBtnEl.classList.contains("is-quota-locked")) reqBtnEl.innerHTML = `Wait ${renderWatchHTML(freshQ.retryAfterMs, "data-mr-btn-watch", "is-btn")}`;
        }
      }
      if (changedMode) {
        clearAgeCountdownTimer();
        patchDetailAgeUI(state.activeDetailItem, body, Boolean(state.activeDetailItem._ageRetrying));
      }
    }, 1000);
  }

  function heroTrendingHTML(item) {
    const rank = Number(item?.trendingRank || (item?.imdbId && trendingRankMap.get(item.imdbId)) || 0);
    if (!Number.isInteger(rank) || rank < 1 || rank > 60) return item?._isTrending ? `<span class="mr-badge b-trending" aria-label="Trending">🔥</span>` : "";
    return `<span class="mr-badge b-trending" aria-label="Trending rank ${rank}" title="Trending rank ${rank}">🔥${rank}</span>`;
  }
  function patchDetailAgeUI(item, body, retrying = false) {
    if (!body || !item || !state.activeDetailItem || state.activeDetailItem.uid !== item.uid) return;
    const cleanAge = sanitizeAgeDisplay(item.age);
    if (cleanAge) item.age = cleanAge;
    item._ageRetrying = Boolean(!cleanAge && retrying);

    const ageCell = body.querySelector("[data-mr-age-cell]");
    if (ageCell) ageCell.innerHTML = buildAgeCellInnerHTML(cleanAge, item._ageRetrying);

    const heroSlot = body.querySelector("[data-mr-hero-age-slot]");
    if (heroSlot) heroSlot.innerHTML = cleanAge ? `<span class="mr-age-chip ${cleanAge.tier}">${esc(cleanAge.short)}</span>` : "";

    const saved = isRequested(item.uid);
    const detMeta = getDetailReqButtonState(item);
    const gate = detMeta.gate;
    const gateSlot = body.querySelector("[data-mr-age-gate-slot]");
    if (gateSlot) {
      if (!saved && gate.state !== "allowed") {
        gateSlot.style.cssText = "position:relative;z-index:3;margin-top:9px;";
        gateSlot.innerHTML = buildAgeGateBoxHTML(gate);
      } else {
        gateSlot.style.cssText = "display:none;";
        gateSlot.innerHTML = "";
      }
    }

    const qSlots = buildQuotaDetailSlots(detMeta.quota);
    const qTopSlot = body.querySelector("[data-mr-quota-top]");
    if (qTopSlot) {
      if (qSlots.topHtml) { qTopSlot.style.cssText = "position:relative;z-index:3;margin-top:8px;"; qTopSlot.innerHTML = qSlots.topHtml; }
      else { qTopSlot.style.cssText = "display:none;"; qTopSlot.innerHTML = ""; }
    }

    const reqBtn = body.querySelector("[data-mr-det-req]");
    if (reqBtn) {
      reqBtn.className = `mr-btn mr-cta-req ${detMeta.cls}`;
      if (detMeta.html) reqBtn.innerHTML = detMeta.html;
      else reqBtn.textContent = detMeta.text;
    }

    body.querySelectorAll("[data-mr-ep-req]").forEach(rb => {
      const em = resolveActionBtnMeta(rb.dataset.mrEpReq, item, { savedTxt: "Req'd", forceTxt: "Force", readyTxt: "↻ Req", defaultTxt: "+ Req", unreleasedItem: buildEpReleaseProbe(item, { name: rb.dataset.epName, airdate: rb.dataset.epAir }) });
      rb.classList.remove("saved", "locked", "is-unreleased", "force", "cooldown", "quota-locked");
      if (em.cls) em.cls.split(/\s+/).filter(Boolean).forEach(c => rb.classList.add(c));
      rb.innerHTML = em.icon;
      rb.setAttribute("aria-label", em.label || "Request");
    });
    syncDetailEpLayouts(body);
    document.getElementById("movie-detail-sheet")?._syncDock?.();
    window.SharedJumpTop?.schedule?.();
    alignDetailWarningArrows(body);
    requestAnimationFrame(() => alignDetailWarningArrows(body));
    startAgeCountdown(item, body);
  }

  function syncResolvedAgeToLists(item, age) {
    if (!item || !age) return;
    const orig = state.currentResults.find(x => x.uid === item.uid);
    if (orig) {
      orig.age = age;
      revealCardBodyInPlace(orig);
    }
    for (const arr of [trendingFeed.india, trendingFeed.world]) {
      const hit = Array.isArray(arr) ? arr.find(x => x.uid === item.uid) : null;
      if (hit) hit.age = age;
    }
    for (const cached of searchCache.values()) {
      const hit = Array.isArray(cached?.ranked) ? cached.ranked.find(x => x.uid === item.uid) : null;
      if (hit) hit.age = age;
    }
  }

  function scheduleBackgroundAgeRetry(item, body, signal) {
    clearAgeRetryTimer();
    if (!item || !body || !signal || signal.aborted || !navigator.onLine) {
      patchDetailAgeUI(item, body, false);
      return;
    }
    const targetUid = item.uid;
    const stillActive = () => !signal.aborted && state.activeDetailItem && state.activeDetailItem.uid === targetUid && body.isConnected;
    const handleResolved = (incoming) => {
      if (!stillActive() || !incoming?.age) return;
      const beforePrio = Number(item.age?.prio || -1);
      applyEnrichmentToItem(item, incoming);
      const afterAge = sanitizeAgeDisplay(item.age);
      if (afterAge && Number(afterAge.prio || 0) >= beforePrio) {
        item.age = afterAge;
        item._ageRetrying = false;
        syncResolvedAgeToLists(item, afterAge);
        patchDetailAgeUI(item, body, false);
      }
    };

    const runRound = async (round) => {
      if (!stillActive()) return;
      if (!item.imdbId && item.type !== "episode") {
        const bareTitle = String(item.title || "").replace(/\s*[:\-–—]\s+.*$/, "").trim();
        const tryQ = (round === 2 && bareTitle.length >= 2) ? bareTitle : item.title;
        const [imH, cmH] = await withCap(Promise.allSettled([
          fetchIMDb(item.year ? `${tryQ} ${item.year}` : tryQ, signal, true),
          fetchCinemetaSearch(tryQ, (item.type === "series" || item.type === "anime") ? "series" : "movie", signal)
        ]), 3600) || [];
        if (!stillActive()) return;
        const hits = [...(imH?.value || []), ...(cmH?.value || [])];
        const match = hits.find(h => h.imdbId && stringSimilarity(normStr(tryQ), normStr(h.title)) >= 0.72);
        if (match) handleResolved(match);
      }

      const probes = [];
      if (item.imdbId) {
        // Always re-try IMDb first on background retry, while backup sources switch automatically
        probes.push(fetchIMDbDetails(item.imdbId, signal, true).then(handleResolved));
        probes.push(fetchTMDBAddonMeta(item.imdbId, item.type, signal, 6400).then(handleResolved));
        probes.push(fetchWikidataCerts(item.imdbId, signal, 5800).then(handleResolved));
        if (omdbEnabled && round === 1) probes.push(fetchOMDbById(item.imdbId, signal, true).then(handleResolved));
      } else if (omdbEnabled && item.title) {
        probes.push(fetchOMDb(item.title, { year: item.year }, signal).then(arr => {
          const hit = (arr || []).find(x => x?.age);
          if (hit) handleResolved(hit);
        }));
      }
      if (!item._workerCertChecked && (item.imdbId || item.title)) {
        probes.push(fetchWorkerCerts(item, signal, 5800).then(handleResolved));
      }
      if (probes.length) await withCap(Promise.allSettled(probes), 6800);
    };

    ageRetryTimer = window.setTimeout(async () => {
      if (!stillActive() || sanitizeAgeDisplay(item.age)) return;
      await runRound(1);
      if (!stillActive() || sanitizeAgeDisplay(item.age)) {
        if (stillActive()) patchDetailAgeUI(item, body, false);
        return;
      }
      ageRetryTimer = window.setTimeout(async () => {
        if (!stillActive() || sanitizeAgeDisplay(item.age)) return;
        await runRound(2);
        if (stillActive()) {
          item._ageRetrying = false;
          patchDetailAgeUI(item, body, false);
        }
      }, 3600);
    }, 650);
  }

  async function loadUniverseConnectionsForItem(item, body, signal) {
    if (!item || !body) return;
    const sec = body.querySelector("[data-mr-universe-section]");
    const strip = body.querySelector("[data-mr-universe-strip]");
    const metaEl = body.querySelector("[data-mr-universe-meta]");
    const badgeEl = body.querySelector("[data-mr-universe-badge]");
    if (!sec || !strip) return;

    const targetUid = item.uid;
    const imdbId = String(item.imdbId || "").trim().toLowerCase();
    if (!/^tt\d{6,10}$/.test(imdbId)) return;

    const formatRelLabel = (rawRel, itemType) => {
      const s = String(rawRel || "").trim();
      if (/^prequel$/i.test(s)) return { text: "PREQUEL", cls: "is-prequel" };
      if (/^sequel$/i.test(s)) return { text: "SEQUEL", cls: "is-sequel" };
      if (/^(?:spin-off|adaptation)$/i.test(s)) return { text: s.toUpperCase(), cls: "is-spinoff" };
      if (itemType === "series") return { text: "SERIES", cls: "" };
      if (itemType === "anime") return { text: "ANIME", cls: "" };
      if (/^series entry$/i.test(s)) return { text: "PART", cls: "is-sequel" };
      return { text: "MOVIE", cls: "" };
    };

    const paintUniverse = (data) => {
      if (signal?.aborted || !body.isConnected || state.activeDetailItem?.uid !== targetUid) return;
      const list = Array.isArray(data?.items) ? data.items : [];
      if (!list.length) return;
      item._universeData = data;
      sec.classList.remove("hidden");
      if (badgeEl) {
        if (data.groupName) {
          badgeEl.textContent = data.groupName;
          badgeEl.hidden = false;
        } else {
          badgeEl.hidden = true;
        }
      }
      if (metaEl) metaEl.textContent = `${list.length} ${list.length === 1 ? "title" : "titles"}`;
      strip.innerHTML = list.map(it => {
        const tag = formatRelLabel(it._univRelation, it.type);
        const typeTxt = getTitleTypeLabel(it);
        return `
        <div class="mr-trend-card" data-mr-univ-uid="${esc(it.uid)}" role="button" tabindex="0" aria-label="Open ${esc(it.title)}">
          <div class="mr-trend-poster">
            ${renderPosterInner(it.posterPool || it.poster, it.title, it.year || "", 200, it.imdbId, it)}
            ${posterRatingStripHTML(it, { compact: true })}
            <span class="mr-univ-rel-tag ${tag.cls}">${esc(tag.text)}</span>
          </div>
          <div class="mr-trend-title">${esc(it.title)}</div>
          <div class="mr-trend-sub">${esc([it.year, typeTxt].filter(Boolean).join(" · "))}</div>
        </div>`;
      }).join("");
      strip.onclick = (e) => {
        const card = e.target.closest("[data-mr-univ-uid]");
        if (!card) return;
        const picked = list.find(x => x.uid === card.dataset.mrUnivUid);
        if (picked) {
          picked._parentUniverseSnapshot = {
            groupName: data.groupName || "",
            sourceUid: item.uid,
            sourceItem: {
              uid: item.uid,
              imdbId,
              title: item.title,
              year: item.year || null,
              type: item.type || null,
              typeUncertain: !item.type,
              poster: item.poster || "",
              posterPool: (item.posterPool && item.posterPool.length) ? item.posterPool.slice(0, 3) : (item.poster ? [item.poster] : []),
              rating: item.rating || null
            },
            pickedRel: picked._univRelation || "Same Universe",
            items: list
          };
          openDetailSheet(picked);
        }
      };
    };

    const normalizeList = (rawItems, groupName) => {
      const seen = new Set([imdbId]);
      const items = [];
      for (const c of (Array.isArray(rawItems) ? rawItems : [])) {
        const cid = String(c?.imdbId || "").trim().toLowerCase();
        if (!/^tt\d{6,10}$/.test(cid) || seen.has(cid) || !c?.title) continue;
        seen.add(cid);
        const poster = cleanImgUrl(c.poster || "");
        items.push({
          uid: `imdb_${cid}`,
          imdbId: cid,
          title: String(c.title).trim(),
          year: c.year ? Number(c.year) : null,
          type: c.type || null,
          typeUncertain: !c.type,
          poster,
          posterPool: poster ? [poster] : [],
          rating: c.rating ? Number(c.rating) : null,
          _univRelation: c.relation || "Same Universe"
        });
      }
      return { groupName: String(groupName || "").trim(), items };
    };

    const buildSnapshotFallback = () => {
      const snap = item._parentUniverseSnapshot;
      if (!snap || !Array.isArray(snap.items)) return { groupName: "", items: [] };
      const revRel = /^prequel$/i.test(snap.pickedRel) ? "Sequel" : (/^sequel$/i.test(snap.pickedRel) ? "Prequel" : "Same Universe");
      const seenIds = new Set([imdbId, targetUid]);
      const out = [];
      if (snap.sourceItem && snap.sourceItem.imdbId && !seenIds.has(snap.sourceItem.imdbId)) {
        seenIds.add(snap.sourceItem.imdbId);
        out.push({ ...snap.sourceItem, _univRelation: revRel });
      }
      for (const s of snap.items) {
        if (!s || seenIds.has(s.imdbId) || seenIds.has(s.uid)) continue;
        seenIds.add(s.imdbId);
        out.push({ ...s, _univRelation: "Same Universe" });
      }
      return { groupName: snap.groupName || "", items: out };
    };

    const cacheKey = `univ_${imdbId}`;
    const cached = item._universeData || enrichCache.get(cacheKey);
    if (cached && Array.isArray(cached.items) && cached.items.length) {
      paintUniverse(cached);
      return;
    }

    if (!navigator.onLine || signal?.aborted) {
      const snapOnly = buildSnapshotFallback();
      if (snapOnly.items.length) paintUniverse(snapOnly);
      return;
    }
    try {
      const effT = (item.type === "series" || item.type === "anime" || item.type === "tv") ? "series" : "movie";
      const data = await fetchJSON(
        `${getWorkerBase()}?action=show_universe&id=${encodeURIComponent(imdbId)}&t=${encodeURIComponent(effT)}&q=${encodeURIComponent(item.title || "")}`,
        signal,
        9000
      );
      if (signal?.aborted || state.activeDetailItem?.uid !== targetUid) return;
      const normalized = (data?.success) ? normalizeList(data.items, data.groupName) : { groupName: "", items: [] };
      const snapFb = buildSnapshotFallback();
      if (snapFb.items.length) {
        if (!normalized.groupName && snapFb.groupName) normalized.groupName = snapFb.groupName;
        const have = new Set(normalized.items.map(x => x.imdbId));
        for (const fb of snapFb.items) {
          if (fb.imdbId && !have.has(fb.imdbId)) {
            have.add(fb.imdbId);
            normalized.items.push(fb);
          }
        }
      }
      if (normalized.items.length || data?.success) enrichCache.set(cacheKey, normalized);
      if (!normalized.items.length) return;
      paintUniverse(normalized);

      // Lazily fill any uncached card posters beyond Worker's subrequest budget cleanly without layout thrash
      const needPosters = normalized.items.filter(x => !x.poster).slice(0, 16);
      if (needPosters.length && navigator.onLine) {
        const batchSize = 4;
        for (let i = 0; i < needPosters.length; i += batchSize) {
          if (signal?.aborted || !body.isConnected || state.activeDetailItem?.uid !== targetUid) break;
          await Promise.allSettled(needPosters.slice(i, i + batchSize).map(async (it) => {
            const sg = await fetchJSON(`https://v2.sg.media-imdb.com/suggestion/x/${encodeURIComponent(it.imdbId)}.json`, signal, 2200).catch(() => null);
            const h = Array.isArray(sg?.d) ? (sg.d.find(x => String(x?.id || "").toLowerCase() === it.imdbId) || sg.d[0]) : null;
            if (!h || signal?.aborted || !strip.isConnected) return;
            const rawImg = cleanImgUrl(h?.i?.imageUrl || "");
            if (rawImg) {
              const sized = rawImg.replace(/(@?\._V1_)[^/]*\.(jpg|jpeg|png|webp)$/i, "$1QL75_UX240_.$2");
              it.poster = sized;
              it.posterPool = [sized];
              const cardEl = strip.querySelector(`[data-mr-univ-uid="${it.uid}"] .mr-trend-poster`);
              if (cardEl) {
                const imgEl = cardEl.querySelector("img");
                if (imgEl) {
                  imgEl.src = sized;
                } else {
                  const tagEl = cardEl.querySelector(".mr-univ-rel-tag");
                  const newImg = document.createElement("img");
                  newImg.src = sized;
                  newImg.alt = it.title;
                  newImg.loading = "lazy";
                  newImg.decoding = "async";
                  newImg.referrerPolicy = "no-referrer";
                  cardEl.querySelector(".mr-poster-fallback")?.remove();
                  cardEl.insertBefore(newImg, tagEl || cardEl.firstChild);
                }
              }
            }
          }));
        }
      }
    } catch {}
  }

  async function loadRelatedShowsForItem(item, body, signal) {
    if (!item || !body) return;
    const sec = body.querySelector("[data-mr-related-section]");
    const strip = body.querySelector("[data-mr-related-strip]");
    const metaEl = body.querySelector("[data-mr-related-meta]");
    if (!sec || !strip) return;

    const targetUid = item.uid;
    const targetTitleN = normStr(item.title);
    const targetWords = new Set(targetTitleN.split(" ").filter(w => w.length >= 3));
    const targetGenres = new Set((item.genres || []).map(g => normStr(g)).filter(Boolean));
    const targetDirs = new Set((item.directors || []).map(d => normStr(d)).filter(Boolean));
    const targetCast = new Set((item.cast || []).slice(0, 6).map(c => normStr(c)).filter(Boolean));
    const targetSeries = item.type === "series" || item.type === "anime";

    const paintRelated = (list) => {
      if (signal?.aborted || !body.isConnected || state.activeDetailItem?.uid !== targetUid) return;
      if (!list.length) return;
      item._relatedShows = list;
      sec.classList.remove("hidden");
      if (metaEl) metaEl.textContent = `${list.length} similar`;
      strip.innerHTML = list.map(it => `
        <div class="mr-trend-card" data-mr-rel-uid="${esc(it.uid)}">
          <div class="mr-trend-poster">
            ${renderPosterInner(it.posterPool || it.poster, it.title, it.year || "", 200, it.imdbId, it)}
            ${posterRatingStripHTML(it, { compact: true })}
          </div>
          <div class="mr-trend-title">${esc(it.title)}</div>
          <div class="mr-trend-sub">${esc([it.year, getTitleTypeLabel(it)].filter(Boolean).join(" · "))}</div>
        </div>`).join("");
      strip.onclick = (e) => {
        const card = e.target.closest("[data-mr-rel-uid]");
        if (!card) return;
        const picked = list.find(x => x.uid === card.dataset.mrRelUid);
        if (picked) openDetailSheet(picked);
      };
    };

    if (Array.isArray(item._relatedShows) && item._relatedShows.length) {
      paintRelated(item._relatedShows);
      return;
    }

    const rankCandidates = (raw) => {
      const pool = mergeItems(raw).filter(c => {
        if (!c || !c.title || c.uid === targetUid) return false;
        if (item.imdbId && c.imdbId && c.imdbId === item.imdbId) return false;
        if (normStr(c.title) === targetTitleN && (!item.year || !c.year || Math.abs(item.year - c.year) <= 1)) return false;
        return c.type !== "episode";
      });
      return pool.map(c => {
        let s = 0;
        const cw = normStr(c.title).split(" ").filter(w => w.length >= 3);
        let sharedWords = 0;
        for (const w of cw) if (targetWords.has(w)) sharedWords++;
        if (sharedWords > 0) s += sharedWords * 55;
        for (const g of (c.genres || [])) if (targetGenres.has(normStr(g))) s += 26;
        for (const d of (c.directors || [])) if (targetDirs.has(normStr(d))) s += 45;
        for (const a of (c.cast || []).slice(0, 6)) if (targetCast.has(normStr(a))) s += 32;
        if ((c.type === "series" || c.type === "anime") === targetSeries) s += 16;
        if (c.rating) s += c.rating * 3;
        if (c.trendingRank) s += 20;
        return { ...c, _relScore: s };
      }).filter(c => c._relScore >= 20).sort((a, b) => b._relScore - a._relScore).slice(0, 14);
    };

    const localRaw = [...state.currentResults, ...trendingFeed.india, ...trendingFeed.world];
    for (const ch of searchCache.values()) if (Array.isArray(ch?.ranked)) localRaw.push(...ch.ranked);
    const localTop = rankCandidates(localRaw);
    if (localTop.length >= 4) paintRelated(localTop);

    if (!navigator.onLine || signal?.aborted) return;
    const fetchedRaw = [...localRaw];
    const relTasks = [];
    const baseKw = String(item.title || "").split(/[:\-–—]/)[0].trim();
    const cmType = targetSeries ? "series" : "movie";
    if (baseKw.length >= 3) {
      relTasks.push(fetchCinemetaSearch(baseKw, cmType, signal).then(r => { if (r?.length) fetchedRaw.push(...r); }));
    }
    const primaryGenre = (item.genres || [])[0] || "";
    if (primaryGenre) {
      relTasks.push(fetchCinemetaGenreCatalog(item.type, primaryGenre, signal).then(r => { if (r?.length) fetchedRaw.push(...r); }));
    }
    if (item.directors?.[0] && relTasks.length < 3) {
      relTasks.push(fetchWorkerPersonAndOla(item.directors[0], { baseTitle: item.directors[0] }, signal).then(r => { if (r?.items?.length) fetchedRaw.push(...r.items); }));
    }
    if (relTasks.length) {
      await withCap(Promise.allSettled(relTasks), 3200);
      if (signal?.aborted || state.activeDetailItem?.uid !== targetUid) return;
      const finalRel = rankCandidates(fetchedRaw);
      if (finalRel.length) paintRelated(finalRel);
    }
  }

  let activeTrailerTeardown = null;
  function closeDetailSheet() {
    stopDetailBackdropObserver();
    clearAgeCountdownTimer();
    clearAgeRetryTimer();
    clearHeroSlideTimer();
    if (typeof activeTrailerTeardown === "function") { try { activeTrailerTeardown(); } catch {} activeTrailerTeardown = null; }
    if (state.detailController) { state.detailController.abort(); state.detailController = null; }
    if (state.seasonController) { state.seasonController.abort(); state.seasonController = null; }
    detailHistoryStack = [];
    detailOpenedFromRequests = false;
    state.activeDetailItem = null;
    state.activeDetailState.trailerOpen = false;
    const sh = document.getElementById("movie-detail-sheet");
    const detInp = sh?.querySelector("[data-mr-det-search]");
    const detClr = sh?.querySelector("[data-mr-det-clear]");
    if (detInp) detInp.value = "";
    detClr?.classList.remove("visible");
    clearShowThemeColor(sh);
    const trSlot = sh?.querySelector("[data-mr-trailer-slot]");
    if (trSlot) trSlot.innerHTML = "";
    sh?.classList.add("hidden");
    const ovClosed = document.getElementById("movie-portal-overlay");
    ovClosed?.classList.remove("is-bg-paused");
    if (!ovClosed || ovClosed.classList.contains("hidden")) {
      stopGlobalPosterTicker();
      stopScoreFlipTicker();
    }
    window.SceneActivity?.refresh?.();
    window.SharedJumpTop?.schedule?.();
  }

  async function openDetailSheet(item, forceFresh = false, navOpts = {}) {
    clearAgeCountdownTimer();
    clearAgeRetryTimer();
    clearHeroSlideTimer();
    if (typeof activeTrailerTeardown === "function") { try { activeTrailerTeardown(); } catch {} activeTrailerTeardown = null; }
    if (state.enrichController) { state.enrichController.abort(); state.enrichController = null; }
    if (state.detailController) state.detailController.abort();
    if (state.seasonController) state.seasonController.abort();
    state.detailController = new AbortController();
    const signal = state.detailController.signal;

    const sh = ensureDetailSheet();
    const wasReturningFromDetailSearch = searchReturnContext?.type === "detail";
    if (!navOpts.fromBack && state.mode === "requests") {
      const ovNow = document.getElementById("movie-portal-overlay");
      if (ovNow && !ovNow.classList.contains("hidden")) detailOpenedFromRequests = true;
    } else if (wasReturningFromDetailSearch) {
      detailOpenedFromRequests = Boolean(searchReturnContext.detailOpenedFromRequests);
    }
    searchReturnContext = null;

    const prevVisible = !sh.classList.contains("hidden") || wasReturningFromDetailSearch;
    if (!navOpts.fromBack && prevVisible && state.activeDetailItem && state.activeDetailItem.uid !== item?.uid) {
      detailHistoryStack.push({ ...state.activeDetailItem });
      if (detailHistoryStack.length > 8) detailHistoryStack.shift();
    }
    const detInp = sh.querySelector("[data-mr-det-search]");
    const detClr = sh.querySelector("[data-mr-det-clear]");
    if (detInp) {
      detInp.value = "";
      detClr?.classList.remove("visible");
    }
    window.syncMovieReqBadges?.();
    const body = sh.querySelector("[data-mr-det-body]");
    body.scrollTop = 0;

    state.activeDetailItem = { ...item };
    delete state.activeDetailItem._spatialPalette;
    state.activeDetailState = { season: item.matchedSeasonNum || item.seasonNum || null, epFilter: "", epSort: "asc", epLimit: 30, plotExpanded: false, trailerOpen: false, trailerIds: [], trailerIdx: 0, heroSessId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}` };
    clearShowThemeColor(sh);
    sh.classList.remove("hidden");
    document.getElementById("movie-portal-overlay")?.classList.add("is-bg-paused");
    if (!navOpts.fromBack) pushPortalHistory(prevVisible ? "movie-detail-nested" : "movie-detail");
    refreshVisibleQuotaUI();
    ensureQuotaSynced();
    window.SceneActivity?.refresh?.();

    const resolveDetailPosterList = (targetItem, sessId) => {
      const rawAll = [...(targetItem.posterPool || []), targetItem.poster].filter(Boolean);
      if (targetItem._posterOrdSessId === sessId && Array.isArray(targetItem._posterOrdered)) {
        const curKeys = new Set(targetItem._posterOrdered.map(visualImgKey));
        const extra = collectDistinctPosters(rawAll.filter(u => !curKeys.has(visualImgKey(u))), 400, true, 100);
        if (extra.length) targetItem._posterOrdered.push(...extra);
      } else {
        targetItem._posterOrdered = collectDistinctPosters(rawAll, 400, true, 100);
        targetItem._posterOrdSessId = sessId;
      }
      const curActive = targetItem._curHeroPosterSrc;
      if (curActive) {
        const rest = targetItem._posterOrdered.filter(u => visualImgKey(u) !== visualImgKey(curActive));
        return [curActive, ...rest];
      }
      return targetItem._posterOrdered;
    };

    const sessPosterList = resolveDetailPosterList(state.activeDetailItem, state.activeDetailState.heroSessId);
    const firstPosterSrc = sessPosterList[0] || state.activeDetailItem.poster || "";
    const targetUid = item.uid;
    let lateThemeStarted = false;
    let themePromise = firstPosterSrc
      ? samplePaletteForPosterUrl(firstPosterSrc, state.activeDetailItem.imdbId || "", 1500)
      : extractShowSpatialTheme(state.activeDetailItem, signal, 1500);
    const hasFull = !forceFresh && item._detailLoaded && item._olaChecked && item._fullCastChecked && item.castDetailed?.some(c => c.photo);
    const loadingMarkup = `<div class="mr-cinema-hero"><div class="mr-cinema-row"><div class="mr-hero-art"><div class="mr-hero-poster" data-mr-hero-poster>${renderPosterInner(sessPosterList, item.title, item.year || "", 360, item.imdbId, item, { eager: true, preserveOrder: true })}${posterRatingStripHTML(item, { excludeSource: item.rating ? item.ratingSource : "" })}</div></div><div class="mr-hero-info"><div class="mr-hero-eyebrow"><span class="mr-skel mr-skel-sm w40"></span></div>${item.title ? `<h2 class="mr-hero-title" style="margin-bottom:5px;">${esc(item.title)}</h2>` : `<div class="mr-skel mr-skel-lg w85" style="margin-bottom:6px;"></div>`}<div class="mr-det-load-rate"><span class="mr-skel mr-skel-tag"></span><span class="mr-skel w35"></span></div><div class="mr-det-load-pills"><span class="mr-skel mr-skel-chip"></span></div></div></div><div class="mr-det-load-genres" aria-hidden="true"><span class="mr-skel mr-skel-pill"></span><span class="mr-skel mr-skel-pill"></span><span class="mr-skel mr-skel-pill"></span></div><div class="mr-det-load-cta" aria-hidden="true"><span class="mr-skel-btn"></span><span class="mr-skel-btn is-primary"></span><span class="mr-skel-btn is-ico"></span></div></div><div class="mr-det-body-pad"><div class="mr-det-load-screen"><div class="mr-score-ribbon mr-score-ribbon-skel" aria-hidden="true"><div class="mr-score-cell"><span class="mr-skel mr-skel-tag is-gold"></span><span class="mr-skel mr-skel-val w55"></span><span class="mr-skel mr-skel-sub w70"></span></div><div class="mr-score-cell"><span class="mr-skel mr-skel-sub w40"></span><span class="mr-skel mr-skel-val w45"></span><span class="mr-skel mr-skel-sub w75"></span></div><div class="mr-score-cell"><span class="mr-skel mr-skel-sub w45"></span><span class="mr-skel mr-skel-val w50"></span><span class="mr-skel mr-skel-sub w65"></span></div><div class="mr-score-cell"><span class="mr-skel mr-skel-sub w50"></span><span class="mr-skel mr-skel-val w60"></span><span class="mr-skel mr-skel-sub w70"></span></div></div><div class="mr-det-load-progress" role="status" aria-live="polite"><span class="mr-det-load-progress-label">Loading details...</span><div class="mr-progress active" aria-hidden="true"></div></div><div class="mr-det-load-sec" aria-hidden="true"><div class="mr-det-load-head"><span class="mr-skel mr-skel-head w35"></span></div><div class="mr-det-load-card"><span class="mr-skel w95"></span><span class="mr-skel w85"></span><span class="mr-skel w65"></span></div></div><div class="mr-det-load-sec" aria-hidden="true"><div class="mr-det-load-head is-split"><span class="mr-skel mr-skel-head w40"></span><span class="mr-skel mr-skel-sub w25"></span></div><div class="mr-det-load-cast"><div class="mr-skel-cast-card"><span class="mr-skel w75"></span><span class="mr-skel mr-skel-sub w50"></span></div><div class="mr-skel-cast-card"><span class="mr-skel w75"></span><span class="mr-skel mr-skel-sub w50"></span></div><div class="mr-skel-cast-card"><span class="mr-skel w75"></span><span class="mr-skel mr-skel-sub w50"></span></div><div class="mr-skel-cast-card"><span class="mr-skel w75"></span><span class="mr-skel mr-skel-sub w50"></span></div></div></div></div></div>`;

    state.activeDetailItem._onCastProgress = () => {
      if (!signal?.aborted && state.activeDetailItem?.uid === targetUid && body.isConnected && body.querySelector("[data-mr-cast-section]")) {
        patchDetailCastUI(state.activeDetailItem, body);
      }
    };
    state.activeDetailItem._onMediaProgress = () => {
      if (signal?.aborted || state.activeDetailItem?.uid !== targetUid || !body.isConnected) return;
      const updList = resolveDetailPosterList(state.activeDetailItem, state.activeDetailState.heroSessId);
      const loadHeroImg = body.querySelector("[data-mr-hero-poster] img:not(.mr-rot-standby)");
      if (loadHeroImg && updList.length > 1) applyRotPoolToImg(loadHeroImg, updList, 400);
      if (!state.activeDetailItem._spatialPalette && !firstPosterSrc && !lateThemeStarted && updList[0]) {
        lateThemeStarted = true;
        themePromise = samplePaletteForPosterUrl(updList[0], state.activeDetailItem.imdbId || "", 8000);
        themePromise.then(palette => {
          if (!palette || signal.aborted || state.activeDetailItem?.uid !== targetUid || state.activeDetailItem._spatialPalette || !sh.isConnected) return;
          state.activeDetailItem._spatialPalette = palette;
          setSheetSpatialTheme(sh, palette);
        }).catch(() => {});
      }
    };
    // Apply the first poster palette while metadata is still loading.
    (async () => {
      let palette = await themePromise;
      if (!palette && firstPosterSrc && !signal.aborted) {
        palette = await samplePaletteForPosterUrl(firstPosterSrc, state.activeDetailItem?.imdbId || "", 8000);
      }
      if (!palette || signal.aborted || !sh.isConnected || state.activeDetailItem?.uid !== targetUid || state.activeDetailItem._spatialPalette) return;
      state.activeDetailItem._spatialPalette = palette;
      setSheetSpatialTheme(sh, palette);
    })().catch(() => {});
    if (!hasFull) {
      body.innerHTML = loadingMarkup;
      if (sessPosterList.length > 1) ensureGlobalPosterTicker(true);
      await enrichDetailFull(state.activeDetailItem, signal, state.activeDetailState.season);
      if (signal.aborted || !state.activeDetailItem || state.activeDetailItem.uid !== targetUid) return;
      const orig = state.currentResults.find(x => x.uid === targetUid);
      if (orig) { Object.assign(orig, state.activeDetailItem); revealCardBodyInPlace(orig); }
    } else {
      body.innerHTML = loadingMarkup;
      if (sessPosterList.length > 1) ensureGlobalPosterTicker(true);
    }

    applyTitleCertificateFallback(state.activeDetailItem);
    const needBgAgeRetry = !sanitizeAgeDisplay(state.activeDetailItem.age) && navigator.onLine;
    state.activeDetailItem._ageRetrying = needBgAgeRetry;
    renderDetailContent(state.activeDetailItem);
    // Cached detail views may predate the ratings enrichment. Reuse the existing
    // OMDb cache for the open show only, without fetching for every card.
    if (hasFull && omdbEnabled && state.activeDetailItem.imdbId && navigator.onLine) {
      const target = state.activeDetailItem;
      fetchOMDbById(target.imdbId, signal, true).then(data => {
        if (!data || signal.aborted || state.activeDetailItem !== target) return;
        applyEnrichmentToItem(target, data);
      }).catch(() => {});
    }
    if (navOpts.scrollToEpisodes) {
      requestAnimationFrame(() => {
        const epSec = body.querySelector("[data-mr-ep-section]");
        if (epSec) {
          epSec.scrollIntoView({ behavior: "smooth", block: "start" });
          epSec.classList.add("is-ep-pick-flash");
          window.setTimeout(() => epSec.classList.remove("is-ep-pick-flash"), 1400);
        }
      });
    }
    const preSheetSig = JSON.stringify((window.MovieSheetSync?.getMatchesForShow?.(state.activeDetailItem.imdbId, null, null) || []).map(x => `${x.url}|${x.seasonNum}|${x.episodeNum}|${x.label}|${x.size}`));
    window.MovieSheetSync?.refreshIndex?.().then(() => {
      if (!state.activeDetailItem || state.activeDetailItem.uid !== targetUid || !body.isConnected) return;
      const postSheetSig = JSON.stringify((window.MovieSheetSync?.getMatchesForShow?.(state.activeDetailItem.imdbId, null, null) || []).map(x => `${x.url}|${x.seasonNum}|${x.episodeNum}|${x.label}|${x.size}`));
      const detMediaMount = body.querySelector("[data-mr-det-sheet-media]");
      if (detMediaMount) {
        const sMapNowMedia = buildSeasonMap(state.activeDetailItem);
        const nextBtnHtml = !hasMultiEpisodePlaylist(state.activeDetailItem, sMapNowMedia)
          ? buildSheetMediaButtonsHTML(state.activeDetailItem.imdbId, state.activeDetailItem.seasonNum || null, state.activeDetailItem.episodeNum || null, { title: state.activeDetailItem.title, showTitle: state.activeDetailItem.parentShow || state.activeDetailItem.title })
          : "";
        if (detMediaMount.innerHTML !== nextBtnHtml) detMediaMount.innerHTML = nextBtnHtml;
      }
      if (preSheetSig !== postSheetSig || state.activeDetailState.season) {
        const sMapNow = buildSeasonMap(state.activeDetailItem);
        const epListNow = body.querySelector("[data-mr-ep-list]");
        if (sMapNow && epListNow && preSheetSig !== postSheetSig) {
          epListNow.innerHTML = renderEpisodeCardsHTML(state.activeDetailItem, sMapNow);
          scheduleDetailEpLayoutSync(body);
        }
      }
    }).catch(() => {});
    if (needBgAgeRetry) scheduleBackgroundAgeRetry(state.activeDetailItem, body, signal);
    else if (navigator.onLine && (!state.activeDetailItem._certificateVerified || (!state.activeDetailItem._workerCertChecked && collectPosterScores(state.activeDetailItem, state.activeDetailItem.rating ? state.activeDetailItem.ratingSource : "").length < 2))) {
      const target = state.activeDetailItem;
      fetchWorkerCerts(target, signal, 8000).then(result => {
        if ((!result?.age && !result?.ratings?.length) || signal.aborted || state.activeDetailItem !== target || !body.isConnected) return;
        if (result.age) target._certificateVerified = true;
        applyEnrichmentToItem(target, result);
        if (result.age) patchDetailAgeUI(target, body, false);
      }).catch(() => {});
    }
    if (state.activeDetailItem._pendingCastContinuation) {
      state.activeDetailItem._pendingCastContinuation.then(() => {
        if (!signal?.aborted && state.activeDetailItem?.uid === targetUid && body.isConnected) {
          patchDetailCastUI(state.activeDetailItem, body);
          const orig = state.currentResults.find(x => x.uid === targetUid);
          if (orig) Object.assign(orig, state.activeDetailItem);
        }
      }).catch(() => {});
    } else if (state.activeDetailItem.castDetailed?.some(c => !c.photo) && navigator.onLine) {
      fillCastPhotosFromWikipedia(state.activeDetailItem.castDetailed, signal, () => {
        if (!signal?.aborted && state.activeDetailItem?.uid === targetUid && body.isConnected) {
          patchDetailCastUI(state.activeDetailItem, body);
        }
      }).catch(() => {});
    }
    loadUniverseConnectionsForItem(state.activeDetailItem, body, signal);
    loadRelatedShowsForItem(state.activeDetailItem, body, signal);
  }

  function buildSeasonMap(item) {
    if (!Array.isArray(item?._episodes) || !item._episodes.length || (item.type === "movie" && !item.typeUncertain)) return null;
    const seasonMap = new Map();
    for (const ep of item._episodes) {
      if (!seasonMap.has(ep.season)) seasonMap.set(ep.season, []);
      seasonMap.get(ep.season).push(ep);
    }
    const maxS = Math.max(...seasonMap.keys());
    // Fill missing gaps only for sequential small/medium season runs (avoid synthesizing fake 1..1999 seasons!)
    if (item.imdbId && item.seasonsCount && item.seasonsCount <= 30 && maxS < 1950) {
      for (let sn = 1; sn <= item.seasonsCount; sn++) if (!seasonMap.has(sn)) seasonMap.set(sn, []);
    }
    return seasonMap;
  }
  function renderSeasonTabsHTML(seasonMap, activeS) {
    const sNums = [...seasonMap.keys()].sort((a, b) => a - b);
    return sNums.map(sn => {
      const se = seasonMap.get(sn) || [];
      const tba = se.length === 0 || se.some(e => e?.airdate && isUpcomingDate(e.airdate));
      return `<button type="button" class="mr-season-tab ${sn === activeS ? "active" : ""}" data-mr-season="${sn}">S${sn} (${se.length || "TBA"})${tba ? `<span class="mr-tba-dot"></span>` : ""}</button>`;
    }).join("");
  }
  function renderEpisodeCardsHTML(item, seasonMap) {
    const rawEps = [...(seasonMap.get(state.activeDetailState.season) || [])];
    if (state.activeDetailState.epSort === "desc") rawEps.sort((a, b) => (b.number || 0) - (a.number || 0));
    else if (state.activeDetailState.epSort === "rating") rawEps.sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0));
    else rawEps.sort((a, b) => (a.number || 0) - (b.number || 0));
    const fn = normStr(state.activeDetailState.epFilter);
    const visAll = fn ? rawEps.filter(ep => normStr(`${ep.name} e${ep.number} episode ${ep.number} ${ep.airdate || ""}`).includes(fn)) : rawEps;
    if (!visAll.length) return `<div style="font-size:11px;color:var(--mr-muted);padding:8px 2px;">${fn ? "Is filter se koi episode match nahi hua." : "Episodes abhi announce nahi hue (TBA)."}</div>`;
    const cap = Math.max(30, Number(state.activeDetailState.epLimit || 30));
    const vis = visAll.slice(0, cap);
    const cardsHtml = vis.map((ep, epIdx) => {
      const code = `S${String(ep.season).padStart(2, "0")}E${String(ep.number).padStart(2, "0")}`;
      const epUid = `ep_${item.imdbId || item.tvmazeId || normStr(item.title)}_${code}`;
      const upcoming = isUpcomingDate(ep.airdate);
      const em = resolveActionBtnMeta(epUid, item, { savedTxt: "Req'd", forceTxt: "Force", readyTxt: "↻ Req", defaultTxt: "+ Req", unreleasedItem: buildEpReleaseProbe(item, ep) });
      const epBtnCls = em.cls, epBtnTxt = em.icon;
      const epScore = bestRating(ep);
      const durText = formatRuntimeMinutes(ep.runtime), rateVal = epScore?.value || null, rateSrc = epScore?.source || "";
      const summary = stripHtml(ep.summary || "");
      const epMediaHtml = buildSheetMediaButtonsHTML(item.imdbId, ep.season, ep.number, { title: `${item.title} ${code} · ${ep.name}`, showTitle: item.title });
      const isEpHighlighted = (item.highlightSeasonNum || item.seasonNum) === ep.season && (item.highlightEpisodeNum || item.episodeNum) === ep.number;
      return `<div class="mr-ep-card ${isEpHighlighted ? "highlight" : ""} ${upcoming ? "upcoming" : ""}" data-mr-ep-card>
        <div class="mr-ep-flow">
          <div class="mr-ep-thumb">${renderThumbImg(ep.image?.medium, code, getEpisodeBlurState(ep, item), epIdx < 8 ? { eager: true } : null)}${imageRatingHTML(ep, "is-episode")}</div>
          <div class="mr-ep-rtools">
            <button type="button" class="mr-ep-req ${epBtnCls}" data-mr-ep-req="${esc(epUid)}" data-ep-s="${ep.season}" data-ep-n="${ep.number}" data-ep-name="${esc(ep.name)}" data-ep-air="${esc(ep.airdate || "")}" data-ep-rt="${esc(durText || "")}" data-ep-rate="${esc(rateVal || "")}" data-ep-rsrc="${esc(rateSrc)}" data-ep-img="${esc(ep.image?.medium || "")}" data-ep-plot="${esc(summary.slice(0, 1800))}">${epBtnTxt}</button>
          </div>
          <div class="mr-ep-name is-ep-single-line" data-mr-ep-title-scroll><span class="mr-ep-code">${code}</span><span class="mr-ep-name-clip"><span class="mr-ep-name-track"><span class="mr-ep-name-hit">${esc(ep.name)}</span><span class="mr-ep-name-dup" aria-hidden="true">${esc(ep.name)}</span></span></span></div>
          <div class="mr-ep-metaline">
            <div class="mr-ep-chips">
              ${durText ? `<span class="mr-ep-chip">⏱ ${esc(durText)}</span>` : ""}
              ${upcoming ? `<span class="mr-ep-chip tba">⏳ TBA${ep.airdate ? ` · ${esc(formatShortDate(ep.airdate))}` : ""}</span>` : `<span class="mr-ep-chip">${esc(formatShortDate(ep.airdate))}</span>`}
            </div>
          </div>
          ${summary ? `<div class="mr-ep-plot" data-mr-full-plot="${esc(summary)}">${esc(summary)}</div>` : ""}
        </div>
        ${epMediaHtml}
      </div>`;
    }).join("");
    const rem = visAll.length - vis.length;
    return rem > 0 ? `${cardsHtml}<button type="button" class="mr-ep-more-btn" data-mr-ep-more>Load ${Math.min(30, rem)} More Episodes (${vis.length}/${visAll.length} shown)</button>` : cardsHtml;
  }


  // Keep a few decoded images available. Downloads never block the slide clock.
  function createHeroImageBuffer(initial, getUrls, isValid = () => true) {
    const images = new Map(), tried = new Set(), failed = new Map();
    let current = initial, fresh = "", cursor = 0, pending = null, timeout = 0, stopped = false;
    const keyOf = img => visualImgKey(img?.getAttribute("src") || "");
    const remember = img => {
      const key = keyOf(img);
      if (!key || !img.complete || !img.naturalWidth || !isValid(img)) return;
      for (const [oldKey, oldImg] of images) {
        if (oldImg === img && oldKey !== key) images.delete(oldKey);
      }
      images.set(key, img);
      tried.add(key);
    };
    const initialLoad = () => { if (current === initial) remember(initial); };
    initial.addEventListener("load", initialLoad);
    const initialKey = keyOf(initial);
    if (initialKey) tried.add(initialKey);
    remember(initial);

    const warm = () => {
      if (stopped || pending || fresh || document.hidden) return;
      remember(current);
      const urls = getUrls();
      if (!urls.length) return;
      let url = "", key = "";
      for (let n = 0; n < urls.length; n++) {
        const candidate = urls[cursor++ % urls.length];
        const k = visualImgKey(candidate);
        if (!k || tried.has(k) || (failed.get(k) || 0) > Date.now()) continue;
        url = candidate; key = k; break;
      }
      if (!url) return;
      const img = new Image();
      pending = img;
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      const finish = ok => {
        if (pending !== img) return;
        clearTimeout(timeout);
        img.onload = img.onerror = null;
        pending = null;
        if (stopped) return;
        if (!ok || !img.naturalWidth || !isValid(img)) {
          failed.set(key, Date.now() + 60000);
          img.removeAttribute("src");
          return;
        }
        images.set(key, img);
        tried.add(key);
        fresh = key;
        // Keep the current image and the last usable alternatives, with a bounded cache.
        for (const [oldKey, oldImg] of images) {
          if (images.size <= 3) break;
          if (oldImg !== current && !oldImg.isConnected && oldKey !== fresh) images.delete(oldKey);
        }
      };
      img.onload = () => {
        if (typeof img.decode === "function") img.decode().then(() => finish(true)).catch(() => finish(true));
        else finish(true);
      };
      img.onerror = () => finish(false);
      timeout = window.setTimeout(() => finish(false), 10000);
      img.src = url;
    };
    const take = () => {
      if (stopped) return null;
      remember(current);
      let selected = fresh && images.get(fresh);
      if (!selected || selected === current || selected.isConnected) selected = null;
      if (!selected) {
        for (const img of images.values()) {
          if (img !== current && !img.isConnected && img.complete && img.naturalWidth) { selected = img; break; }
        }
      }
      if (!selected) return null;
      const key = keyOf(selected);
      images.delete(key);
      images.set(key, selected);
      if (fresh === key) fresh = "";
      current = selected;
      return selected;
    };
    const stop = () => {
      stopped = true;
      clearTimeout(timeout);
      initial.removeEventListener("load", initialLoad);
      if (pending) {
        pending.onload = pending.onerror = null;
        pending.removeAttribute("src");
        pending = null;
      }
      images.clear(); tried.clear(); failed.clear();
    };
    return { warm, take, stop };
  }

  function prepareSyncedHeroPoster(body, item) {
    const box = body.querySelector("[data-mr-hero-poster]");
    let base = box?.querySelector("img:not(.mr-rot-standby)");
    if (!box || !base) return { sync() {}, warm() {}, stop() {} };
    let finishTimer = 0, finishSwap = null, swapping = false, stopped = false;
    let candidateKey = "", cachedCandidates = [];
    const candidates = () => {
      const raw = [...(Array.isArray(item.posterPool) ? item.posterPool : []), item.poster];
      if (item.imdbId && /^tt[0-9]{6,10}$/i.test(item.imdbId)) {
        raw.push("https://images.metahub.space/poster/medium/" + item.imdbId + "/img");
      }
      const key = raw.join("|");
      if (key !== candidateKey) {
        candidateKey = key;
        cachedCandidates = collectDistinctPosters(raw.filter(Boolean), 400, false, 100).map(moderatedArtwork);
      }
      return cachedCandidates;
    };
    const buffer = createHeroImageBuffer(base, candidates, img => img.naturalHeight >= img.naturalWidth * 1.15);
    const warm = () => { if (!stopped && !swapping && box.isConnected) buffer.warm(); };
    const sync = () => {
      if (stopped || swapping || !box.isConnected) return;
      const incoming = buffer.take();
      if (!incoming) { warm(); return; }
      const outgoing = base;
      swapping = true;
      incoming.className = "mr-rot-standby" + (outgoing.classList.contains("mr-adult-blur") ? " mr-adult-blur" : "");
      box.insertBefore(incoming, outgoing.nextSibling);
      void incoming.offsetWidth;
      incoming.classList.add("is-rot-in");
      finishSwap = () => {
        clearTimeout(finishTimer);
        if (incoming.parentElement !== box) { swapping = false; finishSwap = null; return; }
        // Preserve the active image's fallback and rotation metadata.
        for (const attr of Array.from(incoming.attributes)) {
          if (attr.name !== "src" && attr.name !== "class") incoming.removeAttribute(attr.name);
        }
        for (const attr of Array.from(outgoing.attributes)) {
          if (attr.name !== "src" && attr.name !== "class") incoming.setAttribute(attr.name, attr.value);
        }
        incoming.className = outgoing.className;
        outgoing.remove();
        base = incoming;
        swapping = false; finishSwap = null;
        item._curHeroPosterSrc = incoming.getAttribute("src") || "";
        if (!stopped && box.isConnected) { refreshPosterRatingStrip(item); warm(); }
      };
      finishTimer = window.setTimeout(() => finishSwap?.(), 760);
    };
    const stop = () => {
      stopped = true;
      if (finishSwap) finishSwap();
      clearTimeout(finishTimer);
      buffer.stop();
    };
    warm();
    return { sync, warm, stop };
  }

  // Both clocks share the same tick, so poster changes align with every second backdrop tick.
  function startHeroBackdropRotation(body, item) {
    const a = body.querySelector('[data-mr-hero-bg="a"]');
    const slideA = body.querySelector('[data-mr-hero-slide="a"]');
    if (!a || !slideA) return;
    const posterSync = prepareSyncedHeroPoster(body, item);
    let active = a, activeSlide = slideA, stopped = false, fading = false, fadeTimer = 0, finishFade = null, ticks = 0;
    let poolSignature = "", savedUrls = [];
    const pool = () => {
      const listKey = value => Array.isArray(value) ? value.join(",") : "";
      const signature = [listKey(item.olaBackdrops), listKey(item.backgrounds), listKey(item.backdrops), listKey(item.gallery), item.background, item.backdrop, item.imdbId, listKey(item.posterPool), item.poster].join("|");
      if (signature !== poolSignature) {
        savedUrls = collectHeroSlides(item).map(moderatedArtwork);
        poolSignature = signature;
      }
      return savedUrls;
    };
    const buffer = createHeroImageBuffer(a, pool);
    const alive = () => !stopped && a.ownerDocument === document && body.isConnected && state.activeDetailItem?.uid === item.uid;
    const markInitial = () => {
      if (!stopped && active === a && a.naturalWidth) {
        paintHeroStretchCanvas(slideA, a);
        a.classList.add("is-loaded");
        slideA.classList.add("is-loaded");
      }
    };
    a.addEventListener("load", markInitial);
    if (a.complete && a.naturalWidth) markInitial();
    const tick = () => {
      if (!alive()) { clearHeroSlideTimer(); return; }
      if (document.hidden || state.activeDetailState?.trailerOpen) return;
      ticks++;
      posterSync.warm();
      if (ticks % 2 === 0) posterSync.sync();
      if (!fading) {
        const incoming = buffer.take();
        if (incoming) {
          const outgoing = active;
          const outSlide = activeSlide;
          fading = true;
          const nextLayer = outgoing.getAttribute("data-mr-hero-bg") === "a" ? "b" : "a";
          const adultCls = outgoing.classList.contains("mr-adult-blur") ? " mr-adult-blur" : "";
          const nextSlide = document.createElement("div");
          nextSlide.className = "mr-cinema-slide is-layer-" + nextLayer;
          nextSlide.setAttribute("data-mr-hero-slide", nextLayer);
          const nextCvs = document.createElement("canvas");
          nextCvs.className = "mr-cinema-bg-stretch" + adultCls;
          nextCvs.setAttribute("data-mr-hero-bg-stretch", "");
          nextCvs.width = 48;
          nextCvs.height = 64;
          nextCvs.setAttribute("aria-hidden", "true");
          incoming.className = "mr-cinema-bg-img is-layer-" + nextLayer + adultCls;
          incoming.setAttribute("data-mr-hero-bg", nextLayer);
          incoming.setAttribute("data-mr-hero-bg-img", "");
          incoming.alt = "";
          incoming.setAttribute("aria-hidden", "true");
          nextSlide.appendChild(nextCvs);
          nextSlide.appendChild(incoming);
          paintHeroStretchCanvas(nextSlide, incoming);
          outSlide.insertAdjacentElement("afterend", nextSlide);
          void nextSlide.offsetWidth;
          incoming.classList.add("is-loaded");
          nextSlide.classList.add("is-loaded");
          outgoing.classList.remove("is-loaded");
          outSlide.classList.remove("is-loaded");
          active = incoming;
          activeSlide = nextSlide;
          finishFade = () => {
            clearTimeout(fadeTimer);
            outSlide.remove();
            fading = false; finishFade = null;
            if (!stopped) buffer.warm();
          };
          fadeTimer = window.setTimeout(() => finishFade?.(), 900);
        }
      }
      if (!fading) buffer.warm();
    };
    heroBackdropStop = () => {
      stopped = true;
      if (finishFade) finishFade();
      clearTimeout(fadeTimer);
      a.removeEventListener("load", markInitial);
      buffer.stop();
      posterSync.stop();
    };
    heroSlideTimer = window.setInterval(tick, 1500);
    buffer.warm();
  }

  function collectHeroSlides(item) {
    const sessId = state.activeDetailState?.heroSessId || "default";
    const pool = [];
    const seen = new Set();
    const push = (raw) => {
      if (pool.length >= 160) return;
      const u = cleanImgUrl(raw);
      if (!u) return;
      const vk = visualImgKey(u);
      if (!vk || seen.has(vk)) return;
      seen.add(vk);
      pool.push(u);
    };
    if (Array.isArray(item?.olaBackdrops)) for (const u of item.olaBackdrops) push(u);
    if (Array.isArray(item?.backgrounds)) for (const u of item.backgrounds) push(u);
    if (Array.isArray(item?.backdrops)) for (const u of item.backdrops) push(u);
    if (Array.isArray(item?.gallery)) for (const u of item.gallery) push(u);
    if (item?.background) push(item.background);
    if (item?.backdrop) push(item.backdrop);
    if (item?.imdbId && /^tt\d{6,10}$/i.test(item.imdbId)) {
      push(`https://images.metahub.space/background/medium/${item.imdbId}/img`);
    }
    if (!pool.length) {
      if (Array.isArray(item?.posterPool)) for (const u of item.posterPool) push(u);
      if (item?.poster) push(item.poster);
    }
    if (!pool.length) return [];
    if (item._heroSlidesSessId === sessId && Array.isArray(item._heroSlidesShuffled)) {
      const curKeys = new Set(item._heroSlidesShuffled.map(visualImgKey));
      const added = pool.filter(u => !curKeys.has(visualImgKey(u)));
      if (added.length) item._heroSlidesShuffled.push(...shuffleUnpredictable(added));
      return item._heroSlidesShuffled;
    }
    const shuffled = pool.length > 1 ? shuffleUnpredictable(pool) : pool;
    item._heroSlidesSessId = sessId;
    item._heroSlidesShuffled = shuffled;
    return shuffled;
  }

  function buildDetailCastSectionInner(item) {
    const st = item.statusObj || normalizeShowStatus(item.statusRaw, item);
    const castList = item.castDetailed?.length ? item.castDetailed : (item.cast || []).map(name => ({ name, role: "", photo: null }));
    const crewRows = [];
    if (item.directors?.length) crewRows.push({ label: "Director", people: item.directors.slice(0, 12) });
    if (item.writers?.length) crewRows.push({ label: "Writer", people: item.writers.slice(0, 12) });
    if (item.network) crewRows.push({ label: "Platform", text: item.network });
    if (st) crewRows.push({ label: "Status", text: st.label });
    if (item.countries?.length) crewRows.push({ label: "Country", text: item.countries.slice(0, 3).join(", ") });
    if (item.languages?.length) crewRows.push({ label: "Language", text: item.languages.slice(0, 3).join(", ") });
    if (!castList.length && !crewRows.length) return "";
    return `<div class="mr-ed-head"><span class="mr-ed-title">Cast &amp; Crew</span>${castList.length ? `<span class="mr-ed-meta" data-mr-cast-count>${castList.length} artists</span>` : ""}</div>${castList.length ? `<div class="mr-cast-strip" data-mr-cast-strip>${castList.map(c => `<div class="mr-cast-card" role="button" tabindex="0" data-mr-person="${esc(c.name)}"><div class="mr-cast-photo" data-mr-cast-slot="${esc(castPersonKey(c.name))}" style="background:${fallbackTone(c.name)}">${renderCastPhoto(c.photos?.length ? c.photos : c.photo, c.name, c.role)}</div><div class="mr-cast-meta"><div class="mr-cast-name">${esc(c.name)}</div>${c.role ? `<div class="mr-cast-role">${esc(c.role)}</div>` : ""}</div></div>`).join("")}</div>` : ""}${crewRows.length ? `<div class="mr-crew-chips">${crewRows.map(row => `<div class="mr-crew-chip"><b>${esc(row.label)}</b><span>${row.people ? row.people.map(p => `<button type="button" class="mr-crew-person-pill" data-mr-person="${esc(p)}">${esc(p)}</button>`).join(", ") : esc(row.text)}</span></div>`).join("")}</div>` : ""}`;
  }
  function patchDetailCastUI(item, body) {
    if (!item || !body || !body.isConnected) return;
    const sec = body.querySelector("[data-mr-cast-section]");
    if (!sec) return;
    const castList = item.castDetailed?.length ? item.castDetailed : (item.cast || []).map(name => ({ name, role: "", photo: null }));
    const strip = sec.querySelector("[data-mr-cast-strip]");
    const prevCards = strip ? [...strip.querySelectorAll("[data-mr-person]")] : [];
    // Fast path: same artist order/count -> patch only missing photos in-place (zero scroll jump/flicker!)
    if (strip && prevCards.length === castList.length && prevCards.length > 0 && prevCards.every((el, idx) => castPersonKey(el.dataset.mrPerson) === castPersonKey(castList[idx].name))) {
      for (const c of castList) {
        const slot = strip.querySelector(`[data-mr-cast-slot="${cssEsc(castPersonKey(c.name))}"]`);
        if (!slot) continue;
        const cands = buildImageCandidates([...(c.photos || []), c.photo, wikiCastPhotoCache.get(normStr(c.name))].filter(Boolean), 220, null);
        if (cands.length && !slot.querySelector("img")) {
          slot.innerHTML = renderCastPhoto(cands, c.name, c.role);
        }
      }
      return;
    }
    const prevScrollLeft = strip ? strip.scrollLeft : 0;
    const nextInner = buildDetailCastSectionInner(item);
    if (!nextInner) { sec.classList.add("hidden"); sec.innerHTML = ""; return; }
    sec.classList.remove("hidden");
    sec.innerHTML = nextInner;
    const newStrip = sec.querySelector("[data-mr-cast-strip]");
    if (newStrip && prevScrollLeft > 0) newStrip.scrollLeft = prevScrollLeft;
  }

  function renderDetailContent(item) {
    clearAgeCountdownTimer();
    clearHeroSlideTimer();
    const body = document.querySelector("[data-mr-det-body]");
    if (!body || !item) return;
    const prevScroll = body.scrollTop;
    const existingReq = getUserReqForUid(item.uid);
    const saved = Boolean(existingReq);
    const yearStr = formatYearDisplay(item) || "TBA";
    const isSeriesLike = item.type === "series" || item.type === "anime" || item.type === "episode" || item.seasonsCount || item.episodesCount;
    const st = item.statusObj || normalizeShowStatus(item.statusRaw, item);
    const cleanAge = sanitizeAgeDisplay(item.age);
    if (cleanAge) item.age = cleanAge;
    const detMeta = getDetailReqButtonState(item);
    const gate = detMeta.gate;

    const badges = [];
    if (item._isTrending) badges.push(`<span class="mr-badge b-trending">🔥 Trending</span>`);
    badges.push(`<span class="mr-badge">${esc(item.type)}</span>`);
    if (st) badges.push(`<span class="mr-badge ${st.cls}">● ${esc(st.label)}</span>`);
    if (item.seasonNum && item.episodeNum) badges.push(`<span class="mr-badge b-ep">S${String(item.seasonNum).padStart(2, "0")}E${String(item.episodeNum).padStart(2, "0")}</span>`);
    if (item.runtime) badges.push(`<span class="mr-badge">⏱ ${esc(item.runtime)}</span>`);
    if (item.imdbId) badges.push(`<span class="mr-badge b-imdb">${esc(item.imdbId)}</span>`);

    const ratingSource = String(item.ratingSource || "Rating");
    const isImdbRating = /imdb/i.test(ratingSource);
    const isTvmazeRating = /tvmaze/i.test(ratingSource);
    const ratingHeadHtml = renderProviderBrand(ratingSource);
    const ratingValHtml = renderProviderScore(item.rating, ratingSource);
    const ratingSub = item.ratingVotes ? `(${formatVotes(item.ratingVotes)})` : (item.rating ? (isImdbRating ? "IMDb Score" : (isTvmazeRating ? "TVmaze Score" : `${ratingSource} Score`)) : "No score yet");
    const seasonStatTitle = isSeriesLike ? "Seasons & Episodes" : "Duration / Format";
    const seasonStatVal = isSeriesLike ? (item.seasonsCount || item.episodesCount ? `${item.seasonsCount ? `${item.seasonsCount}S` : ""}${item.seasonsCount && item.episodesCount ? " · " : ""}${item.episodesCount ? `${item.episodesCount} Eps` : ""}` : "Series Info") : (item.runtime || (item.type === "movie" && !item.typeUncertain ? "Feature Film" : ""));
    const seasonStatSub = isSeriesLike ? (item.network ? `On ${item.network}` : (st?.label || "Total count")) : (item.genres?.[0] || getTitleTypeLabel(item));
    const existingTrailerSlot = body.querySelector("[data-mr-trailer-slot]");
    const keepTrailerNode = (state.activeDetailState.trailerOpen && existingTrailerSlot && existingTrailerSlot.firstElementChild) ? existingTrailerSlot.firstElementChild : null;

    const reqBtnCls = detMeta.cls;
    const reqBtnContent = detMeta.html || esc(detMeta.text);
    const ageGateBanner = (!saved && gate.state !== "allowed") ? buildAgeGateBoxHTML(gate) : "";
    const quotaSlots = buildQuotaDetailSlots(detMeta.quota);

    const castInnerHtml = buildDetailCastSectionInner(item);
    const castHtml = `<div class="mr-ed-section${castInnerHtml ? "" : " hidden"}" data-mr-cast-section>${castInnerHtml}</div>`;

    let seasonsHtml = "", seasonMap = buildSeasonMap(item);
    if (seasonMap && seasonMap.size) {
      const sNums = [...seasonMap.keys()].sort((a, b) => a - b);
      if (!state.activeDetailState.season || !seasonMap.has(state.activeDetailState.season)) state.activeDetailState.season = sNums[0];
      const activeS = state.activeDetailState.season;
      const sortLabel = state.activeDetailState.epSort === "asc" ? "1→N" : (state.activeDetailState.epSort === "desc" ? "N→1" : "★ Top");
      seasonsHtml = `<div class="mr-ed-section" data-mr-ep-section><div class="mr-ed-head"><span class="mr-ed-title">Seasons &amp; Episodes</span><span class="mr-ed-meta" data-mr-ep-meta>${sNums.length}S · ${item._episodes.length} Eps</span></div>
        <div class="mr-season-tabs" data-mr-season-tabs>${renderSeasonTabsHTML(seasonMap, activeS)}</div>
        <div class="mr-ep-controls"><input type="search" class="mr-ep-filter" data-mr-ep-filter placeholder="Season ${activeS} episode search..." value="${esc(state.activeDetailState.epFilter)}" /><button type="button" class="mr-ep-sort" data-mr-ep-sort>Sort: ${sortLabel}</button></div>
        <div class="mr-ep-list" data-mr-ep-list>${renderEpisodeCardsHTML(item, seasonMap)}</div></div>`;
    } else if (isBulkSeriesItem(item)) {
      const dS = Math.max(1, Number(item.matchedSeasonNum || item.seasonNum || 1));
      const dE = Math.max(1, Number(item.episodeNum || 1));
      seasonsHtml = `<div class="mr-ed-section" data-mr-ep-section><div class="mr-ed-head"><span class="mr-ed-title">Request Single Episode</span><span class="mr-ed-meta">1 Ep = 1 Credit</span></div>
        <div class="mr-manual-ep-box">
          <label class="mr-manual-ep-fld"><span>Season</span><input type="number" min="1" max="100" value="${dS}" data-mr-manual-s /></label>
          <label class="mr-manual-ep-fld"><span>Episode</span><input type="number" min="1" max="2000" value="${dE}" data-mr-manual-e /></label>
          <button type="button" class="mr-btn primary mr-manual-ep-btn" data-mr-manual-ep-req>+ Request S${String(dS).padStart(2, "0")}E${String(dE).padStart(2, "0")}</button>
        </div></div>`;
    }

    const formatStorylineInlineHTML = (rawPlot, expanded) => {
      const full = String(rawPlot || "");
      if (full.length <= 260) return esc(full);
      if (expanded) return `${esc(full)} <span class="mr-plot-more-link is-less" role="button" tabindex="0" data-mr-plot-toggle>show less</span>`;
      let cut = full.slice(0, 248);
      const sp = cut.lastIndexOf(" ");
      if (sp > 180) cut = cut.slice(0, sp);
      return `${esc(cut.replace(/[.,;:\s]+$/, ""))}... <span class="mr-plot-more-link" role="button" tabindex="0" data-mr-plot-toggle>read more</span>`;
    };
    const longPlot = (item.plot || "").length > 260;
    const adultInfo = getAdultBlurState(item);
    if (item._spatialPalette) setSheetSpatialTheme(document.getElementById("movie-detail-sheet"), item._spatialPalette);
    const heroSlides = collectHeroSlides(item).map(moderatedArtwork);
    const blurCls = adultInfo.blur ? " mr-adult-blur" : "";
    const heroBgHtml = `<div class="mr-cinema-slide is-layer-a" data-mr-hero-slide="a"><canvas class="mr-cinema-bg-stretch${blurCls}" data-mr-hero-bg-stretch width="48" height="64" aria-hidden="true"></canvas><img class="mr-cinema-bg-img is-layer-a${blurCls}" data-mr-hero-bg="a" data-mr-hero-bg-img ${heroSlides[0] ? `src="${esc(heroSlides[0])}"` : ""} alt="" aria-hidden="true" decoding="async" referrerpolicy="no-referrer" /></div>`;
    const eyebrowParts = [esc(getMediaTypeLabel(item).toUpperCase())];
    if (item.seasonNum && item.episodeNum) eyebrowParts.push(`S${String(item.seasonNum).padStart(2, "0")}E${String(item.episodeNum).padStart(2, "0")}`);
    if (item.runtime) eyebrowParts.push(esc(item.runtime));

    const detailHtml = `
      <div class="mr-cinema-hero has-detail-fade-anchor${state.activeDetailState.trailerOpen ? " has-trailer-open" : ""}${(ageGateBanner || quotaSlots.topHtml) ? " has-detail-notice" : ""}">
        <div class="mr-cinema-backdrop" aria-hidden="true">${heroBgHtml}</div>
        <div class="mr-cinema-bg-scrim" aria-hidden="true"></div>
        <div class="mr-cinema-bg-tint" aria-hidden="true"></div>
        <div class="mr-cinema-row">
          <div class="mr-hero-art"><div class="mr-hero-poster" data-mr-hero-poster>
            ${renderPosterInner(
              (() => {
                const rawOrd = Array.isArray(item._posterOrdered) && item._posterOrdered.length
                  ? item._posterOrdered
                  : collectDistinctPosters([...(item.posterPool || []), item.poster].filter(Boolean), 400, true);
                const cur = item._curHeroPosterSrc;
                return cur ? [cur, ...rawOrd.filter(u => visualImgKey(u) !== visualImgKey(cur))] : rawOrd;
              })(),
              item.title, item.year || item.type, 400, item.imdbId, item, { eager: true, preserveOrder: true }
            )}
            ${posterRatingStripHTML(item, { excludeSource: item.rating ? item.ratingSource : "" })}
            </div>
          </div>
          <div class="mr-hero-info">
            <div class="mr-hero-eyebrow">
              <span>${eyebrowParts.join(" · ")}</span>
            </div>
            <h2 class="mr-hero-title" data-mr-copy-title role="button" tabindex="0" title="Tap to copy name with year">${st ? `<span class="mr-detail-status-led ${esc(st.cls)}" role="img" aria-label="${esc(st.label)}"></span>` : ""}${esc(item.title)}</h2>
            ${item.tagline ? `<p class="mr-hero-tagline" data-mr-hero-tagline>${esc(item.tagline)}</p>` : ""}
            ${item.altTitle ? `<div class="mr-hero-alt">${esc(item.altTitle)}</div>` : ""}
            ${item.parentShow ? `<div class="mr-hero-parent">${esc(item.parentShow)}</div>` : ""}
            <div class="mr-hero-rating-row" data-mr-hero-rating-source="${esc(item.rating ? (item.ratingSource || "Rating") : "")}" data-mr-hero-rating-val="${item.rating ? Number(item.rating).toFixed(1) : ""}">
              <span data-mr-hero-rating-slot>${renderProviderBrand(item.ratingSource, true)}${renderProviderScore(item.rating, item.ratingSource)}</span>
              <span data-mr-hero-age-slot>${cleanAge ? `<span class="mr-age-chip ${cleanAge.tier}">${esc(cleanAge.short)}</span>` : ""}</span>
              ${heroTrendingHTML(item)}
              ${renderProviderVotes(item.ratingVotes)}
            </div>
          </div>
        </div>
        ${item.genres?.length ? `<div class="mr-genre-row">${item.genres.slice(0, 4).map(g => `<span class="mr-genre-pill">${esc(g)}</span>`).join("")}</div>` : ""}
        <div class="mr-backdrop-anchor" aria-hidden="true"></div>
        <div data-mr-age-gate-slot style="${ageGateBanner ? "position:relative;z-index:3;margin-top:9px;" : "display:none;"}">${ageGateBanner}</div>
        <div data-mr-quota-top style="${quotaSlots.topHtml ? "position:relative;z-index:3;margin-top:8px;" : "display:none;"}">${quotaSlots.topHtml}</div>
        <div class="mr-cta-row">
          <button type="button" class="mr-trailer-btn${state.activeDetailState.trailerOpen ? " is-open" : ""}" data-mr-trailer-btn aria-expanded="${state.activeDetailState.trailerOpen ? "true" : "false"}">${state.activeDetailState.trailerOpen ? "■ Hide Trailer" : "▶ Watch Trailer"}</button>
          <button type="button" class="mr-btn mr-cta-req ${reqBtnCls}" data-mr-det-req>${reqBtnContent}</button>
          ${item.imdbId ? `<button type="button" class="mr-btn mr-cta-icon" data-mr-det-copy aria-label="Copy ID" title="Copy IMDb ID">ID</button>` : ""}
        </div>
        <div data-mr-det-sheet-media style="position:relative;z-index:3;">${!hasMultiEpisodePlaylist(item, seasonMap) ? buildSheetMediaButtonsHTML(item.imdbId, item.seasonNum || null, item.episodeNum || null, { title: item.title, showTitle: item.parentShow || item.title }) : ""}</div>
        <div class="mr-trailer-slot" style="position:relative;z-index:3;" data-mr-trailer-slot></div>
      </div>
      <div class="mr-det-body-pad">
        <div class="mr-score-ribbon">
          <div class="mr-score-cell">
            <span class="mr-score-k">${ratingHeadHtml}</span>
            <span class="mr-score-v">${ratingValHtml}</span>
            <span class="mr-score-sub">${esc(ratingSub)}</span>
          </div>
          <div class="mr-score-cell" data-mr-age-cell>${buildAgeCellInnerHTML(cleanAge, Boolean(!cleanAge && item._ageRetrying))}</div>
          <div class="mr-score-cell">
            <span class="mr-score-k">Release</span>
            <span class="mr-score-v">${esc(yearStr)}</span>
            <span class="mr-score-sub mr-release-status">${st ? `<span class="mr-detail-status-led ${esc(st.cls)}" aria-hidden="true"></span>${esc(st.label)}` : esc(item.airDate ? formatShortDate(item.airDate) : "Timeline")}</span>
          </div>
          <div class="mr-score-cell">
            <span class="mr-score-k">${isSeriesLike ? "Episodes" : "Length"}</span>
            <span class="mr-score-v" data-mr-score-ep style="color:${isSeriesLike ? "var(--mr-cyan)" : "var(--mr-text)"}">${esc(seasonStatVal)}</span>
            <span class="mr-score-sub">${esc(seasonStatSub)}</span>
          </div>
        </div>
        ${existingReq && existingReq.adminMessage ? `<div class="mr-admin-msg-box ${existingReq.status || "pending"}" style="margin-bottom:10px;"><b>Admin message (${esc((existingReq.status === "disapproved" ? "REJECTED" : (existingReq.status || "pending").toUpperCase()))})</b>${esc(existingReq.adminMessage)}</div>` : ""}
        ${item.awards ? `<div class="mr-award-ribbon"><span>🏆</span><span>${esc(item.awards)}</span></div>` : ""}
        ${item.plot ? `<div class="mr-ed-section"><div class="mr-ed-head"><span class="mr-ed-title">Storyline</span></div><div class="mr-info-text" data-mr-plot-text>${formatStorylineInlineHTML(item.plot, state.activeDetailState.plotExpanded)}</div></div>` : ""}
        ${castHtml}
        ${seasonsHtml}
        <div class="mr-ed-section mr-universe-section hidden" data-mr-universe-section>
          <div class="mr-ed-head"><span class="mr-ed-title">Story Universe &amp; Sequels</span><span class="mr-univ-badge" data-mr-universe-badge hidden></span><span class="mr-ed-meta" data-mr-universe-meta></span></div>
          <div class="mr-trend-strip" data-mr-universe-strip></div>
        </div>
        <div class="mr-ed-section mr-related-section hidden" data-mr-related-section>
          <div class="mr-ed-head"><span class="mr-ed-title">Related &amp; Similar</span><span class="mr-ed-meta" data-mr-related-meta></span></div>
          <div class="mr-trend-strip" data-mr-related-strip></div>
        </div>
      </div>`;
    mountHtmlPreservingLoadedImgs(body, detailHtml);

    startHeroBackdropRotation(body, item);
    ensureGlobalPosterTicker(!item._curHeroPosterSrc);

    syncDetailEpLayouts(body);
    document.getElementById("movie-detail-sheet")?._syncDock?.();
    window.SharedJumpTop?.schedule?.();
    alignDetailWarningArrows(body);
    requestAnimationFrame(() => alignDetailWarningArrows(body));
    startAgeCountdown(item, body);

    const heroEl = body.querySelector(".mr-cinema-hero");
    const trSlot = body.querySelector("[data-mr-trailer-slot]");
    const trBtn = body.querySelector("[data-mr-trailer-btn]");
    const syncTrailerBtn = (isOpen) => {
      if (heroEl) heroEl.classList.toggle("has-trailer-open", isOpen);
      if (!trBtn) return;
      trBtn.classList.toggle("is-open", isOpen);
      trBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      trBtn.textContent = isOpen ? "■ Hide Trailer" : "▶ Watch Trailer";
    };
    const buildYouTubeTrailerQuery = (it) => {
      const cleanBase = String(it?.title || "").replace(/\s*\(\s*(?:19|20)\d{2}\s*\)\s*$/, "").trim() || "Show";
      const yrPart = it?.year ? ` (${it.year})` : "";
      return `${cleanBase}${yrPart} Trailer`;
    };
    const buildWorkerTrailerQuery = (it) => {
      const cleanBase = String(it?.title || "").replace(/\s*\(\s*(?:19|20)\d{2}\s*\)\s*$/, "").trim() || "Show";
      const yrPart = it?.year ? ` ${it.year}` : "";
      const effT = String(it?.type || "").toLowerCase();
      const typeKw = (effT === "series" || effT === "episode") ? " Series" : ((effT === "anime" || effT === "anime movie") ? " Anime" : " Movie");
      return `${cleanBase}${yrPart}${typeKw} Official Trailer`;
    };
    const ICON_YT_LOGO = `<svg width="15" height="11" viewBox="0 0 24 17" aria-hidden="true"><rect width="24" height="17" rx="4.2" fill="#FFFFFF"/><path d="M9.6 4.7L16.1 8.5L9.6 12.3V4.7Z" fill="#DC2626"/></svg>`;
    const badTrailerIds = item._badTrailerIds instanceof Set ? item._badTrailerIds : (item._badTrailerIds = new Set());
    const searchDerivedTrailerIds = item._searchTrailerIds instanceof Set ? item._searchTrailerIds : (item._searchTrailerIds = new Set());
    const verifiedTrailerIds = item._verifiedTrailerIds instanceof Set ? item._verifiedTrailerIds : (item._verifiedTrailerIds = new Set());
    const trailerNorm = v => String(v || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
    const selectedType = item.type === "episode" ? (item.parentType || "series") : item.type;
    const seriesSelected = ["series","anime","tv","episode"].includes(selectedType);
    const movieSelected = ["movie","anime movie"].includes(selectedType);
    const isTrailerMetaValidForShow = (metaTitle, metaAuthor, isFromSearch, id) => {
      const vt = String(metaTitle || "").trim(), title = item.type === "episode" ? (item.parentShow || item.title) : item.title;
      if (!vt) return !isFromSearch && (!seriesSelected || verifiedTrailerIds.has(id));
      const text = trailerNorm(vt), author = trailerNorm(metaAuthor), base = trailerNorm(title);
      const rest = (" " + text + " ").replace(" " + base + " ", " ").trim();
      const series = /\b(?:tv series|web series|series|television|serial|sitcom|season|episode|webseries)\b/i.test(rest);
      const movie = /\b(?:movie|feature film|short film|film by|theatrical|cinema)\b/i.test(rest);
      if (seriesSelected && movie && !series || movieSelected && series && !movie) return false;
      if (verifiedTrailerIds.has(id)) return true;
      if (!isFromSearch && !seriesSelected) return true;
      const stop = new Set(["the","a","an","of","and","in","to","for"]);
      const words = base.split(" ").filter(x => x && !stop.has(x)), videoWords = new Set(text.split(" "));
      if (!words.length || words.filter(x => videoWords.has(x)).length / words.length < .75) return false;
      if (/\b(?:reaction|review|explained|recap|gameplay|parody|interview|podcast)\b/i.test(vt) && !/\b(?:reaction|review|explained|recap|gameplay|parody|interview|podcast)\b/i.test(title)) return false;
      const years = vt.match(/\b(?:19|20)\d{2}\b/g) || [];
      const year = Number(item.type === "episode" ? item.parentYear : item.year);
      if (year && years.length && !years.some(y => Math.abs(Number(y)-year) <= 2 || (seriesSelected && item.endYear && Number(y) >= year && Number(y) <= Number(item.endYear) + 1))) return false;
      if (seriesSelected) {
        const networkWords = trailerNorm(item.network).split(" ").filter(x => x.length >= 3 && !["sony","the","video","channel","television"].includes(x));
        const networkHit = networkWords.some(x => (" " + author + " ").includes(" " + x + " "));
        const castHit = (item.cast || []).slice(0,6).some(c => {
          const n = trailerNorm(typeof c === "string" ? c : c?.name);
          return n.split(" ").length >= 2 && (" " + text + " " + author + " ").includes(" " + n + " ");
        });
        const yearHit = year && years.some(y => Math.abs(Number(y)-year) <= 1);
        if (!(series || /\b(?:tv|television|serial)\b/i.test(author) || networkHit || castHit || yearHit)) return false;
      }
      return !isFromSearch || /\b(?:trailer|teaser|promo|preview|clip|scene|glimpse|first\s*look|sneak\s*peek|coming\s*up\s*next|next\s*episode)\b/i.test(vt);
    };
    const checkYouTubeEmbedOk = async (ytId, sig) => {
      if (!/^[A-Za-z0-9_-]{11}$/.test(ytId || "") || badTrailerIds.has(ytId) || sig?.aborted) return false;
      const key = "yt_oe_v3_" + ytId;
      const cached = enrichCache.get(key);
      if (cached) return isTrailerMetaValidForShow(cached.title, cached.author, searchDerivedTrailerIds.has(ytId), ytId);
      // Cross-origin oEmbed may be blocked on older browsers. Let the actual
      // player decide whether a known candidate can be embedded.
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2200);
      const abort = () => ctrl.abort();
      sig?.addEventListener("abort", abort, {once:true});
      try {
        const res = await fetch(getWorkerBase() + "?action=youtube_oembed&id=" + encodeURIComponent(ytId), {signal:ctrl.signal});
        if (res.ok) {
          const data = await res.json();
          if (data.available === false) { badTrailerIds.add(ytId); return false; }
          if (data.title) {
            if (!isTrailerMetaValidForShow(data.title, data.author, searchDerivedTrailerIds.has(ytId), ytId)) {
              badTrailerIds.add(ytId); return false;
            }
            enrichCache.set(key, {title:data.title, author:data.author});
          }
        }
        return !sig?.aborted;
      } catch { return !sig?.aborted; }
      finally { clearTimeout(timer); sig?.removeEventListener("abort", abort); }
    };
    const gatherAllTrailerSources = (poolRef, addIdFn, sig) => {
      if (item._trailerGatherPromise) return item._trailerGatherPromise;
      if (item._allTrailerSourcesChecked) return Promise.resolve();
      const ytSearchQ = buildYouTubeTrailerQuery(item.type === "episode" ? {...item, title:item.parentShow || item.title, year:item.parentYear || item.year} : item);
      const runP = (async () => {
        const srcJobs = [];
        const acceptCatalog = d => {
          if (!d) return;
          const actual = d.type === "anime" ? "series" : d.type === "anime movie" ? "movie" : d.type;
          const expected = seriesSelected ? "series" : movieSelected ? "movie" : "";
          const year = Number(item.type === "episode" ? item.parentYear : item.year);
          const title = item.type === "episode" ? (item.parentShow || item.title) : item.title;
          if (actual && expected && actual !== expected) return;
          if (year && d.year && Math.abs(year - Number(d.year)) > 2) return;
          if (d.title && trailerNorm(d.title) !== trailerNorm(title)) return;
          const accept = raw => {
            const id = extractYouTubeId(raw);
            if (!id) return;
            verifiedTrailerIds.add(id); badTrailerIds.delete(id); addIdFn(id);
          };
          accept(d.trailerYtId); accept(d.trailerUrl); (d.trailerIds || []).forEach(accept);
          applyEnrichmentToItem(item, d);
        };

        if (item.imdbId) {
          srcJobs.push(fetchCinemetaMeta(item.imdbId, item.type, sig).then(acceptCatalog).catch(() => {}));
          srcJobs.push(fetchTMDBAddonMeta(item.imdbId, item.type, sig, 3200).then(acceptCatalog).catch(() => {}));
          srcJobs.push(fetchIMDbDetails(item.imdbId, sig, false).then(acceptCatalog).catch(() => {}));
        }
        if (item.type === "anime" || item.type === "anime movie") {
          srcJobs.push(fetchAniList(item.title, sig).then(list => {
            const nT = normStr(item.title);
            const match = (list || []).find(a => normStr(a.title) === nT || (a.altTitle && normStr(a.altTitle) === nT)) || list?.[0];
            if (match?.trailerUrl) addIdFn(match.trailerUrl);
          }).catch(() => {}));
          srcJobs.push(fetchJikan(item.title, sig).then(list => {
            const nT = normStr(item.title);
            const match = (list || []).find(a => normStr(a.title) === nT || (a.altTitle && normStr(a.altTitle) === nT)) || list?.[0];
            if (match?.trailerUrl) addIdFn(match.trailerUrl);
          }).catch(() => {}));
        }
        if (!item._olaChecked) {
          srcJobs.push(fetchOlaMoviesMedia(item, sig, 3400).then(d => {
            if (d) { applyEnrichmentToItem(item, d); addIdFn(d.olaTrailerYtId); addIdFn(d.trailerYtId); addIdFn(d.trailerUrl); (d.trailerIds || []).forEach(addIdFn); }
          }).catch(() => {}));
        }
        const searchItem = item.type === "episode" ? {...item, title:item.parentShow || item.title, year:item.parentYear || item.year} : item;
        const workerJob = fetchWorkerTrailerIds(buildWorkerTrailerQuery(searchItem), sig, {
          title: searchItem.title,
          year: searchItem.year,
          imdbId: item.imdbId,
          network: searchItem.network, cast: searchItem.cast, endYear: searchItem.endYear,
          type: item.type === "episode" ? "series" : (item.type || "movie")
        }).catch(() => []);
        const settled = await Promise.allSettled([...srcJobs, workerJob].map(job => withCap(job, 7200)));
        const workerIds = settled?.[settled.length - 1]?.status === "fulfilled" && Array.isArray(settled[settled.length - 1].value)
          ? settled[settled.length - 1].value
          : [];
        const newSearchCands = [];
        const hasCatalogTrailers = Boolean(poolRef.length || (workerIds.catalogIds || []).length);
        for (const wid of workerIds) {
          const cleanW = extractYouTubeId(wid);
          const isCat = (workerIds.catalogIds || []).includes(cleanW);
          if (isCat) { verifiedTrailerIds.add(cleanW); badTrailerIds.delete(cleanW); }
          if (!cleanW || badTrailerIds.has(cleanW)) continue;
          if (!poolRef.includes(cleanW)) {
            if (isCat) {
              addIdFn(cleanW);
            } else if (!hasCatalogTrailers) {
              searchDerivedTrailerIds.add(cleanW);
              newSearchCands.push(cleanW);
            }
          }
        }
        if (!poolRef.length && newSearchCands.length) {
          const validated = await withCap(Promise.allSettled(newSearchCands.slice(0, 6).map(async (cid) => ({ cid, ok: await checkYouTubeEmbedOk(cid, sig) }))), 2400).catch(() => []);
          for (const vr of (validated || [])) {
            if (vr?.status === "fulfilled" && vr.value?.ok) addIdFn(vr.value.cid);
          }
        }
        const mergedItemIds = [...new Set([...(item.trailerIds || []), ...poolRef])].filter(x => x && !badTrailerIds.has(x));
        item.trailerIds = mergedItemIds;
        if (mergedItemIds.length) {
          item.trailerYtId = mergedItemIds[0];
          item.trailerUrl = `https://www.youtube.com/watch?v=${mergedItemIds[0]}`;
          if (state.activeDetailItem && state.activeDetailItem.uid === item.uid) {
            state.activeDetailItem.trailerYtId = mergedItemIds[0];
            state.activeDetailItem.trailerUrl = item.trailerUrl;
            state.activeDetailItem.trailerIds = [...mergedItemIds];
          }
        }
        item._allTrailerSourcesChecked = Boolean(mergedItemIds.length);
      })().finally(() => { item._trailerGatherPromise = null; });
      item._trailerGatherPromise = runP;
      return runP;
    };
    const buildTrailerBarInnerHTML = (curIdx, totalCount) => {
      const autoOn = state.trailerAutoNext !== false;
      const autoBtn = `<button type="button" class="mr-trailer-ext mr-trailer-auto${autoOn ? " is-on" : ""}" data-mr-trailer-auto aria-pressed="${autoOn ? "true" : "false"}" title="Autoplay next trailer (${autoOn ? "ON" : "OFF"})">${autoOn ? "Auto: ON" : "Auto: OFF"}</button>`;
      const navHtml = totalCount > 1
        ? `<button type="button" class="mr-trailer-ext" data-mr-trailer-prev aria-label="Previous trailer">◂ Prev</button><button type="button" class="mr-trailer-ext" data-mr-trailer-next aria-label="Next trailer">Next ▸</button>`
        : "";
      return `<span>▶ Trailer${totalCount > 1 ? ` (${curIdx + 1}/${totalCount})` : ""}</span><span class="mr-trailer-bar-actions">${autoBtn}${navHtml}<button type="button" class="mr-trailer-x" data-mr-trailer-close aria-label="Close trailer">×</button></span>`;
    };
    const bindTrailerBarEvents = (rootEl) => {
      if (!rootEl) return;
      rootEl.querySelector("[data-mr-trailer-close]")?.addEventListener("click", closeInlineTrailer);
      rootEl.querySelector("[data-mr-trailer-auto]")?.addEventListener("click", () => {
        state.trailerAutoNext = !state.trailerAutoNext;
        try { localStorage.setItem(AUTO_NEXT_TRAILER_KEY, state.trailerAutoNext ? "1" : "0"); } catch {}
        const curList = (state.activeDetailState.trailerIds || []).filter(x => x && !badTrailerIds.has(x));
        const safeIdx = Math.min(Math.max(0, Number(state.activeDetailState.trailerIdx || 0)), Math.max(0, curList.length - 1));
        const barEl = trSlot?.querySelector(".mr-trailer-bar");
        if (barEl) {
          barEl.innerHTML = buildTrailerBarInnerHTML(safeIdx, Math.max(1, curList.length));
          bindTrailerBarEvents(barEl);
        }
      });
      rootEl.querySelector("[data-mr-trailer-prev]")?.addEventListener("click", () => {
        const curList = (state.activeDetailState.trailerIds || []).filter(x => x && !badTrailerIds.has(x));
        if (curList.length <= 1) return;
        const cur = Number(state.activeDetailState.trailerIdx || 0);
        state.activeDetailState.trailerIdx = (cur - 1 + curList.length) % curList.length;
        mountInlineTrailerFrame(curList, state.activeDetailState.trailerIdx);
      });
      rootEl.querySelector("[data-mr-trailer-next]")?.addEventListener("click", () => {
        const curList = (state.activeDetailState.trailerIds || []).filter(x => x && !badTrailerIds.has(x));
        if (curList.length <= 1) return;
        const cur = Number(state.activeDetailState.trailerIdx || 0);
        state.activeDetailState.trailerIdx = (cur + 1) % curList.length;
        mountInlineTrailerFrame(curList, state.activeDetailState.trailerIdx);
      });
    };
    const syncTrailerBarInPlace = (curYtId) => {
      const barEl = trSlot?.querySelector(".mr-trailer-bar");
      if (!barEl) return;
      const curList = (state.activeDetailState.trailerIds || []).filter(x => x && !badTrailerIds.has(x));
      if (!curList.length) return;
      const idx = curYtId ? curList.indexOf(curYtId) : Number(state.activeDetailState.trailerIdx || 0);
      const safeIdx = idx >= 0 ? idx : 0;
      state.activeDetailState.trailerIdx = safeIdx;
      barEl.innerHTML = buildTrailerBarInnerHTML(safeIdx, curList.length);
      bindTrailerBarEvents(barEl);
    };
    const renderYouTubeFallbackCard = () => {
      if (!trSlot) return;
      if (typeof activeTrailerTeardown === "function") { try { activeTrailerTeardown(); } catch {} activeTrailerTeardown = null; }
      const ytSearchQ = buildYouTubeTrailerQuery(item);
      const ytHref = `https://www.youtube.com/results?search_query=${encodeURIComponent(ytSearchQ)}`;
      trSlot.innerHTML = `<div class="mr-trailer-card"><div class="mr-trailer-bar"><span>Trailer unavailable</span><button type="button" class="mr-trailer-x" data-mr-trailer-close aria-label="Close trailer">×</button></div><div class="mr-trailer-empty"><span>Direct trailer nahi mila.</span><a class="mr-trailer-fallback-link" href="${esc(ytHref)}" target="_blank" rel="noopener noreferrer" aria-label="Search on YouTube: ${esc(ytSearchQ)}">${ICON_YT_LOGO}<span>Search on YouTube</span></a></div></div>`;
      trSlot.querySelector("[data-mr-trailer-close]")?.addEventListener("click", closeInlineTrailer);
    };
    const renderCheckingTrailerBar = () => {
      if (!trSlot) return;
      trSlot.innerHTML = `<div class="mr-trailer-card"><div class="mr-trailer-bar"><span style="display:inline-flex;align-items:center;gap:6px;"><span class="mr-spin" style="width:12px;height:12px;flex-basis:12px;"></span>Loading trailer...</span><button type="button" class="mr-trailer-x" data-mr-trailer-close aria-label="Close trailer">×</button></div></div>`;
      trSlot.querySelector("[data-mr-trailer-close]")?.addEventListener("click", closeInlineTrailer);
    };
    const closeInlineTrailer = () => {
      state.activeDetailState.trailerOpen = false;
      if (typeof activeTrailerTeardown === "function") { try { activeTrailerTeardown(); } catch {} activeTrailerTeardown = null; }
      if (trSlot) trSlot.innerHTML = "";
      syncTrailerBtn(false);
    };
    const tryAdvanceFromBlockedTrailer = async (failedId, currentList) => {
      if (failedId) badTrailerIds.add(failedId);
      if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
      const sig = state.detailController?.signal || null;
      const pool = (Array.isArray(currentList) ? currentList : []).filter(x => x && !badTrailerIds.has(x));
      const addPoolId = (raw) => {
        const x = extractYouTubeId(raw);
        if (x && !badTrailerIds.has(x) && !pool.includes(x)) pool.push(x);
      };
      (Array.isArray(item.trailerIds) ? item.trailerIds : []).forEach(addPoolId);
      if (!pool.length && (item._trailerGatherPromise || !item._allTrailerSourcesChecked)) {
        renderCheckingTrailerBar();
        await gatherAllTrailerSources(pool, addPoolId, sig);
        if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
        (Array.isArray(item.trailerIds) ? item.trailerIds : []).forEach(addPoolId);
      }
      while (pool.length) {
        const cand = pool[0];
        const ok = await checkYouTubeEmbedOk(cand, sig);
        if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
        if (ok) {
          state.activeDetailState.trailerIds = pool;
          state.activeDetailState.trailerIdx = 0;
          await mountInlineTrailerFrame(pool, 0);
          return;
        }
        pool.shift();
        if (!pool.length && (item._trailerGatherPromise || !item._allTrailerSourcesChecked)) {
          await gatherAllTrailerSources(pool, addPoolId, sig);
          if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
          (Array.isArray(item.trailerIds) ? item.trailerIds : []).forEach(addPoolId);
        }
      }
      state.activeDetailState.trailerIds = [];
      state.activeDetailState.trailerIdx = 0;
      renderYouTubeFallbackCard();
    };
    const mountInlineTrailerFrame = async (idsList, idx = 0) => {
      if (!trSlot) return;
      if (typeof activeTrailerTeardown === "function") { try { activeTrailerTeardown(); } catch {} activeTrailerTeardown = null; }
      const sig = state.detailController?.signal || null;
      const list = (Array.isArray(idsList) ? idsList : []).filter(x => x && !badTrailerIds.has(x));
      if (!list.length) {
        renderYouTubeFallbackCard();
        return;
      }
      const curIdx = idx % list.length;
      const ytId = list[curIdx];
      const oembedOk = await checkYouTubeEmbedOk(ytId, sig);
      if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
      if (!oembedOk) {
        await tryAdvanceFromBlockedTrailer(ytId, list);
        return;
      }
      const originParam = /^https?:$/.test(location.protocol) ? `&origin=${encodeURIComponent(location.origin)}` : "";
      const embedSrc = `https://www.youtube.com/embed/${encodeURIComponent(ytId)}?autoplay=1&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1${originParam}`;
      state.activeDetailState.trailerIds = list;
      state.activeDetailState.trailerIdx = curIdx;
      trSlot.innerHTML = `<div class="mr-trailer-card"><div class="mr-trailer-bar">${buildTrailerBarInnerHTML(curIdx, list.length)}</div><div class="mr-trailer-stage"><iframe data-mr-tr-iframe src="${esc(embedSrc)}" title="${esc(item.title)} Trailer" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><div class="mr-trailer-cover" data-mr-tr-cover><span class="mr-spin" style="width:13px;height:13px;flex-basis:13px;"></span><span>Checking trailer...</span></div></div></div>`;
      bindTrailerBarEvents(trSlot);

      const iframeEl = trSlot.querySelector("[data-mr-tr-iframe]");
      const coverEl = trSlot.querySelector("[data-mr-tr-cover]");
      let settledFrame = false;
      let playableConfirmed = false;
      let autoAdvanced = false;
      let gotYtMsg = false;
      let pingTimer = 0;
      let fallbackTimer = 0;
      const msgChanId = `mrtr_${++state.searchId}_${Math.random().toString(36).slice(2, 6)}`;

      const cleanupGuard = () => {
        clearTimeout(pingTimer);
        clearTimeout(fallbackTimer);
        window.removeEventListener("message", onYtMessage);
      };
      activeTrailerTeardown = cleanupGuard;

      const postYtCmd = (func, args = "") => {
        try {
          iframeEl?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
        } catch {}
      };
      const revealPlayable = (markConfirmed = true) => {
        if (markConfirmed) playableConfirmed = true;
        if (settledFrame) return;
        settledFrame = true;
        clearTimeout(pingTimer);
        clearTimeout(fallbackTimer);
        coverEl?.remove();
      };
      const rejectAndSwitch = () => {
        if (autoAdvanced) return;
        autoAdvanced = true;
        settledFrame = true;
        cleanupGuard();
        if (activeTrailerTeardown === cleanupGuard) activeTrailerTeardown = null;
        tryAdvanceFromBlockedTrailer(ytId, list);
      };
      const triggerAutoNextTrailer = () => {
        if (!state.trailerAutoNext || autoAdvanced || !state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
        const liveList = (state.activeDetailState.trailerIds || []).filter(x => x && !badTrailerIds.has(x));
        if (liveList.length <= 1) return;
        autoAdvanced = true;
        cleanupGuard();
        if (activeTrailerTeardown === cleanupGuard) activeTrailerTeardown = null;
        const curPos = liveList.indexOf(ytId);
        const nextIdx = (curPos >= 0 ? curPos + 1 : 1) % liveList.length;
        state.activeDetailState.trailerIdx = nextIdx;
        mountInlineTrailerFrame(liveList, nextIdx);
      };
      const onYtMessage = (ev) => {
        if (autoAdvanced || !iframeEl?.isConnected) return;
        const orig = String(ev.origin || "");
        const fromYt = orig.includes("youtube.com") || orig.includes("youtube-nocookie.com") || (iframeEl.contentWindow && ev.source === iframeEl.contentWindow);
        if (!fromYt) return;
        let payload = ev.data;
        if (typeof payload === "string") {
          try { payload = JSON.parse(payload); } catch { return; }
        }
        if (!payload || typeof payload !== "object") return;
        gotYtMsg = true;
        if (payload.event === "onError") {
          rejectAndSwitch();
          return;
        }
        if (payload.event === "onReady") {
          postYtCmd("playVideo", "");
        }
        if (payload.event === "onStateChange") {
          const stEv = Number(payload.info);
          if (stEv === 1 || stEv === 2 || stEv === 3) {
            revealPlayable(true);
            return;
          }
          if (stEv === 0 && playableConfirmed) {
            triggerAutoNextTrailer();
            return;
          }
        }
        const info = payload.info;
        if (info && typeof info === "object") {
          if (info.videoData?.errorCode && !playableConfirmed) {
            rejectAndSwitch();
            return;
          }
          const hasSt = Object.prototype.hasOwnProperty.call(info, "playerState") && info.playerState != null;
          const st = hasSt ? Number(info.playerState) : NaN;
          const dur = Number(info.duration || 0);
          if (st === 1 || st === 2 || st === 3 || dur > 0) {
            revealPlayable(true);
          }
          if (st === 0 && playableConfirmed) {
            triggerAutoNextTrailer();
          }
        }
      };
      window.addEventListener("message", onYtMessage);

      const sendListening = () => {
        try {
          iframeEl?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: msgChanId }), "*");
          postYtCmd("addEventListener", ["onStateChange"]);
          postYtCmd("addEventListener", ["onError"]);
          postYtCmd("playVideo", "");
        } catch {}
      };
      if (iframeEl) {
        iframeEl.addEventListener("load", () => {
          sendListening();
          pingTimer = setTimeout(sendListening, 260);
          clearTimeout(fallbackTimer);
          fallbackTimer = setTimeout(() => {
            if (settledFrame) return;
            if (!gotYtMsg) {
              // No postMessage API telemetry available in this browser: reveal only because oEmbed already passed
              revealPlayable(false);
            } else {
              // YouTube initialized JS API without playable state or duration (likely region/age/embed block)
              rejectAndSwitch();
            }
          }, 2600);
        }, { once: true });
      }
      fallbackTimer = setTimeout(() => {
        if (settledFrame) return;
        if (!gotYtMsg) revealPlayable(false);
        else rejectAndSwitch();
      }, 4200);
    };
    if (keepTrailerNode && trSlot) {
      trSlot.appendChild(keepTrailerNode);
      bindTrailerBarEvents(trSlot);
    }
    if (trBtn) trBtn.onclick = async () => {
      if (state.activeDetailState.trailerOpen) { closeInlineTrailer(); return; }
      state.activeDetailState.trailerOpen = true;
      syncTrailerBtn(true);
      const idPool = [];
      const addId = (raw) => {
        const x = extractYouTubeId(raw);
        if (x && !badTrailerIds.has(x) && !idPool.includes(x)) idPool.push(x);
      };
      const verifiedTitle = applyTitleCertificateFallback(item);
      if (verifiedTitle?.trailer) { verifiedTrailerIds.add(verifiedTitle.trailer); badTrailerIds.delete(verifiedTitle.trailer); addId(verifiedTitle.trailer); }
      // Verified official trailer for the Indian Dice Media series.
      if (item.imdbId === "tt16975352" || (normStr(item.title) === "crushed" && Number(item.year) === 2022 && (item.type === "series" || item.type === "episode"))) { verifiedTrailerIds.add("qUCr1EfmlF0"); badTrailerIds.delete("qUCr1EfmlF0"); addId("qUCr1EfmlF0"); }
      addId(item.olaTrailerYtId);
      addId(item.trailerYtId);
      addId(item.trailerUrl);
      (Array.isArray(item.trailerIds) ? item.trailerIds : []).forEach(addId);
      const sig = state.detailController?.signal || null;
      if (idPool.length) {
        renderCheckingTrailerBar();
        const firstOk = await checkYouTubeEmbedOk(idPool[0], sig);
        if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
        if (firstOk) {
          const initialPlayingId = idPool[0];
          state.activeDetailState.trailerIds = idPool;
          state.activeDetailState.trailerIdx = 0;
          mountInlineTrailerFrame(idPool, 0);
          if (!item._allTrailerSourcesChecked) {
            gatherAllTrailerSources(idPool, addId, sig).then(() => {
              if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
              const merged = [...new Set([...(state.activeDetailState.trailerIds || []), ...idPool])].filter(x => x && !badTrailerIds.has(x));
              state.activeDetailState.trailerIds = merged;
              const playingFr = trSlot?.querySelector("[data-mr-tr-iframe]")?.getAttribute("src") || "";
              const curPlayingMatch = playingFr.match(/\/embed\/([A-Za-z0-9_-]{11})/);
              syncTrailerBarInPlace(curPlayingMatch ? curPlayingMatch[1] : initialPlayingId);
            }).catch(() => {});
          }
          return;
        }
        idPool.shift();
      }
      renderCheckingTrailerBar();
      await gatherAllTrailerSources(idPool, addId, sig);
      if (!state.activeDetailState.trailerOpen || state.activeDetailItem?.uid !== item.uid) return;
      state.activeDetailState.trailerIds = idPool;
      state.activeDetailState.trailerIdx = 0;
      await mountInlineTrailerFrame(idPool, 0);
    };

    body.onclick = (ev) => { handleSheetMediaClick(ev); };

    body.querySelector("[data-mr-det-req]").onclick = async (e) => {
      if (isBulkSeriesItem(item) || !getUserReqForUid(item.uid)) {
        const curUnrel = getUnreleasedInfo(item);
        if (curUnrel.blocked) {
          showToast(curUnrel.msg, 4600);
          return;
        }
      }
      if (isBulkSeriesItem(item)) {
        const curGate = getAgeGateInfo(item);
        if (curGate.state === "locked") {
          showToast(curGate.text || getAgeGateInfo(item).text);
          return;
        }
        const qNow = !isAdminNow() ? getClientQuotaSnapshot() : null;
        if (qNow?.blockedBy) {
          showToast(formatQuotaBlockedMsg(qNow), 5200);
          return;
        }
        const epSec = body.querySelector("[data-mr-ep-section]");
        if (epSec) {
          epSec.scrollIntoView({ behavior: "smooth", block: "start" });
          epSec.classList.add("is-ep-pick-flash");
          window.setTimeout(() => epSec.classList.remove("is-ep-pick-flash"), 1400);
        }
        showToast("📺 Poora season request nahi hoga — neeche se 1 episode select karein (1 ep = 1 credit).", 4200);
        return;
      }
      const curExisting = getUserReqForUid(item.uid);
      const curGate = curExisting ? { state: "allowed", text: "" } : getAgeGateInfo(item);
      if (!curExisting && curGate.state === "locked") {
        showToast(curGate.text || getAgeGateInfo(item).text);
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      if (curExisting) await deleteMovieRequest(curExisting, false, btn);
      else await submitMovieRequest(item, "", { anchorEl: btn });
      btn.disabled = false;
      patchDetailAgeUI(state.activeDetailItem, body, Boolean(state.activeDetailItem?._ageRetrying));
    };

    const manSInp = body.querySelector("[data-mr-manual-s]");
    const manEInp = body.querySelector("[data-mr-manual-e]");
    const manBtn = body.querySelector("[data-mr-manual-ep-req]");
    if (manBtn && manSInp && manEInp) {
      const syncManualLbl = () => {
        const s = Math.max(1, Math.min(100, parseInt(manSInp.value || "1", 10) || 1));
        const ep = Math.max(1, Math.min(2000, parseInt(manEInp.value || "1", 10) || 1));
        manBtn.textContent = `+ Request S${String(s).padStart(2, "0")}E${String(ep).padStart(2, "0")} (1 Credit)`;
      };
      manSInp.addEventListener("input", syncManualLbl);
      manEInp.addEventListener("input", syncManualLbl);
      syncManualLbl();
      manBtn.onclick = async () => {
        const showUnrel = getUnreleasedInfo(item);
        if (showUnrel.blocked) {
          showToast(showUnrel.msg, 4600);
          return;
        }
        const s = Math.max(1, Math.min(100, parseInt(manSInp.value || "1", 10) || 1));
        const ep = Math.max(1, Math.min(2000, parseInt(manEInp.value || "1", 10) || 1));
        const code = `S${String(s).padStart(2, "0")}E${String(ep).padStart(2, "0")}`;
        const matchedEp = Array.isArray(item._episodes)
          ? item._episodes.find(x => Number(x?.season) === s && Number(x?.number) === ep)
          : null;
        if (!matchedEp && Array.isArray(item._episodes) && item._episodes.length > 0) {
          const seasonEps = item._episodes.filter(x => Number(x?.season) === s);
          const hasSeasonAired = seasonEps.some(x => x?.airdate && !isUpcomingDate(x.airdate));
          const hasSeasonFuture = seasonEps.some(x => !x?.airdate || isUpcomingDate(x.airdate));
          if (seasonEps.length > 0 && !hasSeasonAired && hasSeasonFuture) {
            showToast(`⏳ Season ${s} abhi release nahi hua hai. Release hone ke baad hi episode request kar sakte hain.`, 4600);
            return;
          }
        }
        const epUid = `ep_${item.imdbId || item.tvmazeId || normStr(item.title)}_${code}`;
        const epItem = {
          uid: epUid,
          title: matchedEp?.name ? `${item.title} ${code} · ${matchedEp.name}` : `${item.title} ${code}`,
          parentShow: item.title,
          parentType: item.type === "anime" ? "anime" : "series",
          parentPoster: cleanImgUrl(item.poster) || "",
          parentYear: item.year || null,
          parentStatus: item.status || "",
          parentStatusKey: item.statusObj?.key || "",
          airDate: matchedEp?.airdate || matchedEp?.airDate || "",
          year: item.year || null,
          type: "episode",
          seasonNum: s,
          episodeNum: ep,
          seasonsCount: item.seasonsCount || null,
          episodesCount: item.episodesCount || null,
          languages: item.languages || [],
          originalLanguage: item.originalLanguage || item.original_language || "",
          parentRating: item.rating || null, parentRatingSource: item.ratingSource || "", parentRatings: item.ratings || [],
          genres: item.genres || [],
          cast: item.cast || [],
          directors: item.directors || [],
          writers: item.writers || [],
          castDetailed: item.castDetailed || [],
          plot: item.plot || "",
          imdbId: item.imdbId,
          tvmazeId: item.tvmazeId,
          poster: matchedEp?.image?.medium || "",
          parentPoster: item.poster || "",
          rating: matchedEp?.rating?.average || null,
          ratingSource: matchedEp?.rating?.source || null,
          age: cleanAge || item.age,
          trailerUrl: item.trailerUrl || ""
        };
        manBtn.disabled = true;
        await submitMovieRequest(epItem, "", { anchorEl: manBtn });
        manBtn.disabled = false;
      };
    }
    const buildTitleWithYearCopy = (it) => {
      const rawTitle = String(it?.title || "").trim();
      if (!rawTitle) return "";
      const relYear = it?.year ? String(it.year) : (String(it?.releaseInfo || "").match(/\b(19\d\d|20\d\d)\b/)?.[1] || "");
      if (!relYear) return rawTitle;
      const escY = relYear.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\(\\s*${escY}\\s*(?:[–-]\\s*(?:\\d{4})?)?\\)\\s*$`).test(rawTitle)) return rawTitle;
      return `${rawTitle} (${relYear})`;
    };
    const titleCopyEl = body.querySelector("[data-mr-copy-title]");
    if (titleCopyEl) {
      const handleTitleCopy = () => {
        const formatted = buildTitleWithYearCopy(item);
        if (formatted) copyText(formatted, `Copied: ${formatted}`);
      };
      titleCopyEl.onclick = handleTitleCopy;
      titleCopyEl.onkeydown = (ev) => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); handleTitleCopy(); }
      };
    }
    const cp = body.querySelector("[data-mr-det-copy]"); if (cp) cp.onclick = () => copyText(item.imdbId, `Copied ${item.imdbId}`);
    const plotBoxEl = body.querySelector("[data-mr-plot-text]");
    if (plotBoxEl && longPlot) {
      plotBoxEl.onclick = (ev) => {
        if (!ev.target.closest("[data-mr-plot-toggle]") && window.getSelection?.()?.toString()) return;
        state.activeDetailState.plotExpanded = !state.activeDetailState.plotExpanded;
        plotBoxEl.innerHTML = formatStorylineInlineHTML(item.plot, state.activeDetailState.plotExpanded);
      };
      plotBoxEl.onkeydown = (ev) => {
        if ((ev.key === "Enter" || ev.key === " ") && ev.target.closest("[data-mr-plot-toggle]")) {
          ev.preventDefault();
          state.activeDetailState.plotExpanded = !state.activeDetailState.plotExpanded;
          plotBoxEl.innerHTML = formatStorylineInlineHTML(item.plot, state.activeDetailState.plotExpanded);
        }
      };
    }

    const launchPersonSearch = (name) => {
      const pName = String(name || "").trim();
      if (!pName) return;
      const detSh = document.getElementById("movie-detail-sheet");
      const fromDet = Boolean(detSh && !detSh.classList.contains("hidden"));
      openHomeSearch({ prefill: pName, autoSearch: true, returnTo: fromDet ? "detail" : null });
    };
    body.querySelectorAll("[data-mr-person]").forEach(el => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        launchPersonSearch(el.dataset.mrPerson);
      };
      if (el.tagName !== "BUTTON") {
        el.onkeydown = (ev) => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); launchPersonSearch(el.dataset.mrPerson); }
        };
      }
    });

    if (seasonMap) {
      const seasonTabsEl = body.querySelector("[data-mr-season-tabs]");
      const epMetaEl = body.querySelector("[data-mr-ep-meta]");
      const epFilter = body.querySelector("[data-mr-ep-filter]");
      const epSort = body.querySelector("[data-mr-ep-sort]");
      const epList = body.querySelector("[data-mr-ep-list]");

      const refreshEpisodesViewOnly = () => {
        seasonMap = buildSeasonMap(state.activeDetailItem) || seasonMap;
        const activeS = state.activeDetailState.season;
        if (seasonTabsEl) seasonTabsEl.innerHTML = renderSeasonTabsHTML(seasonMap, activeS);
        const sCount = seasonMap ? seasonMap.size : (state.activeDetailItem.seasonsCount || 0);
        const eCount = Array.isArray(state.activeDetailItem._episodes) ? state.activeDetailItem._episodes.length : (state.activeDetailItem.episodesCount || 0);
        if (epMetaEl) epMetaEl.textContent = `${sCount}S · ${eCount} Eps`;
        const scoreEp = body.querySelector("[data-mr-score-ep]");
        if (scoreEp && (sCount || eCount)) scoreEp.textContent = `${sCount ? `${sCount}S` : ""}${sCount && eCount ? " · " : ""}${eCount ? `${eCount} Eps` : ""}`;
        if (epFilter) {
          epFilter.value = state.activeDetailState.epFilter || "";
          epFilter.placeholder = `Season ${activeS} episode search...`;
        }
        if (epList) {
          epList.innerHTML = renderEpisodeCardsHTML(state.activeDetailItem, seasonMap);
          scheduleDetailEpLayoutSync(body);
        }
      };

      if (seasonTabsEl) seasonTabsEl.onclick = async (e) => {
        const btn = e.target.closest("[data-mr-season]");
        if (!btn) return;
        const nextS = parseInt(btn.dataset.mrSeason, 10);
        if (!Number.isFinite(nextS)) return;
        state.activeDetailState.season = nextS;
        state.activeDetailState.epFilter = "";
        state.activeDetailState.epLimit = 30;
        if (epFilter) {
          epFilter.value = "";
          epFilter.placeholder = `Season ${nextS} episode search...`;
        }
        seasonTabsEl.querySelectorAll("[data-mr-season]").forEach(t => t.classList.toggle("active", parseInt(t.dataset.mrSeason, 10) === nextS));
        const sCacheK = `${item.imdbId || ("tmdb_" + (item.tmdbId || ""))}_lsn_${nextS}`;
        if ((item.imdbId || item.tmdbId) && !seasonImdbCache.has(sCacheK)) {
          if (state.seasonController) state.seasonController.abort();
          state.seasonController = new AbortController();
          const sSig = state.seasonController.signal;
          if (epList) epList.innerHTML = `<div class="mr-center-box" style="padding:14px;"><span class="mr-spin"></span><div class="mr-center-desc">Season ${nextS} loading...</div></div>`;
          const sEps = await withCap(fetchIMDbSeasonEpisodes(item.imdbId, nextS, sSig, item.tmdbId), 4400) || [];
          if (sSig.aborted || state.activeDetailItem?.uid !== item.uid) return;
          if (sEps.length) {
            state.activeDetailItem._episodes = mergeEpisodes(state.activeDetailItem._episodes, sEps);
            const mergedSch = classifyEpisodeScheme(state.activeDetailItem._episodes);
            if (mergedSch.count >= 2 && mergedSch.kind !== "year") {
              state.activeDetailItem.seasonsCount = mergedSch.seasons;
              state.activeDetailItem.episodesCount = mergedSch.count;
            }
            const orig = state.currentResults.find(x => x.uid === item.uid); if (orig) orig._episodes = state.activeDetailItem._episodes;
          }
        }
        refreshEpisodesViewOnly();
      };
      if (epFilter && epList) epFilter.oninput = (e) => {
        state.activeDetailState.epFilter = e.target.value;
        state.activeDetailState.epLimit = 30;
        epList.innerHTML = renderEpisodeCardsHTML(state.activeDetailItem, seasonMap);
        scheduleDetailEpLayoutSync(body);
      };
      if (epSort && epList) epSort.onclick = () => {
        state.activeDetailState.epSort = state.activeDetailState.epSort === "asc" ? "desc" : (state.activeDetailState.epSort === "desc" ? "rating" : "asc");
        state.activeDetailState.epLimit = 30;
        epSort.textContent = `Sort: ${state.activeDetailState.epSort === "asc" ? "1→N" : (state.activeDetailState.epSort === "desc" ? "N→1" : "★ Top")}`;
        epList.innerHTML = renderEpisodeCardsHTML(state.activeDetailItem, seasonMap);
        scheduleDetailEpLayoutSync(body);
      };
      if (epList && !epList.dataset.mrCvBound) {
        epList.dataset.mrCvBound = "1";
        epList.addEventListener("contentvisibilityautostatechange", ev => {
          if (ev.skipped) return;
          const cardEl = ev.target?.closest?.("[data-mr-ep-card]");
          if (cardEl) syncDetailEpLayouts(cardEl);
        });
      }
      if (epList) epList.onclick = async (e) => {
        if (handleSheetMediaClick(e)) return;
        if (e.target.closest("[data-mr-ep-more]")) {
          state.activeDetailState.epLimit = Number(state.activeDetailState.epLimit || 30) + 30;
          epList.innerHTML = renderEpisodeCardsHTML(state.activeDetailItem, seasonMap);
          scheduleDetailEpLayoutSync(body);
          return;
        }
        const rb = e.target.closest("[data-mr-ep-req]");
        if (rb) {
          e.stopPropagation();
          const epUid = rb.dataset.mrEpReq;
          const ex = getUserReqForUid(epUid);
          if (ex) {
            await deleteMovieRequest(ex, false, rb);
          } else {
            const epItem = {
              uid: epUid, title: rb.dataset.epName, parentShow: item.title, parentType: item.type === "anime" ? "anime" : "series",
              parentPoster: cleanImgUrl(item.poster) || "",
              parentYear: item.year || null,
              year: rb.dataset.epAir ? parseInt(rb.dataset.epAir.slice(0, 4), 10) : item.year,
              airDate: rb.dataset.epAir || "", type: "episode", parentStatusKey: item.statusObj?.key || "", parentStatus: item.status || "",
              seasonNum: parseInt(rb.dataset.epS, 10), episodeNum: parseInt(rb.dataset.epN, 10),
              seasonsCount: item.seasonsCount || null, episodesCount: item.episodesCount || null,
              languages: item.languages || [], originalLanguage: item.originalLanguage || item.original_language || "",
              parentRating: item.rating || null, parentRatingSource: item.ratingSource || "",
              genres: item.genres || [],
              cast: item.cast || [], directors: item.directors || [], writers: item.writers || [],
              castDetailed: item.castDetailed || [],
              plot: rb.dataset.epPlot || item.plot || "",
              parentPlot: String(item.plot || "").slice(0, 2400),
              imdbId: item.imdbId, tvmazeId: item.tvmazeId, poster: rb.dataset.epImg || item.poster,
              backdrop: cleanImgUrl(heroSlides[0] || item.backdrop || "") || "",
              backdrops: heroSlides.slice(0, 6),
              tagline: String(item.tagline || "").trim().slice(0, 220),
              ratingVotes: item.ratingVotes || null,
              trailerUrl: item.trailerUrl || "",
              rating: rb.dataset.epRate ? Number(rb.dataset.epRate) : null,
              ratingSource: rb.dataset.epRate ? (rb.dataset.epRsrc || "") : null,
              age: cleanAge || item.age, runtime: rb.dataset.epRt || ""
            };
            await submitMovieRequest(epItem, "", { anchorEl: rb });
          }
          const emAfter = resolveActionBtnMeta(epUid, item, { savedTxt: "Req'd", forceTxt: "Force", readyTxt: "↻ Req", defaultTxt: "+ Req", unreleasedItem: buildEpReleaseProbe(item, { name: rb.dataset.epName, airdate: rb.dataset.epAir }) });
          rb.classList.remove("saved", "force", "locked", "cooldown", "quota-locked");
          if (emAfter.cls) emAfter.cls.split(/\s+/).filter(Boolean).forEach(c => rb.classList.add(c));
          rb.innerHTML = emAfter.icon;
          rb.setAttribute("aria-label", emAfter.label || "Request");
          patchDetailAgeUI(state.activeDetailItem, body, Boolean(state.activeDetailItem?._ageRetrying));
          return;
        }
        const card = e.target.closest("[data-mr-ep-card]");
        if (card) {
          card.classList.toggle("expanded");
          const epFlow = card.querySelector(".mr-ep-flow");
          if (epFlow) applyOneFloatFlowBlock(epFlow, ".mr-ep-thumb", ".mr-ep-plot", 14);
        }
      };
    }
    body.scrollTop = prevScroll;
  }

  function hasOpenPortalLayer() {
    const det = document.getElementById("movie-detail-sheet");
    if (det && !det.classList.contains("hidden")) return true;
    const ov = document.getElementById("movie-portal-overlay");
    return Boolean(ov && !ov.classList.contains("hidden"));
  }
  function handlePortalBack() {
    const det = document.getElementById("movie-detail-sheet");
    if (det && !det.classList.contains("hidden")) {
      if (detailHistoryStack.length) {
        const prevItem = detailHistoryStack.pop();
        if (prevItem) { openDetailSheet(prevItem, false, { fromBack: true }); return true; }
      }
      closeDetailSheet();
      return true;
    }
    const ov = document.getElementById("movie-portal-overlay");
    if (ov && !ov.classList.contains("hidden")) {
      handlePortalOverlayDismiss();
      return true;
    }
    return closeSubjectSearch();
  }

  // ---------- Escape Key Handler ----------
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    handlePortalBack();
  });

  function openShowByImdbId(imdbId, opts = {}) {
    const cleanId = String(imdbId || "").trim().toLowerCase();
    if (!/^tt\d{6,10}$/.test(cleanId)) return;
    const isSeries = Boolean(opts.seasonNum || opts.episodeNum);
    const seed = {
      uid: `imdb_${cleanId}`,
      imdbId: cleanId,
      title: String(opts.titleHint || cleanId.toUpperCase()).trim(),
      type: isSeries ? "series" : null,
      typeUncertain: !isSeries,
      matchedSeasonNum: opts.seasonNum ? Number(opts.seasonNum) : null,
      highlightSeasonNum: opts.seasonNum ? Number(opts.seasonNum) : null,
      highlightEpisodeNum: opts.episodeNum ? Number(opts.episodeNum) : null
    };
    closePortalOverlay();
    openDetailSheet(seed, true, { scrollToEpisodes: Boolean(opts.seasonNum || opts.episodeNum) });
  }

  window.MoviePortal = {
    __ready: true,
    openSearch: () => openHomeSearch(),
    openRequests: () => openRequestsView(),
    openShowById: (imdbId, opts) => openShowByImdbId(imdbId, opts),
    closeSearch: () => closeSubjectSearch(),
    closeAll: () => { closeDetailSheet(); closePortalOverlay(); closeSubjectSearch(); },
    hasOpenLayer: hasOpenPortalLayer,
    handleBack: handlePortalBack,
    syncFromCloud: () => syncRequestsFromCloud()
  };
  window.closeMovieSearchMode = closeSubjectSearch;
})();

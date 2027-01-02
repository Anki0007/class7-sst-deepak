const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const ACTIVITY_TTL_SECONDS = 48 * 60 * 60;
const NOTES_SESSION_STALE_MS = 2 * 60 * 1000;
const MOVIE_REQ_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MOVIE_REQ_MAX_GLOBAL = 500;
const MOVIE_REQ_MAX_PER_USER = 35;
const MOVIE_REQ_QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;
const MOVIE_REQ_DISAPPROVE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const MOVIE_REQ_MAX_PER_USER_24H = 5;
const MOVIE_REQ_MAX_PER_DEVICE_24H = 3;
const IST_OFFSET_MS = 330 * 60 * 1000;
function getIstDayBounds(nowMs) {
  const dayIndex = Math.floor((Number(nowMs || 0) + IST_OFFSET_MS) / 86400000);
  const dayStartMs = dayIndex * 86400000 - IST_OFFSET_MS;
  return { dayIndex, dayStartMs, nextResetAt: dayStartMs + 86400000 };
}
const MOVIE_NOTIF_MAX_GLOBAL = 180;
const MOVIE_REQ_STATUSES = new Set(["pending", "approved", "disapproved"]);
const MOVIE_SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTqsWVwkzMK3Q3rgy9o-VKdgiM2kLS4M2Mci5eqkJhDc7zS7P7bYxTXN5Khra9axNMD59WkPvzjz1jC/pub?output=csv";
let _movieSheetIndexCache = { ts: 0, data: null };

function parseWorkerCsvRows(csvText) {
  const rows = [];
  let row = [], val = "", inQuotes = false;
  const s = String(csvText || "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i], nxt = s[i + 1];
    if (inQuotes) {
      if (ch === '"' && nxt === '"') { val += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else val += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { row.push(val); val = ""; }
      else if (ch === "\r") { /* skip */ }
      else if (ch === "\n") { row.push(val); rows.push(row); row = []; val = ""; }
      else val += ch;
    }
  }
  if (val.length > 0 || row.length > 0) { row.push(val); rows.push(row); }
  return rows;
}
function parseSheetRowMovieTargets(colA) {
  const lines = String(colA || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const raw of lines) {
    const idM = raw.match(/\b(tt\d{6,10})\b/i);
    if (!idM) continue;
    const imdbId = idM[1].toLowerCase();
    const epM = raw.match(/\b(?:s|season)\s*0*(\d{1,3})\s*[._:\-\s]*\s*(?:e|ep|episode)\s*0*(\d{1,4})\b/i);
    if (epM) { out.push({ imdbId, seasonNum: parseInt(epM[1], 10), episodeNum: parseInt(epM[2], 10) }); continue; }
    const sOnlyM = raw.match(/\b(?:s|season)\s*0*(\d{1,3})\b/i);
    if (sOnlyM) { out.push({ imdbId, seasonNum: parseInt(sOnlyM[1], 10), episodeNum: null }); continue; }
    out.push({ imdbId, seasonNum: null, episodeNum: null });
  }
  return out;
}
function parseSheetRowMovieTarget(colA) {
  return parseSheetRowMovieTargets(colA)[0] || null;
}
function parseWorkerExpiryMs(colL) {
  const t = String(colL || "").trim();
  if (!t || /lifetime|forever|permanent|never/i.test(t)) return null;
  const ddmmyyyy = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (ddmmyyyy) {
    const dt = new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1]), ddmmyyyy[4] ? Number(ddmmyyyy[4]) : 23, ddmmyyyy[5] ? Number(ddmmyyyy[5]) : 59, 59);
    const ms = dt.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(t);
  return Number.isFinite(parsed) ? parsed : null;
}
async function getMovieSheetLinksIndex(env) {
  if (env?.DISABLE_SHEET_AUTO_APPROVE === "1") return null;
  const now = Date.now();
  if (_movieSheetIndexCache.data && now - _movieSheetIndexCache.ts < 60 * 1000) {
    return _movieSheetIndexCache.data;
  }
  try {
    const res = await fetch(MOVIE_SHEET_CSV_URL, { signal: AbortSignal.timeout(1800) });
    if (!res.ok) return _movieSheetIndexCache.data || null;
    const csv = await res.text();
    const rows = parseWorkerCsvRows(csv).slice(1);
    const byMovieKey = {}, byEpKey = {}, bySeasonKey = {};
    for (const r of rows) {
      if (!r || !r.length) continue;
      const targets = parseSheetRowMovieTargets(r[0]);
      if (!targets.length) continue;
      const linksRaw = String(r[6] || "").trim();
      if (!linksRaw || !/https?:\/\/|drive\.google\.com|\/d\/[A-Za-z0-9_-]{10,}/i.test(linksRaw)) continue;
      const expMs = parseWorkerExpiryMs(r[11]);
      if (expMs !== null && expMs < now) continue;
      const colGLines = String(r[6] || "").replace(/,\s*\r?\n\s*/g, ", ").replace(/\r?\n\s*,\s*/g, ", ").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      for (let ti = 0; ti < targets.length; ti++) {
        const tgt = targets[ti];
        const lineLink = targets.length > 1 ? (colGLines[ti] || "") : linksRaw;
        if (targets.length > 1 && colGLines.length > 1 && (!lineLink || !/https?:\/\/|drive\.google\.com|\/d\/[A-Za-z0-9_-]{10,}/i.test(lineLink))) continue;
        if (tgt.seasonNum && tgt.episodeNum) byEpKey[`${tgt.imdbId}:${tgt.seasonNum}:${tgt.episodeNum}`] = true;
        else if (tgt.seasonNum) bySeasonKey[`${tgt.imdbId}:${tgt.seasonNum}`] = true;
        else byMovieKey[tgt.imdbId] = true;
      }
    }
    const idx = { byMovieKey, byEpKey, bySeasonKey };
    _movieSheetIndexCache = { ts: now, data: idx };
    return idx;
  } catch {
    return _movieSheetIndexCache.data || null;
  }
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value || ""));
  const buf = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function normalizeDeviceId(value) {
  const clean = cleanMovieReqText(value, 80).replace(/[^A-Za-z0-9_-]/g, "");
  return clean.length >= 12 ? clean : "";
}
function normalizeDeviceFp(value) {
  const clean = cleanMovieReqText(value, 128).replace(/[^a-f0-9]/gi, "").toLowerCase();
  return clean.length >= 16 ? clean : "";
}
function normalizeDeviceShape(value) {
  const clean = cleanMovieReqText(value, 80).replace(/[^A-Za-z0-9x|._\/:-]/g, "");
  const m = clean.match(/^(\d{2,5}x\d{2,5}x\d+(?:\.\d+)?\|\d{1,3})/);
  return m ? m[1] : "";
}
function extractUaOsFamily(ua) {
  const s = String(ua || "");
  const androidM = s.match(/Android\s*(\d+(?:\.\d+)?)/i);
  if (androidM) return `android_${androidM[1].split(".")[0]}`;
  if (/iPhone|iPad|iPod/i.test(s)) return "ios";
  if (/Windows/i.test(s)) return "windows";
  if (/Macintosh|Mac OS X/i.test(s)) return "macos";
  if (/Linux/i.test(s)) return "linux";
  return "other";
}
function formatWaitHoursText(ms) {
  const totalSecs = Math.max(1, Math.ceil(Math.max(0, Number(ms || 0)) / 1000));
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  if (mins > 0 && secs > 0) return `${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m`;
  return `${secs}s`;
}
function normMediaTitle(value) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/['’`]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function cleanMovieReqText(value, maxLen = 200) {
  return String(value ?? "").normalize("NFKC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}
function decodeOlaText(s) {
  return decodeHtmlAttribute(
    String(s || "")
      .replace(/\\u0026/gi, "&").replace(/\\u0027/gi, "'").replace(/\\u0022/gi, '"')
      .replace(/\\u201[89]/gi, "'").replace(/\\u201[cd]/gi, '"')
      .replace(/\\'/g, "'").replace(/\\"/g, '"')
      .replace(/&nbsp;/gi, " ").replace(/&rsquo;|&lsquo;/gi, "'")
      .replace(/&rdquo;|&ldquo;/gi, '"').replace(/&mdash;/gi, "—")
      .replace(/&ndash;/gi, "–").replace(/&hellip;/gi, "...")
      .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
  ).replace(/\s+/g, " ").trim();
}
function cleanMovieReqUrl(value) {
  let raw = String(value ?? "").trim();
  if (!raw || raw.length > 1000) return "";
  if (/^\/\//.test(raw)) raw = "https:" + raw;
  else if (/^http:\/\/(?!(?:127\.0\.0\.1|localhost)(?:[:/]|$))/i.test(raw)) raw = raw.replace(/^http:\/\//i, "https://");
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}
function sanitizeMovieRequestPayload(raw, requester, isAdminUser) {
  if (!raw || typeof raw !== "object") return null;
  const title = cleanMovieReqText(raw.title, 180);
  const uid = cleanMovieReqText(raw.uid, 120).replace(/[^A-Za-z0-9_.:-]/g, "");
  if (!title || !uid || uid.length < 2) return null;
  const numOrNull = (v, min = 0, max = 1000000) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const intOrNull = (v, min = 0, max = 100000) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const arrStrings = (arr, maxItems = 8, maxLen = 48) => Array.isArray(arr)
    ? arr.slice(0, maxItems).map(x => cleanMovieReqText(x, maxLen)).filter(Boolean)
    : [];
  const ageObj = raw.age && typeof raw.age === "object" && cleanMovieReqText(raw.age.short, 32)
    ? {
        short: cleanMovieReqText(raw.age.short, 32),
        minAge: intOrNull(raw.age.minAge, 0, 21),
        tier: ["adult", "teen", "all"].includes(raw.age.tier) ? raw.age.tier : "teen",
        meaning: cleanMovieReqText(raw.age.meaning, 120),
        guide: cleanMovieReqText(raw.age.guide, 160)
      }
    : null;
  const statusObj = raw.statusObj && typeof raw.statusObj === "object" && cleanMovieReqText(raw.statusObj.label, 32)
    ? {
        key: cleanMovieReqText(raw.statusObj.key, 24),
        label: cleanMovieReqText(raw.statusObj.label, 32),
        cls: ["st-ongoing", "st-ended", "st-tbd", "st-released"].includes(raw.statusObj.cls) ? raw.statusObj.cls : "st-tbd"
      }
    : null;
  const imdbIdRaw = cleanMovieReqText(raw.imdbId, 20);
  const imdbId = /^tt\d{6,10}$/i.test(imdbIdRaw) ? imdbIdRaw.toLowerCase() : "";
  const reqIdRaw = cleanMovieReqText(raw.id, 64).replace(/[^A-Za-z0-9_-]/g, "");
  const id = /^mr_[A-Za-z0-9_-]{12,61}$/.test(reqIdRaw) ? reqIdRaw : ("mr_" + crypto.randomUUID().replaceAll("-", ""));
  const now = Date.now();
  return {
    id,
    uid,
    requester: cleanMovieReqText(requester, 120),
    requesterKey: nameKey(requester),
    isAdminRequester: Boolean(isAdminUser),
    title,
    parentShow: cleanMovieReqText(raw.parentShow, 140),
    parentType: ["series", "anime"].includes(String(raw.parentType || "").toLowerCase()) ? String(raw.parentType).toLowerCase() : "",
    type: ["movie", "series", "anime", "anime movie", "episode"].includes(String(raw.type || "").toLowerCase()) ? String(raw.type).toLowerCase() : "movie",
    year: intOrNull(raw.year, 1880, 2100),
    endYear: intOrNull(raw.endYear, 1880, 2100),
    releaseInfo: cleanMovieReqText(raw.releaseInfo, 32),
    seasonNum: intOrNull(raw.seasonNum, 1, 200),
    episodeNum: intOrNull(raw.episodeNum, 1, 5000),
    airDate: cleanMovieReqText(raw.airDate, 32),
    seasonsCount: intOrNull(raw.seasonsCount, 1, 200),
    episodesCount: intOrNull(raw.episodesCount, 1, 20000),
    imdbId,
    tvmazeId: intOrNull(raw.tvmazeId, 1, 99999999),
    tmdbId: intOrNull(raw.tmdbId, 1, 99999999),
    poster: cleanMovieReqUrl(raw.poster),
    parentPoster: cleanMovieReqUrl(raw.parentPoster),
    posters: Array.isArray(raw.posters) ? raw.posters.slice(0, 8).map(cleanMovieReqUrl).filter(Boolean) : [],
    backdrop: cleanMovieReqUrl(raw.backdrop),
    backdrops: Array.isArray(raw.backdrops) ? raw.backdrops.slice(0, 12).map(cleanMovieReqUrl).filter(Boolean) : [],
    parentYear: intOrNull(raw.parentYear, 1880, 2100),
    tagline: cleanMovieReqText(raw.tagline, 220),
    rating: numOrNull(raw.rating, 0.1, 10),
    ratingVotes: intOrNull(raw.ratingVotes, 1, 50000000),
    ratingSource: cleanMovieReqText(raw.ratingSource, 20),
    age: ageObj,
    matureConsent: raw.matureConsent === true,
    runtime: cleanMovieReqText(raw.runtime, 28),
    network: cleanMovieReqText(raw.network, 48),
    statusObj,
    genres: arrStrings(raw.genres, 4, 28),
    cast: arrStrings(raw.cast, 8, 48),
    directors: arrStrings(raw.directors, 3, 48),
    writers: arrStrings(raw.writers, 3, 48),
    castDetailed: Array.isArray(raw.castDetailed)
      ? raw.castDetailed.slice(0, 8).map(c => {
          const nm = cleanMovieReqText(c?.name, 48);
          if (!nm) return null;
          return { name: nm, role: cleanMovieReqText(c?.role, 48), photo: cleanMovieReqUrl(c?.photo) };
        }).filter(Boolean)
      : [],
    plot: cleanMovieReqText(raw.plot, 2400),
    parentPlot: cleanMovieReqText(raw.parentPlot, 2400),
    trailerUrl: cleanMovieReqUrl(raw.trailerUrl),
    userNote: cleanMovieReqText(raw.userNote, 300),
    status: "pending",
    adminMessage: "",
    reviewedAt: null,
    reviewedBy: "",
    createdAt: now,
    updatedAt: now,
    expiresAt: now + MOVIE_REQ_TTL_MS
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } });
}

async function getStreamCache(env, fileId) {
  if (!env.ADMIN_LOCK) return null;
  const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("stream-media-cache-v1"));
  const response = await stub.fetch("https://internal/stream-cache/get?fileId=" + encodeURIComponent(fileId));
  return response.ok ? response.json() : null;
}
async function putStreamCache(env, fileId, uid) {
  if (!env.ADMIN_LOCK) return false;
  const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("stream-media-cache-v1"));
  const response = await stub.fetch("https://internal/stream-cache/put", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileId, uid })
  });
  return response.ok;
}
function normalizeName(value) {
  return String(value || "").normalize("NFKC").trim().replace(/\s+/g, "");
}
function nameKey(value) { return normalizeName(value).toLowerCase(); }
function validStudentName(value) {
  const raw = String(value || "").normalize("NFKC").trim();
  return Boolean(normalizeName(raw)) && !/[\u0000-\u001f\u007f]/u.test(raw) && new TextEncoder().encode(raw).length <= 240;
}
function cleanMetadata(value, maxLength, field = "") {
  let text = String(value ?? "").normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (field === "topic") text = text.replace(/^(?:topic|topics)\s*[:：-]\s*/i, "").trim();
  if (field === "chapterNumber") text = text.replace(/^(?:chapter|ch)\s*/i, "").trim();
  if (field === "chapterName" && /^(?:chapter|ch)\s*(?:[_-]|n\/?a|none|null)?\s*$/i.test(text)) return "";
  const compact = text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (!compact || ["na", "none", "null", "undefined", "unknown", "notavailable", "notprovided", "notentered", "notset", "notopic", "nochapter", "topic", "chapter"].includes(compact)) return "";
  return text.slice(0, maxLength);
}
function metadataKey(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}
function cleanTopic(value, chapterName) {
  const topic = cleanMetadata(value, 2000, "topic");
  return topic && chapterName && metadataKey(topic) === metadataKey(chapterName) ? "" : topic;
}
function safeFilename(value) {
  return String(value || "File").replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 180) || "File";
}
function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const configured = env.ALLOWED_ORIGIN;
  const headers = {
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Student-Key, X-Device-Id, X-Device-Fp, X-Device-Shape, Range, If-Range",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range, Content-Disposition, Content-Type, ETag, X-Media-Size, X-Zip-Method",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  };
  if (configured && (!origin || origin === configured)) headers["Access-Control-Allow-Origin"] = configured;
  return { headers, allowed: !origin || (configured && origin === configured) };
}
function decodeHtmlAttribute(value) {
  return String(value || "").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}
function htmlAttribute(source, name) {
  const match = String(source || "").match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? decodeHtmlAttribute(match[1] ?? match[2] ?? match[3] ?? "") : "";
}
function driveConfirmationUrl(html, response, fileId) {
  const baseUrl = response.url || `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
  const isDriveDownloadUrl = target => ["drive.google.com", "drive.usercontent.google.com", "docs.google.com"].includes(target.hostname) && /\/(?:uc|download)(?:\/|$)/i.test(target.pathname);
  for (const [tag] of String(html || "").matchAll(/<a\b[^>]*>/gi)) {
    const href = htmlAttribute(tag, "href");
    if (!href) continue;
    try {
      const target = new URL(href, baseUrl);
      if (isDriveDownloadUrl(target) && (target.searchParams.has("confirm") || target.searchParams.has("uuid"))) return target;
    } catch {}
  }
  for (const [form] of String(html || "").matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)) {
    const openingTag = form.match(/^<form\b[^>]*>/i)?.[0] || "";
    const action = htmlAttribute(openingTag, "action");
    if (!action) continue;
    try {
      const target = new URL(action, baseUrl);
      if (!isDriveDownloadUrl(target)) continue;
      for (const [input] of form.matchAll(/<input\b[^>]*>/gi)) {
        const name = htmlAttribute(input, "name");
        if (name) target.searchParams.set(name, htmlAttribute(input, "value"));
      }
      if (!target.searchParams.has("id")) target.searchParams.set("id", fileId);
      if (!target.searchParams.has("export")) target.searchParams.set("export", "download");
      if (target.searchParams.has("confirm") || target.searchParams.has("uuid")) return target;
    } catch {}
  }
  const cookieToken = response.headers.get("set-cookie")?.match(/(?:^|,\s*)download_warning_[^=;,\s]+=([^;,\s]+)/i)?.[1];
  const htmlToken = String(html || "").match(/(?:[?&]|&amp;)confirm=([A-Za-z0-9_-]+)/i)?.[1];
  const token = cookieToken || htmlToken;
  if (token) {
    const target = new URL("https://drive.google.com/uc");
    target.searchParams.set("export", "download");
    target.searchParams.set("confirm", token);
    target.searchParams.set("id", fileId);
    return target;
  }
  return null;
}
function driveHtmlFailure(html) {
  const text = String(html || "").replace(/<[^>]*>/g, " ").replace(/&(?:#39|apos);/gi, "'").replace(/&amp;/gi, "&").replace(/\s+/g, " ").toLowerCase();
  if (/quota exceeded|too many users have viewed or downloaded this file|too many users have viewed this file/.test(text)) {
    return {
      status: 429,
      code: "DRIVE_TEMPORARY_LIMIT",
      error: "❌ Download failed! Trying the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️, Please Wait 🫸"
    };
  }
  if (/you need access|request access|sign in to continue|you do not have permission/.test(text)) {
    return { status: 403, code: "DRIVE_ACCESS_DENIED", error: "❌ Download failed! Trying the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️, Please Wait 🫸" };
  }
  return null;
}
function downloadFailurePage(data, status, headers, parentOrigin, attemptId = "") {
  const safeOrigin = String(parentOrigin || "");
  const message = "❌ Download failed! Trying the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️, Please Wait 🫸";
  const safeAttemptId = /^[A-Za-z0-9_-]{1,80}$/.test(String(attemptId)) ? String(attemptId) : "";
  const payload = JSON.stringify({ type: "ankits-cloud-download-error", version: 1, attemptId: safeAttemptId, message }).replace(/</g, "\\u003c");
  const targetOrigin = JSON.stringify(safeOrigin);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ankit's Cloud</title><style>body{margin:0;padding:18px;background:#080b12;color:#eef4ff;font:600 16px/1.5 system-ui,sans-serif;text-align:center}.row{display:flex;align-items:center;justify-content:center;gap:10px;margin:12vh auto;max-width:520px}.spin{width:17px;height:17px;flex:none;border:2px solid #22d3ee44;border-top-color:#67e8f9;border-radius:50%;animation:spin .75s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.spin{animation:none}}</style></head><body><div class="row"><span class="spin" aria-hidden="true"></span><p>${message}</p></div><script>if(parent!==self)parent.postMessage(${payload},${targetOrigin});</script></body></html>`;
  return new Response(html, { status, headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors ${safeOrigin}; base-uri 'none'` } });
}
function tokenFrom(request, url) {
  const auth = request.headers.get("Authorization") || "";
  const match = auth.match(/^Bearer\s+([A-Za-z0-9_-]{20,200})$/);
  if (match) return match[1];
  const queryToken = url.searchParams.get("token") || "";
  return /^[A-Za-z0-9_-]{20,200}$/.test(queryToken) ? queryToken : "";
}
function studentCredentialFrom(request) {
  const raw = String(request.headers.get("X-Student-Key") || "");
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch {}
  return decoded.normalize("NFKC").trim();
}
function hasStudentCredential(request, student) {
  const supplied = studentCredentialFrom(request);
  const expected = String(student || "").normalize("NFKC").trim();
  return Boolean(supplied && expected && supplied === expected);
}
async function readJson(request, limit = 128 * 1024) {
  const text = await request.text();
  if (text.length > limit) throw new Error("Request body too large");
  return JSON.parse(text);
}
async function isAdmin(request, url, env) {
  const token = tokenFrom(request, url);
  if (!token) return false;
  if (!env.ADMIN_LOCK) return false;
  const id = env.ADMIN_LOCK.idFromName("permanent-admin");
  const stub = env.ADMIN_LOCK.get(id);
  const response = await stub.fetch("https://admin-lock/check", { method: "POST", body: JSON.stringify({ token }) });
  return response.ok && (await response.json()).active === true;
}
// Only fetch known artwork CDNs. Redirects are rejected to prevent SSRF.
const ART_HOSTS = ["media-amazon.com","ssl-images-amazon.com","tmdb.org","metahub.space","tvmaze.com","mzstatic.com","myanimelist.net","jikan.moe","justwatch.com","plex.tv","fanart.tv","wikimedia.org","wikipedia.org","imgur.com","themoviedb.org","googleusercontent.com"];
function allowedArtwork(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      ART_HOSTS.some(h => u.hostname === h || u.hostname.endsWith("." + h));
  } catch { return false; }
}
function hiddenArtwork(cors) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420"><rect width="300" height="420" fill="#263244"/><text x="150" y="210" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="15">Image hidden</text></svg>';
  return new Response(svg, {headers:{...cors,"Content-Type":"image/svg+xml","Cache-Control":"public, max-age=120","X-Content-Type-Options":"nosniff"}});
}
async function moderateArtwork(raw, env, cors) {
  if (!allowedArtwork(raw) || !env.AI || env.IMAGE_MODERATION_ENABLED !== "true") return hiddenArtwork(cors);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request("https://artwork-cache.internal/v1/" + await sha256Hex(raw));
  if (cache) {
    const hit = await cache.match(key).catch(() => null);
    if (hit) return new Response(hit.body, {headers:{...Object.fromEntries(hit.headers), ...cors}});
  }
  try {
    const res = await fetch(raw, {redirect:"error", signal:AbortSignal.timeout(7000)});
    const type = (res.headers.get("content-type") || "").split(";")[0].toLowerCase();
    if (!res.ok || !["image/jpeg","image/png","image/webp"].includes(type) || Number(res.headers.get("content-length") || 0) > 2500000) return hiddenArtwork(cors);
    const reader = res.body.getReader(), chunks = [];
    let size = 0;
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2500000) { await reader.cancel(); return hiddenArtwork(cors); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
    const result = await env.AI.run("@cf/meta/llama-3.2-11b-vision-instruct", {
      image:Array.from(bytes), temperature:0, max_tokens:12,
      prompt:"Classify this artwork for a family-safe website. Reply only HIDE if it shows visible or partially exposed breasts, cleavage, nipples, genitals, intimate touching, kissing on the lips, sexual poses, or sexualized covering of breasts with hands. Reply SAFE only if none are present. If uncertain reply HIDE."
    });
    const answer = String(result?.response || "").trim().toUpperCase();
    if (!/^SAFE[.!]?$/.test(answer)) return hiddenArtwork(cors);
    const safe = new Response(bytes,{headers:{"Content-Type":type,"Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff"}});
    if (cache) await cache.put(key,safe.clone()).catch(() => {});
    return new Response(safe.body,{headers:{...Object.fromEntries(safe.headers),...cors}});
  } catch { return hiddenArtwork(cors); }
}
const HF_LOC_CACHE = new Map();
export default {
  async fetch(request, env, ctx) {
    const { headers: cors, allowed } = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!env.ALLOWED_ORIGIN) return json({ error: "Configure ALLOWED_ORIGIN to the exact website origin" }, 500, cors);
    if (!allowed) return json({ error: "Origin not allowed" }, 403, cors);

    const url = new URL(request.url);
    const action = url.searchParams.get("action");
    if (["student_activity", "student_session_check", "delete_student_events", "hide_student_events", "force_student_logout", "hide_student_name", "movie_request_create", "movie_request_review", "movie_request_delete", "movie_notif_clear"].includes(action) && request.method !== "GET" && request.headers.get("Origin") !== env.ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403, cors);
    const method = request.method;
    if (action === "moderate_artwork" && method === "GET") return moderateArtwork(url.searchParams.get("url") || "", env, cors);

    try {
      if (action === "verify_admin") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        const body = await readJson(request, 4096);
        if (!env.MASTER_PASSWORD || typeof body.pwd !== "string" || body.pwd !== env.MASTER_PASSWORD) {
          return json({ success: false, error: "Invalid credentials" }, 401, cors);
        }
        const token = crypto.randomUUID() + crypto.randomUUID().replaceAll("-", "");
        if (!env.ADMIN_LOCK) return json({ error: "ADMIN_LOCK Durable Object binding is required for permanent single-device login" }, 503, cors);
        const id = env.ADMIN_LOCK.idFromName("permanent-admin");
        const stub = env.ADMIN_LOCK.get(id);
        const response = await stub.fetch("https://admin-lock/login", { method: "POST", body: JSON.stringify({ token }) });
        if (!response.ok) return json({ error: "Could not establish admin session" }, 503, cors);
        return json({ success: true, token, mode: "permanent" }, 200, cors);
      }

      if (action === "check_admin_session") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        if (!(await isAdmin(request, url, env))) return json({ error: "Admin session was replaced or logged out" }, 401, cors);
        return json({ success: true, active: true }, 200, cors);
      }

      if (action === "admin_logout") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        const body = await readJson(request, 4096);
        const token = body.token || tokenFrom(request, url);
        if (!token) return json({ error: "Missing admin token" }, 401, cors);
        if (env.ADMIN_LOCK) {
          const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("permanent-admin"));
          const response = await stub.fetch("https://admin-lock/logout", { method: "POST", body: JSON.stringify({ token }) });
          if (!response.ok) return json({ error: "Admin session is no longer active" }, 401, cors);
        }
        return json({ success: true }, 200, cors);
      }

      if (action === "student_session_check") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        const body = await readJson(request, 4096);
        const student = String(body.student || "").trim();
        const loginAt = Number(body.loginAt || 0);
        if (!validStudentName(student) || !Number.isFinite(loginAt) || loginAt <= 0) return json({ error: "Invalid student session" }, 400, cors);
        if (!hasStudentCredential(request, student)) return json({ error: "Student credential is invalid" }, 401, cors);
        const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
        const check = await indexStub.fetch("https://student-activity/activity/session-check", { method: "POST", body: JSON.stringify({ student, loginAt }), headers: { "Content-Type": "application/json" } });
        if (!check.ok) return json({ error: "Could not check student session" }, 503, cors);
        return json(await check.json(), 200, cors);
      }

      if (action === "force_student_logout") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!(await isAdmin(request, url, env))) return json({ error: "Unauthorized" }, 401, cors);
        const body = await readJson(request, 4096);
        const timestamp = Date.now();
        if (body.all === true) {
          const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
          const response = await indexStub.fetch("https://student-activity/activity/force-all", { method: "POST", body: JSON.stringify({ timestamp }), headers: { "Content-Type": "application/json" } });
          if (!response.ok) return json({ error: "Could not force logout all students" }, 503, cors);
          return json({ success: true, all: true, timestamp }, 200, cors);
        }
        const student = String(body.student || "").trim();
        if (!validStudentName(student)) return json({ error: "Student name required" }, 400, cors);
        const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
        const response = await indexStub.fetch("https://student-activity/activity/force-logout", { method: "POST", body: JSON.stringify({ student, timestamp }), headers: { "Content-Type": "application/json" } });
        if (!response.ok) return json({ error: "Could not force logout this student" }, 503, cors);
        return json({ success: true, student, timestamp }, 200, cors);
      }

      if (action === "hide_student_name") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!(await isAdmin(request, url, env))) return json({ error: "Unauthorized" }, 401, cors);
        const body = await readJson(request, 4096);
        const student = String(body.student || "").trim();
        if (!validStudentName(student)) return json({ error: "Student name required" }, 400, cors);
        const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
        const response = await indexStub.fetch("https://student-activity/activity/hide-name", { method: "POST", body: JSON.stringify({ student }), headers: { "Content-Type": "application/json" } });
        return json(await response.json(), response.status, cors);
      }

      if (action === "delete_student_events") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!(await isAdmin(request, url, env))) return json({ error: "Unauthorized" }, 401, cors);
        const body = await readJson(request, 4096);
        const student = String(body.student || "").trim();
        const kind = body.kind == null ? "" : String(body.kind);
        const kinds = Array.isArray(body.kinds) ? [...new Set(body.kinds.map(String))] : (kind ? [kind] : []);
        const subject = String(body.subject || "").normalize("NFKC").trim();
        const buttonSource = ["GDocs_Link", "GDrive_Link"].includes(body.buttonSource) ? body.buttonSource : "";
        if (kinds.some(value => !["login", "homework_tap", "notes_session"].includes(value)) || (subject && subject.length > 180) || (body.buttonSource && !buttonSource)) return json({ error: "Invalid activity filter" }, 400, cors);
        if (body.all === true) {
          const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
          const indexResponse = await indexStub.fetch("https://student-activity/activity/students", { method: "GET" });
          if (!indexResponse.ok) return json({ error: "Could not load student list" }, 503, cors);
          const names = (await indexResponse.json()).students || [];
          const results = await Promise.all(names.map(async name => {
            const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName(`student-activity-ledger-v1:${nameKey(name)}`));
            const response = await stub.fetch("https://student-activity/activity/delete", { method: "POST", body: JSON.stringify({ all: true, kind, kinds, subject, buttonSource }), headers: { "Content-Type": "application/json" } });
            return response.ok ? Number((await response.json()).deleted || 0) : 0;
          }));
          return json({ success: true, deleted: results.reduce((sum, count) => sum + count, 0) }, 200, cors);
        }
        if (!validStudentName(student)) return json({ error: "Student name required" }, 400, cors);
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName(`student-activity-ledger-v1:${nameKey(student)}`));
        const response = await stub.fetch("https://student-activity/activity/delete", { method: "POST", body: JSON.stringify({ ...body, kind, kinds, subject, buttonSource }), headers: { "Content-Type": "application/json" } });
        return json(await response.json(), response.status, cors);
      }

      if (action === "hide_student_events") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        const body = await readJson(request, 16 * 1024);
        const student = String(body.student || "").trim();
        if (!hasStudentCredential(request, student)) return json({ error: "Student credential is invalid" }, 401, cors);
        const ids = [...new Set(Array.isArray(body.ids) ? body.ids.map(String) : [])];
        if (!validStudentName(student) || !ids.length || ids.length > 200 || ids.some(id => !/^[A-Za-z0-9_-]{16,64}$/.test(id))) return json({ error: "Student and 1–200 valid event IDs are required" }, 400, cors);
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName(`student-activity-ledger-v1:${nameKey(student)}`));
        const response = await stub.fetch("https://student-activity/activity/hide", { method: "POST", body: JSON.stringify({ student, ids }), headers: { "Content-Type": "application/json" } });
        return json(await response.json(), response.status, cors);
      }

      if (action === "student_activity") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        const body = await readJson(request, 128 * 1024);
        if (!Array.isArray(body.records) || !body.records.length || body.records.length > 100) return json({ error: "Send an activity batch" }, 400, cors);
        const allowedKinds = new Set(["login", "homework_tap", "notes_session"]);
        const credential = studentCredentialFrom(request);
        const loginAt = Number(body.loginAt || 0);
        if (!credential || !validStudentName(credential) || !Number.isFinite(loginAt) || loginAt <= 0) return json({ error: "Student credential and login time are required" }, 401, cors);
        const records = [];
        for (const row of body.records) {
          const student = String(row?.student || "").trim();
          const kind = String(row?.kind || "");
          const id = String(row?.id || "");
          const timestamp = Number(row?.timestamp || 0);
          const updatedAt = Number(row?.updatedAt || timestamp);
          if (!validStudentName(student) || !hasStudentCredential(request, student) || !allowedKinds.has(kind) || !/^[A-Za-z0-9_-]{16,64}$/.test(id) || !Number.isFinite(timestamp) || timestamp <= 0 || timestamp > Date.now() + 300000 || !Number.isFinite(updatedAt) || updatedAt > Date.now() + 300000) return json({ error: "Invalid activity record or student credential" }, 400, cors);
          const record = { id, kind, student: student.slice(0, 240), timestamp, updatedAt };
          if (kind === "homework_tap") {
            if (row.buttonSource !== "GDrive_Link") return json({ error: "Only final download-button events can be saved" }, 400, cors);
            const chapterName = cleanMetadata(row.chapterName, 180, "chapterName");
            const optional = {
              subject: cleanMetadata(row.subject, 180),
              chapterNumber: cleanMetadata(row.chapterNumber, 32, "chapterNumber"),
              chapterName,
              pageNumber: cleanMetadata(row.pageNumber, 80),
              topic: cleanTopic(row.topic, chapterName),
              buttonName: cleanMetadata(row.buttonName, 120),
              fileSize: cleanMetadata(row.fileSize, 40)
            };
            for (const [field, value] of Object.entries(optional)) if (value) record[field] = value;
            record.buttonSource = "GDrive_Link";
          } else if (kind === "notes_session") {
            const chapterName = cleanMetadata(row.chapterName, 180, "chapterName");
            const optional = {
              subject: cleanMetadata(row.subject, 180),
              chapterNumber: cleanMetadata(row.chapterNumber, 32, "chapterNumber"),
              chapterName,
              pageNumber: cleanMetadata(row.pageNumber, 80),
              topic: cleanTopic(row.topic, chapterName),
              buttonName: cleanMetadata(row.buttonName, 120),
              fileSize: cleanMetadata(row.fileSize, 40)
            };
            for (const [field, value] of Object.entries(optional)) if (value) record[field] = value;
            if (["GDocs_Link", "GDrive_Link"].includes(row.buttonSource)) record.buttonSource = row.buttonSource;
            if (/^[A-Za-z0-9_-]{16,64}$/.test(String(row.homeworkEventId || ""))) record.homeworkEventId = String(row.homeworkEventId);
            const startedAt = Number(row.startedAt || timestamp);
            const lastSeenAt = Number(row.lastSeenAt || row.updatedAt || timestamp);
            const endedAt = row.endedAt == null ? null : Number(row.endedAt);
            if (!Number.isFinite(startedAt) || !Number.isFinite(lastSeenAt) || (endedAt !== null && !Number.isFinite(endedAt))) return json({ error: "Invalid notes session timestamps" }, 400, cors);
            record.startedAt = startedAt;
            record.lastSeenAt = lastSeenAt;
            record.endedAt = endedAt;
            record.duration = Math.max(0, Number(row.duration || ((endedAt || lastSeenAt) - startedAt)));
            record.recovered = row.recovered === true;
          }
          records.push(record);
        }
        const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
        const sessionCheck = await indexStub.fetch("https://student-activity/activity/session-check", { method: "POST", body: JSON.stringify({ student: credential, loginAt, register: true, clearHidden: records.some(record => record.kind === "login") }), headers: { "Content-Type": "application/json" } });
        if (!sessionCheck.ok) return json({ error: "Could not check student session" }, 503, cors);
        if ((await sessionCheck.json()).forceLogout) return json({ success: true, saved: 0, forceLogout: true }, 200, cors);
        const groups = new Map();
        for (const record of records) {
          const owner = nameKey(record.student);
          if (!groups.has(owner)) groups.set(owner, []);
          groups.get(owner).push(record);
        }
        let saved = 0;
        for (const group of groups.values()) {
          const student = group[0].student;
          const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
          const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName(`student-activity-ledger-v1:${nameKey(student)}`));
          const response = await stub.fetch("https://student-activity/activity/sync", { method: "POST", body: JSON.stringify({ records: group }), headers: { "Content-Type": "application/json" } });
          if (!response.ok) return json(await response.json().catch(() => ({ error: "Activity sync failed" })), response.status, cors);
          saved += Number((await response.json()).saved || 0);
        }
        return json({ success: true, saved }, 200, cors);
      }

      if (action === "get_student_events") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const admin = await isAdmin(request, url, env);
        const student = admin ? "" : studentCredentialFrom(request);
        if (!admin && tokenFrom(request, url)) return json({ error: "Admin session expired" }, 401, cors);
        if (!admin && !validStudentName(student)) return json({ error: "Student name required" }, 400, cors);
        if (!admin && !hasStudentCredential(request, student)) return json({ error: "Student credential is invalid" }, 401, cors);
        if (!admin) {
          const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName(`student-activity-ledger-v1:${nameKey(student)}`));
          const response = await stub.fetch("https://student-activity/activity/list", { method: "POST", body: JSON.stringify({ student }), headers: { "Content-Type": "application/json" } });
          return json(await response.json(), response.status, cors);
        }
        const page = Math.max(0, Math.floor(Number(url.searchParams.get("page") || 0)));
        const indexStub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("student-activity-index-v1"));
        const indexResponse = await indexStub.fetch("https://student-activity/activity/students", { method: "GET" });
        if (!indexResponse.ok) return json({ error: "Could not load student list" }, 503, cors);
        const indexData = await indexResponse.json();
        const names = indexData.students || [];
        const hiddenNames = new Set(indexData.hiddenStudents || []);
        const pageSize = 40;
        const batch = names.slice(page * pageSize, (page + 1) * pageSize);
        const visibleNames = batch.filter(name => !hiddenNames.has(nameKey(name)));
        const results = await Promise.all(batch.map(async studentName => {
          const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName(`student-activity-ledger-v1:${nameKey(studentName)}`));
          const response = await stub.fetch("https://student-activity/activity/list", { method: "POST", body: JSON.stringify({ student: studentName, admin: true }), headers: { "Content-Type": "application/json" } });
          if (!response.ok) throw new Error("Could not load activity for " + studentName);
          return (await response.json()).records || [];
        }));
        return json({ records: results.flat(), students: visibleNames, nextPage: (page + 1) * pageSize < names.length ? page + 1 : null, studentCount: visibleNames.length }, 200, cors);
      }
      const extractMovieQuotaKeys = async (request, url, bodyObj, studentName) => {
        const devId = normalizeDeviceId(bodyObj?.deviceId || url.searchParams.get("did") || request.headers.get("X-Device-Id"));
        const devFp = normalizeDeviceFp(bodyObj?.deviceFp || url.searchParams.get("fp") || request.headers.get("X-Device-Fp"));
        const devShape = normalizeDeviceShape(bodyObj?.deviceShape || url.searchParams.get("ds") || request.headers.get("X-Device-Shape"));
        const clientIp = (request.headers.get("CF-Connecting-IP") || "").trim();
        const uaOs = extractUaOsFamily(request.headers.get("User-Agent"));
        return {
          devId,
          devFp,
          quotaKeys: {
            userKey: nameKey(studentName),
            didHash: devId ? await sha256Hex("did:" + devId) : "",
            fpHash: devFp ? await sha256Hex("fp:" + devFp) : "",
            ipShapeHash: clientIp ? await sha256Hex(`ip:${clientIp}|${uaOs}|${devShape || "na"}`) : ""
          }
        };
      };

      if (action === "movie_requests_list") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        if (!env.ADMIN_LOCK) return json({ error: "ADMIN_LOCK binding required" }, 503, cors);
        const admin = await isAdmin(request, url, env);
        if (!admin && tokenFrom(request, url)) return json({ error: "Admin session expired" }, 401, cors);
        const student = admin ? "Admin" : studentCredentialFrom(request);
        if (!admin && (!validStudentName(student) || !hasStudentCredential(request, student))) return json({ error: "Login required to view requests" }, 401, cors);
        const { quotaKeys } = !admin ? await extractMovieQuotaKeys(request, url, null, student) : { quotaKeys: null };
        const sheetLinks = await getMovieSheetLinksIndex(env);
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("movie-requests-v1"));
        const res = await stub.fetch("https://movie-requests/movie-requests/list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ admin, student, quotaKeys, sheetLinks })
        });
        return json(await res.json(), res.status, cors);
      }

      if (action === "movie_request_create") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!env.ADMIN_LOCK) return json({ error: "ADMIN_LOCK binding required" }, 503, cors);
        const admin = await isAdmin(request, url, env);
        if (!admin && tokenFrom(request, url)) return json({ error: "Admin session expired" }, 401, cors);
        const body = await readJson(request, 24 * 1024);
        const student = admin ? "Admin" : (studentCredentialFrom(request) || cleanMovieReqText(body.student, 120));
        if (!admin && (!validStudentName(student) || !hasStudentCredential(request, student))) return json({ error: "Login required to submit a request" }, 401, cors);
        const { devId, devFp, quotaKeys } = !admin
          ? await extractMovieQuotaKeys(request, url, body, student)
          : { devId: "", devFp: "", quotaKeys: null };
        if (!admin && (!devId || !devFp)) {
          return json({ error: "Device verification required. Page reload karke retry karein." }, 400, cors);
        }
        const sanitized = sanitizeMovieRequestPayload(body.item || body, student, admin);
        if (!sanitized) return json({ error: "Invalid movie/show request data" }, 400, cors);
        if (!admin && Number(sanitized.age?.minAge || 0) >= 15 && !sanitized.matureConsent) {
          return json({ error: "Please accept the mature content acknowledgment before requesting.", code: "CONSENT_REQUIRED" }, 400, cors);
        }
        if ((sanitized.type === "series" || sanitized.type === "anime") && !sanitized.episodeNum) {
          return json({
            error: "Poori web series ya season ek saath request nahi kar sakte. Season aur individual episode chunein (1 episode = 1 credit).",
            code: "SERIES_EPISODE_REQUIRED"
          }, 400, cors);
        }
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("movie-requests-v1"));
        const res = await stub.fetch("https://movie-requests/movie-requests/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ record: sanitized, admin, quotaKeys })
        });
        return json(await res.json(), res.status, cors);
      }

      if (action === "movie_request_review") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!env.ADMIN_LOCK) return json({ error: "ADMIN_LOCK binding required" }, 503, cors);
        if (!(await isAdmin(request, url, env))) return json({ error: "Unauthorized — Admin only" }, 401, cors);
        const body = await readJson(request, 8192);
        const id = cleanMovieReqText(body.id, 64).replace(/[^A-Za-z0-9_-]/g, "");
        const status = String(body.status || "").toLowerCase();
        const message = cleanMovieReqText(body.message, 600);
        if (!/^[A-Za-z0-9_-]{8,64}$/.test(id) || !MOVIE_REQ_STATUSES.has(status)) return json({ error: "Invalid review id or status" }, 400, cors);
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("movie-requests-v1"));
        const res = await stub.fetch("https://movie-requests/movie-requests/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status, message })
        });
        return json(await res.json(), res.status, cors);
      }

      if (action === "movie_request_delete") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!env.ADMIN_LOCK) return json({ error: "ADMIN_LOCK binding required" }, 503, cors);
        const admin = await isAdmin(request, url, env);
        if (!admin && tokenFrom(request, url)) return json({ error: "Admin session expired" }, 401, cors);
        const student = admin ? "Admin" : studentCredentialFrom(request);
        if (!admin && (!validStudentName(student) || !hasStudentCredential(request, student))) return json({ error: "Login required to remove a request" }, 401, cors);
        const body = await readJson(request, 16 * 1024);
        const { quotaKeys } = !admin ? await extractMovieQuotaKeys(request, url, body, student) : { quotaKeys: null };
        const sheetLinks = !admin ? await getMovieSheetLinksIndex(env) : null;
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("movie-requests-v1"));
        const res = await stub.fetch("https://movie-requests/movie-requests/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            admin,
            student,
            quotaKeys,
            sheetLinks,
            id: body.id,
            ids: body.ids,
            all: body.all === true,
            scope: body.scope === "mine" ? "mine" : ""
          })
        });
        return json(await res.json(), res.status, cors);
      }

      if (action === "movie_notif_clear") {
        if (method !== "POST") return json({ error: "Use POST" }, 405, cors);
        if (!env.ADMIN_LOCK) return json({ error: "ADMIN_LOCK binding required" }, 503, cors);
        const admin = await isAdmin(request, url, env);
        if (!admin && tokenFrom(request, url)) return json({ error: "Admin session expired" }, 401, cors);
        const student = admin ? "Admin" : studentCredentialFrom(request);
        if (!admin && (!validStudentName(student) || !hasStudentCredential(request, student))) return json({ error: "Login required" }, 401, cors);
        const body = await readJson(request, 4096);
        const stub = env.ADMIN_LOCK.get(env.ADMIN_LOCK.idFromName("movie-requests-v1"));
        const res = await stub.fetch("https://movie-requests/movie-requests/notifs-clear", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ admin, student, mode: body.mode === "read" ? "read" : "clear", id: cleanMovieReqText(body.id, 64).replace(/[^A-Za-z0-9_-]/g, "") })
        });
        return json(await res.json(), res.status, cors);
      }

      if (action === "trailer_search") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const title = cleanMovieReqText(url.searchParams.get("title") || "", 100);
        const q = cleanMovieReqText(url.searchParams.get("q") || "", 120);
        const year = /^\d{4}$/.test(url.searchParams.get("y") || "") ? url.searchParams.get("y") : "";
        if (!title || !q) return json({ ytIds: [] }, 200, cors);
        const normalize = x => String(x || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
        const stop = new Set(["the","a","an","of","and","in","to","for"]);
        const tokens = normalize(title).split(" ").filter(x => x && !stop.has(x));

        const endYear = /^\d{4}$/.test(url.searchParams.get("end") || "") ? Number(url.searchParams.get("end")) : null;
        const targetType = String(url.searchParams.get("t") || "").toLowerCase();
        const isSeries = ["series","tv","episode","anime"].includes(targetType);
        const isMovie = ["movie","anime movie"].includes(targetType);
        const network = cleanMovieReqText(url.searchParams.get("network") || "", 80);
        const cast = (url.searchParams.get("cast") || "").split("|").slice(0,6).map(normalize).filter(n => n.split(" ").length >= 2);
        const evidence = (name, channel) => {
          const text = normalize(name), author = normalize(channel);
          const rest = (" " + text + " ").replace(" " + normalize(title) + " ", " ").trim();
          const context = " " + text + " " + author + " ";
          const series = /\b(?:tv series|web series|series|television|serial|sitcom|season|episode|webseries)\b/i.test(rest);
          const movie = /\b(?:movie|feature film|short film|film by|theatrical|cinema)\b/i.test(rest);
          const networkWords = normalize(network).split(" ").filter(x => x.length >= 3 && !["sony","the","video","channel","television"].includes(x));
          const networkHit = networkWords.some(x => (" " + author + " ").includes(" " + x + " ")) ||
            (network && context.includes(" " + normalize(network) + " "));
          const castHit = cast.some(x => context.includes(" " + x + " "));
          const years = String(name).match(/\b(?:19|20)\d{2}\b/g) || [];
          const yearHit = Boolean(year && years.some(y => Math.abs(Number(y)-Number(year)) <= 1));
          return {series, movie, proof: Boolean(series || /\b(?:tv|television|serial)\b/i.test(author) || networkHit || castHit || yearHit)};
        };
        const candidates = [];
        const signal = /\b(trailer|teaser|promo|preview|clip|scene|glimpse|first look|sneak peek|coming up next|next episode)\b/i;
        const unwanted = /\b(reaction|review|explained|recap|gameplay|walkthrough|parody|spoof|fan made|interview|podcast)\b/i;
        const add = (id, name, channel) => {
          if (!/^[A-Za-z0-9_-]{11}$/.test(id || "") || !name) return;
          const n = normalize(name), words = new Set(n.split(" "));
          if (!tokens.length || tokens.filter(t => words.has(t)).length / tokens.length < .75) return;
          if (unwanted.test(name) && !unwanted.test(title)) return;
          if (!signal.test(name)) return;
          const identity = evidence(name, channel);
          if (isSeries && (identity.movie && !identity.series || !identity.proof)) return;
          if (isMovie && identity.series && !identity.movie) return;
          const years = String(name).match(/\b(?:19|20)\d{2}\b/g) || [];
          if (year && years.length && !years.some(y => Math.abs(Number(y)-Number(year)) <= 2 || (isSeries && endYear && Number(y) >= Number(year) && Number(y) <= endYear + 1))) return;
          let score = signal.test(name) ? 4 : 0;
          if (/\btrailer\b/i.test(name)) score += 5;
          else if (/\bteaser\b/i.test(name)) score += 4;
          else if (/\bpromo\b/i.test(name)) score += 3;
          else if (/\b(?:coming up next|next episode)\b/i.test(name)) score -= 2;
          if (/\bofficial\b/i.test(name)) score += 3;
          if (/netflix|prime video|amazon|sony|disney|hotstar|jio|zee|tvf|pictures|studios|films|entertainment|crunchyroll|t-series/i.test(channel || "")) score += 2;
          if (/\btrailer\b/i.test(name)) score += 2;
          if (isSeries && identity.series) score += 3;
          if (/\bseason\s*\d+|\bpart\s*\d+|\bfinale\b/i.test(name) &&
              !/\bseason\s*\d+|\bpart\s*\d+|\bfinale\b/i.test(title)) score -= 5;
          if (n.startsWith(normalize(title) + " ")) score += 2;
          candidates.push({id,score,castHit:Boolean(cast.some(x => (" " + n + " " + normalize(channel) + " ").includes(" " + x + " ")))});
        };
        const get = async u => {
          const r = await fetch(u, {signal:AbortSignal.timeout(5000), headers:{
            "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept-Language":"en-IN,en;q=0.9"
          }, cf:{cacheTtl:21600,cacheEverything:true}});
          if (!r.ok) throw Error("upstream");
          return r;
        };
        const readSearch = async term => {
          const r = await get("https://www.youtube.com/results?hl=en&gl=IN&search_query=" + encodeURIComponent(term));
          const html = await r.text();
          const marker = /(?:var\s+)?ytInitialData\s*=\s*/g.exec(html);
          if (!marker) return;
          const pos = marker.index + marker[0].length;
          const last = html.indexOf("</script>",pos);
          if (last < 0) return;
          const raw = html.slice(pos,last).trim().replace(/;\s*$/, "");
          let data; try { data = JSON.parse(raw); } catch { return; }
          const label = x => x?.simpleText || (x?.runs || []).map(v => v.text || "").join("");
          const visit = (o, depth) => {
            if (!o || typeof o !== "object" || depth > 35) return;
            if (o.videoRenderer) {
              const v = o.videoRenderer;
              add(v.videoId, label(v.title), label(v.ownerText || v.longBylineText));
              return;
            }
            for (const v of Object.values(o)) if (v && typeof v === "object") visit(v,depth+1);
          };
          visit(data,0);
        };
        const catalogIds = [];
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        const imdbId = String(url.searchParams.get("imdb") || "");
        const apiKey = String(env.YOUTUBE_API_KEY || "").trim();
        const jobs = [...new Set([q, title + " " + (year || "") + " teaser", title + " official clip", ...(isSeries ? [title + " TV series promo", ...(network ? [title + " " + network + " promo"] : [])] : [])])].map(readSearch);

        if (tmdbKey && /^tt\d{6,10}$/.test(imdbId)) jobs.push((async () => {
          const tmdb = async path => {
            const u = new URL("https://api.themoviedb.org/3/" + path);
            u.searchParams.set("api_key",tmdbKey);
            if (path.startsWith("find/")) u.searchParams.set("external_source","imdb_id");
            const res = await fetch(u.toString(),{signal:AbortSignal.timeout(5500)});
            if (!res.ok) throw Error("catalog unavailable");
            return res.json();
          };
          const found = await tmdb("find/" + imdbId);
          const tv = ["series","episode","tv","anime"].includes(url.searchParams.get("t"));
          const entry = (tv ? found.tv_results : found.movie_results)?.[0];
          if (!entry?.id) return;
          const videos = await tmdb((tv ? "tv/" : "movie/") + entry.id + "/videos");
          const ranked = (videos.results || []).filter(v => v.site === "YouTube" && /^[A-Za-z0-9_-]{11}$/.test(v.key))
            .sort((a,b) => Number(b.official)-Number(a.official) || Number(b.type === "Trailer")-Number(a.type === "Trailer"));
          for (const v of ranked) if (!catalogIds.includes(v.key)) catalogIds.push(v.key);
        })());
        if (apiKey) jobs.push((async () => {
          const params = new URLSearchParams({part:"snippet",type:"video",videoEmbeddable:"true",maxResults:"12",q, key:apiKey});
          const data = await (await get("https://www.googleapis.com/youtube/v3/search?" + params)).json();
          for (const v of data.items || []) add(v.id?.videoId, v.snippet?.title, v.snippet?.channelTitle);
        })());
        await Promise.allSettled(jobs);
        candidates.sort((a,b) => b.score-a.score);
        const extraCands = (imdbId && catalogIds.length) ? candidates.filter(v => v.castHit) : candidates;
        const ids = [...new Set([...catalogIds, ...extraCands.map(v => v.id)])].slice(0,12);
        return new Response(JSON.stringify({success:true,ytIds:ids,catalogIds}), {
          headers:{...JSON_HEADERS,...cors,"Cache-Control":ids.length ? "public, max-age=21600" : "no-store"}
        });
      }

      if (action === "olamovies_media") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const rawId = cleanMovieReqText(url.searchParams.get("id") || "", 20).toLowerCase();
        const imdbId = /^tt\d{6,10}$/.test(rawId) ? rawId : "";
        const tmdbParamId = cleanMovieReqText(url.searchParams.get("tmdb") || "", 16).replace(/\D/g, "");
        const titleQ = cleanMovieReqText(url.searchParams.get("q") || "", 120);
        const yearNum = parseInt(url.searchParams.get("y") || "", 10);
        const yearVal = Number.isFinite(yearNum) && yearNum >= 1880 && yearNum <= 2100 ? yearNum : null;
        const typeParam = cleanMovieReqText(url.searchParams.get("t") || "", 16).toLowerCase();
        if (!imdbId && !tmdbParamId && titleQ.length < 1) return json({ error: "Valid IMDb ID or title required" }, 400, cors);

        const edgeCacheKey = new Request(`https://ola-media-cache.internal/v6?id=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(tmdbParamId)}&q=${encodeURIComponent(normMediaTitle(titleQ))}&y=${yearVal || ""}&t=${encodeURIComponent(typeParam)}`);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        if (edgeCache) {
          const cachedRes = await edgeCache.match(edgeCacheKey).catch(() => null);
          if (cachedRes) {
            const out = new Response(cachedRes.body, cachedRes);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }

        const olaHeaders = {
          "User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9"
        };
        const cleanOlaReleaseTitle = (rawTitle) => {
          let t = String(rawTitle || "");
          t = t.replace(/^\s*(?:\[[^\]]{1,40}\]\s*)+/g, "");
          t = t.replace(/\(\s*(?:19|20)\d{2}(?:\s*[-–]\s*(?:\d{4})?)?\s*\)[\s\S]*$/i, "");
          t = t.replace(/\b(?:Season\s*\d+|S\d{1,2}(?:-S\d{1,2})?|480p|720p|1080p|2160p|4K|WEB-DL|BluRay|HDRip|UNCENSORED|REMASTERED|HYBRID|IMAX)\b[\s\S]*$/i, "");
          return t.trim();
        };
        let matchedPost = null;
        let trailerYtId = "";
        let trailerYtIds = [];
        const addWorkerYtId = (raw) => {
          const id = String(raw || "").trim();
          if (/^[A-Za-z0-9_-]{11}$/.test(id) && !trailerYtIds.includes(id)) trailerYtIds.push(id);
        };
        let tagline = "";
        let backdrops = [];

        let posters = [];
        const seenWorkerPosters = new Set();
        const addWorkerPoster = (rawUrl) => {
          const clean = String(rawUrl || "").trim();
          if (!/^https:\/\/[^"'<>\s]+$/i.test(clean)) return;
          const k = (clean.match(/(\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))$/i)?.[1] || clean.split("?")[0]).toLowerCase();
          if (seenWorkerPosters.has(k) || posters.length >= 70) return;
          seenWorkerPosters.add(k);
          posters.push(clean);
        };
        let coverImage = "";
        let sourceUsed = "OlaMovies";

        const wantsSeries = typeParam === "series" || typeParam === "anime" || typeParam === "episode";
        const searchQueries = [];
        if (titleQ) {
          searchQueries.push(titleQ);
          const noColon = titleQ.replace(/\s*[:\-–—]\s+.*$/, "").trim();
          if (noColon.length >= 2 && noColon.toLowerCase() !== titleQ.toLowerCase()) searchQueries.push(noColon);
          const alphaOnly = titleQ.replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
          if (alphaOnly.length >= 2 && !searchQueries.includes(alphaOnly)) searchQueries.push(alphaOnly);
        } else if (imdbId) {
          searchQueries.push(imdbId);
        }

        const nTarget = normMediaTitle(titleQ);
        const targetWords = nTarget ? nTarget.split(" ").filter(Boolean) : [];
        let bestCandidate = null;
        let bestScore = -1e9;

        for (const qStr of searchQueries) {
          try {
            const sRes = await fetch(`https://v8.olamovies.mov/api/search?q=${encodeURIComponent(qStr)}&limit=12`, {
              headers: { ...olaHeaders, "Accept": "application/json" },
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!sRes.ok) continue;
            const sJson = await sRes.json().catch(() => null);
            const items = Array.isArray(sJson?.items) ? sJson.items : [];
            for (const c of items) {
              if (!c || typeof c.url !== "string" || !c.url.startsWith("/")) continue;
              const postImdb = String(c.poster || "").match(/\/posters\/(tt\d{6,10})\//i)?.[1]?.toLowerCase() || "";
              if (imdbId && postImdb && postImdb !== imdbId) continue;

              const rawTitle = String(c.title || "");
              const isCollection = /\b(?:collection|all movies|trilogy|quadrilogy|complete saga)\b/i.test(rawTitle) || /^\/collections?\//i.test(c.url);
              const isTvUrl = /^\/(?:tv-series|tv-shows)\//i.test(c.url) || /tv\s*(?:series|shows)/i.test(String(c.category || ""));
              const candYearStr = rawTitle.match(/\(\s*((?:19|20)\d{2})\b/)?.[1] || String(c.slug || "").match(/(?:^|-)((?:19|20)\d{2})(?:-|$)/)?.[1] || "";
              const candYear = candYearStr ? parseInt(candYearStr, 10) : null;
              const cleanCandTitle = cleanOlaReleaseTitle(rawTitle);
              const nCand = normMediaTitle(cleanCandTitle);

              let score = 0;
              if (imdbId && postImdb === imdbId) score += 2000;
              if (isCollection) score -= 900;
              if (nTarget && nCand) {
                if (nCand === nTarget) score += 360;
                else if (nCand.startsWith(nTarget + " ") || nTarget.startsWith(nCand + " ")) score += 190;
                else if (targetWords.length) {
                  const candSet = new Set(nCand.split(" ").filter(Boolean));
                  const hits = targetWords.filter(w => candSet.has(w)).length;
                  const ratio = hits / Math.max(targetWords.length, candSet.size);
                  if (hits === 0) score -= 500;
                  else score += Math.round(ratio * 160);
                }
              }
              if (yearVal && candYear) {
                const diff = Math.abs(yearVal - candYear);
                if (diff === 0) score += 130;
                else if (diff === 1) score += 75;
                else if (diff > 2 && postImdb !== imdbId) score -= 180;
              }
              if (typeParam) {
                const urlIsMovie = /^\/movies\//i.test(c.url);
                if ((wantsSeries && isTvUrl) || (!wantsSeries && urlIsMovie)) score += 90;
                else if ((wantsSeries && urlIsMovie) || (!wantsSeries && isTvUrl)) score -= 220;
              }
              if (score > bestScore) {
                bestScore = score;
                bestCandidate = { ...c, _candImdb: postImdb };
              }
            }
            if (bestCandidate && (bestCandidate._candImdb === imdbId || bestScore >= 420)) break;
          } catch {}
        }

        if (bestCandidate && (bestScore >= 140 || (imdbId && bestCandidate._candImdb === imdbId))) {
          matchedPost = {
            id: bestCandidate.id || null,
            url: `https://v8.olamovies.mov${bestCandidate.url}`,
            imdbId: bestCandidate._candImdb || imdbId || ""
          };
          if (typeof bestCandidate.image === "string" && /^https:\/\/[^"'<>\s]+$/i.test(bestCandidate.image)) {
            coverImage = bestCandidate.image;
          }
          if (typeof bestCandidate.poster === "string" && /^https:\/\/[^"'<>\s]+$/i.test(bestCandidate.poster)) {
            addWorkerPoster(bestCandidate.poster);
          }
          try {
            const pRes = await fetch(matchedPost.url, {
              headers: olaHeaders,
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (pRes.ok) {
              const html = await pRes.text();
              const htmlImdbs = [...new Set([...html.matchAll(/(?:imdb\.com\/title|\/posters)\/(tt\d{6,10})/gi)].map(m => m[1].toLowerCase()))];
              if (imdbId && !bestCandidate._candImdb && htmlImdbs.length && !htmlImdbs.includes(imdbId)) {
                matchedPost = null;
                coverImage = "";
                posters = [];
              } else {
                const trM = html.match(/(?:\\?"trailerKey\\?"\s*:\s*\\?")([A-Za-z0-9_-]{11})(?:\\?")/);
                if (trM?.[1]) trailerYtId = trM[1];

                const tagHtmlM = html.match(/<p[^>]*data-hero-fade[^>]*>(?:\s|<!--[\s\S]*?-->|<span[^>]*data-hero-text[^>]*>)+([^<]{2,220})<\/span>(?:\s|<!--[\s\S]*?-->)*<\/p>/i);
                const tagRscM = !tagHtmlM ? html.match(/\\"data-hero-fade\\":\\"\\"[\s\S]{0,160}?\\"data-hero-text\\":\\"\\",\\"children\\":\\"([^"\\]{2,220})\\"/) : null;
                const rawTag = decodeOlaText(tagHtmlM?.[1] || tagRscM?.[1] || "");
                if (rawTag && !/^\d+\s+releases\b/i.test(rawTag) && !/^\d+(?:\.\d+)?\s*(?:MB|GB|TB)$/i.test(rawTag)) {
                  tagline = rawTag.slice(0, 220);
                }

                const seenPaths = new Set();
                const addTmdbPath = (p) => {
                  const cleanP = String(p || "").trim();
                  if (!/^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(cleanP) || seenPaths.has(cleanP)) return;
                  seenPaths.add(cleanP);
                  backdrops.push(`https://image.tmdb.org/t/p/w780${cleanP}`);
                };

                for (const m of html.matchAll(/https:\/\/image\.tmdb\.org\/t\/p\/w1280(\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp))/gi)) {
                  addTmdbPath(m[1]);
                }

                const moreM = html.match(/(?:\\?"more\\?"\s*:\s*\\?")(\/api\/posts\/\d+\/backdrops(?:\?[^"\\]+)?)(?:\\?")/);
                if (moreM?.[1]) {
                  try {
                    const mRes = await fetch(`https://v8.olamovies.mov${moreM[1].replace(/&amp;/g, "&")}`, {
                      headers: { ...olaHeaders, "Accept": "application/json" },
                      cf: { cacheTtl: 86400, cacheEverything: true }
                    });
                    if (mRes.ok) {
                      const mJson = await mRes.json().catch(() => null);
                      if (Array.isArray(mJson?.backdrops)) mJson.backdrops.forEach(addTmdbPath);
                    }
                  } catch {}
                }
              }
            }
          } catch {}
        }

        // Optional TMDB API enrichment when TMDB_API_KEY is configured (collects full backdrops & portrait posters)
        const fanartKey = String(env.FANART_API_KEY || "").trim();
        const fanartBackdrops = [];
        const fanartPosters = [];
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        const tmdbEnrichPromise = (tmdbKey && (imdbId || tmdbParamId || titleQ)) ? (async () => {
          try {
            let tmdbType = wantsSeries ? "tv" : "movie";
            let tmdbId = tmdbParamId ? Number(tmdbParamId) : null;
            if (!tmdbId && imdbId) {
              const fRes = await fetch(`https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?external_source=imdb_id&api_key=${encodeURIComponent(tmdbKey)}`, {
                cf: { cacheTtl: 86400, cacheEverything: true }
              });
              const fJson = fRes.ok ? await fRes.json().catch(() => null) : null;
              const mov = fJson?.movie_results?.[0];
              const tv = fJson?.tv_results?.[0];
              if (wantsSeries && tv?.id) { tmdbType = "tv"; tmdbId = tv.id; }
              else if (!wantsSeries && mov?.id) { tmdbType = "movie"; tmdbId = mov.id; }
              else if (tv?.id) { tmdbType = "tv"; tmdbId = tv.id; }
              else if (mov?.id) { tmdbType = "movie"; tmdbId = mov.id; }
            }
            if (!tmdbId && titleQ) {
              const sPath = wantsSeries ? "tv" : (typeParam === "movie" ? "movie" : "multi");
              const sRes = await fetch(`https://api.themoviedb.org/3/search/${sPath}?query=${encodeURIComponent(titleQ)}${yearVal && sPath !== "multi" ? `&${sPath === "tv" ? "first_air_date_year" : "year"}=${yearVal}` : ""}&include_adult=false&api_key=${encodeURIComponent(tmdbKey)}`, {
                cf: { cacheTtl: 21600, cacheEverything: true }
              });
              if (sRes.ok) {
                const sJson = await sRes.json().catch(() => null);
                const nt = normMediaTitle(titleQ);
                const pool = (Array.isArray(sJson?.results) ? sJson.results : []).filter(x => !x?.adult && (x?.media_type === "movie" || x?.media_type === "tv" || sPath !== "multi"));
                const hit = pool.find(x => {
                  const xt = normMediaTitle(x.title || x.name || "");
                  const dt = String(x.release_date || x.first_air_date || "");
                  const xy = /^\d{4}/.test(dt) ? Number(dt.slice(0, 4)) : 0;
                  return xt === nt && (!yearVal || !xy || Math.abs(xy - yearVal) <= 2);
                }) || pool[0];
                if (hit?.id) {
                  tmdbId = hit.id;
                  if (hit.media_type === "tv") tmdbType = "tv";
                  else if (hit.media_type === "movie") tmdbType = "movie";
                }
              }
            }
            if (tmdbId) {
              const dRes = await fetch(`https://api.themoviedb.org/3/${tmdbType}/${tmdbId}?append_to_response=images,videos,external_ids&api_key=${encodeURIComponent(tmdbKey)}`, {
                cf: { cacheTtl: 86400, cacheEverything: true }
              });
              if (dRes.ok) {
                const dJson = await dRes.json().catch(() => null);
                const dExtImdb = String(dJson?.external_ids?.imdb_id || "").trim().toLowerCase();
                if (imdbId && dExtImdb && dExtImdb !== imdbId) return;
                if (!tagline && dJson?.tagline) tagline = decodeOlaText(dJson.tagline).slice(0, 220);
                if (Array.isArray(dJson?.videos?.results)) {
                  const vids = dJson.videos.results.filter(v => v?.site === "YouTube" && /^[A-Za-z0-9_-]{11}$/.test(v?.key || ""));
                  vids.filter(v => v.type === "Trailer" && v.official).forEach(v => addWorkerYtId(v.key));
                  vids.filter(v => v.type === "Trailer").forEach(v => addWorkerYtId(v.key));
                  vids.filter(v => /teaser/i.test(v.type || "")).forEach(v => addWorkerYtId(v.key));
                  vids.forEach(v => addWorkerYtId(v.key));
                  if (!trailerYtId && trailerYtIds.length) trailerYtId = trailerYtIds[0];
                }
                if (dJson?.poster_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(dJson.poster_path)) {
                  addWorkerPoster(`https://image.tmdb.org/t/p/w500${dJson.poster_path}`);
                }
                const tmdbPosters = Array.isArray(dJson?.images?.posters) ? dJson.images.posters : [];
                const sortedPosters = [...tmdbPosters]
                  .filter(p => !p?.aspect_ratio || p.aspect_ratio < 0.92)
                  .sort((a, b) => {
                    const rankLang = l => (l === "en" ? 0 : (l === "hi" ? 1 : (!l ? 2 : 3)));
                    return rankLang(a?.iso_639_1) - rankLang(b?.iso_639_1) || (Number(b?.vote_average || 0) - Number(a?.vote_average || 0));
                  });
                for (const p of sortedPosters.slice(0, 60)) {
                  if (p?.file_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(p.file_path)) {
                    addWorkerPoster(`https://image.tmdb.org/t/p/w500${p.file_path}`);
                  }
                }
                const bds = Array.isArray(dJson?.images?.backdrops) ? dJson.images.backdrops : (dJson?.backdrop_path ? [{ file_path: dJson.backdrop_path }] : []);
                for (const b of bds.slice(0, 50)) {
                  if (b?.aspect_ratio && b.aspect_ratio < 1.15) continue;
                  if (b?.file_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(b.file_path)) {
                    const u = `https://image.tmdb.org/t/p/w780${b.file_path}`;
                    if (!backdrops.includes(u) && backdrops.length < 60) backdrops.push(u);

                  }
                }
                if (fanartKey) {
                  const fanId = tmdbType === "tv" ? dJson?.external_ids?.tvdb_id : tmdbId;
                  if (/^[0-9]+$/.test(String(fanId || ""))) {
                    try {
                      const resource = tmdbType === "tv" ? "tv" : "movies";
                      const fr = await fetch(`https://webservice.fanart.tv/v3.2/${resource}/${fanId}`, {
                        headers: { "api-key": fanartKey }, signal: AbortSignal.timeout(3000),
                        cf: { cacheTtl: 86400, cacheEverything: true }
                      });
                      if (fr.ok) {
                        const fj = await fr.json();
                        const postersFromFanart = tmdbType === "tv" ? fj?.tvposter : fj?.movieposter;
                        if (Array.isArray(postersFromFanart)) for (const entry of postersFromFanart.slice(0, 60)) {
                          const u = String(entry?.url || "");
                          if (u.startsWith("https://assets.fanart.tv/fanart/") && !/[\s<>]/.test(u)) fanartPosters.push(u.replace("/fanart/", "/preview/"));
                        }
                        const art = tmdbType === "tv" ? fj?.showbackground : fj?.moviebackground;
                        if (Array.isArray(art)) for (const entry of art.slice(0, 60)) {
                          const u = String(entry?.url || "");
                          if (/^https:\/\/assets\.fanart\.tv\/fanart\/[^\s"'<>]+$/i.test(u)) {
                            fanartBackdrops.push(u.replace("/fanart/", "/bigpreview/"));
                          }
                        }
                      }
                    } catch {}
                  }
                }
                if (!matchedPost) sourceUsed = "TMDB";
              }
            }
          } catch {}
        })() : Promise.resolve();

        // IMDb MediaIndex enrichment (edge-cached 24h) for authentic portrait posters & widescreen scene backdrops
        const imdbMediaPromise = imdbId ? (async () => {
          try {
            const miRes = await fetch(`https://www.imdb.com/title/${encodeURIComponent(imdbId)}/mediaindex/`, {
              headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", "Accept-Language": "en-US,en;q=0.9" },
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!miRes.ok) return;
            const miHtml = await miRes.text();
            const ndM = miHtml.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
            if (!ndM?.[1]) return;
            const scanObj = (obj, depth = 0) => {
              if (!obj || typeof obj !== "object" || depth > 9) return;
              if (Array.isArray(obj)) {
                for (const el of obj) scanObj(el, depth + 1);
                return;
              }
              if (typeof obj.url === "string" && /media-amazon\.com\/images\/M\//i.test(obj.url)) {
                const w = Number(obj.width || 0), h = Number(obj.height || 0);
                const t = String(obj.imageType || "").toLowerCase();
                if (t === "poster") {
                  const pu = obj.url.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, "._V1_QL75_UX400_.$1");
                  addWorkerPoster(pu);
                } else if ((w && h && w >= h * 1.18) || t === "still_frame" || t === "publicity" || t === "behind_the_scenes" || t === "event") {
                  const bu = obj.url.replace(/\._V1_.*?\.(jpg|jpeg|png|webp)$/i, "._V1_QL80_UX820_.$1");
                  if (backdrops.length < 60 && !backdrops.some(x => x.split("._V1_")[0] === bu.split("._V1_")[0])) backdrops.push(bu);
                }
              }
              for (const k of Object.keys(obj)) scanObj(obj[k], depth + 1);
            };
            scanObj(JSON.parse(ndM[1]));
          } catch {}
        })() : Promise.resolve();

        await Promise.allSettled([tmdbEnrichPromise, imdbMediaPromise]);

        if (!backdrops.length && coverImage) backdrops.push(coverImage);
        backdrops = [...new Set([...fanartBackdrops.slice(0, 8), ...backdrops, ...fanartBackdrops.slice(8)])].slice(0, 160);

        posters = [...new Set([...fanartPosters.slice(0, 8), ...posters, ...fanartPosters.slice(8)])].slice(0, 100);
        const allWorkerTrailerIds = [...new Set([trailerYtId, ...trailerYtIds].filter(Boolean))].slice(0, 6);
        const foundAny = Boolean(matchedPost || backdrops.length || posters.length || trailerYtId || tagline);
        const ttl = foundAny ? 86400 : 600;
        const payload = {
          success: true,
          found: foundAny,
          source: foundAny ? sourceUsed : "",
          postId: matchedPost?.id || null,
          matchedUrl: matchedPost?.url || "",
          imdbId: matchedPost?.imdbId || imdbId || "",
          trailerYtId: trailerYtId || "",
          trailerYtIds: allWorkerTrailerIds,
          tagline: tagline || "",
          backdrops,

          posters,
          coverImage
        };
        const respToCache = new Response(JSON.stringify(payload), {
          status: 200,
          headers: { ...JSON_HEADERS, "Cache-Control": `public, max-age=${ttl}` }
        });
        if (edgeCache) await edgeCache.put(edgeCacheKey, respToCache.clone()).catch(() => {});
        return new Response(respToCache.body, {
          status: 200,
          headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` }
        });
      }

      if (action === "person_credits") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const query = cleanMovieReqText(url.searchParams.get("q") || "", 120);
        const rawNm = cleanMovieReqText(url.searchParams.get("nm") || "", 24).toLowerCase();
        const nmParam = /^nm\d{5,12}$/.test(rawNm) ? rawNm : "";
        const rawTmdb = parseInt(url.searchParams.get("tmdb") || "", 10);
        const tmdbParam = Number.isFinite(rawTmdb) && rawTmdb > 0 ? rawTmdb : 0;
        if (!nmParam && !tmdbParam && (!query || query.length < 2)) return json({ error: "Query required" }, 400, cors);

        const edgeCacheKey = new Request(`https://person-credits-cache.internal/v2?q=${encodeURIComponent(normMediaTitle(query))}&nm=${encodeURIComponent(nmParam)}&tmdb=${tmdbParam}`);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        if (edgeCache) {
          const cachedRes = await edgeCache.match(edgeCacheKey).catch(() => null);
          if (cachedRes) {
            const out = new Response(cachedRes.body, cachedRes);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }

        const nTarget = normMediaTitle(query);
        const qWords = nTarget.split(" ").filter(Boolean);
        const cleanReleaseTitle = (rawTitle) => {
          let t = String(rawTitle || "");
          t = t.replace(/^\s*(?:\[[^\]]{1,40}\]\s*)+/g, "");
          t = t.replace(/\(\s*(?:19|20)\d{2}(?:\s*[-–]\s*(?:\d{4})?)?\s*\)[\s\S]*$/i, "");
          t = t.replace(/\b(?:Season\s*\d+|S\d{1,2}(?:-S\d{1,2})?|480p|720p|1080p|2160p|4K|WEB-DL|BluRay|HDRip|UNCENSORED|REMASTERED|HYBRID|IMAX)\b[\s\S]*$/i, "");
          return t.trim();
        };
        const ROLE_RE = /\b(Actor|Actress|Director|Writer|Screenwriter|Producer|Executive Producer|Creator|Showrunner|Composer|Music Director|Editor|Cinematographer|Animator|Stunts|Soundtrack|Host|Presenter|Self)\b/gi;
        const extractRolesFromStr = (str) => {
          const found = [];
          const matches = String(str || "").match(ROLE_RE) || [];
          for (const m of matches) {
            const norm = /^actress$/i.test(m) ? "Actor / Actress" : (m.charAt(0).toUpperCase() + m.slice(1));
            if (!found.includes(norm)) found.push(norm);
          }
          return found;
        };
        const nameMatchesTarget = (candName) => {
          const hn = normMediaTitle(candName || "");
          if (!hn || !nTarget) return false;
          if (hn === nTarget) return true;
          const hWords = hn.split(" ").filter(Boolean);
          if (qWords.length === 1) {
            if (nTarget.length <= 2) return hWords.includes(nTarget);
            return hWords.some(w => w.startsWith(nTarget)) || hn.startsWith(nTarget + " ");
          }
          return hn.startsWith(nTarget + " ") || hn.includes(nTarget) || qWords.every(w => hWords.some(hw => hw.startsWith(w)));
        };

        const peopleMap = new Map();
        const upsertPerson = (raw) => {
          const key = raw?.key || (raw?.imdbPersonId ? `imdb_${raw.imdbPersonId}` : (raw?.tmdbPersonId ? `tmdb_${raw.tmdbPersonId}` : ""));
          if (!key || !raw?.name) return null;
          let ex = peopleMap.get(key);
          if (!ex) {
            ex = {
              key,
              imdbPersonId: raw.imdbPersonId || null,
              tmdbPersonId: raw.tmdbPersonId || null,
              name: String(raw.name).trim(),
              photo: raw.photo || null,
              headline: raw.headline || "",
              roles: [],
              bio: raw.bio || "",
              birthday: raw.birthday || "",
              deathday: raw.deathday || "",
              birthPlace: raw.birthPlace || "",
              awards: raw.awards || "",
              knownFor: [],
              imdbRank: raw.imdbRank || null,
              popularity: raw.popularity || 0
            };
            peopleMap.set(key, ex);
          } else {
            if (!ex.photo && raw.photo) ex.photo = raw.photo;
            if (!ex.bio && raw.bio) ex.bio = raw.bio;
            if (!ex.birthday && raw.birthday) ex.birthday = raw.birthday;
            if (!ex.deathday && raw.deathday) ex.deathday = raw.deathday;
            if (!ex.birthPlace && raw.birthPlace) ex.birthPlace = raw.birthPlace;
            if (!ex.awards && raw.awards) ex.awards = raw.awards;
            if (!ex.headline && raw.headline) ex.headline = raw.headline;
            if (raw.imdbPersonId && !ex.imdbPersonId) ex.imdbPersonId = raw.imdbPersonId;
            if (raw.tmdbPersonId && !ex.tmdbPersonId) ex.tmdbPersonId = raw.tmdbPersonId;
            if (raw.imdbRank && (!ex.imdbRank || raw.imdbRank < ex.imdbRank)) ex.imdbRank = raw.imdbRank;
            if (raw.popularity && raw.popularity > ex.popularity) ex.popularity = raw.popularity;
          }
          for (const r of (Array.isArray(raw.roles) ? raw.roles : [])) {
            const cleanR = String(r || "").trim();
            if (cleanR && !ex.roles.includes(cleanR)) ex.roles.push(cleanR);
          }
          for (const kf of (Array.isArray(raw.knownFor) ? raw.knownFor : [])) {
            if (!kf?.title) continue;
            const kt = String(kf.title).trim();
            if (!ex.knownFor.some(x => normMediaTitle(x.title) === normMediaTitle(kt))) {
              ex.knownFor.push({ title: kt, year: kf.year || null, role: kf.role || "", imdbId: kf.imdbId || null });
            }
          }
          return ex;
        };

        let personFound = false;
        let personName = "";
        let personRole = "";
        let personId = nmParam || "";
        const titleItems = [];
        const creditItems = [];
        const seenImdb = new Set();
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();

        const slug = (query || "a").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 64) || "a";
        const firstChar = /^[a-z0-9]/.test(slug) ? slug[0] : "x";

        const [sgRes, olaRes, tmdbSearchRes] = await Promise.allSettled([
          (!nmParam && query.length >= 2)
            ? fetch(`https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(slug)}.json`, {
                headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" },
                cf: { cacheTtl: 3600, cacheEverything: true }
              }).then(r => r.ok ? r.json() : null).catch(() => null)
            : Promise.resolve(null),
          (!nmParam && !tmdbParam && query.length >= 2)
            ? fetch(`https://v8.olamovies.mov/api/search?q=${encodeURIComponent(query)}&limit=50`, {
                headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36", "Accept": "application/json" },
                cf: { cacheTtl: 3600, cacheEverything: true }
              }).then(r => r.ok ? r.json() : null).catch(() => null)
            : Promise.resolve(null),
          (tmdbKey && !tmdbParam && query.length >= 2)
            ? fetch(`https://api.themoviedb.org/3/search/person?query=${encodeURIComponent(query)}&api_key=${encodeURIComponent(tmdbKey)}`, {
                cf: { cacheTtl: 3600, cacheEverything: true }
              }).then(r => r.ok ? r.json() : null).catch(() => null)
            : Promise.resolve(null)
        ]);

        const sgList = Array.isArray(sgRes.value?.d) ? sgRes.value.d : [];
        for (const h of sgList) {
          const hid = String(h?.id || "").trim().toLowerCase();
          if (!hid || hid.startsWith("/")) continue;
          if (/^nm\d+$/.test(hid)) {
            const hName = String(h.l || "").trim();
            if (!hName || (!nmParam && !nameMatchesTarget(hName))) continue;
            const pKey = `imdb_${hid}`;
            const rawHeadline = String(h.s || "").trim();
            const roles = extractRolesFromStr(rawHeadline);
            const kfItems = [];
            const kfMatch = rawHeadline.match(/^([^,]+),\s*(.+?)\s*(?:\((\d{4})[^)]*\))?$/);
            if (kfMatch?.[2]) {
              const kfTitle = kfMatch[2].trim();
              const kfYear = kfMatch[3] ? parseInt(kfMatch[3], 10) : null;
              const kfRole = roles[0] || kfMatch[1].trim();
              kfItems.push({ title: kfTitle, year: kfYear, role: kfRole });
              creditItems.push({
                title: kfTitle,
                year: Number.isFinite(kfYear) ? kfYear : null,
                type: null,
                poster: null,
                imdbRank: h.rank || null,
                matchedCreditRole: kfRole,
                personKey: pKey,
                personName: hName
              });
            }
            upsertPerson({
              key: pKey,
              imdbPersonId: hid,
              name: hName,
              photo: typeof h.i?.imageUrl === "string" ? h.i.imageUrl : null,
              headline: rawHeadline,
              roles,
              knownFor: kfItems,
              imdbRank: h.rank || null
            });
            personFound = true;
            if (!personName) {
              personName = hName;
              personId = hid;
              personRole = rawHeadline;
            }
          } else if (/^tt\d+$/.test(hid) && h.l) {
            seenImdb.add(hid);
            const qid = String(h.qid || h.q || "").toLowerCase();
            const isSeries = /series|tvmini|tv/i.test(qid) && !/movie/i.test(qid);
            titleItems.push({
              imdbId: hid,
              title: String(h.l).trim(),
              year: h.y ? Number(h.y) : null,
              type: isSeries ? "series" : (/movie|feature|short/.test(qid) ? "movie" : null),
              poster: typeof h.i?.imageUrl === "string" ? h.i.imageUrl : null,
              imdbRank: h.rank || null,
              cast: h.s ? String(h.s).split(",").map(s => s.trim()).filter(Boolean) : []
            });
          }
        }

        const olaList = Array.isArray(olaRes.value?.items) ? olaRes.value.items : [];
        for (const c of olaList) {
          if (!c || !c.title || typeof c.url !== "string") continue;
          const postImdb = String(c.poster || "").match(/\/posters\/(tt\d{6,10})\//i)?.[1]?.toLowerCase() || "";
          const isTv = /^\/(?:tv-series|tv-shows)\//i.test(c.url) || /tv\s*(?:series|shows)/i.test(String(c.category || ""));
          const rawYr = String(c.title).match(/\(\s*((?:19|20)\d{2})\b/)?.[1] || String(c.slug || "").match(/(?:^|-)((?:19|20)\d{2})(?:-|$)/)?.[1] || "";
          const yr = rawYr ? parseInt(rawYr, 10) : null;
          const cleaned = cleanReleaseTitle(c.title);
          if (!cleaned || /\b(?:collection|all movies|trilogy|quadrilogy)\b/i.test(c.title)) continue;
          creditItems.push({
            imdbId: postImdb || null,
            title: cleaned,
            year: yr,
            type: isTv ? "series" : (/^\/movies?\//i.test(c.url) || /\bmovies?\b/i.test(String(c.category || "")) ? "movie" : null),
            poster: (typeof c.poster === "string" && /^https:/i.test(c.poster)) ? c.poster : (typeof c.image === "string" && /^https:/i.test(c.image) ? c.image : null),
            rating: (typeof c.rating === "number" && c.rating > 0) ? Number(c.rating) : null,
            genres: c.category ? [String(c.category).replace(/\s*(?:TV Series|TV Shows|Movies)$/i, "").trim()].filter(Boolean) : []
          });
        }

        // Collect ALL matching TMDB people (and load combined credits + full bio for target person)
        const tmdbHits = [];
        if (tmdbKey) {
          if (tmdbParam) {
            tmdbHits.push({ id: tmdbParam, name: query || "" });
          } else {
            const pResults = Array.isArray(tmdbSearchRes.value?.results) ? tmdbSearchRes.value.results : [];
            for (const pHit of pResults.slice(0, 8)) {
              if (!pHit?.id || !pHit?.name || !nameMatchesTarget(pHit.name)) continue;
              tmdbHits.push(pHit);
            }
          }
          for (const pHit of tmdbHits.slice(0, 6)) {
            const kfs = (Array.isArray(pHit.known_for) ? pHit.known_for : []).map(x => {
              const t = x.title || x.name || "";
              const d = x.release_date || x.first_air_date || "";
              const yr = d ? parseInt(d.slice(0, 4), 10) : null;
              if (t) {
                creditItems.push({
                  title: t,
                  year: Number.isFinite(yr) ? yr : null,
                  type: x.media_type === "tv" ? "series" : "movie",
                  poster: x.poster_path ? `https://image.tmdb.org/t/p/w342${x.poster_path}` : null,
                  rating: x.vote_average ? Number(Number(x.vote_average).toFixed(1)) : null,
                  ratingVotes: x.vote_count || null,
                  popularity: x.popularity || null,
                  matchedCreditRole: pHit.known_for_department || "Cast",
                  personKey: `tmdb_${pHit.id}`,
                  personName: pHit.name
                });
              }
              return t ? { title: t, year: Number.isFinite(yr) ? yr : null, role: pHit.known_for_department || "" } : null;
            }).filter(Boolean);
            // Match into existing IMDb profile only if single unique match with same name and overlapping known-for or solo hit
            const pNorm = normMediaTitle(pHit.name);
            const sameImdb = [...peopleMap.values()].filter(x => x.imdbPersonId && normMediaTitle(x.name) === pNorm);
            let targetKey = `tmdb_${pHit.id}`;
            if (sameImdb.length === 1 && tmdbHits.filter(h => normMediaTitle(h.name) === pNorm).length <= 1) {
              targetKey = sameImdb[0].key;
            } else if (sameImdb.length > 1) {
              const kfMatched = sameImdb.find(im => im.knownFor.some(ik => kfs.some(tk => normMediaTitle(tk.title) === normMediaTitle(ik.title))));
              if (kfMatched) targetKey = kfMatched.key;
            }
            upsertPerson({
              key: targetKey,
              tmdbPersonId: pHit.id,
              name: pHit.name || query,
              photo: pHit.profile_path ? `https://image.tmdb.org/t/p/w185${pHit.profile_path}` : null,
              roles: pHit.known_for_department ? [pHit.known_for_department] : [],
              knownFor: kfs,
              popularity: pHit.popularity || 0
            });
            personFound = true;
            if (!personName && pHit.name) personName = pHit.name;
          }

          // Deep-fetch primary TMDB person details + combined credits
          const primaryTmdb = tmdbParam || tmdbHits[0]?.id || 0;
          if (primaryTmdb) {
            try {
              const detRes = await fetch(`https://api.themoviedb.org/3/person/${primaryTmdb}?append_to_response=combined_credits,external_ids&api_key=${encodeURIComponent(tmdbKey)}`, {
                cf: { cacheTtl: 3600, cacheEverything: true }
              });
              const dJson = detRes.ok ? await detRes.json().catch(() => null) : null;
              if (dJson?.id) {
                const extImdb = dJson.external_ids?.imdb_id && /^nm\d+$/i.test(dJson.external_ids.imdb_id) ? dJson.external_ids.imdb_id.toLowerCase() : null;
                const pKey = (extImdb && peopleMap.has(`imdb_${extImdb}`)) ? `imdb_${extImdb}` : `tmdb_${dJson.id}`;
                const crCast = Array.isArray(dJson.combined_credits?.cast) ? dJson.combined_credits.cast : [];
                const crCrew = Array.isArray(dJson.combined_credits?.crew) ? dJson.combined_credits.crew : [];
                const roleSet = new Set();
                if (dJson.known_for_department) roleSet.add(dJson.known_for_department);
                if (crCast.length) roleSet.add("Actor");
                crCrew.forEach(c => { if (c?.job) roleSet.add(c.job); });
                upsertPerson({
                  key: pKey,
                  imdbPersonId: extImdb,
                  tmdbPersonId: dJson.id,
                  name: dJson.name,
                  photo: dJson.profile_path ? `https://image.tmdb.org/t/p/w185${dJson.profile_path}` : null,
                  bio: cleanMovieReqText(dJson.biography || "", 520),
                  birthday: dJson.birthday || "",
                  deathday: dJson.deathday || "",
                  birthPlace: dJson.place_of_birth || "",
                  roles: [...roleSet].slice(0, 6),
                  popularity: dJson.popularity || 0
                });
                personFound = true;
                personName = personName || dJson.name || "";
                const allCr = [...crCast, ...crCrew];
                allCr.sort((a, b) => (b.popularity || 0) - (a.popularity || 0) || (b.vote_count || 0) - (a.vote_count || 0));
                for (const x of allCr.slice(0, 60)) {
                  const t = x.title || x.name || "";
                  if (!t) continue;
                  const d = x.release_date || x.first_air_date || "";
                  creditItems.push({
                    title: t,
                    year: d ? parseInt(d.slice(0, 4), 10) : null,
                    type: x.media_type === "tv" ? "series" : "movie",
                    poster: x.poster_path ? `https://image.tmdb.org/t/p/w342${x.poster_path}` : null,
                    rating: x.vote_average ? Number(Number(x.vote_average).toFixed(1)) : null,
                    ratingVotes: x.vote_count || null,
                    popularity: x.popularity || null,
                    matchedCreditRole: x.job || (x.character ? `as ${x.character}` : "Cast"),
                    personKey: pKey,
                    personName: dJson.name || personName
                  });
                }
              }
            } catch {}
          }
        }

        // Enrich target IMDb person (nmParam OR top IMDb person hit) via IMDb name page JSON-LD (cached 24h at edge)
        const targetNm = nmParam || ([...peopleMap.values()].find(p => p.imdbPersonId)?.imdbPersonId || "");
        if (targetNm) {
          try {
            const nmCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
            const nmTimer = nmCtrl ? setTimeout(() => nmCtrl.abort(), 2600) : 0;
            const nmRes = await fetch(`https://www.imdb.com/name/${targetNm}/`, {
              headers: {
                "User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
                "Accept-Language": "en-US,en;q=0.9"
              },
              signal: nmCtrl ? nmCtrl.signal : undefined,
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (nmTimer) clearTimeout(nmTimer);
            if (nmRes.status === 200) {
              const nmHtml = await nmRes.text();
              if (nmHtml && nmHtml.length > 600) {
                const pKey = `imdb_${targetNm}`;
                const ldMatch = nmHtml.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/i);
                let ldObj = null;
                if (ldMatch?.[1]) {
                  try { ldObj = JSON.parse(ldMatch[1]); } catch {}
                }
                const jobs = Array.isArray(ldObj?.jobTitle) ? ldObj.jobTitle : (typeof ldObj?.jobTitle === "string" ? [ldObj.jobTitle] : []);
                const bpMatch = nmHtml.match(/"birthLocation":\{"text":"([^"]{2,90})"/i);
                const awMatch = nmHtml.match(/"wins":\{"total":(\d+)\}[^}]*"nominations":\{"total":(\d+)\}/i);
                const awText = awMatch ? `${awMatch[1]} wins & ${awMatch[2]} nominations` : "";
                upsertPerson({
                  key: pKey,
                  imdbPersonId: targetNm,
                  name: ldObj?.name || peopleMap.get(pKey)?.name || query || targetNm,
                  photo: (typeof ldObj?.image === "string" ? ldObj.image : null),
                  bio: cleanMovieReqText(ldObj?.description || "", 520),
                  birthday: ldObj?.birthDate || "",
                  deathday: ldObj?.deathDate || "",
                  birthPlace: bpMatch?.[1] || "",
                  awards: awText,
                  roles: jobs
                });
                personFound = true;
                personName = personName || ldObj?.name || "";
                personId = personId || targetNm;

                // Extract __NEXT_DATA__ filmography titles cleanly (up to 60 unique tt IDs)
                const nextMatch = nmHtml.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
                if (nextMatch?.[1]) {
                  try {
                    const nextObj = JSON.parse(nextMatch[1]);
                    const mc = nextObj?.props?.pageProps?.mainColumnData || {};
                    const seenTt = new Set();
                    const pushTitleNode = (node, roleHint) => {
                      const tt = node?.id && /^tt\d{6,10}$/i.test(node.id) ? node.id.toLowerCase() : "";
                      const t = node?.titleText?.text || node?.originalTitleText?.text || "";
                      if (!tt || !t || seenTt.has(tt)) return;
                      seenTt.add(tt);
                      const tType = String(node?.titleType?.id || "").toLowerCase();
                      const isTv = tType.includes("series") || tType.includes("tvmini");
                      creditItems.push({
                        imdbId: tt,
                        title: t.trim(),
                        year: node?.releaseYear?.year ? Number(node.releaseYear.year) : null,
                        type: isTv ? "series" : (tType === "movie" || tType === "short" ? "movie" : null),
                        poster: node?.primaryImage?.url || null,
                        rating: node?.ratingsSummary?.aggregateRating ? Number(node.ratingsSummary.aggregateRating) : null,
                        ratingVotes: node?.ratingsSummary?.voteCount || null,
                        genres: Array.isArray(node?.titleGenres?.genres) ? node.titleGenres.genres.map(g => g?.genre?.text).filter(Boolean).slice(0, 3) : [],
                        matchedCreditRole: roleHint || jobs[0] || "Credits",
                        personKey: pKey,
                        personName: ldObj?.name || personName
                      });
                    };
                    for (const e of (mc?.knownFor?.edges || mc?.knownForFeature?.edges || [])) {
                      const cr = e?.node?.credit || e?.node;
                      const cat = cr?.category?.text || e?.node?.creditGroup?.text || "";
                      pushTitleNode(cr?.title || e?.node?.title, cat);
                    }
                    const crEdges = mc?.releasedCredits?.edges || mc?.creditsV2?.edges || [];
                    for (const grp of crEdges) {
                      const catText = grp?.node?.category?.text || "";
                      const items = grp?.node?.credits?.edges || grp?.node?.credits || [];
                      for (const it of items) {
                        const cr = it?.node || it;
                        const ch = cr?.characters?.[0]?.name ? `as ${cr.characters[0].name}` : "";
                        pushTitleNode(cr?.title, ch ? `${catText || "Cast"} (${ch})` : catText);
                        if (seenTt.size >= 60) break;
                      }
                      if (seenTt.size >= 60) break;
                    }
                  } catch {}
                }
              }
            }
          } catch {}
        }

        const peopleList = [...peopleMap.values()].sort((a, b) => {
          const ae = normMediaTitle(a.name) === nTarget ? 1 : 0;
          const be = normMediaTitle(b.name) === nTarget ? 1 : 0;
          if (ae !== be) return be - ae;
          return (a.imdbRank || 9e6) - (b.imdbRank || 9e6) || (b.popularity || 0) - (a.popularity || 0);
        }).slice(0, 12);

        const hasAny = Boolean(personFound || peopleList.length || titleItems.length || creditItems.length);
        const ttl = hasAny ? 3600 : 300;
        const payload = {
          success: true,
          personFound,
          personName,
          personId,
          personRole,
          people: peopleList,
          titleItems,
          creditItems
        };
        const respToCache = new Response(JSON.stringify(payload), {
          status: 200,
          headers: { ...JSON_HEADERS, "Cache-Control": `public, max-age=${ttl}` }
        });
        if (edgeCache) await edgeCache.put(edgeCacheKey, respToCache.clone()).catch(() => {});
        return new Response(respToCache.body, {
          status: 200,
          headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` }
        });
      }

      if (action === "show_credits") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const rawId = cleanMovieReqText(url.searchParams.get("id") || "", 20).toLowerCase();
        const tmdbParam = cleanMovieReqText(url.searchParams.get("tmdb") || "", 16).replace(/\D/g, "");
        let imdbId = /^tt\d{6,10}$/.test(rawId) ? rawId : "";
        const typeParam = cleanMovieReqText(url.searchParams.get("t") || "", 16).toLowerCase();
        if (!imdbId && !tmdbParam) return json({ error: "Valid IMDb or TMDB ID required" }, 400, cors);

        const edgeCacheKey = new Request(`https://show-credits-cache.internal/v3?id=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(tmdbParam)}&t=${encodeURIComponent(typeParam)}`);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        if (edgeCache) {
          const cachedRes = await edgeCache.match(edgeCacheKey).catch(() => null);
          if (cachedRes) {
            const out = new Response(cachedRes.body, cachedRes);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }

        const castPersonKey = (val) => normMediaTitle(val).replace(/\b([a-z])\s+(?=[a-z]\b)/g, "$1");
        const normImg = (u) => {
          const cl = cleanMovieReqUrl(u);
          if (!cl) return "";
          if (/media-amazon\.com\/images\/M\//i.test(cl)) {
            return cl.replace(/(@?\._V1_)[^/]*\.(jpg|jpeg|png|webp)$/i, "$1QL75_UX240_.$2");
          }
          return cl;
        };
        const creditMap = new Map();
        const dirMap = new Map();
        const writMap = new Map();
        const sources = [];
        const addSourceTag = (s) => { if (s && !sources.includes(s)) sources.push(s); };
        const pushCredit = (nameRaw, roleRaw = "", photoRaw = "") => {
          const name = cleanMovieReqText(decodeOlaText(nameRaw), 64);
          if (!name || /^(?:unknown|various|none|n\/a)$/i.test(name)) return;
          const k = castPersonKey(name);
          if (!k) return;
          const role = cleanMovieReqText(decodeOlaText(roleRaw), 64).replace(/\s*\(uncredited\)/gi, "").trim();
          const ph = normImg(photoRaw);
          const prev = creditMap.get(k);
          if (!prev) {
            creditMap.set(k, { name, role, photo: ph || null, photos: ph ? [ph] : [] });
          } else {
            if (ph && !prev.photos.includes(ph)) {
              prev.photos.push(ph);
              if (!prev.photo) prev.photo = ph;
            }
            if (role && (!prev.role || /^(?:cast|actor|actress)$/i.test(prev.role))) {
              prev.role = role;
            } else if (role && prev.role && castPersonKey(role) !== castPersonKey(prev.role)) {
              const nr = castPersonKey(prev.role), ni = castPersonKey(role);
              if (ni.includes(nr) && role.length <= 56) prev.role = role;
              else if (!nr.includes(ni) && `${prev.role} · ${role}`.length <= 64) prev.role = `${prev.role} · ${role}`;
            }
          }
          if (/director/i.test(role) && !dirMap.has(k)) dirMap.set(k, name);
          if (/(?:writer|creator|screenplay|story)/i.test(role) && !writMap.has(k)) writMap.set(k, name);
        };

        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        const wantsSeries = typeParam === "series" || typeParam === "anime" || typeParam === "tv";
        const hdrs = {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9"
        };
        const tmdbExtra = { certs: [], ratings: [] };

        await Promise.allSettled([
          // 1. TMDB official details + credits (status, seasons, votes, certs, IMDb ID cross-link)
          (tmdbKey ? (async () => {
            let tType = wantsSeries ? "tv" : (typeParam === "movie" ? "movie" : "");
            let tId = tmdbParam ? Number(tmdbParam) : 0;
            if (!tId && imdbId) {
              const fRes = await fetch(`https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?external_source=imdb_id&api_key=${encodeURIComponent(tmdbKey)}`, {
                cf: { cacheTtl: 86400, cacheEverything: true }
              });
              if (fRes.ok) {
                const fj = await fRes.json().catch(() => null);
                const tv = fj?.tv_results?.[0], mov = fj?.movie_results?.[0];
                tType = (wantsSeries && tv?.id) ? "tv" : ((!wantsSeries && mov?.id) ? "movie" : (tv?.id ? "tv" : (mov?.id ? "movie" : "")));
                tId = tType === "tv" ? Number(tv?.id || 0) : Number(mov?.id || 0);
              }
            }
            if (!tId) return;
            if (!tType) tType = wantsSeries ? "tv" : "movie";
            tmdbExtra.tmdbId = tId;
            tmdbExtra.type = tType === "tv" ? "series" : "movie";
            const detEp = tType === "tv"
              ? `https://api.themoviedb.org/3/tv/${tId}?append_to_response=aggregate_credits,external_ids,content_ratings,images&api_key=${encodeURIComponent(tmdbKey)}`
              : `https://api.themoviedb.org/3/movie/${tId}?append_to_response=credits,external_ids,release_dates,images&api_key=${encodeURIComponent(tmdbKey)}`;
            const detRes = await fetch(detEp, { cf: { cacheTtl: 21600, cacheEverything: true } });
            if (!detRes.ok) return;
            const dj = await detRes.json().catch(() => null);
            if (!dj?.id) return;
            addSourceTag("TMDB");
            const extImdb = String(dj?.external_ids?.imdb_id || "").trim().toLowerCase();
            if (!imdbId && /^tt\d{6,10}$/.test(extImdb)) imdbId = extImdb;
            if (dj.title || dj.name) tmdbExtra.title = String(dj.title || dj.name).trim();
            if (dj.status) tmdbExtra.statusRaw = String(dj.status).trim();
            if (dj.overview) tmdbExtra.plot = String(dj.overview).trim();
            if (dj.tagline) tmdbExtra.tagline = String(dj.tagline).trim();
            const relDate = String(dj.first_air_date || dj.release_date || "");
            const yStart = /^\d{4}/.test(relDate) ? Number(relDate.slice(0, 4)) : null;
            const lastDate = String(dj.last_air_date || "");
            const isEnded = /ended|canceled/i.test(String(dj.status || ""));
            const yEnd = (isEnded && /^\d{4}/.test(lastDate)) ? Number(lastDate.slice(0, 4)) : null;
            if (yStart) {
              tmdbExtra.year = yStart;
              tmdbExtra.releaseInfo = tType === "tv"
                ? (yEnd ? `${yStart}–${yEnd}` : (/returning|production|planned/i.test(String(dj.status || "")) ? `${yStart}–` : String(yStart)))
                : String(yStart);
            }
            if (yEnd) tmdbExtra.endYear = yEnd;
            if (tType === "tv") {
              if (Number(dj.number_of_seasons) > 0) tmdbExtra.seasonsCount = Number(dj.number_of_seasons);
              if (Number(dj.number_of_episodes) > 0) tmdbExtra.episodesCount = Number(dj.number_of_episodes);
              const rt = Array.isArray(dj.episode_run_time) && dj.episode_run_time[0] ? Number(dj.episode_run_time[0]) : Number(dj.last_episode_to_air?.runtime || 0);
              if (rt > 0) tmdbExtra.runtime = `${rt}m`;
            } else if (Number(dj.runtime) > 0) {
              tmdbExtra.runtime = `${Number(dj.runtime)}m`;
            }
            if (Array.isArray(dj.genres)) tmdbExtra.genres = dj.genres.map(g => g?.name).filter(Boolean).slice(0, 4);
            if (Array.isArray(dj.origin_country) && dj.origin_country.length) tmdbExtra.countries = dj.origin_country.slice(0, 3);
            else if (Array.isArray(dj.production_countries) && dj.production_countries.length) tmdbExtra.countries = dj.production_countries.map(c => c?.iso_3166_1 || c?.name).filter(Boolean).slice(0, 3);
            if (Array.isArray(dj.spoken_languages) && dj.spoken_languages.length) tmdbExtra.languages = dj.spoken_languages.map(l => l?.english_name || l?.name).filter(Boolean).slice(0, 3);
            if (dj.vote_average && Number(dj.vote_average) > 0 && Number(dj.vote_average) <= 10) {
              const tVal = Number(Number(dj.vote_average).toFixed(1));
              tmdbExtra.rating = tVal;
              tmdbExtra.ratingSource = "TMDB";
              tmdbExtra.ratings.push({ source: "TMDB", value: tVal });
              if (Number(dj.vote_count) > 0) tmdbExtra.ratingVotes = Number(dj.vote_count);
            }
            if (tType === "tv" && Array.isArray(dj?.content_ratings?.results)) {
              for (const cc of ["IN", "US", "GB", "AU", "CA"]) {
                const hit = dj.content_ratings.results.find(r => r?.iso_3166_1 === cc && r?.rating);
                if (hit?.rating) tmdbExtra.certs.push({ val: hit.rating, src: `TMDB ${cc}` });
              }
            } else if (tType === "movie" && Array.isArray(dj?.release_dates?.results)) {
              for (const cc of ["IN", "US", "GB", "AU", "CA"]) {
                const row = dj.release_dates.results.find(r => r?.iso_3166_1 === cc);
                const cert = (row?.release_dates || []).map(x => x?.certification).find(Boolean);
                if (cert) tmdbExtra.certs.push({ val: cert, src: `TMDB ${cc}` });
              }
            }
            const scPosters = [];
            if (dj.poster_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(dj.poster_path)) {
              scPosters.push(`https://image.tmdb.org/t/p/w500${dj.poster_path}`);
            }
            for (const p of (Array.isArray(dj?.images?.posters) ? dj.images.posters : []).filter(p => !p?.aspect_ratio || p.aspect_ratio < 0.92).slice(0, 24)) {
              if (p?.file_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(p.file_path)) {
                const u = `https://image.tmdb.org/t/p/w500${p.file_path}`;
                if (!scPosters.includes(u)) scPosters.push(u);
              }
            }
            const scBgs = [];
            if (dj.backdrop_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(dj.backdrop_path)) {
              scBgs.push(`https://image.tmdb.org/t/p/w780${dj.backdrop_path}`);
            }
            for (const b of (Array.isArray(dj?.images?.backdrops) ? dj.images.backdrops : []).slice(0, 24)) {
              if (b?.aspect_ratio && b.aspect_ratio < 1.15) continue;
              if (b?.file_path && /^\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(b.file_path)) {
                const u = `https://image.tmdb.org/t/p/w780${b.file_path}`;
                if (!scBgs.includes(u)) scBgs.push(u);
              }
            }
            if (scPosters.length) { tmdbExtra.poster = scPosters[0]; tmdbExtra.posters = scPosters; }
            if (scBgs.length) { tmdbExtra.background = scBgs[0]; tmdbExtra.backgrounds = scBgs; }
            const cj = tType === "tv" ? dj.aggregate_credits : dj.credits;
            const cArr = Array.isArray(cj?.cast) ? cj.cast : [];
            const krArr = Array.isArray(cj?.crew) ? cj.crew : [];
            for (const c of cArr.slice(0, 140)) {
              const ch = c?.character || (Array.isArray(c?.roles) ? c.roles.map(r => r?.character).filter(Boolean).slice(0, 2).join(" / ") : "");
              pushCredit(c?.name, ch || "Cast", c?.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : "");
            }
            for (const cr of krArr.slice(0, 80)) {
              const job = cr?.job || (Array.isArray(cr?.jobs) ? cr.jobs.map(j => j?.job).find(Boolean) : "");
              if (/^(?:director|writer|screenplay|story|creator|executive producer|producer)$/i.test(String(job || ""))) {
                pushCredit(cr?.name, job, cr?.profile_path ? `https://image.tmdb.org/t/p/w185${cr.profile_path}` : "");
              }
            }
          })().catch(() => {}) : Promise.resolve()),

          // 2. TVMaze show cast + crew (free, includes portraits & characters)
          (async () => {
            const lk = await fetch(`https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`, {
              signal: AbortSignal.timeout(2200),
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!lk.ok) return;
            const show = await lk.json().catch(() => null);
            if (!show?.id) return;
            const fullRes = await fetch(`https://api.tvmaze.com/shows/${show.id}?embed[]=cast&embed[]=crew`, {
              signal: AbortSignal.timeout(2200),
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!fullRes.ok) return;
            const full = await fullRes.json().catch(() => null);
            const emb = full?._embedded || {};
            if (Array.isArray(emb.cast) && emb.cast.length) addSourceTag("TVMaze");
            for (const c of (Array.isArray(emb.cast) ? emb.cast : []).slice(0, 140)) {
              pushCredit(c?.person?.name, c?.character?.name || "Cast", c?.person?.image?.medium || c?.person?.image?.original || "");
            }
            for (const cr of (Array.isArray(emb.crew) ? emb.crew : []).slice(0, 60)) {
              pushCredit(cr?.person?.name, cr?.type || "Crew", cr?.person?.image?.medium || cr?.person?.image?.original || "");
            }
          })().catch(() => {}),

          // 3. Wikidata SPARQL (free, never WAF-blocked, Wikimedia Commons portraits + roles)
          (!imdbId ? Promise.resolve() : (async () => {
            const sparql = `SELECT ?pLabel ?roleLabel ?charLabel ?img WHERE { ?item wdt:P345 "${imdbId}" . { ?item p:P161 ?st . ?st ps:P161 ?p . OPTIONAL { ?st pq:P453 ?char } BIND("Cast" AS ?role) } UNION { ?item wdt:P57 ?p . BIND("Director" AS ?role) } UNION { ?item wdt:P58 ?p . BIND("Writer" AS ?role) } OPTIONAL { ?p wdt:P18 ?img } SERVICE wikibase:label { bd:serviceParam wikibase:language "en,hi" . } } LIMIT 140`;
            const wdRes = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`, {
              headers: { "Accept": "application/sparql-results+json", "User-Agent": "CineSpaceBot/1.0" },
              signal: AbortSignal.timeout(2400),
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!wdRes.ok) return;
            const wd = await wdRes.json().catch(() => null);
            const rows = Array.isArray(wd?.results?.bindings) ? wd.results.bindings : [];
            if (rows.length) addSourceTag("Wikidata");
            for (const b of rows) {
              const pName = b?.pLabel?.value || "";
              if (!pName || /^Q\d+$/i.test(pName)) continue;
              const cRole = b?.charLabel?.value && !/^Q\d+$/i.test(b.charLabel.value) ? b.charLabel.value : (b?.roleLabel?.value || "Cast");
              let imgU = b?.img?.value || "";
              if (imgU && /^http:\/\//i.test(imgU)) imgU = imgU.replace(/^http:\/\//i, "https://");
              if (imgU && imgU.includes("Special:FilePath") && !imgU.includes("width=")) imgU += (imgU.includes("?") ? "&" : "?") + "width=240";
              pushCredit(pName, cRole, imgU);
            }
          })().catch(() => {})),

          // 4. IMDb /fullcredits/ HTML (best-effort when not WAF 202)
          (!imdbId ? Promise.resolve() : (async () => {
            const fcRes = await fetch(`https://www.imdb.com/title/${imdbId}/fullcredits/`, {
              headers: { ...hdrs, "Accept": "text/html,application/xhtml+xml" },
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!fcRes.ok) return;
            const html = await fcRes.text();
            if (!html || html.length < 2500) return;
            let gotAny = false;
            const ndMatch = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
            if (ndMatch?.[1]) {
              try {
                const nd = JSON.parse(ndMatch[1]);
                const cats = nd?.props?.pageProps?.contentData?.categories || nd?.props?.pageProps?.categories || [];
                for (const cat of (Array.isArray(cats) ? cats : [])) {
                  const catName = String(cat?.name || cat?.id || "");
                  const isDir = /director/i.test(catName), isWrit = /writer|creator/i.test(catName);
                  const items = cat?.section?.items || [];
                  for (const it of items.slice(0, 120)) {
                    const nm = it?.rowTitle || it?.nameText || "";
                    const ch = it?.characters?.[0] || it?.attributes || (isDir ? "Director" : (isWrit ? "Writer" : "Cast"));
                    const im = it?.imageProps?.imageModel?.url || "";
                    if (nm) { pushCredit(nm, ch, im); gotAny = true; }
                  }
                }
              } catch {}
            }
            const rows = html.match(/<tr[^>]*class="(?:odd|even)"[\s\S]*?<\/tr>/gi) || [];
            for (const row of rows.slice(0, 140)) {
              const nmM = row.match(/<a[^>]+href="\/name\/nm\d+[^"]*"[^>]*>\s*([^<]{2,64})\s*<\/a>/i) || row.match(/alt="([^"]{2,64})"[^>]+title="/i);
              if (!nmM?.[1]) continue;
              const imgM = row.match(/loadlate="([^"]+)"/i) || row.match(/<img[^>]+src="(https:\/\/m\.media-amazon\.com\/images\/M\/[^"]+)"/i);
              const chM = row.match(/class="character"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i) || row.match(/class="character"[^>]*>([\s\S]*?)<\/td>/i);
              const roleTxt = chM?.[1] ? chM[1].replace(/<[^>]+>/g, " ").replace(/\(\d+\s*episodes?.*?\)/gi, "").replace(/\s+/g, " ").trim() : "Cast";
              pushCredit(nmM[1], roleTxt, imgM?.[1] || "");
              gotAny = true;
            }
            if (gotAny) addSourceTag("IMDb");
          })().catch(() => {}))
        ]);

        const castDetailed = [...creditMap.values()].slice(0, 180);
        const payload = {
          success: true,
          imdbId,
          ...tmdbExtra,
          castDetailed,
          directors: [...dirMap.values()],
          writers: [...writMap.values()],
          sources
        };
        const ttl = (castDetailed.length || tmdbExtra.tmdbId) ? 21600 : 300;
        const respToCache = new Response(JSON.stringify(payload), {
          status: 200,
          headers: { ...JSON_HEADERS, "Cache-Control": `public, max-age=${ttl}` }
        });
        if (edgeCache) await edgeCache.put(edgeCacheKey, respToCache.clone()).catch(() => {});
        return new Response(respToCache.body, {
          status: 200,
          headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` }
        });
      }

      if (action === "cast_photos") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const rawNames = String(url.searchParams.get("names") || "").split("|").map(s => cleanMovieReqText(s, 64)).filter(Boolean).slice(0, 30);
        if (!rawNames.length) return json({ error: "Names required" }, 400, cors);

        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        const photos = {};
        const missingNames = [];

        // Check per-person Edge Cache so 1 failed actor never poisons 24h cache for other actors
        await Promise.allSettled(rawNames.map(async (name) => {
          const nTarget = normMediaTitle(name);
          if (!nTarget) return;
          if (edgeCache) {
            const cKey = new Request(`https://cast-photos-cache.internal/v2?p=${encodeURIComponent(nTarget)}`);
            const hit = await edgeCache.match(cKey).catch(() => null);
            if (hit) {
              const d = await hit.json().catch(() => null);
              if (d?.url) { photos[name] = d.url; return; }
            }
          }
          missingNames.push(name);
        }));

        if (missingNames.length) {
          // 1. Batched Wikipedia pageimages (single request across all uncached names)
          const wikiBatchPromise = fetch(
            `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(missingNames.join("|"))}&prop=pageimages&pithumbsize=240&redirects=1&format=json`,
            { headers: { "User-Agent": "CineSpaceBot/1.0" }, cf: { cacheTtl: 86400, cacheEverything: true } }
          ).then(r => r.ok ? r.json() : null).catch(() => null);

          const wikiRes = await wikiBatchPromise;
          if (wikiRes?.query?.pages) {
            const q = wikiRes.query, normM = new Map(), redirM = new Map();
            (q.normalized || []).forEach(n => normM.set(n.to, n.from));
            (q.redirects || []).forEach(r => redirM.set(r.to, r.from));
            for (const p of Object.values(q.pages)) {
              const src = cleanMovieReqUrl(p?.thumbnail?.source || "");
              if (!src) continue;
              const tgs = new Set([p.title]);
              if (redirM.has(p.title)) tgs.add(redirM.get(p.title));
              for (const t of [...tgs]) if (normM.has(t)) tgs.add(normM.get(t));
              for (const nm of missingNames) {
                const nt = normMediaTitle(nm);
                if ([...tgs].some(t => normMediaTitle(String(t).replace(/\s*\([^)]*\)/g, "")) === nt)) {
                  if (!photos[nm]) photos[nm] = src;
                }
              }
            }
          }

          // 2. Per-person IMDb Suggestion -> TMDB -> TVMaze People fallback for remaining missing names
          await Promise.allSettled(missingNames.map(async (name) => {
            if (photos[name]) return;
            const nTarget = normMediaTitle(name);
            if (!nTarget) return;
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 64) || "a";
            const firstChar = /^[a-z0-9]/.test(slug) ? slug[0] : "x";
            let foundUrl = "";
            try {
              const sg = await fetch(`https://v3.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(slug)}.json`, {
                headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" },
                cf: { cacheTtl: 86400, cacheEverything: true }
              }).then(r => r.ok ? r.json() : null).catch(() => null);
              const list = (Array.isArray(sg?.d) ? sg.d : []).filter(h => /^nm\d+$/i.test(String(h?.id || "")) && typeof h?.i?.imageUrl === "string");
              const exact = list.find(h => normMediaTitle(h.l || "") === nTarget)
                || list.find(h => normMediaTitle(h.l || "").startsWith(nTarget + " "))
                || list[0];
              if (exact?.i?.imageUrl) {
                foundUrl = String(exact.i.imageUrl).replace(/(@?\._V1_)[^/]*\.(jpg|jpeg|png|webp)$/i, "$1QL75_UX240_.$2");
              }
            } catch {}
            if (!foundUrl && tmdbKey) {
              try {
                const tr = await fetch(`https://api.themoviedb.org/3/search/person?query=${encodeURIComponent(name)}&api_key=${encodeURIComponent(tmdbKey)}`, {
                  cf: { cacheTtl: 86400, cacheEverything: true }
                }).then(r => r.ok ? r.json() : null).catch(() => null);
                const pList = (Array.isArray(tr?.results) ? tr.results : []).filter(p => p?.profile_path);
                const hit = pList.find(p => normMediaTitle(p.name || "") === nTarget) || pList[0];
                if (hit?.profile_path) foundUrl = `https://image.tmdb.org/t/p/w185${hit.profile_path}`;
              } catch {}
            }
            if (!foundUrl) {
              try {
                const tvRes = await fetch(`https://api.tvmaze.com/search/people?q=${encodeURIComponent(name)}`, {
                  cf: { cacheTtl: 86400, cacheEverything: true }
                }).then(r => r.ok ? r.json() : null).catch(() => null);
                const tvList = (Array.isArray(tvRes) ? tvRes : []).filter(x => x?.person?.image?.medium);
                const tvHit = tvList.find(x => normMediaTitle(x.person.name || "") === nTarget) || tvList[0];
                if (tvHit?.person?.image?.medium) foundUrl = cleanMovieReqUrl(tvHit.person.image.medium) || "";
              } catch {}
            }
            if (foundUrl) photos[name] = foundUrl;
          }));

          if (edgeCache) {
            for (const [nm, pUrl] of Object.entries(photos)) {
              const nTarget = normMediaTitle(nm);
              if (!nTarget || !pUrl) continue;
              const cKey = new Request(`https://cast-photos-cache.internal/v2?p=${encodeURIComponent(nTarget)}`);
              await edgeCache.put(cKey, new Response(JSON.stringify({ url: pUrl }), {
                headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" }
              })).catch(() => {});
            }
          }
        }

        const ttl = Object.keys(photos).length ? 3600 : 120;
        return new Response(JSON.stringify({ success: true, photos }), {
          status: 200,
          headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` }
        });
      }

      if (action === "trending_feed") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        const edgeKey = new Request("https://trending-cache.internal/v3/tmdb-daily-and-theaters");
        if (edgeCache) {
          const cachedRes = await edgeCache.match(edgeKey).catch(() => null);
          if (cachedRes) {
            const out = new Response(cachedRes.body, cachedRes);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        if (!tmdbKey) return json({ success: false, error: "TMDB trend source unavailable" }, 503, cors);
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4800);
        try {
          const fetchTmdbList = async (path) => {
            try {
              const response = await fetch(`https://api.themoviedb.org/3/${path}${path.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(tmdbKey)}`, {
                headers: { "Accept": "application/json" }, signal: ctrl.signal,
                cf: { cacheTtl: 1800, cacheEverything: true }
              });
              return response.ok ? await response.json().catch(() => null) : null;
            } catch { return null; }
          };
          const [dailyRaw, indiaCinemaRaw, worldCinemaRaw] = await Promise.all([
            fetchTmdbList("trending/all/day?language=en-US"),
            fetchTmdbList("movie/now_playing?language=en-IN&region=IN&page=1"),
            fetchTmdbList("movie/now_playing?language=en-US&region=US&page=1")
          ]);
          const mapItem = (x, index, mediaType, sourceName) => {
            const title = String(x?.title || x?.name || "").trim();
            if (!x?.id || !title || x.adult === true) return null;
            const poster = x.poster_path ? `https://image.tmdb.org/t/p/w342${x.poster_path}` : "";
            const backdrop = x.backdrop_path ? `https://image.tmdb.org/t/p/w780${x.backdrop_path}` : "";
            const date = String(x.release_date || x.first_air_date || "");
            const score = Number(x.vote_average || 0), votes = Number(x.vote_count || 0);
            return {
              uid: `tmdb_${mediaType}_${x.id}`, tmdbId: Number(x.id) || null, title,
              type: mediaType === "tv" ? "series" : "movie",
              year: /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : null,
              poster: poster || backdrop, posterPool: poster ? [poster] : (backdrop ? [backdrop] : []),
              background: backdrop || null, backgrounds: backdrop ? [backdrop] : [],
              rating: score > 0 && score <= 10 ? score : null,
              ratingSource: score > 0 && score <= 10 ? "TMDB" : null,
              ratingVotes: votes > 0 ? votes : null, plot: String(x.overview || ""),
              trendingRank: index + 1, sources: [sourceName]
            };
          };
          const items = (Array.isArray(dailyRaw?.results) ? dailyRaw.results : [])
            .filter(x => x?.media_type === "movie" || x?.media_type === "tv")
            .slice(0, 20).map((x, i) => mapItem(x, i, x.media_type, "TMDB Daily Trending")).filter(Boolean);
          const theatricalIndia = (Array.isArray(indiaCinemaRaw?.results) ? indiaCinemaRaw.results : [])
            .slice(0, 20).map((x, i) => mapItem(x, i, "movie", "TMDB India Theaters")).filter(Boolean);
          const theatricalWorld = (Array.isArray(worldCinemaRaw?.results) ? worldCinemaRaw.results : [])
            .slice(0, 20).map((x, i) => mapItem(x, i, "movie", "TMDB World Theaters")).filter(Boolean);
          if (!items.length && !theatricalIndia.length && !theatricalWorld.length) return json({ success: false, error: "TMDB trend source unavailable" }, 503, cors);
          const allTrendObjs = [...items.slice(0, 14), ...theatricalIndia.slice(0, 10), ...theatricalWorld.slice(0, 10)];
          const uniqueExternalKeys = [...new Map(allTrendObjs.filter(x => x?.tmdbId && !x.imdbId).map(x => [`${x.type === "series" ? "tv" : "movie"}_${x.tmdbId}`, { t: x.type === "series" ? "tv" : "movie", id: x.tmdbId }])).values()].slice(0, 26);
          const extIdMap = new Map();
          await Promise.race([
            Promise.allSettled(uniqueExternalKeys.map(async k => {
              const ex = await fetchTmdbList(`${k.t}/${k.id}/external_ids`);
              const ii = String(ex?.imdb_id || "").trim().toLowerCase();
              if (/^tt\d{6,10}$/.test(ii)) extIdMap.set(`${k.t}_${k.id}`, ii);
            })),
            new Promise(r => setTimeout(r, 2200))
          ]);
          for (const x of [...items, ...theatricalIndia, ...theatricalWorld]) {
            if (!x?.imdbId && x?.tmdbId) {
              const ii = extIdMap.get(`${x.type === "series" ? "tv" : "movie"}_${x.tmdbId}`);
              if (ii) x.imdbId = ii;
            }
          }
          const payload = { success: true, source: items.length ? "TMDB Daily" : "TMDB Now Playing", updatedAt: Date.now(), items, theatricalIndia, theatricalWorld };
          const cached = new Response(JSON.stringify(payload), { status: 200, headers: { ...JSON_HEADERS, "Cache-Control": "public, max-age=1800" } });
          if (edgeCache) await edgeCache.put(edgeKey, cached.clone()).catch(() => {});
          return new Response(cached.body, { status: 200, headers: { ...JSON_HEADERS, ...cors, "Cache-Control": "public, max-age=1800" } });
        } catch {
          return json({ success: false, error: "TMDB trend source unavailable" }, 503, cors);
        } finally {
          clearTimeout(timer);
        }
      }      if (action === "show_universe") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const rawId = cleanMovieReqText(url.searchParams.get("id") || "", 20).toLowerCase();
        const imdbId = /^tt\d{6,10}$/.test(rawId) ? rawId : "";
        const titleHint = cleanMovieReqText(url.searchParams.get("q") || "", 120);
        const typeParam = cleanMovieReqText(url.searchParams.get("t") || "", 16).toLowerCase();
        if (!imdbId) return json({ error: "Valid IMDb ID required" }, 400, cors);

        const edgeCacheKey = new Request(`https://show-universe-cache.internal/v4?id=${encodeURIComponent(imdbId)}&t=${encodeURIComponent(typeParam)}`);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        if (edgeCache) {
          const cachedRes = await edgeCache.match(edgeCacheKey).catch(() => null);
          if (cachedRes) {
            const out = new Response(cachedRes.body, cachedRes);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }

        const wikiHeaders = {
          "User-Agent": "CineSpacePortal/2.0 (https://ankits-cloud.minaserver8457.workers.dev; support@cinespace.local)",
          "Accept": "application/json"
        };
        const fetchJsonTimeout = async (targetUrl, headersObj = {}, ms = 3600) => {
          const ctrl = typeof AbortController === "function" ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
          try {
            const res = await fetch(targetUrl, {
              headers: headersObj,
              signal: ctrl ? ctrl.signal : undefined,
              cf: { cacheTtl: 86400, cacheEverything: true }
            });
            if (!res || !res.ok) return null;
            return await res.json().catch(() => null);
          } catch {
            return null;
          } finally {
            if (timer) clearTimeout(timer);
          }
        };

        const NON_SCREEN_P31 = new Set([
          "Q5", "Q7889", "Q7058673", "Q21191270", "Q1983062", "Q3464665",
          "Q7366", "Q134556", "Q482994", "Q208569", "Q2188189",
          "Q7725634", "Q571", "Q47461344", "Q21198342", "Q1004", "Q14406742",
          "Q95074", "Q15632617", "Q15773317", "Q4830453", "Q375336", "Q43229"
        ]);
        const REJECT_GROUP_P31 = new Set([
          "Q13406463", "Q56884562", "Q11660", "Q4502142", "Q191067", "Q55509986",
          "Q5", "Q375336", "Q4830453", "Q43229", "Q18127", "Q15416",
          "Q618779", "Q4220917", "Q19020", "Q515", "Q6256", "Q201658"
        ]);
        const VALID_GROUP_P31 = new Set([
          "Q24856", "Q196600", "Q559618", "Q70990126", "Q15850590", "Q64728694",
          "Q15142894", "Q277759", "Q7725310", "Q14406742", "Q16101952",
          "Q5398426", "Q11424", "Q1107", "Q21198342", "Q1259759"
        ]);
        const REJECT_GROUP_NAME_RE = /\b(?:greatest|best|top\s*\d+|1001|academy award|filmfare|emmy|golden globe|bafta|national film|screen award|original programming|original(?:\s+(?:ended|ongoing|upcoming|limited|web))?\s+series|original films|films directed by|filmography|discography|list of|box office|television series by year|web series by year)\b/i;

        const isNoiseGroup = (label, p31List = []) => {
          if (p31List.some(id => REJECT_GROUP_P31.has(id))) return true;
          if (label && REJECT_GROUP_NAME_RE.test(label)) return true;
          return false;
        };
        const getP31List = (ent) => (ent?.claims?.P31 || []).map(st => st?.mainsnak?.datavalue?.value?.id).filter(Boolean);
        const getClaimIds = (ent, prop) => {
          const out = [];
          for (const st of (ent?.claims?.[prop] || [])) {
            const v = st?.mainsnak?.datavalue?.value?.id;
            if (v && /^Q\d+$/i.test(v)) out.push(v);
          }
          return out;
        };
        const extractWdYear = (ent) => {
          let best = 9999;
          for (const st of (ent?.claims?.P577 || [])) {
            const tm = String(st?.mainsnak?.datavalue?.value?.time || "").match(/\+?(\d{4})/);
            if (tm) {
              const y = Number(tm[1]);
              if (y >= 1900 && y <= 2100 && y < best) best = y;
            }
          }
          return best < 9999 ? best : null;
        };
        const inferWdType = (p31List) => {
          if (p31List.includes("Q1107") || p31List.includes("Q63952888") || p31List.includes("Q20650540")) return "anime";
          if (p31List.includes("Q5398426") || p31List.includes("Q1259759") || p31List.includes("Q526877")) return "series";
          return "movie";
        };

        // Map of imdbId -> { imdbId, relation, rank, title, year, type, groupLabel }
        const connByImdb = new Map();
        const relRankMap = new Map([
          ["Prequel", 1], ["Sequel", 2], ["Spin-off", 3], ["Adaptation", 3], ["Series Entry", 4], ["Same Universe", 5]
        ]);
        const upsertConn = (cid, info = {}) => {
          const cleanCid = String(cid || "").trim().toLowerCase();
          if (!/^tt\d{6,10}$/.test(cleanCid) || cleanCid === imdbId) return;
          const prev = connByImdb.get(cleanCid);
          const rel = info.relation || prev?.relation || "Same Universe";
          const newRank = relRankMap.get(rel) || 5;
          const prevRank = prev ? (relRankMap.get(prev.relation) || 5) : 99;
          connByImdb.set(cleanCid, {
            imdbId: cleanCid,
            relation: newRank <= prevRank ? rel : prev.relation,
            rank: Math.min(newRank, prevRank),
            title: (info.title && !/^Q\d+$/i.test(info.title)) ? info.title : (prev?.title || ""),
            year: info.year || prev?.year || null,
            type: info.type || prev?.type || "",
            poster: info.poster || prev?.poster || "",
            rating: info.rating || prev?.rating || null,
            groupLabel: info.groupLabel || prev?.groupLabel || ""
          });
        };

        const directQidQueue = new Map(); // qid -> relation
        const queueDirectQid = (qid, relation) => {
          if (!qid || !/^Q\d+$/i.test(qid)) return;
          const cur = directQidQueue.get(qid);
          if (!cur || (relRankMap.get(relation) || 9) < (relRankMap.get(cur) || 9)) {
            directQidQueue.set(qid, relation);
          }
        };

        const discoveredGroupNames = [];
        const addGroupName = (raw) => {
          const cleaned = cleanMovieReqText(String(raw || "").replace(/\s*\((?:film series|franchise|media franchise|TV series|universe)\)\s*$/i, ""), 64).trim();
          if (cleaned && !discoveredGroupNames.some(x => x.toLowerCase() === cleaned.toLowerCase())) {
            discoveredGroupNames.push(cleaned);
          }
        };

        let rootQid = "";
        let enwikiTitle = "";
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();

        // Start TMDB Collection lookup immediately in parallel with Wikidata (zero waterfall delay!)
        const tmdbPromise = (tmdbKey ? (async () => {
          const fRes = await fetchJsonTimeout(`https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?external_source=imdb_id&api_key=${encodeURIComponent(tmdbKey)}`, {}, 2600);
          const mov = fRes?.movie_results?.[0];
          if (!mov?.id) return;
          const mRes = await fetchJsonTimeout(`https://api.themoviedb.org/3/movie/${mov.id}?api_key=${encodeURIComponent(tmdbKey)}`, {}, 2500);
          const colId = mRes?.belongs_to_collection?.id;
          if (!colId) return;
          if (mRes.belongs_to_collection.name) addGroupName(mRes.belongs_to_collection.name.replace(/\s+Collection$/i, ""));
          const cRes = await fetchJsonTimeout(`https://api.themoviedb.org/3/collection/${colId}?api_key=${encodeURIComponent(tmdbKey)}`, {}, 2600);
          const parts = Array.isArray(cRes?.parts) ? cRes.parts.filter(p => p?.id && p.id !== mov.id).slice(0, 14) : [];
          await Promise.allSettled(parts.map(async (p) => {
            const ex = await fetchJsonTimeout(`https://api.themoviedb.org/3/movie/${p.id}/external_ids?api_key=${encodeURIComponent(tmdbKey)}`, {}, 2400);
            if (ex?.imdb_id) {
              const yr = String(p.release_date || "").slice(0, 4);
              upsertConn(ex.imdb_id, {
                relation: "Series Entry",
                title: p.title || "",
                year: /^\d{4}$/.test(yr) ? Number(yr) : null,
                type: "movie",
                poster: p.poster_path ? `https://image.tmdb.org/t/p/w342${p.poster_path}` : ""
              });
            }
          }));
        })() : Promise.resolve());

        // Step 1: Parallel Wikidata Q-ID + Wikipedia + AniList tracks (all capped under 4.2s total!)
        let resolveWdDone;
        const wdDoneSignal = new Promise(r => { resolveWdDone = r; });

        const wikidataPromise = (async () => {
          try {
            const rootSparql = await fetchJsonTimeout(
              `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(`SELECT ?item WHERE { ?item wdt:P345 "${imdbId}" } LIMIT 1`)}`,
              { ...wikiHeaders, "Accept": "application/sparql-results+json" },
              2200
            );
            const rootUri = rootSparql?.results?.bindings?.[0]?.item?.value || "";
            if (rootUri) rootQid = rootUri.split("/").pop() || "";
            if (!rootQid) return;

            const rootEntRes = await fetchJsonTimeout(
              `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(rootQid)}&props=claims|sitelinks|labels&languages=en|hi&sitefilter=enwiki&format=json`,
              wikiHeaders,
              2000
            );
            const rootEnt = rootEntRes?.entities?.[rootQid];
            enwikiTitle = rootEnt?.sitelinks?.enwiki?.title || "";
            resolveWdDone(enwikiTitle);
            if (!rootEnt) return;

            getClaimIds(rootEnt, "P155").forEach(q => queueDirectQid(q, "Prequel"));
            getClaimIds(rootEnt, "P156").forEach(q => queueDirectQid(q, "Sequel"));
            getClaimIds(rootEnt, "P4969").forEach(q => queueDirectQid(q, "Spin-off"));
            for (const st of (rootEnt?.claims?.P179 || [])) {
              const pqPre = st?.qualifiers?.P155?.[0]?.datavalue?.value?.id;
              const pqSeq = st?.qualifiers?.P156?.[0]?.datavalue?.value?.id;
              if (pqPre) queueDirectQid(pqPre, "Prequel");
              if (pqSeq) queueDirectQid(pqSeq, "Sequel");
            }

            const p179Groups = getClaimIds(rootEnt, "P179");
            const p8345Groups = getClaimIds(rootEnt, "P8345");
            const p1434Groups = getClaimIds(rootEnt, "P1434");
            const allGrpIds = [...new Set([...p8345Groups, ...p1434Groups, ...p179Groups])].slice(0, 12);

            const grpTasks = [];
            grpTasks.push((async () => {
              const revSql = `SELECT DISTINCT ?rel ?relImdb ?relKind WHERE { { ?rel wdt:P155 wd:${rootQid} . BIND("Sequel" AS ?relKind) } UNION { ?rel wdt:P156 wd:${rootQid} . BIND("Prequel" AS ?relKind) } UNION { ?rel wdt:P4969 wd:${rootQid} . BIND("Spin-off" AS ?relKind) } ?rel wdt:P345 ?relImdb . FILTER NOT EXISTS { ?rel wdt:P31 wd:Q21191270 } FILTER NOT EXISTS { ?rel wdt:P31 wd:Q3464665 } } LIMIT 30`;
              const r = await fetchJsonTimeout(
                `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(revSql)}`,
                { ...wikiHeaders, "Accept": "application/sparql-results+json" },
                2200
              );
              for (const b of (r?.results?.bindings || [])) {
                const cid = b?.relImdb?.value || "";
                const relKind = b?.relKind?.value || "Same Universe";
                const rq = (b?.rel?.value || "").split("/").pop() || "";
                if (rq) queueDirectQid(rq, relKind);
                if (cid) upsertConn(cid, { relation: relKind });
              }
            })());

            if (allGrpIds.length) {
              grpTasks.push((async () => {
                const grpEnts = await fetchJsonTimeout(
                  `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(allGrpIds.join("|"))}&props=labels|claims&languages=en&format=json`,
                  wikiHeaders,
                  1800
                );
                const validGrpIds = [];
                for (const gid of allGrpIds) {
                  const ge = grpEnts?.entities?.[gid];
                  if (!ge) continue;
                  const gLbl = ge?.labels?.en?.value || "";
                  const gp31 = getP31List(ge);
                  if (isNoiseGroup(gLbl, gp31)) continue;
                  const explicitFranchiseGroup = p8345Groups.includes(gid) || p1434Groups.includes(gid);
                  const isValidGroupP31 = gp31.some(id => VALID_GROUP_P31.has(id));
                  const groupWords = new Set(normMediaTitle(gLbl).split(" ").filter(w => w.length >= 4));
                  const rootWords = normMediaTitle(titleHint).split(" ").filter(w => w.length >= 4 && !/^(?:film|movie|series|show|season|part|story|the)$/i.test(w));
                  const sharesTitle = rootWords.some(w => groupWords.has(w));
                  const namedUniverseGroup = /\b(?:universe|franchise|trilogy|duology|saga|multiverse|chronicles|collection)\b/i.test(gLbl);
                  if (!explicitFranchiseGroup && !(p179Groups.includes(gid) && (sharesTitle || namedUniverseGroup || isValidGroupP31))) continue;
                  validGrpIds.push(gid);
                  addGroupName(gLbl);
                }
                if (validGrpIds.length) {
                  const vals = validGrpIds.slice(0, 4).map(g => `wd:${g}`).join(" ");
                  const grpSql = `SELECT DISTINCT ?relImdb WHERE { VALUES ?g { ${vals} } { ?rel wdt:P179 ?g . } UNION { ?rel wdt:P8345 ?g . } UNION { ?rel wdt:P1434 ?g . } ?rel wdt:P345 ?relImdb . FILTER NOT EXISTS { ?rel wdt:P31 wd:Q21191270 } FILTER NOT EXISTS { ?rel wdt:P31 wd:Q3464665 } FILTER NOT EXISTS { ?rel wdt:P31 wd:Q7889 } } LIMIT 50`;
                  const gr = await fetchJsonTimeout(
                    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(grpSql)}`,
                    { ...wikiHeaders, "Accept": "application/sparql-results+json" },
                    2200
                  );
                  for (const b of (gr?.results?.bindings || [])) {
                    const cid = b?.relImdb?.value || "";
                    if (cid) upsertConn(cid, { relation: p179Groups.length && !p8345Groups.length ? "Series Entry" : "Same Universe" });
                  }
                }
              })());
            }
            await Promise.allSettled(grpTasks);
          } finally {
            resolveWdDone(enwikiTitle);
          }
        })();

        // Step 2: Wikipedia Automated Navbox + Infobox Preceded/Followed Chain (starts fast without waiting >1.4s on Wikidata!)
        const wikiPromise = (async () => {
          await Promise.race([wdDoneSignal, new Promise(r => setTimeout(r, 1400))]);
          let wpTitle = enwikiTitle;
          if (!wpTitle && titleHint.length >= 2) {
            const sr = await fetchJsonTimeout(
              `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${titleHint} ${typeParam === "series" ? "TV series" : "film"}`)}&srlimit=4&format=json`,
              wikiHeaders,
              1800
            );
            const hits = Array.isArray(sr?.query?.search) ? sr.query.search : [];
            const candTitles = hits.map(h => h.title).filter(Boolean);
            if (candTitles.length) {
              const pp = await fetchJsonTimeout(
                `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(candTitles.join("|"))}&prop=pageprops&ppprop=wikibase_item&format=json`,
                wikiHeaders,
                1800
              );
              const qList = Object.values(pp?.query?.pages || {}).map(p => ({ title: p.title, qid: p?.pageprops?.wikibase_item })).filter(x => x.qid);
              if (qList.length) {
                const wdCheck = await fetchJsonTimeout(
                  `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qList.map(x => x.qid).join("|"))}&props=claims&format=json`,
                  wikiHeaders,
                  1800
                );
                const exact = qList.find(x => String(wdCheck?.entities?.[x.qid]?.claims?.P345?.[0]?.mainsnak?.datavalue?.value || "").toLowerCase() === imdbId);
                if (exact) wpTitle = exact.title;
              }
              if (!wpTitle) {
                const normHint = normMediaTitle(titleHint);
                const titleOnly = candTitles.find(ct => normMediaTitle(ct.replace(/\s*\([^)]*\)/g, "")) === normHint);
                if (titleOnly) wpTitle = titleOnly;
              }
            }
          }
          if (!wpTitle) return;

          const pageData = await fetchJsonTimeout(
            `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wpTitle)}&prop=templates|revisions&tllimit=100&rvprop=content&rvslots=main&rvsection=0&redirects=1&format=json`,
            wikiHeaders,
            2800
          );
          const pg = Object.values(pageData?.query?.pages || {})[0];
          if (!pg) return;

          const wikiTitlesToResolve = new Map(); // wpTitle -> relation
          const sec0 = pg?.revisions?.[0]?.slots?.main?.["*"] || "";
          const extractWikiLinksFromLine = (line, relTag) => {
            const re = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
            let m;
            while ((m = re.exec(line)) !== null) {
              const t = String(m[1] || "").trim();
              if (t && !/^(?:File|Image|Category|Wikipedia|Template|Help):/i.test(t)) {
                wikiTitlesToResolve.set(t, relTag);
              }
            }
          };
          const precM = sec0.match(/^\|\s*preceded_by\s*=\s*([\s\S]{1,500}?)(?=\r?\n\s*(?:\||\}\}))/im);
          const follM = sec0.match(/^\|\s*followed_by\s*=\s*([\s\S]{1,500}?)(?=\r?\n\s*(?:\||\}\}))/im);
          if (precM?.[1]) extractWikiLinksFromLine(precM[1], "Prequel");
          if (follM?.[1]) extractWikiLinksFromLine(follM[1], "Sequel");

          const SKIP_TPL_RE = /^Template:(?:Cite|Infobox|Ref|Webarchive|Redirect|Main|About|Portal|Taxon|ISBN|IMDb|AllMovie|Rotten|Metacritic|Official|Use_|Short_description|Good_article|Featured_article|Authority|Control|Clear|Tracklist|Legend|Translation|Lang|INR|USD|Film_date|Start_date|End_date|Plainlist|Flatlist|Ubl|As_of|Engvar|Sfn|Efn|Rp|Notelist|Ns|Pagetype|Pp-|DMY|MDY|Citation|Fix|Further|See_also|Blockquote|Apostrophe|Nihongo|Protected|By_whom|Clarify|Dead_link|Better_source|For|Episode|Season|List_of_)/i;
          const SKIP_NAVBOX_NAME_RE = /(?:Award|Prize|Oscar|Filmfare|National[ _]Film|Golden[ _]Globe|Emmy|BAFTA|Critics|Screen[ _]Award|Producers|Screen[ _]Guild|Academy|Grammy|Golden[ _]Bear|Golden[ _]Lion|Palme|Saturn[ _]Award|C[eé]sar|Goya|Anime[ _]Award|original[ _]programming|original(?:[ _](?:ended|ongoing|upcoming|limited|web))?[ _]series|original[ _]films|_Shows|_series_by_|Studio_|Cinema_of|films_directed_by|works_by|discography|filmography)/i;
          const rawTpls = (pg.templates || [])
            .map(t => t?.title || "")
            .filter(t => /^Template:/i.test(t) && !SKIP_TPL_RE.test(t) && !SKIP_NAVBOX_NAME_RE.test(t))
            .slice(0, 35);

          if (rawTpls.length) {
            const nvRes = await fetchJsonTimeout(
              `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(rawTpls.join("|"))}&prop=templates&tltemplates=Template:Navbox&format=json`,
              wikiHeaders,
              2500
            );
            const navboxTpls = Object.values(nvRes?.query?.pages || {})
              .filter(p => Array.isArray(p?.templates) && p.templates.length)
              .map(p => p.title)
              .filter(t => !SKIP_NAVBOX_NAME_RE.test(t));

            if (navboxTpls.length) {
              const strippedTitles = navboxTpls.map(t => t.replace(/^Template:/i, "").trim());
              const basePp = await fetchJsonTimeout(
                `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(strippedTitles.join("|"))}&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json`,
                wikiHeaders,
                2400
              );
              const qByStrip = new Map();
              const normWp = new Map(), redirWp = new Map();
              (basePp?.query?.normalized || []).forEach(n => normWp.set(n.to, n.from));
              (basePp?.query?.redirects || []).forEach(r => redirWp.set(r.to, r.from));
              Object.values(basePp?.query?.pages || {}).forEach(p => {
                const qid = p?.pageprops?.wikibase_item;
                if (!qid) return;
                const keys = [p.title, redirWp.get(p.title), normWp.get(p.title), normWp.get(redirWp.get(p.title))].filter(Boolean);
                keys.forEach(k => qByStrip.set(k.toLowerCase(), qid));
              });
              const stripQids = [...new Set([...qByStrip.values()])];
              const stripWd = stripQids.length ? await fetchJsonTimeout(
                `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(stripQids.join("|"))}&props=claims|labels&languages=en&format=json`,
                wikiHeaders,
                2400
              ) : null;

              const wpRootWords = new Set(normMediaTitle(wpTitle.replace(/\s*\([^)]*\)/g, "")).split(" ").filter(w => w.length >= 3));
              const validNavboxes = [];
              for (const tplFull of navboxTpls) {
                const base = tplFull.replace(/^Template:/i, "").trim();
                const qid = qByStrip.get(base.toLowerCase()) || "";
                const ent = qid ? stripWd?.entities?.[qid] : null;
                const p31 = getP31List(ent);
                if (isNoiseGroup(base, p31)) continue;
                const isExplicitSeriesTpl = /\b(?:Universe|Franchise|Trilogy|Duology|Saga|Multiverse|Chronicles|Film\s+Series|Movie\s+Series|Television\s+Series|TV\s+Series|Web\s+Series)\b/i.test(base);
                const tplWords = normMediaTitle(base.replace(/\s*\([^)]*\)/g, "")).split(" ").filter(w => w.length >= 3);
                const sharesRootWord = tplWords.some(w => wpRootWords.has(w));
                const VALID_TPL_P31 = new Set(["Q196600", "Q559618", "Q24856", "Q70990126", "Q15850590", "Q64728694", "Q15142894", "Q11424", "Q5398426", "Q21198342", "Q1107", "Q277759", "Q7725310", "Q1259759"]);
                const hasScreenP31 = p31.some(id => VALID_TPL_P31.has(id));
                const notPersonOrStudio = !p31.some(id => ["Q5", "Q375336", "Q4830453", "Q43229", "Q4220917", "Q618779", "Q18127"].includes(id));
                if (isExplicitSeriesTpl || sharesRootWord || hasScreenP31 || (!p31.length && notPersonOrStudio)) {
                  validNavboxes.push(tplFull);
                }
              }

              // Parse wikitext of top 2 valid universe/franchise navboxes (excluding Music/Songs/Characters/Related rows!)
              await Promise.allSettled(validNavboxes.slice(0, 2).map(async (tplFull) => {
                const wtRes = await fetchJsonTimeout(
                  `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(tplFull)}&prop=wikitext&format=json`,
                  wikiHeaders,
                  2500
                );
                let wt = String(wtRes?.parse?.wikitext?.["*"] || "");
                if (!wt) return;
                wt = wt.replace(/<noinclude>[\s\S]*?<\/noinclude>/gi, "");
                const tTitleM = wt.match(/^\|\s*title\s*=\s*(.+)$/m);
                if (tTitleM?.[1]) {
                  const cleanTitle = tTitleM[1].replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/''+|{{[^}]*}}/g, "").trim();
                  if (cleanTitle && !isNoiseGroup(cleanTitle, [])) addGroupName(cleanTitle);
                }
                const lines = wt.split(/\r?\n/);
                let currentGroupLabel = "";
                let hasScreenGroup = false;
                const parsedGroupItems = [];
                for (const ln of lines) {
                  const gm = ln.match(/^\|\s*group\d+\s*=\s*(.+)$/i);
                  if (gm) {
                    currentGroupLabel = gm[1].replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").trim();
                    if (/^(?:film|films|movie|movies|television|tv series|series|web series|anime|ova|specials?|animation)/i.test(currentGroupLabel)) {
                      hasScreenGroup = true;
                    }
                    continue;
                  }
                  const lm = ln.match(/^\|\s*list\d+\s*=\s*(.*)$/i);
                  const checkText = lm ? lm[1] : ln;
                  const linkRe = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
                  let lmMatch;
                  while ((lmMatch = linkRe.exec(checkText)) !== null) {
                    const art = String(lmMatch[1] || "").trim();
                    if (!art || /^(?:File|Image|Category|Wikipedia|Template|Help):/i.test(art)) continue;
                    if (/\((?:soundtrack|song|album|video game|comic|novel|manga|character|EP)\)/i.test(art)) continue;
                    parsedGroupItems.push({ art, grp: currentGroupLabel });
                  }
                }
                const SKIP_NAV_GRP_RE = /\b(?:music|soundtrack|songs?|audio|characters?|cast|actors?|video games?|games?|comics?|manga|novels?|books?|merchandise|theme park|attractions?|episodes?)\b/i;
                for (const it of parsedGroupItems) {
                  if (it.grp && SKIP_NAV_GRP_RE.test(it.grp)) continue;
                  if (hasScreenGroup && it.grp && /\b(?:related|other|see also)\b/i.test(it.grp)) continue;
                  if (!wikiTitlesToResolve.has(it.art)) wikiTitlesToResolve.set(it.art, "Same Universe");
                }
              }));
            }
          }

          if (wikiTitlesToResolve.size) {
            const wpList = [...wikiTitlesToResolve.keys()].slice(0, 45);
            const pp = await fetchJsonTimeout(
              `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wpList.join("|"))}&prop=pageprops&ppprop=wikibase_item&redirects=1&format=json`,
              wikiHeaders,
              2800
            );
            const redirM = new Map(), normM = new Map();
            (pp?.query?.redirects || []).forEach(r => redirM.set(r.to, r.from));
            (pp?.query?.normalized || []).forEach(n => normM.set(n.to, n.from));
            Object.values(pp?.query?.pages || {}).forEach(p => {
              const qid = p?.pageprops?.wikibase_item;
              if (!qid) return;
              const orig = normM.get(redirM.get(p.title) || p.title) || redirM.get(p.title) || p.title;
              const rel = wikiTitlesToResolve.get(orig) || wikiTitlesToResolve.get(p.title) || "Same Universe";
              queueDirectQid(qid, rel);
            });
          }
        })();

        await Promise.race([Promise.allSettled([tmdbPromise, wikidataPromise, wikiPromise]), new Promise(r => setTimeout(r, 4200))]);

        // Resolve queued Q-IDs (direct Wikidata edges + Wikipedia links) AND harvest 2nd-hop trilogy/franchise siblings
        if (directQidQueue.size) {
          const qids = [...directQidQueue.keys()].slice(0, 50);
          const wd = await fetchJsonTimeout(
            `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(qids.join("|"))}&props=claims|labels&languages=en|hi&format=json`,
            wikiHeaders,
            1800
          );
          const hop2Qids = new Set();
          for (const qid of qids) {
            const ent = wd?.entities?.[qid];
            if (!ent) continue;
            const p31 = getP31List(ent);
            if (p31.some(id => NON_SCREEN_P31.has(id))) continue;
            const cid = String(ent?.claims?.P345?.[0]?.mainsnak?.datavalue?.value || "").trim().toLowerCase();
            if (!/^tt\d{6,10}$/.test(cid) || cid === imdbId) continue;
            upsertConn(cid, {
              relation: directQidQueue.get(qid) || "Same Universe",
              title: ent?.labels?.en?.value || ent?.labels?.hi?.value || "",
              year: extractWdYear(ent),
              type: inferWdType(p31)
            });
            for (const q2 of [...getClaimIds(ent, "P155"), ...getClaimIds(ent, "P156"), ...getClaimIds(ent, "P4969")]) {
              if (q2 !== rootQid && !directQidQueue.has(q2) && hop2Qids.size < 20) hop2Qids.add(q2);
            }
          }
          if (hop2Qids.size && connByImdb.size < 10) {
            const wd2 = await fetchJsonTimeout(
              `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent([...hop2Qids].join("|"))}&props=claims|labels&languages=en|hi&format=json`,
              wikiHeaders,
              1500
            );
            for (const q2 of hop2Qids) {
              const ent2 = wd2?.entities?.[q2];
              if (!ent2) continue;
              const p31_2 = getP31List(ent2);
              if (p31_2.some(id => NON_SCREEN_P31.has(id))) continue;
              const cid2 = String(ent2?.claims?.P345?.[0]?.mainsnak?.datavalue?.value || "").trim().toLowerCase();
              if (!/^tt\d{6,10}$/.test(cid2) || cid2 === imdbId) continue;
              upsertConn(cid2, {
                relation: "Same Universe",
                title: ent2?.labels?.en?.value || ent2?.labels?.hi?.value || "",
                year: extractWdYear(ent2),
                type: inferWdType(p31_2)
              });
            }
          }
        }

        // Batch-fill missing title/year/type via Wikidata SPARQL if some came only from group SPARQL
        const needWdMeta = [...connByImdb.values()].filter(it => !it.title).map(it => it.imdbId).slice(0, 48);
        if (needWdMeta.length) {
          const vals = needWdMeta.map(id => `"${id}"`).join(" ");
          const metaSql = `SELECT ?imdb ?itemLabel ?p31 ?dt WHERE { VALUES ?imdb { ${vals} } ?item wdt:P345 ?imdb . OPTIONAL { ?item wdt:P31 ?p31 } OPTIONAL { ?item wdt:P577 ?dt } SERVICE wikibase:label { bd:serviceParam wikibase:language "en,hi". } } LIMIT 160`;
          const mr = await fetchJsonTimeout(
            `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(metaSql)}`,
            { ...wikiHeaders, "Accept": "application/sparql-results+json" },
            1600
          );
          const p31ByCid = new Map();
          for (const b of (mr?.results?.bindings || [])) {
            const cid = String(b?.imdb?.value || "").toLowerCase();
            if (!cid || !connByImdb.has(cid)) continue;
            const cur = connByImdb.get(cid);
            const p31Q = b?.p31?.value ? b.p31.value.split("/").pop() : "";
            if (p31Q) {
              if (!p31ByCid.has(cid)) p31ByCid.set(cid, []);
              p31ByCid.get(cid).push(p31Q);
            }
            const lbl = b?.itemLabel?.value || "";
            if (lbl && !/^Q\d+$/i.test(lbl) && !cur.title) cur.title = lbl;
            const ym = String(b?.dt?.value || "").match(/\+?(\d{4})/);
            if (ym) {
              const y = Number(ym[1]);
              if (y >= 1900 && y <= 2100 && (!cur.year || y < cur.year)) cur.year = y;
            }
          }
          for (const [cid, list] of p31ByCid.entries()) {
            if (list.some(id => NON_SCREEN_P31.has(id))) {
              connByImdb.delete(cid);
              continue;
            }
            const cur = connByImdb.get(cid);
            if (cur && !cur.type) cur.type = inferWdType(list);
          }
        }

        // Enrich top 12 items with IMDb suggestion posters/ratings inside Worker (stays well below Cloudflare subrequest cap!)
        const rawList = [...connByImdb.values()]
          .sort((a, b) => a.rank - b.rank || (a.year || 9999) - (b.year || 9999) || (a.title || "").localeCompare(b.title || ""))
          .slice(0, 36);

        const ALLOWED_IMDB_QID = new Set(["movie", "tvSeries", "tvMiniSeries", "tvMovie", "tvSpecial", "short", "video"]);
        await Promise.race([
          Promise.allSettled(rawList.slice(0, 10).map(async (it) => {
            const sg = await fetchJsonTimeout(`https://v2.sg.media-imdb.com/suggestion/x/${encodeURIComponent(it.imdbId)}.json`, { "Accept": "application/json" }, 1400);
          const hit = Array.isArray(sg?.d) ? (sg.d.find(x => String(x?.id || "").toLowerCase() === it.imdbId) || sg.d[0]) : null;
          if (!hit) return;
          if (hit.qid && !ALLOWED_IMDB_QID.has(hit.qid)) {
            connByImdb.delete(it.imdbId);
            return;
          }
          if (hit.l) it.title = hit.l;
          if (hit.y) it.year = Number(hit.y);
          if (hit.qid) it.type = (hit.qid === "tvSeries" || hit.qid === "tvMiniSeries") ? "series" : "movie";
          if (hit.i?.imageUrl && !it.poster) {
            it.poster = String(hit.i.imageUrl).replace(/(@?\._V1_)[^/]*\.(jpg|jpeg|png|webp)$/i, "$1QL75_UX240_.$2");
          }
          })),
          new Promise(r => setTimeout(r, 1500))
        ]);

        const finalItems = rawList
          .filter(it => connByImdb.has(it.imdbId) && it.title)
          .slice(0, 32)
          .map(({ imdbId: cid, relation, title, year, type, poster, rating }) => ({
            imdbId: cid,
            relation,
            title,
            year: year || null,
            type: type || null,
            poster: poster || "",
            rating: rating || null
          }));

        const payload = {
          success: true,
          imdbId,
          groupName: discoveredGroupNames[0] || "",
          items: finalItems
        };
        const ttl = finalItems.length ? 86400 : 21600;
        const respToCache = new Response(JSON.stringify(payload), {
          status: 200,
          headers: { ...JSON_HEADERS, "Cache-Control": `public, max-age=${ttl}` }
        });
        if (edgeCache) await edgeCache.put(edgeCacheKey, respToCache.clone()).catch(() => {});
        return new Response(respToCache.body, {
          status: 200,
          headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` }
        });
      }

      if (action === "omdb_lookup" && method === "GET") {
        if (!env.OMDB_API_KEY) return json({configured:false}, 200, cors);
        const id = (url.searchParams.get("i") || "").trim();
        const search = (url.searchParams.get("s") || "").trim().slice(0, 120);
        const year = (url.searchParams.get("y") || "").trim();
        const seasonQ = (url.searchParams.get("season") || "").trim();
        const epQ = (url.searchParams.get("ep") || "").trim();
        const full = url.searchParams.get("plot") === "full";
        if ((id && !/^tt[0-9]{6,10}$/.test(id)) || (!id && search.length < 2)) return json({error:"Invalid lookup"}, 400, cors);
        const params = new URLSearchParams();
        if (id) params.set("i", id); else params.set("s", search);
        if (/^(19|20)[0-9]{2}$/.test(year)) params.set("y", year);
        if (/^[1-9]\d{0,2}$/.test(seasonQ)) params.set("Season", seasonQ);
        if (/^[1-9]\d{0,3}$/.test(epQ)) params.set("Episode", epQ);
        if (full && !params.has("Season")) params.set("plot", "full");
        const cache = typeof caches !== "undefined" ? caches.default : null;
        const key = new Request("https://omdb-cache.internal/v2?" + params.toString());
        const hit = cache ? await cache.match(key) : null;
        if (hit) return new Response(hit.body, {headers:{...JSON_HEADERS,...cors}});
        params.set("apikey", env.OMDB_API_KEY);
        try {
          const upstream = await fetch("https://www.omdbapi.com/?" + params.toString(), {signal:AbortSignal.timeout(4500)});
          if (!upstream.ok) return json({configured:true,Response:"False"}, 200, cors);
          const data = await upstream.json();
          const body = JSON.stringify(data);
          if (cache && data.Response === "True") await cache.put(key, new Response(body, {headers:{"Content-Type":"application/json","Cache-Control":"public, max-age=21600"}})).catch(() => {});
          return new Response(body, {headers:{...JSON_HEADERS,...cors}});
        } catch { return json({configured:true,Response:"False"}, 200, cors); }
      }

      if (action === "tmdb_search" && method === "GET") {
        const q = cleanMovieReqText(url.searchParams.get("q") || "", 120);
        if (q.length < 2) return json({ success: false, items: [] }, 400, cors);
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        if (!tmdbKey) return json({ configured: false, items: [] }, 200, cors);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        const edgeKey = new Request(`https://tmdb-search-cache.internal/v2?q=${encodeURIComponent(q.toLowerCase())}`);
        if (edgeCache) {
          const hit = await edgeCache.match(edgeKey).catch(() => null);
          if (hit) {
            const out = new Response(hit.body, hit);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }
        try {
          const r = await fetch(`https://api.themoviedb.org/3/search/multi?query=${encodeURIComponent(q)}&include_adult=false&language=en-US&page=1&api_key=${encodeURIComponent(tmdbKey)}`, {
            signal: AbortSignal.timeout(4500),
            cf: { cacheTtl: 900, cacheEverything: true }
          });
          if (!r.ok) return json({ success: false, items: [] }, 200, cors);
          const data = await r.json().catch(() => null);
          const TMDB_GENRE_NAMES = {
            12: "Adventure", 14: "Fantasy", 16: "Animation", 18: "Drama", 27: "Horror",
            28: "Action", 35: "Comedy", 36: "History", 37: "Western", 53: "Thriller",
            80: "Crime", 99: "Documentary", 878: "Sci-Fi", 9648: "Mystery", 10402: "Music",
            10749: "Romance", 10751: "Family", 10752: "War", 10759: "Action & Adventure",
            10762: "Kids", 10765: "Sci-Fi & Fantasy", 10768: "War & Politics"
          };
          const items = (Array.isArray(data?.results) ? data.results : [])
            .filter(x => (x?.media_type === "movie" || x?.media_type === "tv") && !x.adult)
            .slice(0, 15)
            .map(x => {
              const title = String(x.title || x.name || "").trim();
              if (!title) return null;
              const orig = String(x.original_title || x.original_name || "").trim();
              const dt = String(x.release_date || x.first_air_date || "");
              const yr = /^\d{4}/.test(dt) ? Number(dt.slice(0, 4)) : null;
              const poster = x.poster_path ? `https://image.tmdb.org/t/p/w342${x.poster_path}` : null;
              const backdrop = x.backdrop_path ? `https://image.tmdb.org/t/p/w780${x.backdrop_path}` : null;
              const score = Number(x.vote_average || 0);
              const tVal = score > 0 && score <= 10 ? Number(score.toFixed(1)) : null;
              const genres = (Array.isArray(x.genre_ids) ? x.genre_ids : []).map(id => TMDB_GENRE_NAMES[id]).filter(Boolean).slice(0, 4);
              const langs = x.original_language ? [String(x.original_language)] : [];
              const ctrys = Array.isArray(x.origin_country) ? x.origin_country.slice(0, 3) : [];
              return {
                uid: `tmdb_${x.media_type}_${x.id}`,
                tmdbId: Number(x.id),
                _tmdbKind: x.media_type,
                title,
                altTitle: orig && orig.toLowerCase() !== title.toLowerCase() ? orig : null,
                year: yr,
                type: x.media_type === "tv" ? "series" : "movie",
                genres,
                countries: ctrys,
                poster: poster || backdrop,
                posterPool: poster ? [poster] : (backdrop ? [backdrop] : []),
                background: backdrop,
                backgrounds: backdrop ? [backdrop] : [],
                rating: tVal,
                ratingSource: tVal ? "TMDB" : null,
                ratings: tVal ? [{ source: "TMDB", value: tVal }] : [],
                ratingVotes: Number(x.vote_count || 0) || null,
                popularity: Number(x.popularity || 0) || 0,
                languages: langs,
                plot: String(x.overview || ""),
                sources: ["TMDB"]
              };
            }).filter(Boolean);
          // Resolve external IMDb IDs for top 7 search hits in parallel (<950ms) so ambiguous same-name titles never cross-merge!
          if (items.length) {
            await Promise.race([
              Promise.allSettled(items.slice(0, 7).map(async (it) => {
                try {
                  const er = await fetch(`https://api.themoviedb.org/3/${it._tmdbKind}/${it.tmdbId}/external_ids?api_key=${encodeURIComponent(tmdbKey)}`, {
                    signal: AbortSignal.timeout(950),
                    cf: { cacheTtl: 86400, cacheEverything: true }
                  });
                  if (!er.ok) return;
                  const ej = await er.json().catch(() => null);
                  const ii = String(ej?.imdb_id || "").trim().toLowerCase();
                  if (/^tt\d{6,10}$/.test(ii)) {
                    it.imdbId = ii;
                    it.uid = `imdb_${ii}`;
                  }
                } catch {}
              })),
              new Promise(r => setTimeout(r, 1000))
            ]);
          }
          for (const it of items) delete it._tmdbKind;
          const resp = new Response(JSON.stringify({ success: true, items }), { status: 200, headers: { ...JSON_HEADERS, "Cache-Control": "public, max-age=1800" } });
          if (edgeCache && items.length) await edgeCache.put(edgeKey, resp.clone()).catch(() => {});
          return new Response(resp.body, { status: 200, headers: { ...JSON_HEADERS, ...cors, "Cache-Control": "public, max-age=1800" } });
        } catch {
          return json({ success: false, items: [] }, 200, cors);
        }
      }

      if (action === "tmdb_season" && method === "GET") {
        const rawId = cleanMovieReqText(url.searchParams.get("id") || "", 20).toLowerCase();
        const imdbId = /^tt\d{6,10}$/.test(rawId) ? rawId : "";
        let tmdbId = cleanMovieReqText(url.searchParams.get("tmdb") || "", 16).replace(/\D/g, "");
        const seasonNum = parseInt(url.searchParams.get("s") || "", 10);
        if ((!imdbId && !tmdbId) || !Number.isFinite(seasonNum) || seasonNum < 1 || seasonNum > 100) {
          return json({ success: false, episodes: [] }, 400, cors);
        }
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        const edgeKey = new Request(`https://tmdb-season-cache.internal/v1?id=${encodeURIComponent(imdbId)}&tmdb=${encodeURIComponent(tmdbId)}&s=${seasonNum}`);
        if (edgeCache) {
          const hit = await edgeCache.match(edgeKey).catch(() => null);
          if (hit) {
            const out = new Response(hit.body, hit);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        const omdbKey = String(env.OMDB_API_KEY || "").trim();
        const omdbPromise = (imdbId && omdbKey)
          ? fetch(`https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&Season=${seasonNum}&apikey=${encodeURIComponent(omdbKey)}`, { signal: AbortSignal.timeout(4500) })
              .then(r => r.ok ? r.json() : null).catch(() => null)
          : Promise.resolve(null);
        const tmdbPromise = tmdbKey ? (async () => {
          if (!tmdbId && imdbId) {
            const fr = await fetch(`https://api.themoviedb.org/3/find/${encodeURIComponent(imdbId)}?external_source=imdb_id&api_key=${encodeURIComponent(tmdbKey)}`, {
              signal: AbortSignal.timeout(4000), cf: { cacheTtl: 86400, cacheEverything: true }
            }).catch(() => null);
            const fj = fr?.ok ? await fr.json().catch(() => null) : null;
            tmdbId = String(fj?.tv_results?.[0]?.id || "");
          }
          if (!tmdbId) return null;
          const sr = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}/season/${seasonNum}?api_key=${encodeURIComponent(tmdbKey)}`, {
            signal: AbortSignal.timeout(4500), cf: { cacheTtl: 21600, cacheEverything: true }
          }).catch(() => null);
          return sr?.ok ? await sr.json().catch(() => null) : null;
        })() : Promise.resolve(null);

        const [omdbRes, tmdbRes] = await Promise.allSettled([omdbPromise, tmdbPromise]);
        const omdbData = omdbRes.status === "fulfilled" ? omdbRes.value : null;
        const tmdbData = tmdbRes.status === "fulfilled" ? tmdbRes.value : null;

        const epMap = new Map();
        for (const e of (Array.isArray(tmdbData?.episodes) ? tmdbData.episodes : [])) {
          const en = Number(e?.episode_number);
          if (!Number.isFinite(en) || en <= 0) continue;
          const tvote = Number(e?.vote_average || 0);
          const hasTmdbScore = tvote > 0 && tvote <= 10;
          epMap.set(en, {
            id: `${imdbId || ("tmdb_" + tmdbId)}_s${seasonNum}e${en}`,
            season: seasonNum,
            number: en,
            name: String(e.name || `Episode ${en}`).trim(),
            airdate: e.air_date ? String(e.air_date).slice(0, 10) : null,
            runtime: Number(e.runtime) > 0 ? Number(e.runtime) : null,
            rating: hasTmdbScore ? { average: Number(tvote.toFixed(1)), source: "TMDB" } : null,
            summary: String(e.overview || "").trim(),
            image: e.still_path ? { medium: `https://image.tmdb.org/t/p/w300${e.still_path}` } : null
          });
        }
        if (omdbData?.Response === "True" && Array.isArray(omdbData.Episodes)) {
          for (const oe of omdbData.Episodes) {
            const en = Number(oe?.Episode);
            if (!Number.isFinite(en) || en <= 0) continue;
            const iv = oe?.imdbRating && oe.imdbRating !== "N/A" ? Number(oe.imdbRating) : NaN;
            const hasImdb = Number.isFinite(iv) && iv > 0 && iv <= 10;
            const cur = epMap.get(en);
            const rel = oe?.Released && oe.Released !== "N/A" ? String(oe.Released).slice(0, 10) : null;
            const oid = oe?.imdbID && /^tt\d+/i.test(oe.imdbID) ? oe.imdbID : null;
            if (!cur) {
              epMap.set(en, {
                id: oid || `${imdbId}_s${seasonNum}e${en}`,
                imdbId: oid,
                season: seasonNum,
                number: en,
                name: String(oe.Title || `Episode ${en}`).trim(),
                airdate: rel,
                runtime: null,
                rating: hasImdb ? { average: Number(iv.toFixed(1)), source: "IMDb" } : null,
                summary: "",
                image: null
              });
            } else {
              if (oid) cur.imdbId = oid;
              if (!cur.airdate && rel) cur.airdate = rel;
              if (oe.Title && /^episode\s*\d+$/i.test(cur.name)) cur.name = String(oe.Title).trim();
              if (hasImdb) cur.rating = { average: Number(iv.toFixed(1)), source: "IMDb" };
            }
          }
        }
        const episodes = [...epMap.values()].sort((a, b) => a.number - b.number);
        const payload = { success: true, season: seasonNum, episodes };
        const ttl = episodes.length ? 21600 : 300;
        const resp = new Response(JSON.stringify(payload), { status: 200, headers: { ...JSON_HEADERS, "Cache-Control": `public, max-age=${ttl}` } });
        if (edgeCache && episodes.length) await edgeCache.put(edgeKey, resp.clone()).catch(() => {});
        return new Response(resp.body, { status: 200, headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` } });
      }

      if (action === "youtube_oembed" && method === "GET") {
        const id = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return json({available:false}, 400, cors);
        try {
          const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id), {
            signal:AbortSignal.timeout(5000), cf:{cacheTtl:86400,cacheEverything:true}
          });
          if (r.status === 404 || r.status === 400) return json({available:false}, 200, cors);
          if (!r.ok) return json({available:null}, 200, cors);
          const data = await r.json();
          return json({available:true,title:data.title || "",author:data.author_name || ""}, 200, cors);
        } catch { return json({available:null}, 200, cors); }
      }
      if (action === "cert_lookup") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const rawId = cleanMovieReqText(url.searchParams.get("id") || "", 20).toLowerCase();
        const imdbId = /^tt\d{6,10}$/.test(rawId) ? rawId : "";
        const titleQ = cleanMovieReqText(url.searchParams.get("q") || "", 120);
        const yearNum = parseInt(url.searchParams.get("y") || "", 10);
        const yearVal = Number.isFinite(yearNum) && yearNum >= 1880 && yearNum <= 2100 ? yearNum : null;
        const typeParam = cleanMovieReqText(url.searchParams.get("t") || "", 16).toLowerCase();
        if (!imdbId && titleQ.length < 2) return json({ error: "Valid IMDb ID or title required" }, 400, cors);

        const edgeCacheKey = new Request(`https://cert-cache.internal/v5?id=${encodeURIComponent(imdbId)}&q=${encodeURIComponent(normMediaTitle(titleQ))}&y=${yearVal || ""}&t=${encodeURIComponent(typeParam)}`);
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        if (edgeCache) {
          const cachedRes = await edgeCache.match(edgeCacheKey).catch(() => null);
          if (cachedRes) {
            const out = new Response(cachedRes.body, cachedRes);
            for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
            return out;
          }
        }

        const hdrs = {
          "User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9"
        };
        const certs = [];
        const seenCert = new Set();
        const ratings = [];
        const ratingIdx = new Map();
        const addRating = (source, rawVal) => {
          const s = String(source || "").trim();
          const n = Number(rawVal);
          const isPct = s === "Rotten Tomatoes" || s === "Metacritic";
          const max = isPct ? 100 : 10;
          if (!s || !Number.isFinite(n) || n <= 0 || n > max) return;
          const cleanVal = isPct ? Math.round(n) : Number(n.toFixed(1));
          const k = s.toLowerCase();
          if (ratingIdx.has(k)) return;
          ratingIdx.set(k, ratings.length);
          ratings.push({ source: s, value: cleanVal });
        };
        let resolvedSource = "";
        let certSource = "IMDb";
        let imdbAttempted = false;
        let imdbSucceeded = false;

        const addCert = (country, rating) => {
          const r = String(rating || "").replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/\s+/g, " ").trim().slice(0, 32);
          if (!r || /^(not rated|unrated|nr|none|tbd|tba|n\/a|na|unknown|[QP]\d{3,})$/i.test(r)) return;
          const k = `${certSource}:${country}:${r}`.toLowerCase();
          if (seenCert.has(k)) return;
          seenCert.add(k);
          certs.push({ country: country || "", rating: r, source: certSource });
        };
        const scrapeHtml = (html) => {
          const ldMatch = html.match(/"contentRating"\s*:\s*"([^"]{1,32})"/i);
          if (ldMatch) addCert("", ldMatch[1]);
          const imdbAggM = html.match(/"aggregateRating"\s*:\s*\{[^}]*"ratingValue"\s*:\s*([0-9]+(?:\.[0-9]+)?)/i);
          if (imdbAggM) addRating("IMDb", imdbAggM[1]);
          const mcHtmlM = html.match(/"metascore"\s*:\s*\{\s*"score"\s*:\s*(\d{1,3})/i);
          if (mcHtmlM) addRating("Metacritic", mcHtmlM[1]);
          for (const m of html.matchAll(/href="[^"]*certificates=(IN|US|GB|AU|CA):([^"&]+)[^"]*"[^>]*>([^<]{1,28})</gi)) {
            addCert(m[1].toUpperCase(), decodeURIComponent(m[2].replace(/\+/g, " ")));
          }
          for (const m of html.matchAll(/"country":\{"id":"(IN|US|GB|AU|CA)"[^}]*\}[\s\S]{0,160}"rating":"([^"]{1,28})"/gi)) {
            addCert(m[1].toUpperCase(), m[2]);
          }
          for (const m of html.matchAll(/(India|United States|United Kingdom)\s*:\s*(U\/A\s*\d*\+?|UA\s*\d*\+?|U|A|S|PG-13|TV-MA|TV-14|TV-PG|TV-Y7|TV-G|PG|G|R|NC-17|12A|15|18)\b/gi)) {
            const c = /india/i.test(m[1]) ? "IN" : (/kingdom/i.test(m[1]) ? "GB" : "US");
            addCert(c, m[2]);
          }
        };

        // 1. Prioritize IMDb directly; switch automatically if WAF returns 202/empty or no certs
        if (imdbId) {
          imdbAttempted = true;
          try {
            const pgRes = await fetch(`https://www.imdb.com/title/${imdbId}/parentalguide/`, { headers: hdrs, cf: { cacheTtl: 86400, cacheEverything: true } });
            if (pgRes.status === 200) {
              const html = await pgRes.text();
              if (html && html.length > 500) scrapeHtml(html);
            }
          } catch {}
          if (!certs.length) {
            try {
              const mainRes = await fetch(`https://www.imdb.com/title/${imdbId}/`, { headers: hdrs, cf: { cacheTtl: 86400, cacheEverything: true } });
              if (mainRes.status === 200) {
                const html = await mainRes.text();
                if (html && html.length > 500) scrapeHtml(html);
              }
            } catch {}
          }
          if (certs.length) {
            imdbSucceeded = true;
            resolvedSource = "IMDb";
          }
        }

        // 2. Auto-switch -> Official TMDB API (if configured via Worker secret TMDB_API_KEY)
        const tmdbKey = String(env.TMDB_API_KEY || "").trim();
        if (imdbId && tmdbKey) {
          certSource = "TMDB";
          try {
            const findRes = await fetch(`https://api.themoviedb.org/3/find/${imdbId}?external_source=imdb_id&api_key=${encodeURIComponent(tmdbKey)}`);
            if (findRes.ok) {
              const fData = await findRes.json().catch(() => null);
              const mov = fData?.movie_results?.[0];
              const tv = fData?.tv_results?.[0];
              if (mov?.vote_average) addRating("TMDB", mov.vote_average);
              if (tv?.vote_average) addRating("TMDB", tv.vote_average);
              if (mov?.id) {
                const rdRes = await fetch(`https://api.themoviedb.org/3/movie/${mov.id}/release_dates?api_key=${encodeURIComponent(tmdbKey)}`);
                if (rdRes.ok) {
                  const rdData = await rdRes.json().catch(() => null);
                  const wanted = ["IN", "US", "GB", "AU", "CA"];
                  for (const cc of wanted) {
                    const row = (rdData?.results || []).find(r => r.iso_3166_1 === cc);
                    const cert = (row?.release_dates || []).map(x => x?.certification).find(Boolean);
                    if (cert) addCert(cc, cert);
                  }
                }
              } else if (tv?.id) {
                const crRes = await fetch(`https://api.themoviedb.org/3/tv/${tv.id}/content_ratings?api_key=${encodeURIComponent(tmdbKey)}`);
                if (crRes.ok) {
                  const crData = await crRes.json().catch(() => null);
                  const wanted = ["IN", "US", "GB", "AU", "CA"];
                  for (const cc of wanted) {
                    const row = (crData?.results || []).find(r => r.iso_3166_1 === cc);
                    if (row?.rating) addCert(cc, row.rating);
                  }
                }
              }
              if (certs.length) resolvedSource = "TMDB";
            }
          } catch {}
        }

        // 3. Auto-switch -> JustWatch GraphQL (official Indian CBFC & US OTT ageCertification)
        if (titleQ) {
          certSource = "JustWatch";
          const jwSearchQueries = [titleQ];
          const baseTitleQ = titleQ.replace(/\s*[:\-–—]\s+.*$/, "").trim();
          if (baseTitleQ.length >= 2 && baseTitleQ.toLowerCase() !== titleQ.toLowerCase()) jwSearchQueries.push(baseTitleQ);
          const nTarget = normMediaTitle(titleQ);
          const wantsSeries = typeParam === "series" || typeParam === "anime" || typeParam === "episode";
          const queryJustWatchCountry = async (countryCode) => {
            for (const qStr of jwSearchQueries) {
              try {
                const jwRes = await fetch("https://apis.justwatch.com/graphql", {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "User-Agent": hdrs["User-Agent"] },
                  body: JSON.stringify({
                    operationName: "GetSuggestedTitles",
                    variables: { country: countryCode, language: "en", first: 6, filter: { searchQuery: qStr } },
                    query: "query GetSuggestedTitles($country: Country!, $language: Language!, $first: Int!, $filter: TitleFilter) { popularTitles(country: $country, first: $first, filter: $filter) { edges { node { objectType content(country: $country, language: $language) { title originalReleaseYear ageCertification externalIds { imdbId } scoring { imdbScore tmdbScore tomatoMeter } } } } } }"
                  }),
                  cf: { cacheTtl: 86400, cacheEverything: true }
                });
                if (!jwRes.ok) continue;
                const jwJson = await jwRes.json().catch(() => null);
                const edges = Array.isArray(jwJson?.data?.popularTitles?.edges) ? jwJson.data.popularTitles.edges : [];
                if (!edges.length) continue;
                const applyJwNode = (node) => {
                  const c = node?.content;
                  if (!c) return false;
                  const sc = c.scoring;
                  if (sc) {
                    if (sc.tomatoMeter) addRating("Rotten Tomatoes", sc.tomatoMeter);
                    if (sc.tmdbScore) addRating("TMDB", sc.tmdbScore);
                    if (sc.imdbScore) addRating("IMDb", sc.imdbScore);
                  }
                  if (c.ageCertification) {
                    addCert(countryCode, c.ageCertification);
                    return true;
                  }
                  return false;
                };
                if (imdbId) {
                  const idNode = edges.find(e => String(e?.node?.content?.externalIds?.imdbId || "").toLowerCase() === imdbId);
                  if (idNode) {
                    if (applyJwNode(idNode.node) || ratings.length) return true;
                    return false;
                  }
                }
                const strictCands = edges.filter(e => {
                  const c = e?.node?.content;
                  if (!c || (!c.ageCertification && !c.scoring)) return false;
                  const cImdb = String(c.externalIds?.imdbId || "").toLowerCase();
                  if (imdbId && cImdb && cImdb !== imdbId) return false;
                  const nt = normMediaTitle(c.title);
                  if (!nt || (nt !== nTarget && nt !== normMediaTitle(qStr))) return false;
                  if (yearVal && c.originalReleaseYear && Math.abs(Number(c.originalReleaseYear) - yearVal) > 2) return false;
                  const objT = String(e?.node?.objectType || "").toUpperCase();
                  if (typeParam && ((wantsSeries && objT === "MOVIE") || (!wantsSeries && typeParam === "movie" && objT === "SHOW"))) return false;
                  return true;
                });
                // When imdbId is already known, reject ambiguous same-title/same-year JustWatch rows without matching imdbId
                const hasOtherSameTitleImdb = imdbId && edges.some(e => {
                  const c = e?.node?.content;
                  const cImdb = String(c?.externalIds?.imdbId || "").toLowerCase();
                  const nt = normMediaTitle(c?.title || "");
                  return cImdb && cImdb !== imdbId && (nt === nTarget || nt === normMediaTitle(qStr)) && (!yearVal || !c?.originalReleaseYear || Math.abs(Number(c.originalReleaseYear) - yearVal) <= 2);
                });
                const strictHit = (!imdbId || (!hasOtherSameTitleImdb && strictCands.length === 1)) ? strictCands[0] : null;
                if (strictHit && applyJwNode(strictHit.node)) {
                  return true;
                }
              } catch {}
            }
            return false;
          };
          const gotIn = await queryJustWatchCountry("IN");
          if (gotIn) {
            resolvedSource = "JustWatch IN";
          } else if (await queryJustWatchCountry("US")) {
            resolvedSource = "JustWatch US";
          }
        }

        const rank = c => c.country === "IN" ? 0 : (c.country === "US" ? 1 : (c.country === "GB" ? 2 : 3));
        certs.sort((a, b) => rank(a) - rank(b));
        if (!resolvedSource && ratings.length) resolvedSource = "JustWatch";
        const ttl = (certs.length > 0 || ratings.length > 0) ? 86400 : 600;
        const payload = {
          success: true,
          checked: true,
          source: resolvedSource || "",
          imdbAttempted,
          imdbSucceeded,
          certs: certs.slice(0, 12),
          ratings: ratings.slice(0, 8)
        };
        const respToCache = new Response(JSON.stringify(payload), {
          status: 200,
          headers: { ...JSON_HEADERS, "Cache-Control": `public, max-age=${ttl}` }
        });
        if (edgeCache) await edgeCache.put(edgeCacheKey, respToCache.clone()).catch(() => {});
        return new Response(respToCache.body, {
          status: 200,
          headers: { ...JSON_HEADERS, ...cors, "Cache-Control": `public, max-age=${ttl}` }
        });
      }

      if (action === "fetch_notes") {
        if (method !== "GET") return json({ error: "Use GET" }, 405, cors);
        const raw = url.searchParams.get("url");
        let doc;
        try { doc = new URL(raw); } catch { return json({ error: "Valid notes document link required" }, 400, cors); }
        if (doc.protocol !== "https:" || doc.hostname !== "docs.google.com" || !/^\/document\//.test(doc.pathname)) return json({ error: "Only supported notes document links are allowed" }, 403, cors);
        const upstream = await fetch(doc.toString(), { redirect: "follow", headers: { "Accept": "text/html" } });
        if (!upstream.ok || !upstream.headers.get("content-type")?.includes("text/html")) return json({ error: "Could not fetch the notes document" }, 502, cors);
        const finalUrl = new URL(upstream.url);
        if (finalUrl.hostname !== "docs.google.com" && finalUrl.hostname !== "drive.google.com") return json({ error: "Unexpected upstream redirect" }, 502, cors);
        let html = await upstream.text();
        if (html.length > 5_000_000) return json({ error: "Document is too large" }, 413, cors);
        html = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
        html = html.replace(/>\s*(https?:\/\/[^<]+?\.(?:gif|jpg|jpeg|png|webp)(?:\?[^<]*)?)\s*<\/a>/gi,
          '><img src="$1" style="max-width:100%;border-radius:12px;margin:15px 0;display:block"></a>');
        const nativeCSS = `<meta name="referrer" content="no-referrer"><style>body,html{background:#0a0a0f!important;margin:0!important;padding:5px!important;font-family:Arial,sans-serif!important;overflow-x:hidden!important}#contents{filter:invert(1) hue-rotate(180deg) brightness(.95) contrast(1.1);background:#fff;padding:15px!important;border-radius:12px;max-width:100%!important;margin:0 auto}img,video,iframe,canvas{filter:invert(1) hue-rotate(180deg)!important;border-radius:8px}table{max-width:100%!important;overflow-x:auto!important;display:block!important}#header,#footer{display:none!important}</style>`;
        html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, nativeCSS + "</head>") : nativeCSS + html;
        return new Response(html, { headers: { ...cors, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; img-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:; script-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'" } });
      }

      const MEDIA_MIME_MAP = {
        mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mkv: "video/x-matroska",
        mov: "video/quicktime", avi: "video/x-msvideo", ts: "video/mp2t", m2ts: "video/mp2t",
        flv: "video/x-flv", "3gp": "video/3gpp", ogv: "video/ogg",
        mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg",
        opus: "audio/ogg", aac: "audio/aac", flac: "audio/flac"
      };
      const isPublicHttpsStreamUrl = (raw) => {
        try {
          const u = new URL(String(raw || "").trim());
          const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
          if (u.protocol !== "https:" || u.username || u.password) return null;
          if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".arpa")) return null;
          if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || !/(\.[a-z]{2,}|\.xn--[a-z0-9]+)$/i.test(host)) return null;
          u.hash = "";
          if (u.href.length > 4096) return null;
          return u;
        } catch { return null; }
      };
      const inferMediaMimeFromPath = (pathStr, fallbackMime = "application/octet-stream") => {
        let p = String(pathStr || "");
        try { p = decodeURIComponent(p); } catch {}
        const noZip = p.replace(/\.zip$/i, "");
        const ext = (noZip.match(/\.([A-Za-z0-9]{2,8})$/) || [])[1]?.toLowerCase() || "";
        return MEDIA_MIME_MAP[ext] || fallbackMime;
      };
      const parseZipUrlProbe = async (targetUrl) => {
        const probeEdgeCache = typeof caches !== "undefined" ? caches.default : null;
        const probeCacheKey = probeEdgeCache ? new Request("https://zip-probe-cache.internal/?u=" + encodeURIComponent(targetUrl.href)) : null;
        if (probeEdgeCache && probeCacheKey) {
          try {
            const hit = await probeEdgeCache.match(probeCacheKey);
            if (hit) {
              const cachedObj = await hit.json();
              if (cachedObj && (cachedObj.ok || cachedObj.notZip || cachedObj.encrypted)) return cachedObj;
            }
          } catch {}
        }
        const cacheProbeResult = async (resObj) => {
          if (probeEdgeCache && probeCacheKey && resObj && (resObj.ok || resObj.notZip)) {
            try {
              await probeEdgeCache.put(probeCacheKey, new Response(JSON.stringify(resObj), {
                headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" }
              }));
            } catch {}
          }
          return resObj;
        };
        const readAtMost = async (res, limit) => {
          const reader = res.body?.getReader?.();
          if (!reader) return new Uint8Array(0);
          const chunks = [];
          let total = 0;
          try {
            while (total < limit) {
              const { value, done } = await reader.read();
              if (done || !value) break;
              const need = Math.min(value.byteLength, limit - total);
              chunks.push(need === value.byteLength ? value : value.subarray(0, need));
              total += need;
              if (total >= limit) break;
            }
          } finally {
            reader.cancel().catch(() => {});
          }
          const out = new Uint8Array(total);
          let off = 0;
          for (const c of chunks) { out.set(c, off); off += c.byteLength; }
          return out;
        };
        const headRes = await fetch(targetUrl.href, {
          redirect: "follow",
          headers: { Range: "bytes=0-4095", "User-Agent": "Mozilla/5.0" }
        });
        if (!headRes.ok) {
          headRes.body?.cancel?.().catch(() => {});
          return { ok: false, status: headRes.status };
        }
        const cr = headRes.headers.get("content-range") || "";
        const crTotal = Number((cr.match(/\/(\d+)$/) || [])[1] || 0);
        const hdr = await readAtMost(headRes, 4096);
        if (hdr.length < 30 || hdr[0] !== 0x50 || hdr[1] !== 0x4B || hdr[2] !== 0x03 || hdr[3] !== 0x04) {
          return await cacheProbeResult({ ok: false, notZip: true, finalUrl: headRes.url || targetUrl.href });
        }
        const dvHdr = new DataView(hdr.buffer, hdr.byteOffset, hdr.byteLength);
        const parseLocalHdr = (buf, dv) => {
          const flags = dv.getUint16(6, true);
          const method = dv.getUint16(8, true);
          const compSz = dv.getUint32(18, true);
          const uncompSz = dv.getUint32(22, true);
          const fnLen = dv.getUint16(26, true);
          const exLen = dv.getUint16(28, true);
          const nameBytes = buf.subarray(30, Math.min(buf.length, 30 + fnLen));
          let entryName = "";
          try { entryName = new TextDecoder("utf-8").decode(nameBytes); } catch {}
          return { flags, method, compSz, uncompSz, dataOff: 30 + fnLen + exLen, entryName };
        };
        let picked = parseLocalHdr(hdr, dvHdr);
        let bestCompSz = picked.compSz, bestUncompSz = picked.uncompSz;
        const needsCd = ((picked.flags & 8) !== 0 || bestUncompSz === 0 || bestCompSz === 0) && crTotal > 64;
        if (needsCd) {
          try {
            const tailStart = Math.max(0, crTotal - 16384);
            const tailRes = await fetch(targetUrl.href, {
              redirect: "follow",
              headers: { Range: `bytes=${tailStart}-${crTotal - 1}`, "User-Agent": "Mozilla/5.0" }
            });
            if (tailRes.ok) {
              const tail = new Uint8Array(await tailRes.arrayBuffer());
              const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
              const mediaCandidates = [];
              for (let i = 0; i + 46 <= tail.length; i++) {
                if (tail[i] === 0x50 && tail[i + 1] === 0x4B && tail[i + 2] === 0x01 && tail[i + 3] === 0x02) {
                  const cdMeth = tv.getUint16(i + 10, true);
                  const cdComp = tv.getUint32(i + 20, true);
                  const cdUncomp = tv.getUint32(i + 24, true);
                  const cdFnLen = tv.getUint16(i + 28, true);
                  const cdExLen = tv.getUint16(i + 30, true);
                  const cdCmLen = tv.getUint16(i + 32, true);
                  const localOff = tv.getUint32(i + 42, true);
                  let cdName = "";
                  try { cdName = new TextDecoder("utf-8").decode(tail.subarray(i + 46, Math.min(tail.length, i + 46 + cdFnLen))); } catch {}
                  const isVid = /\.(?:mkv|mp4|m4v|webm|mov|avi|ts|m2ts|flv|3gp|mp3|m4a|aac|flac|ogg|opus)$/i.test(cdName);
                  mediaCandidates.push({ cdMeth, cdComp, cdUncomp, localOff, cdName, isVid });
                  i += 45 + cdFnLen + cdExLen + cdCmLen;
                }
              }
              mediaCandidates.sort((a, b) => (Number(b.isVid) - Number(a.isVid)) || (b.cdUncomp - a.cdUncomp));
              const best = mediaCandidates[0];
              if (best) {
                bestCompSz = best.cdComp || bestCompSz;
                bestUncompSz = best.cdUncomp || bestUncompSz;
                if (best.cdName) picked.entryName = best.cdName;
                if (best.localOff > 0) {
                  const lhRes = await fetch(targetUrl.href, {
                    redirect: "follow",
                    headers: { Range: `bytes=${best.localOff}-${best.localOff + 511}`, "User-Agent": "Mozilla/5.0" }
                  });
                  if (lhRes.ok) {
                    const lh = new Uint8Array(await lhRes.arrayBuffer());
                    if (lh.length >= 30 && lh[0] === 0x50 && lh[1] === 0x4B && lh[2] === 0x03 && lh[3] === 0x04) {
                      const p2 = parseLocalHdr(lh, new DataView(lh.buffer, lh.byteOffset, lh.byteLength));
                      picked.flags = p2.flags;
                      picked.method = p2.method;
                      picked.dataOff = best.localOff + p2.dataOff;
                    }
                  }
                }
              }
            } else {
              tailRes.body?.cancel?.().catch(() => {});
            }
          } catch {}
        }
        if ((picked.flags & 1) !== 0) return { ok: false, encrypted: true };
        const qBytes = Number(targetUrl.searchParams.get("bytes") || 0);
        if (!bestUncompSz && Number.isFinite(qBytes) && qBytes > 0) bestUncompSz = qBytes;
        const innerName = safeFilename(picked.entryName ? picked.entryName.split("/").pop() : "") || safeFilename(decodeURIComponent(targetUrl.pathname.split("/").pop() || "stream.mkv").replace(/\.zip$/i, "")) || "stream.mkv";
        const mime = inferMediaMimeFromPath(innerName, inferMediaMimeFromPath(targetUrl.pathname, "video/x-matroska"));
        return await cacheProbeResult({
          ok: true,
          method: picked.method,
          dataOff: picked.dataOff,
          compSize: bestCompSz,
          uncompSize: bestUncompSz,
          innerName,
          mime,
          finalUrl: headRes.url || targetUrl.href
        });
      };
      const extractDriveMeta = (upstream) => {
        let original = "File";
        const disposition = upstream.headers.get("content-disposition") || "";
        const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/i);
        const basic = disposition.match(/filename=['"]?([^;'"]+)['"]?/i);
        try { if (utf8?.[1]) original = decodeURIComponent(utf8[1]); else if (basic?.[1]) original = basic[1]; } catch { original = basic?.[1] || "File"; }
        original = safeFilename(original);
        const ext = (original.match(/\.([A-Za-z0-9]{1,12})$/) || [])[1]?.toLowerCase() || "";
        const rawCt = (upstream.headers.get("content-type") || "application/octet-stream").split(";")[0].trim().toLowerCase();
        const inferred = MEDIA_MIME_MAP[ext] || "";
        const resolvedMime = (rawCt.startsWith("video/") || rawCt.startsWith("audio/")) ? (inferred && rawCt === "application/octet-stream" ? inferred : rawCt) : (inferred || rawCt);
        const contentRange = upstream.headers.get("content-range") || "";
        const totalMatch = contentRange.match(/\/(\d+)$/);
        const sizeBytes = totalMatch ? Number(totalMatch[1]) : (Number(upstream.headers.get("content-length") || 0) || null);
        return { original, ext, rawCt, resolvedMime, sizeBytes };
      };
      const resolveDriveUpstream = async (id, upstreamHeaders) => {
        const driveUrl = new URL("https://drive.usercontent.google.com/download");
        driveUrl.searchParams.set("id", id);
        driveUrl.searchParams.set("export", "download");
        driveUrl.searchParams.set("confirm", "t");
        let upstream = await fetch(driveUrl, { redirect: "follow", headers: upstreamHeaders });
        let contentType = upstream.headers.get("content-type") || "application/octet-stream";
        if (contentType.toLowerCase().includes("text/html")) {
          const html = await upstream.text();
          const driveFailure = driveHtmlFailure(html);
          if (driveFailure) return { failure: driveFailure };
          const confirmationUrl = driveConfirmationUrl(html, upstream, id);
          if (!confirmationUrl) return { errorCode: "DRIVE_DOWNLOAD_UNAVAILABLE", status: 502 };
          upstream = await fetch(confirmationUrl, { redirect: "follow", headers: upstreamHeaders });
          contentType = upstream.headers.get("content-type") || "application/octet-stream";
          if (contentType.toLowerCase().includes("text/html")) {
            const retryHtml = await upstream.text();
            const retryFailure = driveHtmlFailure(retryHtml);
            if (retryFailure) return { failure: retryFailure };
            return { errorCode: "DRIVE_CONFIRMATION_REQUIRED", status: 502 };
          }
        }
        return { upstream, contentType };
      };

      if (action === "stream_prepare") {
        if (method !== "GET") return json({ error: "Method not allowed" }, 405, cors);
        if (!env.ALLOWED_ORIGIN || request.headers.get("Origin") !== env.ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403, cors);
        const id = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) return json({ error: "Invalid file id" }, 400, cors);
        const accountId = String(env.STREAM_ACCOUNT_ID || "").trim();
        const apiToken = String(env.STREAM_API_TOKEN || "").trim();
        if (!accountId || !apiToken) return json({ error: "Cloudflare Stream is not configured on this Worker" }, 503, cors);
        const cached = await getStreamCache(env, id);
        if (cached && /^[A-Za-z0-9_-]{20,80}$/.test(String(cached.uid || ""))) return json({ ok: true, uid: cached.uid, cached: true }, 200, cors);
        const source = new URL(request.url);
        source.search = "";
        source.searchParams.set("id", id);
        source.searchParams.set("mode", "stream");
        const upstream = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/stream/copy", {
          method: "POST",
          headers: { "Authorization": "Bearer " + apiToken, "Content-Type": "application/json" },
          body: JSON.stringify({ url: source.href, meta: { name: "Drive " + id }, encodingMode: "previewFirst" })
        });
        const payload = await upstream.json().catch(() => ({}));
        const uid = String(payload?.result?.uid || "");
        if (!upstream.ok || !payload?.success || !/^[A-Za-z0-9_-]{20,80}$/.test(uid)) {
          return json({ error: "Cloudflare Stream could not start transcoding", details: (payload?.errors || []).map(item => String(item.message || item.code || "")).join("; ").slice(0, 500) }, upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, cors);
        }
        await putStreamCache(env, id, uid);
        return json({ ok: true, uid, cached: false }, 200, cors);
      }

      if (action === "zip_stream") {
        if (method !== "GET" && method !== "HEAD") return json({ error: "Method not allowed" }, 405, cors);
        const targetUrl = isPublicHttpsStreamUrl(url.searchParams.get("url"));
        if (!targetUrl) return json({ error: "A valid public HTTPS media URL is required" }, 400, cors);
        const dispType = url.searchParams.get("dl") === "1" ? "attachment" : "inline";

        const rangeHdr = request.headers.get("Range") || "";
        const rm = rangeHdr.trim().match(/^bytes=(\d+)-(\d*)$/);
        const seekByteRaw = Number(url.searchParams.get("seek_byte") || 0);
        const wantsLinearFromZero = (method === "GET") && seekByteRaw <= 4096 && (!rm || (Number(rm[1]) === 0 && rm[2] === ""));
        const probeEdgeCache = typeof caches !== "undefined" ? caches.default : null;
        const probeCacheKey = probeEdgeCache ? new Request("https://zip-probe-cache.internal/?u=" + encodeURIComponent(targetUrl.href)) : null;

        // Fast 1-connection path for GET from byte 0 (eliminates probe+cancel+302+re-connect waterfall on links like quick.cloudpaglu.site!)
        if (wantsLinearFromZero) {
          let cachedProbe = null;
          if (probeEdgeCache && probeCacheKey) {
            try {
              const hit = await probeEdgeCache.match(probeCacheKey);
              if (hit) cachedProbe = await hit.json();
            } catch {}
          }
          if (!cachedProbe || cachedProbe.notZip) {
            const upRes = await fetch(targetUrl.href, {
              redirect: "follow",
              headers: { Range: "bytes=0-", "User-Agent": "Mozilla/5.0" }
            });
            if (!upRes.ok || !upRes.body) {
              upRes.body?.cancel?.().catch(() => {});
              return json({ error: "Upstream media unavailable", status: upRes.status }, upRes.status || 502, cors);
            }
            const reader = upRes.body.getReader();
            const headChunks = [];
            let headLen = 0;
            let eof = false;
            while (headLen < 4096) {
              const { value, done } = await reader.read();
              if (done || !value) { eof = true; break; }
              headChunks.push(value);
              headLen += value.byteLength;
            }
            const headBuf = new Uint8Array(headLen);
            let hOff = 0;
            for (const c of headChunks) { headBuf.set(c, hOff); hOff += c.byteLength; }

            const makePassthroughFromReader = (firstBytes) => {
              let sentHead = false;
              return new ReadableStream({
                async pull(ctrl) {
                  try {
                    if (!sentHead) {
                      sentHead = true;
                      if (firstBytes && firstBytes.byteLength > 0) { ctrl.enqueue(firstBytes); return; }
                    }
                    if (eof) { ctrl.close(); return; }
                    const { value, done } = await reader.read();
                    if (done || !value) { ctrl.close(); return; }
                    ctrl.enqueue(value);
                  } catch (e) {
                    reader.cancel().catch(() => {});
                    ctrl.error(e);
                  }
                },
                cancel() { return reader.cancel().catch(() => {}); }
              });
            };

            const isZipSig = headBuf.length >= 30 && headBuf[0] === 0x50 && headBuf[1] === 0x4B && headBuf[2] === 0x03 && headBuf[3] === 0x04;
            if (!isZipSig) {
              if (probeEdgeCache && probeCacheKey && !cachedProbe) {
                probeEdgeCache.put(probeCacheKey, new Response(JSON.stringify({ ok: false, notZip: true, finalUrl: upRes.url || targetUrl.href }), {
                  headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" }
                })).catch(() => {});
              }
              const upMeta = extractDriveMeta(upRes);
              const pathMime = inferMediaMimeFromPath(targetUrl.pathname, "video/x-matroska");
              const finalMime = (upMeta.resolvedMime && upMeta.resolvedMime !== "application/octet-stream") ? upMeta.resolvedMime : pathMime;
              const fallbackName = safeFilename(decodeURIComponent(targetUrl.pathname.split("/").pop() || "stream.mkv").replace(/\.zip$/i, "")) || "stream.mkv";
              const outHeaders = new Headers(cors);
              const upAcceptsRange = (upRes.status === 206) || /bytes/i.test(upRes.headers.get("accept-ranges") || "");
              outHeaders.set("Accept-Ranges", upAcceptsRange ? "bytes" : "none");
              outHeaders.set("Content-Type", finalMime);
              outHeaders.set("Content-Disposition", `${dispType}; filename*=UTF-8''${encodeURIComponent(fallbackName)}`);
              outHeaders.set("Cache-Control", "private, max-age=3600");
              outHeaders.set("X-Content-Type-Options", "nosniff");
              for (const h of ["content-range", "content-length", "etag", "last-modified"]) {
                const val = upRes.headers.get(h);
                if (val) outHeaders.set(h, val);
              }
              const qBytes = Number(targetUrl.searchParams.get("bytes") || 0);
              if (!outHeaders.has("content-length") && Number.isFinite(qBytes) && qBytes > 0) outHeaders.set("Content-Length", String(qBytes));
              const resStatus = (upAcceptsRange && rm && upRes.status === 206) ? 206 : 200;
              return new Response(makePassthroughFromReader(headBuf), { status: resStatus, headers: outHeaders });
            }

            // Real ZIP starting at byte 0: if it's a single-entry DEFLATE/STORE without CD ambiguity, stream immediately from this SAME connection!
            const dvHdr = new DataView(headBuf.buffer, headBuf.byteOffset, headBuf.byteLength);
            const flags = dvHdr.getUint16(6, true);
            const zMethod = dvHdr.getUint16(8, true);
            const compSz = dvHdr.getUint32(18, true);
            const uncompSz = dvHdr.getUint32(22, true);
            const fnLen = dvHdr.getUint16(26, true);
            const exLen = dvHdr.getUint16(28, true);
            const dataOff = 30 + fnLen + exLen;
            let entryName = "";
            try { entryName = new TextDecoder("utf-8").decode(headBuf.subarray(30, Math.min(headBuf.length, 30 + fnLen))); } catch {}
            const canInlineDecompress = ((flags & 1) === 0) && (zMethod === 8 || zMethod === 0) && dataOff < headBuf.length && (zMethod === 8 || (flags & 8) === 0);
            if (canInlineDecompress) {
              const qBytes = Number(targetUrl.searchParams.get("bytes") || 0);
              const bestUncomp = uncompSz || (Number.isFinite(qBytes) && qBytes > 0 ? qBytes : 0);
              const innerName = safeFilename(entryName ? entryName.split("/").pop() : "") || safeFilename(decodeURIComponent(targetUrl.pathname.split("/").pop() || "stream.mkv").replace(/\.zip$/i, "")) || "stream.mkv";
              const mime = inferMediaMimeFromPath(innerName, inferMediaMimeFromPath(targetUrl.pathname, "video/x-matroska"));
              if (probeEdgeCache && probeCacheKey) {
                probeEdgeCache.put(probeCacheKey, new Response(JSON.stringify({
                  ok: true, method: zMethod, dataOff, compSize: compSz, uncompSize: bestUncomp, innerName, mime, finalUrl: upRes.url || targetUrl.href
                }), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } })).catch(() => {});
              }
              const payloadStream = makePassthroughFromReader(headBuf.subarray(dataOff));
              const outHeaders = new Headers(cors);
              outHeaders.set("Content-Type", mime);
              outHeaders.set("Content-Disposition", `${dispType}; filename*=UTF-8''${encodeURIComponent(innerName)}`);
              outHeaders.set("Cache-Control", "private, max-age=3600");
              outHeaders.set("X-Content-Type-Options", "nosniff");
              outHeaders.set("X-Zip-Method", String(zMethod));
              if (bestUncomp > 0) outHeaders.set("X-Media-Size", String(bestUncomp));
              if (zMethod === 0) {
                const upAcceptsRange = (upRes.status === 206) || /bytes/i.test(upRes.headers.get("accept-ranges") || "");
                outHeaders.set("Accept-Ranges", upAcceptsRange ? "bytes" : "none");
                if (bestUncomp > 0) {
                  if (upAcceptsRange && rm) outHeaders.set("Content-Range", `bytes 0-${bestUncomp - 1}/${bestUncomp}`);
                  outHeaders.set("Content-Length", String(bestUncomp));
                }
                return new Response(payloadStream, { status: (upAcceptsRange && rm && bestUncomp > 0) ? 206 : 200, headers: outHeaders });
              }
              outHeaders.set("Accept-Ranges", "none");
              return new Response(payloadStream.pipeThrough(new DecompressionStream("deflate-raw")), { status: 200, headers: outHeaders });
            }
            reader.cancel().catch(() => {});
          }
        }

        const info = await parseZipUrlProbe(targetUrl);
        if (!info.ok) {
          if (info.notZip) {
            const upHeaders = new Headers({ "User-Agent": "Mozilla/5.0" });
            if (rm) upHeaders.set("Range", rangeHdr.trim());
            else if (method === "HEAD") upHeaders.set("Range", "bytes=0-0");
            const upRes = await fetch(info.finalUrl || targetUrl.href, { redirect: "follow", headers: upHeaders });
            if (!upRes.ok) { upRes.body?.cancel?.().catch(() => {}); return json({ error: "Upstream media unavailable", status: upRes.status }, upRes.status || 502, cors); }
            const upMeta = extractDriveMeta(upRes);
            const pathMime = inferMediaMimeFromPath(targetUrl.pathname, "video/x-matroska");
            const finalMime = (upMeta.resolvedMime && upMeta.resolvedMime !== "application/octet-stream") ? upMeta.resolvedMime : pathMime;
            const fallbackName = safeFilename(decodeURIComponent(targetUrl.pathname.split("/").pop() || "stream.mkv").replace(/\.zip$/i, "")) || "stream.mkv";
            const outHeaders = new Headers(cors);
            for (const h of ["content-range", "content-length", "etag", "last-modified"]) {
              const val = upRes.headers.get(h);
              if (val) outHeaders.set(h, val);
            }
            if (method === "HEAD" && upRes.status === 206 && upMeta.sizeBytes) {
              outHeaders.delete("content-range");
              outHeaders.set("content-length", String(upMeta.sizeBytes));
            }
            const upAcceptsRange = (upRes.status === 206) || /bytes/i.test(upRes.headers.get("accept-ranges") || "");
            outHeaders.set("Accept-Ranges", upAcceptsRange ? "bytes" : "none");
            outHeaders.set("Content-Type", finalMime);
            outHeaders.set("Content-Disposition", `${dispType}; filename*=UTF-8''${encodeURIComponent(fallbackName)}`);
            outHeaders.set("Cache-Control", "private, max-age=3600");
            outHeaders.set("X-Content-Type-Options", "nosniff");
            if (method === "HEAD") { upRes.body?.cancel?.().catch(() => {}); return new Response(null, { status: 200, headers: outHeaders }); }
            return new Response(upRes.body, { status: upRes.status, statusText: upRes.statusText, headers: outHeaders });
          }
          if (info.encrypted) return json({ error: "Encrypted ZIP streams are not supported" }, 422, cors);
          return json({ error: "Could not read ZIP media header" }, info.status || 502, cors);
        }
        if (info.method !== 0 && info.method !== 8) {
          return json({ error: `Unsupported ZIP compression method ${info.method}` }, 415, cors);
        }
        const outHeaders = new Headers(cors);
        outHeaders.set("Content-Type", info.mime);
        outHeaders.set("Content-Disposition", `${dispType}; filename*=UTF-8''${encodeURIComponent(info.innerName)}`);
        outHeaders.set("Cache-Control", "private, max-age=3600");
        outHeaders.set("X-Content-Type-Options", "nosniff");

        // Method 0 (STORE): full HTTP 206 byte-range seek support directly from upstream!
        if (info.method === 0) {
          outHeaders.set("Accept-Ranges", "bytes");
          outHeaders.set("X-Zip-Method", "0");
          const total = info.uncompSize || info.compSize || 0;
          if (total > 0) outHeaders.set("X-Media-Size", String(total));
          if (method === "HEAD") {
            if (total > 0) outHeaders.set("Content-Length", String(total));
            return new Response(null, { status: 200, headers: outHeaders });
          }
          let s = 0, e = total > 0 ? total - 1 : -1;
          if (rm) {
            s = Number(rm[1]);
            e = rm[2] !== "" ? Number(rm[2]) : (total > 0 ? total - 1 : -1);
            if (total > 0 && s >= total) return new Response(null, { status: 416, headers: { ...cors, "Content-Range": `bytes */${total}` } });
            if (total > 0 && e >= total) e = total - 1;
          }
          const upStart = info.dataOff + s;
          const upEnd = e >= s ? (info.dataOff + e) : "";
          const upRes = await fetch(info.finalUrl || targetUrl.href, {
            redirect: "follow",
            headers: { Range: `bytes=${upStart}-${upEnd}`, "User-Agent": "Mozilla/5.0" }
          });
          if (!upRes.ok) { upRes.body?.cancel?.().catch(() => {}); return json({ error: "Upstream range failed" }, upRes.status || 502, cors); }
          if (upRes.status === 200 && upStart > 0) {
            upRes.body?.cancel?.().catch(() => {});
            return json({ error: "Upstream ignored seek offset" }, 416, cors);
          }
          const upSupportsByte = upRes.status === 206 || /bytes/i.test(upRes.headers.get("accept-ranges") || "");
          if (!upSupportsByte) outHeaders.set("Accept-Ranges", "none");
          if (rm && upEnd !== "" && total > 0 && upRes.status === 206) {
            outHeaders.set("Content-Range", `bytes ${s}-${e}/${total}`);
            outHeaders.set("Content-Length", String(e - s + 1));
            return new Response(upRes.body, { status: 206, headers: outHeaders });
          }
          if (total > 0) outHeaders.set("Content-Length", String(total));
          return new Response(upRes.body, { status: 200, headers: outHeaders });
        }

        // Method 8 (DEFLATE): linear zero-JS passthrough (Accept-Ranges: none avoids 20-30s MKV tail Cues freeze!) + ?seek_byte=N MKV Cluster splice
        const totalUncomp = info.uncompSize || 0;
        outHeaders.set("Accept-Ranges", "none");
        outHeaders.set("X-Zip-Method", "8");
        if (totalUncomp > 0) outHeaders.set("X-Media-Size", String(totalUncomp));
        const seekByte = (Number.isFinite(seekByteRaw) && seekByteRaw > 4096)
          ? (totalUncomp > 65536 ? Math.min(totalUncomp - 65536, Math.floor(seekByteRaw)) : Math.floor(seekByteRaw))
          : 0;
        if (method === "HEAD") {
          return new Response(null, { status: 200, headers: outHeaders });
        }
        const compEnd = info.compSize > 0 ? String(info.dataOff + info.compSize - 1) : "";
        const upRes = await fetch(info.finalUrl || targetUrl.href, {
          redirect: "follow",
          headers: { Range: `bytes=${info.dataOff}-${compEnd}`, "User-Agent": "Mozilla/5.0" }
        });
        if (!upRes.ok || !upRes.body) { upRes.body?.cancel?.().catch(() => {}); return json({ error: "Upstream ZIP stream unavailable" }, upRes.status || 502, cors); }
        const rawVideoStream = upRes.body.pipeThrough(new DecompressionStream("deflate-raw"));

        // Instant zero-JS C++ passthrough when starting linearly from byte 0 (1-2.6s startup!)
        if (seekByte <= 0) {
          return new Response(rawVideoStream, { status: 200, headers: outHeaders });
        }

        // Fast Cluster-aligned Matroska splice for ?seek_byte=N: emits [MKV Header 0..firstCluster] + [Cluster >= seekByte..]
        const findMkvClusterOffset = (buf, fromIdx) => {
          const lim = buf.length - 12;
          for (let i = Math.max(0, fromIdx); i < lim; i++) {
            if (buf[i] === 0x1F && buf[i + 1] === 0x43 && buf[i + 2] === 0xB6 && buf[i + 3] === 0x75) {
              const fb = buf[i + 4];
              let vLen = 1, mask = 0x80;
              while (vLen <= 8 && !(fb & mask)) { vLen++; mask >>= 1; }
              if (vLen <= 8 && i + 4 + vLen + 1 < buf.length && buf[i + 4 + vLen] === 0xE7) {
                const tb = buf[i + 4 + vLen + 1];
                if (tb >= 0x81 && tb <= 0x88) return i;
              }
            }
          }
          return -1;
        };

        const reader = rawVideoStream.getReader();
        const hdrChunks = [];
        let hdrTotal = 0;
        let mkvHeader = null;
        let scanTail = new Uint8Array(0);
        let curOff = 0;
        let spliced = false;
        const splicedStream = new ReadableStream({
          async pull(ctrl) {
            try {
              while (true) {
                const { value, done } = await reader.read();
                if (done || !value) { ctrl.close(); return; }
                const chunkStart = curOff;
                curOff += value.byteLength;
                if (spliced) {
                  ctrl.enqueue(value);
                  return;
                }
                if (!mkvHeader) {
                  hdrChunks.push(value);
                  hdrTotal += value.byteLength;
                  const probeLen = Math.min(hdrTotal, 131072);
                  const merged = new Uint8Array(probeLen);
                  let mp = 0;
                  for (const hc of hdrChunks) {
                    const tk = Math.min(hc.byteLength, probeLen - mp);
                    if (tk > 0) { merged.set(tk === hc.byteLength ? hc : hc.subarray(0, tk), mp); mp += tk; }
                  }
                  const c0 = findMkvClusterOffset(merged, 64);
                  if (c0 > 64) {
                    mkvHeader = merged.subarray(0, c0);
                    hdrChunks.length = 0;
                    if (curOff >= seekByte) {
                      const cAt = findMkvClusterOffset(value, Math.max(0, seekByte - chunkStart));
                      if (cAt >= 0) {
                        ctrl.enqueue(mkvHeader);
                        ctrl.enqueue(value.subarray(cAt));
                        spliced = true;
                        return;
                      }
                      scanTail = value.slice(Math.max(0, value.byteLength - 16));
                    } else if (curOff + 16 >= seekByte) {
                      scanTail = value.slice(Math.max(0, value.byteLength - 16));
                    }
                  } else if (hdrTotal >= 131072) {
                    mkvHeader = merged;
                    hdrChunks.length = 0;
                  }
                  continue;
                }
                if (curOff < seekByte) {
                  if (curOff + 16 >= seekByte) scanTail = value.slice(Math.max(0, value.byteLength - 16));
                  continue;
                }
                const comb = scanTail.length ? new Uint8Array(scanTail.length + value.byteLength) : value;
                if (scanTail.length) { comb.set(scanTail, 0); comb.set(value, scanTail.length); }
                const relGoal = Math.max(0, (seekByte - chunkStart) + scanTail.length);
                const cOff = findMkvClusterOffset(comb, Math.max(0, relGoal - 16));
                if (cOff >= 0) {
                  ctrl.enqueue(mkvHeader);
                  ctrl.enqueue(cOff === 0 ? comb : comb.subarray(cOff));
                  scanTail = new Uint8Array(0);
                  spliced = true;
                  return;
                }
                scanTail = comb.slice(Math.max(0, comb.length - 16));
              }
            } catch (e) {
              reader.cancel().catch(() => {});
              ctrl.error(e);
            }
          },
          cancel() { return reader.cancel().catch(() => {}); }
        });
        return new Response(splicedStream, { status: 200, headers: outHeaders });
      }

      if (action === "media_proxy") {
        if (method !== "GET" && method !== "HEAD") return json({ error: "Method not allowed" }, 405, cors);
        const targetUrl = isPublicHttpsStreamUrl(url.searchParams.get("url"));
        if (!targetUrl) return json({ error: "A valid public HTTPS media URL is required" }, 400, cors);
        const dispType = url.searchParams.get("dl") === "1" ? "attachment" : "inline";
        const upHeaders = new Headers({ "User-Agent": "Mozilla/5.0" });
        const range = request.headers.get("Range");
        const ifRange = request.headers.get("If-Range");
        if (range && /^bytes=(?:\d+-\d*|-\d+)$/.test(range.trim())) upHeaders.set("Range", range.trim());
        else if (method === "HEAD") upHeaders.set("Range", "bytes=0-0");
        if (ifRange && range) upHeaders.set("If-Range", ifRange);
        const upRes = await fetch(targetUrl.href, { redirect: "follow", headers: upHeaders });
        if (!upRes.ok) {
          upRes.body?.cancel?.().catch(() => {});
          return json({ error: "Upstream media unavailable", status: upRes.status }, upRes.status || 502, cors);
        }
        const rawProxyCt = (upRes.headers.get("content-type") || "").toLowerCase();
        if (/\b(?:x-)?zip\b/i.test(rawProxyCt)) {
          upRes.body?.cancel?.().catch(() => {});
          return Response.redirect(`${url.origin}/?action=zip_stream&url=${encodeURIComponent(targetUrl.href)}`, 302);
        }
        const meta = extractDriveMeta(upRes);
        const pathMime = inferMediaMimeFromPath(targetUrl.pathname, "");
        const finalMime = (meta.resolvedMime && meta.resolvedMime !== "application/octet-stream") ? meta.resolvedMime : (pathMime || "video/mp4");
        const outHeaders = new Headers(cors);
        for (const h of ["content-range", "content-length", "etag", "last-modified"]) {
          const val = upRes.headers.get(h);
          if (val) outHeaders.set(h, val);
        }
        if (method === "HEAD" && upRes.status === 206 && meta.sizeBytes) {
          outHeaders.delete("content-range");
          outHeaders.set("content-length", String(meta.sizeBytes));
        }
        const upAcceptsRange = (upRes.status === 206) || /bytes/i.test(upRes.headers.get("accept-ranges") || "");
        outHeaders.set("Accept-Ranges", upAcceptsRange ? "bytes" : "none");
        outHeaders.set("Content-Type", finalMime);
        outHeaders.set("Content-Disposition", `${dispType}; filename*=UTF-8''${encodeURIComponent(meta.original || "stream.mp4")}`);
        outHeaders.set("Cache-Control", "private, max-age=3600");
        outHeaders.set("X-Content-Type-Options", "nosniff");
        if (method === "HEAD") {
          upRes.body?.cancel?.().catch(() => {});
          return new Response(null, { status: 200, headers: outHeaders });
        }
        return new Response(upRes.body, { status: upRes.status, statusText: upRes.statusText, headers: outHeaders });
      }

      if (action === "stream_prepare_url") {
        if (method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
        if (!env.ALLOWED_ORIGIN || request.headers.get("Origin") !== env.ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403, cors);
        const body = await readJson(request, 8192);
        const sourceUrl = isPublicHttpsStreamUrl(body.url);
        if (!sourceUrl) return json({ error: "A public HTTPS media URL is required" }, 400, cors);
        const keyBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sourceUrl.href));
        const cacheKey = "url_" + [...new Uint8Array(keyBytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
        const accountId = String(env.STREAM_ACCOUNT_ID || "").trim();
        const apiToken = String(env.STREAM_API_TOKEN || "").trim();
        if (!accountId || !apiToken) return json({ error: "Cloudflare Stream is not configured on this Worker" }, 503, cors);
        const cached = await getStreamCache(env, cacheKey);
        if (cached && /^[A-Za-z0-9_-]{20,80}$/.test(String(cached.uid || ""))) return json({ ok: true, uid: cached.uid, cached: true }, 200, cors);
        let sourceName = sourceUrl.hostname;
        try {
          const candidateName = decodeURIComponent(sourceUrl.pathname.split("/").pop() || "").trim();
          if (candidateName) sourceName = candidateName;
        } catch {}
        const isZipSource = /\.(?:zip)(?:$|[?#])|\.(?:mkv|mp4|m4v|webm|mov|avi|ts|m2ts)\.zip(?:$|[?#])/i.test(sourceUrl.pathname);
        const copySourceUrl = isZipSource ? `${url.origin}/?action=zip_stream&url=${encodeURIComponent(sourceUrl.href)}` : sourceUrl.href;
        const upstream = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/stream/copy", {
          method: "POST",
          headers: { "Authorization": "Bearer " + apiToken, "Content-Type": "application/json" },
          body: JSON.stringify({ url: copySourceUrl, meta: { name: sourceName.replace(/\.zip$/i, "").slice(0, 120) }, encodingMode: "previewFirst" })
        });
        const payload = await upstream.json().catch(() => ({}));
        const uid = String(payload?.result?.uid || "");
        if (!upstream.ok || !payload?.success || !/^[A-Za-z0-9_-]{20,80}$/.test(uid)) return json({ error: "Cloudflare Stream could not prepare this source", details: (payload?.errors || []).map(item => String(item.message || item.code || "")).join("; ").slice(0, 500) }, upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, cors);
        await putStreamCache(env, cacheKey, uid);
        return json({ ok: true, uid, cached: false }, 200, cors);
      }

      if (action === "stream_status") {
        if (method !== "GET") return json({ error: "Method not allowed" }, 405, cors);
        if (!env.ALLOWED_ORIGIN || request.headers.get("Origin") !== env.ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403, cors);
        const uid = String(url.searchParams.get("uid") || "");
        if (!/^[A-Za-z0-9_-]{20,80}$/.test(uid)) return json({ error: "Invalid Stream video id" }, 400, cors);
        const accountId = String(env.STREAM_ACCOUNT_ID || "").trim();
        const apiToken = String(env.STREAM_API_TOKEN || "").trim();
        if (!accountId || !apiToken) return json({ error: "Cloudflare Stream is not configured on this Worker" }, 503, cors);
        const upstream = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/stream/" + encodeURIComponent(uid), {
          headers: { "Authorization": "Bearer " + apiToken }
        });
        const payload = await upstream.json().catch(() => ({}));
        if (!upstream.ok || !payload?.success) return json({ error: "Could not check Cloudflare Stream status" }, upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502, cors);
        const result = payload.result || {};
        return json({ ok: true, ready: Boolean(result.readyToStream), state: String(result.status?.state || "processing"), pctComplete: Number(result.pctComplete) || 0, playbackUrl: result.readyToStream ? String(result.playback?.hls || "") : "" }, 200, cors);
      }

      if (action === "dl_check") {
        if (method !== "GET") return json({ error: "Method not allowed" }, 405, cors);
        const id = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) return json({ ok: false, error: "Invalid file id" }, 400, cors);
        const checkRes = await resolveDriveUpstream(id, new Headers({ Range: "bytes=0-0" }));
        if (checkRes.failure) {
          return json({
            ok: false,
            quotaExceeded: checkRes.failure.status === 429,
            code: checkRes.failure.code || "DRIVE_TEMPORARY_LIMIT",
            message: checkRes.failure.error || "Download V1 unavailable"
          }, 200, { ...cors, "Cache-Control": "no-store" });
        }
        if (!checkRes.upstream || !checkRes.upstream.ok) {
          checkRes.upstream?.body?.cancel?.().catch(() => {});
          const st = checkRes.status || checkRes.upstream?.status || 502;
          return json({ ok: false, quotaExceeded: st === 429 || st === 403, code: checkRes.errorCode || "DRIVE_DOWNLOAD_UNAVAILABLE" }, 200, { ...cors, "Cache-Control": "no-store" });
        }
        const directUrl = (checkRes.upstream.url && /^https:\/\//i.test(checkRes.upstream.url)) ? checkRes.upstream.url : "";
        checkRes.upstream.body?.cancel?.().catch(() => {});
        return json({ ok: Boolean(directUrl), directUrl }, 200, { ...cors, "Cache-Control": "no-store" });
      }

      if (action === "probe") {
        if (method !== "GET" && method !== "HEAD") return json({ error: "Method not allowed" }, 405, cors);
        const id = url.searchParams.get("id") || "";
        if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) return json({ ok: false, error: "Invalid file id" }, 400, cors);
        const probeRes = await resolveDriveUpstream(id, new Headers({ Range: "bytes=0-0" }));
        if (probeRes.failure) return json({ ok: false, code: probeRes.failure.code, playable: false }, probeRes.failure.status, cors);
        if (!probeRes.upstream || !probeRes.upstream.ok) {
          probeRes.upstream?.body?.cancel?.().catch(() => {});
          return json({ ok: false, playable: false }, probeRes.status || probeRes.upstream?.status || 502, cors);
        }
        const meta = extractDriveMeta(probeRes.upstream);
        const acceptRanges = (probeRes.upstream.headers.get("accept-ranges") || "").toLowerCase() === "bytes" || probeRes.upstream.status === 206;
        probeRes.upstream.body?.cancel?.().catch(() => {});
        const playable = meta.resolvedMime.startsWith("video/") || meta.resolvedMime.startsWith("audio/");
        const mediaKind = meta.resolvedMime.startsWith("audio/") ? "audio" : (meta.resolvedMime.startsWith("video/") ? "video" : "file");
        return json({
          ok: true,
          id,
          filename: meta.original,
          ext: meta.ext,
          mime: meta.resolvedMime,
          mediaKind,
          playable,
          sizeBytes: meta.sizeBytes,
          acceptRanges
        }, 200, { ...cors, "Cache-Control": "private, max-age=300" });
      }

      if (action === "download" || (!action && url.searchParams.has("id"))) {
        const attemptId = url.searchParams.get("attempt") || "";
        const isStreamMode = url.searchParams.get("mode") === "stream";
        if (method !== "GET" && method !== "HEAD") {
          return isStreamMode ? json({ error: "Method not allowed" }, 405, cors) : downloadFailurePage({ code: "METHOD_NOT_ALLOWED" }, 405, cors, env.ALLOWED_ORIGIN, attemptId);
        }
        const id = url.searchParams.get("id") || "";
        const subj = safeFilename(url.searchParams.get("subj") || "Subject");
        if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) {
          return isStreamMode ? json({ error: "Invalid file id" }, 400, cors) : downloadFailurePage({ code: "INVALID_FILE_ID" }, 400, cors, env.ALLOWED_ORIGIN, attemptId);
        }
        const upstreamHeaders = new Headers();
        const range = request.headers.get("Range");
        const ifRange = request.headers.get("If-Range");
        if (range && /^bytes=(?:\d+-\d*|-\d+)$/.test(range.trim())) upstreamHeaders.set("Range", range.trim());
        else if (method === "HEAD") upstreamHeaders.set("Range", "bytes=0-0");
        if (ifRange && range) upstreamHeaders.set("If-Range", ifRange);
        const driveRes = await resolveDriveUpstream(id, upstreamHeaders);
        if (driveRes.failure) {
          return isStreamMode
            ? json(driveRes.failure, driveRes.failure.status, { ...cors, "Retry-After": driveRes.failure.status === 429 ? "86400" : "0" })
            : downloadFailurePage(driveRes.failure, driveRes.failure.status, { ...cors, "Retry-After": driveRes.failure.status === 429 ? "86400" : "0" }, env.ALLOWED_ORIGIN, attemptId);
        }
        if (!driveRes.upstream) {
          return isStreamMode ? json({ error: driveRes.errorCode || "Stream unavailable" }, driveRes.status || 502, cors) : downloadFailurePage({ code: driveRes.errorCode || "DRIVE_DOWNLOAD_UNAVAILABLE" }, driveRes.status || 502, cors, env.ALLOWED_ORIGIN, attemptId);
        }
        const upstream = driveRes.upstream;
        if (!upstream.ok) {
          upstream.body?.cancel?.().catch(() => {});
          return isStreamMode ? json({ error: "Upstream stream failed", status: upstream.status }, upstream.status || 502, cors) : downloadFailurePage({ code: "UPSTREAM_DOWNLOAD_FAILED" }, upstream.status || 502, cors, env.ALLOWED_ORIGIN, attemptId);
        }
        const meta = extractDriveMeta(upstream);
        if (isStreamMode) {
          const forcedMime = (url.searchParams.get("mime") || "").trim().toLowerCase();
          const finalMime = /^(?:video|audio)\/[a-z0-9.+-]+$/i.test(forcedMime) ? forcedMime : meta.resolvedMime;
          const outHeaders = new Headers(cors);
          for (const h of ["content-range", "content-length", "etag", "last-modified"]) {
            const val = upstream.headers.get(h);
            if (val) outHeaders.set(h, val);
          }
          if (method === "HEAD" && upstream.status === 206 && meta.sizeBytes) {
            outHeaders.delete("content-range");
            outHeaders.set("content-length", String(meta.sizeBytes));
          }
          outHeaders.set("Accept-Ranges", "bytes");
          outHeaders.set("Content-Type", finalMime);
          outHeaders.set("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(meta.original)}`);
          outHeaders.set("Cache-Control", "private, max-age=604800, immutable");
          outHeaders.set("X-Content-Type-Options", "nosniff");
          if (method === "HEAD") {
            upstream.body?.cancel?.().catch(() => {});
            return new Response(null, { status: 200, headers: outHeaders });
          }
          return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: outHeaders });
        }
        const original = meta.original;
        const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
        const day = ["sun","mon","tue","wed","thu","fri","sat"][now.getDay()];
        const date = `${String(now.getDate()).padStart(2,"0")}_${String(now.getMonth()+1).padStart(2,"0")}_${String(now.getFullYear()).slice(-2)}`;
        const hour = now.getHours() % 12 || 12, ampm = now.getHours() >= 12 ? "pm" : "am";
        const time = `${String(hour).padStart(2,"0")}_${String(now.getMinutes()).padStart(2,"0")}_${String(now.getSeconds()).padStart(2,"0")} ${ampm}`;
        const extensionMatch = original.match(/(\.[A-Za-z0-9]{1,12})$/);
        const extension = extensionMatch ? extensionMatch[1] : "";
        const originalBase = extension ? original.slice(0, -extension.length) : original;
        const filename = `(Ankits_Cloud)${originalBase}[${subj}][${date}][${day}][${time}]${extension}`;
        const out = method === "HEAD" ? new Response(null, { status: 200, headers: new Headers(upstream.headers) }) : new Response(upstream.body, upstream);
        if (method === "HEAD") {
          upstream.body?.cancel?.().catch(() => {});
          if (upstream.status === 206 && meta.sizeBytes) {
            out.headers.delete("content-range");
            out.headers.set("content-length", String(meta.sizeBytes));
          }
        }
        for (const [name,value] of Object.entries(cors)) out.headers.set(name,value);
        out.headers.set("Accept-Ranges", "bytes");
        out.headers.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
        out.headers.set("Content-Type", driveRes.contentType || meta.rawCt);
        out.headers.set("Cache-Control", "no-store");
        out.headers.set("X-Content-Type-Options", "nosniff");
        return out;
      }

      const proxyActionUrl = new URL(request.url);
      if (proxyActionUrl.searchParams.get("action") === "proxy_img") {
        if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, cors);
        const rawTarget = (proxyActionUrl.searchParams.get("url") || "").trim();
        if (!rawTarget || rawTarget.length > 2048) return json({ error: "Invalid image URL" }, 400, cors);

        const isAllowedPublicHost = (host) => {
          const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
          if (!h || h.includes(":") || h === "localhost") return false;
          if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost") || h.endsWith(".arpa")) return false;
          // Require a standard public domain TLD (blocks raw/hex/octal/integer IPs)
          return /(\.[a-z]{2,}|\.xn--[a-z0-9]+)$/i.test(h);
        };

        let curUrl;
        try {
          curUrl = new URL(rawTarget);
        } catch {
          return json({ error: "Malformed image URL" }, 400, cors);
        }
        if (curUrl.protocol !== "https:" || curUrl.username || curUrl.password || !isAllowedPublicHost(curUrl.hostname)) {
          return json({ error: "Blocked image origin" }, 403, cors);
        }

        let upstream = null;
        for (let hop = 0; hop <= 3; hop++) {
          upstream = await fetch(curUrl.toString(), {
            method: "GET",
            redirect: "manual",
            headers: { "User-Agent": "Mozilla/5.0" }
          });
          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get("location");
            if (!loc || hop === 3) return json({ error: "Too many redirects" }, 502, cors);
            try {
              curUrl = new URL(loc, curUrl);
            } catch {
              return json({ error: "Invalid redirect URL" }, 400, cors);
            }
            if (curUrl.protocol !== "https:" || curUrl.username || curUrl.password || !isAllowedPublicHost(curUrl.hostname)) {
              return json({ error: "Blocked redirect target" }, 403, cors);
            }
            continue;
          }
          break;
        }
        if (!upstream || !upstream.ok) return json({ error: "Upstream image error" }, upstream ? upstream.status : 502, cors);

        const ct = (upstream.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        if (!/^image\/(?!svg\+xml$)[a-z0-9.+-]+$/i.test(ct)) {
          return json({ error: "Unsupported content type" }, 415, cors);
        }
        const cl = parseInt(upstream.headers.get("content-length") || "0", 10);
        if (cl > 8 * 1024 * 1024) {
          return json({ error: "Image too large" }, 413, cors);
        }

        const headers = new Headers(cors);
        headers.set("Content-Type", ct);
        headers.set("Cache-Control", "public, max-age=86400");
        headers.set("X-Content-Type-Options", "nosniff");
        if (cl > 0) headers.set("Content-Length", String(cl));
        return new Response(upstream.body, { status: 200, headers });
      }

      const isHfPath = !action && url.pathname.startsWith("/hf/");
      if (isHfPath) {
        if (method !== "GET" && method !== "HEAD") return json({ error: "Method not allowed" }, 405, cors);
        let hfPath = "";
        try { hfPath = decodeURIComponent(url.pathname.slice(4)); } catch { return json({ error: "Invalid HF path" }, 400, cors); }
        hfPath = hfPath.trim().replace(/^\/+/, "");
        if (!hfPath || hfPath.length > 512 || hfPath.includes("..") || hfPath.includes("\\") || /[\u0000-\u001f\u007f]/u.test(hfPath)) {
          return json({ error: "Invalid HF path" }, 400, cors);
        }
        const parts = hfPath.split("/").filter(Boolean);
        if (parts.length < 3 || !/^[A-Za-z0-9._-]+$/.test(parts[0]) || !/^[A-Za-z0-9._-]+$/.test(parts[1])) {
          return json({ error: "Invalid HF dataset path" }, 400, cors);
        }
        const HF_MIME_MAP = {
          m3u8: "application/vnd.apple.mpegurl",
          ts: "video/mp2t",
          m4s: "video/iso.segment",
          mp4: "video/mp4",
          vtt: "text/vtt; charset=utf-8",
          srt: "application/x-subrip; charset=utf-8"
        };
        const ext = (hfPath.match(/\.([A-Za-z0-9]{1,12})$/) || [])[1]?.toLowerCase() || "";
        const rangeHeader = request.headers.get("Range");
        const edgeCache = (typeof caches !== "undefined" && caches.default) ? caches.default : null;
        const canEdgeCache = Boolean(edgeCache && method === "GET" && !rangeHeader && HF_MIME_MAP[ext]);
        const cacheKeyUrl = new URL(url.origin + url.pathname);
        if (canEdgeCache) {
          const cachedRes = await edgeCache.match(cacheKeyUrl.href).catch(() => null);
          if (cachedRes) {
            const ch = new Headers(cachedRes.headers);
            for (const [k, v] of Object.entries(cors)) ch.set(k, v);
            return new Response(cachedRes.body, { status: cachedRes.status, headers: ch });
          }
        }

        const upstreamUrl = `https://huggingface.co/datasets/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}/resolve/main/${parts.slice(2).map(encodeURIComponent).join("/")}`;
        const isDirectRedirectSeg = method === "GET" && (ext === "ts" || ext === "m4s" || ext === "mp4");
        if (isDirectRedirectSeg) {
          const now = Date.now();
          let cachedLoc = HF_LOC_CACHE.get(upstreamUrl);
          if (!cachedLoc || cachedLoc.exp <= now) {
            const reqHeaders = new Headers();
            if (env.HF_TOKEN) reqHeaders.set("Authorization", `Bearer ${env.HF_TOKEN}`);
            const r1 = await fetch(upstreamUrl, { method: "HEAD", headers: reqHeaders, redirect: "manual" });
            if (r1.status >= 300 && r1.status < 400) {
              const loc = r1.headers.get("Location");
              if (loc) {
                const absLoc = new URL(loc, upstreamUrl).href;
                if (HF_LOC_CACHE.size > 300) HF_LOC_CACHE.clear();
                cachedLoc = { url: absLoc, exp: now + 300000 };
                HF_LOC_CACHE.set(upstreamUrl, cachedLoc);
              }
            }
          }
          if (cachedLoc && /^https:\/\/[^/]*\.(?:hf\.co|huggingface\.co)\//i.test(cachedLoc.url)) {
            const rh = new Headers(cors);
            rh.set("Location", cachedLoc.url);
            rh.set("Cache-Control", "private, max-age=180");
            return new Response(null, { status: 302, headers: rh });
          }
        }
        const fetchFromHf = async (bypassLocCache) => {
          const now = Date.now();
          let directTarget = !bypassLocCache ? HF_LOC_CACHE.get(upstreamUrl) : null;
          if (directTarget && directTarget.exp > now) {
            const dh = new Headers();
            if (rangeHeader && method === "GET") dh.set("Range", rangeHeader);
            const r = await fetch(directTarget.url, { method, headers: dh, redirect: "follow" });
            if (r.ok || r.status === 206) return r;
            HF_LOC_CACHE.delete(upstreamUrl);
          }
          const reqHeaders = new Headers();
          if (env.HF_TOKEN) reqHeaders.set("Authorization", `Bearer ${env.HF_TOKEN}`);
          if (rangeHeader && method === "GET") reqHeaders.set("Range", rangeHeader);
          const r1 = await fetch(upstreamUrl, { method, headers: reqHeaders, redirect: "manual" });
          if (r1.status >= 300 && r1.status < 400) {
            const loc = r1.headers.get("Location");
            if (loc) {
              const absLoc = new URL(loc, upstreamUrl).href;
              if (HF_LOC_CACHE.size > 300) HF_LOC_CACHE.clear();
              HF_LOC_CACHE.set(upstreamUrl, { url: absLoc, exp: now + 480000 });
              const dh = new Headers();
              if (rangeHeader && method === "GET") dh.set("Range", rangeHeader);
              return fetch(absLoc, { method, headers: dh, redirect: "follow" });
            }
          }
          return r1;
        };

        const upstreamRes = await fetchFromHf(false);
        if (!upstreamRes.ok && upstreamRes.status !== 206) {
          return json({ error: `HF upstream error ${upstreamRes.status}` }, upstreamRes.status === 404 ? 404 : 502, cors);
        }

        const cacheCtrl = ext === "m3u8" ? "public, max-age=30" : "public, max-age=3600";
        const outHeaders = new Headers(cors);
        outHeaders.set("Accept-Ranges", "bytes");
        outHeaders.set("Content-Type", HF_MIME_MAP[ext] || upstreamRes.headers.get("Content-Type") || "application/octet-stream");
        outHeaders.set("Cache-Control", cacheCtrl);
        outHeaders.set("X-Content-Type-Options", "nosniff");
        const cl = upstreamRes.headers.get("Content-Length");
        const cr = upstreamRes.headers.get("Content-Range");
        if (cl) outHeaders.set("Content-Length", cl);
        if (cr) outHeaders.set("Content-Range", cr);

        const clientRes = new Response(method === "HEAD" ? null : upstreamRes.body, { status: upstreamRes.status, headers: outHeaders });
        if (canEdgeCache && upstreamRes.status === 200) {
          const putPromise = edgeCache.put(cacheKeyUrl.href, clientRes.clone()).catch(() => {});
          if (ctx?.waitUntil) ctx.waitUntil(putPromise);
        }
        return clientRes;
      }

      const isR2Path = !action && url.pathname.startsWith("/r2/");
      if (action === "r2_stream" || isR2Path) {
        if (method !== "GET" && method !== "HEAD") return json({ error: "Method not allowed" }, 405, cors);
        if (!env.VIDEO_R2) return json({ error: "R2 bucket binding VIDEO_R2 is not configured yet" }, 503, cors);
        let rawKey = "";
        if (isR2Path) {
          try { rawKey = decodeURIComponent(url.pathname.slice(4)); } catch { return json({ error: "Invalid video path" }, 400, cors); }
        } else {
          rawKey = String(url.searchParams.get("key") || "");
        }
        rawKey = rawKey.trim().replace(/^\/+/, "");
        if (!rawKey || rawKey.length > 512 || rawKey.includes("..") || rawKey.includes("\\") || /[\u0000-\u001f\u007f]/u.test(rawKey)) {
          return json({ error: "Invalid video key" }, 400, cors);
        }
        const R2_MIME_MAP = {
          m3u8: "application/vnd.apple.mpegurl",
          ts: "video/mp2t",
          m4s: "video/iso.segment",
          mp4: "video/mp4",
          m4v: "video/mp4",
          webm: "video/webm",
          mkv: "video/x-matroska",
          mov: "video/quicktime",
          mp3: "audio/mpeg",
          m4a: "audio/mp4",
          aac: "audio/aac",
          ogg: "audio/ogg",
          opus: "audio/ogg",
          wav: "audio/wav",
          flac: "audio/flac",
          vtt: "text/vtt; charset=utf-8",
          srt: "application/x-subrip; charset=utf-8",
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          png: "image/png",
          webp: "image/webp"
        };
        const ext = (rawKey.match(/\.([A-Za-z0-9]{1,12})$/) || [])[1]?.toLowerCase() || "";
        const contentType = R2_MIME_MAP[ext] || "application/octet-stream";

        const rangeHeader = request.headers.get("Range");
        let parsedRange = undefined;
        let requestedStart = 0;
        let requestedEnd = null;
        if (rangeHeader && method === "GET") {
          const rm = rangeHeader.trim().match(/^bytes=(\d*)-(\d*)$/);
          if (rm) {
            if (rm[1] !== "" && rm[2] !== "") {
              requestedStart = Number(rm[1]);
              requestedEnd = Number(rm[2]);
              if (Number.isFinite(requestedStart) && Number.isFinite(requestedEnd) && requestedEnd >= requestedStart) {
                parsedRange = { offset: requestedStart, length: requestedEnd - requestedStart + 1 };
              }
            } else if (rm[1] !== "") {
              requestedStart = Number(rm[1]);
              if (Number.isFinite(requestedStart)) parsedRange = { offset: requestedStart };
            } else if (rm[2] !== "") {
              const suffix = Number(rm[2]);
              if (Number.isFinite(suffix) && suffix > 0) parsedRange = { suffix };
            }
          }
        }

        const obj = method === "HEAD"
          ? await env.VIDEO_R2.head(rawKey)
          : await env.VIDEO_R2.get(rawKey, parsedRange ? { range: parsedRange } : undefined);
        if (!obj) return json({ error: "Video file not found in R2" }, 404, cors);

        const outHeaders = new Headers(cors);
        outHeaders.set("Accept-Ranges", "bytes");
        outHeaders.set("Content-Type", obj.httpMetadata?.contentType || contentType);
        outHeaders.set("Cache-Control", ext === "m3u8" ? "private, max-age=30" : "private, max-age=3600");
        outHeaders.set("X-Content-Type-Options", "nosniff");
        if (obj.httpEtag) outHeaders.set("ETag", obj.httpEtag);

        if (method === "HEAD") {
          outHeaders.set("Content-Length", String(obj.size));
          return new Response(null, { status: 200, headers: outHeaders });
        }

        if (parsedRange && obj.range) {
          const start = obj.range.offset ?? 0;
          const length = obj.range.length ?? Math.max(0, obj.size - start);
          const end = start + Math.max(0, length - 1);
          outHeaders.set("Content-Range", `bytes ${start}-${end}/${obj.size}`);
          outHeaders.set("Content-Length", String(length));
          return new Response(obj.body, { status: 206, headers: outHeaders });
        }

        outHeaders.set("Content-Length", String(obj.size));
        return new Response(obj.body, { status: 200, headers: outHeaders });
      }

      return json({ error: "Unknown action" }, 404, cors);
    } catch (error) {
      if (action === "download" || (!action && url.searchParams.has("id"))) return downloadFailurePage({ code: "DOWNLOAD_FAILED" }, 500, cors, env.ALLOWED_ORIGIN, url.searchParams.get("attempt") || "");
      return json({ error: error instanceof SyntaxError ? "Invalid JSON" : "Request could not be completed" }, 500, cors);
    }
  }
};

// ADMIN_LOCK stores the single admin session and the activity index/per-student Durable Objects.
export class AdminSessionLock {
  constructor(state) { this.state = state; }
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/stream-cache/get" && request.method === "GET") {
      const fileId = new URL(request.url).searchParams.get("fileId") || "";
      if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId)) return json({ error: "Invalid file id" }, 400);
      return json((await this.state.storage.get("stream-media:" + fileId)) || {});
    }
    if (path === "/stream-cache/put" && request.method === "POST") {
      const fileId = String(body.fileId || "");
      const uid = String(body.uid || "");
      if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId) || !/^[A-Za-z0-9_-]{20,80}$/.test(uid)) return json({ error: "Invalid stream cache entry" }, 400);
      await this.state.storage.put("stream-media:" + fileId, { uid, cachedAt: Date.now() });
      return json({ success: true });
    }
    const body = await request.json().catch(() => ({}));
    if (path.startsWith("/movie-requests/")) {
      const now = Date.now();
      const cutoff = now - MOVIE_REQ_TTL_MS;
      const listByPrefix = async (prefix) => {
        const rows = [];
        let startAfter;
        do {
          const page = await this.state.storage.list({ prefix, limit: 1000, ...(startAfter ? { startAfter } : {}) });
          rows.push(...page.entries());
          if (page.size < 1000) break;
          startAfter = [...page.keys()].at(-1);
        } while (startAfter);
        return rows;
      };
      const allRows = await listByPrefix("mreq:");
      const expiredKeys = [];
      const active = new Map();
      for (const [k, val] of allRows) {
        const createdAt = Number(val?.createdAt || 0);
        if (!val || !Number.isFinite(createdAt) || createdAt < cutoff) {
          expiredKeys.push(k);
          continue;
        }
        active.set(k, { ...val, expiresAt: createdAt + MOVIE_REQ_TTL_MS });
      }
      const allNotifRows = await listByPrefix("mnotif:");
      const activeNotifs = new Map();
      for (const [k, val] of allNotifRows) {
        const createdAt = Number(val?.createdAt || 0);
        if (!val || !Number.isFinite(createdAt) || createdAt < cutoff) {
          expiredKeys.push(k);
          continue;
        }
        activeNotifs.set(k, { ...val, expiresAt: createdAt + MOVIE_REQ_TTL_MS });
      }
      for (let i = 0; i < expiredKeys.length; i += 100) {
        await this.state.storage.delete(expiredKeys.slice(i, i + 100));
      }
      const pushNotif = async ({ targetRole, targetKey, eventType, title, actor, message = "" }) => {
        if (!targetRole || !targetKey || !eventType || !title) return null;
        if (activeNotifs.size >= MOVIE_NOTIF_MAX_GLOBAL) {
          const oldest = [...activeNotifs.entries()].sort((a, b) => Number(a[1].createdAt || 0) - Number(b[1].createdAt || 0)).slice(0, activeNotifs.size - MOVIE_NOTIF_MAX_GLOBAL + 1);
          for (const [ok] of oldest) { activeNotifs.delete(ok); await this.state.storage.delete(ok); }
        }
        const nid = "mn_" + crypto.randomUUID().replaceAll("-", "");
        const recN = {
          id: nid,
          targetRole,
          targetKey,
          eventType,
          title: cleanMovieReqText(title, 180),
          actor: cleanMovieReqText(actor || (targetRole === "student" ? "Admin" : "User"), 120),
          message: cleanMovieReqText(message, 600),
          read: false,
          createdAt: now,
          expiresAt: now + MOVIE_REQ_TTL_MS
        };
        activeNotifs.set("mnotif:" + nid, recN);
        await this.state.storage.put("mnotif:" + nid, recN);
        return recN;
      };
      const getVisibleNotifs = (isAdm) => isAdm
        ? [...activeNotifs.values()]
            .filter(n => n.targetRole === "admin" && n.eventType === "user_deleted")
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
            .slice(0, 40)
        : [];
      const stripReqInternal = (r) => {
        if (!r || typeof r !== "object" || !r._q) return r;
        const { _q, ...pub } = r;
        return pub;
      };
      const makeCounts = (list) => {
        const c = { total: list.length, pending: 0, approved: 0, disapproved: 0 };
        for (const r of list) {
          if (r.status === "approved") c.approved++;
          else if (r.status === "disapproved") c.disapproved++;
          else c.pending++;
        }
        return c;
      };

      const { dayIndex, dayStartMs, nextResetAt } = getIstDayBounds(now);
      const pruneQuotaTs = (arr) => {
        return (Array.isArray(arr) ? arr : [])
          .map(Number)
          .filter(t => Number.isFinite(t) && t >= dayStartMs && t <= now + 60000)
          .sort((a, b) => a - b);
      };
      const buildQuotaStoreKeys = (qk) => {
        const out = { userKey: "", devKeys: [] };
        if (!qk || typeof qk !== "object") return out;
        if (qk.userKey) out.userKey = `mqu:${qk.userKey}`;
        if (qk.didHash) out.devKeys.push(`mqd:did:${qk.didHash}`);
        if (qk.fpHash) out.devKeys.push(`mqd:fp:${qk.fpHash}`);
        if (qk.ipShapeHash) out.devKeys.push(`mqd:ip:${qk.ipShapeHash}`);
        return out;
      };
      const evaluateQuota = async (storageOrTxn, qk, isAdm) => {
        if (isAdm) {
          return {
            unlimited: true,
            userLimit: MOVIE_REQ_MAX_PER_USER_24H, userUsed: 0, userRemaining: 99, userNextUnlockAt: null,
            deviceLimit: MOVIE_REQ_MAX_PER_DEVICE_24H, deviceUsed: 0, deviceRemaining: 99, deviceNextUnlockAt: null,
            effectiveRemaining: 99, blockedBy: null, nextUnlockAt: null, retryAfterMs: 0, serverNow: now
          };
        }
        const { userKey, devKeys } = buildQuotaStoreKeys(qk);
        const uRaw = userKey ? await storageOrTxn.get(userKey) : [];
        const uArr = pruneQuotaTs(uRaw);
        let dMaxCount = 0;
        const devArrays = new Map();
        for (const dk of devKeys) {
          const dArr = pruneQuotaTs(await storageOrTxn.get(dk));
          devArrays.set(dk, dArr);
          if (dArr.length > dMaxCount) dMaxCount = dArr.length;
        }
        const userUsed = uArr.length;
        const userRemaining = Math.max(0, MOVIE_REQ_MAX_PER_USER_24H - userUsed);
        const userWaitUntil = userUsed >= MOVIE_REQ_MAX_PER_USER_24H ? nextResetAt : 0;
        const deviceUsed = dMaxCount;
        const deviceRemaining = Math.max(0, MOVIE_REQ_MAX_PER_DEVICE_24H - deviceUsed);
        const dWaitUntil = deviceUsed >= MOVIE_REQ_MAX_PER_DEVICE_24H ? nextResetAt : 0;
        const deviceNextUnlockAt = dWaitUntil > now ? dWaitUntil : null;
        const userNextUnlockAt = userWaitUntil > now ? userWaitUntil : null;
        const blockedBy = deviceRemaining <= 0 ? "device" : (userRemaining <= 0 ? "user" : null);
        const nextUnlockAt = blockedBy === "device" ? deviceNextUnlockAt : (blockedBy === "user" ? userNextUnlockAt : (deviceNextUnlockAt || userNextUnlockAt || null));
        const retryAfterMs = blockedBy && nextUnlockAt ? Math.max(1000, nextUnlockAt - now) : 0;
        return {
          unlimited: false,
          userLimit: MOVIE_REQ_MAX_PER_USER_24H,
          userUsed,
          userRemaining,
          userNextUnlockAt,
          deviceLimit: MOVIE_REQ_MAX_PER_DEVICE_24H,
          deviceUsed,
          deviceRemaining,
          deviceNextUnlockAt,
          effectiveRemaining: Math.min(userRemaining, deviceRemaining),
          blockedBy,
          nextUnlockAt,
          retryAfterMs,
          dayIndex,
          dayResetAt: nextResetAt,
          serverNow: now,
          _userStoreKey: userKey,
          _uArr: uArr,
          _devArrays: devArrays
        };
      };
      const stripQuotaInternal = (q) => {
        if (!q) return null;
        const { _userStoreKey, _uArr, _devArrays, ...pub } = q;
        return pub;
      };
      const isReqSheetMatched = (reqItem, sLinks) => {
        if (!reqItem || !sLinks || reqItem.manualDisapprovedAt || !reqItem.imdbId) return false;
        const idLow = String(reqItem.imdbId).toLowerCase();
        if (reqItem.type === "episode" && reqItem.seasonNum && reqItem.episodeNum) {
          return Boolean(sLinks.byEpKey?.[`${idLow}:${reqItem.seasonNum}:${reqItem.episodeNum}`] || sLinks.bySeasonKey?.[`${idLow}:${reqItem.seasonNum}`]);
        }
        if (reqItem.type !== "series" && reqItem.type !== "anime") {
          return Boolean(sLinks.byMovieKey?.[idLow]);
        }
        return false;
      };
      const isEligiblePendingRefund = (reqItem, sLinks = null) => {
        if (!reqItem || reqItem.isAdminRequester) return false;
        if (reqItem.status !== "pending") return false;
        if (reqItem.everApproved || reqItem.approvedAt || reqItem.sheetAutoApproved) return false;
        if (reqItem.reviewedBy || reqItem.reviewedAt) return false;
        if (reqItem._q?.lockedByApprove || reqItem._q?.refunded) return false;
        if (isReqSheetMatched(reqItem, sLinks)) return false;
        return true;
      };
      const removeQuotaEntry = (arr, targetTs) => {
        const list = pruneQuotaTs(arr);
        if (!list.length) return { arr: list, removed: false };
        if (Number.isFinite(targetTs) && targetTs > 0) {
          const exactIdx = list.lastIndexOf(targetTs);
          if (exactIdx >= 0) return { arr: [...list.slice(0, exactIdx), ...list.slice(exactIdx + 1)], removed: true };
        }
        return { arr: list.slice(0, -1), removed: true };
      };
      const refundQuotaForRequest = async (storageOrTxn, reqItem) => {
        if (!reqItem || reqItem.isAdminRequester || reqItem.everApproved || reqItem.status === "approved" || reqItem.sheetAutoApproved) return false;
        if (!reqItem._q || reqItem._q.refunded || reqItem._q.lockedByApprove) return false;
        const qMeta = reqItem._q;
        if (Number(qMeta.dayIndex) !== dayIndex) {
          reqItem._q = { ...qMeta, refunded: true };
          return false;
        }
        const { userKey, devKeys } = buildQuotaStoreKeys({
          userKey: qMeta.uKey,
          didHash: qMeta.did,
          fpHash: qMeta.fp,
          ipShapeHash: qMeta.ip
        });
        const targetTs = Number(qMeta.ts || 0);
        let changed = false;
        if (userKey) {
          const resU = removeQuotaEntry(await storageOrTxn.get(userKey), targetTs);
          if (resU.removed) {
            await storageOrTxn.put(userKey, resU.arr);
            changed = true;
          }
        }
        for (const dk of devKeys) {
          const resD = removeQuotaEntry(await storageOrTxn.get(dk), targetTs);
          if (resD.removed) {
            await storageOrTxn.put(dk, resD.arr);
            changed = true;
          }
        }
        reqItem._q = { ...qMeta, refunded: true };
        return changed;
      };

      if (path === "/movie-requests/list" && request.method === "POST") {
        const isAdm = body.admin === true;
        const ownerKey = nameKey(body.student || "");
        const sLinks = body.sheetLinks && typeof body.sheetLinks === "object" ? body.sheetLinks : null;
        if (sLinks) {
          for (const [k, reqItem] of [...active.entries()]) {
            if (!reqItem || reqItem.status !== "pending" || reqItem.manualDisapprovedAt || !reqItem.imdbId) continue;
            if (isReqSheetMatched(reqItem, sLinks)) {
              const updated = {
                ...reqItem,
                status: "approved",
                everApproved: true,
                approvedAt: Number(reqItem.approvedAt || now),
                adminMessage: reqItem.adminMessage || "",
                reviewedAt: now,
                reviewedBy: "G-Sheet",
                sheetAutoApproved: true,
                updatedAt: now,
                _q: reqItem._q ? { ...reqItem._q, refunded: true, lockedByApprove: true } : { refunded: true, lockedByApprove: true }
              };
              active.set(k, updated);
              await this.state.storage.put(k, updated);
            }
          }
        }
        const items = [...active.values()]
          .filter(r => isAdm || r.requesterKey === ownerKey)
          .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
          .map(stripReqInternal);
        const notifications = getVisibleNotifs(isAdm);
        const unreadNotifCount = notifications.filter(n => !n.read).length;
        const quota = await evaluateQuota(this.state.storage, body.quotaKeys, isAdm);
        // Cleanly prune stale >24h quota & disapprove cooldown keys, and return active cooldowns for user
        const staleQuotaKeys = [];
        for (const prefix of ["mqu:", "mqd:"]) {
          const qRows = await listByPrefix(prefix);
          for (const [qk, qv] of qRows) {
            if (!pruneQuotaTs(qv).length) staleQuotaKeys.push(qk);
          }
        }
        const disapproveCooldowns = {};
        const disRows = await listByPrefix("mdis:");
        for (const [dk, dv] of disRows) {
          const uAt = Number(dv?.unlockAt || 0);
          if (!uAt || uAt <= now) {
            staleQuotaKeys.push(dk);
            continue;
          }
          if (!isAdm && ownerKey && dk.startsWith(`mdis:${ownerKey}:`)) {
            const uidPart = dk.slice(`mdis:${ownerKey}:`.length);
            if (uidPart) disapproveCooldowns[uidPart] = uAt;
          }
        }
        if (!isAdm) {
          for (const it of items) {
            if (it.status === "disapproved" && it.uid) {
              const disAt = Number(it.reviewedAt || it.updatedAt || it.createdAt || 0);
              const uAt = disAt > 0 ? disAt + MOVIE_REQ_DISAPPROVE_COOLDOWN_MS : 0;
              if (uAt > now && (!disapproveCooldowns[it.uid] || uAt > disapproveCooldowns[it.uid])) {
                disapproveCooldowns[it.uid] = uAt;
              }
            }
          }
        }
        for (let i = 0; i < staleQuotaKeys.length; i += 100) {
          await this.state.storage.delete(staleQuotaKeys.slice(i, i + 100));
        }
        return json({ success: true, requests: items, notifications, unreadNotifCount, counts: makeCounts(items), quota: stripQuotaInternal(quota), disapproveCooldowns, role: isAdm ? "admin" : "student", ttlMs: MOVIE_REQ_TTL_MS, refreshedAt: now });
      }

      if (path === "/movie-requests/create" && request.method === "POST") {
        const rec = body.record;
        if (!rec || !rec.id || !rec.uid || !rec.requesterKey) return json({ error: "Invalid request record" }, 400);
        const isAdm = body.admin === true;
        const qk = body.quotaKeys;
        if (!isAdm && (!qk || !qk.didHash || !qk.fpHash)) {
          return json({ error: "Device verification required. Page reload karke retry karein." }, 400);
        }
        const mdisKey = `mdis:${rec.requesterKey}:${rec.uid}`;
        const mdisRec = !isAdm ? await this.state.storage.get(mdisKey) : null;
        const dup = [...active.values()].find(r => r.requesterKey === rec.requesterKey && r.uid === rec.uid);
        const disReviewedAt = dup?.status === "disapproved" ? Number(dup.reviewedAt || dup.updatedAt || dup.createdAt || 0) : 0;
        const disUnlockAt = Math.max(
          Number(mdisRec?.unlockAt || 0),
          disReviewedAt > 0 ? disReviewedAt + MOVIE_REQ_DISAPPROVE_COOLDOWN_MS : 0
        );
        if (!isAdm && disUnlockAt > now) {
          const remainingMs = disUnlockAt - now;
          return json({
            error: `Ye show rejected kiya gaya tha. Exact 24 hours ke baad (${formatWaitHoursText(remainingMs)} mein) dobara request kar sakte hain.`,
            code: "DISAPPROVED_COOLDOWN",
            uid: rec.uid,
            unlockAt: disUnlockAt,
            retryAfterMs: remainingMs,
            serverNow: now
          }, 429);
        }
        if (dup && dup.status !== "disapproved") {
          const merged = {
            ...dup,
            userNote: rec.userNote !== undefined && rec.userNote !== "" ? rec.userNote : dup.userNote,
            poster: dup.poster || rec.poster,
            rating: dup.rating ?? rec.rating,
            age: dup.age || rec.age,
            updatedAt: now
          };
          await this.state.storage.put("mreq:" + dup.id, merged);
          const curQuota = await evaluateQuota(this.state.storage, qk, isAdm);
          return json({ success: true, duplicate: true, request: stripReqInternal(merged), quota: stripQuotaInternal(curQuota), ttlMs: MOVIE_REQ_TTL_MS });
        }
        if (active.size >= MOVIE_REQ_MAX_GLOBAL) {
          return json({ error: "Request queue is full. Please try later." }, 507);
        }
        const userCount = [...active.values()].filter(r => r.requesterKey === rec.requesterKey && (!dup || r.id !== dup.id)).length;
        if (!isAdm && userCount >= MOVIE_REQ_MAX_PER_USER) {
          return json({ error: `Limit reached: max ${MOVIE_REQ_MAX_PER_USER} active credits in 7 days.` }, 429);
        }

        const wasReRequest = Boolean((dup && dup.status === "disapproved") || mdisRec);
        let txResult = null;
        let storedRec = rec;
        await this.state.storage.transaction(async txn => {
          const qState = await evaluateQuota(txn, qk, isAdm);
          if (!isAdm && qState.blockedBy) {
            txResult = { blocked: true, quota: stripQuotaInternal(qState) };
            return;
          }
          if (!isAdm) {
            const nextUserArr = [...qState._uArr, now].slice(-MOVIE_REQ_MAX_PER_USER_24H);
            if (qState._userStoreKey) await txn.put(qState._userStoreKey, nextUserArr);
            for (const [dk, dArr] of qState._devArrays.entries()) {
              await txn.put(dk, [...dArr, now].slice(-MOVIE_REQ_MAX_PER_DEVICE_24H));
            }
            storedRec = {
              ...rec,
              _q: {
                ts: now,
                dayIndex,
                uKey: qk.userKey,
                did: qk.didHash,
                fp: qk.fpHash,
                ip: qk.ipShapeHash,
                refunded: false
              }
            };
          }
          if (dup && dup.status === "disapproved") await txn.delete("mreq:" + dup.id);
          await txn.delete(mdisKey);
          await txn.put("mreq:" + rec.id, storedRec);
          const afterQ = await evaluateQuota(txn, qk, isAdm);
          txResult = { blocked: false, quota: stripQuotaInternal(afterQ) };
        });

        if (txResult?.blocked) {
          const qPub = txResult.quota;
          const waitStr = formatWaitHoursText(qPub.retryAfterMs);
          const errMsg = qPub.blockedBy === "device"
            ? `Daily limit reached on this device (${MOVIE_REQ_MAX_PER_DEVICE_24H}/${MOVIE_REQ_MAX_PER_DEVICE_24H} credits used today). Try again in ${waitStr}.`
            : `Maximum limit reached on your account (${MOVIE_REQ_MAX_PER_USER_24H}/${MOVIE_REQ_MAX_PER_USER_24H} credits used today). Try again in ${waitStr}.`;
          return json({ error: errMsg, code: qPub.blockedBy === "device" ? "DEVICE_QUOTA_FULL" : "USER_QUOTA_FULL", quota: qPub }, 429);
        }

        return json({ success: true, duplicate: false, rerequested: wasReRequest, replacedId: dup?.status === "disapproved" ? dup.id : "", clearedCooldownUid: rec.uid, request: stripReqInternal(storedRec), quota: txResult?.quota || null, ttlMs: MOVIE_REQ_TTL_MS });
      }

      if (path === "/movie-requests/review" && request.method === "POST") {
        const id = String(body.id || "");
        const key = "mreq:" + id;
        const existing = active.get(key);
        if (!existing) return json({ error: "Request not found or expired" }, 404);
        const nextStatus = MOVIE_REQ_STATUSES.has(body.status) ? body.status : existing.status;
        const nextMsg = String(body.message || "").slice(0, 600);
        const next = {
          ...existing,
          status: nextStatus,
          everApproved: Boolean(existing.everApproved || existing.status === "approved" || nextStatus === "approved"),
          approvedAt: nextStatus === "approved" ? Number(existing.approvedAt || now) : (existing.approvedAt || null),
          adminMessage: nextMsg,
          reviewedAt: now,
          reviewedBy: "Admin",
          sheetAutoApproved: false,
          manualDisapprovedAt: nextStatus === "disapproved" ? now : null,
          updatedAt: now,
          ...(nextStatus === "approved" ? { _q: existing._q ? { ...existing._q, refunded: true, lockedByApprove: true } : { refunded: true, lockedByApprove: true } } : {})
        };
        const mdisKey = `mdis:${existing.requesterKey}:${existing.uid}`;
        await this.state.storage.transaction(async txn => {
          if (nextStatus === "disapproved" && existing.status !== "disapproved" && existing.status !== "approved" && !existing.everApproved && !existing.sheetAutoApproved) {
            await refundQuotaForRequest(txn, next);
          }
          await txn.put(key, next);
          if (nextStatus === "disapproved") {
            await txn.put(mdisKey, { reviewedAt: now, unlockAt: now + MOVIE_REQ_DISAPPROVE_COOLDOWN_MS, title: existing.title });
          } else if (nextStatus === "approved") {
            await txn.delete(mdisKey);
          }
        });
        return json({ success: true, request: stripReqInternal(next) });
      }

      if (path === "/movie-requests/delete" && request.method === "POST") {
        const isAdm = body.admin === true;
        const ownerKey = nameKey(body.student || "");
        const sLinks = body.sheetLinks && typeof body.sheetLinks === "object" ? body.sheetLinks : null;
        if (body.all === true && body.scope !== "mine") {
          if (!isAdm) return json({ error: "Only admin can delete all requests" }, 403);
          const entries = [...active.entries()];
          const allKeys = entries.map(([k]) => k);
          for (let i = 0; i < allKeys.length; i += 100) {
            await this.state.storage.delete(allKeys.slice(i, i + 100));
          }
          const disRows = await listByPrefix("mdis:");
          const disKeys = disRows.map(([k]) => k);
          for (let i = 0; i < disKeys.length; i += 100) {
            await this.state.storage.delete(disKeys.slice(i, i + 100));
          }
          return json({ success: true, deleted: allKeys.length });
        }
        const ids = (body.all === true && body.scope === "mine")
          ? [...active.values()].filter(r => r && r.requesterKey === ownerKey).map(r => r.id).filter(Boolean)
          : (Array.isArray(body.ids)
            ? [...new Set(body.ids.map(x => String(x || "").replace(/[^A-Za-z0-9_-]/g, "")).filter(Boolean))].slice(0, 100)
            : (body.id ? [String(body.id).replace(/[^A-Za-z0-9_-]/g, "")] : []));
        if (!ids.length) {
          if (body.all === true && body.scope === "mine") {
            const curQ = (!isAdm && body.quotaKeys?.didHash && body.quotaKeys?.fpHash)
              ? stripQuotaInternal(await evaluateQuota(this.state.storage, body.quotaKeys, false))
              : null;
            return json({ success: true, deleted: 0, refundedCredits: 0, quota: curQ });
          }
          return json({ error: "Request ID required" }, 400);
        }
        let deleted = 0;
        let refundedCredits = 0;
        let approvedNoRefundCount = 0;
        let afterQ = null;
        const userDeletedNotifs = [];
        await this.state.storage.transaction(async txn => {
          for (const id of ids) {
            const key = "mreq:" + id;
            const existing = active.get(key);
            if (!existing) continue;
            if (!isAdm && existing.requesterKey !== ownerKey) continue;
            const sheetApproved = !isAdm && isReqSheetMatched(existing, sLinks);
            if (!isAdm && (existing.status === "approved" || existing.everApproved || existing.sheetAutoApproved || sheetApproved)) {
              approvedNoRefundCount++;
            } else if (!isAdm && isEligiblePendingRefund(existing, sLinks)) {
              // Refund strictly when user withdraws an unreacted, unapproved pending request from today's quota
              const didRefund = await refundQuotaForRequest(txn, existing);
              if (didRefund) refundedCredits++;
            }
            await txn.delete(key);
            if (isAdm) await txn.delete(`mdis:${existing.requesterKey}:${existing.uid}`);
            deleted++;
            if (!isAdm) {
              userDeletedNotifs.push({
                targetRole: "admin",
                targetKey: "admin",
                eventType: "user_deleted",
                title: existing.seasonNum && existing.episodeNum
                  ? `${existing.parentShow || existing.title} S${String(existing.seasonNum).padStart(2, "0")}E${String(existing.episodeNum).padStart(2, "0")} (${existing.title})`
                  : existing.title,
                actor: existing.requester || body.student || "User"
              });
            }
          }
          if (!isAdm && body.quotaKeys?.didHash && body.quotaKeys?.fpHash) {
            afterQ = stripQuotaInternal(await evaluateQuota(txn, body.quotaKeys, false));
          }
        });
        for (const n of userDeletedNotifs) {
          await pushNotif(n);
        }
        return json({ success: true, deleted, refundedCredits, approvedNoRefundCount, quota: afterQ });
      }

      if (path === "/movie-requests/notifs-clear" && request.method === "POST") {
        const isAdm = body.admin === true;
        const ownerKey = nameKey(body.student || "");
        const mode = body.mode === "read" ? "read" : "clear";
        const singleId = String(body.id || "").replace(/[^A-Za-z0-9_-]/g, "");
        const mine = [...activeNotifs.entries()].filter(([, n]) =>
          ((isAdm && n.targetRole === "admin") || (!isAdm && n.targetRole === "student" && n.targetKey === ownerKey)) &&
          (!singleId || n.id === singleId)
        );
        if (mode === "read") {
          for (const [k, n] of mine) {
            if (!n.read) await this.state.storage.put(k, { ...n, read: true });
          }
        } else {
          const keys = mine.map(([k]) => k);
          for (let i = 0; i < keys.length; i += 100) await this.state.storage.delete(keys.slice(i, i + 100));
        }
        return json({ success: true, affected: mine.length });
      }

      return json({ error: "Not found" }, 404);
    }
    if (path === "/activity/students" && request.method === "GET") {
      const students = [];
      let startAfter;
      do {
        const page = await this.state.storage.list({ prefix: "student:", limit: 1000, ...(startAfter ? { startAfter } : {}) });
        students.push(...page.values());
        if (page.size < 1000) break;
        startAfter = [...page.keys()].at(-1);
      } while (startAfter);
      const hiddenRows = await this.state.storage.list({ prefix: "activity-hidden:", limit: 1000 });
      return json({ students, hiddenStudents: [...hiddenRows.values()].map(nameKey), forceLogoutAllAt: Number(await this.state.storage.get("forceLogoutAllAt") || 0) });
    }
    if (path === "/activity/hide-name" && request.method === "POST") {
      const student = String(body.student || "").trim();
      if (!validStudentName(student)) return json({ error: "Valid student name required" }, 400);
      const key = `student:${nameKey(student)}`;
      if (!(await this.state.storage.get(key))) return json({ error: "Student is not registered" }, 404);
      await this.state.storage.put(`activity-hidden:${nameKey(student)}`, String(student).slice(0, 240));
      return json({ success: true, student });
    }
    if (path === "/activity/force-all" && request.method === "POST") {
      const timestamp = Number(body.timestamp || 0);
      if (!Number.isFinite(timestamp) || timestamp <= 0) return json({ error: "Invalid force logout timestamp" }, 400);
      await this.state.storage.put("forceLogoutAllAt", timestamp);
      return json({ success: true, timestamp });
    }
    if (path === "/activity/session-check" && request.method === "POST") {
      const loginAt = Number(body.loginAt || 0);
      const student = String(body.student || "").trim();
      if (!Number.isFinite(loginAt) || loginAt <= 0) return json({ error: "Invalid student login time" }, 400);
      const allLogoutAt = Number(await this.state.storage.get("forceLogoutAllAt") || 0);
      const forceLogoutAt = student ? Number(await this.state.storage.get(`forceLogout:${nameKey(student)}`) || 0) : 0;
      const forceLogout = Math.max(allLogoutAt, forceLogoutAt) > loginAt;
      if (!forceLogout && body.register === true && validStudentName(student)) {
        const key = `student:${nameKey(student)}`;
        if (!(await this.state.storage.get(key))) await this.state.storage.put(key, student.slice(0, 240));
        if (body.clearHidden === true) await this.state.storage.delete(`activity-hidden:${nameKey(student)}`);
      }
      return json({ success: true, forceLogout });
    }
    if (path === "/activity/force-logout" && request.method === "POST") {
      const student = String(body.student || "").trim();
      const timestamp = Number(body.timestamp || 0);
      if (!validStudentName(student) || !Number.isFinite(timestamp) || timestamp <= 0) return json({ error: "Invalid force logout target" }, 400);
      await this.state.storage.put(`forceLogout:${nameKey(student)}`, timestamp);
      return json({ success: true, student, timestamp });
    }
    if (path.startsWith("/activity/")) {
      const listActivity = async () => {
        const rows = [];
        let startAfter;
        do {
          const page = await this.state.storage.list({ prefix: "activity:", limit: 1000, ...(startAfter ? { startAfter } : {}) });
          rows.push(...page.entries());
          if (page.size < 1000) break;
          startAfter = [...page.keys()].at(-1);
        } while (startAfter);
        return rows;
      };
      const listHidden = async () => {
        const rows = [];
        let startAfter;
        do {
          const page = await this.state.storage.list({ prefix: "hidden:", limit: 1000, ...(startAfter ? { startAfter } : {}) });
          rows.push(...page.entries());
          if (page.size < 1000) break;
          startAfter = [...page.keys()].at(-1);
        } while (startAfter);
        return rows;
      };
      const listDeleted = async () => {
        const rows = [];
        let startAfter;
        do {
          const page = await this.state.storage.list({ prefix: "deleted:", limit: 1000, ...(startAfter ? { startAfter } : {}) });
          rows.push(...page.entries());
          if (page.size < 1000) break;
          startAfter = [...page.keys()].at(-1);
        } while (startAfter);
        return rows;
      };
      const now = Date.now();
      const stored = path === "/activity/sync" ? [] : await listActivity();
      const cutoff = now - ACTIVITY_TTL_SECONDS * 1000;
      const expiredKeys = [];
      const current = new Map();
      for (const [key, value] of stored) {
        const timestamp = Number(value.kind === "notes_session" ? (value.endedAt || value.lastSeenAt || value.timestamp) : value.timestamp);
        if (!Number.isFinite(timestamp) || timestamp < cutoff) { expiredKeys.push(key); continue; }
        current.set(key, value);
      }
      for (let offset = 0; offset < expiredKeys.length; offset += 100) await this.state.storage.delete(expiredKeys.slice(offset, offset + 100));
      if (path !== "/activity/sync" && current.size) {
        const redundant = [...current].filter(([, row]) => row.kind === "visit" || (row.kind === "homework_tap" && row.buttonSource === "GDocs_Link"));
        const redundantIds = redundant.map(([key]) => key.slice("activity:".length));
        const redundantKeys = redundant.map(([key]) => key);
        for (let offset = 0; offset < redundantKeys.length; offset += 100) {
          const batchKeys = redundantKeys.slice(offset, offset + 100);
          const batchIds = redundantIds.slice(offset, offset + 100);
          await this.state.storage.delete(batchKeys);
          await this.state.storage.delete(batchIds.map(id => `hidden:${id}`));
          await this.state.storage.put(Object.fromEntries(batchIds.map(id => [`deleted:${id}`, now])));
          batchKeys.forEach(key => current.delete(key));
        }
      }

      if (path === "/activity/sync" && request.method === "POST") {
        let saved = 0;
        await this.state.storage.transaction(async txn => {
          for (const incoming of Array.isArray(body.records) ? body.records : []) {
            if (Number(incoming.timestamp || 0) < now - ACTIVITY_TTL_SECONDS * 1000 || await txn.get(`hidden:${incoming.id}`) || await txn.get(`deleted:${incoming.id}`)) continue;
            const key = `activity:${incoming.id}`;
            const existing = await txn.get(key);
            if (existing && Number(existing.updatedAt || 0) > Number(incoming.updatedAt || 0)) continue;
            // Ignore old retries after recovery, but allow an actually resumed reader session to continue.
            if (existing?.kind === "notes_session" && existing.endedAt && !incoming.endedAt && Number(incoming.lastSeenAt || 0) <= Number(existing.endedAt)) continue;
            await txn.put(key, incoming);
            saved++;
          }
        });
        return json({ success: true, saved, count: current.size });
      }
      if (path === "/activity/list" && request.method === "POST") {
        const owner = body.admin ? "" : nameKey(body.student);
        const hiddenRows = await listHidden();
        const cutoffHidden = hiddenRows.filter(([key, timestamp]) => Number(timestamp) >= now - ACTIVITY_TTL_SECONDS * 1000);
        const expiredHidden = hiddenRows.filter(([key, timestamp]) => Number(timestamp) < now - ACTIVITY_TTL_SECONDS * 1000).map(([key]) => key);
        if (expiredHidden.length) await this.state.storage.delete(expiredHidden);
        const hiddenIds = cutoffHidden.map(([key]) => key.slice("hidden:".length));
        const hidden = new Set(hiddenIds);
        const deletedRows = await listDeleted();
        const cutoffDeleted = deletedRows.filter(([key, timestamp]) => Number(timestamp) >= now - ACTIVITY_TTL_SECONDS * 1000);
        const expiredDeleted = deletedRows.filter(([key, timestamp]) => Number(timestamp) < now - ACTIVITY_TTL_SECONDS * 1000).map(([key]) => key);
        if (expiredDeleted.length) await this.state.storage.delete(expiredDeleted);
        const deletedIds = cutoffDeleted.map(([key]) => key.slice("deleted:".length));
        const records = [...current.values()]
          .filter(row => (body.admin || nameKey(row.student) === owner) && (body.admin || !hidden.has(row.id)))
          .map(row => {
            if (row.kind !== "notes_session" || row.endedAt) return row;
            const lastSeenAt = Number(row.lastSeenAt || row.updatedAt || row.timestamp);
            if (!Number.isFinite(lastSeenAt) || now - lastSeenAt < NOTES_SESSION_STALE_MS) return row;
            return {
              ...row,
              endedAt: lastSeenAt,
              duration: Math.max(0, lastSeenAt - Number(row.startedAt || row.timestamp)),
              updatedAt: now,
              recovered: true
            };
          });
        records.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
        return json({ records, hiddenIds: body.admin ? [] : hiddenIds, deletedIds: body.admin ? [] : deletedIds, refreshedAt: now });
      }
      if (path === "/activity/hide" && request.method === "POST") {
        const owner = nameKey(body.student);
        const ids = [...new Set(Array.isArray(body.ids) ? body.ids.map(String) : [])];
        if (!owner || !ids.length || ids.length > 200) return json({ error: "Student and event IDs required" }, 400);
        let hidden = 0;
        await this.state.storage.transaction(async txn => {
          for (const eventId of ids) {
            const event = await txn.get(`activity:${eventId}`);
            if (!event || nameKey(event.student) !== owner) continue;
            await txn.put(`hidden:${eventId}`, now);
            hidden++;
          }
        });
        return json({ success: true, hidden });
      }
      if (path === "/activity/delete" && request.method === "POST") {
        if (Array.isArray(body.ids)) {
          const ids = [...new Set(body.ids.map(String))];
          if (!ids.length || ids.length > 100 || ids.some(id => !/^[A-Za-z0-9_-]{16,64}$/.test(id))) return json({ error: "Send 1–100 valid activity IDs" }, 400);
          let deleted = 0;
          await this.state.storage.transaction(async txn => {
            for (const id of ids) {
              const key = `activity:${id}`;
              if (await txn.get(key)) deleted++;
              await txn.delete(key);
              await txn.delete(`hidden:${id}`);
              await txn.put(`deleted:${id}`, now);
            }
          });
          return json({ success: true, deleted });
        }
        if (body.id) {
          if (!/^[A-Za-z0-9_-]{16,64}$/.test(String(body.id))) return json({ error: "Invalid activity id" }, 400);
          const key = `activity:${String(body.id)}`;
          const existed = current.has(key);
          if (existed) await this.state.storage.delete(key);
          await this.state.storage.put(`deleted:${String(body.id)}`, now);
          await this.state.storage.delete(`hidden:${String(body.id)}`);
          return json({ success: true, deleted: Number(existed) });
        }
        const owner = body.student ? nameKey(body.student) : "";
        if (body.all !== true && !owner) return json({ error: "Choose a student or all records" }, 400);
        const kinds = Array.isArray(body.kinds) ? body.kinds.map(String) : (body.kind ? [String(body.kind)] : []);
        const subject = String(body.subject || "").normalize("NFKC").trim();
        const subjectKey = subject.toLowerCase().replace(/[\s_-]+/g, "");
        const buttonSource = String(body.buttonSource || "");
        const keys = [...current].filter(([, value]) => {
          if (body.all !== true && nameKey(value.student) !== owner) return false;
          if (kinds.length && !kinds.includes(value.kind)) return false;
          if (buttonSource && value.kind === "homework_tap" && value.buttonSource !== buttonSource) return false;
          if (subjectKey && (!value.subject || String(value.subject).normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, "") !== subjectKey)) return false;
          return true;
        }).map(([key]) => key);
        const ids = keys.map(key => key.slice("activity:".length));
        const hiddenKeys = ids.map(id => `hidden:${id}`);
        for (let offset = 0; offset < keys.length; offset += 100) {
          const keyBatch = keys.slice(offset, offset + 100), idBatch = ids.slice(offset, offset + 100);
          await this.state.storage.delete([...keyBatch, ...hiddenKeys.slice(offset, offset + 100)]);
          await this.state.storage.put(Object.fromEntries(idBatch.map(id => [`deleted:${id}`, now])));
        }
        return json({ success: true, deleted: keys.length });
      }
      return json({ error: "Not found" }, 404);
    }
    if (path === "/login" && request.method === "POST") {
      await this.state.storage.put("activeToken", body.token);
      return json({ success: true });
    }
    const activeToken = await this.state.storage.get("activeToken");
    if (path === "/check" && request.method === "POST") return json({ active: Boolean(body.token && activeToken && body.token === activeToken) });
    if (path === "/logout" && request.method === "POST") {
      if (!body.token || body.token !== activeToken) return json({ error: "Session replaced" }, 401);
      await this.state.storage.delete("activeToken");
      return json({ success: true });
    }
    return json({ error: "Not found" }, 404);
  }
}

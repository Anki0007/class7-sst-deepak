(() => {
    'use strict';

    const WORKER_ORIGIN = 'https://ankits-cloud.minaserver8457.workers.dev';
    const META_CACHE_KEY = 'tracker_movie_sheet_meta_v1';
    const META_TTL_MS = 24 * 60 * 60 * 1000;

    function esc(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[ch]));
    }

    function parseSingleTarget(rawLine) {
        const raw = String(rawLine || '').trim();
        const idM = raw.match(/\b(tt\d{6,10})\b/i);
        if (!idM) return null;
        const imdbId = idM[1].toLowerCase();
        const epM = raw.match(/\b(?:s|season)\s*0*(\d{1,3})\s*[._:\-\s]*\s*(?:e|ep|episode)\s*0*(\d{1,4})\b/i);
        if (epM) return { imdbId, seasonNum: parseInt(epM[1], 10), episodeNum: parseInt(epM[2], 10) };
        const sOnlyM = raw.match(/\b(?:s|season)\s*0*(\d{1,3})\b/i);
        if (sOnlyM) return { imdbId, seasonNum: parseInt(sOnlyM[1], 10), episodeNum: null };
        return { imdbId, seasonNum: null, episodeNum: null };
    }

    function parseTargets(colA) {
        return String(colA || '').split(/\r?\n/).map(parseSingleTarget).filter(Boolean);
    }

    function parseTarget(colA) {
        return parseTargets(colA)[0] || null;
    }

    function splitColLines(val) {
        return String(val || '').split(/\r?\n/).map(s => s.trim());
    }

    function pickAlignedCell(lines, idx) {
        if (!lines.length) return '';
        if (lines[idx] !== undefined && lines[idx] !== '') return lines[idx];
        for (let j = Math.min(idx, lines.length - 1); j >= 0; j--) {
            if (lines[j]) return lines[j];
        }
        return lines[0] || '';
    }

    function parseSheetDate(rawDateStr) {
        const raw = String(rawDateStr || '').trim();
        if (!raw) return null;
        const dm = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
        if (dm) {
            const d = new Date(+dm[3], +dm[2] - 1, +dm[1], +(dm[4] || 0), +(dm[5] || 0), +(dm[6] || 0));
            return Number.isNaN(d.getTime()) ? null : d;
        }
        const parsed = new Date(raw);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }

    function normalizeUploadGroupKey(rawDateStr) {
        const s = String(rawDateStr || '').trim();
        if (!s) return 'nodate';
        const d = parseSheetDate(s);
        if (d) {
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        return s.toLowerCase();
    }

    function extractRawRow(entry) {
        if (Array.isArray(entry)) return entry;
        if (entry && Array.isArray(entry.row)) return entry.row;
        return [];
    }

    function parseRowMetaEntries(row) {
        const r = extractRawRow(row);
        const rawALines = splitColLines(r[0]);
        const colM = splitColLines(r[12]);
        const titleHints = splitColLines(r[2]);
        const compactTargets = [];
        rawALines.forEach((lineA, rawIdx) => {
            const t = parseSingleTarget(lineA);
            if (t) compactTargets.push({ t, rawIdx });
        });
        if (!compactTargets.length) return [];
        const rawGLines = splitColLines(r[6]);
        const usePositional = rawALines.length === rawGLines.length;
        return compactTargets.map(({ t, rawIdx }, cIdx) => {
            const metaIdx = usePositional ? rawIdx : cIdx;
            return {
                tgt: t,
                titleHint: compactTargets.length > 1 ? pickAlignedCell(titleHints, metaIdx) : String(r[2] || '').trim(),
                uploadRaw: compactTargets.length > 1 ? pickAlignedCell(colM, metaIdx) : pickAlignedCell(colM, 0),
                tags: String(r[8] || '').trim()
            };
        });
    }

    function groupNoticeRows(movieRows) {
        const groups = new Map();
        for (let i = 0; i < (movieRows || []).length; i++) {
            const entry = movieRows[i];
            const r = extractRawRow(entry);
            const rowIndex = Number(entry?.index || r._sheetRowIndex || i + 1);
            const subEntries = parseRowMetaEntries(r);
            for (const sub of subEntries) {
                const tgt = sub.tgt;
                if (!tgt) continue;
                const effectiveDateRaw = String(sub.uploadRaw || r[12] || '').split(/\r?\n/)[0].trim();
                const dateKey = normalizeUploadGroupKey(effectiveDateRaw);
                const groupKey = `${tgt.imdbId}::${dateKey}`;
                let g = groups.get(groupKey);
                if (!g) {
                    const clonedRow = [...r];
                    clonedRow[12] = effectiveDateRaw;
                    g = {
                        isMovieNotice: true,
                        groupKey,
                        imdbId: tgt.imdbId,
                        index: rowIndex,
                        row: clonedRow,
                        titleHint: sub.titleHint || String(r[2] || '').trim(),
                        seasonsMap: new Map(),
                        hasWholeShow: false,
                        tags: [],
                        episodeCodes: [],
                        latestUploadTs: -1
                    };
                    groups.set(groupKey, g);
                }
                const parsedDate = parseSheetDate(effectiveDateRaw);
                const upTs = parsedDate ? parsedDate.getTime() : 0;
                if (upTs >= g.latestUploadTs) {
                    g.latestUploadTs = upTs;
                    const updatedRow = [...r];
                    updatedRow[12] = effectiveDateRaw;
                    g.row = updatedRow;
                    g.index = rowIndex;
                }
                if (!g.titleHint && (sub.titleHint || r[2])) {
                    g.titleHint = sub.titleHint || String(r[2] || '').trim();
                }
                if (tgt.seasonNum && tgt.episodeNum) {
                    if (!g.seasonsMap.has(tgt.seasonNum)) g.seasonsMap.set(tgt.seasonNum, new Set());
                    g.seasonsMap.get(tgt.seasonNum).add(tgt.episodeNum);
                } else if (tgt.seasonNum) {
                    if (!g.seasonsMap.has(tgt.seasonNum)) g.seasonsMap.set(tgt.seasonNum, new Set());
                } else {
                    g.hasWholeShow = true;
                }
                const rawTag = String(sub.tags || r[8] || '').trim();
                if (rawTag && !g.tags.includes(rawTag)) g.tags.push(rawTag);
            }
        }
        const out = [];
        for (const g of groups.values()) {
            const sNums = [...g.seasonsMap.keys()].sort((a, b) => a - b);
            const epParts = [];
            let pS = null;
            let pE = null;
            for (const sn of sNums) {
                const eps = [...g.seasonsMap.get(sn)].sort((a, b) => a - b);
                if (pS === null) {
                    pS = sn;
                    pE = eps[0] || null;
                }
                const sCode = `S${String(sn).padStart(2, '0')}`;
                if (eps.length) {
                    const eStr = eps.map(n => `E${String(n).padStart(2, '0')}`).join(', ');
                    epParts.push(`${sCode} ${eStr}`);
                    eps.forEach(n => g.episodeCodes.push(`${sCode}E${String(n).padStart(2, '0')}`));
                } else {
                    epParts.push(sCode);
                }
            }
            g.primarySeason = pS;
            g.primaryEpisode = pE;
            g.episodeSummary = epParts.join(' · ');
            out.push(g);
        }
        return out;
    }

    function readMetaCache() {
        try {
            const parsed = JSON.parse(localStorage.getItem(META_CACHE_KEY) || '{}');
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    function saveMetaCache(map) {
        try {
            const entries = Object.entries(map).slice(-40);
            localStorage.setItem(META_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
        } catch {}
    }

    function attachCachedMetaForNotices(items) {
        if (!Array.isArray(items) || !items.length) return [];
        const cache = readMetaCache();
        const now = Date.now();
        const missing = [];
        for (const it of items) {
            const c = cache[it.imdbId];
            if (c && now - Number(c.at || 0) < META_TTL_MS) {
                it.movieMeta = c;
                if (!c.hasBackdropCheck) missing.push(it);
            } else {
                missing.push(it);
            }
        }
        return missing;
    }

    function fetchJsonTimeout(url, timeoutMs) {
        if (typeof AbortController === 'function') {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), timeoutMs);
            return fetch(url, { signal: ctrl.signal })
                .then(r => (r && r.ok ? r.json() : null))
                .catch(() => null)
                .finally(() => clearTimeout(timer));
        }
        return fetch(url).then(r => (r && r.ok ? r.json() : null)).catch(() => null);
    }

    async function prefetchMetaForNotices(items) {
        if (!Array.isArray(items) || !items.length) return false;
        const missing = attachCachedMetaForNotices(items);
        if (!missing.length || !navigator.onLine) return false;
        const cache = readMetaCache();
        const now = Date.now();
        const fetchOne = async (it) => {
            const isSeries = Boolean(it.episodeSummary || it.primarySeason);
            const cmType = isSeries ? 'series' : 'movie';
            const id = it.imdbId;
            const prev = cache[id];
            const meta = (prev && typeof prev === 'object')
                ? { ...prev, backdrops: Array.isArray(prev.backdrops) ? [...prev.backdrops] : [], backdrop: prev.backdrop || '' }
                : { imdbId: id, title: it.titleHint || id.toUpperCase(), year: null, poster: '', backdrop: '', backdrops: [], rating: null, genres: [], age: '', type: cmType, at: now };
            const olaDrops = [];
            const cmDrops = [];
            await Promise.allSettled([
                fetchJsonTimeout(`https://v3-cinemeta.strem.io/meta/${cmType}/${id}.json`, 2100).then(d => {
                    const m = d?.meta;
                    if (!m) return;
                    if (m.name) meta.title = m.name;
                    if (m.poster) meta.poster = m.poster;
                    if (m.background && m.background !== m.poster && !/\/poster\//i.test(m.background)) cmDrops.push(m.background);
                    const ym = String(m.releaseInfo || m.year || '').match(/\b(19\d\d|20\d\d)\b/);
                    if (ym) meta.year = Number(ym[1]);
                    if (m.imdbRating && !Number.isNaN(Number(m.imdbRating))) meta.rating = Number(m.imdbRating);
                    if (Array.isArray(m.genres) && m.genres.length) meta.genres = m.genres.slice(0, 3);
                    if (m.type) meta.type = m.type;
                }),
                fetchJsonTimeout(`https://v2.sg.media-imdb.com/suggestion/x/${id}.json`, 2000).then(d => {
                    const h = Array.isArray(d?.d) ? d.d.find(x => String(x?.id || '').toLowerCase() === id) || d.d[0] : null;
                    if (!h) return;
                    if (h.l && (!meta.title || meta.title === id.toUpperCase())) meta.title = h.l;
                    if (h.y && !meta.year) meta.year = Number(h.y);
                    if (h.i?.imageUrl && !meta.poster) meta.poster = h.i.imageUrl;
                    if (h.qid && !meta.type) meta.type = /tv/i.test(h.qid) ? 'series' : 'movie';
                }),
                fetchJsonTimeout(`${WORKER_ORIGIN}/?action=olamovies_media&id=${encodeURIComponent(id)}&t=${cmType}${it.titleHint ? `&q=${encodeURIComponent(it.titleHint)}` : ''}`, 2200).then(d => {
                    if (Array.isArray(d?.backdrops)) {
                        d.backdrops.slice(0, 5).forEach(u => {
                            if (u && typeof u === 'string') olaDrops.push(u.trim());
                        });
                    }
                })
            ]);
            const mergedDrops = [];
            for (const u of [...olaDrops, ...cmDrops, ...(meta.backdrops || [])]) {
                if (u && u !== meta.poster && !mergedDrops.includes(u)) mergedDrops.push(u);
            }
            meta.backdrops = mergedDrops.slice(0, 6);
            meta.backdrop = meta.backdrops[0] || '';
            meta.hasBackdropCheck = true;
            meta.at = Date.now();
            cache[id] = meta;
            it.movieMeta = meta;
        };
        await Promise.race([
            Promise.allSettled(missing.slice(0, 8).map(fetchOne)),
            new Promise(r => setTimeout(r, 2400))
        ]);
        saveMetaCache(cache);
        return missing.some(it => Boolean(it.movieMeta?.title && it.movieMeta.title !== it.imdbId.toUpperCase()) || Boolean(it.movieMeta?.poster) || Boolean(it.movieMeta?.backdrop));
    }

    function ensureStyles() {
        if (document.getElementById('summary-movie-notice-css')) return;
        const style = document.createElement('style');
        style.id = 'summary-movie-notice-css';
        style.textContent = `
#summary-homework-popup .summary-homework-card.is-movie-notice{border-color:rgba(56,189,248,.42);padding:7px 9px;cursor:pointer}
#summary-homework-popup .summary-homework-card.is-movie-notice:has(.summary-homework-image){grid-template-columns:minmax(0,57%) minmax(0,1fr)}
#summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-bg{object-fit:fill;opacity:.78;-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,.98) 0%,rgba(0,0,0,.88) 58%,rgba(0,0,0,.34) 86%,transparent 100%);mask-image:linear-gradient(180deg,rgba(0,0,0,.98) 0%,rgba(0,0,0,.88) 58%,rgba(0,0,0,.34) 86%,transparent 100%)}
#summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-bg.is-portrait-bg{object-fit:cover;object-position:center 22%;opacity:.32;filter:blur(4px) saturate(1.15)}
body.day-theme #summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-bg{opacity:.72;-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,.98) 0%,rgba(0,0,0,.92) 62%,rgba(0,0,0,.44) 88%,transparent 100%);mask-image:linear-gradient(180deg,rgba(0,0,0,.98) 0%,rgba(0,0,0,.92) 62%,rgba(0,0,0,.44) 88%,transparent 100%)}
body.day-theme #summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-bg.is-portrait-bg{opacity:.24}
body:not(.day-theme) #summary-homework-popup .summary-homework-card.is-movie-notice.has-homework-bg::before{background:linear-gradient(180deg,rgba(6,9,18,.28) 0%,rgba(6,9,18,.14) 58%,transparent 100%) !important}
body.day-theme #summary-homework-popup .summary-homework-card.is-movie-notice.has-homework-bg::before{background:linear-gradient(180deg,rgba(248,250,252,.52) 0%,rgba(248,250,252,.28) 58%,transparent 100%) !important}
#summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-meta-row{min-height:18px;gap:3.5px}
#summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-meta-row+.summary-homework-meta-row{margin-top:3px}
#summary-homework-popup .summary-movie-title{display:block;margin-top:3px;color:#f8fafc;font-size:12px;font-weight:900;line-height:1.25;white-space:normal;overflow-wrap:anywhere;word-break:break-word;text-shadow:0 1px 3px rgba(0,0,0,.96)}
body.day-theme #summary-homework-popup .summary-movie-title{color:#0f172a;text-shadow:0 1px 2px rgba(255,255,255,.98),0 0 8px rgba(255,255,255,.92),0 0 14px rgba(255,255,255,.78)}
body.day-theme #summary-homework-popup .summary-homework-card.is-movie-notice .summary-homework-topic{text-shadow:0 1px 2px rgba(255,255,255,.98),0 0 8px rgba(255,255,255,.92)}
#summary-homework-popup .summary-mov-chip{display:inline-flex;max-width:100%;min-height:18px;align-items:center;border:1px solid rgba(203,213,225,.28);border-radius:6px;padding:1px 6px;font-size:9.5px;line-height:1.2;font-weight:900;letter-spacing:.015em;white-space:nowrap}
#summary-homework-popup .summary-mov-chip.is-mov-type{background:rgba(99,102,241,.28);border-color:rgba(129,140,248,.5);color:#e0e7ff}
#summary-homework-popup .summary-mov-chip.is-mov-rate{background:rgba(2,6,23,.82);border-color:rgba(245,197,24,.55);color:#fde68a;gap:4px}
#summary-homework-popup .summary-imdb-logo{display:inline-flex;align-items:center;justify-content:center;padding:1px 4px;border-radius:3px;background:#f5c518;color:#000;font-weight:900;font-size:8.5px;letter-spacing:-.02em;line-height:1.1}
#summary-homework-popup .summary-mov-chip.is-mov-age{background:rgba(2,6,23,.68);border-color:rgba(148,163,184,.45);color:#e2e8f0}
#summary-homework-popup .summary-movie-eps{display:inline-flex;align-items:center;gap:4px;margin-top:3px;padding:2px 6px;border-radius:6px;background:rgba(14,165,233,.18);border:1px solid rgba(56,189,248,.38);color:#bae6fd;font-size:9.5px;font-weight:900;line-height:1.25;max-width:100%;flex-wrap:wrap}
body.day-theme #summary-homework-popup .summary-mov-chip.is-mov-type{background:rgba(99,102,241,.14);border-color:rgba(79,70,229,.35);color:#3730a3}
body.day-theme #summary-homework-popup .summary-mov-chip.is-mov-rate{background:rgba(15,23,42,.92);border-color:#d97706;color:#fef08a}
body.day-theme #summary-homework-popup .summary-mov-chip.is-mov-age{background:rgba(15,23,42,.08);border-color:rgba(71,85,105,.35);color:#1e293b}
body.day-theme #summary-homework-popup .summary-movie-eps{background:rgba(2,132,199,.12);border-color:rgba(2,132,199,.38);color:#0369a1}
`;
        document.head.appendChild(style);
    }

    function buildMovieCardHtml(item, helpers = {}) {
        ensureStyles();
        const escapeHtml = helpers.escHTML || esc;
        const meta = item.movieMeta || {};
        const r = item.row || [];
        const mTitle = meta.title || item.titleHint || item.imdbId.toUpperCase();
        const mYear = meta.year ? String(meta.year) : '';
        const isSeries = Boolean(item.episodeSummary || item.primarySeason || meta.type === 'series' || meta.type === 'anime');
        const mType = isSeries ? (meta.type === 'anime' ? 'ANIME' : 'SERIES') : 'MOVIE';
        const mPoster = meta.poster || '';

        const dateInfo = typeof helpers.formatUploadDate === 'function'
            ? helpers.formatUploadDate(r[12])
            : { relative: 'Recently uploaded', full: '', weekday: '', color: '#9ca3af' };
        const uploadHtml = `<div class="summary-homework-upload${dateInfo.relative === 'Uploaded Today' ? ' is-today' : ''}" style="margin-top:4px;padding:3px 6px;border-left:2px solid ${dateInfo.color};border-radius:5px;background:rgba(2,6,23,.42);line-height:1.2"><span style="display:block;color:${dateInfo.color};font-size:8.5px;font-weight:900">${escapeHtml(dateInfo.relative)}${dateInfo.full ? ` · ${escapeHtml(dateInfo.full)}` : ''}</span>${dateInfo.weekday ? `<span style="display:block;margin-top:1px;color:#94a3b8;font-size:7.5px;font-weight:700">${escapeHtml(dateInfo.weekday)}</span>` : ''}</div>`;

        const topChips = [`<span class="summary-mov-chip is-mov-type">${escapeHtml(isSeries ? '📺 ' + mType : '🎬 ' + mType)}</span>`];
        if (meta.rating) {
            topChips.push(`<span class="summary-mov-chip is-mov-rate" aria-label="IMDb ${escapeHtml(Number(meta.rating).toFixed(1))}"><span class="summary-imdb-logo">IMDb</span><span>★ ${escapeHtml(Number(meta.rating).toFixed(1))}</span></span>`);
        }
        if (meta.age) {
            topChips.push(`<span class="summary-mov-chip is-mov-age">${escapeHtml(meta.age)}</span>`);
        }

        const compactTags = [];
        const epCodeLowSet = new Set((item.episodeCodes || []).map(c => String(c).toLowerCase()));
        for (const rawTag of (item.tags || [])) {
            const s = String(rawTag || '').trim();
            if (!s) continue;
            if (item.episodeSummary && (/^\s*s\d{1,2}(?:\s*e\d{1,3})?\s*$/i.test(s) || epCodeLowSet.has(s.replace(/\s+/g, '').toLowerCase()))) continue;
            if (!compactTags.some(x => x.toLowerCase() === s.toLowerCase())) compactTags.push(s);
        }
        const metaRowParts = [];
        if (compactTags.length) {
            compactTags.slice(0, 2).forEach(t => {
                metaRowParts.push(`<span class="summary-homework-chapter" style="min-height:17px;padding:1px 5px;font-size:9px;"><span>${escapeHtml(t)}</span></span>`);
            });
        }
        if (Array.isArray(meta.genres) && meta.genres.length) {
            metaRowParts.push(`<span class="summary-homework-topic" style="display:inline;margin:0;font-size:9.5px;">${escapeHtml(meta.genres.slice(0, 2).join(' · '))}</span>`);
        }
        const subChipsHtml = metaRowParts.length ? `<div class="summary-homework-meta-row">${metaRowParts.join('')}</div>` : '';
        const epLineHtml = item.episodeSummary ? `<div class="summary-movie-eps">📺 ${escapeHtml(item.episodeSummary)}</div>` : '';

        const dropList = [...(Array.isArray(meta.backdrops) ? meta.backdrops : []), meta.backdrop]
            .map(u => String(u || '').trim())
            .filter(u => u && u !== mPoster);
        const dedupDrops = [];
        for (const u of dropList) {
            if (!dedupDrops.includes(u)) dedupDrops.push(u);
        }
        const coverList = [...dedupDrops.slice(0, 5), ...(mPoster ? [mPoster] : [])];
        const firstBg = coverList[0] || '';
        const bgHtml = firstBg ? `<img class="summary-homework-bg" src="${escapeHtml(firstBg)}" data-covers="${escapeHtml(JSON.stringify(coverList))}" alt="" aria-hidden="true" loading="eager" decoding="async" referrerpolicy="no-referrer">` : '';
        const previewItems = mPoster ? [{ url: mPoster, fallback: '' }] : [];
        const imageHtml = previewItems.length ? `<div class="summary-homework-image-stack" data-preview-items="${escapeHtml(JSON.stringify(previewItems))}"><img class="summary-homework-image is-preview-active" src="${escapeHtml(mPoster)}" alt="${escapeHtml(mTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"><img class="summary-homework-image is-preview-idle" alt="" aria-hidden="true" decoding="async"></div>` : '';

        const baseUrl = helpers.trackerPageUrl || 'index.html';
        const destUrl = new URL(baseUrl, location.href);
        destUrl.searchParams.set('movie', item.imdbId);
        if (item.primarySeason) destUrl.searchParams.set('season', String(item.primarySeason));
        if (item.primaryEpisode) destUrl.searchParams.set('ep', String(item.primaryEpisode));
        if (mTitle && mTitle !== item.imdbId.toUpperCase()) destUrl.searchParams.set('mtitle', mTitle.slice(0, 80));

        return `<article class="summary-homework-card is-movie-notice${firstBg ? ' has-homework-bg' : ''}" data-summary-open="${escapeHtml(destUrl.href)}" data-summary-movie-id="${escapeHtml(item.imdbId)}" role="link" tabindex="0" aria-label="Open ${escapeHtml(mTitle)}">${bgHtml}<div class="summary-homework-copy"><div class="summary-homework-meta-row">${topChips.join('')}</div><b class="summary-movie-title">${escapeHtml(mTitle)}${mYear ? ` <span style="opacity:.78;font-weight:700">(${escapeHtml(mYear)})</span>` : ''}</b>${epLineHtml}${subChipsHtml}${uploadHtml}</div>${imageHtml}</article>`;
    }

    function wireMovieBgCards(popupRoot) {
        if (!popupRoot) return;
        const applyOrientation = (img) => {
            if (!img || !img.naturalWidth) return;
            img.classList.toggle('is-portrait-bg', img.naturalHeight > img.naturalWidth * 1.05);
        };
        popupRoot.querySelectorAll('.summary-homework-card.is-movie-notice .summary-homework-bg').forEach(img => {
            if (img.complete && img.naturalWidth) applyOrientation(img);
            img.addEventListener('load', () => applyOrientation(img));
        });
    }

    function splitRows(rows) {
        const academicRows = [];
        const movieRawRows = [];
        for (const r of (rows || [])) {
            const raw = extractRawRow(r);
            if (parseTarget(raw[0])) movieRawRows.push(r);
            else academicRows.push(r);
        }
        const movieItems = movieRawRows.length ? groupNoticeRows(movieRawRows) : [];
        const missingMeta = movieItems.length ? attachCachedMetaForNotices(movieItems) : [];
        return { academicRows, movieRawRows, movieItems, missingMeta };
    }

    function countDisplayItems(rows) {
        if (!Array.isArray(rows) || !rows.length) return 0;
        const { academicRows, movieItems } = splitRows(rows);
        return academicRows.length + movieItems.length;
    }

    window.SummaryMovieNotice = {
        parseSingleTarget,
        parseTargets,
        parseTarget,
        groupNoticeRows,
        attachCachedMetaForNotices,
        prefetchMetaForNotices,
        buildMovieCardHtml,
        wireMovieBgCards,
        splitRows,
        countDisplayItems,
        ensureStyles
    };
})();

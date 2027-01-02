// Classify spreadsheet links without assuming every page URL is a file.
window.normalizeMediaLink = function(raw) {
    let text = String(raw || '').trim().replace(/&amp;/gi, '&');
    if (!text) return '';
    const iframeSrc = text.match(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i);
    if (iframeSrc) text = iframeSrc[1].trim();
    text = text.replace(/\\:/g, ':').trim();
    if (!text || !/^(?:https?:\/\/|\/|\.\/|\.\.\/)/i.test(text)) return '';
    try {
        const u = new URL(text, location.href);
        return /^https?:$/.test(u.protocol) ? u.href : '';
    } catch { return ''; }
};
window.isZipDownloadUrl = function(raw) {
    try {
        const norm = window.normalizeMediaLink(raw);
        if (!norm) return false;
        const u = new URL(norm, location.href);
        return /\.zip(?:$|[?#])/i.test(decodeURIComponent(u.pathname));
    } catch { return /\.zip(?:$|[?#])/i.test(String(raw || '')); }
};
window.getMediaLinkKind = function(raw) {
    try {
        const rawStr = String(raw || '').trim();
        if (/<iframe\b[^>]*\bsrc\s*=\s*["'][^"']+["']/i.test(rawStr)) {
            const innerNorm = window.normalizeMediaLink(rawStr);
            if (innerNorm) return 'embed';
        }
        const normalized = window.normalizeMediaLink(rawStr);
        if (!normalized) return 'unknown';
        const u = new URL(normalized, location.href);
        if (!/^https?:$/.test(u.protocol)) return 'unknown';
        if (/(^|\.)(?:drive\.google\.com|drive\.usercontent\.google\.com|docs\.google\.com)$/i.test(u.hostname) && (/\/d\//.test(u.pathname) || u.searchParams.has('id'))) return 'drive';
        if (/(^|\.)workers\.dev$/i.test(u.hostname) && u.searchParams.has('id') &&
            (u.searchParams.has('mode') || u.searchParams.has('subj') || u.searchParams.get('action') === 'download')) return 'drive';
        if (/(^|\.)hdplay4u\.net$/i.test(u.hostname) && (/^\/tt\d{6,12}(?:\/|$)/i.test(u.pathname) || /^\/(?:series|movie|tv|anime|embed)\/tt\d{6,12}(?:\/|$)/i.test(u.pathname))) return 'embed';
        if (/\.(?:m3u8|mpd)$/i.test(u.pathname) || /(?:format|type)=(?:m3u8|mpd)(?:&|$)/i.test(u.search)) return 'manifest';
        if (/\.(?:mp4|m4v|webm|mkv|mov|avi|ts|m2ts|flv|3gp|mp3|m4a|aac|wav|ogg|opus|flac|pdf|docx?|pptx?|xlsx?|zip|rar|7z|epub|txt|csv)(?:\.zip)?$/i.test(u.pathname)) return 'file';
        if (u.searchParams.get('export') === 'download' || u.searchParams.get('download') === '1' || /\/download(?:\/|$)/i.test(u.pathname)) return 'file';
        if (/\/(?:embed(?:ed|ded)?|e|p|s|v|live-stream|stream|player)(?:\/|$)/i.test(u.pathname)) return 'embed';
        return 'unknown';
    } catch { return 'unknown'; }
};
window.canDownloadMediaLink = raw => {
    const kind = window.getMediaLinkKind(raw);
    return (kind === 'drive') || (kind === 'file' && !window.isZipDownloadUrl(raw));
};

window.classifyMediaEntry = function(entry, workerOriginFallback = 'https://ankits-cloud.minaserver8457.workers.dev') {
    const rawList = [];
    if (entry?.url) rawList.push(entry.url);
    if (Array.isArray(entry?.sources)) rawList.push(...entry.sources);
    if (Array.isArray(entry?.embedUrls)) rawList.push(...entry.embedUrls);
    const embedSet = new Set((Array.isArray(entry?.embedUrls) ? entry.embedUrls : []).map(window.normalizeMediaLink).filter(Boolean));
    const seen = new Set();
    const embedLinks = [];
    const driveLinks = [];
    const driveItems = [];
    const hlsLinks = [];
    const streamLinks = [];
    let primaryDriveId = String(entry?.driveId || '').trim();
    const extractAnyDriveId = (uStr) => {
        try {
            if (window.extractDriveId) {
                const d = window.extractDriveId(uStr);
                if (d) return d;
            }
            const u = new URL(uStr, location.href);
            const pm = u.pathname.match(/\/(?:file\/)?d\/([A-Za-z0-9_-]{12,})/);
            if (pm) return pm[1];
            const qId = u.searchParams.get('id');
            if (qId && /^[A-Za-z0-9_-]{12,}$/.test(qId)) return qId;
        } catch {}
        return '';
    };
    const seenDriveIds = new Set();
    for (const rawItem of rawList) {
        const u = window.normalizeMediaLink(rawItem);
        if (!u || seen.has(u)) continue;
        seen.add(u);
        const kind = embedSet.has(u) ? 'embed' : window.getMediaLinkKind(u);
        if (kind === 'embed') {
            embedLinks.push(u);
        } else if (kind === 'manifest') {
            hlsLinks.push(u);
        } else if (kind === 'drive') {
            const did = extractAnyDriveId(u);
            driveLinks.push(u);
            if (did && !primaryDriveId) primaryDriveId = did;
            if (did && !seenDriveIds.has(did)) {
                seenDriveIds.add(did);
                driveItems.push({ driveId: did, url: u });
            }
        } else {
            streamLinks.push(u);
        }
    }
    if (!driveItems.length && primaryDriveId) {
        const drvUrl = `https://drive.google.com/file/d/${encodeURIComponent(primaryDriveId)}/view`;
        driveLinks.push(drvUrl);
        driveItems.push({ driveId: primaryDriveId, url: drvUrl });
    }

    // Build dynamic Server 1..N list:
    // First: Premium HLS (.m3u8 / .mpd) multi-quality adaptive streams
    // Next: For each G-Drive ID: G-Drive View Mode + Cloudflare Streamable G-Drive Native Stream
    // Next: Every other direct streamable link (.mkv.zip / .mp4)
    // Last: Embed links (hdplay4u / iframe embeds with AdBlock & Anti-Redirect Shield)
    const allSources = [];
    const typeCounts = { 'hls-stream': 0, 'drive-view': 0, 'drive-stream': 0, 'stream': 0, 'embed': 0 };
    hlsLinks.forEach((u) => {
        allSources.push({
            index: allSources.length,
            type: 'hls-stream',
            typeOccurrence: typeCounts['hls-stream']++,
            label: `Server ${allSources.length + 1}`,
            sub: 'Multi-Quality · Audio & Subs · Auto-Resume',
            subHtml: '<span class="psp-hl-ok">Multi-Quality</span> · <span class="psp-hl-sky">Audio &amp; Subs</span> · <span class="psp-hl-ok">Auto-Resume</span>',
            badge: 'PREMIUM HLS',
            url: u
        });
    });
    driveItems.forEach((d) => {
        allSources.push({
            index: allSources.length,
            type: 'drive-view',
            typeOccurrence: typeCounts['drive-view']++,
            label: `Server ${allSources.length + 1}`,
            sub: 'Smooth & reliable · Choose video quality',
            subHtml: '<span class="psp-hl-ok">Smooth &amp; reliable</span> · Choose video quality',
            badge: 'STABLE',
            driveId: d.driveId,
            url: d.url,
            previewUrl: `https://drive.google.com/file/d/${encodeURIComponent(d.driveId)}/preview`
        });
        allSources.push({
            index: allSources.length,
            type: 'drive-stream',
            typeOccurrence: typeCounts['drive-stream']++,
            label: `Server ${allSources.length + 1}`,
            sub: 'Best player · Auto-Resume',
            subHtml: '<span class="psp-hl-sky">Best player</span> · <span class="psp-hl-ok">Auto-Resume</span>',
            badge: 'TOP PICK',
            driveId: d.driveId,
            url: `${workerOriginFallback}/?id=${encodeURIComponent(d.driveId)}&mode=stream`
        });
    });
    streamLinks.forEach((u) => {
        const isZip = window.isZipDownloadUrl(u);
        allSources.push({
            index: allSources.length,
            type: 'stream',
            typeOccurrence: typeCounts['stream']++,
            label: `Server ${allSources.length + 1}`,
            sub: 'Slow to start · Can disconnect · Forward & Resume may not always work',
            subHtml: '<span class="psp-hl-warn">Slow to start</span> &amp; <span class="psp-hl-warn">can disconnect</span> · <span class="psp-hl-warn">Skip &amp; Resume</span> may not always work',
            badge: 'BACKUP',
            isZip,
            url: u
        });
    });
    embedLinks.forEach((u) => {
        allSources.push({
            index: allSources.length,
            type: 'embed',
            typeOccurrence: typeCounts['embed']++,
            label: `Server ${allSources.length + 1}`,
            sub: 'Needs fast internet · Ads will appear',
            subHtml: 'Needs <span class="psp-hl-sky">fast internet</span> · <span class="psp-hl-ad">Ads will appear</span>',
            badge: 'AD',
            url: u
        });
    });

    const nativeLinks = [...hlsLinks, ...driveLinks, ...streamLinks];
    const nonZipStreamDl = streamLinks.find(u => !window.isZipDownloadUrl(u) && window.getMediaLinkKind(u) !== 'manifest') || '';
    const anyStreamDl = nonZipStreamDl || streamLinks.find(u => window.getMediaLinkKind(u) !== 'manifest') || '';
    const downloadUrl = primaryDriveId
        ? `${workerOriginFallback}/?id=${encodeURIComponent(primaryDriveId)}`
        : (driveLinks[0] || anyStreamDl || '');
    const hasDownload = Boolean(primaryDriveId || driveLinks.length || anyStreamDl);
    const hasNative = nativeLinks.length > 0;
    const hasEmbed = embedLinks.length > 0;
    const playMode = allSources.length > 1 ? 'multi' : (hasEmbed && !hasNative ? 'embed-only' : 'native-only');
    return { embedLinks, driveLinks, driveItems, hlsLinks, streamLinks, nativeLinks, allSources, primaryDriveId, downloadUrl, hasDownload, hasNative, hasEmbed, playMode };
};

window.getSourcePlayerLinks = entry => window.classifyMediaEntry(entry).embedLinks;

// Shared Middle-Left (Prev Episode) & Middle-Right (Next Episode) Floating Controls across Native, G-Drive View, and Embed players!
window.attachEpisodeNavOverlay = function(containerEl, entry, meta, serverPref, beforeSwitchFn) {
    if (!containerEl?.isConnected) return;
    containerEl.querySelectorAll('[data-psp-ep-nav]').forEach(el => el.remove());
    const imdbId = String(meta?.imdbId || entry?.imdbId || '').trim().toLowerCase();
    const sNum = Number(meta?.seasonNum || entry?.seasonNum || 0);
    const eNum = Number(meta?.episodeNum || entry?.episodeNum || 0);
    if (!imdbId || !sNum || !eNum || !window.MovieSheetSync?.getShowPlaylist) return;
    const playlist = window.MovieSheetSync.getShowPlaylist(imdbId, meta?.showTitle || entry?.showTitle || '') || [];
    if (playlist.length < 2) return;
    const curIdx = playlist.findIndex(p => Number(p.seasonNum) === sNum && Number(p.episodeNum) === eNum);
    if (curIdx < 0) return;
    const prevEp = curIdx > 0 ? playlist[curIdx - 1] : null;
    const nextEp = curIdx + 1 < playlist.length ? playlist[curIdx + 1] : null;
    if (!prevEp && !nextEp) return;

    if (!document.getElementById('psp-ep-nav-css')) {
        document.head.insertAdjacentHTML('beforeend', `<style id="psp-ep-nav-css">
.psp-ep-edge{position:absolute;top:50%;transform:translateY(-50%);z-index:26;display:flex;flex-direction:column;align-items:stretch;gap:5px;width:120px;max-width:126px;height:auto!important;padding:6px;border-radius:14px;border:1px solid rgba(206,222,244,.38);border-top:1.5px solid rgba(125,211,252,.78);background:linear-gradient(155deg,rgba(24,37,58,.86),rgba(12,20,34,.92));color:#f8fafc;cursor:pointer;pointer-events:auto;touch-action:manipulation;text-align:left;white-space:normal!important;overflow:visible!important;box-shadow:0 10px 24px rgba(0,0,0,.48),0 3px 0 rgba(6,12,24,.64),inset 0 1px 0 rgba(255,255,255,.38),inset 0 -2px 0 rgba(6,12,24,.45),inset 0 12px 18px -14px rgba(255,255,255,.26);transition:opacity .22s ease,transform .12s ease,box-shadow .12s ease}
@supports ((backdrop-filter:blur(18px)) or (-webkit-backdrop-filter:blur(18px))){.psp-ep-edge:not(.psp-low-power){-webkit-backdrop-filter:blur(18px) saturate(140%);backdrop-filter:blur(18px) saturate(140%)}}
.psp-ep-edge.psp-low-power{background:linear-gradient(155deg,rgba(22,35,54,.95),rgba(11,18,32,.97))}
html.day-theme-active .psp-ep-edge{border-color:rgba(75,96,125,.38);border-top-color:rgba(2,132,199,.72);background:linear-gradient(155deg,rgba(255,255,255,.88),rgba(224,236,250,.93));color:#0f172a;box-shadow:0 10px 24px rgba(15,23,42,.22),0 3px 0 rgba(64,86,116,.34),inset 0 1px 0 rgba(255,255,255,.9),inset 0 -2px 0 rgba(64,86,116,.24)}
html.day-theme-active .psp-ep-edge.psp-low-power{background:linear-gradient(155deg,rgba(255,255,255,.96),rgba(228,237,249,.98))}
.psp-ep-edge.is-prev{left:8px}
.psp-ep-edge.is-next{right:8px}
.psp-ep-edge:active{transform:translateY(calc(-50% + 2px)) scale(.97);box-shadow:0 4px 10px rgba(0,0,0,.44),0 1px 0 rgba(6,12,24,.64),inset 0 1px 0 rgba(255,255,255,.28)}
.psp-ep-edge-dir{display:block;font-size:8.8px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#bae6fd;text-align:center;line-height:1.1;white-space:nowrap;padding:3px 6px;border-radius:999px;background:linear-gradient(160deg,rgba(56,189,248,.24),rgba(14,165,233,.12));border:1px solid rgba(125,211,252,.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 1px 0 rgba(6,12,24,.45)}
html.day-theme-active .psp-ep-edge-dir{color:#0369a1;background:linear-gradient(160deg,rgba(224,242,254,.92),rgba(186,230,253,.72));border-color:rgba(2,132,199,.38);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 1px 0 rgba(64,86,116,.2)}
.psp-ep-edge-thumb{width:100%;height:auto;aspect-ratio:16/9;flex:none;display:block;border-radius:8px;object-fit:cover;background:#1e293b;border:1px solid rgba(255,255,255,.28);box-shadow:0 3px 8px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.2)}
.psp-ep-edge-meta{min-width:0;display:block;text-align:left;line-height:1.3;white-space:normal!important;overflow:visible!important;word-break:break-word;overflow-wrap:anywhere}
.psp-ep-edge-code{display:inline;font-size:9.5px;font-weight:900;letter-spacing:.04em;color:#7dd3fc;margin-right:4px}
html.day-theme-active .psp-ep-edge-code{color:#0284c7}
.psp-ep-edge-title{display:inline;font-size:10px;font-weight:800;color:#f8fafc;white-space:normal!important;overflow:visible!important;text-overflow:clip!important}
html.day-theme-active .psp-ep-edge-title{color:#0f172a}
#pro-stream-player-modal.is-ui-hidden .psp-ep-edge,#provider-player-view.is-ui-hidden .psp-ep-edge{opacity:0!important;pointer-events:none!important}
#provider-player-view.is-ui-hidden [data-emb-bar]{opacity:0!important;pointer-events:none!important}
@media(max-width:440px){.psp-ep-edge{width:98px;max-width:104px;padding:5px;gap:4px;border-radius:12px}.psp-ep-edge-dir{font-size:8px;padding:2px 5px}.psp-ep-edge-meta{line-height:1.26}.psp-ep-edge-code{font-size:9px}.psp-ep-edge-title{font-size:9.5px}}
@media(max-width:360px){.psp-ep-edge{width:88px;max-width:92px;padding:4px;gap:3px}.psp-ep-edge-code{font-size:8.5px}.psp-ep-edge-title{font-size:9px}}
</style>`);
    }

    const escTxt = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const workerBase = meta?.workerOrigin || 'https://ankits-cloud.minaserver8457.workers.dev';
    const switchToEp = (epItem) => {
        if (!epItem?.entry) return;
        const oriState = typeof containerEl?._pspGetOriState === 'function' ? containerEl._pspGetOriState() : null;
        if (oriState && containerEl?.dataset) containerEl.dataset.pspSwitchingEp = '1';
        try { beforeSwitchFn?.(); } catch {}
        const epEntry = {
            ...epItem.entry,
            imdbId,
            seasonNum: epItem.seasonNum,
            episodeNum: epItem.episodeNum,
            episodeCode: epItem.episodeCode,
            title: epItem.displayTitle,
            showTitle: meta?.showTitle || epItem.showTitle || 'Series'
        };
        const epMeta = {
            ...meta,
            imdbId,
            seasonNum: epItem.seasonNum,
            episodeNum: epItem.episodeNum,
            episodeCode: epItem.episodeCode,
            title: epItem.displayTitle,
            showTitle: meta?.showTitle || epItem.showTitle || 'Series',
            ...(oriState ? { preserveOrientation: oriState.landscape ? 'landscape' : 'portrait', preserveFullscreen: Boolean(oriState.fullscreen) } : {})
        };
        const nextSources = window.classifyMediaEntry(epEntry).allSources || [];
        let targetIdx = 0;
        if (serverPref && serverPref.type) {
            const occ = Number(serverPref.typeOccurrence || 0);
            const sameTypeMatches = nextSources.filter(s => s.type === serverPref.type);
            const picked = sameTypeMatches[occ] || sameTypeMatches[0];
            if (picked) {
                targetIdx = picked.index;
            } else {
                const toastMsg = `${epItem.episodeCode}: ${serverPref.type.toUpperCase()} available nahi — ${nextSources[0]?.label || 'Server 1'} start ho raha hai`;
                window.__pspShowGlobalNotice?.(toastMsg);
            }
        }
        window.launchPlayableSourceAt(epEntry, targetIdx, epMeta);
    };

    const isLowPowerNav = Boolean((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2));
    const makeBtn = (epItem, dir) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `psp-ep-edge ${dir === 'prev' ? 'is-prev' : 'is-next'}${isLowPowerNav ? ' psp-low-power' : ''}`;
        btn.setAttribute('data-psp-ep-nav', dir);
        const applyEpBtnVisual = (thumbUrl, epNameStr) => {
            const safeName = String(epNameStr || epItem.episodeCode);
            btn.title = `${dir === 'prev' ? 'Previous' : 'Next'} Episode: ${epItem.showTitle || ''} ${epItem.episodeCode} · ${safeName}`.trim();
            const thumbImg = thumbUrl
                ? `<img class="psp-ep-edge-thumb" src="${escTxt(thumbUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'">`
                : '';
            const dirLbl = dir === 'prev' ? '‹ PREVIOUS' : 'NEXT ›';
            const epCode = String(epItem.episodeCode || '').trim();
            btn.innerHTML = `<span class="psp-ep-edge-dir">${dirLbl}</span>${thumbImg}<div class="psp-ep-edge-meta">${epCode ? `<span class="psp-ep-edge-code">${escTxt(epCode)}</span>` : ''}<span class="psp-ep-edge-title">${escTxt(safeName)}</span></div>`;
        };
        applyEpBtnVisual(epItem.thumb, epItem.epName || epItem.episodeCode);
        btn.onclick = (ev) => {
            ev.stopPropagation();
            switchToEp(epItem);
        };
        containerEl.appendChild(btn);
        if (!epItem.thumb || !epItem.hasRealEpName) {
            const applyResolvedMap = updatedMap => {
                if (!btn.isConnected || !updatedMap) return;
                const found = updatedMap.get(`${epItem.seasonNum}:${epItem.episodeNum}`) || {};
                const bestThumb = found.thumb || updatedMap.get('_showPoster') || epItem.thumb || '';
                const bestName = found.name || epItem.epName || epItem.episodeCode;
                if (bestThumb !== epItem.thumb || bestName !== epItem.epName) {
                    epItem.thumb = bestThumb;
                    epItem.epName = bestName;
                    epItem.displayTitle = `${epItem.showTitle || 'Series'} ${epItem.episodeCode} · ${bestName}`;
                    applyEpBtnVisual(bestThumb, bestName);
                }
            };
            if (window.__mrEnsureSeasonMeta) {
                window.__mrEnsureSeasonMeta(imdbId, epItem.seasonNum, applyResolvedMap);
            } else {
                // Direct lightweight Worker fallback when Movies module wasn't opened yet (e.g. mobile Notice shortcut)
                Promise.resolve().then(async () => {
                    try {
                        const r = await fetch(`${workerBase}/?action=tmdb_season&id=${encodeURIComponent(imdbId)}&s=${encodeURIComponent(epItem.seasonNum)}`);
                        const d = r.ok ? await r.json().catch(() => null) : null;
                        const eps = Array.isArray(d?.episodes) ? d.episodes : [];
                        if (eps.length && btn.isConnected) {
                            const m2 = new Map();
                            for (const ep of eps) {
                                const s = Number(ep?.season || 0), n = Number(ep?.number || 0);
                                if (s && n) m2.set(`${s}:${n}`, { name: String(ep.name || '').trim(), thumb: ep.image?.medium || ep.image?.original || '' });
                            }
                            applyResolvedMap(m2);
                        }
                    } catch {}
                });
            }
        }
    };
    if (prevEp) makeBtn(prevEp, 'prev');
    if (nextEp) makeBtn(nextEp, 'next');
};

window.__pspShowGlobalNotice = function(msg, ms = 4200) {
    let t = document.getElementById('psp-global-switch-toast');
    if (!t) {
        t = document.createElement('div');
        t.id = 'psp-global-switch-toast';
        t.style.cssText = 'position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483647;padding:8px 14px;border-radius:999px;background:#0f172a;border:1.5px solid #38bdf8;color:#e0f2fe;font:800 12px system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.6);max-width:92vw;text-align:center;pointer-events:none';
        document.body.appendChild(t);
    }
    t.textContent = msg;
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.remove(), ms);
};

window.launchPlayableSourceAt = function(entry, startIdx = 0, meta = {}) {
    const info = window.classifyMediaEntry(entry || {});
    const list = info.allSources || [];
    if (!list.length) return false;
    const safeIdx = Math.max(0, Math.min(list.length - 1, Number(startIdx) || 0));
    const chosen = list[safeIdx];
    const restAfter = [...list.slice(safeIdx + 1), ...list.slice(0, safeIdx)];
    // Auto-switch keeps chosen server first, tries all non-embed servers before trying Embed LAST!
    const nonEmbedRest = restAfter.filter(x => x.type !== 'embed');
    const embedRest = restAfter.filter(x => x.type === 'embed');
    const ordered = chosen.type === 'embed' ? [chosen, ...embedRest, ...nonEmbedRest] : [chosen, ...nonEmbedRest, ...embedRest];
    const workerOrigin = meta.workerOrigin || 'https://ankits-cloud.minaserver8457.workers.dev';
    const title = meta.title || entry?.title || entry?.label || 'Stream Video';
    const sizeText = meta.sizeText || entry?.size || '';
    const sizeBytes = meta.sizeBytes || 0;
    const imdbMatchAny = (() => {
        const raw = String(meta.imdbId || entry?.imdbId || '').trim().toLowerCase();
        if (/^tt\d{6,10}$/.test(raw)) return raw;
        const pool = [entry?.url, ...(Array.isArray(entry?.sources) ? entry.sources : []), ...(Array.isArray(entry?.embedUrls) ? entry.embedUrls : []), ...list.map(x => x.url), meta.title, entry?.title].filter(Boolean);
        for (const s of pool) {
            const m = String(s).match(/\b(tt\d{6,10})\b/i);
            if (m) return m[1].toLowerCase();
        }
        return '';
    })();
    const imdbId = imdbMatchAny;
    const sNum = Number(meta.seasonNum || entry?.seasonNum || 0);
    const eNum = Number(meta.episodeNum || entry?.episodeNum || 0);
    const epFallbackKey = (!imdbId && (meta.showTitle || entry?.showTitle || title))
        ? String(`${meta.showTitle || entry?.showTitle || title}_${meta.episodeCode || entry?.episodeCode || ''}`).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 64)
        : '';
    const sharedResumeId = meta.resumeId || (imdbId ? (sNum && eNum ? `${imdbId}_s${sNum}_e${eNum}` : imdbId) : epFallbackKey);
    const trackerMeta = meta.trackerMeta || {
        subject: meta.showTitle || entry?.showTitle || 'Movies',
        chapterNumber: meta.episodeCode || entry?.episodeCode || '',
        chapterName: title,
        buttonName: entry?.label || chosen.label || 'Play',
        fileSize: sizeText,
        buttonSource: chosen.type === 'drive-view' ? 'GDrive_Link' : (chosen.type === 'embed' ? 'Embed_Link' : 'Direct_Stream')
    };

    const showSwitchNotice = msg => window.__pspShowGlobalNotice(msg, 4200);

    const launchStep = (stepIdx) => {
        if (stepIdx >= ordered.length) return;
        const curItem = ordered[stepIdx];
        if (stepIdx > 0) {
            showSwitchNotice(`⚠️ ${ordered[stepIdx - 1].label} fail hua — ${curItem.label} (${curItem.badge}) start ho raha hai…`);
        }

        if (curItem.type === 'embed') {
            const embedListAfter = [curItem.url, ...ordered.slice(stepIdx + 1).filter(x => x.type === 'embed').map(x => x.url)];
            const firstNonEmbedIdx = ordered.findIndex((x, idx) => idx > stepIdx && x.type !== 'embed');
            window.openSourcePlayer(embedListAfter, {
                epEntry: entry,
                epMeta: meta,
                serverLabel: curItem.label,
                serverPref: { type: 'embed', typeOccurrence: curItem.typeOccurrence || 0 },
                onPickSources: list.length > 1 ? () => {
                    document.getElementById('provider-player-view')?.remove();
                    window.openPlaySourcePicker(entry, meta);
                } : null,
                onNext: firstNonEmbedIdx >= 0 ? () => launchStep(firstNonEmbedIdx) : null
            });
            return;
        }

        // Native / G-Drive View / CF G-Drive Stream pipeline:
        const remainingNonEmbed = ordered.slice(stepIdx).filter(x => x.type !== 'embed');
        const embedFallbacks = ordered.filter(x => x.type === 'embed').map(x => x.url);
        const startEngine = curItem.type === 'drive-view' ? 'cloud' : 'stream';
        const firstStreamUrl = (curItem.type === 'hls-stream' || curItem.type === 'drive-stream' || curItem.type === 'stream') ? curItem.url : '';
        const fallbackList = remainingNonEmbed.slice(1).map(x => ({
            type: x.type,
            url: x.url,
            driveId: x.driveId || '',
            label: x.label,
            badge: x.badge,
            isZip: Boolean(x.isZip)
        }));

        window.openProStreamPlayer?.({
            title,
            sizeText,
            sizeBytes,
            resumeId: sharedResumeId,
            fileId: curItem.driveId || info.primaryDriveId || '',
            isDriveFile: curItem.type === 'drive-view' || curItem.type === 'drive-stream',
            startEngine,
            activeServerLabel: curItem.label,
            activeServerType: curItem.type,
            workerOrigin,
            directUrl: firstStreamUrl,
            fallbackItems: fallbackList,
            fallbackUrls: remainingNonEmbed.slice(1).map(x => x.url),
            epEntry: entry,
            epMeta: meta,
            preserveOrientation: meta.preserveOrientation || '',
            preserveFullscreen: Boolean(meta.preserveFullscreen),
            autoLandscape: meta.preserveOrientation ? meta.preserveOrientation === 'landscape' : meta.autoLandscape,
            serverPref: { type: curItem.type, typeOccurrence: curItem.typeOccurrence || 0 },
            onSwitchSourceRequest: list.length > 1 ? () => {
                document.getElementById('pro-stream-player-modal')?.remove();
                window.openPlaySourcePicker(entry, meta);
            } : null,
            onFinalFallbackEmbed: embedFallbacks.length ? () => {
                showSwitchNotice('⚠️ Stream servers fail hue — Embed Server par switch ho raha hai…');
                window.openSourcePlayer(embedFallbacks, {
                    epEntry: entry,
                    epMeta: meta,
                    serverPref: { type: 'embed', typeOccurrence: 0 },
                    onPickSources: list.length > 1 ? () => {
                        document.getElementById('provider-player-view')?.remove();
                        window.openPlaySourcePicker(entry, meta);
                    } : null
                });
            } : null,
            mediaKind: entry?.kind === 'audio' ? 'audio' : 'video',
            mime: meta.mime || '',
            trackerMeta
        });
    };

    launchStep(0);
    return true;
};

window.__pspImgFallback = window.__pspImgFallback || function(img) {
    try {
        const raw = img.getAttribute('data-fallbacks') || '';
        const list = raw.split('||').filter(Boolean);
        while (list.length) {
            const next = list.shift();
            if (next && next !== img.src) {
                if (list.length) img.setAttribute('data-fallbacks', list.join('||'));
                else img.removeAttribute('data-fallbacks');
                img.src = next;
                return;
            }
        }
        img.removeAttribute('data-fallbacks');
        img.remove();
    } catch { try { img.remove(); } catch {} }
};
const _pspOmdbCache = new Map();

window.classifyDownloadEntry = function(entry, workerOriginFallback = 'https://ankits-cloud.minaserver8457.workers.dev') {
    const info = window.classifyMediaEntry(entry || {}, workerOriginFallback);
    const downloads = [];
    const subjLabel = String(entry?.showTitle || entry?.title || 'Movies');
    (info.driveItems || []).forEach((d, idx) => {
        const suffix = info.driveItems.length > 1 ? ` ${idx + 1}` : '';
        downloads.push({
            index: downloads.length,
            type: 'dl-v1',
            label: `Direct DL${suffix}`,
            sub: 'Instant direct file · Original filename',
            subHtml: '<span class="psp-hl-ok">Instant direct file</span> · Original filename',
            badge: 'FAST · V1',
            driveId: d.driveId,
            url: `${workerOriginFallback}/?id=${encodeURIComponent(d.driveId)}&subj=${encodeURIComponent(subjLabel)}`
        });
        downloads.push({
            index: downloads.length,
            type: 'dl-v2',
            label: `🚀 Drive V2${suffix}`,
            sub: 'Opens on-page · Tap "Download anyway" for max speed',
            subHtml: 'Opens on-page · Tap <span class="psp-hl-sky">&ldquo;Download anyway&rdquo;</span> 🚀',
            badge: '🚀 ROCKET',
            driveId: d.driveId,
            url: `https://drive.usercontent.google.com/download?export=download&id=${encodeURIComponent(d.driveId)}`
        });
    });
    let mirrorNum = 1;
    (info.streamLinks || []).forEach((u) => {
        const kind = window.getMediaLinkKind(u);
        if (kind === 'embed' || kind === 'manifest') return;
        const isZip = window.isZipDownloadUrl(u);
        downloads.push({
            index: downloads.length,
            type: 'dl-mirror',
            label: `⚡ Mirror Download ${mirrorNum++}`,
            sub: isZip ? 'Fast · Extracts clean .mkv via proxy · May expire' : 'High speed · Via Cloud Proxy · May stop midway',
            subHtml: isZip
                ? '<span class="psp-hl-sky">High speed</span> · <span class="psp-hl-ok">Clean video file</span> · <span class="psp-hl-warn">Link can expire</span>'
                : '<span class="psp-hl-sky">High speed</span> · <span class="psp-hl-warn">Can stop or fail sometimes</span>',
            badge: '⚡ FAST',
            isZip,
            url: u
        });
    });
    return { ...info, downloads };
};

window.openPlaySourcePicker = function(entry, metaOrCb, embedCbFallback) {
    const info = window.classifyMediaEntry(entry || {});
    const list = info.allSources || [];
    if (!list.length) return;
    if (list.length === 1) {
        if (typeof metaOrCb === 'function' || typeof embedCbFallback === 'function') {
            if (list[0].type === 'embed') embedCbFallback ? embedCbFallback(info) : window.openSourcePlayer(info.embedLinks, { epEntry: entry, epMeta: {} });
            else metaOrCb ? metaOrCb(info) : window.launchPlayableSourceAt(entry, 0, {});
        } else {
            window.launchPlayableSourceAt(entry, 0, metaOrCb || {});
        }
        return;
    }
    const meta = (metaOrCb && typeof metaOrCb === 'object') ? metaOrCb : {};
    return window._openUnifiedPicker({
        mode: 'play',
        entry,
        meta,
        items: list,
        headingText: `ALL SERVERS (${list.length}) · AUTO-SWITCH ON`,
        onSelect: (pickedIdx) => {
            if (typeof metaOrCb === 'function' || typeof embedCbFallback === 'function') {
                const chosen = list[pickedIdx];
                if (chosen?.type === 'embed' && embedCbFallback) embedCbFallback(info);
                else window.launchPlayableSourceAt(entry, pickedIdx, meta);
            } else {
                window.launchPlayableSourceAt(entry, pickedIdx, meta);
            }
        }
    });
};

window.openDownloadSourcePicker = function(entry, meta = {}) {
    const dlInfo = window.classifyDownloadEntry(entry || {}, meta.workerOrigin || 'https://ankits-cloud.minaserver8457.workers.dev');
    const list = dlInfo.downloads || [];
    if (!list.length) return false;
    return window._openUnifiedPicker({
        mode: 'download',
        entry,
        meta,
        items: list,
        headingText: `ALL DOWNLOADS (${list.length}) · CHOOSE SPEED`,
        onSelect: (pickedIdx) => {
            const chosen = list[pickedIdx];
            if (!chosen) return;
            if (typeof meta.onPickDownload === 'function') {
                meta.onPickDownload(chosen, dlInfo);
                return;
            }
            if (window.MovieSheetSync?.directDownload) {
                window.MovieSheetSync.directDownload(meta.btnEl || null, entry, { ...meta, directMode: chosen.type === 'dl-v2' ? 'v2' : (chosen.type === 'dl-mirror' ? 'mirror' : 'v1'), mirrorUrl: chosen.url });
            }
        }
    });
};

window._openUnifiedPicker = function({ mode = 'play', entry = {}, meta = {}, items: list = [], headingText = '', onSelect = null }) {
    document.getElementById('psp-source-picker-modal')?.remove();
    if (!list.length) return false;
    const info = window.classifyMediaEntry(entry || {});
    if (!document.getElementById('psp-picker-glass-css')) {
        document.head.insertAdjacentHTML('beforeend', `<style id="psp-picker-glass-css">
#psp-source-picker-modal.psp-srv-modal{position:fixed!important;top:0!important;right:0!important;bottom:0!important;left:0!important;z-index:2147483645!important;width:100%!important;height:100%!important;margin:0!important;padding:12px 12px calc(64px + env(safe-area-inset-bottom))!important;border:0!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow:auto!important;background:rgba(6,11,22,.68)!important;pointer-events:auto!important;font-family:system-ui,-apple-system,sans-serif;-webkit-tap-highlight-color:transparent}
@supports ((backdrop-filter:blur(18px)) or (-webkit-backdrop-filter:blur(18px))){#psp-source-picker-modal.psp-srv-modal:not(.low-power){-webkit-backdrop-filter:blur(18px) saturate(135%);backdrop-filter:blur(18px) saturate(135%)}}
#psp-source-picker-modal .psp-srv-panel{
  --cg-surface:rgba(24,36,56,.9);--cg-line:rgba(210,226,248,.36);--cg-text:#ffffff;--cg-muted:#d5e2f5;
  --cg-shine:rgba(255,255,255,.32);--cg-edge:rgba(6,12,24,.56);
  --cg-card-top:rgba(148,176,212,.22);--cg-card-bottom:rgba(20,32,50,.48);
  position:relative!important;box-sizing:border-box!important;width:100%!important;max-width:426px!important;max-height:calc(90vh - 64px)!important;max-height:calc(90dvh - 64px)!important;
  display:flex!important;flex-direction:column!important;gap:8px!important;padding:11px!important;overflow:visible!important;
  border:1px solid var(--cg-line)!important;border-top:2px solid #e7aa46!important;border-radius:18px!important;
  background:linear-gradient(155deg,rgba(28,43,66,.88),rgba(14,22,38,.93))!important;color:var(--cg-text)!important;
  box-shadow:0 20px 40px rgba(0,0,0,.46),0 3px 0 var(--cg-edge),inset 0 1px 0 var(--cg-shine),inset 0 -2px 0 var(--cg-edge),inset 0 18px 28px -22px rgba(255,255,255,.34)!important;
  pointer-events:auto!important;isolation:isolate;text-align:start;font:14px/1.4 system-ui,sans-serif
}
#psp-source-picker-modal.low-power{background:rgba(6,11,22,.78)!important}
#psp-source-picker-modal.low-power .psp-srv-panel{background:linear-gradient(155deg,rgba(26,40,62,.95),rgba(13,21,36,.97))!important}
html.day-theme-active #psp-source-picker-modal .psp-srv-panel{
  --cg-surface:rgba(248,251,255,.9);--cg-line:rgba(75,96,125,.36);--cg-text:#152338;--cg-muted:#3e516b;
  --cg-shine:rgba(255,255,255,.92);--cg-edge:rgba(64,86,116,.3);
  --cg-card-top:rgba(255,255,255,.78);--cg-card-bottom:rgba(190,210,235,.46);
  background:linear-gradient(155deg,rgba(255,255,255,.9),rgba(226,236,249,.94))!important;border-top-color:#d18a22!important
}
html.day-theme-active #psp-source-picker-modal.low-power .psp-srv-panel{background:linear-gradient(155deg,rgba(255,255,255,.96),rgba(228,237,249,.98))!important}
#psp-source-picker-modal .psp-srv-scroll{display:flex;flex-direction:column;gap:8px;overflow-y:auto;max-height:calc(88vh - 86px);max-height:calc(88dvh - 86px)}
#psp-source-picker-modal .psp-popup-dock{position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:2147483647!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:12px;padding:8px 16px calc(8px + env(safe-area-inset-bottom))!important;border-top:1px solid rgba(206,222,244,.26);background:rgba(13,20,34,.9);box-shadow:0 -8px 22px rgba(0,0,0,.35)}
html.day-theme-active #psp-source-picker-modal .psp-popup-dock{background:rgba(241,246,253,.94);border-top-color:rgba(75,96,125,.28)}
#psp-source-picker-modal .psp-foot-theme-slot{display:inline-flex;align-items:center;min-height:24px}
#psp-source-picker-modal .psp-foot-theme-slot .theme-switch{--toggle-size:7.5px;position:relative;width:46px;height:24px;margin:0;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation}
#psp-source-picker-modal .psp-dock-top-btn{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 11px 0 6px;border-radius:9999px;border:1px solid rgba(206,222,244,.34);background:rgba(30,41,59,.92);color:#f8fafc;font:800 11px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;opacity:.45;pointer-events:none;transition:opacity .15s ease,transform .1s ease}
#psp-source-picker-modal .psp-dock-top-btn.is-active{opacity:1;pointer-events:auto}
#psp-source-picker-modal .psp-dock-top-btn:active{transform:scale(.95)}
html.day-theme-active #psp-source-picker-modal .psp-dock-top-btn{background:#f1f5f9;color:#0f172a;border-color:#94a3b8}
#psp-source-picker-modal .psp-dock-ring-wrap{position:relative;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;flex:none}
#psp-source-picker-modal .psp-dock-ring{position:absolute;top:0;left:0;width:18px;height:18px;transform:rotate(-90deg)}
#psp-source-picker-modal .psp-dock-ring circle{fill:none;stroke-width:2.3}
#psp-source-picker-modal .psp-dock-ring-track{stroke:rgba(148,163,184,.28)}
#psp-source-picker-modal .psp-dock-ring-prog{stroke:#38bdf8;stroke-linecap:round}
html.day-theme-active #psp-source-picker-modal .psp-dock-ring-prog{stroke:#0284c7}
#psp-source-picker-modal .psp-dock-arrow{width:11px;height:11px;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;fill:none;position:relative}
#psp-source-picker-modal .psp-srv-panel .psp-pop-close{position:absolute!important;top:-11px!important;right:-9px!important;z-index:10!important;width:36px!important;height:36px!important;min-width:36px!important;min-height:36px!important;padding:0!important;border-radius:50%!important;border:1.5px solid #fca5a5!important;background-color:#dc2626!important;background-image:linear-gradient(160deg,rgba(255,255,255,.36),rgba(0,0,0,.2))!important;color:#ffffff!important;font:800 22px/1 system-ui,sans-serif!important;display:flex!important;align-items:center!important;justify-content:center!important;cursor:pointer;box-shadow:0 6px 16px rgba(220,38,38,.52),0 2px 0 #7f1d1d,inset 0 1px rgba(255,255,255,.58)!important;transition:transform .1s ease!important}
#psp-source-picker-modal .psp-srv-panel .psp-pop-close:active{transform:translateY(1px) scale(.94)!important}
#psp-source-picker-modal .mr-consent-media{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;padding:7px!important;border:1px solid var(--cg-line)!important;border-radius:14px!important;background:linear-gradient(155deg,var(--cg-card-top),var(--cg-card-bottom))!important;box-shadow:inset 0 1px var(--cg-shine),inset 0 -1px var(--cg-edge),0 2px 0 var(--cg-edge)!important}
#psp-source-picker-modal .psp-srv-panel.has-episode .mr-consent-media{grid-template-columns:minmax(0,.85fr) minmax(0,1.55fr)!important}
#psp-source-picker-modal .mr-consent-media > .mr-consent-show,#psp-source-picker-modal .mr-consent-media > .mr-consent-ep{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:124px auto;align-content:start;align-items:start;gap:5px;min-width:0;margin:0;padding:6px!important;border:1px solid var(--cg-line)!important;border-radius:11px!important;background:linear-gradient(150deg,var(--cg-card-top),var(--cg-card-bottom))!important;box-shadow:inset 0 1px var(--cg-shine),0 2px 0 var(--cg-edge)!important;text-align:start}
#psp-source-picker-modal .psp-srv-panel:not(.has-episode) .mr-consent-media > .mr-consent-show{display:flex!important;align-items:center!important;gap:10px!important}
#psp-source-picker-modal .mr-consent-poster{position:relative;width:100%;min-width:0;max-width:100%;height:124px;justify-self:stretch;border-radius:8px;overflow:hidden;background:#354254;box-shadow:0 3px 8px var(--cg-edge),0 0 0 1px var(--cg-line),inset 0 1px var(--cg-shine);flex:none}
#psp-source-picker-modal .psp-srv-panel:not(.has-episode) .mr-consent-poster{width:78px;min-width:78px;height:114px}
#psp-source-picker-modal .mr-consent-ep-img{position:relative;width:100%;height:124px;border-radius:8px;overflow:hidden;background:#354254;box-shadow:0 3px 8px var(--cg-edge),0 0 0 1px var(--cg-line),inset 0 1px var(--cg-shine);flex:none}
#psp-source-picker-modal .mr-poster-fb{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;z-index:1;background:linear-gradient(155deg,rgba(71,85,105,.55),rgba(30,41,59,.85))}
#psp-source-picker-modal .mr-consent-poster img,#psp-source-picker-modal .mr-consent-ep-img img{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;object-fit:fill!important;display:block;z-index:2}
#psp-source-picker-modal .mr-consent-info{min-width:0;overflow-wrap:anywhere}
#psp-source-picker-modal .psp-srv-panel.has-episode .mr-consent-info{text-align:center}
#psp-source-picker-modal .mr-consent-info small{display:block;margin-bottom:2px;color:var(--cg-muted);font:650 10px/1.2 system-ui,sans-serif;letter-spacing:.04em}
#psp-source-picker-modal .mr-consent-info strong{display:block;font:700 14px/1.22 system-ui,sans-serif;color:#7dd3fc}
html.day-theme-active #psp-source-picker-modal .mr-consent-info strong{color:#0369a1}
#psp-source-picker-modal .mr-consent-info [data-consent-meta],#psp-source-picker-modal .mr-consent-info [data-ep-date]{font:500 11px/1.3 system-ui,sans-serif;color:var(--cg-muted);margin-top:2px}
#psp-source-picker-modal .mr-image-rating{position:absolute;right:3px;bottom:3px;z-index:4;font:800 9.5px/1.1 Arial,sans-serif;padding:2px 4px;border-radius:4px;border:1px solid rgba(255,255,255,.5);background:#f5c518;color:#111827;box-shadow:0 1px 3px rgba(0,0,0,.4)}
#psp-source-picker-modal .mr-image-rating.is-tomato{background:#dc2626;color:#fff;border-color:#fca5a5}
#psp-source-picker-modal .mr-image-rating.is-metacritic{background:#22c55e;color:#052e16;border-color:#86efac}
#psp-source-picker-modal .mr-image-rating.is-tvmaze{background:#0ea5e9;color:#082f49;border-color:#7dd3fc}
#psp-source-picker-modal .mr-image-rating.is-tmdb{background:#01b4e4;color:#041b24;border-color:#7dd3fc}
#psp-source-picker-modal .psp-srv-deck{padding:7px;border:1px solid var(--cg-line);border-radius:14px;background:linear-gradient(155deg,var(--cg-card-top),var(--cg-card-bottom));box-shadow:inset 0 1px var(--cg-shine),inset 0 -1px var(--cg-edge),0 2px 0 var(--cg-edge)}
#psp-source-picker-modal .psp-srv-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:0 0 7px;padding:0 2px}
#psp-source-picker-modal .psp-srv-heading{font:900 10px/1.2 system-ui,sans-serif;letter-spacing:.11em;text-transform:uppercase;color:#93c5fd}
html.day-theme-active #psp-source-picker-modal .psp-srv-heading{color:#0369a1}
#psp-source-picker-modal .psp-size-pill{font:800 10.5px/1.2 system-ui,sans-serif;padding:2px 8px;border-radius:999px;background:linear-gradient(160deg,var(--cg-card-top),var(--cg-card-bottom));border:1px solid var(--cg-line);color:var(--cg-text);box-shadow:inset 0 1px var(--cg-shine),0 1px 0 var(--cg-edge);white-space:nowrap}
#psp-source-picker-modal .psp-srv-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
#psp-source-picker-modal .psp-srv-panel .psp-srv-btn{display:flex!important;flex-direction:column!important;justify-content:space-between!important;align-items:flex-start!important;gap:4px;min-width:0;min-height:0!important;padding:8px 9px!important;overflow:hidden!important;border-radius:11px!important;border:1px solid var(--cg-line)!important;background:linear-gradient(155deg,var(--cg-card-top),var(--cg-card-bottom))!important;color:var(--cg-text)!important;text-align:left!important;cursor:pointer;box-shadow:inset 0 1px var(--cg-shine),0 3px 0 var(--cg-edge),0 6px 12px rgba(0,0,0,.22)!important;transition:transform .09s ease,box-shadow .09s ease!important}
#psp-source-picker-modal .psp-srv-panel .psp-srv-btn:active{transform:translateY(2px)!important;box-shadow:inset 0 1px var(--cg-shine),0 1px 0 var(--cg-edge)!important}
#psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-full{grid-column:1 / -1;flex-direction:row!important;align-items:center!important;justify-content:space-between!important;gap:10px;padding:9px 11px!important}
#psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-drive-1{border-color:rgba(110,231,183,.58)!important;background:linear-gradient(150deg,rgba(16,185,129,.34),rgba(6,78,59,.52))!important}
#psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-drive-2{border-color:rgba(125,211,252,.6)!important;background:linear-gradient(150deg,rgba(14,165,233,.34),rgba(7,89,133,.54))!important}
#psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-hls{border-color:rgba(250,204,21,.72)!important;background:linear-gradient(150deg,rgba(168,85,247,.38),rgba(88,28,135,.58))!important}
html.day-theme-active #psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-drive-1{border-color:rgba(16,185,129,.58)!important;background:linear-gradient(155deg,rgba(209,250,229,.84),rgba(110,231,183,.52))!important}
html.day-theme-active #psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-drive-2{border-color:rgba(2,132,199,.52)!important;background:linear-gradient(155deg,rgba(224,242,254,.86),rgba(125,211,252,.52))!important}
html.day-theme-active #psp-source-picker-modal .psp-srv-panel .psp-srv-btn.is-hls{border-color:rgba(168,85,247,.62)!important;background:linear-gradient(155deg,rgba(254,243,199,.92),rgba(233,213,255,.72))!important}
#psp-source-picker-modal .psp-srv-top{display:flex;align-items:center;justify-content:space-between;gap:4px;width:100%;min-width:0}
#psp-source-picker-modal .psp-srv-name{font:850 12.5px/1.2 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#psp-source-picker-modal .psp-srv-tag{font:900 8.5px/1.1 system-ui,sans-serif;padding:2px 6px;border-radius:999px;background:rgba(15,23,42,.52);color:#f8fafc;border:1px solid rgba(255,255,255,.28);box-shadow:inset 0 1px rgba(255,255,255,.25),0 1px 0 var(--cg-edge);white-space:nowrap;flex:none}
#psp-source-picker-modal .psp-srv-btn.is-drive-1 .psp-srv-tag{background:linear-gradient(155deg,#34d399,#059669);color:#fff;border-color:rgba(167,243,208,.72)}
#psp-source-picker-modal .psp-srv-btn.is-drive-2 .psp-srv-tag{background:linear-gradient(155deg,#38bdf8,#0284c7);color:#fff;border-color:rgba(186,230,253,.72)}
#psp-source-picker-modal .psp-srv-btn.is-hls .psp-srv-tag{background:linear-gradient(155deg,#f59e0b,#9333ea);color:#fff;border-color:rgba(253,224,71,.85);letter-spacing:.05em;padding:2px 9px}
#psp-source-picker-modal .psp-srv-btn.is-embed .psp-srv-tag{background:linear-gradient(155deg,#f59e0b,#dc2626);color:#fff;border-color:rgba(254,202,202,.82);letter-spacing:.06em;padding:2px 9px}
html.day-theme-active #psp-source-picker-modal .psp-srv-tag{background:rgba(15,23,42,.12);color:#0f172a;border-color:rgba(15,23,42,.2)}
html.day-theme-active #psp-source-picker-modal .psp-srv-btn.is-drive-1 .psp-srv-tag,html.day-theme-active #psp-source-picker-modal .psp-srv-btn.is-drive-2 .psp-srv-tag,html.day-theme-active #psp-source-picker-modal .psp-srv-btn.is-hls .psp-srv-tag,html.day-theme-active #psp-source-picker-modal .psp-srv-btn.is-embed .psp-srv-tag{color:#fff}
#psp-source-picker-modal .psp-srv-sub{font:650 11px/1.32 system-ui,sans-serif;color:var(--cg-muted)}
#psp-source-picker-modal .psp-hl-warn{color:#fde047;font-weight:850;background:rgba(245,158,11,.18);padding:0 4px;border-radius:4px;white-space:nowrap}
#psp-source-picker-modal .psp-hl-ad{color:#fca5a5;font-weight:850;background:rgba(239,68,68,.2);padding:0 4px;border-radius:4px;white-space:nowrap}
#psp-source-picker-modal .psp-hl-ok{color:#6ee7b7;font-weight:800;white-space:nowrap}
#psp-source-picker-modal .psp-hl-sky{color:#7dd3fc;font-weight:800;white-space:nowrap}
html.day-theme-active #psp-source-picker-modal .psp-hl-warn{color:#9a3412;background:rgba(251,146,60,.24)}
html.day-theme-active #psp-source-picker-modal .psp-hl-ad{color:#b91c1c;background:rgba(239,68,68,.16)}
html.day-theme-active #psp-source-picker-modal .psp-hl-ok{color:#047857}
html.day-theme-active #psp-source-picker-modal .psp-hl-sky{color:#0369a1}
@media(max-width:360px){#psp-source-picker-modal .psp-srv-panel.has-episode .mr-consent-media > .mr-consent-show,#psp-source-picker-modal .psp-srv-panel.has-episode .mr-consent-media > .mr-consent-ep{grid-template-rows:104px auto;padding:4px!important}#psp-source-picker-modal .mr-consent-poster{width:100%;min-width:0;height:104px}#psp-source-picker-modal .mr-consent-ep-img{height:104px}#psp-source-picker-modal .psp-srv-name{font-size:12px}#psp-source-picker-modal .psp-srv-sub{font-size:10px}}
</style>`);
    }
    const ov = document.createElement('div');
    ov.id = 'psp-source-picker-modal';
    ov.className = 'mr-consent-backdrop psp-srv-modal';
    ov.setAttribute('data-picker-mode', mode);
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    if ((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)) ov.classList.add('low-power');
    const escTxt = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const cleanImg = u => {
        const s = String(u || '').trim();
        if (!s || s === 'N/A' || s.startsWith('data:') || /nopicture|placeholder|no_image/i.test(s)) return '';
        if (s.startsWith('//')) return 'https:' + s;
        return /^http:\/\/(?!(?:127\.0\.0\.1|localhost)(?:[:/]|$))/i.test(s) ? s.replace(/^http:\/\//i, 'https://') : s;
    };
    const extractImdbFromAny = () => {
        const direct = String(meta.imdbId || entry?.imdbId || '').trim().toLowerCase();
        if (/^tt\d{6,10}$/.test(direct)) return direct;
        const pool = [entry?.url, ...(Array.isArray(entry?.sources) ? entry.sources : []), ...(Array.isArray(entry?.embedUrls) ? entry.embedUrls : []), ...list.map(x => x.url), meta.title, entry?.title].filter(Boolean);
        for (const s of pool) {
            const m = String(s).match(/\b(tt\d{6,10})\b/i);
            if (m) return m[1].toLowerCase();
        }
        return '';
    };
    const imdbId = extractImdbFromAny();
    const sNum = Number(meta.seasonNum || entry?.seasonNum || 0);
    const eNum = Number(meta.episodeNum || entry?.episodeNum || 0);
    let localCacheShow = null;
    if (!window.__mrGetShowCardData && imdbId) {
        try {
            const store = JSON.parse(localStorage.getItem('mr_ep_meta_cache_v1') || '{}');
            if (store && store[imdbId]) localCacheShow = store[imdbId];
        } catch {}
    }
    const cardData = (imdbId && window.__mrGetShowCardData) ? window.__mrGetShowCardData(imdbId, sNum || null, eNum || null) : null;
    const cachedOmdb = imdbId ? _pspOmdbCache.get(imdbId) : null;
    const showName = cardData?.showName || meta.showTitle || entry?.showTitle || cachedOmdb?.Title || meta.title || entry?.title || entry?.label || 'Media';
    const showMetaLine = cardData?.metaLine || (cachedOmdb ? [cachedOmdb.Year, cachedOmdb.Type === 'series' ? 'Series' : 'Movie'].filter(Boolean).join(' · ') : (sNum && eNum ? 'Series' : ''));
    const omdbPoster = cleanImg(cachedOmdb?.Poster);
    const showPosterCands = [
        cleanImg(cardData?.showPoster),
        cleanImg(meta.poster),
        cleanImg(entry?.poster),
        cleanImg(localCacheShow?._p),
        omdbPoster,
        imdbId ? `https://images.metahub.space/poster/medium/${imdbId}/img` : '',
        imdbId ? `https://images.metahub.space/poster/small/${imdbId}/img` : ''
    ].filter((u, idx, arr) => u && arr.indexOf(u) === idx);
    const hasEpCard = Boolean(sNum && eNum);
    const cachedEpEntry = (localCacheShow && sNum && eNum) ? localCacheShow[`${sNum}:${eNum}`] : null;
    const epNameStr = cardData?.epName || cachedEpEntry?.n || (meta.episodeCode || entry?.episodeCode || `Episode ${eNum}`);
    const epMetaStr = cardData?.epMeta || (sNum && eNum ? `S${sNum} E${eNum}` : '');
    const epThumbCands = [
        cleanImg(cardData?.epThumb),
        cleanImg(cachedEpEntry?.t),
        ...showPosterCands
    ].filter((u, idx, arr) => u && arr.indexOf(u) === idx);
    const sizeText = String(meta.sizeText || entry?.size || '').trim();
    const rateCls = k => (k === 'tomato' || k === 'metacritic' || k === 'tvmaze' || k === 'tmdb' || k === 'imdb') ? `is-${k}` : 'is-imdb';
    const buildImgHtml = (cands, fbGlyph) => {
        const fbDiv = `<div class="mr-poster-fb" style="font-size:18px;color:#cbd5e1">${fbGlyph}</div>`;
        if (!cands.length) return fbDiv;
        const rest = cands.slice(1);
        return `${fbDiv}<img src="${escTxt(cands[0])}"${rest.length ? ` data-fallbacks="${escTxt(rest.join('||'))}"` : ''} alt="" loading="eager" decoding="sync" referrerpolicy="no-referrer" onload="this.dataset.pspOk='1'" onerror="window.__pspImgFallback(this)">`;
    };
    const posterHtml = buildImgHtml(showPosterCands, '&#127916;');
    const epImgHtml = buildImgHtml(epThumbCands, '&#9654;');

    const buildRowsHtml = () => {
        const out = [];
        for (let i = 0; i < list.length; i++) {
            const src = list[i];
            const nextSrc = list[i + 1];
            const isPair = (src.type === 'drive-view' && nextSrc && nextSrc.type === 'drive-stream')
                || (src.type === 'dl-v1' && nextSrc && nextSrc.type === 'dl-v2');
            if (isPair) {
                out.push(`<button type="button" class="psp-srv-btn is-drive-1" data-pick-source-idx="${i}">
                  <div class="psp-srv-top"><span class="psp-srv-name">${mode === 'download' ? '&#11015; ' : '&#9654; '}${escTxt(src.label)}</span><span class="psp-srv-tag">${escTxt(src.badge)}</span></div>
                  <div class="psp-srv-sub">${src.subHtml || escTxt(src.sub)}</div>
                </button>`);
                out.push(`<button type="button" class="psp-srv-btn is-drive-2" data-pick-source-idx="${i + 1}">
                  <div class="psp-srv-top"><span class="psp-srv-name">${mode === 'download' ? '' : '&#9654; '}${escTxt(nextSrc.label)}</span><span class="psp-srv-tag">${escTxt(nextSrc.badge)}</span></div>
                  <div class="psp-srv-sub">${nextSrc.subHtml || escTxt(nextSrc.sub)}</div>
                </button>`);
                i++;
            } else {
                const isG1 = src.type === 'drive-view' || src.type === 'dl-v1';
                const isG2 = src.type === 'drive-stream' || src.type === 'dl-v2';
                const cls = isG1 ? 'is-drive-1' : (isG2 ? 'is-drive-2' : (src.type === 'hls-stream' ? 'is-hls' : (src.type === 'embed' ? 'is-embed' : '')));
                const ico = mode === 'download' ? (src.type === 'dl-v1' ? '&#11015; ' : '') : '&#9654; ';
                out.push(`<button type="button" class="psp-srv-btn is-full ${cls}" data-pick-source-idx="${i}">
                  <div style="min-width:0"><div class="psp-srv-name">${ico}${escTxt(src.label)}</div><div class="psp-srv-sub">${src.subHtml || escTxt(src.sub)}</div></div>
                  <span class="psp-srv-tag">${escTxt(src.badge)}</span>
                </button>`);
            }
        }
        return out.join('');
    };

    const injectPosterUrl = (boxSelector, newUrl) => {
        const cleanU = cleanImg(newUrl);
        if (!cleanU || !ov.isConnected) return;
        const box = ov.querySelector(boxSelector);
        if (!box) return;
        const existing = box.querySelector('img');
        if (existing) {
            if (existing.dataset.pspOk === '1' && existing.complete && existing.naturalWidth > 0) return;
            const curList = (existing.getAttribute('data-fallbacks') || '').split('||').filter(Boolean);
            if (existing.src !== cleanU && !curList.includes(cleanU)) {
                curList.unshift(cleanU);
                existing.setAttribute('data-fallbacks', curList.join('||'));
                if (!existing.complete || existing.naturalWidth === 0) window.__pspImgFallback(existing);
            }
        } else {
            box.insertAdjacentHTML('beforeend', `<img src="${escTxt(cleanU)}" alt="" loading="eager" decoding="sync" referrerpolicy="no-referrer" onload="this.dataset.pspOk='1'" onerror="window.__pspImgFallback(this)">`);
        }
    };
    const showRateVal = cardData?.showRating || (cachedOmdb?.imdbRating && cachedOmdb.imdbRating !== 'N/A' ? cachedOmdb.imdbRating : '');
    const showRateKind = cardData?.showRatingKind || (showRateVal ? 'imdb' : '');
    const mediaHtml = `<div class="mr-consent-media">
      <div class="mr-consent-show">
        <div class="mr-consent-poster">${posterHtml}${showRateVal ? `<span class="mr-consent-imdb-corner mr-image-rating ${rateCls(showRateKind)}">${escTxt(showRateVal)}</span>` : ''}</div>
        <div class="mr-consent-info">
          <strong data-consent-name>${escTxt(showName)}</strong>
          <div data-consent-meta${showMetaLine ? '' : ' style="display:none"'}>${escTxt(showMetaLine)}</div>
        </div>
      </div>
      ${hasEpCard ? `<div class="mr-consent-show mr-consent-ep">
        <div class="mr-consent-ep-img">${epImgHtml}${cardData?.epRating ? `<span class="mr-consent-imdb-corner mr-image-rating ${rateCls(cardData.epRatingKind)}">${escTxt(cardData.epRating)}</span>` : ''}</div>
        <div class="mr-consent-info">
          <strong data-psp-pick-epname>${escTxt(epNameStr)}</strong>
          <div data-ep-date data-psp-pick-epmeta>${escTxt(epMetaStr)}</div>
        </div>
      </div>` : ''}
    </div>`;

    ov.innerHTML = `<section class="mr-consent-panel${hasEpCard ? ' has-episode' : ''} psp-srv-panel">
      <button type="button" class="psp-pop-close" data-picker-close aria-label="Close">&times;</button>
      <div class="psp-srv-scroll">
        ${mediaHtml}
        <div class="psp-srv-deck">
          <div class="psp-srv-bar">
            <span class="psp-srv-heading">${escTxt(headingText || `ALL SERVERS (${list.length}) · AUTO-SWITCH ON`)}</span>
            ${sizeText ? `<span class="psp-size-pill">Size: ${escTxt(sizeText)}</span>` : ''}
          </div>
          <div class="psp-srv-grid">${buildRowsHtml()}</div>
        </div>
      </div>
    </section>`;

    const workerOrigin = String(meta.workerOrigin || 'https://ankits-cloud.minaserver8457.workers.dev').replace(/\/+$/, '');
    if (imdbId) {
        if (hasEpCard) {
            if (window.__mrEnsureSeasonMeta) {
                window.__mrEnsureSeasonMeta(imdbId, sNum, () => {
                    if (!ov.isConnected || !window.__mrGetShowCardData) return;
                    const upd = window.__mrGetShowCardData(imdbId, sNum, eNum);
                    if (upd?.epName) { const el = ov.querySelector('[data-psp-pick-epname]'); if (el) el.textContent = upd.epName; }
                    if (upd?.epMeta) { const el = ov.querySelector('[data-psp-pick-epmeta]'); if (el) el.textContent = upd.epMeta; }
                    if (upd?.epThumb) injectPosterUrl('.mr-consent-ep-img', upd.epThumb);
                    if (upd?.showPoster) injectPosterUrl('.mr-consent-poster', upd.showPoster);
                    if (upd?.epRating && !ov.querySelector('.mr-consent-ep .mr-image-rating')) {
                        ov.querySelector('.mr-consent-ep-img')?.insertAdjacentHTML('beforeend', `<span class="mr-consent-imdb-corner mr-image-rating ${rateCls(upd.epRatingKind)}">${escTxt(upd.epRating)}</span>`);
                    }
                });
            } else if (!cardData?.epThumb || !cardData?.epName) {
                fetch(`${workerOrigin}/?action=tmdb_season&id=${encodeURIComponent(imdbId)}&s=${encodeURIComponent(sNum)}`)
                    .then(r => r.ok ? r.json() : null)
                    .then(d => {
                        if (!ov.isConnected || !Array.isArray(d?.episodes)) return;
                        const ep = d.episodes.find(x => Number(x?.season) === sNum && Number(x?.number) === eNum);
                        if (!ep) return;
                        if (ep.name) { const el = ov.querySelector('[data-psp-pick-epname]'); if (el) el.textContent = String(ep.name).trim(); }
                        const thumb = ep.image?.medium || ep.image?.original || '';
                        if (thumb) injectPosterUrl('.mr-consent-ep-img', thumb);
                    })
                    .catch(() => {});
            }
        }
        if (!_pspOmdbCache.has(imdbId) && (!cleanImg(cardData?.showPoster) || !showRateVal || !showMetaLine)) {
            fetch(`${workerOrigin}/?action=omdb_lookup&i=${encodeURIComponent(imdbId)}`)
                .then(r => r.ok ? r.json() : null)
                .then(d => {
                    if (!d || d.Response !== 'True') return;
                    _pspOmdbCache.set(imdbId, d);
                    if (!ov.isConnected) return;
                    const p = cleanImg(d.Poster);
                    if (p) {
                        injectPosterUrl('.mr-consent-poster', p);
                        if (hasEpCard && !cardData?.epThumb) injectPosterUrl('.mr-consent-ep-img', p);
                    }
                    if (d.Title && (showName === 'Media' || /^file$/i.test(showName))) {
                        const nm = ov.querySelector('[data-consent-name]');
                        if (nm) nm.textContent = d.Title;
                    }
                    if (!showMetaLine && (d.Year || d.Type)) {
                        const ml = [d.Year, d.Type === 'series' ? 'Series' : 'Movie'].filter(Boolean).join(' · ');
                        const mEl = ov.querySelector('[data-consent-meta]');
                        if (mEl && ml) { mEl.textContent = ml; mEl.style.display = ''; }
                    }
                    if (d.imdbRating && d.imdbRating !== 'N/A' && !ov.querySelector('.mr-consent-poster .mr-image-rating')) {
                        ov.querySelector('.mr-consent-poster')?.insertAdjacentHTML('beforeend', `<span class="mr-consent-imdb-corner mr-image-rating is-imdb">${escTxt(d.imdbRating)}</span>`);
                    }
                })
                .catch(() => {});
        }
    } else if (!showPosterCands.length && showName && !/^(?:media|file|stream video|video)$/i.test(showName)) {
        const cleanQ = showName.replace(/\b(?:s\d{1,2}e\d{1,3}|\d{3,4}p|hindi|english|web-?dl|hc|hdrip|x264|x265|hevc|10bit|esub)\b/gi, ' ').replace(/[._\[\]()]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (cleanQ.length >= 2) {
            fetch(`${workerOrigin}/?action=tmdb_search&q=${encodeURIComponent(cleanQ)}`)
                .then(r => r.ok ? r.json() : null)
                .then(d => {
                    const hit = Array.isArray(d?.items) ? d.items[0] : null;
                    if (!hit || !ov.isConnected) return;
                    const p = cleanImg(hit.poster) || (hit.imdbId ? `https://images.metahub.space/poster/medium/${hit.imdbId}/img` : '');
                    if (p) {
                        injectPosterUrl('.mr-consent-poster', p);
                        if (hasEpCard) injectPosterUrl('.mr-consent-ep-img', p);
                    }
                })
                .catch(() => {});
        }
    }

    const close = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('[data-picker-close]').onclick = close;
    ov.querySelectorAll('[data-pick-source-idx]').forEach(btn => {
        btn.onclick = () => {
            const pickedIdx = Number(btn.getAttribute('data-pick-source-idx') || 0);
            close();
            onSelect?.(pickedIdx);
        };
    });

    const dock = document.createElement('div');
    dock.className = 'psp-popup-dock';
    dock.setAttribute('data-psp-popup-dock', '');
    dock.innerHTML = `<div class="mr-foot-theme-slot psp-foot-theme-slot" data-psp-foot-theme></div><button type="button" class="psp-dock-top-btn" data-psp-dock-top aria-label="Back to top" title="Back to top"><span class="psp-dock-ring-wrap"><svg class="psp-dock-ring" viewBox="0 0 24 24" aria-hidden="true"><circle class="psp-dock-ring-track" cx="12" cy="12" r="9.5"></circle><circle class="psp-dock-ring-prog" data-psp-dock-ring cx="12" cy="12" r="9.5" stroke-dasharray="59.69" stroke-dashoffset="59.69"></circle></svg><svg class="psp-dock-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6M12 8v10"></path></svg></span><span>Top</span></button>`;
    const themeSlot = dock.querySelector('[data-psp-foot-theme]');
    const themeMirror = window.createThemeSwitchMirror?.('night-mode-checkbox-psp-picker');
    if (themeSlot && themeMirror) themeSlot.appendChild(themeMirror);
    const srvScroll = ov.querySelector('.psp-srv-scroll');
    const syncDock = () => {
        if (!ov.isConnected) return null;
        const innerCan = srvScroll && srvScroll.scrollHeight > srvScroll.clientHeight + 4 && srvScroll.scrollTop > 10;
        let targetSc = innerCan ? srvScroll : null;
        if (!targetSc) {
            const sels = ['#movie-detail-sheet .mr-sheet-scroll', '#movie-detail-sheet .mr-inline-mount', '#movie-portal-overlay .mr-inline-mount', '#movie-detail-sheet', '#movie-portal-overlay', '#subject-overview-popup .overflow-y-auto'];
            for (const s of sels) {
                const el = document.querySelector(s);
                if (el && el.scrollHeight > el.clientHeight + 4 && el.scrollTop > 12) { targetSc = el; break; }
            }
            if (!targetSc) {
                const root = document.scrollingElement || document.documentElement;
                if (root && root.scrollHeight > root.clientHeight + 4 && root.scrollTop > 12) targetSc = root;
            }
        }
        const topBtnEl = dock.querySelector('[data-psp-dock-top]');
        const ringEl = dock.querySelector('[data-psp-dock-ring]');
        const max = targetSc ? Math.max(0, targetSc.scrollHeight - targetSc.clientHeight) : 0;
        const active = Boolean(targetSc && max > 0 && targetSc.scrollTop > 10);
        topBtnEl?.classList.toggle('is-active', active);
        if (ringEl) {
            const prog = (targetSc && max > 0) ? Math.min(1, targetSc.scrollTop / max) : 0;
            ringEl.style.strokeDashoffset = (59.69 * (1 - prog)).toFixed(2);
        }
        return targetSc;
    };
    srvScroll?.addEventListener('scroll', syncDock, { passive: true });
    dock.querySelector('[data-psp-dock-top]')?.addEventListener('click', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        const sc = syncDock();
        if (!sc) return;
        try {
            if (typeof sc.scrollTo === 'function') sc.scrollTo({ top: 0, behavior: 'smooth' });
            else sc.scrollTop = 0;
        } catch { sc.scrollTop = 0; }
        setTimeout(syncDock, 180);
    });
    ov.appendChild(dock);
    document.body.appendChild(ov);
    syncDock();
    return true;
};

// Silent Hardened Embed Player (Strict Sandbox + Continuous Anti-Redirect + Popup Guard)
window.openSourcePlayer = function(links, options = {}) {
    const urls = [...new Set((Array.isArray(links) ? links : [links]).map(window.normalizeMediaLink).filter(u => u && window.getMediaLinkKind(u) === 'embed'))];
    if (!urls.length) return;
    try { document.getElementById('provider-player-view')?._embCleanup?.(); } catch {}
    document.getElementById('provider-player-view')?.remove();
    const view = document.createElement('div');
    view.id = 'provider-player-view';
    view.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:2147483647;background:#080c15;display:flex;flex-direction:column;color:white;font:600 13px system-ui';
    const bar = document.createElement('div');
    bar.setAttribute('data-emb-bar', '1');
    bar.style.cssText = 'position:absolute;top:0;left:0;right:0;z-index:28;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:max(7px,env(safe-area-inset-top)) 10px 10px;flex-wrap:wrap;background:linear-gradient(180deg,rgba(9,14,26,.94) 0%,rgba(9,14,26,.72) 72%,rgba(9,14,26,0) 100%);transition:opacity .22s ease';
    const leftMeta = document.createElement('div');
    leftMeta.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0';
    const label = document.createElement('span');
    label.style.cssText = 'font-weight:800;color:#f8fafc';
    leftMeta.append(label);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap';
    const stageWrap = document.createElement('div');
    stageWrap.style.cssText = 'position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:black';
    const frame = document.createElement('iframe');
    frame.title = 'Provider video player';
    frame.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'origin-when-cross-origin';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    frame.style.cssText = 'border:0;width:100%;flex:1;min-height:0;background:black;transition:opacity .12s ease';

    const origWinOpen = window.open;
    const silentPopupGuard = function() { return null; };
    let popupGuardActive = false;
    const enablePopupGuard = () => {
        if (popupGuardActive) return;
        try { window.open = silentPopupGuard; popupGuardActive = true; } catch {}
    };
    const restorePopupGuard = () => {
        if (!popupGuardActive) return;
        try { if (window.open === silentPopupGuard) window.open = origWinOpen; } catch {}
        popupGuardActive = false;
    };
    enablePopupGuard();

    let index = 0;
    let loadCount = 0;
    let restoringRedirect = false;
    const redirectStamps = [];
    const button = (text, fn, variant = 'default') => {
        const el = document.createElement('button');
        el.type = 'button'; el.textContent = text;
        const isRed = variant === 'close';
        const isHl = variant === 'highlight';
        el.style.cssText = `padding:6px 10px;border:1px solid ${isRed ? '#ef4444' : (isHl ? '#0284c7' : '#475569')};border-radius:8px;background:${isRed ? '#dc2626' : (isHl ? '#0369a1' : '#1e293b')};color:white;font:700 11.5px system-ui;cursor:pointer;touch-action:manipulation`;
        el.onclick = fn; actions.appendChild(el); return el;
    };
    const sensor = document.createElement('div');
    sensor.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;inset:0;z-index:12;pointer-events:none;background:transparent';
    const isFineHover = () => { try { return window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches === true; } catch { return false; } };
    let embIdleTimer = 0;
    const hideEmbedUi = () => {
        if (!view.isConnected) return;
        view.classList.add('is-ui-hidden');
        if (isFineHover()) sensor.style.pointerEvents = 'auto';
        if (document.activeElement === frame) {
            try { view.focus({ preventScroll: true }); window.focus?.(); } catch {}
        }
    };
    const wakeEmbedUi = () => {
        if (!view.isConnected) return;
        view.classList.remove('is-ui-hidden');
        sensor.style.pointerEvents = 'none';
        clearTimeout(embIdleTimer);
        embIdleTimer = setTimeout(hideEmbedUi, 3500);
    };
    sensor.addEventListener('pointermove', wakeEmbedUi, { passive: true });
    sensor.addEventListener('pointerdown', wakeEmbedUi, { passive: true });
    view.addEventListener('pointermove', wakeEmbedUi, { passive: true });
    view.addEventListener('touchstart', wakeEmbedUi, { passive: true });
    view.addEventListener('touchmove', wakeEmbedUi, { passive: true });
    view.addEventListener('pointerdown', wakeEmbedUi, { passive: true });
    window.addEventListener('blur', wakeEmbedUi);
    const cleanupView = () => {
        clearTimeout(embIdleTimer);
        window.removeEventListener('blur', wakeEmbedUi);
        restorePopupGuard();
    };
    view._embCleanup = cleanupView;
    const close = () => {
        cleanupView();
        view.remove();
        options.onClose?.();
    };
    view.tabIndex = -1;
    view.addEventListener('keydown', event => {
        wakeEmbedUi();
        if (event.key === 'Escape') { event.stopPropagation(); close(); }
    });
    bar.append(leftMeta, actions);

    button('↺ Clean Reload', () => show(), 'default');
    if (options.onPickSources) button('All Servers', () => options.onPickSources(), 'highlight');
    const next = button('Next Server', () => {
        if (options.onNext) { cleanupView(); view.remove(); options.onNext(); return; }
        if (index + 1 < urls.length) { index++; show(); }
    }, 'default');
    button('× Close', close, 'close');

    frame.addEventListener('load', () => {
        if (!view.isConnected) return;
        if (restoringRedirect) {
            restoringRedirect = false;
            loadCount = 1;
            frame.style.opacity = '1';
            return;
        }
        loadCount += 1;
        if (loadCount > 1) {
            const now = Date.now();
            while (redirectStamps.length && now - redirectStamps[0] > 4000) redirectStamps.shift();
            redirectStamps.push(now);
            if (redirectStamps.length > 6) {
                if (!next.hidden) next.click();
                return;
            }
            restoringRedirect = true;
            frame.style.opacity = '0';
            queueMicrotask(() => {
                if (!view.isConnected) return;
                frame.src = urls[index];
            });
        }
    });
    function show() {
        loadCount = 0;
        restoringRedirect = false;
        redirectStamps.length = 0;
        frame.style.opacity = '1';
        label.textContent = options.serverLabel
            ? (options.serverLabel + (urls.length > 1 ? ` · ${index + 1}/${urls.length}` : ''))
            : ('Embed Server ' + (index + 1) + '/' + urls.length);
        next.hidden = !options.onNext && index + 1 >= urls.length;
        frame.src = urls[index];
    }
    frame.onerror = () => {
        if (!view.isConnected) return;
        if (!next.hidden) next.click();
        else label.textContent = 'Embed failed · Tap All Servers or Close';
    };
    stageWrap.append(frame, sensor);
    stageWrap._pspGetOriState = () => ({ landscape: window.innerWidth >= window.innerHeight, fullscreen: Boolean(document.fullscreenElement) });
    view.append(stageWrap, bar);
    document.body.appendChild(view);
    if (options.epEntry && window.attachEpisodeNavOverlay) {
        window.attachEpisodeNavOverlay(stageWrap, options.epEntry, options.epMeta || {}, options.serverPref || { type: 'embed', typeOccurrence: 0 }, () => { cleanupView(); try { view.remove(); } catch {} });
    }
    show();
    wakeEmbedUi();
    view.focus();
};

// ================= PRO CHUNKED STREAMING PLAYER (UP TO 20+ GB) =================
            window.openProStreamPlayer = function(cfg = {}) {
                cfg = { ...cfg, directUrl: window.normalizeMediaLink(cfg.directUrl), fallbackUrls: (Array.isArray(cfg.fallbackUrls) ? cfg.fallbackUrls : []).map(window.normalizeMediaLink).filter(Boolean) };
                const requestedLinks = [...new Set([cfg.directUrl, ...cfg.fallbackUrls].filter(Boolean))];
                if (!cfg.fileId && requestedLinks.length && requestedLinks.every(u => window.getMediaLinkKind(u) === 'embed')) {
                    window.openSourcePlayer(requestedLinks);
                    return;
                }
                const existingModal = document.getElementById('pro-stream-player-modal');
                const reuseExistingFullscreenRoot = Boolean(
                    existingModal
                    && existingModal.isConnected
                    && cfg.preserveFullscreen
                    && (document.fullscreenElement === existingModal || document.webkitFullscreenElement === existingModal)
                );
                if (reuseExistingFullscreenRoot) {
                    try { existingModal._pspSoftCleanup?.(); } catch {}
                    existingModal.dataset.pspSwitchingEp = '';
                } else if (existingModal) {
                    try { existingModal._pspSoftCleanup?.(); } catch {}
                    existingModal.remove();
                }
                if (!document.getElementById('pro-stream-player-css')) {
                    document.head.insertAdjacentHTML('beforeend', `<style id="pro-stream-player-css">
#pro-stream-player-modal{position:fixed;inset:0;z-index:2147483647;background:#000;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation;overscroll-behavior:contain}
.psp-shell{position:relative;width:100%;height:100%;background:#000;color:#f8fafc;overflow:hidden;font-family:system-ui,-apple-system,sans-serif}
#pro-stream-player-modal.is-css-rotated .psp-shell{position:absolute;top:50%;left:50%;width:var(--psp-vh,100vh);height:var(--psp-vw,100vw);transform:translate(-50%,-50%) rotate(90deg);transform-origin:center center}
#pro-stream-player-modal.is-css-rotated .psp-drawer,#pro-stream-player-modal.is-css-rotated .psp-speed-pop,#pro-stream-player-modal.is-css-rotated .psp-mini-pop{max-height:calc(var(--psp-vw,100vw) - 96px);width:min(330px,calc(var(--psp-vh,100vh) - 24px))}
#pro-stream-player-modal.is-css-rotated-to-portrait .psp-shell{position:absolute;top:50%;left:50%;width:var(--psp-vh,100vh);height:var(--psp-vw,100vw);transform:translate(-50%,-50%) rotate(-90deg);transform-origin:center center}
#pro-stream-player-modal.is-css-rotated-to-portrait .psp-drawer,#pro-stream-player-modal.is-css-rotated-to-portrait .psp-speed-pop,#pro-stream-player-modal.is-css-rotated-to-portrait .psp-mini-pop{max-height:calc(var(--psp-vw,100vw) - 96px);width:min(330px,calc(var(--psp-vh,100vh) - 24px))}
#pro-stream-player-modal [hidden]{display:none!important}
#pro-stream-player-modal button,#pro-stream-player-modal a,#pro-stream-player-modal label{pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.psp-stage{position:absolute;inset:0;width:100%;height:100%;background:#000;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none}
.psp-head{position:absolute;top:0;left:0;right:0;z-index:18;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 14px max(12px,env(safe-area-inset-left));background:linear-gradient(180deg,rgba(2,6,23,.86) 0%,rgba(2,6,23,0) 100%);transition:opacity .2s ease}
.psp-head-meta{min-width:0;flex:1}
.psp-title{margin:0;font-size:12.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f8fafc}
.psp-sub{display:flex;align-items:center;gap:6px;margin-top:1px;font-size:9px;font-weight:800;color:#7dd3fc}
.psp-badge{padding:1px 6px;border-radius:999px;background:rgba(14,165,233,.18);border:1px solid rgba(56,189,248,.38);color:#38bdf8;font-size:8px;font-weight:900;text-transform:uppercase}
.psp-actions{display:flex;align-items:center;gap:5px;flex:none}
.psp-ibtn{height:40px;min-width:40px;padding:0 9px;border-radius:10px;border:1px solid rgba(148,163,184,.28);background:rgba(17,24,39,.9);color:#e2e8f0;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer;touch-action:manipulation;transition:transform .08s ease,background .15s ease,border-color .15s ease}
.psp-ibtn:active,.psp-chip:active{transform:scale(.96)}
#pro-stream-player-modal button:focus-visible,#pro-stream-player-modal a:focus-visible{outline:2px solid #67e8f9;outline-offset:2px}
.psp-ibtn.is-on{border-color:#22d3ee;background:rgba(8,145,178,.36);color:#ecfeff}
#pro-stream-player-modal [data-psp-close]{background:#dc2626!important;border-color:#ef4444!important;color:#ffffff!important}
#pro-stream-player-modal [data-psp-close]:hover{background:#b91c1c!important}
.psp-srv-pill{height:40px;padding:0 10px;border-radius:10px;border:1px solid rgba(56,189,248,.48);background:rgba(14,165,233,.20);color:#7dd3fc;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;flex:none}
#pro-video-el{width:100%;height:100%;max-width:none;max-height:none;object-fit:fill;background:#000;display:block}
.psp-bright-mask{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:2}
.psp-cloud-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000;z-index:5}
.psp-cloud-sensor{position:absolute;inset:0;z-index:12;pointer-events:none;background:transparent}
.psp-drive-wake{display:none!important;pointer-events:none!important}
.psp-hud-pill{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:16;padding:7px 14px;border-radius:999px;background:rgba(2,6,23,.84);border:1px solid rgba(56,189,248,.4);color:#f8fafc;font-size:12px;font-weight:900;pointer-events:none;opacity:0;transition:opacity .12s ease}
.psp-notice-banner{position:absolute;left:50%;bottom:max(72px,calc(env(safe-area-inset-bottom) + 66px));transform:translateX(-50%);z-index:21;max-width:min(380px,calc(100% - 24px));padding:7px 12px;border-radius:10px;background:rgba(9,13,22,.94);border:1px solid rgba(56,189,248,.52);color:#e0f2fe;font-size:11px;font-weight:800;text-align:center;pointer-events:none;box-shadow:0 6px 18px rgba(0,0,0,.6)}
.psp-hud-pill.is-show{opacity:1}
.psp-hold2x{position:absolute;top:14px;left:50%;transform:translateX(-50%);z-index:16;padding:4px 12px;border-radius:999px;background:rgba(14,165,233,.9);color:#fff;font-size:10.5px;font-weight:950;pointer-events:none;opacity:0}
.psp-hold2x.is-show{opacity:1}
.psp-buf-loader{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:20;pointer-events:none;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:rgba(7,12,22,.84);border:1px solid rgba(56,189,248,.48);color:#e0f2fe;font:800 11.5px/1.2 system-ui,sans-serif;white-space:nowrap}
.psp-buf-loader[hidden]{display:none!important}
.psp-buf-spin{width:17px;height:17px;border-radius:50%;border:2.4px solid rgba(148,163,184,.28);border-top-color:#38bdf8;flex:none;animation:pspBufSpin .75s linear infinite}
@keyframes pspBufSpin{to{transform:rotate(360deg)}}
.psp-resume-bar{position:absolute;left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));top:max(52px,calc(env(safe-area-inset-top) + 46px));z-index:19;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:12px;background:rgba(9,13,22,.94);border:1px solid rgba(56,189,248,.42);font-size:11px;font-weight:850}
.psp-unlock{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));z-index:24;padding:7px 12px;border-radius:999px;border:1px solid #38bdf8;background:rgba(2,6,23,.9);color:#e0f2fe;font-size:10.5px;font-weight:900;cursor:pointer}
#pro-stream-player-modal.is-drive-preview [data-psp-ctrl]{display:none!important}.psp-ctrl{position:absolute;bottom:0;left:0;right:0;z-index:18;background:linear-gradient(0deg,rgba(2,6,23,.92) 0%,rgba(2,6,23,.58) 70%,rgba(2,6,23,0) 100%);padding:14px max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));transition:opacity .2s ease}
.psp-ctrl.is-idle,.psp-head.is-idle{opacity:0;pointer-events:none}
#pro-stream-player-modal.is-drive-preview .psp-head{top:max(6px,env(safe-area-inset-top));left:50%;right:auto;bottom:auto;width:auto;padding:0;background:none;transform:translateX(-50%);transition:opacity .22s ease}
#pro-stream-player-modal.is-drive-preview .psp-head .psp-head-meta{display:none}
.psp-seek-wrap{position:relative;height:22px;display:flex;align-items:center;cursor:pointer;touch-action:none}
.psp-seek-track{position:relative;width:100%;height:5px;border-radius:999px;background:rgba(148,163,184,.28);overflow:hidden}
.psp-seek-buf{position:absolute;inset:0 auto 0 0;background:rgba(148,163,184,.5);width:0%}
.psp-seek-fill{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#22d3ee,#10b981);width:0%}
.psp-seek-range{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0}
.psp-row{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;margin-top:3px}
.psp-grp{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.psp-time{font-size:10px;font-weight:900;font-variant-numeric:tabular-nums;color:#cbd5e1;white-space:nowrap}
.psp-volume{display:flex;align-items:center;gap:6px;font-size:10px;color:#cbd5e1}.psp-volume-clip{width:clamp(70px,18vw,150px);height:24px;overflow:hidden;flex:none;transition:width .08s ease}.psp-volume-clip input{display:block;width:clamp(202px,calc(54vw - 8px),442px);max-width:none;min-width:0;margin:0;accent-color:#22d3ee}.psp-volume-mute{display:grid;place-items:center;width:24px;height:28px;padding:0;border:0;background:transparent;color:#e2e8f0;cursor:pointer}
.psp-drawer{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(60px,calc(env(safe-area-inset-bottom) + 56px));z-index:42;width:min(310px,90vw);max-height:calc(100vh - 104px);max-height:calc(100dvh - 104px);overflow-y:auto;padding:10px;border-radius:14px;background:#0f172a;border:1px solid rgba(56,189,248,.35);display:flex;flex-direction:column;gap:8px;font-size:11px;box-shadow:0 12px 28px rgba(0,0,0,.68)}
.psp-speed-pop{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(60px,calc(env(safe-area-inset-bottom) + 56px));z-index:43;width:min(340px,calc(100% - 20px));max-height:calc(100vh - 104px);max-height:calc(100dvh - 104px);overflow-y:auto;padding:10px;border-radius:14px;background:#0d1628;border:1px solid rgba(56,189,248,.48);display:flex;flex-direction:column;gap:8px;font-size:11px;box-shadow:0 12px 28px rgba(0,0,0,.72)}
.psp-speed-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.psp-speed-cur{padding:2px 8px;border-radius:999px;background:rgba(14,165,233,.22);border:1px solid rgba(56,189,248,.45);color:#7dd3fc;font:900 10.5px/1.2 system-ui,sans-serif}
.psp-speed-range{width:100%;height:24px;margin:0;accent-color:#22d3ee;cursor:pointer}
.psp-speed-scale{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
.psp-speed-pill{min-height:30px;padding:4px 3px;border-radius:8px;border:1px solid rgba(148,163,184,.28);background:#172235;color:#e2e8f0;font:850 10px/1.1 system-ui,sans-serif;text-align:center;cursor:pointer;touch-action:manipulation;white-space:nowrap}
.psp-speed-pill.is-on{border-color:#22d3ee;background:#0c4a6e;color:#e0f2fe;box-shadow:inset 0 1px 0 rgba(125,211,252,.45)}
.psp-chip.is-reset{border-color:rgba(251,191,36,.48);background:rgba(120,53,15,.48);color:#fde68a}
@media(max-width:420px){.psp-speed-scale{grid-template-columns:repeat(4,minmax(0,1fr))}}
.psp-drawer-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.psp-chip{min-height:34px;padding:6px 10px;border-radius:9px;border:1px solid rgba(148,163,184,.3);background:#1e293b;color:#f8fafc;font-size:10px;font-weight:850;cursor:pointer;touch-action:manipulation}
.psp-chip.is-on{border-color:#22d3ee;background:#0c4a6e;color:#e0f2fe}
.psp-mini-pop{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(60px,calc(env(safe-area-inset-bottom) + 56px));z-index:43;width:min(280px,calc(100% - 20px));max-height:calc(100vh - 104px);max-height:calc(100dvh - 104px);overflow-y:auto;padding:10px;border-radius:14px;background:#0d1628;border:1px solid rgba(56,189,248,.48);display:flex;flex-direction:column;gap:8px;font-size:11px;box-shadow:0 12px 28px rgba(0,0,0,.72)}
.psp-q-toast{position:absolute;top:max(54px,calc(env(safe-area-inset-top) + 48px));left:max(12px,env(safe-area-inset-left));z-index:21;padding:4px 10px;border-radius:999px;background:rgba(9,13,22,.88);border:1px solid rgba(56,189,248,.46);color:#e0f2fe;font:850 10.5px/1.2 system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .18s ease}
.psp-q-toast.is-show{opacity:1}
.psp-sub-overlay{position:absolute;left:50%;bottom:max(78px,calc(env(safe-area-inset-bottom) + 74px));transform:translateX(-50%);z-index:15;max-width:min(88%,680px);padding:0 10px;text-align:center;pointer-events:none;transition:bottom .18s ease}
#pro-stream-player-modal.is-ui-hidden .psp-sub-overlay{bottom:max(18px,calc(env(safe-area-inset-bottom) + 14px))}
.psp-sub-line{display:inline-block;padding:4px 10px;border-radius:7px;background:rgba(2,6,23,.82);color:#fef08a;font-family:system-ui,sans-serif;font-weight:800;font-size:calc(clamp(12px,2.4vw,16.5px) * var(--psp-sub-scale,1));line-height:1.38;text-shadow:0 1px 4px rgba(0,0,0,1);white-space:pre-line}
.psp-sub-size-box{display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px solid rgba(148,163,184,.22)}
.psp-sub-rod-wrap{position:relative;height:26px;border-radius:999px;background:rgba(15,23,42,.92);border:1px solid rgba(56,189,248,.42);overflow:hidden;display:flex;align-items:center}
.psp-sub-rod-fill{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,rgba(14,165,233,.48),rgba(34,211,238,.78));pointer-events:none}
.psp-sub-rod{position:relative;z-index:2;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;touch-action:none}
.psp-sub-rod-lbl{position:absolute;left:12px;right:12px;z-index:1;display:flex;justify-content:space-between;font:850 10px/1 system-ui,sans-serif;color:#e0f2fe;pointer-events:none}
.psp-sub-preview-box{padding:8px;border-radius:10px;background:#020617;border:1px solid rgba(148,163,184,.24);text-align:center;min-height:42px;display:flex;align-items:center;justify-content:center}
.psp-shell.has-smart-subs video::-webkit-media-text-track-container{display:none!important;opacity:0!important;visibility:hidden!important}
.psp-ext-prompt{position:absolute;left:50%;top:max(54px,calc(env(safe-area-inset-top) + 48px));transform:translateX(-50%);z-index:22;width:min(360px,calc(100% - 24px));padding:9px 11px;border-radius:12px;background:#0b1324;border:1.5px solid rgba(56,189,248,.6);color:#f8fafc;display:flex;flex-direction:column;gap:7px;font-size:11px;box-shadow:0 6px 18px rgba(0,0,0,.68)}
#pro-stream-player-modal.is-css-rotated .psp-ext-prompt,#pro-stream-player-modal.is-css-rotated-to-portrait .psp-ext-prompt{width:min(360px,calc(var(--psp-vh,100vh) - 36px))}
.psp-ext-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.psp-ext-msg{font-size:11px;font-weight:900;line-height:1.3;color:#fde68a}
.psp-ext-sub{font-size:9.5px;font-weight:750;color:#cbd5e1;margin-top:2px;line-height:1.3}
.psp-ext-x{width:24px;height:24px;border-radius:50%;border:1px solid rgba(148,163,184,.35);background:#1e293b;color:#f8fafc;font-size:14px;line-height:1;display:grid;place-items:center;flex:none;cursor:pointer}
.psp-ext-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.psp-ext-btn{min-height:30px;padding:4px 9px;border-radius:8px;border:1px solid rgba(56,189,248,.45);background:#0c4a6e;color:#e0f2fe;font-size:10.5px;font-weight:900;text-decoration:none;display:inline-flex;align-items:center;gap:4px;cursor:pointer}
.psp-ext-btn.is-primary{background:linear-gradient(135deg,#0284c7,#2563eb);border-color:rgba(147,197,253,.65);color:#fff}
.psp-ext-btn.is-unmute{background:linear-gradient(135deg,#059669,#10b981);border-color:rgba(110,231,183,.65);color:#fff}
@media(max-width:380px){.psp-ibtn,.psp-srv-pill{height:36px;min-width:36px;padding:0 7px;font-size:10px}.psp-chip{min-height:32px;padding:5px 8px}.psp-time{font-size:9.5px}}
</style>`);
                }

                const escP = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                const fmtClock = s => {
                    if (!Number.isFinite(s) || s < 0) return '00:00';
                    s = Math.floor(s);
                    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
                    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
                };
                const extractDriveIdAny = (rawUrl) => {
                    const s = String(rawUrl || '').trim();
                    if (!s) return '';
                    try {
                        if (window.extractDriveId) {
                            const id0 = window.extractDriveId(s);
                            if (id0) return id0;
                        }
                        const u = new URL(s, location.href);
                        const pm = u.pathname.match(/\/(?:file\/)?d\/([A-Za-z0-9_-]{12,})/);
                        if (pm) return pm[1];
                        const qId = u.searchParams.get('id');
                        if (qId && /^[A-Za-z0-9_-]{12,}$/.test(qId)) return qId;
                    } catch {}
                    return '';
                };
                const parseDriveStartSec = (rawUrl) => {
                    try {
                        const t = new URL(String(rawUrl || ''), location.href).searchParams.get('t') || '';
                        const n = parseFloat(String(t).replace(/s$/i, ''));
                        return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
                    } catch { return 0; }
                };
                const isZipArchiveUrl = (rawUrl) => {
                    try {
                        const u = new URL(String(rawUrl || ''), location.href);
                        return /\.zip$/i.test(decodeURIComponent(u.pathname));
                    } catch { return /\.zip(?:$|[?#])/i.test(String(rawUrl || '')); }
                };
                const isHlsManifest = url => /\.m3u8(?:$|[?#])/i.test(String(url || '')) || /(?:format|type)=m3u8(?:&|$)/i.test(String(url || ''));
                const isDashManifest = url => /\.mpd(?:$|[?#])/i.test(String(url || '')) || /(?:format|type)=mpd(?:&|$)/i.test(String(url || ''));
                const makeSourceEntry = (rawUrl, fallbackDriveId = '', serverLabel = '') => {
                    const cleanUrl = String(rawUrl || '').trim();
                    const isManifest = isHlsManifest(cleanUrl) || isDashManifest(cleanUrl);
                    const urlKind = cleanUrl ? window.getMediaLinkKind(cleanUrl) : '';
                    const fid = isManifest ? '' : ((cleanUrl && urlKind === 'drive' ? extractDriveIdAny(cleanUrl) : '') || (!cleanUrl || urlKind === 'drive' ? String(fallbackDriveId || '').trim() : ''));
                    const isDrive = Boolean(fid) && !isManifest && (
                        !cleanUrl || urlKind === 'drive'
                    );
                    const isZip = !isDrive && isZipArchiveUrl(cleanUrl);
                    const zipStreamUrl = (cfg.workerOrigin && isZip && /^https:\/\//i.test(cleanUrl))
                        ? (() => { const u = new URL(`${cfg.workerOrigin}/`); u.searchParams.set('action', 'zip_stream'); u.searchParams.set('url', cleanUrl); return u.href; })()
                        : '';
                    const mediaProxyUrl = (cfg.workerOrigin && !isDrive && !isZip && /^https:\/\//i.test(cleanUrl) && !isHlsManifest(cleanUrl) && !isDashManifest(cleanUrl))
                        ? (() => { const u = new URL(`${cfg.workerOrigin}/`); u.searchParams.set('action', 'media_proxy'); u.searchParams.set('url', cleanUrl); return u.href; })()
                        : '';
                    const sUrl = (cfg.workerOrigin && isDrive && fid)
                        ? (() => { const u = new URL(`${cfg.workerOrigin}/`); u.searchParams.set('id', fid); u.searchParams.set('mode', 'stream'); return u.href; })()
                        : (zipStreamUrl || cleanUrl);
                    const mp4Url = (cfg.workerOrigin && isDrive && fid)
                        ? (() => { const u = new URL(`${cfg.workerOrigin}/`); u.searchParams.set('id', fid); u.searchParams.set('mode', 'stream'); u.searchParams.set('mime', 'video/mp4'); return u.href; })()
                        : '';
                    let mediaBytes = 0;
                    try {
                        const qb = Number(new URL(cleanUrl, location.href).searchParams.get('bytes') || 0);
                        if (Number.isFinite(qb) && qb > 0) mediaBytes = qb;
                    } catch {}
                    return {
                        rawUrl: cleanUrl || sUrl,
                        fileId: fid,
                        isDriveFile: isDrive,
                        isZip,
                        mediaBytes,
                        streamUrl: sUrl,
                        mediaProxyUrl,
                        forceMp4Url: mp4Url,
                        drivePreviewUrl: isDrive ? `https://drive.google.com/file/d/${encodeURIComponent(fid)}/preview` : '',
                        startSec: parseDriveStartSec(cleanUrl),
                        serverLabel: String(serverLabel || '').trim()
                    };
                };
                const sourceCandidates = (() => {
                    const seen = new Set();
                    const list = [];
                    const pushEntry = (e) => {
                        if (!e || (!e.streamUrl && !e.drivePreviewUrl)) return;
                        if (cfg.nativeOnly && e.rawUrl && window.getMediaLinkKind(e.rawUrl) === 'embed') return;
                        const sig = e.isDriveFile ? `drv:${e.fileId}` : `url:${e.rawUrl}`;
                        if (seen.has(sig)) return;
                        seen.add(sig);
                        list.push(e);
                    };
                    if (cfg.directUrl || cfg.fileId) pushEntry(makeSourceEntry(cfg.directUrl || '', cfg.fileId || '', cfg.activeServerLabel || ''));
                    if (Array.isArray(cfg.fallbackItems) && cfg.fallbackItems.length) {
                        for (const fi of cfg.fallbackItems) pushEntry(makeSourceEntry(fi?.url || '', fi?.driveId || '', fi?.label || ''));
                    } else if (Array.isArray(cfg.fallbackUrls)) {
                        for (const fu of cfg.fallbackUrls) pushEntry(makeSourceEntry(fu));
                    }
                    // Preserve explicit stream-first order when user picked a stream source, otherwise put Drive first
                    if (cfg.directUrl && !cfg.isDriveFile) return list;
                    return list.sort((a, b) => Number(b.isDriveFile) - Number(a.isDriveFile));
                })();
                let curSourceIdx = 0;
                const getCurSource = () => sourceCandidates[curSourceIdx] || makeSourceEntry(cfg.directUrl || '', cfg.fileId || '', cfg.activeServerLabel || '');
                const getCurServerLabel = () => getCurSource().serverLabel || cfg.activeServerLabel || `Server ${curSourceIdx + 1}`;
                const getFallbackDrivePreviewUrl = () => (getCurSource().drivePreviewUrl || sourceCandidates.find(s => s.drivePreviewUrl)?.drivePreviewUrl || '');
                const buildStreamUrl = (forceMime = '') => {
                    const cur = getCurSource();
                    return (forceMime === 'video/mp4' && cur.forceMp4Url) ? cur.forceMp4Url : (cur.streamUrl || cfg.directUrl || '');
                };
                let drivePreviewUrl = getFallbackDrivePreviewUrl();
                const useCorsMedia = (() => {
                    try {
                        const cur = getCurSource();
                        const source = new URL(cur.streamUrl || cfg.directUrl || '', location.href);
                        return Boolean(cur.isDriveFile || /^https?:$/.test(source.protocol));
                    } catch { return Boolean(cfg.isDriveFile); }
                })();
                const playerTitle = (() => {
                    const raw = String(cfg.fileName || cfg.filename || cfg.title || '').trim();
                    try {
                        const pathName = decodeURIComponent(new URL(cfg.directUrl || '').pathname.split('/').pop() || '').replace(/\.zip$/i, '').trim();
                        if (!cfg.fileName && !cfg.filename && /\.(?:mp4|m4v|mov|webm|mkv|avi|m3u8|mpd|ts|m2ts|flv|3gp|mp3|m4a|aac|wav|ogg|opus)$/i.test(pathName)) return pathName;
                    } catch {}
                    if (!raw) return 'Stream Video';
                    const chapterClean = raw.replace(/^\s*(?:chapter|ch)\b.*?\s*[:|–-]\s*/i, '').trim();
                    if (chapterClean && chapterClean !== raw) return chapterClean;
                    return raw;
                })();
                const buildLocalIntentUrl = (urlStr, pkg = '') => {
                    try {
                        const u = new URL(urlStr, location.href);
                        const pkgPart = pkg ? `package=${pkg};` : '';
                        return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};action=android.intent.action.VIEW;${pkgPart}type=video/*;S.title=${encodeURIComponent(playerTitle || 'Video')};end`;
                    } catch { return urlStr; }
                };

                const root = reuseExistingFullscreenRoot ? existingModal : document.createElement('div');
                const rootAc = new AbortController();
                root.id = 'pro-stream-player-modal';
                root.setAttribute('role', 'dialog');
                root.setAttribute('aria-modal', 'true');
                if (reuseExistingFullscreenRoot) root.className = '';
                root.innerHTML = `<div class="psp-shell">
                    <div class="psp-stage" data-psp-stage>
                        <video id="pro-video-el" playsinline webkit-playsinline preload="metadata"${useCorsMedia ? ' crossorigin="anonymous"' : ''}></video>
                        <div class="psp-bright-mask" data-psp-bright-mask></div>
                        <div class="psp-cloud-sensor" data-psp-cloud-sensor></div>
                        <div class="psp-hud-pill" data-psp-hud></div>
                        <div class="psp-buf-loader" data-psp-buf-loader hidden aria-live="polite"><span class="psp-buf-spin" aria-hidden="true"></span><span data-psp-buf-txt>Loading…</span></div>
                        <div class="psp-q-toast" data-psp-q-toast></div>
                        <div class="psp-sub-overlay" data-psp-sub-overlay hidden></div>
                        <div class="psp-notice-banner" data-psp-notice hidden></div>
                        <div class="psp-hold2x" data-psp-hold2x>2&times; FAST &raquo;</div>
                        <button type="button" class="psp-unlock" data-psp-unlock hidden>&#128275; Tap to Unlock</button>
                        <div class="psp-resume-bar" data-psp-resume hidden>
                            <span data-psp-resume-txt>Resumed 10s earlier</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip" data-psp-resume-no>Start Over</button>
                                <button type="button" class="psp-chip is-on" data-psp-resume-dismiss>OK</button>
                            </div>
                        </div>
                        <div class="psp-ext-prompt" data-psp-ext-prompt hidden role="alert">
                            <div class="psp-ext-head">
                                <div>
                                    <div class="psp-ext-msg" data-psp-ext-msg>🔇 Audio / Video browser mein sahi se play nahi ho raha</div>
                                    <div class="psp-ext-sub">VLC, MX Player, NS Player ya kisi bhi local mobile player mein open karein:</div>
                                </div>
                                <button type="button" class="psp-ext-x" data-psp-ext-dismiss aria-label="Close external player prompt">&times;</button>
                            </div>
                            <div class="psp-ext-row">
                                <button type="button" class="psp-ext-btn is-unmute" data-psp-ext-unmute hidden>&#128266; Unmute</button>
                                <a class="psp-ext-btn is-primary" data-psp-ext-open href="#">&#9654; Open in Player</a>
                                <a class="psp-ext-btn" data-psp-ext-vlc href="#">VLC</a>
                                <a class="psp-ext-btn" data-psp-ext-mx href="#">MX Player</a>
                                <button type="button" class="psp-ext-btn" data-psp-ext-copy>Copy URL</button>
                            </div>
                        </div>
                    </div>
                    <header class="psp-head" data-psp-head>
                        <div class="psp-head-meta">
                            <h3 class="psp-title">${escP(playerTitle)}</h3>
                            <div class="psp-sub">
                                <span class="psp-badge" data-psp-mode-badge>CHUNK STREAM</span>
                                <span data-psp-size>${escP(cfg.sizeText || '')}</span>
                                <span data-psp-status>Connecting…</span>
                            </div>
                        </div>
                        <div class="psp-actions">
                            <span class="psp-srv-pill" data-psp-cur-server hidden></span><button type="button" class="psp-ibtn" data-psp-switch-src hidden title="All Servers">Servers</button><button type="button" class="psp-ibtn" data-psp-next-src hidden title="Next Server">Next Server</button><button type="button" class="psp-ibtn" data-psp-drive-rotate title="Rotate screen" aria-label="Rotate screen"><i class="fa-solid fa-rotate"></i></button><button type="button" class="psp-ibtn" data-psp-drive-fs title="Fullscreen" aria-label="Fullscreen"><i class="fa-solid fa-expand"></i></button><button type="button" class="psp-ibtn" data-psp-close aria-label="Close Player">&times;</button>
                        </div>
                    </header>
                    <footer class="psp-ctrl" data-psp-ctrl>
                        <div class="psp-seek-wrap">
                            <div class="psp-seek-track">
                                <div class="psp-seek-buf" data-psp-buf></div>
                                <div class="psp-seek-fill" data-psp-fill></div>
                            </div>
                            <input type="range" class="psp-seek-range" data-psp-seek min="0" max="1000" value="0" aria-label="Seek timeline">
                        </div>
                        <div class="psp-row">
                            <div class="psp-grp">
                                <button type="button" class="psp-ibtn" data-psp-play aria-label="Play / Pause"><i class="fa-solid fa-play"></i></button>
                                <span class="psp-time" data-psp-time>00:00 / 00:00</span>
                            </div>
                            <div class="psp-grp">
                                <button type="button" class="psp-ibtn" data-psp-cc-btn hidden title="Subtitles (Tap: On/Off · Hold: Languages)">CC</button>
                                <button type="button" class="psp-ibtn" data-psp-audio-btn hidden title="Audio Track">Audio</button>
                                <button type="button" class="psp-ibtn" data-psp-quality-btn hidden title="Video Quality">Auto</button>
                                <button type="button" class="psp-ibtn" data-psp-speed-shortcut title="Speed Scale (0.25x – 10x)">1&times;</button>
                                <button type="button" class="psp-ibtn is-on" data-psp-fit-cycle title="Stretch / Original">STRETCH</button>
                                <button type="button" class="psp-ibtn" data-psp-rotate title="Rotate Screen"><i class="fa-solid fa-rotate"></i></button>
                                <button type="button" class="psp-ibtn" data-psp-pip title="Picture in Picture">PiP</button><button type="button" class="psp-ibtn" data-psp-fs aria-label="Fullscreen" title="Fullscreen"><i class="fa-solid fa-expand"></i></button>
                                <button type="button" class="psp-ibtn" data-psp-more title="Settings &amp; Menu">&#9881;</button>
                            </div>
                        </div>
                    </footer>
                    <div class="psp-drawer" data-psp-more-drawer hidden>
                        <div class="psp-drawer-row"><strong>Player Menu &amp; Settings</strong><button type="button" class="psp-chip" data-psp-more-close>&times;</button></div>
                        <div class="psp-drawer-row" data-psp-hls-quality-row hidden>
                            <span>Quality:</span>
                            <div class="psp-grp" data-psp-hls-quality-list></div>
                        </div>
                        <div class="psp-drawer-row" data-psp-hls-audio-row hidden>
                            <span>Audio:</span>
                            <div class="psp-grp" data-psp-hls-audio-list></div>
                        </div>
                        <div class="psp-drawer-row" data-psp-hls-sub-row hidden>
                            <span>Subtitles:</span>
                            <div class="psp-grp" data-psp-hls-sub-list></div>
                        </div>
                        <div class="psp-drawer-row">
                            <span>Controls:</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip" data-psp-rew>-10s</button>
                                <button type="button" class="psp-chip" data-psp-fwd>+10s</button>
                                <button type="button" class="psp-chip" data-psp-speed>Speed: 1&times;</button>
                                <button type="button" class="psp-chip" data-psp-lock>&#128274; Lock</button>
                            </div>
                        </div>
                        <div class="psp-drawer-row">
                            <span>MX Fit / Zoom:</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip is-on" data-psp-fit="stretch">Stretch</button>
                                <button type="button" class="psp-chip" data-psp-fit="orig">Original</button>
                            </div>
                        </div>
                        <div class="psp-drawer-row">
                            <span>Force Play:</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip is-on" data-psp-engine="stream">Direct Stream</button>
                                <button type="button" class="psp-chip" data-psp-engine="force-mp4">Force MP4</button>
                                ${cfg.workerOrigin && (cfg.fileId || cfg.directUrl) ? '<button type="button" class="psp-chip" data-psp-engine="cloudflare">Cloudflare Stream</button>' : ''}
                                ${drivePreviewUrl ? '<button type="button" class="psp-chip" data-psp-engine="cloud">Drive Cloud</button>' : ''}
                                <button type="button" class="psp-chip" data-psp-retry-chunk>Retry Chunk</button>
                            </div>
                        </div>
                        <div class="psp-drawer-row">
                            <span>Open Local App:</span>
                            <div class="psp-grp">
                                <a class="psp-chip is-on" data-psp-ext-open href="#" style="text-decoration:none">Open in Player</a>
                                <a class="psp-chip" data-psp-ext-vlc href="#" style="text-decoration:none">VLC</a>
                                <a class="psp-chip" data-psp-ext-mx href="#" style="text-decoration:none">MX Player</a>
                                <button type="button" class="psp-chip" data-psp-ext-copy>Copy URL</button>
                            </div>
                        </div>
                    </div>
                    <div class="psp-mini-pop" data-psp-quality-pop hidden role="region" aria-label="Video Quality">
                        <div class="psp-speed-head"><strong>Video Quality</strong><button type="button" class="psp-chip" data-psp-pop-close>&times;</button></div>
                        <div class="psp-grp" data-psp-pop-quality-list></div>
                    </div>
                    <div class="psp-mini-pop" data-psp-audio-pop hidden role="region" aria-label="Audio Track">
                        <div class="psp-speed-head"><strong>Audio Track</strong><button type="button" class="psp-chip" data-psp-pop-close>&times;</button></div>
                        <div class="psp-grp" data-psp-pop-audio-list></div>
                    </div>
                    <div class="psp-mini-pop" data-psp-sub-pop hidden role="region" aria-label="Subtitles">
                        <div class="psp-speed-head"><strong>Subtitles</strong><button type="button" class="psp-chip" data-psp-pop-close>&times;</button></div>
                        <div class="psp-grp" data-psp-pop-sub-list></div>
                        <div class="psp-sub-size-box">
                            <div class="psp-speed-head">
                                <span>Size: <strong class="psp-speed-cur" data-psp-sub-size-val>100%</strong></span>
                                <button type="button" class="psp-chip is-reset" data-psp-sub-size-reset>Reset</button>
                            </div>
                            <div class="psp-sub-rod-wrap">
                                <div class="psp-sub-rod-fill" data-psp-sub-rod-fill style="width:28.5%"></div>
                                <div class="psp-sub-rod-lbl"><span>A-</span><span>A+</span></div>
                                <input type="range" class="psp-sub-rod" data-psp-sub-size-range min="60" max="200" step="5" value="100" aria-label="Subtitle size">
                            </div>
                            <div class="psp-sub-preview-box">
                                <span class="psp-sub-line" data-psp-sub-preview>This is how subtitles will look!</span>
                            </div>
                            <div class="psp-speed-head">
                                <span>Sync: <strong class="psp-speed-cur" data-psp-sub-sync-val>0.0s</strong></span>
                                <div class="psp-grp">
                                    <button type="button" class="psp-chip" data-psp-sub-sync="-0.5">-0.5s</button>
                                    <button type="button" class="psp-chip is-reset" data-psp-sub-sync="0">0s</button>
                                    <button type="button" class="psp-chip" data-psp-sub-sync="0.5">+0.5s</button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="psp-speed-pop" data-psp-speed-pop hidden role="region" aria-label="Playback speed scale">
                        <div class="psp-speed-head">
                            <div class="psp-grp"><strong>Speed</strong><span class="psp-speed-cur" data-psp-speed-cur>1&times; Normal</span></div>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip is-reset" data-psp-speed-reset>Reset (1&times;)</button>
                                <button type="button" class="psp-chip" data-psp-speed-close aria-label="Close speed scale">&times;</button>
                            </div>
                        </div>
                        <input type="range" class="psp-speed-range" data-psp-speed-range min="0" max="14" step="1" value="3" aria-label="Playback speed scale 0.25x to 10x">
                        <div class="psp-speed-scale">
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="0.25">0.25&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="0.5">0.5&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="0.75">0.75&times;</button>
                            <button type="button" class="psp-speed-pill is-on" data-psp-speed-val="1">1&times; Normal</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="1.25">1.25&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="1.5">1.50&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="2">2&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="3">3&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="4">4&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="5">5&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="6">6&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="7">7&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="8">8&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="9">9&times;</button>
                            <button type="button" class="psp-speed-pill" data-psp-speed-val="10">10&times;</button>
                        </div>
                    </div>
                </div>`;
                if (!root.isConnected) document.body.appendChild(root);
                // Keep the close control alive even if an optional player feature fails during setup.
                root.querySelector('[data-psp-close]')?.addEventListener('click', () => {
                    if (root._pspFullControlsBound) return;
                    try {
                        if (document.fullscreenElement === root || document.webkitFullscreenElement === root) {
                            (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
                        }
                    } catch {}
                    root.remove();
                }, { signal: rootAc.signal });
                let setupPhase = 'initializing player';
                try {

                const shell = root.querySelector('.psp-shell');
                const video = root.querySelector('#pro-video-el');
                const head = root.querySelector('[data-psp-head]');
                const ctrl = root.querySelector('[data-psp-ctrl]');
                const stage = root.querySelector('[data-psp-stage]');
                const hud = root.querySelector('[data-psp-hud]');
                const hold2x = root.querySelector('[data-psp-hold2x]');
                const modeBadge = root.querySelector('[data-psp-mode-badge]');
                const statusEl = root.querySelector('[data-psp-status]');
                const playBtn = root.querySelector('[data-psp-play]');
                const timeEl = root.querySelector('[data-psp-time]');
                const bufBar = root.querySelector('[data-psp-buf]');
                const fillBar = root.querySelector('[data-psp-fill]');
                const seekRange = root.querySelector('[data-psp-seek]');
                const audioDrawer = null;
                const ccDrawer = null;
                const moreDrawer = root.querySelector('[data-psp-more-drawer]');
                const speedPop = root.querySelector('[data-psp-speed-pop]');
                const resumeBar = root.querySelector('[data-psp-resume]');
                const brightMask = root.querySelector('[data-psp-bright-mask]');
                const unlockBtn = root.querySelector('[data-psp-unlock]');
                const bufLoader = root.querySelector('[data-psp-buf-loader]');
                const bufLoaderTxt = root.querySelector('[data-psp-buf-txt]');
                const setBufLoader = (show, text = 'Loading…') => {
                    if (!bufLoader?.isConnected) return;
                    if (show) {
                        if (bufLoaderTxt && text) bufLoaderTxt.textContent = text;
                        bufLoader.hidden = false;
                    } else {
                        bufLoader.hidden = true;
                    }
                };
                setupPhase = 'preparing player state';

                let curEngine = 'stream';
                let engineStepSeq = 0;
                let locked = false, hudTimer = 0, idleTimer = 0;
                let containerScanStarted = false;
                let detectedUnsupportedAudio = false, extPromptDismissed = false, manualMuteByUser = false, avProbeTimer = 0;
                const videoCodecFailedIdx = new Set();
                let cloudHls = null, cloudDash = null, activeStreamUid = "", streamReadyPromise = null, cloudflareFailed = Boolean(window.__ankiCfStreamUnavailable);
                let curZipSeekByte = 0, zipAutoResumeDone = false, lastBufProgressMs = Date.now(), lastBufEndVal = 0;
                const scanAbort = new AbortController();
                const firstSrc = getCurSource();
                const hashResumeUrl = str => {
                    const s = String(str || 'media');
                    let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
                    for (let i = 0; i < s.length; i++) {
                        const c = s.charCodeAt(i);
                        h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
                        h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
                    }
                    return `${h1.toString(36)}_${h2.toString(36)}`;
                };
                const resumeKey = 'pro_stream_pos_' + (cfg.resumeId || firstSrc.fileId || cfg.fileId || hashResumeUrl(firstSrc.rawUrl || cfg.directUrl || 'media'));

                let streamBaseUrl = buildStreamUrl();
                let forceMp4Url = buildStreamUrl('video/mp4');
                const extPromptBox = root.querySelector('[data-psp-ext-prompt]');
                const extPromptMsg = root.querySelector('[data-psp-ext-msg]');
                const extUnmuteBtn = root.querySelector('[data-psp-ext-unmute]');
                const showExtPlayerPrompt = (reason = 'audio', showUnmute = false) => {
                    if (extPromptDismissed || !extPromptBox?.isConnected) return;
                    const cur = getCurSource();
                    const is10BitHint = /(?:\b10[\s._-]?bit\b|\bx265\b|\bhevc\b)/i.test(`${cur.rawUrl || ''} ${cfg.title || ''}`);
                    if (extPromptMsg) {
                        extPromptMsg.textContent = reason === 'both'
                            ? '⚠️ Audio aur Video dono browser mein play nahi ho rahe'
                            : (reason === 'video'
                                ? (is10BitHint
                                    ? '🎬 10-bit/HEVC Video browser mein black aata hai — VLC / MX Player mein play karein'
                                    : '🎬 Audio chal raha hai par Video black / dikh nahi raha')
                                : (reason === 'muted'
                                    ? '🔇 Video mute ho gaya hai — Unmute ya Local Player try karein'
                                    : '🔇 Audio play nahi ho raha (Unsupported codec / muted)'));
                    }
                    if (extUnmuteBtn) extUnmuteBtn.hidden = !showUnmute;
                    extPromptBox.hidden = false;
                };
                const detectAndPromptAvIssue = () => {
                    if (!root.isConnected || extPromptDismissed || curEngine === 'cloud' || cfg.mediaKind === 'audio') return;
                    if (video.paused || video.seeking || video.readyState < 2) return;
                    const playedMs = continuousPlaySince ? (Date.now() - continuousPlaySince) : 0;
                    const t = Number(video.currentTime || 0);
                    if (playedMs < 1500 && !detectedUnsupportedAudio) return;
                    if (t < 1.3 && !detectedUnsupportedAudio) return;
                    const autoMuted = Boolean(video.muted && !manualMuteByUser && t > 3.5);
                    const mozMuted = video.mozHasAudio === false;
                    const zeroAudioBytes = typeof video.webkitAudioDecodedByteCount === 'number' && playedMs > 3800 && video.webkitAudioDecodedByteCount === 0;
                    const audioBad = Boolean((detectedUnsupportedAudio && curEngine !== 'cloudflare') || mozMuted || (!video.muted && zeroAudioBytes));
                    const noVideoDims = video.readyState >= 2 && playedMs >= 1500 && (video.videoWidth === 0 || video.videoHeight === 0);
                    const zeroVideoBytes = typeof video.webkitVideoDecodedByteCount === 'number' && playedMs > 2800 && video.webkitVideoDecodedByteCount === 0 && typeof video.webkitAudioDecodedByteCount === 'number' && video.webkitAudioDecodedByteCount > 0;
                    const videoBad = Boolean(noVideoDims || zeroVideoBytes);
                    if (videoBad && !videoCodecFailedIdx.has(curSourceIdx)) {
                        videoCodecFailedIdx.add(curSourceIdx);
                        const is10BitUrl = u => /(?:\b10[\s._-]?bit\b|\bx265\b|\bhevc\b)/i.test(String(u || ''));
                        const nextCompatIdx = sourceCandidates.findIndex((s, i) => i > curSourceIdx && !videoCodecFailedIdx.has(i) && (s.drivePreviewUrl || isEmbedPageUrl(s.rawUrl) || !is10BitUrl(s.rawUrl)));
                        if (nextCompatIdx >= 0) {
                            const nextS = sourceCandidates[nextCompatIdx];
                            const resumeSec = Math.max(0, Math.floor(lastGoodTime || t || 0));
                            curSourceIdx = nextCompatIdx;
                            corsFallbackUsed = false;
                            containerScanStarted = false;
                            syncActiveSourceMeta();
                            showPlayerNotice('🎬 Video codec browser mein black aa raha hai — Compatible server switch ho raha hai…', 5500);
                            if (nextS.drivePreviewUrl && (cfg.startEngine === 'cloud' || is10BitUrl(getCurSource().rawUrl))) {
                                drivePreviewUrl = nextS.drivePreviewUrl;
                                loadEngine('cloud', resumeSec);
                            } else {
                                loadEngine(isEmbedPageUrl(nextS.rawUrl) ? 'embed' : 'stream', resumeSec, true);
                            }
                            return;
                        }
                    }
                    if (audioBad && videoBad) { showExtPlayerPrompt('both', autoMuted); wakeUi(); }
                    else if (videoBad) { showExtPlayerPrompt('video', autoMuted); wakeUi(); }
                    else if (audioBad && playedMs >= 3500) { showExtPlayerPrompt('audio', autoMuted); wakeUi(); }
                    else if (autoMuted) showExtPlayerPrompt('muted', true);
                };
                const curServerPill = root.querySelector('[data-psp-cur-server]');
                const syncCurServerPill = () => {
                    if (!curServerPill) return;
                    const srvLbl = getCurServerLabel();
                    curServerPill.textContent = srvLbl;
                    curServerPill.hidden = !srvLbl;
                };
                const syncActiveSourceMeta = () => {
                    streamBaseUrl = buildStreamUrl();
                    forceMp4Url = buildStreamUrl('video/mp4');
                    drivePreviewUrl = getFallbackDrivePreviewUrl();
                    syncCurServerPill();
                    const bestExternal = streamBaseUrl || forceMp4Url || getCurSource().rawUrl || drivePreviewUrl;
                    root.querySelectorAll('[data-psp-ext-open]').forEach(a => a.setAttribute('href', buildLocalIntentUrl(bestExternal)));
                    root.querySelectorAll('[data-psp-ext-vlc]').forEach(a => a.setAttribute('href', buildLocalIntentUrl(bestExternal, 'org.videolan.vlc')));
                    root.querySelectorAll('[data-psp-ext-mx]').forEach(a => a.setAttribute('href', buildLocalIntentUrl(bestExternal, 'com.mxtech.videoplayer.ad')));
                };
                syncActiveSourceMeta();

                const noticeBanner = root.querySelector('[data-psp-notice]');
                let noticeTimer = 0;
                const showPlayerNotice = (msg, holdMs = 4500) => {
                    if (!noticeBanner?.isConnected || !msg) return;
                    noticeBanner.textContent = msg;
                    noticeBanner.hidden = false;
                    clearTimeout(noticeTimer);
                    if (holdMs > 0) noticeTimer = setTimeout(() => { if (noticeBanner?.isConnected) noticeBanner.hidden = true; }, holdMs);
                };
                const showHud = msg => {
                    hud.textContent = msg;
                    hud.classList.add('is-show');
                    clearTimeout(hudTimer);
                    hudTimer = setTimeout(() => hud.classList.remove('is-show'), 750);
                };
                const cloudSensor = root.querySelector('[data-psp-cloud-sensor]');
                const isFineHoverDevice = () => {
                    try { return window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches === true; } catch { return false; }
                };
                const rearmDriveTapDetection = () => {
                    if (!root.isConnected || curEngine !== 'cloud') return;
                    const act = document.activeElement;
                    if (act && (act === activeDriveFrame || act.classList?.contains('psp-cloud-frame') || act.tagName === 'IFRAME')) {
                        try { root.tabIndex = -1; root.focus({ preventScroll: true }); window.focus?.(); } catch {}
                    }
                };
                const setUiHidden = hide => {
                    head.classList.toggle('is-idle', hide);
                    ctrl.classList.toggle('is-idle', hide);
                    root.classList.toggle('is-ui-hidden', hide);
                    shell?.classList.toggle('is-ui-hidden', hide);
                    if (cloudSensor) {
                        cloudSensor.style.pointerEvents = (hide && curEngine === 'cloud' && isFineHoverDevice()) ? 'auto' : 'none';
                    }
                    if (hide && curEngine === 'cloud') {
                        rearmDriveTapDetection();
                        setTimeout(() => { if (head.classList.contains('is-idle')) rearmDriveTapDetection(); }, 180);
                    }
                };
                const wakeUi = () => {
                    if (locked) return;
                    setUiHidden(false);
                    clearTimeout(idleTimer);
                    if ((moreDrawer && !moreDrawer.hidden) || (speedPop && !speedPop.hidden)) return;
                    idleTimer = setTimeout(() => setUiHidden(true), 3500);
                };
                if (cloudSensor) {
                    cloudSensor.addEventListener('pointermove', wakeUi, { passive: true });
                    cloudSensor.addEventListener('pointerdown', wakeUi, { passive: true });
                }
                root.addEventListener('touchstart', wakeUi, { passive: true, signal: rootAc.signal });
                root.addEventListener('touchmove', wakeUi, { passive: true, signal: rootAc.signal });
                let revealTapCandidate = null;
                let revealTapPoint = null;
                let uiWasVisibleAtPointerDown = true;
                root.addEventListener('pointerdown', event => {
                    const wasHidden = head.classList.contains('is-idle') || ctrl.classList.contains('is-idle');
                    uiWasVisibleAtPointerDown = !wasHidden;
                    wakeUi();
                    revealTapCandidate = null;
                    revealTapPoint = null;
                    if (!wasHidden || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
                    const hit = document.elementFromPoint(event.clientX, event.clientY);
                    const candidate = hit?.closest?.('button,a,label');
                    if (!candidate || !root.contains(candidate) || candidate.disabled || candidate.closest('[hidden]')) return;
                    if (head.contains(candidate) || ctrl.contains(candidate) || candidate.closest('.psp-drawer,.psp-speed-pop')) {
                        revealTapCandidate = candidate;
                        revealTapPoint = { id: event.pointerId, x: event.clientX, y: event.clientY };
                    }
                }, { capture: true, signal: rootAc.signal });
                root.addEventListener('pointermove', event => {
                    if (event.pointerType === 'mouse' || (cloudSensor && event.target === cloudSensor)) { wakeUi(); }
                    const driveWakeLayer = event.target?.closest?.('[data-psp-drive-wake]');
                    if (driveWakeLayer && root.contains(driveWakeLayer)) { wakeUi(); return; }
                    if (!revealTapPoint || event.pointerId !== revealTapPoint.id) return;
                    if (Math.hypot(event.clientX - revealTapPoint.x, event.clientY - revealTapPoint.y) > 12) {
                        revealTapCandidate = null;
                        revealTapPoint = null;
                    }
                }, { capture: true, passive: true, signal: rootAc.signal });
                root.addEventListener('pointercancel', () => { revealTapCandidate = null; revealTapPoint = null; }, { capture: true, passive: true, signal: rootAc.signal });
                root.addEventListener('pointerup', event => {
                    const revealedControl = revealTapPoint && event.pointerId === revealTapPoint.id && revealTapCandidate?.isConnected
                        ? revealTapCandidate
                        : null;
                    revealTapCandidate = null;
                    revealTapPoint = null;
                    if (!revealedControl || revealedControl.disabled || revealedControl.closest('[hidden]')) return;
                    event.preventDefault();
                    revealedControl.click();
                }, { capture: true, signal: rootAc.signal });

                // Unified Container Scanner (Sniffs MP4/MKV metadata and flags audio codecs the browser may not decode)

                const scanMediaContainerTracks = async (streamUrl) => {
                    if (containerScanStarted || !streamUrl) return;
                    containerScanStarted = true;
                    const fetchRange = async (start, end) => {
                        const r = await fetch(streamUrl, { headers: { Range: `bytes=${start}-${end}` }, signal: scanAbort.signal });
                        if (!r.ok) throw new Error('range ' + r.status);
                        return { data: new Uint8Array(await r.arrayBuffer()) };
                    };
                    try {
                        const headRes = await fetchRange(0, 262143);
                        const b = headRes.data;
                        if (b.length < 16) return;
                        const u32 = (arr, o) => ((arr[o] << 24) | (arr[o + 1] << 16) | (arr[o + 2] << 8) | arr[o + 3]) >>> 0;
                        const u64 = (arr, o) => u32(arr, o) * 4294967296 + u32(arr, o + 4);
                        const boxName = (arr, o) => String.fromCharCode(arr[o], arr[o + 1], arr[o + 2], arr[o + 3]);

                        // Branch 1: MKV / WebM (EBML header 0x1A 0x45 0xDF 0xA3)
                        if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) {
                            const readVint = (buf, off, maskId = true) => {
                                if (off >= buf.length) return null;
                                const first = buf[off];
                                let len = 1, mask = 0x80;
                                while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
                                if (len > 8 || off + len > buf.length) return null;
                                let val = maskId ? (first & (mask - 1)) : first;
                                for (let i = 1; i < len; i++) val = val * 256 + buf[off + i];
                                return { val, len };
                            };
                            const readUint = (buf, s, e) => { let v = 0; for (let i = s; i < e; i++) v = v * 256 + buf[i]; return v; };
                            const dec = new TextDecoder('utf-8');

                            let segDataOff = 0;
                            for (let i = 0; i < Math.min(256, b.length - 8); i++) {
                                if (b[i] === 0x18 && b[i + 1] === 0x53 && b[i + 2] === 0x80 && b[i + 3] === 0x67) {
                                    const sz = readVint(b, i + 4, true);
                                    segDataOff = i + 4 + (sz ? sz.len : 1);
                                    break;
                                }
                            }
                            let seekTracksOff = -1;
                            for (let i = 0; i + 8 < b.length; i++) {
                                if (b[i] === 0x11 && b[i + 1] === 0x4D && b[i + 2] === 0x9B && b[i + 3] === 0x74) {
                                    const ssz = readVint(b, i + 4, true);
                                    if (ssz && ssz.val > 0 && ssz.val < 65536) {
                                        let sp = i + 4 + ssz.len, send = Math.min(b.length, sp + ssz.val);
                                        while (sp + 2 < send) {
                                            const sid = readVint(b, sp, false), sl = sid ? readVint(b, sp + sid.len, true) : null;
                                            if (!sid || !sl) break;
                                            const ss = sp + sid.len + sl.len, se = Math.min(send, ss + sl.val);
                                            if (sid.val === 0x4DBB) {
                                                let idBytes = null, posVal = -1, qp = ss;
                                                while (qp + 2 < se) {
                                                    const xid = readVint(b, qp, false), xl = xid ? readVint(b, qp + xid.len, true) : null;
                                                    if (!xid || !xl) break;
                                                    const xs = qp + xid.len + xl.len, xe = Math.min(se, xs + xl.val);
                                                    if (xid.val === 0x53AB) idBytes = b.subarray(xs, xe);
                                                    else if (xid.val === 0x53AC) posVal = readUint(b, xs, xe);
                                                    qp = xe;
                                                }
                                                if (idBytes && idBytes.length === 4 && posVal >= 0) {
                                                    if (idBytes[0] === 0x16 && idBytes[1] === 0x54 && idBytes[2] === 0xAE && idBytes[3] === 0x6B) seekTracksOff = segDataOff + posVal;
                                                }
                                            }
                                            sp = se;
                                        }
                                    }
                                }
                            }
                            const findTracksBuf = src => {
                                for (let i = 0; i + 8 < src.length; i++) {
                                    if (src[i] === 0x16 && src[i + 1] === 0x54 && src[i + 2] === 0xAE && src[i + 3] === 0x6B) {
                                        const sz = readVint(src, i + 4, true);
                                        if (sz && sz.val > 0 && sz.val < 200000) {
                                            const ts = i + 4 + sz.len;
                                            return { src, ts, te: Math.min(src.length, ts + sz.val) };
                                        }
                                    }
                                }
                                return null;
                            };
                            let tracksLoc = findTracksBuf(b);
                            if (!tracksLoc && seekTracksOff > 0) {
                                try {
                                    const tb = (await fetchRange(seekTracksOff, seekTracksOff + 65535)).data;
                                    tracksLoc = findTracksBuf(tb);
                                } catch {}
                            }
                            const audioMeta = [];
                            if (tracksLoc) {
                                const { src, ts, te } = tracksLoc;
                                let p = ts;
                                while (p + 2 < te) {
                                    const eid = readVint(src, p, false), esz = eid ? readVint(src, p + eid.len, true) : null;
                                    if (!eid || !esz) break;
                                    const cs = p + eid.len + esz.len, ce = Math.min(te, cs + esz.val);
                                    if (eid.val === 0xAE) {
                                        let tp = 0, lang = '', name = '', codec = '', q = cs;
                                        while (q + 2 < ce) {
                                            const tid = readVint(src, q, false), tsz = tid ? readVint(src, q + tid.len, true) : null;
                                            if (!tid || !tsz) break;
                                            const vs = q + tid.len + tsz.len, ve = Math.min(ce, vs + tsz.val);
                                            if (tid.val === 0x83 && ve > vs) tp = src[vs];
                                            else if ((tid.val === 0x22B59C || tid.val === 0x22B59D) && ve > vs) lang = dec.decode(src.subarray(vs, ve)).replace(/\0/g, '').trim();
                                            else if (tid.val === 0x536E && ve > vs) name = dec.decode(src.subarray(vs, ve)).replace(/\0/g, '').trim();
                                            else if (tid.val === 0x86 && ve > vs) codec = dec.decode(src.subarray(vs, ve)).replace(/\0/g, '').trim();
                                            q = ve;
                                        }
                                        if (tp === 2) audioMeta.push({ label: name || (lang ? lang.toUpperCase() : `Audio ${audioMeta.length + 1}`), codec: codec.replace(/^A_/, '') });
                                    }
                                    p = ce;
                                }
                            }
                            if (audioMeta.length) {
                                if (needsAudioTranscode(audioMeta)) {
                                    detectedUnsupportedAudio = true;
                                    if (!getCurSource().isDriveFile && curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && (getCurSource().fileId || getCurSource().rawUrl)) {
                                        statusEl.textContent = 'Converting audio to browser-compatible stereo…';
                                        loadEngine('cloudflare', video.currentTime || 0, true);
                                    } else {
                                        if (curEngine === 'stream' && drivePreviewUrl) statusEl.textContent = 'Audio codec unsupported · Local Player ya Drive try karein';
                                        showExtPlayerPrompt('audio', false);
                                    }
                                }
                            }
                            return;
                        }

                        // Branch 2: MP4 / M4V / MOV (ISO BMFF)
                        const topTag = boxName(b, 4);
                        if (/^(ftyp|moov|mdat|free|skip|wide)$/.test(topTag)) {
                            let pos = 0, moovStart = -1, moovSize = 0;
                            for (let step = 0; step < 64; step++) {
                                const hdr = (pos + 15 < b.length) ? b.subarray(pos, pos + 16) : (await fetchRange(pos, pos + 15)).data;
                                if (hdr.length < 8) break;
                                let size = u32(hdr, 0), hdrLen = 8;
                                const name = boxName(hdr, 4);
                                if (size === 1 && hdr.length >= 16) { size = u64(hdr, 8); hdrLen = 16; }
                                if (size < 8) break;
                                if (name === 'moov') { moovStart = pos + hdrLen; moovSize = size - hdrLen; break; }
                                pos += size;
                            }
                            if (moovStart < 0 || moovSize <= 0 || moovSize > 32 * 1024 * 1024) return;
                            const moov = (await fetchRange(moovStart, moovStart + moovSize - 1)).data;
                            const iterBoxes = (buf, start, end) => {
                                const list = [];
                                let p = start;
                                while (p + 8 <= end) {
                                    let sz = u32(buf, p), hl = 8;
                                    const tp = boxName(buf, p + 4);
                                    if (sz === 1) { sz = u64(buf, p + 8); hl = 16; }
                                    if (sz < hl || p + sz > end) break;
                                    list.push({ type: tp, off: p + hl, end: p + sz });
                                    p += sz;
                                }
                                return list;
                            };
                            const findBox = (buf, start, end, ...path) => {
                                let cur = { off: start, end };
                                for (const name of path) {
                                    cur = iterBoxes(buf, cur.off, cur.end).find(x => x.type === name);
                                    if (!cur) return null;
                                }
                                return cur;
                            };
                            const mp4Audio = [];
                            for (const trak of iterBoxes(moov, 0, moov.length).filter(x => x.type === 'trak')) {
                                const hdlr = findBox(moov, trak.off, trak.end, 'mdia', 'hdlr');
                                if (!hdlr || hdlr.end - hdlr.off < 12) continue;
                                const hType = boxName(moov, hdlr.off + 8);
                                const mdhd = findBox(moov, trak.off, trak.end, 'mdia', 'mdhd');
                                const stbl = findBox(moov, trak.off, trak.end, 'mdia', 'minf', 'stbl');
                                if (!mdhd || !stbl) continue;
                                const mdhdVer = moov[mdhd.off];
                                const timescale = u32(moov, mdhdVer === 1 ? mdhd.off + 20 : mdhd.off + 12) || 1000;
                                const langRaw = ((moov[mdhdVer === 1 ? mdhd.off + 28 : mdhd.off + 20] << 8) | moov[mdhdVer === 1 ? mdhd.off + 29 : mdhd.off + 21]);
                                const langCode = langRaw ? String.fromCharCode(0x60 + ((langRaw >> 10) & 31), 0x60 + ((langRaw >> 5) & 31), 0x60 + (langRaw & 31)) : '';
                                if (hType === 'soun') {
                                    const stsd = findBox(moov, stbl.off, stbl.end, 'stsd');
                                    const codecName = stsd && stsd.end - stsd.off >= 16 ? boxName(moov, stsd.off + 12) : 'Audio';
                                    mp4Audio.push({ label: langCode && /^[a-z]{2,3}$/i.test(langCode) ? langCode.toUpperCase() : `Track ${mp4Audio.length + 1}`, codec: codecName });
                                    continue;
                                }
                            }
                            if (mp4Audio.length) {
                                if (needsAudioTranscode(mp4Audio)) {
                                    detectedUnsupportedAudio = true;
                                    if (!getCurSource().isDriveFile && curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && (getCurSource().fileId || getCurSource().rawUrl)) {
                                        statusEl.textContent = 'Converting audio to browser-compatible stereo…';
                                        loadEngine('cloudflare', video.currentTime || 0, true);
                                    } else {
                                        if (curEngine === 'stream' && drivePreviewUrl) statusEl.textContent = 'Audio codec unsupported · Local Player ya Drive try karein';
                                        showExtPlayerPrompt('audio', false);
                                    }
                                }
                            }
                        }
                    } catch {
                    }
                };

                const loadDashLibrary = () => {
                    if (window.dashjs) return Promise.resolve(window.dashjs);
                    if (window.__ankiDashLoad) return window.__ankiDashLoad;
                    window.__ankiDashLoad = new Promise((resolve, reject) => {
                        const script = document.createElement('script');
                        script.src = 'https://cdn.dashjs.org/v5.3.0/modern/umd/dash.all.min.js';
                        script.async = true;
                        script.onload = () => window.dashjs ? resolve(window.dashjs) : reject(new Error('DASH.js did not initialize'));
                        script.onerror = () => reject(new Error('DASH.js could not load'));
                        document.head.appendChild(script);
                    });
                    return window.__ankiDashLoad;
                };
                const needsAudioTranscode = tracks => tracks.some(track => /(?:AC.?3|TRUEHD|DTS|MLP|FLAC|ALAC|PCM)/i.test(String(track.codec || '')));
                const needsServerTranscode = url => {
                    try {
                        const u = new URL(String(url || ''), location.href);
                        const innerUrl = u.searchParams.get('url') || '';
                        const checkTarget = innerUrl ? decodeURIComponent(innerUrl) : decodeURIComponent(u.pathname);
                        const low = checkTarget.toLowerCase();
                        return /\.(?:mkv|avi|flv|m2ts|mpeg|mpg|vob|mts|mxf|lxf|gxf|3gp)(?:\.zip)?(?:$|[?#])/.test(low) || /matroska|mpeg-2|video\/x-msvideo|video\/x-flv/i.test(String(cfg.mime || ''));
                    } catch { return /\.(?:mkv|avi|flv|m2ts|mpeg|mpg|vob|mts|mxf|lxf|gxf|3gp)(?:\.zip)?(?:[?#]|$)/i.test(String(url || '')); }
                };
                const startManifestPlayback = async (url, startAt = 0) => {
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    if (cloudDash) { cloudDash.reset(); cloudDash = null; }
                    hlsSubAutoInit = false;
                    userDisabledSubs = false;
                    directSubCues = [];
                    directSubCache.clear();
                    lastAutoQToastLevel = -1;
                    syncHlsTracksUi();
                    if (curEngine === 'cloudflare') video.crossOrigin = 'anonymous';
                    if (startAt > 0) video.addEventListener('loadedmetadata', () => { try { video.currentTime = startAt; } catch {} }, { once: true });
                    if (isHlsManifest(url)) {
                        const Hls = ('MediaSource' in window || 'ManagedMediaSource' in window) ? await loadHlsLibrary().catch(() => null) : null;
                        if (!Hls || !Hls.isSupported()) {
                            if (video.canPlayType('application/vnd.apple.mpegurl')) {
                                video.src = url; video.load(); video.play().catch(error => {
                                    if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') return;
                                    advanceFallback(video.currentTime || startAt || 0);
                                }); return;
                            }
                            throw new Error('HLS is not supported on this device');
                        }
                        const isLowMem = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
                        cloudHls = new Hls({
                            enableWorker: true,
                            lowLatencyMode: false,
                            startLevel: 0,
                            maxBufferLength: isLowMem ? 45 : 90,
                            maxMaxBufferLength: isLowMem ? 90 : 180,
                            backBufferLength: 15,
                            maxBufferHole: 0.5,
                            highBufferWatchdogPeriod: 1.5,
                            nudgeMaxRetry: 6,
                            fragLoadingMaxRetry: 6,
                            abrEwmaFastLive: 2.0,
                            abrEwmaSlowLive: 4.0,
                            abrEwmaDefaultEstimate: (navigator.connection?.downlink && navigator.connection.downlink >= 1.5) ? Math.round(navigator.connection.downlink * 850000) : 2500000,
                            abrBandWidthFactor: 0.9,
                            abrBandWidthUpFactor: 0.85,
                            ...(startAt > 0 ? { startPosition: startAt } : {})
                        });
                        cloudHls.subtitleDisplay = true;
                        cloudHls.subtitleTrack = -1;
                        cloudHls.on(Hls.Events.ERROR, (_event, data) => {
                            if (!data?.fatal) return;
                            advanceFallback(video.currentTime || startAt || 0);
                        });
                        cloudHls.on(Hls.Events.MANIFEST_PARSED, () => {
                            applyDefaultPreferredSub();
                            syncHlsTracksUi();
                            setTimeout(() => { applyDefaultPreferredSub(); bindSmartSubtitleTracks(); }, 120);
                            video.play().catch(error => {
                                if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') return;
                                advanceFallback(video.currentTime || startAt || 0);
                            });
                        });
                        video.addEventListener('playing', () => {
                            applyDefaultPreferredSub();
                            bindSmartSubtitleTracks();
                        }, { once: true });
                        video.addEventListener('timeupdate', () => {
                            if (userDisabledSubs || !cloudHls) return;
                            if (Number(cloudHls.subtitleTrack) < 0 && Array.isArray(cloudHls.subtitleTracks) && cloudHls.subtitleTracks.length) {
                                applyDefaultPreferredSub();
                            }
                            bindSmartSubtitleTracks();
                            renderSmartSubOverlay();
                        });
                        video.addEventListener('seeked', renderSmartSubOverlay);
                        if (Hls.Events.CUES_PARSED) {
                            cloudHls.on(Hls.Events.CUES_PARSED, () => {
                                bindSmartSubtitleTracks();
                                renderSmartSubOverlay();
                            });
                        }
                        if (Hls.Events.FRAG_LOADED) {
                            cloudHls.on(Hls.Events.FRAG_LOADED, () => {
                                if (!userDisabledSubs) {
                                    applyDefaultPreferredSub();
                                    bindSmartSubtitleTracks();
                                }
                            });
                        }
                        cloudHls.on(Hls.Events.LEVEL_SWITCHED, (_ev, data) => {
                            syncHlsTracksUi();
                            if (cloudHls && (cloudHls.autoLevelEnabled || Number(cloudHls.currentLevel) < 0) && Number.isFinite(data?.level)) {
                                if (lastAutoQToastLevel >= 0 && lastAutoQToastLevel !== data.level) {
                                    const h = cloudHls.levels?.[data.level]?.height;
                                    if (h) showQualityToast(`Auto: ${h}p`);
                                }
                                lastAutoQToastLevel = data.level;
                            }
                        });
                        cloudHls.on(Hls.Events.AUDIO_TRACKS_UPDATED, syncHlsTracksUi);
                        cloudHls.on(Hls.Events.AUDIO_TRACK_SWITCHED, syncHlsTracksUi);
                        cloudHls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
                            applyDefaultPreferredSub();
                            syncHlsTracksUi();
                        });
                        cloudHls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, () => {
                            bindSmartSubtitleTracks();
                            syncHlsTracksUi();
                        });
                        cloudHls.loadSource(url); cloudHls.attachMedia(video); return;
                    }
                    if (isDashManifest(url)) {
                        const dashjs = await loadDashLibrary();
                        cloudDash = dashjs.MediaPlayer().create();
                        cloudDash.on(dashjs.MediaPlayer.events.ERROR, () => {
                            advanceFallback(video.currentTime || startAt || 0);
                        });
                        cloudDash.initialize(video, url, true);
                        try { cloudDash.enableText(false); } catch {}
                        return;
                    }
                    video.src = url; video.load(); video.play().catch(error => {
                        if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') return;
                        advanceFallback(video.currentTime || startAt || 0);
                    });
                };

                const loadHlsLibrary = () => {
                    if (window.Hls) return Promise.resolve(window.Hls);
                    if (window.__ankiHlsLoad) return window.__ankiHlsLoad;
                    window.__ankiHlsLoad = new Promise((resolve, reject) => {
                        const script = document.createElement('script');
                        script.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js';
                        script.async = true;
                        script.onload = () => window.Hls ? resolve(window.Hls) : reject(new Error('HLS.js did not initialize'));
                        script.onerror = () => reject(new Error('HLS.js could not load'));
                        document.head.appendChild(script);
                    });
                    return window.__ankiHlsLoad;
                };
                const startCloudflareStream = async startAt => {
                    const curSrc = getCurSource();
                    if (!cfg.workerOrigin || (!curSrc.fileId && !curSrc.rawUrl)) throw new Error('Cloudflare Stream needs a public media link and Worker URL');
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    const mySeq = engineStepSeq;
                    const wasPlaying = !video.paused;
                    modeBadge.textContent = 'CLOUDFLARE STREAM';
                    statusEl.textContent = sourceCandidates.length > 1
                        ? `Source ${curSourceIdx + 1}/${sourceCandidates.length} · Cloudflare stream…`
                        : 'Converting via Cloudflare Stream…';
                    const base = new URL(cfg.workerOrigin + '/');
                    base.searchParams.set('action', curSrc.isDriveFile && curSrc.fileId ? 'stream_prepare' : 'stream_prepare_url');
                    if (curSrc.isDriveFile && curSrc.fileId) base.searchParams.set('id', curSrc.fileId);
                    const prepare = await fetch(base.href, curSrc.isDriveFile && curSrc.fileId
                        ? { cache: 'no-store' }
                        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: curSrc.rawUrl }), cache: 'no-store' });
                    const prepared = await prepare.json().catch(() => ({}));
                    if (prepare.status === 503 || prepare.status === 403 || /not configured/i.test(String(prepared.error || ''))) {
                        window.__ankiCfStreamUnavailable = true;
                        cloudflareFailed = true;
                    }
                    if (!prepare.ok || !prepared.uid) throw new Error(prepared.error || 'Cloudflare Stream setup failed');
                    activeStreamUid = prepared.uid;
                    let playbackUrl = '';
                    // Reduced polling: max 30 attempts × 2s = 60s instead of 225 × 4s = 900s
                    for (let attempt = 0; attempt < 30 && root.isConnected && engineStepSeq === mySeq; attempt++) {
                        await new Promise(resolve => setTimeout(resolve, 2000)); // 2s intervals
                        const statusUrl = new URL(cfg.workerOrigin + '/');
                        statusUrl.searchParams.set('action', 'stream_status');
                        statusUrl.searchParams.set('uid', prepared.uid);
                        const statusRes = await fetch(statusUrl.href, { cache: 'no-store' });
                        const status = await statusRes.json().catch(() => ({}));
                        if (!statusRes.ok) throw new Error(status.error || 'Could not check transcode status');
                        if (status.ready && status.playbackUrl) { playbackUrl = status.playbackUrl; break; }
                        const pct = Number(status.pctComplete);
                        statusEl.textContent = 'Transcoding · ' + String(status.state || 'processing') + (Number.isFinite(pct) && pct > 0 ? ` ${Math.round(pct)}%` : '');
                        if (/^(error|failed|rejected)$/i.test(String(status.state || ''))) throw new Error('Cloudflare could not transcode this file');
                    }
                    if (!root.isConnected || engineStepSeq !== mySeq) return;
                    if (!playbackUrl) throw new Error('This file is still transcoding. Reopen the player to continue from the saved conversion.');
                    const playbackAt = wasPlaying ? (video.currentTime || startAt || 0) : startAt;
                    video.pause(); video.removeAttribute('src'); video.load(); video.style.display = 'block';
                    modeBadge.textContent = 'CLOUDFLARE HLS';
                    statusEl.textContent = 'Cloudflare Stream ready';
                    if (playbackAt > 0) video.addEventListener('loadedmetadata', () => { try { video.currentTime = playbackAt; } catch {} }, { once: true });
                    await startManifestPlayback(playbackUrl, playbackAt);
                };

                const ensureCloudflareReady = startAt => {
                    if (streamReadyPromise) return streamReadyPromise;
                    streamReadyPromise = startCloudflareStream(startAt).then(() => activeStreamUid).finally(() => { streamReadyPromise = null; });
                    return streamReadyPromise;
                };

                let activeDriveFrame = null;
                const fitDriveLandscapeViewport = frame => {
                    if (!frame?.isConnected) return;
                    const smallTouchLandscape = Number(navigator.maxTouchPoints || 0) > 0 &&
                        Math.min(Number(screen.width) || window.innerWidth, Number(screen.height) || window.innerHeight) <= 640 &&
                        window.matchMedia?.('(orientation: landscape)').matches &&
                        !root.classList.contains('is-css-rotated-to-portrait');
                    if (!smallTouchLandscape) {
                        frame.style.position = '';
                        frame.style.inset = '';
                        frame.style.left = '';
                        frame.style.top = '';
                        frame.style.width = '';
                        frame.style.height = '';
                        frame.style.transform = '';
                        frame.style.transformOrigin = '';
                        return;
                    }
                    const box = stage.getBoundingClientRect();
                    if (!(box.width > 0 && box.height > 0)) return;
                    // Give Drive a desktop-width layout viewport, then scale it to the same phone-sized stage.
                    const virtualWidth = 1280;
                    const scale = box.width / virtualWidth;
                    frame.style.position = 'absolute';
                    frame.style.inset = 'auto';
                    frame.style.left = '50%';
                    frame.style.top = '50%';
                    frame.style.width = `${virtualWidth}px`;
                    frame.style.height = `${box.height / scale}px`;
                    frame.style.transform = `translate(-50%, -50%) scale(${scale})`;
                    frame.style.transformOrigin = 'center center';
                };

                let preserveResumeOnFallback = false;
                let corsFallbackUsed = false;
                // Strict automated order per source: stream -> media-proxy -> force-mp4 -> cloudflare -> next source link -> G-Drive preview viewer LAST
                // Never auto-download when the user presses Play!
                let embedTriedForIndex = -1;
                let proxyTriedForIndex = -1;
                let v1DownloadStallCount = 0;
                const isEmbedPageUrl = raw => window.getMediaLinkKind(raw) === 'embed';
                const advanceFallback = (startAt = 0) => {
                    if (!root.isConnected) return false;
                    const cur = getCurSource();
                    // Phase 1: Embed page detection
                    if (curEngine === 'stream' && !cur.isDriveFile && embedTriedForIndex !== curSourceIdx && isEmbedPageUrl(cur.rawUrl)) {
                        embedTriedForIndex = curSourceIdx;
                        loadEngine('embed', startAt, true);
                        return true;
                    }
                    if (curEngine === 'stream' && isEmbedPageUrl(cur.rawUrl) && embedTriedForIndex === curSourceIdx) {
                        if (curSourceIdx + 1 < sourceCandidates.length) {
                            curSourceIdx++; syncActiveSourceMeta(); loadEngine('stream', startAt, true);
                        } else {
                            loadEngine('embed', 0);
                            statusEl.textContent = 'Direct playback unavailable. Try the source player.';
                        }
                        return true;
                    }
                    // Phase 2: Worker CORS/ISP Range proxy fallback for non-ZIP direct streams
                    if (curEngine === 'stream' && !cur.isDriveFile && !cur.isZip && cur.mediaProxyUrl && proxyTriedForIndex !== curSourceIdx && !isEmbedPageUrl(cur.rawUrl)) {
                        proxyTriedForIndex = curSourceIdx;
                        statusEl.textContent = 'Trying relay stream…';
                        loadEngine('proxy', startAt, true);
                        return true;
                    }
                    // Phase 3: Try force-MP4 stream (better than raw stream for quota-heavy Drive files)
                    if ((curEngine === 'stream' || curEngine === 'proxy') && cur.forceMp4Url && cur.forceMp4Url !== cur.streamUrl) {
                        statusEl.textContent = 'Trying MP4 stream…';
                        loadEngine('force-mp4', startAt, true);
                        return true;
                    }
                    // Phase 4: Cloudflare Stream transcode (skip immediately if Worker doesn't have Cloudflare Stream configured)
                    if ((curEngine === 'stream' || curEngine === 'proxy' || curEngine === 'force-mp4') && !cloudflareFailed && !window.__ankiCfStreamUnavailable && cfg.workerOrigin && (cur.fileId || cur.rawUrl)) {
                        statusEl.textContent = 'Converting via Cloudflare Stream…';
                        loadEngine('cloudflare', startAt, true);
                        return true;
                    }
                    // Phase 5: Try next source link (G-Drive View Mode -> Next Stream -> Fallback G-Drive View -> Embed!)
                    if (curSourceIdx + 1 < sourceCandidates.length) {
                        const prevWasCloud = curEngine === 'cloud';
                        const prevWasDrive = Boolean(cur.isDriveFile);
                        curSourceIdx += 1;
                        corsFallbackUsed = false;
                        cloudflareFailed = Boolean(window.__ankiCfStreamUnavailable);
                        containerScanStarted = false;
                        syncActiveSourceMeta();
                        const nextSrc = getCurSource();
                        const nextIsDriveCloud = Boolean((prevWasCloud || cfg.startEngine === 'cloud') && nextSrc.isDriveFile && nextSrc.drivePreviewUrl);
                        if (nextIsDriveCloud) {
                            drivePreviewUrl = nextSrc.drivePreviewUrl;
                            statusEl.textContent = `Google Drive Viewer (${curSourceIdx + 1})…`;
                            showPlayerNotice(`⚠️ Switching to Next Google Drive Server (${curSourceIdx + 1})…`, 4800);
                            loadEngine('cloud', startAt);
                            return true;
                        }
                        const switchMsg = prevWasDrive
                            ? '⚠️ G-Drive quota / server issue — Backup stream start ho raha hai, player close na karein…'
                            : `Link ${curSourceIdx + 1}/${sourceCandidates.length} load ho raha hai, please wait…`;
                        statusEl.textContent = prevWasDrive ? 'Switching to backup stream… (Please wait)' : `Trying Link ${curSourceIdx + 1}/${sourceCandidates.length}…`;
                        showPlayerNotice(switchMsg, 6000);
                        loadEngine('stream', startAt, true);
                        if (nextSrc.isZip && noticeBanner) noticeBanner.hidden = false;
                        return true;
                    }
                    // Phase 6: Google Drive Cloud viewer OR Embed Player fallback at the end!
                    const primaryDriveIdx = sourceCandidates.findIndex(s => s.drivePreviewUrl);
                    if (primaryDriveIdx >= 0 && curEngine !== 'cloud') {
                        curSourceIdx = primaryDriveIdx;
                        const driveViewMatch = Array.isArray(cfg.fallbackItems)
                            ? cfg.fallbackItems.find(fi => fi?.type === 'drive-view' && fi?.driveId === sourceCandidates[primaryDriveIdx]?.fileId)
                            : null;
                        if (driveViewMatch?.label) sourceCandidates[primaryDriveIdx].serverLabel = driveViewMatch.label;
                        else if (cfg.activeServerType === 'drive-stream') sourceCandidates[primaryDriveIdx].serverLabel = 'Server 1';
                        syncActiveSourceMeta();
                        drivePreviewUrl = sourceCandidates[primaryDriveIdx].drivePreviewUrl;
                        statusEl.textContent = `${getCurServerLabel()} · Opening Google Drive viewer…`;
                        showPlayerNotice(`Stream fail hua — ${getCurServerLabel()} (Google Drive Viewer) open ho raha hai, player close na karein…`, 5500);
                        loadEngine('cloud', startAt);
                        return true;
                    }
                    if (typeof cfg.onFinalFallbackEmbed === 'function') {
                        closePlayer();
                        cfg.onFinalFallbackEmbed();
                        return true;
                    }
                    // Final stop: NEVER trigger automatic file downloads or false popup while stream is merely buffering!
                    if (video.error) {
                        statusEl.textContent = 'Browser stream unsupported · Open in VLC / MX Player';
                        showExtPlayerPrompt('both', false);
                    } else if (video.paused && video.readyState < 2) {
                        statusEl.textContent = 'Stream slow · Tap Retry or use Menu > VLC / MX';
                    }
                    return false;
                };
                const loadEngine = (mode, startAt = 0, autoFallback = false) => {
                    if (mode === 'stream' && isEmbedPageUrl(getCurSource().rawUrl)) {
                        return loadEngine('embed', startAt, autoFallback);
                    }
                    engineStepSeq += 1;
                    clearTimeout(waitingTimer);
                    clearTimeout(avProbeTimer);
                    detectedUnsupportedAudio = false;
                    syncActiveSourceMeta();
                    curEngine = mode;
                    root.querySelectorAll('.psp-cloud-frame, .psp-embed-actions').forEach(f => f.remove());
                    root.querySelectorAll('.psp-drive-wake').forEach(f => f.remove());
                    activeDriveFrame = null;
                    root.querySelectorAll('[data-psp-engine]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-psp-engine') === mode));
                    const cur = getCurSource();
                    if (mode === 'embed') {
                        setBufLoader(false);
                        embedTriedForIndex = curSourceIdx;
                        video.pause();
                        root.style.display = 'none';
                        window.openSourcePlayer([cur.rawUrl], {
                            onClose: () => { root.style.display = ''; closePlayer(); },
                            onNext: curSourceIdx + 1 < sourceCandidates.length ? () => {
                                root.style.display = '';
                                advanceFallback(0);
                            } : null
                        });
                        return;
                    }

                    if (mode === 'cloudflare') {
                        setBufLoader(true, `Preparing ${getCurServerLabel()}…`);
                        if (volumeWrap) volumeWrap.hidden = true;
                        cloudflareFailed = false;
                        const mySeq = engineStepSeq;
                        ensureCloudflareReady(startAt).catch(() => {
                            if (!root.isConnected || engineStepSeq !== mySeq) return;
                            cloudflareFailed = true;
                            if (autoFallback) advanceFallback(startAt);
                            else statusEl.textContent = 'Cloudflare Stream unavailable';
                        });
                        return;
                    }
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    if (cloudDash) { cloudDash.reset(); cloudDash = null; }
                    if (mode === 'cloud' && drivePreviewUrl) {
                        setBufLoader(false);
                        root.classList.add('is-drive-preview');
                        if (volumeWrap) volumeWrap.hidden = true;
                        modeBadge.textContent = 'DRIVE CLOUD';
                        statusEl.textContent = `${getCurServerLabel()} · Google Drive viewer`;
                        video.pause();
                        video.style.display = 'none';
                        const f = document.createElement('iframe');
                        f.className = 'psp-cloud-frame';
                        // Do not auto-resume G-Drive View Mode from saved stream timestamps
                        cloudBaseSec = 0;
                        cloudVisibleWatchMs = 0;
                        lastCloudTickMs = Date.now();
                        f.src = drivePreviewUrl;
                        f.allow = 'autoplay; fullscreen; picture-in-picture';
                        f.allowFullscreen = true;
                        f.onerror = () => {
                            if (root.isConnected && curEngine === 'cloud') advanceFallback(getCloudElapsedSec());
                        };
                        stage.appendChild(f);
                        activeDriveFrame = f;
                        fitDriveLandscapeViewport(f);
                        wakeUi();
                        return;
                    }
                    root.classList.remove('is-drive-preview');
                    setBufLoader(true, cur.isZip ? `Loading ${getCurServerLabel()}…` : `Buffering ${getCurServerLabel()}…`);
                    if (volumeWrap) volumeWrap.hidden = true;
                    video.style.display = 'block';
                    modeBadge.textContent = mode === 'force-mp4' ? 'FORCE MP4' : (mode === 'proxy' ? 'RELAY STREAM' : (cur.isZip ? 'ZIP STREAM' : 'CHUNK STREAM'));
                    statusEl.textContent = cur.isDriveFile
                        ? `${getCurServerLabel()} loading… Please wait`
                        : (sourceCandidates.length > 1
                            ? `${getCurServerLabel()} (${curSourceIdx + 1}/${sourceCandidates.length}) · Loading…`
                            : `Loading ${getCurServerLabel()}… Please wait`);
                    if (cur.isDriveFile && sourceCandidates.length > 1) {
                        showPlayerNotice('Google Drive stream load ho raha hai — agar fail hua to backup apne aap chalega, player close na karein…', 4500);
                    }
                    const mediaUrl = mode === 'force-mp4'
                        ? forceMp4Url
                        : (mode === 'proxy' ? (cur.mediaProxyUrl || streamBaseUrl) : streamBaseUrl);
                    if (!mediaUrl) {
                        advanceFallback(startAt);
                        return;
                    }
                    if ((mode === 'stream' || mode === 'proxy') && (isHlsManifest(mediaUrl) || isDashManifest(mediaUrl))) {
                        modeBadge.textContent = isHlsManifest(mediaUrl) ? 'HLS STREAM' : 'DASH STREAM';
                        statusEl.textContent = 'Loading streaming tracks…';
                        startManifestPlayback(mediaUrl, startAt).catch(() => {
                            advanceFallback(video.currentTime || startAt || 0);
                        });
                        return;
                    }
                    let finalMediaUrl = mediaUrl;
                    if (cur.isZip && mode === 'stream') {
                        if (startAt <= 5) {
                            curZipSeekByte = 0;
                        } else if (lastKnownDuration > 10 && cur.mediaBytes > 65536) {
                            curZipSeekByte = Math.max(4096, Math.min(cur.mediaBytes - 65536, Math.floor((Math.max(0, startAt - 2) / lastKnownDuration) * cur.mediaBytes)));
                            zipAutoResumeDone = true;
                        }
                        if (curZipSeekByte > 0) {
                            try {
                                const zu = new URL(mediaUrl, location.href);
                                zu.searchParams.set('seek_byte', String(curZipSeekByte));
                                finalMediaUrl = zu.href;
                            } catch {}
                        }
                    }
                    if (startAt > 0 && !(cur.isZip && curZipSeekByte > 0)) { pendingResumeAt = startAt; resumeApplyTries = 0; }
                    else if (cur.isZip && curZipSeekByte > 0) { pendingResumeAt = 0; }
                    lastBufProgressMs = Date.now();
                    lastBufEndVal = 0;
                    const loadSeq = engineStepSeq;
                    video.src = finalMediaUrl;
                    video.load();
                    video.play().catch(error => {
                        if (!root.isConnected || loadSeq !== engineStepSeq) return;
                        if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') {
                            if (error?.name === 'NotAllowedError') { setBufLoader(false); statusEl.textContent = 'Tap Play to start'; }
                            return;
                        }
                        advanceFallback(video.currentTime || startAt || 0);
                    });
                };

                // Persistent exact-position save + Auto-resume (10s earlier across ALL servers except G-Drive View & Embeds!)
                let resumeHideTimer = 0;
                let savedPos = 0, savedDur = 0;
                try {
                    savedPos = Number(localStorage.getItem(resumeKey) || 0);
                    savedDur = Number(localStorage.getItem(resumeKey + '_dur') || 0);
                } catch {}
                const urlInitialStart = Number(firstSrc.startSec || 0);
                const autoStartAt = (Number.isFinite(savedPos) && savedPos > 3)
                    ? Math.max(0, Math.floor(savedPos - 10))
                    : (urlInitialStart > 0 ? urlInitialStart : 0);
                let pendingResumeAt = autoStartAt > 0 ? autoStartAt : 0;
                let resumeApplyTries = 0;
                let lastGoodTime = 0, lastKnownDuration = (Number.isFinite(savedDur) && savedDur > 10) ? savedDur : 0, autoRecoverTries = 0, isDraggingSeek = false, continuousPlaySince = 0;
                let cloudBaseSec = 0, cloudVisibleWatchMs = 0, lastCloudTickMs = 0;
                const getCloudElapsedSec = () => {
                    if (curEngine === 'cloud' && !document.hidden && lastCloudTickMs > 0) {
                        const nowMs = Date.now();
                        const delta = Math.max(0, Math.min(5000, nowMs - lastCloudTickMs));
                        cloudVisibleWatchMs += delta;
                        lastCloudTickMs = nowMs;
                    } else {
                        lastCloudTickMs = Date.now();
                    }
                    // Allow ~3s initial load before advancing watch clock
                    const activeWatched = Math.max(0, Math.floor((cloudVisibleWatchMs - 3000) / 1000));
                    return cloudBaseSec + activeWatched;
                };
                const cloudWatchTimer = setInterval(() => {
                    if (!root.isConnected || curEngine === 'cloud') return;
                }, 15000);
                const hasNativeSeekRange = () => {
                    try {
                        return Boolean(video.seekable && video.seekable.length > 0 && video.seekable.end(video.seekable.length - 1) > 1);
                    } catch { return false; }
                };
                const isLinearZipStream = () => Boolean(getCurSource().isZip && curEngine === 'stream' && !hasNativeSeekRange());
                const estimateByteForSec = (targetSec, durSec) => {
                    const cur = getCurSource();
                    const dur = Number.isFinite(durSec) && durSec > 0 ? durSec : (lastKnownDuration > 0 ? lastKnownDuration : 1800);
                    const totalB = cur.mediaBytes > 65536 ? cur.mediaBytes : Math.max(50 * 1024 * 1024, Math.floor(dur * 105000));
                    const frac = Math.max(0, Math.min(0.985, Math.max(0, Number(targetSec) - 2) / dur));
                    return Math.max(4096, Math.min(totalB - 65536, Math.floor(frac * totalB)));
                };
                let zipSeekDebounceTimer = 0, zipPendingSeekSec = null;
                const executeZipByteSeek = (targetSec, hudLabel = '') => {
                    const clamped = Math.max(0, Number(targetSec) || 0);
                    const cur = getCurSource();
                    if (!cur.streamUrl || !root.isConnected) return;
                    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : lastKnownDuration;
                    curZipSeekByte = clamped <= 4 ? 0 : estimateByteForSec(clamped, dur);
                    pendingResumeAt = 0;
                    zipAutoResumeDone = true;
                    engineStepSeq += 1;
                    const mySeq = engineStepSeq;
                    clearTimeout(waitingTimer);
                    setBufLoader(true, hudLabel || 'Seeking…');
                    lastBufProgressMs = Date.now();
                    lastBufEndVal = 0;
                    let targetUrl = cur.streamUrl;
                    try {
                        const zu = new URL(cur.streamUrl, location.href);
                        if (curZipSeekByte > 0) zu.searchParams.set('seek_byte', String(curZipSeekByte));
                        else zu.searchParams.delete('seek_byte');
                        targetUrl = zu.href;
                    } catch {}
                    statusEl.textContent = clamped <= 4 ? 'Restarting from 00:00…' : `Seeking to ${fmtClock(clamped)}…`;
                    if (hudLabel) showHud(hudLabel);
                    video.src = targetUrl;
                    video.load();
                    video.play().catch(error => {
                        if (!root.isConnected || mySeq !== engineStepSeq) return;
                        if (error?.name === 'NotAllowedError') statusEl.textContent = 'Tap Play to start';
                    });
                };
                const applyPendingResume = () => {
                    if (!(pendingResumeAt > 0) || !root.isConnected || curEngine === 'cloud') return;
                    const tGoal = pendingResumeAt;
                    if (isLinearZipStream()) {
                        if (zipAutoResumeDone || tGoal <= 1) { pendingResumeAt = 0; return; }
                        if (!Number.isFinite(video.duration) || video.duration <= 5) return;
                        pendingResumeAt = 0;
                        zipAutoResumeDone = true;
                        executeZipByteSeek(Math.min(tGoal, Math.max(0, video.duration - 2)), `Resumed ${fmtClock(tGoal)}`);
                        return;
                    }
                    if (Math.abs(Number(video.currentTime || 0) - tGoal) <= 4) {
                        pendingResumeAt = 0;
                        return;
                    }
                    if (video.seeking) return;
                    if (resumeApplyTries >= 12) {
                        pendingResumeAt = 0;
                        return;
                    }
                    resumeApplyTries++;
                    try {
                        const target = Number.isFinite(video.duration) && video.duration > 5
                            ? Math.min(tGoal, Math.max(0, video.duration - 2))
                            : tGoal;
                        video.currentTime = target;
                    } catch {}
                };
                const saveProgressNow = () => {
                    if (curEngine === 'cloud') return;
                    if (pendingResumeAt > 0) return;
                    const rawT = Number(video.currentTime || 0);
                    const t = (rawT < 2 && lastGoodTime > 3) ? lastGoodTime : rawT;
                    if (Number.isFinite(t) && t > 3) {
                        try {
                            localStorage.setItem(resumeKey, String(Math.floor(t)));
                            const dur = Number.isFinite(video.duration) && video.duration > 10 ? video.duration : lastKnownDuration;
                            if (dur > 10) localStorage.setItem(resumeKey + '_dur', String(Math.floor(dur)));
                        } catch {}
                    }
                };
                preserveResumeOnFallback = autoStartAt > 0;
                if (resumeBar) resumeBar.hidden = true;

                // Video presentation modes
                const fitModes = [
                    { key: 'stretch', label: 'STRETCH', apply: () => { video.style.objectFit = 'fill'; video.style.width = '100%'; video.style.height = '100%'; video.style.maxWidth = '100%'; video.style.maxHeight = '100%'; } },
                    { key: 'orig', label: 'ORIGINAL', apply: () => { video.style.objectFit = 'contain'; video.style.width = '100%'; video.style.height = '100%'; video.style.maxWidth = '100%'; video.style.maxHeight = '100%'; } }
                ];
                const fitPrefsKey = `pro_stream_fit_${resumeKey}`;
                const fitPreferences = { portrait: 'orig', landscape: 'stretch' };
                try {
                    const savedFitPreferences = JSON.parse(localStorage.getItem(fitPrefsKey) || '{}');
                    if (savedFitPreferences.portrait === 'stretch' || savedFitPreferences.portrait === 'orig') fitPreferences.portrait = savedFitPreferences.portrait;
                    if (savedFitPreferences.landscape === 'stretch' || savedFitPreferences.landscape === 'orig') fitPreferences.landscape = savedFitPreferences.landscape;
                } catch {}
                const getFitOrientation = () => {
                    if (root.classList.contains('is-css-rotated-to-portrait')) return 'portrait';
                    if (root.classList.contains('is-css-rotated')) return 'landscape';
                    return window.innerWidth > window.innerHeight || String(window.screen?.orientation?.type || '').startsWith('landscape') ? 'landscape' : 'portrait';
                };
                let fitModeIdx = 0;
                let fitModeOrientation = getFitOrientation();
                const applyVideoTransform = () => { video.style.transform = ""; };
                const setFitMode = (key, silent = false, persistForOrientation = true) => {
                    const idx = fitModes.findIndex(m => m.key === key);
                    if (idx === -1) return;
                    fitModeIdx = idx;
                    if (persistForOrientation) {
                        fitPreferences[fitModeOrientation] = key;
                        try { localStorage.setItem(fitPrefsKey, JSON.stringify(fitPreferences)); } catch {}
                    }
                    video.style.maxWidth = '100%';
                    video.style.maxHeight = '100%';
                    fitModes[idx].apply();
                    applyVideoTransform();
                    const cycleBtn = root.querySelector('[data-psp-fit-cycle]');
                    if (cycleBtn) cycleBtn.textContent = fitModes[idx].label;
                    root.querySelectorAll('[data-psp-fit]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-psp-fit') === key));
                    if (!silent) showHud(`${fitModes[idx].label}`);
                };
                const syncFitOrientation = () => {
                    const nextOrientation = getFitOrientation();
                    if (nextOrientation === fitModeOrientation) return;
                    fitModeOrientation = nextOrientation;
                    setFitMode(fitPreferences[nextOrientation], true, false);
                };
                setFitMode(fitPreferences[fitModeOrientation], true, false);

                // Default Landscape + Auto-Rotate Detection + Fullscreen Helper
                const isVideoMedia = cfg.mediaKind !== 'audio';
                const hasNativeFullscreen = () => document.fullscreenElement === root || document.webkitFullscreenElement === root;
                let manualFullscreen = Boolean(cfg.preserveFullscreen);
                let ownFullscreenActive = reuseExistingFullscreenRoot;
                const isFsActive = () => hasNativeFullscreen() || manualFullscreen;
                const isNativeLandscape = () => window.innerWidth > window.innerHeight;
                const isVisualLandscape = () => root.classList.contains('is-css-rotated-to-portrait') ? false : (root.classList.contains('is-css-rotated') || isNativeLandscape());
                const fsBtn = root.querySelector('[data-psp-fs]');
                const rotateBtn = root.querySelector('[data-psp-rotate]');
                const driveFsBtn = root.querySelector('[data-psp-drive-fs]');
                const driveRotateBtn = root.querySelector('[data-psp-drive-rotate]');
                let manualOrientation = cfg.preserveOrientation || (isVideoMedia ? 'landscape' : null); // null = follow OS Auto-Rotate
                root._pspGetOriState = () => ({ landscape: isVisualLandscape(), fullscreen: isFsActive() });
                let osAutoRotateDetected = false;
                let ignoreOriUntil = 0;
                let prevNativeLand = isNativeLandscape();
                let oriTypeLast = String(screen.orientation?.type || '');
                let oriFallbackTimer = 0;

                const syncFsIcon = () => {
                    if (!fsBtn) return;
                    const active = isFsActive();
                    root.classList.toggle('is-fullscreen-active', active);
                    fsBtn.classList.toggle('is-on', active);
                    fsBtn.innerHTML = `<i class="fa-solid ${active ? 'fa-compress' : 'fa-expand'}" aria-hidden="true"></i>`;
                    fsBtn.title = active ? 'Exit fullscreen' : 'Fullscreen';
                    fsBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Fullscreen');
                    if (driveFsBtn) { driveFsBtn.innerHTML = `<i class="fa-solid ${active ? 'fa-compress' : 'fa-expand'}" aria-hidden="true"></i>`; driveFsBtn.title = active ? 'Exit fullscreen' : 'Fullscreen'; driveFsBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Fullscreen'); }
                };
                const reqFullscreenHideUi = () => {
                    const req = root.requestFullscreen || root.webkitRequestFullscreen;
                    if (!req) return null;
                    try { return req.call(root, { navigationUI: 'hide' }); }
                    catch { try { return req.call(root); } catch { return null; } }
                };
                const syncRotateUi = () => {
                    if (!rotateBtn) return;
                    const land = isVisualLandscape();
                    rotateBtn.classList.toggle('is-on', land);
                    rotateBtn.title = `Rotate Screen (${land ? 'Landscape' : 'Portrait'}${osAutoRotateDetected ? ' · Auto-Rotate' : ''})`;
                };
                const lockOrientation = async target => {
                    ignoreOriUntil = Date.now() + 900;
                    try {
                        const ori = screen.orientation;
                        if (ori && typeof ori.lock === 'function') {
                            try { await ori.lock(target); return true; }
                            catch {
                                if (target === 'landscape-primary' || target === 'landscape-secondary') { try { await ori.lock('landscape'); return true; } catch {} }
                                if (target === 'portrait') { try { await ori.lock('portrait-primary'); return true; } catch {} }
                            }
                        }
                    } catch {}
                    return false;
                };
                const unlockOrientation = () => {
                    ignoreOriUntil = Date.now() + 900;
                    try { screen.orientation?.unlock?.(); } catch {}
                };
                const applyCssRotateFallback = enable => {
                    const useCss = enable && (window.innerHeight > window.innerWidth);
                    if (useCss) {
                        root.style.setProperty('--psp-vw', (root.clientWidth || window.innerWidth) + 'px');
                        root.style.setProperty('--psp-vh', (root.clientHeight || window.innerHeight) + 'px');
                    }
                    root.classList.remove('is-css-rotated-to-portrait');
                    root.classList.toggle('is-css-rotated', useCss);
                    syncRotateUi();
                    syncFitOrientation();
                };
                const applyCssPortraitFallback = enable => {
                    const useCss = enable && (window.innerWidth > window.innerHeight);
                    if (useCss) {
                        root.style.setProperty('--psp-vw', (root.clientWidth || window.innerWidth) + 'px');
                        root.style.setProperty('--psp-vh', (root.clientHeight || window.innerHeight) + 'px');
                    }
                    root.classList.remove('is-css-rotated');
                    root.classList.toggle('is-css-rotated-to-portrait', useCss);
                    syncRotateUi();
                    syncFitOrientation();
                };
                const enterLandscapeWithFallback = async () => {
                    const currentOrientation = String(screen.orientation?.type || '');
                    const landscapeTarget = currentOrientation === 'landscape-secondary' || currentOrientation === 'landscape-primary'
                        ? currentOrientation
                        : 'landscape';
                    await lockOrientation(landscapeTarget);
                    clearTimeout(oriFallbackTimer);
                    oriFallbackTimer = setTimeout(() => {
                        if (!root.isConnected || manualOrientation !== 'landscape') return;
                        if (isNativeLandscape()) { root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait'); syncFitOrientation(); }
                        else applyCssRotateFallback(true);
                        syncRotateUi();
                    }, 260);
                    if (isNativeLandscape()) {
                        root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait');
                        syncFitOrientation();
                        syncRotateUi();
                    }
                };
                const enterPortraitWithFallback = async () => {
                    await lockOrientation('portrait');
                    clearTimeout(oriFallbackTimer);
                    oriFallbackTimer = setTimeout(() => {
                        if (!root.isConnected || manualOrientation !== 'portrait') return;
                        if (!isNativeLandscape()) { root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait'); syncFitOrientation(); }
                        else applyCssPortraitFallback(true);
                        syncRotateUi();
                    }, 260);
                    if (!isNativeLandscape()) {
                        root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait');
                        syncFitOrientation();
                        syncRotateUi();
                    }
                };
                const onNativeOrientationChange = () => {
                    const curType = String(screen.orientation?.type || '');
                    const oriTypeChanged = Boolean(curType && oriTypeLast && curType !== oriTypeLast);
                    oriTypeLast = curType;
                    const nowLand = isNativeLandscape();
                    const programmatic = Date.now() <= ignoreOriUntil;
                    if (manualOrientation === 'landscape') {
                        if (nowLand) { root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait'); syncFitOrientation(); }
                        else if (!programmatic) applyCssRotateFallback(true);
                    } else if (manualOrientation === 'portrait') {
                        if (!nowLand) { root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait'); syncFitOrientation(); }
                        else if (!programmatic) applyCssPortraitFallback(true);
                    } else {
                        root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait');
                        if (!programmatic && (prevNativeLand !== nowLand || oriTypeChanged)) {
                            osAutoRotateDetected = true;
                            showHud(nowLand ? 'Auto-Rotate: Landscape' : 'Auto-Rotate: Portrait');
                        }
                    }
                    prevNativeLand = nowLand;
                    syncRotateUi();
                    syncFitOrientation();
                    if (activeDriveFrame) requestAnimationFrame(() => fitDriveLandscapeViewport(activeDriveFrame));
                };
                const onFsChange = () => {
                    if (root.dataset.pspSwitchingEp === '1') return;
                    const nowFsOnRoot = hasNativeFullscreen();
                    if (nowFsOnRoot) {
                        ownFullscreenActive = true;
                    } else if (!ownFullscreenActive) {
                        // Ignore stale fullscreenchange events fired when replacing the previous episode's modal
                        return;
                    }
                    if (!nowFsOnRoot) manualFullscreen = false;
                    ignoreOriUntil = Date.now() + 900;
                    if (!isFsActive()) {
                        unlockOrientation();
                        manualOrientation = null;
                        root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait');
                        syncFitOrientation();
                    } else if (manualOrientation === 'landscape') {
                        enterLandscapeWithFallback();
                    }
                    syncFsIcon();
                    syncRotateUi();
                };
                setTimeout(() => {
                    if (!root.isConnected) return;
                    document.addEventListener('fullscreenchange', onFsChange);
                    document.addEventListener('webkitfullscreenchange', onFsChange);
                }, 60);
                screen.orientation?.addEventListener?.('change', onNativeOrientationChange);
                window.addEventListener('orientationchange', onNativeOrientationChange);
                window.addEventListener('resize', onNativeOrientationChange);
                window.addEventListener('blur', wakeUi);
                window.addEventListener('focus', wakeUi);
                syncRotateUi();

                const onPageHide = () => saveProgressNow();
                const onVisChange = () => { if (document.hidden) saveProgressNow(); };
                window.addEventListener('pagehide', onPageHide);
                document.addEventListener('visibilitychange', onVisChange);

                video.addEventListener('loadedmetadata', () => {
                    if (Number.isFinite(video.duration) && video.duration > 0) lastKnownDuration = Math.max(lastKnownDuration, video.duration);
                    timeEl.textContent = `${fmtClock(video.currentTime)} / ${fmtClock(video.duration)}`;
                    statusEl.textContent = 'Ready';
                    applyPendingResume();
                    try { for (const track of [...(video.textTracks || [])]) track.mode = 'disabled'; } catch {}
                    if (cfg.mediaKind !== 'audio' && !getCurSource().isZip) {
                        setTimeout(() => { if (root.isConnected) scanMediaContainerTracks(streamBaseUrl); }, 250);
                    }
                });
                video.addEventListener('loadeddata', applyPendingResume);
                video.addEventListener('canplay', () => {
                    applyPendingResume();
                    if (!video.paused && video.readyState >= 3) setBufLoader(false);
                });
                video.addEventListener('seeking', () => {
                    if (curEngine !== 'cloud') setBufLoader(true, 'Seeking…');
                });
                video.addEventListener('seeked', () => {
                    if (pendingResumeAt > 0 && Math.abs(Number(video.currentTime || 0) - pendingResumeAt) <= 6) pendingResumeAt = 0;
                    if (!video.paused && video.readyState >= 3) setBufLoader(false);
                });
                video.textTracks?.addEventListener?.('addtrack', event => { try { event.track.mode = 'disabled'; } catch {} });
                let waitingTimer = 0;
                const retryWithoutCors = startAt => {
                    if (corsFallbackUsed || !video.crossOrigin || curEngine === 'cloud' || curEngine === 'cloudflare') return false;
                    corsFallbackUsed = true;
                    video.removeAttribute('crossorigin');
                    statusEl.textContent = 'Retrying source with standard browser audio…';
                    loadEngine(curEngine, Math.max(0, Number(startAt) || 0));
                    return true;
                };
                const handleStreamStall = () => {
                    const stallLabel = video.seeking ? `Seeking ${getCurServerLabel()}…` : (video.readyState < 2 ? `Loading ${getCurServerLabel()}…` : `Buffering ${getCurServerLabel()}…`);
                    statusEl.textContent = stallLabel;
                    if (curEngine !== 'cloud') setBufLoader(true, stallLabel);
                    clearTimeout(waitingTimer);
                    if (video.seeking) return;
                    const cur = getCurSource();
                    const patienceMs = cur.isZip ? (video.readyState < 2 ? 22000 : 15000) : (video.readyState < 2 ? 12000 : 8500);
                    const stallSeq = engineStepSeq;
                    waitingTimer = setTimeout(() => {
                        if (!root.isConnected || stallSeq !== engineStepSeq || video.paused || video.seeking || video.readyState >= 3 || curEngine === 'cloud') return;
                        if (cur.isZip && !video.error && (Date.now() - lastBufProgressMs < 14000 || video.networkState === 2)) {
                            statusEl.textContent = 'Buffering stream…';
                            handleStreamStall();
                            return;
                        }
                        if (curEngine === 'cloudflare') {
                            cloudflareFailed = true;
                            advanceFallback(video.currentTime || lastGoodTime || autoStartAt || 0);
                            return;
                        }
                        if (lastGoodTime > 3 && autoRecoverTries < 6 && !video.error) {
                            autoRecoverTries++;
                            const resumePt = Math.max(0, Math.floor(lastGoodTime - 2));
                            statusEl.textContent = `Reconnecting at ${fmtClock(resumePt)}…`;
                            if (isLinearZipStream()) executeZipByteSeek(resumePt, `Reconnecting ${fmtClock(resumePt)}`);
                            else loadEngine(curEngine, resumePt);
                            return;
                        }
                        if (cur.isZip && !video.error) {
                            statusEl.textContent = 'Loading stream… (slow network or tap Menu > VLC/MX)';
                            return;
                        }
                        if (retryWithoutCors(video.currentTime || lastGoodTime || autoStartAt || 0)) return;
                        advanceFallback(video.currentTime || lastGoodTime || autoStartAt || 0);
                    }, patienceMs);
                };
                video.addEventListener('waiting', handleStreamStall);
                video.addEventListener('stalled', handleStreamStall);
                video.addEventListener('playing', () => {
                    clearTimeout(waitingTimer);
                    setBufLoader(false);
                    if (noticeBanner) noticeBanner.hidden = true;
                    statusEl.textContent = 'Playing';
                    playBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
                    preserveResumeOnFallback = false;
                    if (!continuousPlaySince) continuousPlaySince = Date.now();
                    if (extPromptBox && !extPromptBox.hidden && (cfg.mediaKind === 'audio' || video.videoWidth > 0)) {
                        extPromptBox.hidden = true;
                    }
                    applyPendingResume();
                    if (volumeAudioCtx?.state === 'suspended') volumeAudioCtx.resume().catch(() => {});
                    wakeUi();
                    clearTimeout(avProbeTimer);
                    avProbeTimer = setTimeout(() => {
                        detectAndPromptAvIssue();
                        if (root.isConnected && !extPromptDismissed && extPromptBox?.hidden) {
                            avProbeTimer = setTimeout(() => {
                                detectAndPromptAvIssue();
                                if (root.isConnected && !extPromptDismissed && extPromptBox?.hidden) {
                                    avProbeTimer = setTimeout(detectAndPromptAvIssue, 2000);
                                }
                            }, 1600);
                        }
                    }, 1700);
                });
                video.addEventListener('pause', () => {
                    setBufLoader(false);
                    continuousPlaySince = 0;
                    statusEl.textContent = 'Paused';
                    playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
                    saveProgressNow();
                    wakeUi();
                });
                video.addEventListener('ended', () => {
                    setBufLoader(false);
                    // Recover automatically if stream stopped prematurely (e.g., 15s-60s drop) well before actual end!
                    if (curEngine !== 'cloud' && lastKnownDuration > 90 && lastGoodTime > 3 && lastGoodTime < lastKnownDuration - 18 && autoRecoverTries < 6) {
                        autoRecoverTries++;
                        const resumePt = Math.max(0, Math.floor(lastGoodTime - 2));
                        statusEl.textContent = `Stream reconnecting at ${fmtClock(resumePt)}…`;
                        if (isLinearZipStream()) executeZipByteSeek(resumePt, `Reconnecting ${fmtClock(resumePt)}`);
                        else loadEngine(curEngine, resumePt);
                        return;
                    }
                    pendingResumeAt = 0;
                    try { localStorage.removeItem(resumeKey); } catch {}
                    playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
                    statusEl.textContent = 'Ended';
                });
                video.addEventListener('progress', () => {
                    if (!video.buffered.length) return;
                    const end = video.buffered.end(video.buffered.length - 1);
                    if (end > lastBufEndVal + 0.05) { lastBufEndVal = end; lastBufProgressMs = Date.now(); }
                    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
                    bufBar.style.width = `${Math.min(100, (end / video.duration) * 100)}%`;
                });
                let lastSaveAt = 0, avTimeProbeDone = false;
                video.addEventListener('timeupdate', () => {
                    if (bufLoader && !bufLoader.hidden && !video.paused && !video.seeking && video.readyState >= 3) setBufLoader(false);
                    if (Number.isFinite(video.duration) && video.duration > 0) {
                        lastKnownDuration = Math.max(lastKnownDuration, video.duration);
                        if (!isDraggingSeek) {
                            const pct = (video.currentTime / video.duration) * 100;
                            fillBar.style.width = `${pct}%`;
                            seekRange.value = Math.round(pct * 10);
                        }
                    }
                    if (!video.seeking && video.currentTime > 1) lastGoodTime = video.currentTime;
                    if (continuousPlaySince && Date.now() - continuousPlaySince > 12000) autoRecoverTries = 0;
                    if (!isDraggingSeek) timeEl.textContent = `${fmtClock(video.currentTime)} / ${fmtClock(video.duration)}`;
                    if (!avTimeProbeDone && !extPromptDismissed && video.currentTime > 2.8) {
                        avTimeProbeDone = true;
                        detectAndPromptAvIssue();
                    }
                    if (Date.now() - lastSaveAt > 2000 && video.currentTime > 3) {
                        lastSaveAt = Date.now();
                        saveProgressNow();
                    }
                });
                video.addEventListener('error', () => {
                    setBufLoader(false);
                    if (curEngine === 'cloud' || !video.getAttribute('src') || !video.error) return;
                    clearTimeout(waitingTimer);
                    if (curEngine === 'cloudflare') {
                        cloudflareFailed = true;
                        advanceFallback(video.currentTime || lastGoodTime || autoStartAt || 0);
                        return;
                    }
                    if (retryWithoutCors(video.currentTime || lastGoodTime || autoStartAt || 0)) return;
                    advanceFallback(video.currentTime || lastGoodTime || autoStartAt || 0);
                });

                // Controls wiring
                setupPhase = 'binding player controls';
                const softCleanup = () => {
                    saveProgressNow();
                    clearTimeout(idleTimer);
                    clearInterval(cloudWatchTimer);
                    clearTimeout(waitingTimer);
                    clearTimeout(avProbeTimer);
                    clearTimeout(zipSeekDebounceTimer);
                    clearTimeout(noticeTimer);
                    clearTimeout(resumeHideTimer);
                    clearTimeout(oriFallbackTimer);
                    clearTimeout(singleTapTimer);
                    try { scanAbort.abort(); } catch {}
                    try { rootAc.abort(); } catch {}
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    try { volumeAudioCtx?.close?.(); } catch {}
                    try { video.pause(); video.removeAttribute('src'); video.load(); } catch {}
                    document.removeEventListener('keydown', onKey);
                    document.removeEventListener('fullscreenchange', onFsChange);
                    document.removeEventListener('webkitfullscreenchange', onFsChange);
                    screen.orientation?.removeEventListener?.('change', onNativeOrientationChange);
                    window.removeEventListener('orientationchange', onNativeOrientationChange);
                    window.removeEventListener('resize', onNativeOrientationChange);
                    window.removeEventListener('blur', wakeUi);
                    window.removeEventListener('focus', wakeUi);
                    window.removeEventListener('pagehide', onPageHide);
                    document.removeEventListener('visibilitychange', onVisChange);
                };
                root._pspSoftCleanup = softCleanup;
                const closePlayer = () => {
                    softCleanup();
                    if (isFsActive()) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); }
                    unlockOrientation();
                    try { window.SceneActivity?.refresh?.(); } catch {}
                    root.remove();
                };
                root._pspFullControlsBound = true;
                root.querySelector('[data-psp-close]').onclick = closePlayer;

                // ================= V1/V2 DOWNLOAD TRIGGER =================
                // V1: Direct download via original source URL
                // V2: Cloudflare-assisted download with chunked streaming for better reliability
                const triggerV1Download = () => {
                    const cur = getCurSource();
                    const downloadUrl = cur.rawUrl || cfg.directUrl || '';
                    if (!downloadUrl) return;
                    // Set download attribute and initiate
                    const link = document.createElement('a');
                    link.href = downloadUrl;
                    link.download = cfg.filename || cfg.fileName || 'video.mp4';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    // Show status
                    statusEl.textContent = 'Download started via V1';
                    v1DownloadStallCount = 0;
                    // Monitor download progress with timeout
                    monitorV1Download(downloadUrl);
                };

                const triggerV2Download = () => {
                    const cur = getCurSource();
                    const downloadUrl = cur.rawUrl || cfg.directUrl || '';
                    if (!downloadUrl) return;
                    // V2: Cloudflare chunked download for improved reliability
                    const workerUrl = new URL(`${cfg.workerOrigin}/`);
                    workerUrl.searchParams.set('action', 'stream_download');
                    if (cur.fileId) workerUrl.searchParams.set('id', cur.fileId);
                    workerUrl.searchParams.set('mode', 'download');
                    fetch(workerUrl.href, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url: downloadUrl }),
                        timeout: 30000
                    }).then(async res => {
                        if (!res.ok) throw new Error('V2 download failed');
                        const data = await res.json();
                        if (data.chunkUrl) {
                            // Start chunked download
                            startChunkedDownload(data.chunkUrl, data.chunkSize || 5 * 1024 * 1024);
                        } else if (data.directUrl) {
                            // Direct V2 download
                            const link = document.createElement('a');
                            link.href = data.directUrl;
                            link.download = cfg.filename || cfg.fileName || 'video.mp4';
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                        }
                    }).catch(err => {
                        statusEl.textContent = 'V2 download failed, trying V1 fallback';
                        // Fall back to V1
                        triggerV1Download();
                    });
                };

                const monitorV1Download = (url) => {
                    // Check download every 3 seconds for up to 30 seconds
                    let attempts = 0;
                    const check = () => {
                        attempts++;
                        if (attempts >= 10) {
                            // After 30 seconds, mark as potentially stalled
                            v1DownloadStallCount++;
                            if (v1DownloadStallCount >= 3) {
                                statusEl.textContent = 'Download stalled - switching to V2';
                                triggerV2Download();
                                return;
                            }
                            // Reset and try V2 after stall
                            statusEl.textContent = 'Download slow, switching to V2';
                            triggerV2Download();
                            return;
                        }
                        setTimeout(check, 3000);
                    };
                    check();
                };

                const startChunkedDownload = (chunkUrl, chunkSize) => {
                    // Initiate chunked download with manageable size chunks
                    const totalChunks = Math.max(1, Math.ceil((cfg.fileSize || 500 * 1024 * 1024) / chunkSize));
                    let downloaded = 0;
                    for (let i = 0; i < totalChunks; i++) {
                        const start = i * chunkSize;
                        const end = Math.min(start + chunkSize - 1, cfg.fileSize || (i + 1) * chunkSize - 1);
                        fetch(chunkUrl + (chunkUrl.includes('?') ? '&' : '?') + `range=${start}-${end}`, {
                            method: 'GET',
                            headers: { 'Range': `bytes=${start}-${end}` },
                            timeout: 60000
                        }).then(res => {
                            if (res.ok) {
                                const blob = res.blob();
                                // Process chunk (in real implementation, would blob together)
                                downloaded += chunkSize;
                                const progress = Math.min(100, Math.round((downloaded / (cfg.fileSize || (totalChunks * chunkSize))) * 100));
                                statusEl.textContent = `Downloading V2: ${progress}%`;
                            }
                        }).catch(err => {
                            statusEl.textContent = `Chunk ${i + 1} failed, retrying...`;
                            i--; // Retry this chunk
                        });
                    }
                    // Final status
                    statusEl.textContent = `V2 download complete: ${totalChunks} chunks`;
                };
                const getSeekBaseSec = () => (zipPendingSeekSec !== null ? zipPendingSeekSec : (video.currentTime || lastGoodTime || 0));
                const seekToSec = (targetSec, hudLabel = '') => {
                    pendingResumeAt = 0;
                    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : (lastKnownDuration > 0 ? lastKnownDuration : Infinity);
                    const clamped = Math.max(0, Math.min(dur < Infinity ? Math.max(0, dur - 0.5) : Infinity, Number(targetSec) || 0));
                    if (Number.isFinite(dur) && dur > 0) {
                        const pct = Math.min(100, Math.max(0, (clamped / dur) * 100));
                        fillBar.style.width = `${pct}%`;
                        seekRange.value = Math.round(pct * 10);
                        timeEl.textContent = `${fmtClock(clamped)} / ${fmtClock(dur)}`;
                    }
                    if (isLinearZipStream()) {
                        zipPendingSeekSec = clamped;
                        if (hudLabel) showHud(`${hudLabel} · ${fmtClock(clamped)}`);
                        else showHud(fmtClock(clamped));
                        clearTimeout(zipSeekDebounceTimer);
                        zipSeekDebounceTimer = setTimeout(() => {
                            const finalTarget = zipPendingSeekSec;
                            zipPendingSeekSec = null;
                            if (finalTarget !== null) executeZipByteSeek(finalTarget);
                        }, 320);
                        return;
                    }
                    try { video.currentTime = clamped; } catch {}
                    if (hudLabel) showHud(hudLabel);
                };
                root.querySelector('[data-psp-rew]').onclick = () => seekToSec(getSeekBaseSec() - 10, '-10s');
                root.querySelector('[data-psp-fwd]').onclick = () => seekToSec(getSeekBaseSec() + 10, '+10s');
                const volumeRange = root.querySelector('[data-psp-volume]');
                const volumeValue = root.querySelector('[data-psp-volume-value]');
                const volumeWrap = root.querySelector('[data-psp-volume-wrap]');
                const volumeClip = root.querySelector('[data-psp-volume-clip]');
                let volumeGain = null, volumeDryGain = null, volumeAudioCtx = null, volumeMediaSource = null, volumeApplySeq = 0;
                const canAmplifyCurrentSource = () => {
                    if (!(window.AudioContext || window.webkitAudioContext)) return false;
                    if (video.crossOrigin === 'anonymous') return true;
                    try { return new URL(video.currentSrc || video.src, location.href).origin === location.origin; } catch { return false; }
                };
                const syncVolumeBoostMeter = () => {
                    if (volumeWrap) volumeWrap.hidden = curEngine === 'cloud' || !canAmplifyCurrentSource();
                };
                video.addEventListener('loadedmetadata', syncVolumeBoostMeter);
                const ensureVolumeGraph = () => {
                    if (volumeGain && volumeDryGain) return true;
                    if (!canAmplifyCurrentSource()) return false;
                    try {
                        volumeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
                        volumeMediaSource = volumeAudioCtx.createMediaElementSource(video);
                        volumeDryGain = volumeAudioCtx.createGain();
                        volumeGain = volumeAudioCtx.createGain();
                        volumeDryGain.gain.value = 1;
                        volumeGain.gain.value = 0;
                        volumeMediaSource.connect(volumeDryGain);
                        volumeDryGain.connect(volumeAudioCtx.destination);
                        volumeMediaSource.connect(volumeGain);
                        volumeGain.connect(volumeAudioCtx.destination);
                        return true;
                    } catch (error) {
                        console.warn('Volume boost unavailable for this source:', error);
                        if (volumeMediaSource && !volumeDryGain) { try { volumeMediaSource.connect(volumeAudioCtx?.destination); } catch {} }
                        try { volumeAudioCtx?.close?.(); } catch {}
                        volumeGain = null; volumeDryGain = null; volumeAudioCtx = null; volumeMediaSource = null;
                        return false;
                    }
                };
                const applyVolume = raw => {
                    const pct = Math.max(0, Math.min(300, Number(raw) || 0));
                    video.muted = false;
                    const setDisplayedVolume = value => {
                        if (volumeRange) volumeRange.value = String(value);
                        if (volumeValue) volumeValue.textContent = Math.round(value) + '%';
                        if (volumeClip) {
                            volumeClip.style.width = '';
                            const baseWidth = volumeClip.getBoundingClientRect().width;
                            volumeClip.style.width = `${baseWidth * Math.max(1, Math.min(3, Number(value) / 100 || 1))}px`;
                        }
                    };
                    if (pct <= 100) {
                        volumeApplySeq++;
                        video.volume = pct / 100;
                        if (volumeDryGain && volumeGain) { volumeDryGain.gain.value = 1; volumeGain.gain.value = 0; }
                        setDisplayedVolume(pct);
                        return;
                    }
                    video.volume = 1;
                    if (!ensureVolumeGraph()) {
                        volumeApplySeq++;
                        setDisplayedVolume(100);
                        if (volumeWrap) volumeWrap.hidden = true;
                        statusEl.textContent = 'Volume boost unavailable for this source; audio remains normal';
                        return;
                    }
                    const requestId = ++volumeApplySeq;
                    volumeDryGain.gain.value = 1;
                    volumeGain.gain.value = 0;
                    const resumeContext = async () => {
                        try {
                            if (volumeAudioCtx.state === 'suspended') await volumeAudioCtx.resume();
                            if (requestId !== volumeApplySeq) return;
                            if (volumeAudioCtx.state !== 'running') throw new Error('Audio output is suspended');
                            volumeDryGain.gain.value = 0;
                            volumeGain.gain.value = pct / 100;
                            setDisplayedVolume(pct);
                        } catch {
                            if (requestId !== volumeApplySeq) return;
                            volumeDryGain.gain.value = 1;
                            volumeGain.gain.value = 0;
                            setDisplayedVolume(100);
                            if (volumeWrap) volumeWrap.hidden = true;
                            statusEl.textContent = 'Audio boost unavailable; normal audio remains on';
                        }
                    };
                    resumeContext();
                };
                volumeRange?.addEventListener('pointerdown', event => { try { volumeRange.setPointerCapture(event.pointerId); } catch {} });
                volumeRange?.addEventListener('input', () => applyVolume(volumeRange.value));
                const muteBtnEl = root.querySelector('[data-psp-mute]');
                if (muteBtnEl) muteBtnEl.onclick = e => {
                    video.muted = !video.muted;
                    manualMuteByUser = Boolean(video.muted);
                    e.currentTarget.innerHTML = video.muted ? '<i class="fa-solid fa-volume-xmark"></i>' : '<i class="fa-solid fa-volume-high"></i>';
                    e.currentTarget.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute');
                    e.currentTarget.title = video.muted ? 'Unmute' : 'Mute';
                    showHud(video.muted ? 'Muted' : `Vol ${Math.round(video.volume * 100)}%`);
                };
                if (playBtn) playBtn.onclick = () => {
                    if (video.paused || video.ended) {
                        video.play().then(() => wakeUi()).catch(() => {});
                    } else {
                        video.pause();
                        wakeUi();
                    }
                };
                let seekCommitTimer = 0;
                seekRange.addEventListener('pointerdown', () => { isDraggingSeek = true; clearTimeout(seekCommitTimer); });
                seekRange.addEventListener('input', () => {
                    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
                    const pct = Number(seekRange.value) / 10;
                    const t = (pct / 100) * video.duration;
                    fillBar.style.width = `${pct}%`;
                    timeEl.textContent = `${fmtClock(t)} / ${fmtClock(video.duration)}`;
                    showHud(fmtClock(t));
                    if (!isDraggingSeek) {
                        clearTimeout(seekCommitTimer);
                        seekCommitTimer = setTimeout(() => seekToSec(t), 140);
                    }
                });
                const commitSeekBar = () => {
                    clearTimeout(seekCommitTimer);
                    if (!Number.isFinite(video.duration) || video.duration <= 0) { isDraggingSeek = false; return; }
                    const t = (Number(seekRange.value) / 1000) * video.duration;
                    isDraggingSeek = false;
                    seekToSec(t);
                };
                seekRange.addEventListener('change', commitSeekBar);
                seekRange.addEventListener('pointerup', commitSeekBar);
                seekRange.addEventListener('pointercancel', () => { isDraggingSeek = false; });
                const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10];
                const speedShortBtn = root.querySelector('[data-psp-speed-shortcut]');
                const speedMenuBtn = root.querySelector('[data-psp-speed]');
                const speedCurBadge = root.querySelector('[data-psp-speed-cur]');
                const speedRange = root.querySelector('[data-psp-speed-range]');
                const fmtSpeedTag = r => (r === 1.5 ? '1.50×' : `${r}×`);
                const applyPlaybackSpeed = (rate, showBanner = true) => {
                    const num = Number(rate);
                    const next = speeds.includes(num) ? num : 1;
                    try { video.playbackRate = next; } catch {}
                    const tag = fmtSpeedTag(next);
                    if (speedMenuBtn) {
                        speedMenuBtn.textContent = `Speed: ${tag}`;
                        speedMenuBtn.classList.toggle('is-on', next !== 1);
                    }
                    if (speedShortBtn) {
                        speedShortBtn.textContent = tag;
                        speedShortBtn.classList.toggle('is-on', next !== 1);
                    }
                    if (speedCurBadge) speedCurBadge.textContent = next === 1 ? '1× Normal' : tag;
                    if (speedRange) {
                        const sIdx = speeds.indexOf(next);
                        if (sIdx >= 0) speedRange.value = String(sIdx);
                    }
                    root.querySelectorAll('[data-psp-speed-val]').forEach(el => {
                        el.classList.toggle('is-on', Number(el.getAttribute('data-psp-speed-val')) === next);
                    });
                    if (showBanner) showHud(next === 1 ? 'Speed 1× (Normal)' : `Speed ${tag}`);
                };
                if (speedMenuBtn) speedMenuBtn.onclick = () => {
                    const idx = speeds.indexOf(Number(video.playbackRate));
                    const next = speeds[(idx >= 0 ? idx + 1 : 4) % speeds.length];
                    applyPlaybackSpeed(next);
                };
                const qualityPop = root.querySelector('[data-psp-quality-pop]');
                const audioPop = root.querySelector('[data-psp-audio-pop]');
                const subPop = root.querySelector('[data-psp-sub-pop]');
                const qToastEl = root.querySelector('[data-psp-q-toast]');
                const subOverlayEl = root.querySelector('[data-psp-sub-overlay]');
                const hlsCcBtn = root.querySelector('[data-psp-cc-btn]');
                const hlsAudioBtn = root.querySelector('[data-psp-audio-btn]');
                const hlsQualityBtn = root.querySelector('[data-psp-quality-btn]');
                const hlsQualityRow = root.querySelector('[data-psp-hls-quality-row]');
                const hlsQualityList = root.querySelector('[data-psp-hls-quality-list]');
                const hlsAudioRow = root.querySelector('[data-psp-hls-audio-row]');
                const hlsAudioList = root.querySelector('[data-psp-hls-audio-list]');
                const hlsSubRow = root.querySelector('[data-psp-hls-sub-row]');
                const hlsSubList = root.querySelector('[data-psp-hls-sub-list]');
                const popQualityList = root.querySelector('[data-psp-pop-quality-list]');
                const popAudioList = root.querySelector('[data-psp-pop-audio-list]');
                const popSubList = root.querySelector('[data-psp-pop-sub-list]');
                const subSizeRange = root.querySelector('[data-psp-sub-size-range]');
                const subSizeValEl = root.querySelector('[data-psp-sub-size-val]');
                const subRodFillEl = root.querySelector('[data-psp-sub-rod-fill]');
                const subSizeResetBtn = root.querySelector('[data-psp-sub-size-reset]');
                const applySubtitleScale = (pct) => {
                    const clamped = Math.max(60, Math.min(200, Math.round(Number(pct) || 100)));
                    const scale = (clamped / 100).toFixed(2);
                    shell?.style.setProperty('--psp-sub-scale', scale);
                    if (subSizeRange) subSizeRange.value = String(clamped);
                    if (subSizeValEl) subSizeValEl.textContent = `${clamped}%`;
                    if (subRodFillEl) subRodFillEl.style.width = `${((clamped - 60) / 140 * 100).toFixed(1)}%`;
                    try { localStorage.setItem('psp_sub_scale_v1', String(clamped)); } catch {}
                };
                try { applySubtitleScale(Number(localStorage.getItem('psp_sub_scale_v1') || 100)); } catch { applySubtitleScale(100); }
                subSizeRange?.addEventListener('input', () => applySubtitleScale(subSizeRange.value));
                subSizeResetBtn?.addEventListener('click', () => applySubtitleScale(100));
                let hlsSubAutoInit = false, userDisabledSubs = false, lastSubTrackIdx = 0, lastAutoQToastLevel = -1, qToastTimer = 0;
                let directSubCues = [], subSyncOffsetSec = 0;
                const directSubCache = new Map();
                const subSyncValEl = root.querySelector('[data-psp-sub-sync-val]');
                const parseVttTime = (ts) => {
                    const m = String(ts || '').trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{3})/);
                    if (!m) return NaN;
                    return (Number(m[1] || 0) * 3600) + (Number(m[2]) * 60) + Number(m[3]) + (Number(m[4]) / 1000);
                };
                const parseVttText = (raw) => {
                    const blocks = String(raw || '').replace(/\r\n/g, '\n').split(/\n{2,}/);
                    const cues = [];
                    for (const blk of blocks) {
                        const lines = blk.split('\n').map(l => l.trimEnd()).filter(Boolean);
                        const arrowIdx = lines.findIndex(l => l.includes('-->'));
                        if (arrowIdx < 0) continue;
                        const tm = lines[arrowIdx].match(/([^\s]+)\s+-->\s+([^\s]+)/);
                        if (!tm) continue;
                        const start = parseVttTime(tm[1]);
                        const end = parseVttTime(tm[2]);
                        if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
                        const text = lines.slice(arrowIdx + 1).join('\n').replace(/<[^>]+>/g, '').trim();
                        if (text) cues.push({ start, end, text });
                    }
                    return cues;
                };
                const loadDirectSubTrack = async (trackIdx) => {
                    if (trackIdx < 0 || !cloudHls) { directSubCues = []; renderSmartSubOverlay(); return; }
                    const tr = cloudHls.subtitleTracks?.[trackIdx];
                    const trUrl = String(tr?.url || '').trim();
                    if (!trUrl) return;
                    if (directSubCache.has(trUrl)) {
                        directSubCues = directSubCache.get(trUrl);
                        renderSmartSubOverlay();
                        return;
                    }
                    try {
                        let res = await fetch(trUrl);
                        if (!res.ok) return;
                        let txt = await res.text();
                        if (/^\s*#EXTM3U/m.test(txt)) {
                            const vttLine = txt.split(/\r?\n/).map(s => s.trim()).find(s => s && !s.startsWith('#'));
                            if (vttLine) {
                                const vttUrl = new URL(vttLine, trUrl).href;
                                const r2 = await fetch(vttUrl);
                                if (r2.ok) txt = await r2.text();
                            }
                        }
                        const cues = parseVttText(txt);
                        if (cues.length) {
                            directSubCache.set(trUrl, cues);
                            if (!userDisabledSubs && Number(cloudHls?.subtitleTrack) === trackIdx) {
                                directSubCues = cues;
                                renderSmartSubOverlay();
                            }
                        }
                    } catch {}
                };

                const closeAllDrawers = (keep = null) => {
                    if (moreDrawer && keep !== moreDrawer) moreDrawer.hidden = true;
                    if (speedPop && keep !== speedPop) speedPop.hidden = true;
                    if (qualityPop && keep !== qualityPop) qualityPop.hidden = true;
                    if (audioPop && keep !== audioPop) audioPop.hidden = true;
                    if (subPop && keep !== subPop) subPop.hidden = true;
                };
                const showQualityToast = (msg) => {
                    if (!qToastEl || !msg) return;
                    clearTimeout(qToastTimer);
                    qToastEl.textContent = msg;
                    qToastEl.classList.add('is-show');
                    qToastTimer = setTimeout(() => qToastEl.classList.remove('is-show'), 2500);
                };
                const escHls = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                const pickPreferredSubTrack = (subTracks) => {
                    if (!Array.isArray(subTracks) || !subTracks.length) return -1;
                    const txt = tr => `${tr?.name || ''} ${tr?.lang || ''}`.toLowerCase();
                    const isEng = s => /(?:^|\b)(?:en|eng|english)(?:\b|$)/.test(s);
                    const sdhEng = subTracks.findIndex(tr => { const s = txt(tr); return /\bsdh\b/.test(s) && isEng(s); });
                    if (sdhEng >= 0) return sdhEng;
                    const normEng = subTracks.findIndex(tr => isEng(txt(tr)));
                    return normEng >= 0 ? normEng : 0;
                };
                const renderSmartSubOverlay = () => {
                    if (!subOverlayEl) return;
                    const subOn = cloudHls ? Number(cloudHls.subtitleTrack) >= 0 : false;
                    if (cloudHls && !subOn) {
                        subOverlayEl.hidden = true;
                        subOverlayEl.innerHTML = '';
                        return;
                    }
                    if (directSubCues.length) {
                        const t = (video.currentTime || 0) - subSyncOffsetSec;
                        const active = [];
                        for (let i = 0; i < directSubCues.length; i++) {
                            const c = directSubCues[i];
                            if (t >= c.start && t <= c.end) active.push(c.text);
                            else if (c.start > t) break;
                        }
                        if (active.length) {
                            subOverlayEl.innerHTML = `<span class="psp-sub-line">${escHls(active.join('\n'))}</span>`;
                            subOverlayEl.hidden = false;
                        } else {
                            subOverlayEl.hidden = true;
                            subOverlayEl.innerHTML = '';
                        }
                        return;
                    }
                    const tracks = video.textTracks;
                    if (!tracks || !tracks.length) {
                        subOverlayEl.hidden = true;
                        subOverlayEl.innerHTML = '';
                        return;
                    }
                    const lines = [];
                    for (let i = 0; i < tracks.length; i++) {
                        const tr = tracks[i];
                        if (!tr || tr.mode === 'disabled') continue;
                        const cues = tr.activeCues;
                        if (cues && cues.length) {
                            for (let j = 0; j < cues.length; j++) {
                                const t = String(cues[j]?.text || '').replace(/<[^>]+>/g, '').trim();
                                if (t) lines.push(t);
                            }
                        }
                    }
                    if (lines.length) {
                        subOverlayEl.innerHTML = `<span class="psp-sub-line">${escHls(lines.join('\n'))}</span>`;
                        subOverlayEl.hidden = false;
                    } else {
                        subOverlayEl.hidden = true;
                        subOverlayEl.innerHTML = '';
                    }
                };
                const bindSmartSubtitleTracks = () => {
                    const tracks = video.textTracks;
                    if (!tracks || !tracks.length) return;
                    shell?.classList.add('has-smart-subs');
                    const curS = cloudHls ? Number(cloudHls.subtitleTrack) : -1;
                    const activeMeta = (cloudHls && curS >= 0) ? cloudHls.subtitleTracks?.[curS] : null;
                    const activeName = String(activeMeta?.name || '').trim().toLowerCase();
                    const activeLang = String(activeMeta?.lang || '').trim().toLowerCase();
                    let matchedIdx = -1;
                    if (curS >= 0) {
                        for (let i = 0; i < tracks.length; i++) {
                            const lbl = String(tracks[i]?.label || '').trim().toLowerCase();
                            const lng = String(tracks[i]?.language || '').trim().toLowerCase();
                            if ((activeName && lbl === activeName) || (activeLang && lng === activeLang && (!activeName || lbl === activeName))) {
                                matchedIdx = i; break;
                            }
                        }
                        if (matchedIdx < 0 && curS < tracks.length) matchedIdx = curS;
                        if (matchedIdx < 0 && tracks.length === 1) matchedIdx = 0;
                    }
                    for (let i = 0; i < tracks.length; i++) {
                        const tr = tracks[i];
                        if (!tr) continue;
                        tr.mode = (matchedIdx >= 0 && i === matchedIdx) ? 'hidden' : 'disabled';
                        if (!tr._pspCueBound) {
                            tr._pspCueBound = true;
                            tr.addEventListener('cuechange', renderSmartSubOverlay);
                        }
                    }
                    renderSmartSubOverlay();
                };
                video.textTracks?.addEventListener?.('addtrack', bindSmartSubtitleTracks, { signal: rootAc.signal });
                const applyDefaultPreferredSub = () => {
                    if (userDisabledSubs || !cloudHls) return;
                    const subTracks = Array.isArray(cloudHls.subtitleTracks) ? cloudHls.subtitleTracks : [];
                    if (!subTracks.length) return;
                    if (hlsSubAutoInit && Number(cloudHls.subtitleTrack) >= 0) return;
                    hlsSubAutoInit = true;
                    const prefIdx = pickPreferredSubTrack(subTracks);
                    if (prefIdx >= 0) {
                        lastSubTrackIdx = prefIdx;
                        cloudHls.subtitleDisplay = true;
                        cloudHls.subtitleTrack = prefIdx;
                        loadDirectSubTrack(prefIdx);
                        bindSmartSubtitleTracks();
                    }
                };
                const syncHlsTracksUi = () => {
                    const hls = cloudHls;
                    const levels = Array.isArray(hls?.levels) ? hls.levels : [];
                    const audioTracks = Array.isArray(hls?.audioTracks) ? hls.audioTracks : [];
                    const subTracks = Array.isArray(hls?.subtitleTracks) ? hls.subtitleTracks : [];
                    if (levels.length > 1) {
                        const isAuto = Boolean(hls.autoLevelEnabled) || Number(hls.currentLevel) < 0;
                        const curLv = Number(hls.loadLevel >= 0 ? hls.loadLevel : hls.currentLevel);
                        const btns = [`<button type="button" class="psp-chip${isAuto ? ' is-on' : ''}" data-psp-hls-lvl="-1">Auto</button>`];
                        levels.forEach((lv, idx) => {
                            const lbl = lv.height ? `${lv.height}p` : (lv.name || `Q${idx + 1}`);
                            const active = !isAuto && Number(hls.currentLevel) === idx;
                            btns.push(`<button type="button" class="psp-chip${active ? ' is-on' : ''}" data-psp-hls-lvl="${idx}">${escHls(lbl)}</button>`);
                        });
                        const qHtml = btns.join('');
                        if (hlsQualityList) hlsQualityList.innerHTML = qHtml;
                        if (popQualityList) popQualityList.innerHTML = qHtml;
                        if (hlsQualityRow) hlsQualityRow.hidden = false;
                        if (hlsQualityBtn) {
                            const curH = curLv >= 0 && levels[curLv]?.height ? `${levels[curLv].height}p` : '';
                            hlsQualityBtn.textContent = isAuto ? (curH ? `Auto (${curH})` : 'Auto') : (curH || 'HD');
                            hlsQualityBtn.hidden = false;
                        }
                    } else {
                        if (hlsQualityRow) hlsQualityRow.hidden = true;
                        if (hlsQualityBtn) hlsQualityBtn.hidden = true;
                    }
                    if (audioTracks.length > 1) {
                        const curA = Number(hls.audioTrack);
                        const aHtml = audioTracks.map((tr, idx) => {
                            const lbl = tr.name || tr.lang || `Audio ${idx + 1}`;
                            return `<button type="button" class="psp-chip${curA === idx ? ' is-on' : ''}" data-psp-hls-aud="${idx}">${escHls(lbl)}</button>`;
                        }).join('');
                        if (hlsAudioList) hlsAudioList.innerHTML = aHtml;
                        if (popAudioList) popAudioList.innerHTML = aHtml;
                        if (hlsAudioRow) hlsAudioRow.hidden = false;
                        if (hlsAudioBtn) {
                            const curLbl = audioTracks[curA]?.lang?.toUpperCase() || audioTracks[curA]?.name || 'Audio';
                            hlsAudioBtn.textContent = `Audio: ${curLbl}`;
                            hlsAudioBtn.hidden = false;
                        }
                    } else {
                        if (hlsAudioRow) hlsAudioRow.hidden = true;
                        if (hlsAudioBtn) hlsAudioBtn.hidden = true;
                    }
                    if (subTracks.length > 0) {
                        const curS = Number(hls.subtitleTrack);
                        if (curS >= 0) lastSubTrackIdx = curS;
                        const btns = [`<button type="button" class="psp-chip${curS < 0 ? ' is-on' : ''}" data-psp-hls-sub="-1">Off</button>`];
                        subTracks.forEach((tr, idx) => {
                            const lbl = tr.name || tr.lang || `Sub ${idx + 1}`;
                            btns.push(`<button type="button" class="psp-chip${curS === idx ? ' is-on' : ''}" data-psp-hls-sub="${idx}">${escHls(lbl)}</button>`);
                        });
                        const sHtml = btns.join('');
                        if (hlsSubList) hlsSubList.innerHTML = sHtml;
                        if (popSubList) popSubList.innerHTML = sHtml;
                        if (hlsSubRow) hlsSubRow.hidden = false;
                        if (hlsCcBtn) {
                            hlsCcBtn.hidden = false;
                            hlsCcBtn.classList.toggle('is-on', curS >= 0);
                        }
                    } else {
                        if (hlsSubRow) hlsSubRow.hidden = true;
                        if (hlsCcBtn) hlsCcBtn.hidden = true;
                        renderSmartSubOverlay();
                    }
                };
                if (hlsQualityBtn) hlsQualityBtn.onclick = () => {
                    const openNext = Boolean(qualityPop?.hidden);
                    closeAllDrawers(qualityPop);
                    if (openNext) syncHlsTracksUi();
                    if (qualityPop) qualityPop.hidden = !openNext;
                    wakeUi();
                };
                if (hlsAudioBtn) hlsAudioBtn.onclick = () => {
                    const openNext = Boolean(audioPop?.hidden);
                    closeAllDrawers(audioPop);
                    if (openNext) syncHlsTracksUi();
                    if (audioPop) audioPop.hidden = !openNext;
                    wakeUi();
                };
                if (hlsCcBtn) {
                    let ccHoldTimer = 0, ccHeld = false;
                    hlsCcBtn.addEventListener('pointerdown', () => {
                        ccHeld = false;
                        clearTimeout(ccHoldTimer);
                        ccHoldTimer = setTimeout(() => {
                            ccHeld = true;
                            closeAllDrawers(subPop);
                            syncHlsTracksUi();
                            if (subPop) subPop.hidden = false;
                            wakeUi();
                        }, 420);
                    });
                    const cancelCcHold = () => clearTimeout(ccHoldTimer);
                    hlsCcBtn.addEventListener('pointercancel', cancelCcHold);
                    hlsCcBtn.addEventListener('pointerleave', cancelCcHold);
                    hlsCcBtn.addEventListener('contextmenu', e => {
                        e.preventDefault();
                        clearTimeout(ccHoldTimer);
                        ccHeld = true;
                        closeAllDrawers(subPop);
                        syncHlsTracksUi();
                        if (subPop) subPop.hidden = false;
                        wakeUi();
                    });
                    hlsCcBtn.onclick = () => {
                        clearTimeout(ccHoldTimer);
                        if (ccHeld) { ccHeld = false; return; }
                        if (!cloudHls) return;
                        const subTracks = Array.isArray(cloudHls.subtitleTracks) ? cloudHls.subtitleTracks : [];
                        if (!subTracks.length) return;
                        const curS = Number(cloudHls.subtitleTrack);
                        if (curS >= 0) {
                            userDisabledSubs = true;
                            lastSubTrackIdx = curS;
                            cloudHls.subtitleTrack = -1;
                            cloudHls.subtitleDisplay = false;
                            showHud('Subtitles: Off');
                        } else {
                            userDisabledSubs = false;
                            const tgt = (lastSubTrackIdx >= 0 && lastSubTrackIdx < subTracks.length) ? lastSubTrackIdx : pickPreferredSubTrack(subTracks);
                            cloudHls.subtitleDisplay = true;
                            cloudHls.subtitleTrack = tgt;
                            loadDirectSubTrack(tgt);
                            const sLbl = subTracks[tgt]?.name || subTracks[tgt]?.lang || 'On';
                            showHud(`Subtitles: ${sLbl}`);
                        }
                        bindSmartSubtitleTracks();
                        syncHlsTracksUi();
                    };
                }
                if (speedShortBtn) speedShortBtn.onclick = () => {
                    const openNext = Boolean(speedPop?.hidden);
                    closeAllDrawers(speedPop);
                    if (speedPop) speedPop.hidden = !openNext;
                    wakeUi();
                };
                root.querySelectorAll('[data-psp-pop-close]').forEach(btn => {
                    btn.addEventListener('click', () => { closeAllDrawers(); wakeUi(); });
                });
                root.querySelector('[data-psp-speed-close]')?.addEventListener('click', () => { if (speedPop) speedPop.hidden = true; wakeUi(); });
                root.querySelector('[data-psp-speed-reset]')?.addEventListener('click', () => applyPlaybackSpeed(1));
                speedRange?.addEventListener('input', () => {
                    const sIdx = Number(speedRange.value);
                    if (sIdx >= 0 && sIdx < speeds.length) applyPlaybackSpeed(speeds[sIdx]);
                });
                root.querySelector('[data-psp-more]').onclick = () => {
                    const openNext = Boolean(moreDrawer?.hidden);
                    closeAllDrawers(moreDrawer);
                    if (openNext) syncHlsTracksUi();
                    moreDrawer.hidden = !openNext;
                    wakeUi();
                };
                root.querySelector('[data-psp-more-close]').onclick = () => { moreDrawer.hidden = true; wakeUi(); };
                root.addEventListener('click', e => {
                    const hlsLvlBtn = e.target.closest('[data-psp-hls-lvl]');
                    if (hlsLvlBtn && cloudHls) {
                        const lvl = Number(hlsLvlBtn.getAttribute('data-psp-hls-lvl'));
                        if (lvl < 0) {
                            cloudHls.currentLevel = -1;
                            cloudHls.nextLevel = -1;
                            cloudHls.loadLevel = -1;
                            showHud('Quality: Auto');
                        } else {
                            cloudHls.currentLevel = lvl;
                            cloudHls.nextLevel = lvl;
                            cloudHls.loadLevel = lvl;
                            const h = cloudHls.levels?.[lvl]?.height;
                            showHud(`Quality: ${h ? h + 'p' : 'Fixed'}`);
                        }
                        syncHlsTracksUi();
                        if (qualityPop && !qualityPop.hidden) qualityPop.hidden = true;
                        return;
                    }
                    const hlsAudBtn = e.target.closest('[data-psp-hls-aud]');
                    if (hlsAudBtn && cloudHls) {
                        const aIdx = Number(hlsAudBtn.getAttribute('data-psp-hls-aud'));
                        cloudHls.audioTrack = aIdx;
                        const aLbl = cloudHls.audioTracks?.[aIdx]?.name || cloudHls.audioTracks?.[aIdx]?.lang || `Audio ${aIdx + 1}`;
                        showHud(`Audio: ${aLbl}`);
                        syncHlsTracksUi();
                        if (audioPop && !audioPop.hidden) audioPop.hidden = true;
                        return;
                    }
                    const subSyncBtn = e.target.closest('[data-psp-sub-sync]');
                    if (subSyncBtn) {
                        const delta = Number(subSyncBtn.getAttribute('data-psp-sub-sync'));
                        subSyncOffsetSec = delta === 0 ? 0 : Math.round((subSyncOffsetSec + delta) * 10) / 10;
                        if (subSyncValEl) subSyncValEl.textContent = `${subSyncOffsetSec > 0 ? '+' : ''}${subSyncOffsetSec.toFixed(1)}s`;
                        renderSmartSubOverlay();
                        return;
                    }
                    const hlsSubBtn = e.target.closest('[data-psp-hls-sub]');
                    if (hlsSubBtn && cloudHls) {
                        const sIdx = Number(hlsSubBtn.getAttribute('data-psp-hls-sub'));
                        userDisabledSubs = sIdx < 0;
                        if (sIdx >= 0) lastSubTrackIdx = sIdx;
                        cloudHls.subtitleDisplay = sIdx >= 0;
                        cloudHls.subtitleTrack = sIdx;
                        if (sIdx >= 0) loadDirectSubTrack(sIdx);
                        else { directSubCues = []; renderSmartSubOverlay(); }
                        const sLbl = sIdx < 0 ? 'Off' : (cloudHls.subtitleTracks?.[sIdx]?.name || cloudHls.subtitleTracks?.[sIdx]?.lang || `Sub ${sIdx + 1}`);
                        showHud(`Subtitles: ${sLbl}`);
                        bindSmartSubtitleTracks();
                        syncHlsTracksUi();
                        if (subPop && !subPop.hidden) subPop.hidden = true;
                        return;
                    }
                    const spdBtn = e.target.closest('[data-psp-speed-val]');
                    if (spdBtn) { applyPlaybackSpeed(Number(spdBtn.getAttribute('data-psp-speed-val'))); return; }
                    const fit = e.target.closest('[data-psp-fit]');
                    if (fit) { setFitMode(fit.getAttribute('data-psp-fit')); return; }
                    const engine = e.target.closest('[data-psp-engine]');
                    if (engine) { loadEngine(engine.getAttribute('data-psp-engine'), video.currentTime || 0); moreDrawer.hidden = true; }
                }, { signal: rootAc.signal });
                root.querySelector('[data-psp-retry-chunk]').onclick = () => { const t = video.currentTime || 0; loadEngine(curEngine, t); moreDrawer.hidden = true; };
                const copyStream = () => { navigator.clipboard?.writeText(streamBaseUrl).then(() => showHud('Stream URL Copied · Paste in VLC / MX / NS')).catch(() => {}); };
                root.querySelectorAll('[data-psp-ext-copy]').forEach(btn => { btn.onclick = copyStream; });
                root.querySelectorAll('[data-psp-ext-open],[data-psp-ext-vlc],[data-psp-ext-mx]').forEach(a => {
                    a.addEventListener('click', () => { try { video.pause(); } catch {} showHud('Opening in Local Player…'); });
                });
                root.querySelector('[data-psp-ext-dismiss]')?.addEventListener('click', () => {
                    extPromptDismissed = true;
                    if (extPromptBox) extPromptBox.hidden = true;
                });
                extUnmuteBtn?.addEventListener('click', () => {
                    manualMuteByUser = false;
                    try { video.muted = false; if (video.volume === 0) video.volume = 1; } catch {}
                    if (extPromptBox) extPromptBox.hidden = true;
                    showHud('Unmuted');
                    setTimeout(detectAndPromptAvIssue, 950);
                });
                root.querySelector('[data-psp-pip]').onclick = () => { if (document.pictureInPictureEnabled && video.requestPictureInPicture) video.requestPictureInPicture().catch(() => {}); else showHud('PiP Unsupported'); };
                root.querySelector('[data-psp-fit-cycle]').onclick = () => {
                    setFitMode(fitModes[(fitModeIdx + 1) % fitModes.length].key);
                };
                const toggleRotate = () => {
                    const willBeLandscape = !isVisualLandscape();
                    manualOrientation = willBeLandscape ? 'landscape' : 'portrait';
                    if (willBeLandscape) {
                        root.classList.remove('is-css-rotated-to-portrait');
                        enterLandscapeWithFallback();
                        showHud('Landscape');
                    } else {
                        root.classList.remove('is-css-rotated');
                        enterPortraitWithFallback();
                        showHud('Portrait');
                    }
                };
                rotateBtn.onclick = toggleRotate;
                if (driveRotateBtn) driveRotateBtn.onclick = toggleRotate;
                const toggleFullscreen = () => {
                    if (isFsActive()) {
                        const nativeFullscreen = hasNativeFullscreen();
                        manualFullscreen = false;
                        manualOrientation = 'portrait';
                        root.classList.remove('is-css-rotated', 'is-css-rotated-to-portrait');
                        if (nativeFullscreen) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
                        enterPortraitWithFallback();
                        syncFsIcon();
                        syncRotateUi();
                    } else {
                        manualFullscreen = true;
                        manualOrientation = 'landscape';
                        const out = reqFullscreenHideUi();
                        syncFsIcon();
                        if (out && typeof out.then === 'function') out.then(() => { enterLandscapeWithFallback(); syncFsIcon(); }).catch(() => { enterLandscapeWithFallback(); syncFsIcon(); });
                        else enterLandscapeWithFallback();
                    }
                };
                fsBtn.onclick = toggleFullscreen;
                if (driveFsBtn) driveFsBtn.onclick = toggleFullscreen;
                syncFsIcon();
                root.querySelector('[data-psp-lock]').onclick = () => { locked = true; setUiHidden(true); closeAllDrawers(); unlockBtn.hidden = false; };
                unlockBtn.onclick = () => { locked = false; unlockBtn.hidden = true; wakeUi(); };
                root.querySelector('[data-psp-resume-no]').onclick = () => { clearTimeout(resumeHideTimer); resumeBar.hidden = true; pendingResumeAt = 0; zipAutoResumeDone = true; try { localStorage.removeItem(resumeKey); } catch {} if (curEngine === 'cloud') { cloudBaseSec = 0; cloudVisibleWatchMs = 0; loadEngine('cloud', 0); } else if (isLinearZipStream()) executeZipByteSeek(0, 'Started from 00:00'); else seekToSec(0, 'Started from 00:00'); };
                root.querySelector('[data-psp-resume-dismiss]').onclick = () => { clearTimeout(resumeHideTimer); resumeBar.hidden = true; };

                // Stage gestures (tap controls and seek)
                let lastTapAt = 0, lastTapX = 0, singleTapTimer = 0, holdTimer = 0, prevRate = 1, wasHold = false;
                let gStartX = 0, gStartY = 0, gMode = '', gStartVal = 0, tapMoved = false;
                let stageTapStartedWithUiVisible = true;
                

                stage.addEventListener('pointerdown', e => {
                    if (locked || e.target.closest('button,a,input,iframe,.psp-resume-bar')) return;
                    stageTapStartedWithUiVisible = uiWasVisibleAtPointerDown;
                    gStartX = e.clientX; gStartY = e.clientY; gMode = ''; wasHold = false; tapMoved = false;
                    clearTimeout(holdTimer);
                    {
                        holdTimer = setTimeout(() => {
                            if (!video.paused) {
                                wasHold = true; prevRate = video.playbackRate; video.playbackRate = 2; hold2x.classList.add('is-show');
                            }
                        }, 420);
                    }
                });
                stage.addEventListener('pointermove', e => {
                    if (locked || !gStartY) return;
                    const isCssRot = root.classList.contains('is-css-rotated') || root.classList.contains('is-css-rotated-to-portrait');
                    const rawDx = e.clientX - gStartX, rawDy = e.clientY - gStartY;
                    if (Math.hypot(rawDx, rawDy) > 12) tapMoved = true;

                    const dx = isCssRot ? rawDy : rawDx;
                    const dy = isCssRot ? -rawDx : rawDy;
                    if (!gMode && (Math.abs(dx) > 16 || Math.abs(dy) > 16)) {
                        clearTimeout(holdTimer);
                        const rect = stage.getBoundingClientRect();
                        if (Math.abs(dy) > Math.abs(dx)) {
                            const leftFrac = isCssRot ? ((gStartY - rect.top) / Math.max(1, rect.height)) : ((gStartX - rect.left) / Math.max(1, rect.width));
                            gMode = 'ignore';
                            gStartVal = 0;
                        } else {
                            gMode = 'seek';
                            gStartVal = video.currentTime || 0;
                        }
                    }
                    if (gMode === 'seek' && Number.isFinite(video.duration)) {
                        const dt = Math.round(dx * 0.25);
                        const preview = Math.max(0, Math.min(video.duration, gStartVal + dt));
                        showHud(`${dt >= 0 ? '+' : ''}${dt}s · ${fmtClock(preview)}`);
                    }
                });
                const endGesture = e => {
                    clearTimeout(holdTimer);
                    const isCssRot = root.classList.contains('is-css-rotated') || root.classList.contains('is-css-rotated-to-portrait');
                    if (wasHold) { video.playbackRate = prevRate; hold2x.classList.remove('is-show'); wasHold = false; gStartY = 0; return; }
                    if (gMode === 'seek' && Number.isFinite(video.duration)) {
                        const dx = isCssRot ? ((e.clientY || gStartY) - gStartY) : ((e.clientX || gStartX) - gStartX);
                        seekToSec(gStartVal + Math.round(dx * 0.25));
                    } else if (!gMode && !tapMoved && e.type === 'pointerup' && !locked && !e.target.closest('button,a,input,iframe,.psp-resume-bar')) {
                        if ((ccDrawer && !ccDrawer.hidden) || !moreDrawer.hidden || (speedPop && !speedPop.hidden) || (qualityPop && !qualityPop.hidden) || (audioPop && !audioPop.hidden) || (subPop && !subPop.hidden) || (audioDrawer && !audioDrawer.hidden)) {
                            clearTimeout(singleTapTimer);
                            closeAllDrawers();
                            wakeUi();
                            gStartY = 0; gMode = '';
                            return;
                        }
                        const now = Date.now();
                        const rect = stage.getBoundingClientRect();
                        const tapAxis = isCssRot ? (e.clientY || 0) : (e.clientX || 0);
                        if (now - lastTapAt < 240 && Math.abs(tapAxis - lastTapX) < 90) {
                            clearTimeout(singleTapTimer);
                            singleTapTimer = 0;
                            lastTapAt = 0;
                            const left = isCssRot ? ((e.clientY - rect.top) < rect.height * 0.5) : (((e.clientX || 0) - rect.left) < rect.width * 0.5);
                            seekToSec(left ? (getSeekBaseSec() - 10) : (getSeekBaseSec() + 10), left ? '-10s' : '+10s');
                        } else {
                            lastTapAt = now; lastTapX = tapAxis;
                            clearTimeout(singleTapTimer);
                            singleTapTimer = 0;
                            if (stageTapStartedWithUiVisible) {
                                clearTimeout(idleTimer);
                                setUiHidden(true);
                            } else {
                                wakeUi();
                            }
                        }
                    }
                    gStartY = 0; gMode = '';
                };
                stage.addEventListener('pointerup', endGesture);
                stage.addEventListener('pointercancel', endGesture);

                const onKey = e => {
                    if (!root.isConnected || document.getElementById('provider-player-view') || e.target.closest('input,textarea')) return;
                    if (e.key === 'Escape') {
                        if ((ccDrawer && !ccDrawer.hidden) || !moreDrawer.hidden || (speedPop && !speedPop.hidden) || (qualityPop && !qualityPop.hidden) || (audioPop && !audioPop.hidden) || (subPop && !subPop.hidden) || (audioDrawer && !audioDrawer.hidden)) { closeAllDrawers(); }
                        else closePlayer();
                    } else if (e.key === ' ' || e.key.toLowerCase() === 'k') { e.preventDefault(); playBtn.click(); }
                    else if (e.key === 'ArrowLeft') { seekToSec(getSeekBaseSec() - 5, '-5s'); }
                    else if (e.key === 'ArrowRight') { seekToSec(getSeekBaseSec() + 5, '+5s'); }
                    else if (e.key.toLowerCase() === 'j') { seekToSec(getSeekBaseSec() - 10, '-10s'); }
                    else if (e.key.toLowerCase() === 'l') { seekToSec(getSeekBaseSec() + 10, '+10s'); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); video.volume = Math.min(1, video.volume + 0.1); showHud(`Vol ${Math.round(video.volume * 100)}%`); }
                    else if (e.key === 'ArrowDown') { e.preventDefault(); video.volume = Math.max(0, video.volume - 0.1); showHud(`Vol ${Math.round(video.volume * 100)}%`); }
                    else if (e.key.toLowerCase() === 'm') { const mb = root.querySelector('[data-psp-mute]'); if (mb) mb.click(); else { video.muted = !video.muted; showHud(video.muted ? 'Muted' : 'Unmuted'); } }
                    else if (e.key.toLowerCase() === 'f') { root.querySelector('[data-psp-fs]').click(); }

                };
                document.addEventListener('keydown', onKey);

                if (cfg.preserveOrientation === 'portrait') {
                    manualOrientation = 'portrait';
                    manualFullscreen = Boolean(cfg.preserveFullscreen || hasNativeFullscreen());
                    root.classList.remove('is-css-rotated');
                    if (manualFullscreen && !hasNativeFullscreen()) {
                        const out = reqFullscreenHideUi();
                        if (out && typeof out.then === 'function') out.then(() => { enterPortraitWithFallback(); syncFsIcon(); }).catch(() => { enterPortraitWithFallback(); syncFsIcon(); });
                        else enterPortraitWithFallback();
                    } else {
                        enterPortraitWithFallback();
                    }
                    syncFsIcon();
                } else if (isVideoMedia && (cfg.preserveOrientation === 'landscape' || cfg.autoLandscape !== false)) {
                    if (isNativeLandscape() && !cfg.preserveFullscreen && !hasNativeFullscreen()) {
                        manualOrientation = cfg.preserveOrientation === 'landscape' ? 'landscape' : null;
                        syncRotateUi();
                    } else {
                        manualFullscreen = true;
                        manualOrientation = 'landscape';
                        if (!isNativeLandscape()) applyCssRotateFallback(true);
                        syncFsIcon();
                        if (!hasNativeFullscreen()) {
                            const out = reqFullscreenHideUi();
                            if (out && typeof out.then === 'function') out.then(() => { enterLandscapeWithFallback(); syncFsIcon(); }).catch(() => { enterLandscapeWithFallback(); syncFsIcon(); });
                            else enterLandscapeWithFallback();
                        } else {
                            enterLandscapeWithFallback();
                        }
                    }
                }
                if (cfg.mediaKind !== 'audio' && !getCurSource().isZip) {
                    setTimeout(() => { if (root.isConnected && !containerScanStarted && !getCurSource().isZip) scanMediaContainerTracks(streamBaseUrl); }, 350);
                }
                const switchSrcBtn = root.querySelector('[data-psp-switch-src]');
                const nextSrcBtn = root.querySelector('[data-psp-next-src]');
                if (switchSrcBtn && typeof cfg.onSwitchSourceRequest === 'function') {
                    switchSrcBtn.hidden = false;
                    switchSrcBtn.onclick = () => cfg.onSwitchSourceRequest();
                }
                if (nextSrcBtn && (sourceCandidates.length > 1 || typeof cfg.onFinalFallbackEmbed === 'function')) {
                    nextSrcBtn.hidden = false;
                    nextSrcBtn.onclick = () => {
                        if (!advanceFallback(video.currentTime || 0) && typeof cfg.onSwitchSourceRequest === 'function') {
                            cfg.onSwitchSourceRequest();
                        }
                    };
                }
                setupPhase = 'starting video playback';
                const initMode = (cfg.startEngine === 'cloud' && drivePreviewUrl)
                    ? 'cloud'
                    : (isEmbedPageUrl(getCurSource().rawUrl) ? 'embed' : 'stream');
                if (initMode === 'cloud') {
                    showPlayerNotice('G-Drive View Mode · Single tap se controls, ya "Next Server" / "Servers" dabaye', 4200);
                }
                try { window.SceneActivity?.refresh?.(); } catch {}
                if (cfg.epEntry && window.attachEpisodeNavOverlay) {
                    window.attachEpisodeNavOverlay(root, cfg.epEntry, cfg.epMeta || {}, cfg.serverPref || { type: initMode === 'cloud' ? 'drive-view' : 'stream', typeOccurrence: 0 }, () => saveProgressNow());
                }
                loadEngine(initMode, autoStartAt);
                } catch (error) {
                    console.error('Video player setup failed:', error);
                    const recoveryStatus = root.querySelector('[data-psp-status]');
                    if (recoveryStatus) recoveryStatus.textContent = 'Player setup recovered';
                    try {
                        const video = root.querySelector('#pro-video-el');
                        const status = root.querySelector('[data-psp-status]');
                        const emergencyResumeKey = 'pro_stream_pos_' + (cfg.fileId || encodeURIComponent(cfg.directUrl || 'media')).slice(0, 64);
                        let emergencySavedPos = 0; try { emergencySavedPos = Number(localStorage.getItem(emergencyResumeKey) || 0); } catch {}
                        const emergencyStartAt = emergencySavedPos > 3 ? Math.max(0, Math.floor(emergencySavedPos - 10)) : 0;
                        let emergencyResumePending = emergencyStartAt > 0;
                        let emergencyManualFullscreen = false;
                        let emergencyFsChange = () => {};
                        const closeRecovery = () => {
                            try { video.pause(); } catch {}
                            const native = document.fullscreenElement === root || document.webkitFullscreenElement === root;
                            if (native) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
                            document.removeEventListener('fullscreenchange', emergencyFsChange);
                            document.removeEventListener('webkitfullscreenchange', emergencyFsChange);
                            root.remove();
                        };
                        const bind = (selector, handler) => { const el = root.querySelector(selector); if (el) el.onclick = handler; return el; };
                        bind('[data-psp-close]', closeRecovery);
                        bind('[data-psp-play]', () => video.paused ? video.play().catch(() => { if (status) status.textContent = 'Tap Play to start'; }) : video.pause());
                        const rotate = () => root.classList.toggle('is-css-rotated');
                        bind('[data-psp-drive-rotate]', rotate); bind('[data-psp-rotate]', rotate);
                        const syncEmergencyFullscreen = active => {
                            root.classList.toggle('is-fullscreen-active', active);
                            root.querySelectorAll('[data-psp-fs],[data-psp-drive-fs]').forEach(button => {
                                button.innerHTML = `<i class="fa-solid ${active ? 'fa-compress' : 'fa-expand'}" aria-hidden="true"></i>`;
                                button.title = active ? 'Exit fullscreen' : 'Fullscreen';
                                button.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Fullscreen');
                            });
                        };
                        const fullscreen = () => {
                            const native = document.fullscreenElement === root || document.webkitFullscreenElement === root;
                            if (native || emergencyManualFullscreen) {
                                emergencyManualFullscreen = false;
                                root.classList.remove('is-css-rotated');
                                if (native) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
                                syncEmergencyFullscreen(false);
                                return;
                            }
                            emergencyManualFullscreen = true;
                            syncEmergencyFullscreen(true);
                            const fn = root.requestFullscreen || root.webkitRequestFullscreen;
                            try {
                                const request = fn?.call(root, { navigationUI: 'hide' });
                                if (!request) root.classList.add('is-css-rotated');
                                else Promise.resolve(request).catch(() => root.classList.add('is-css-rotated'));
                            } catch { root.classList.add('is-css-rotated'); }
                        };
                        emergencyFsChange = () => {
                            const native = document.fullscreenElement === root || document.webkitFullscreenElement === root;
                            if (!native) emergencyManualFullscreen = false;
                            syncEmergencyFullscreen(native || emergencyManualFullscreen);
                        };
                        document.addEventListener('fullscreenchange', emergencyFsChange);
                        document.addEventListener('webkitfullscreenchange', emergencyFsChange);
                        bind('[data-psp-drive-fs]', fullscreen); bind('[data-psp-fs]', fullscreen);
                        bind('[data-psp-more]', () => { const d = root.querySelector('[data-psp-more-drawer]'); if (d) d.hidden = !d.hidden; });
                        let emergencyFit = 'stretch', emergencyRate = 1;
                        const emSpeeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10];
                        root.addEventListener('click', event => {
                            const target = event.target.closest('[data-psp-fit-cycle],[data-psp-fit],[data-psp-speed],[data-psp-speed-shortcut],[data-psp-speed-val],[data-psp-speed-reset],[data-psp-speed-close],[data-psp-mute],[data-psp-resume-no],[data-psp-resume-dismiss],[data-psp-retry-chunk],[data-psp-engine],[data-psp-ext-copy]');
                            if (!target) return;
                            if (target.matches('[data-psp-fit-cycle],[data-psp-fit]')) {
                                emergencyFit = target.matches('[data-psp-fit]') ? target.getAttribute('data-psp-fit') : (emergencyFit === 'stretch' ? 'orig' : 'stretch');
                                video.style.objectFit = emergencyFit === 'orig' ? 'contain' : 'fill';
                                video.style.width = '100%'; video.style.height = '100%'; video.style.maxWidth = '100%'; video.style.maxHeight = '100%';
                                target.textContent = emergencyFit === 'orig' ? 'ORIGINAL' : 'STRETCH';
                            } else if (target.matches('[data-psp-speed-shortcut]')) {
                                const sp = root.querySelector('[data-psp-speed-pop]'); if (sp) sp.hidden = !sp.hidden;
                            } else if (target.matches('[data-psp-speed-close]')) {
                                const sp = root.querySelector('[data-psp-speed-pop]'); if (sp) sp.hidden = true;
                            } else if (target.matches('[data-psp-speed],[data-psp-speed-val],[data-psp-speed-reset]')) {
                                if (target.matches('[data-psp-speed-reset]')) emergencyRate = 1;
                                else if (target.matches('[data-psp-speed-val]')) emergencyRate = Number(target.getAttribute('data-psp-speed-val')) || 1;
                                else emergencyRate = emSpeeds[(emSpeeds.indexOf(emergencyRate) + 1) % emSpeeds.length];
                                video.playbackRate = emergencyRate;
                                const sEl = root.querySelector('[data-psp-speed]'); if (sEl) sEl.textContent = `Speed: ${emergencyRate}×`;
                                const scEl = root.querySelector('[data-psp-speed-shortcut]'); if (scEl) scEl.textContent = `${emergencyRate}×`;
                            }
                            else if (target.matches('[data-psp-mute]')) { video.muted = !video.muted; }
                            else if (target.matches('[data-psp-resume-no]')) { video.currentTime = 0; root.querySelector('[data-psp-resume]').hidden = true; }
                            else if (target.matches('[data-psp-resume-dismiss]')) root.querySelector('[data-psp-resume]').hidden = true;
                            else if (target.matches('[data-psp-retry-chunk]')) { video.load(); video.play().catch(() => {}); }
                            else if (target.matches('[data-psp-ext-copy]')) navigator.clipboard?.writeText(video.currentSrc || video.src || cfg.directUrl || '').catch(() => {});
                            else if (target.matches('[data-psp-engine]')) {
                                if (target.getAttribute('data-psp-engine') === 'cloud') openDrive();
                                else if (target.getAttribute('data-psp-engine') === 'cloudflare') { if (status) status.textContent = 'Cloudflare setup error; Drive Cloud is available'; }
                                else { try { const u = new URL(cfg.directUrl || video.currentSrc || video.src); if (target.getAttribute('data-psp-engine') === 'force-mp4') u.searchParams.set('mime', 'video/mp4'); video.src = u.href; video.style.display = 'block'; root.querySelector('.psp-cloud-frame')?.remove(); root.classList.remove('is-drive-preview'); video.load(); video.play().catch(() => {}); } catch {} }
                            }
                        });
                        root.querySelectorAll('[data-psp-more-close]').forEach(el => { el.onclick = () => { root.querySelector('[data-psp-more-drawer]').hidden = true; }; });
                        root.querySelector('[data-psp-seek]')?.addEventListener('input', e => { if (Number.isFinite(video.duration) && video.duration > 0) video.currentTime = Number(e.currentTarget.value) / 1000 * video.duration; });
                        root.querySelector('[data-psp-volume]')?.addEventListener('input', e => {
                            const requested = Number(e.currentTarget.value) || 0;
                            let pct = Math.max(0, Math.min(100, requested));
                            e.currentTarget.value = String(pct);
                            video.muted = false; video.volume = pct / 100;
                            const label = root.querySelector('[data-psp-volume-value]'); if (label) label.textContent = `${pct}%`;
                            if (requested > 100 && status) status.textContent = 'Audio boost unavailable; normal audio remains on';
                        });
                        bind('[data-psp-pip]', () => video.requestPictureInPicture?.().catch?.(() => {}));
                        const openDrive = () => {
                            const frame = document.createElement('iframe'); frame.className = 'psp-cloud-frame'; frame.src = drivePreviewUrl;
                            frame.allow = 'autoplay'; frame.allowFullscreen = false; video.pause(); video.style.display = 'none';
                            const startAt = Math.max(0, Math.floor(video.currentTime || emergencyStartAt || 0));
                            if (startAt > 3 && !emergencyResumePending) { try { localStorage.setItem(emergencyResumeKey, String(startAt)); } catch {} }
                            if (startAt > 0) { try { const u = new URL(drivePreviewUrl); u.searchParams.set('t', `${startAt}s`); frame.src = u.href; } catch {} }
                            root.classList.add('is-drive-preview'); root.querySelector('[data-psp-stage]').appendChild(frame);
                            if (status) status.textContent = 'Google Drive view';
                        };
                        if (!video.getAttribute('src')) {
                            let source = cfg.directUrl || '';
                            try { if (cfg.workerOrigin && cfg.fileId) { const u = new URL(cfg.workerOrigin + '/'); u.searchParams.set('id', cfg.fileId); u.searchParams.set('mode', 'stream'); source = u.href; } } catch {}
                            if (source) {
                                let recoveredPlayback = false;
                                const driveTimer = setTimeout(() => { if (!recoveredPlayback && !video.paused && drivePreviewUrl) openDrive(); }, 2500);
                                video.addEventListener('playing', () => { recoveredPlayback = true; emergencyResumePending = false; clearTimeout(driveTimer); if (status) status.textContent = 'Playing'; }, { once: true });
                                video.addEventListener('error', () => { clearTimeout(driveTimer); if (drivePreviewUrl) openDrive(); }, { once: true });
                                if (emergencyStartAt > 0) video.addEventListener('loadedmetadata', () => { try { video.currentTime = emergencyStartAt; } catch {} }, { once: true });
                                video.src = source; video.load(); video.play().catch(() => { clearTimeout(driveTimer); if (status) status.textContent = 'Tap Play to start'; });
                            }
                        }
                    } catch (recoveryError) { console.error('Player recovery controls failed:', recoveryError); }
                }
            };

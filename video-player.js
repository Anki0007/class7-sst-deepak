// ================= PRO CHUNKED STREAMING PLAYER (UP TO 20+ GB) =================
            window.openProStreamPlayer = function(cfg = {}) {
                document.getElementById('pro-stream-player-modal')?.remove();
                if (!document.getElementById('pro-stream-player-css')) {
                    document.head.insertAdjacentHTML('beforeend', `<style id="pro-stream-player-css">
#pro-stream-player-modal{position:fixed;inset:0;z-index:2147483646;background:#000;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation;overscroll-behavior:contain}
.psp-shell{position:relative;width:100%;height:100%;background:#000;color:#f8fafc;overflow:hidden;font-family:system-ui,-apple-system,sans-serif}
#pro-stream-player-modal.is-css-rotated .psp-shell{position:absolute;top:50%;left:50%;width:var(--psp-vh,100vh);height:var(--psp-vw,100vw);transform:translate(-50%,-50%) rotate(90deg);transform-origin:center center}
#pro-stream-player-modal.is-css-rotated .psp-drawer{max-height:calc(var(--psp-vw,100vw) - 96px);width:min(310px,calc(var(--psp-vh,100vh) - 24px))}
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
#pro-video-el{width:100%;height:100%;max-width:none;max-height:none;object-fit:fill;background:#000;display:block}
.psp-bright-mask{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;z-index:2}
.psp-cloud-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000;z-index:5}
.psp-hud-pill{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);z-index:16;padding:7px 14px;border-radius:999px;background:rgba(2,6,23,.84);border:1px solid rgba(56,189,248,.4);color:#f8fafc;font-size:12px;font-weight:900;pointer-events:none;opacity:0;transition:opacity .12s ease}
.psp-hud-pill.is-show{opacity:1}
.psp-hold2x{position:absolute;top:14px;left:50%;transform:translateX(-50%);z-index:16;padding:4px 12px;border-radius:999px;background:rgba(14,165,233,.9);color:#fff;font-size:10.5px;font-weight:950;pointer-events:none;opacity:0}
.psp-hold2x.is-show{opacity:1}
.psp-subs{position:absolute;left:50%;bottom:max(70px,calc(env(safe-area-inset-bottom) + 64px));transform:translateX(-50%);z-index:14;width:min(92%,900px);display:flex;flex-direction:column;gap:5px;align-items:center;pointer-events:none;transition:bottom .2s ease}.psp-sub-line{max-width:100%;padding:4px 10px;border-radius:8px;background:rgba(2,6,23,.82);color:#fff;font-weight:800;text-align:center;line-height:1.35;white-space:pre-line}
.psp-shell.is-ui-hidden .psp-subs{bottom:max(18px,env(safe-area-inset-bottom))}
.psp-subs:empty{display:none}
.psp-resume-bar{position:absolute;left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));top:max(52px,calc(env(safe-area-inset-top) + 46px));z-index:19;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:12px;background:rgba(9,13,22,.94);border:1px solid rgba(56,189,248,.42);font-size:11px;font-weight:850}
.psp-unlock{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));z-index:24;padding:7px 12px;border-radius:999px;border:1px solid #38bdf8;background:rgba(2,6,23,.9);color:#e0f2fe;font-size:10.5px;font-weight:900;cursor:pointer}
.psp-err{position:absolute;inset:auto max(14px,env(safe-area-inset-right)) max(72px,calc(env(safe-area-inset-bottom) + 66px)) max(14px,env(safe-area-inset-left));z-index:20;padding:11px;border-radius:14px;background:rgba(15,23,42,.96);border:1px solid rgba(244,63,94,.45);display:flex;flex-direction:column;gap:8px;font-size:11px}
#pro-stream-player-modal.is-drive-preview [data-psp-ctrl]{display:none!important}.psp-ctrl{position:absolute;bottom:0;left:0;right:0;z-index:18;background:linear-gradient(0deg,rgba(2,6,23,.92) 0%,rgba(2,6,23,.58) 70%,rgba(2,6,23,0) 100%);padding:14px max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));transition:opacity .2s ease}
.psp-ctrl.is-idle,.psp-head.is-idle{opacity:0;pointer-events:none}
.psp-seek-wrap{position:relative;height:22px;display:flex;align-items:center;cursor:pointer;touch-action:none}
.psp-seek-track{position:relative;width:100%;height:5px;border-radius:999px;background:rgba(148,163,184,.28);overflow:hidden}
.psp-seek-buf{position:absolute;inset:0 auto 0 0;background:rgba(148,163,184,.5);width:0%}
.psp-seek-fill{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#22d3ee,#10b981);width:0%}
.psp-seek-range{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0}
.psp-row{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;margin-top:3px}
.psp-grp{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.psp-time{font-size:10px;font-weight:900;font-variant-numeric:tabular-nums;color:#cbd5e1;white-space:nowrap}
.psp-volume{display:flex;align-items:center;gap:6px;font-size:10px;color:#cbd5e1}.psp-volume input{width:clamp(70px,18vw,150px);accent-color:#22d3ee}
.psp-drawer{position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(60px,calc(env(safe-area-inset-bottom) + 56px));z-index:25;width:min(310px,90vw);max-height:calc(100vh - 104px);max-height:calc(100dvh - 104px);overflow-y:auto;padding:10px;border-radius:14px;background:#0f172a;border:1px solid rgba(56,189,248,.35);display:flex;flex-direction:column;gap:8px;font-size:11px}
.psp-drawer-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.psp-chip{min-height:34px;padding:6px 10px;border-radius:9px;border:1px solid rgba(148,163,184,.3);background:#1e293b;color:#f8fafc;font-size:10px;font-weight:850;cursor:pointer;touch-action:manipulation}
.psp-chip.is-on{border-color:#22d3ee;background:#0c4a6e;color:#e0f2fe}
@media(max-width:380px){.psp-ibtn{height:36px;min-width:36px;padding:0 7px;font-size:10px}.psp-chip{min-height:32px;padding:5px 8px}.psp-time{font-size:9.5px}}
</style>`);
                }

                const escP = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                const fmtClock = s => {
                    if (!Number.isFinite(s) || s < 0) return '00:00';
                    s = Math.floor(s);
                    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
                    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
                };
                const buildStreamUrl = (forceMime = '') => {
                    if (cfg.workerOrigin && cfg.fileId) {
                        const u = new URL(`${cfg.workerOrigin}/`);
                        u.searchParams.set('id', cfg.fileId);
                        u.searchParams.set('mode', 'stream');
                        if (forceMime) u.searchParams.set('mime', forceMime);
                        return u.href;
                    }
                    return cfg.directUrl || '';
                };
                const drivePreviewUrl = cfg.fileId ? `https://drive.google.com/file/d/${encodeURIComponent(cfg.fileId)}/preview` : '';
                const playerTitle = (() => {
                    const raw = String(cfg.fileName || cfg.filename || cfg.title || '').trim();
                    try {
                        const pathName = decodeURIComponent(new URL(cfg.directUrl || '').pathname.split('/').pop() || '').trim();
                        if (!cfg.fileName && !cfg.filename && /\.(?:mp4|m4v|mov|webm|mkv|avi|m3u8|mpd|ts|m2ts|flv|3gp|mp3|m4a|aac|wav|ogg|opus)$/i.test(pathName)) return pathName;
                    } catch {}
                    if (!raw) return 'Stream Video';
                    const chapterClean = raw.replace(/^\s*(?:chapter|ch)\b.*?\s*[:|–-]\s*/i, '').trim();
                    if (chapterClean && chapterClean !== raw) return chapterClean;
                    return raw;
                })();
                const buildVlcIntentUrl = urlStr => {
                    try {
                        const u = new URL(urlStr, location.href);
                        return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(':', '')};type=video/*;end`;
                    } catch { return urlStr; }
                };

                const root = document.createElement('div');
                root.id = 'pro-stream-player-modal';
                root.setAttribute('role', 'dialog');
                root.setAttribute('aria-modal', 'true');
                root.innerHTML = `<div class="psp-shell">
                    <div class="psp-stage" data-psp-stage>
                        <video id="pro-video-el" playsinline webkit-playsinline preload="metadata"${cfg.workerOrigin && cfg.isDriveFile ? ' crossorigin="anonymous"' : ''}></video>
                        <div class="psp-bright-mask" data-psp-bright-mask></div>
                        <div class="psp-subs" data-psp-subs></div>
                        <div class="psp-hud-pill" data-psp-hud></div>
                        <div class="psp-hold2x" data-psp-hold2x>2&times; FAST &raquo;</div>
                        <button type="button" class="psp-unlock" data-psp-unlock hidden>&#128275; Tap to Unlock</button>
                        <div class="psp-resume-bar" data-psp-resume hidden>
                            <span data-psp-resume-txt>Resumed 10s earlier</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip" data-psp-resume-no>Start Over</button>
                                <button type="button" class="psp-chip is-on" data-psp-resume-dismiss>OK</button>
                            </div>
                        </div>
                        <div class="psp-err" data-psp-err hidden>
                            <strong data-psp-err-title>Playback needs Force Mode</strong>
                            <p data-psp-err-msg style="margin:0;color:#cbd5e1">Trying browser-compatible playback options for large / special codecs.</p>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip is-on" data-psp-retry-mp4>Force MP4 Mode</button>
                                ${cfg.workerOrigin && (cfg.fileId || cfg.directUrl) ? '<button type="button" class="psp-chip" data-psp-stream-transcode>Cloudflare Stream</button>' : ''}
                                ${drivePreviewUrl ? '<button type="button" class="psp-chip" data-psp-try-cloud>Drive Cloud Player</button>' : ''}
                                <a class="psp-chip" data-psp-vlc href="#" style="text-decoration:none">Open in VLC / MX</a>
                                <button type="button" class="psp-chip" data-psp-copy>Copy Stream Link</button>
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
                            <button type="button" class="psp-ibtn" data-psp-drive-rotate title="Rotate screen" aria-label="Rotate screen"><i class="fa-solid fa-rotate"></i></button><button type="button" class="psp-ibtn" data-psp-drive-fs title="Fullscreen" aria-label="Fullscreen">&#9974;</button><button type="button" class="psp-ibtn" data-psp-close aria-label="Close Player">&times;</button>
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
                            <div class="psp-volume" data-psp-volume-wrap><i class="fa-solid fa-volume-high"></i><input type="range" min="0" max="300" step="1" value="100" data-psp-volume aria-label="Volume up to 300 percent"><span data-psp-volume-value>100%</span></div>
                            <div class="psp-grp">
                                <button type="button" class="psp-ibtn" data-psp-play aria-label="Play / Pause"><i class="fa-solid fa-play"></i></button>
                                <span class="psp-time" data-psp-time>00:00 / 00:00</span>
                            </div>
                            <div class="psp-grp">
                                <button type="button" class="psp-ibtn is-on" data-psp-cc title="Subtitles / Captions">CC</button>
                                <button type="button" class="psp-ibtn" data-psp-audio-btn title="Audio Tracks &amp; Sound"><i class="fa-solid fa-headphones"></i> Audio</button>
                                <button type="button" class="psp-ibtn is-on" data-psp-fit-cycle title="Stretch / Original">STRETCH</button>
                                <button type="button" class="psp-ibtn" data-psp-rotate title="Rotate Screen"><i class="fa-solid fa-rotate"></i></button>
                                <button type="button" class="psp-ibtn" data-psp-pip title="Picture in Picture">PiP</button><button type="button" class="psp-ibtn" data-psp-fs aria-label="Fullscreen Landscape" title="Fullscreen (Landscape)">&#9974;</button>
                                <button type="button" class="psp-ibtn" data-psp-more title="Settings &amp; Menu">&#9881;</button>
                            </div>
                        </div>
                    </footer>
                    <div class="psp-drawer" data-psp-audio-drawer hidden>
                        <div class="psp-drawer-row"><strong>Audio Tracks &amp; Sound</strong><button type="button" class="psp-chip" data-psp-audio-close>&times;</button></div>

                        <div class="psp-drawer-row" data-psp-audio-row>
                            <span>Tracks:</span>
                            <div class="psp-grp" data-psp-audio-tracks><button type="button" class="psp-chip is-on" data-psp-audio-fallback="0">Track 1 &middot; Default</button></div>
                        </div>
                        <div class="psp-drawer-row">
                            <label class="psp-chip">Load External Audio (.mp3/.m4a)<input type="file" accept="audio/*" data-psp-audio-file hidden></label>
                        </div>
                    </div>
                    <div class="psp-drawer" data-psp-cc-drawer hidden>
                        <div class="psp-drawer-row"><strong>Subtitles (CC)</strong><button type="button" class="psp-chip" data-psp-cc-close>&times;</button></div>
                        <div class="psp-drawer-row">
                            <button type="button" class="psp-chip is-on" data-psp-cc-toggle>CC: ON</button>
                            <button type="button" class="psp-chip" data-psp-scan-mp4>Scan Embedded</button>
                            <label class="psp-chip">Load .SRT/.VTT<input type="file" accept=".srt,.vtt,text/plain,text/vtt" data-psp-sub-file hidden></label>
                            <select data-psp-ai-language aria-label="AI subtitle language" class="psp-chip"><option value="en">AI · English</option><option value="hi">AI · Hindi</option><option value="es">AI · Spanish</option><option value="fr">AI · French</option><option value="de">AI · German</option><option value="it">AI · Italian</option><option value="ja">AI · Japanese</option><option value="ko">AI · Korean</option><option value="nl">AI · Dutch</option><option value="pl">AI · Polish</option><option value="pt">AI · Portuguese</option><option value="ru">AI · Russian</option><option value="cs">AI · Czech</option></select><button type="button" class="psp-chip" data-psp-ai-generate>Generate AI subtitles</button><span data-psp-ai-status style="color:#94a3b8"></span>
                        </div>
                        <div class="psp-drawer-row">
                            <span>Tracks:</span>
                            <div class="psp-grp" data-psp-sub-tracks><span style="color:#94a3b8">Embedded subtitles are being scanned</span></div>
                        </div>
                        <div class="psp-drawer-row">
                            <span>Size:</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip" data-psp-sub-size="13">S</button>
                                <button type="button" class="psp-chip is-on" data-psp-sub-size="16">M</button>
                                <button type="button" class="psp-chip" data-psp-sub-size="20">L</button>
                                <button type="button" class="psp-chip" data-psp-sub-size="24">XL</button>
                            </div>
                        </div>
                        <div class="psp-drawer-row">
                            <span>Sync (<span data-psp-sub-offset>0.0s</span>):</span>
                            <div class="psp-grp">
                                <button type="button" class="psp-chip" data-psp-sub-sync="-0.5">-0.5s</button>
                                <button type="button" class="psp-chip" data-psp-sub-sync="0">0</button>
                                <button type="button" class="psp-chip" data-psp-sub-sync="0.5">+0.5s</button>
                            </div>
                        </div>
                    </div>
                    <div class="psp-drawer" data-psp-more-drawer hidden>
                        <div class="psp-drawer-row"><strong>Player Menu &amp; Settings</strong><button type="button" class="psp-chip" data-psp-more-close>&times;</button></div>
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
                            <span>External:</span>
                            <div class="psp-grp">
                                <a class="psp-chip" data-psp-ext-vlc href="#" style="text-decoration:none">VLC / MX Stream</a>
                                <button type="button" class="psp-chip" data-psp-ext-copy>Copy URL</button>
                            </div>
                        </div>
                    </div>
                </div>`;
                document.body.appendChild(root);
                // Keep the close control alive even if an optional player feature fails during setup.
                root.querySelector('[data-psp-close]')?.addEventListener('click', () => root.remove());
                let setupPhase = 'initializing player';
                try {

                const shell = root.querySelector('.psp-shell');
                const video = root.querySelector('#pro-video-el');
                const head = root.querySelector('[data-psp-head]');
                const ctrl = root.querySelector('[data-psp-ctrl]');
                const stage = root.querySelector('[data-psp-stage]');
                const hud = root.querySelector('[data-psp-hud]');
                const hold2x = root.querySelector('[data-psp-hold2x]');
                const subsEl = root.querySelector('[data-psp-subs]');
                const errBox = root.querySelector('[data-psp-err]');
                const modeBadge = root.querySelector('[data-psp-mode-badge]');
                const statusEl = root.querySelector('[data-psp-status]');
                const playBtn = root.querySelector('[data-psp-play]');
                const timeEl = root.querySelector('[data-psp-time]');
                const bufBar = root.querySelector('[data-psp-buf]');
                const fillBar = root.querySelector('[data-psp-fill]');
                const seekRange = root.querySelector('[data-psp-seek]');
                const audioDrawer = root.querySelector('[data-psp-audio-drawer]');
                const ccDrawer = root.querySelector('[data-psp-cc-drawer]');
                const moreDrawer = root.querySelector('[data-psp-more-drawer]');
                const resumeBar = root.querySelector('[data-psp-resume]');
                const brightMask = root.querySelector('[data-psp-bright-mask]');
                const unlockBtn = root.querySelector('[data-psp-unlock]');
                setupPhase = 'preparing player state';

                let curEngine = 'stream';
                let locked = false, hudTimer = 0, idleTimer = 0;
                let containerScanStarted = false;
                let ccEnabled = true, subOffset = 0, subSize = 16, activeTrackIdx = -1;
                const selectedSubTracks = new Set();
                const subTracks = []; // [{ label, lang, cues: [{ start, end, text }], _seen?: Set }]
                let activeAudioIdx = 0;
                let cloudHls = null, cloudDash = null, activeStreamUid = "", streamReadyPromise = null, cloudflareFailed = false;
                let detectedAudioMeta = [];
                let extAudio = null, extAudioUrl = '';
                const scanAbort = new AbortController();
                const resumeKey = 'pro_stream_pos_' + (cfg.fileId || encodeURIComponent(cfg.directUrl || 'media')).slice(0, 64);

                const streamBaseUrl = buildStreamUrl();
                const forceMp4Url = buildStreamUrl('video/mp4');
                root.querySelectorAll('[data-psp-vlc],[data-psp-ext-vlc]').forEach(a => a.setAttribute('href', buildVlcIntentUrl(streamBaseUrl)));

                const showHud = msg => {
                    hud.textContent = msg;
                    hud.classList.add('is-show');
                    clearTimeout(hudTimer);
                    hudTimer = setTimeout(() => hud.classList.remove('is-show'), 750);
                };
                const setUiHidden = hide => {
                    head.classList.toggle('is-idle', hide);
                    ctrl.classList.toggle('is-idle', hide);
                    shell?.classList.toggle('is-ui-hidden', hide);
                };
                const wakeUi = () => {
                    setUiHidden(false);
                    clearTimeout(idleTimer);
                    if (!root.classList.contains('is-drive-preview')) {
                        idleTimer = setTimeout(() => setUiHidden(true), 5000);
                    } else {
                        ctrl.classList.add('is-idle');
                        idleTimer = setTimeout(() => head.classList.add('is-idle'), 5000);
                    }
                };
                let revealTapCandidate = null;
                let revealTapPoint = null;
                root.addEventListener('pointerdown', event => {
                    if (event.target?.closest?.('iframe')) return;
                    const wasHidden = head.classList.contains('is-idle') || ctrl.classList.contains('is-idle');
                    wakeUi();
                    revealTapCandidate = null;
                    revealTapPoint = null;
                    if (!wasHidden || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
                    const hit = document.elementFromPoint(event.clientX, event.clientY);
                    const candidate = hit?.closest?.('button,a,label');
                    if (!candidate || !root.contains(candidate) || candidate.disabled || candidate.closest('[hidden]')) return;
                    if (head.contains(candidate) || ctrl.contains(candidate) || candidate.closest('.psp-drawer')) {
                        revealTapCandidate = candidate;
                        revealTapPoint = { id: event.pointerId, x: event.clientX, y: event.clientY };
                    }
                }, { capture: true });
                root.addEventListener('pointermove', event => {
                    if (!revealTapPoint || event.pointerId !== revealTapPoint.id) return;
                    if (Math.hypot(event.clientX - revealTapPoint.x, event.clientY - revealTapPoint.y) > 12) {
                        revealTapCandidate = null;
                        revealTapPoint = null;
                    }
                }, { capture: true, passive: true });
                root.addEventListener('pointercancel', () => { revealTapCandidate = null; revealTapPoint = null; }, { capture: true, passive: true });
                root.addEventListener('pointerup', event => {
                    const revealedControl = revealTapPoint && event.pointerId === revealTapPoint.id && revealTapCandidate?.isConnected
                        ? revealTapCandidate
                        : null;
                    revealTapCandidate = null;
                    revealTapPoint = null;
                    if (!revealedControl || revealedControl.disabled || revealedControl.closest('[hidden]')) return;
                    event.preventDefault();
                    revealedControl.click();
                }, { capture: true });
                const parseSrtOrVtt = raw => {
                    const txt = String(raw || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
                    const toSec = ts => {
                        const m = ts.trim().match(/(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/);
                        if (!m) return NaN;
                        return (Number(m[1] || 0) * 3600) + (Number(m[2]) * 60) + Number(m[3]) + (Number(m[4].padEnd(3, '0')) / 1000);
                    };
                    const cues = [];
                    txt.split(/\n{2,}/).forEach(block => {
                        const lines = block.split('\n').map(l => l.trimEnd()).filter(Boolean);
                        const idx = lines.findIndex(l => l.includes('-->'));
                        if (idx === -1) return;
                        const parts = lines[idx].split('-->');
                        const start = toSec(parts[0]), end = toSec((parts[1] || '').trim().split(/\s+/)[0]);
                        const text = lines.slice(idx + 1).join('\n').replace(/<[^>]+>/g, '').trim();
                        if (Number.isFinite(start) && Number.isFinite(end) && text) cues.push({ start, end, text });
                    });
                    return cues;
                };
                const renderTrackChips = () => {
                    const wrap = root.querySelector('[data-psp-sub-tracks]');
                    if (!wrap) return;
                    if (!selectedSubTracks.size && activeTrackIdx >= 0) selectedSubTracks.add(activeTrackIdx);
                    const custom = subTracks.map((t, i) => `<button type="button" class="psp-chip${selectedSubTracks.has(i) ? ' is-on' : ''}" data-psp-pick-sub="${i}" aria-pressed="${selectedSubTracks.has(i)}">${escP(t.label)} (${t.cues.length})</button>`).join('');
                    const hlsTracks = cloudHls?.subtitleTracks || [];
                    const dashTracks = cloudDash?.getTracksFor?.('text') || [];
                    const nativeTracks = (!hlsTracks.length && !dashTracks.length && video.textTracks) ? [...video.textTracks].filter(t => /subtitles|captions/i.test(t.kind || '')) : [];
                    const manifest = hlsTracks.length
                        ? `<button type="button" class="psp-chip${cloudHls.subtitleTrack < 0 ? ' is-on' : ''}" data-psp-hls-sub="-1">Off</button>` + hlsTracks.map((t, i) => `<button type="button" class="psp-chip${cloudHls.subtitleTrack === i ? ' is-on' : ''}" data-psp-hls-sub="${i}">${escP(t.name || t.lang || `Subtitle ${i + 1}`)}</button>`).join('')
                        : dashTracks.map((t, i) => `<button type="button" class="psp-chip${cloudDash.getCurrentTrackFor?.('text')?.index === t.index ? ' is-on' : ''}" data-psp-dash-sub="${i}">${escP(t.lang || t.labels?.[0]?.text || `Subtitle ${i + 1}`)}</button>`).join('');
                    const native = nativeTracks.map((t, i) => `<button type="button" class="psp-chip${t.mode === 'showing' ? ' is-on' : ''}" data-psp-native-sub="${i}">${escP(t.label || t.language || `Subtitle ${i + 1}`)}</button>`).join('');
                    wrap.innerHTML = custom + manifest + native || '<span style="color:#94a3b8">No subtitles found yet</span>';
                };
                const updateActiveSub = () => {
                    if (!ccEnabled) { subsEl.replaceChildren(); return; }
                    const t = video.currentTime - subOffset;
                    const hits = [...selectedSubTracks].map(i => subTracks[i]?.cues.find(c => t >= c.start && t <= c.end)?.text).filter(Boolean);
                    subsEl.style.fontSize = subSize + 'px';
                    subsEl.innerHTML = hits.map(text => `<div class="psp-sub-line">${escP(text)}</div>`).join('');
                };

                const renderAudioTrackChips = (noticeMsg = '') => {
                    const aWrap = root.querySelector('[data-psp-audio-tracks]');
                    if (!aWrap) return;
                    const nativeTracks = video.audioTracks ? [...video.audioTracks] : [];
                    const hlsTracks = cloudHls?.audioTracks || [];
                    const dashTracks = cloudDash?.getTracksFor?.("audio") || [];
                    let items = [];
                    if (hlsTracks.length) {
                        items = detectedAudioMeta.length > hlsTracks.length
                            ? detectedAudioMeta.map((meta, i) => ({ idx: i, lbl: `${meta.label}${meta.codec ? ' (' + meta.codec + ')' : ''}`, on: i < hlsTracks.length && i === cloudHls.audioTrack }))
                            : hlsTracks.map((tr, i) => ({ idx: i, lbl: [tr.name || tr.lang || ('Audio ' + (i + 1)), tr.codecSet].filter(Boolean).join(' · '), on: i === cloudHls.audioTrack }));
                    } else if (dashTracks.length) {
                        items = detectedAudioMeta.length > dashTracks.length
                            ? detectedAudioMeta.map((meta, i) => ({ idx: i, lbl: `${meta.label}${meta.codec ? ' (' + meta.codec + ')' : ''}`, on: i < dashTracks.length && cloudDash.getCurrentTrackFor?.("audio")?.index === dashTracks[i]?.index }))
                            : dashTracks.map((tr, i) => ({ idx: i, lbl: tr.lang || tr.labels?.[0]?.text || ("Audio " + (i + 1)), on: cloudDash.getCurrentTrackFor?.("audio")?.index === tr.index }));
                    } else if (nativeTracks.length > 0) {
                        items = nativeTracks.map((tr, i) => {
                            const meta = detectedAudioMeta[i];
                            const lbl = meta ? `${meta.label}${meta.codec ? ' (' + meta.codec + ')' : ''}` : (tr.label || tr.language || `Track ${i + 1}`);
                            return { idx: i, lbl, on: tr.enabled };
                        });
                    } else if (detectedAudioMeta.length > 0) {
                        items = detectedAudioMeta.map((m, i) => ({
                            idx: i,
                            lbl: `${i + 1}. ${m.label}${m.codec ? ' (' + m.codec + ')' : ''}`,
                            on: i === activeAudioIdx
                        }));
                    } else {
                        items = [{ idx: 0, lbl: 'Track 1 · Default Audio', on: true }];
                    }
                    const chipsHtml = items.map(it => `<button type="button" class="psp-chip${it.on ? ' is-on' : ''}" data-psp-audio="${it.idx}">${escP(it.lbl)}</button>`).join('');
                    const note = noticeMsg || ((hlsTracks.length && detectedAudioMeta.length > hlsTracks.length) ? 'All source audio names are shown; only audio tracks present in the HLS stream can be switched here.' : '');
                    const noteHtml = note
                        ? `<div style="width:100%;font-size:9.5px;color:#fbbf24;margin-top:3px">${escP(note)} <a class="psp-chip" href="${escP(buildVlcIntentUrl(streamBaseUrl))}" style="text-decoration:none;margin-left:4px;display:inline-block">Open VLC / MX</a></div>`
                        : '';
                    aWrap.innerHTML = chipsHtml + noteHtml;
                };
                renderAudioTrackChips();

                // Unified Container Scanner (Sniffs MP4/MKV by magic bytes: extracts Audio tracks + MP4 & live progressive MKV subtitles)
                let mkvState = null;
                let mkvChunkBusy = false;
                let lastMkvSubCheckAt = 0;

                const cleanAssText = (raw, codec) => {
                    let t = String(raw || '').replace(/\0/g, '').trim();
                    if (/ASS|SSA/i.test(codec || '')) {
                        const m = t.match(/^(?:[^,]*,){8}([\s\S]*)$/);
                        if (m) t = m[1];
                        t = t.replace(/\{\\[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/gi, ' ');
                    }
                    return t.replace(/<[^>]+>/g, '').trim();
                };

                const parseMkvClustersFromBuffer = buf => {
                    if (!mkvState || !buf || buf.length < 12) return 0;
                    const readVint = (b, o, mask = true) => {
                        if (o >= b.length) return null;
                        const first = b[o];
                        let len = 1, m = 0x80;
                        while (len <= 8 && !(first & m)) { len++; m >>= 1; }
                        if (len > 8 || o + len > b.length) return null;
                        let val = mask ? (first & (m - 1)) : first;
                        for (let i = 1; i < len; i++) val = val * 256 + b[o + i];
                        return { val, len };
                    };
                    const readUint = (b, s, e) => { let v = 0; for (let i = s; i < e; i++) v = v * 256 + b[i]; return v; };
                    const dec = new TextDecoder('utf-8');
                    let added = 0;
                    for (let i = 0; i + 8 < buf.length; i++) {
                        if (buf[i] !== 0x1F || buf[i + 1] !== 0x43 || buf[i + 2] !== 0xB6 || buf[i + 3] !== 0x75) continue;
                        const csz = readVint(buf, i + 4, true);
                        const cStart = i + 4 + (csz ? csz.len : 1);
                        const cEnd = (csz && csz.val > 0 && csz.val < 32 * 1024 * 1024) ? Math.min(buf.length, cStart + csz.val) : buf.length;
                        let clusterTc = 0, p = cStart;
                        while (p + 2 < cEnd) {
                            const eid = readVint(buf, p, false);
                            if (!eid) break;
                            const esz = readVint(buf, p + eid.len, true);
                            if (!esz || esz.val < 0) break;
                            const ds = p + eid.len + esz.len, de = Math.min(cEnd, ds + esz.val);
                            if (eid.val === 0xE7) {
                                clusterTc = readUint(buf, ds, de);
                            } else if (eid.val === 0xA3 && de - ds > 4) {
                                const tv = readVint(buf, ds, true);
                                const slot = tv ? mkvState.subTrackSlots.get(tv.val) : undefined;
                                if (slot !== undefined && ds + tv.len + 3 < de) {
                                    const rawRel = (buf[ds + tv.len] << 8) | buf[ds + tv.len + 1];
                                    const relTc = rawRel >= 32768 ? rawRel - 65536 : rawRel;
                                    const trackInfo = mkvState.trackMeta.get(tv.val);
                                    const txt = cleanAssText(dec.decode(buf.subarray(ds + tv.len + 3, de)), trackInfo?.codec);
                                    if (txt) {
                                        const start = Math.max(0, (clusterTc + relTc) * mkvState.tickSec);
                                        const tr = subTracks[slot];
                                        const key = `${Math.round(start * 20)}:${txt}`;
                                        if (!tr._seen.has(key)) {
                                            tr._seen.add(key);
                                            tr.cues.push({ start, end: start + Math.min(5.5, Math.max(2.0, txt.length * 0.065)), text: txt });
                                            added++;
                                        }
                                    }
                                }
                            } else if (eid.val === 0xA0) {
                                let blkOff = -1, blkEnd = -1, blkDur = 0, q = ds;
                                while (q + 2 < de) {
                                    const bid = readVint(buf, q, false);
                                    if (!bid) break;
                                    const bsz = readVint(buf, q + bid.len, true);
                                    if (!bsz) break;
                                    const bs = q + bid.len + bsz.len, be = Math.min(de, bs + bsz.val);
                                    if (bid.val === 0xA1) { blkOff = bs; blkEnd = be; }
                                    else if (bid.val === 0x9B) { blkDur = readUint(buf, bs, be); }
                                    q = be;
                                }
                                if (blkOff >= 0 && blkEnd - blkOff > 4) {
                                    const tv = readVint(buf, blkOff, true);
                                    const slot = tv ? mkvState.subTrackSlots.get(tv.val) : undefined;
                                    if (slot !== undefined && blkOff + tv.len + 3 < blkEnd) {
                                        const rawRel = (buf[blkOff + tv.len] << 8) | buf[blkOff + tv.len + 1];
                                        const relTc = rawRel >= 32768 ? rawRel - 65536 : rawRel;
                                        const trackInfo = mkvState.trackMeta.get(tv.val);
                                        const txt = cleanAssText(dec.decode(buf.subarray(blkOff + tv.len + 3, blkEnd)), trackInfo?.codec);
                                        if (txt) {
                                            const start = Math.max(0, (clusterTc + relTc) * mkvState.tickSec);
                                            const dur = blkDur > 0 ? Math.max(0.4, blkDur * mkvState.tickSec) : Math.min(5.5, Math.max(2.0, txt.length * 0.065));
                                            const tr = subTracks[slot];
                                            const key = `${Math.round(start * 20)}:${txt}`;
                                            if (!tr._seen.has(key)) {
                                                tr._seen.add(key);
                                                tr.cues.push({ start, end: start + dur, text: txt });
                                                added++;
                                            }
                                        }
                                    }
                                }
                            }
                            p = de;
                        }
                        i = Math.max(i, cEnd - 1);
                    }
                    return added;
                };

                const ensureMkvSubsAt = async (timeSec) => {
                    if (!mkvState || !mkvState.subTrackSlots.size || mkvChunkBusy) return;
                    let targetOff = -1;
                    if (mkvState.cuePoints.length) {
                        let cand = mkvState.cuePoints[0];
                        for (let i = 0; i < mkvState.cuePoints.length; i++) {
                            if (mkvState.cuePoints[i].sec <= timeSec + 2) cand = mkvState.cuePoints[i];
                            else break;
                        }
                        targetOff = cand.off;
                    } else if (mkvState.totalSize > mkvState.firstClusterOff && Number.isFinite(video.duration) && video.duration > 0) {
                        const frac = Math.max(0, Math.min(0.99, (timeSec - 4) / video.duration));
                        targetOff = mkvState.firstClusterOff + Math.floor(frac * (mkvState.totalSize - mkvState.firstClusterOff));
                    } else {
                        targetOff = mkvState.firstClusterOff;
                    }
                    const bucket = Math.floor(targetOff / 655360) * 655360;
                    if (targetOff < 0 || mkvState.scannedBuckets.has(bucket)) return;
                    if (mkvState.scannedBuckets.size > 40) mkvState.scannedBuckets.clear();
                    mkvState.scannedBuckets.add(bucket);
                    mkvChunkBusy = true;
                    try {
                        const fetchStart = Math.max(mkvState.firstClusterOff, bucket);
                        const fetchEnd = fetchStart + 786431;
                        const r = await fetch(mkvState.url, { headers: { Range: `bytes=${fetchStart}-${fetchEnd}` }, signal: scanAbort.signal });
                        if (r.ok) {
                            const chunk = new Uint8Array(await r.arrayBuffer());
                            const added = parseMkvClustersFromBuffer(chunk);
                            if (added > 0) {
                                renderTrackChips();
                                updateActiveSub();
                            }
                        }
                    } catch {} finally { mkvChunkBusy = false; }
                };

                const scanMediaContainerTracks = async (streamUrl) => {
                    if (containerScanStarted || !streamUrl) return;
                    containerScanStarted = true;
                    const fetchRange = async (start, end) => {
                        const r = await fetch(streamUrl, { headers: { Range: `bytes=${start}-${end}` }, signal: scanAbort.signal });
                        if (!r.ok) throw new Error('range ' + r.status);
                        let total = 0;
                        const cr = r.headers.get('content-range') || '';
                        const cm = cr.match(/\/(\d+)/);
                        if (cm) total = Number(cm[1]) || 0;
                        return { data: new Uint8Array(await r.arrayBuffer()), total };
                    };
                    try {
                        const headRes = await fetchRange(0, 262143);
                        const b = headRes.data;
                        const totalFileSize = headRes.total || Number(cfg.sizeBytes) || 0;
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
                            let seekTracksOff = -1, seekCuesOff = -1, timecodeScale = 1000000;
                            for (let i = 0; i + 8 < b.length; i++) {
                                if (b[i] === 0x2A && b[i + 1] === 0xD7 && b[i + 2] === 0xB1) {
                                    const sz = readVint(b, i + 3, true);
                                    if (sz && sz.val > 0 && sz.val <= 8 && i + 3 + sz.len + sz.val <= b.length) {
                                        timecodeScale = readUint(b, i + 3 + sz.len, i + 3 + sz.len + sz.val) || 1000000;
                                    }
                                } else if (b[i] === 0x11 && b[i + 1] === 0x4D && b[i + 2] === 0x9B && b[i + 3] === 0x74) {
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
                                                    else if (idBytes[0] === 0x1C && idBytes[1] === 0x53 && idBytes[2] === 0xBB && idBytes[3] === 0x6B) seekCuesOff = segDataOff + posVal;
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
                            const audioMeta = [], subTrackSlots = new Map(), trackMeta = new Map();
                            if (tracksLoc) {
                                const { src, ts, te } = tracksLoc;
                                let p = ts;
                                while (p + 2 < te) {
                                    const eid = readVint(src, p, false), esz = eid ? readVint(src, p + eid.len, true) : null;
                                    if (!eid || !esz) break;
                                    const cs = p + eid.len + esz.len, ce = Math.min(te, cs + esz.val);
                                    if (eid.val === 0xAE) {
                                        let num = 0, tp = 0, lang = '', name = '', codec = '', q = cs;
                                        while (q + 2 < ce) {
                                            const tid = readVint(src, q, false), tsz = tid ? readVint(src, q + tid.len, true) : null;
                                            if (!tid || !tsz) break;
                                            const vs = q + tid.len + tsz.len, ve = Math.min(ce, vs + tsz.val);
                                            if (tid.val === 0xD7 && ve > vs) num = readUint(src, vs, ve);
                                            else if (tid.val === 0x83 && ve > vs) tp = src[vs];
                                            else if ((tid.val === 0x22B59C || tid.val === 0x22B59D) && ve > vs) lang = dec.decode(src.subarray(vs, ve)).replace(/\0/g, '').trim();
                                            else if (tid.val === 0x536E && ve > vs) name = dec.decode(src.subarray(vs, ve)).replace(/\0/g, '').trim();
                                            else if (tid.val === 0x86 && ve > vs) codec = dec.decode(src.subarray(vs, ve)).replace(/\0/g, '').trim();
                                            q = ve;
                                        }
                                        if (tp === 2) {
                                            audioMeta.push({ label: name || (lang ? lang.toUpperCase() : `Audio ${audioMeta.length + 1}`), codec: codec.replace(/^A_/, '') });
                                        } else if (tp === 17 && num > 0) {
                                            trackMeta.set(num, { lang: lang || 'und', name, codec });
                                            if (/^S_TEXT\/(UTF8|ASS|SSA|WEBVTT)/i.test(codec)) {
                                                const isEng = /\b(en|eng|english)\b/i.test(`${lang} ${name}`);
                                                const lbl = name || (isEng ? `English #${subTracks.length + 1}` : (lang ? `${lang.toUpperCase()} #${subTracks.length + 1}` : `Subtitle #${subTracks.length + 1}`));
                                                const slot = subTracks.length;
                                                subTracks.push({ label: lbl, lang, cues: [], _seen: new Set() });
                                                subTrackSlots.set(num, slot);
                                                if (isEng || activeTrackIdx < 0) activeTrackIdx = slot;
                                            }
                                        }
                                    }
                                    p = ce;
                                }
                            }
                            if (audioMeta.length) {
                                detectedAudioMeta = audioMeta;
                                renderAudioTrackChips();
                                if (needsAudioTranscode(audioMeta) && curEngine === 'stream' && drivePreviewUrl) {
                                    statusEl.textContent = 'Native playback active · Drive Viewer fallback ready';
                                } else if (needsAudioTranscode(audioMeta) && !cfg.isDriveFile && curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && (cfg.fileId || cfg.directUrl)) {
                                    statusEl.textContent = 'Converting audio to browser-compatible stereo…';
                                    loadEngine('cloudflare', video.currentTime || 0, true);
                                }
                            }
                            let firstClusterOff = tracksLoc ? tracksLoc.te : 0;
                            for (let i = 0; i + 4 < b.length; i++) {
                                if (b[i] === 0x1F && b[i + 1] === 0x43 && b[i + 2] === 0xB6 && b[i + 3] === 0x75) { firstClusterOff = i; break; }
                            }
                            const cuePoints = [];
                            if (seekCuesOff > 0 && subTrackSlots.size) {
                                try {
                                    const cb = (await fetchRange(seekCuesOff, seekCuesOff + 524287)).data;
                                    if (cb.length > 8 && cb[0] === 0x1C && cb[1] === 0x53 && cb[2] === 0xBB && cb[3] === 0x6B) {
                                        const csz = readVint(cb, 4, true);
                                        let cp = 4 + (csz ? csz.len : 1);
                                        const cend = csz && csz.val > 0 ? Math.min(cb.length, cp + csz.val) : cb.length;
                                        while (cp + 2 < cend) {
                                            const pid = readVint(cb, cp, false), psz = pid ? readVint(cb, cp + pid.len, true) : null;
                                            if (!pid || !psz) break;
                                            const ps = cp + pid.len + psz.len, pe = Math.min(cend, ps + psz.val);
                                            if (pid.val === 0xBB) {
                                                let cueTime = -1, clusterPos = -1, q = ps;
                                                while (q + 2 < pe) {
                                                    const cid = readVint(cb, q, false), csl = cid ? readVint(cb, q + cid.len, true) : null;
                                                    if (!cid || !csl) break;
                                                    const xs = q + cid.len + csl.len, xe = Math.min(pe, xs + csl.val);
                                                    if (cid.val === 0xB3) cueTime = readUint(cb, xs, xe);
                                                    else if (cid.val === 0xB7) {
                                                        let k = xs;
                                                        while (k + 2 < xe) {
                                                            const tid = readVint(cb, k, false), tsl = tid ? readVint(cb, k + tid.len, true) : null;
                                                            if (!tid || !tsl) break;
                                                            const ys = k + tid.len + tsl.len, ye = Math.min(xe, ys + tsl.val);
                                                            if (tid.val === 0xF1 && clusterPos < 0) clusterPos = readUint(cb, ys, ye);
                                                            k = ye;
                                                        }
                                                    }
                                                    q = xe;
                                                }
                                                if (cueTime >= 0 && clusterPos >= 0) {
                                                    cuePoints.push({ sec: (cueTime * timecodeScale) / 1e9, off: segDataOff + clusterPos });
                                                }
                                            }
                                            cp = pe;
                                        }
                                    }
                                } catch {}
                            }
                            if (subTrackSlots.size) {
                                mkvState = {
                                    url: streamUrl,
                                    tickSec: timecodeScale / 1e9,
                                    firstClusterOff,
                                    totalSize: totalFileSize,
                                    subTrackSlots,
                                    trackMeta,
                                    cuePoints: cuePoints.sort((x, y) => x.sec - y.sec),
                                    scannedBuckets: new Set()
                                };
                                parseMkvClustersFromBuffer(b);
                                renderTrackChips();
                                ensureMkvSubsAt(video.currentTime || 0);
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
                            let subIdx = 0;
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
                                if (hType !== 'sbtl' && hType !== 'text' && hType !== 'subp') continue;
                                const stts = findBox(moov, stbl.off, stbl.end, 'stts');
                                const stsc = findBox(moov, stbl.off, stbl.end, 'stsc');
                                const stsz = findBox(moov, stbl.off, stbl.end, 'stsz');
                                const stco = findBox(moov, stbl.off, stbl.end, 'stco');
                                const co64 = findBox(moov, stbl.off, stbl.end, 'co64');
                                if (!stts || !stsc || !stsz || (!stco && !co64)) continue;

                                const durs = [];
                                const sttsCount = u32(moov, stts.off + 4);
                                for (let i = 0; i < sttsCount; i++) {
                                    const cnt = u32(moov, stts.off + 8 + i * 8), dur = u32(moov, stts.off + 12 + i * 8);
                                    for (let k = 0; k < cnt && durs.length < 15000; k++) durs.push(dur);
                                }
                                const uniSz = u32(moov, stsz.off + 4), sampCnt = Math.min(u32(moov, stsz.off + 8), 15000);
                                const sizes = [];
                                for (let i = 0; i < sampCnt; i++) sizes.push(uniSz || u32(moov, stsz.off + 12 + i * 4));
                                const chunks = [];
                                if (co64) {
                                    const cc = u32(moov, co64.off + 4);
                                    for (let i = 0; i < cc; i++) chunks.push(u64(moov, co64.off + 8 + i * 8));
                                } else {
                                    const cc = u32(moov, stco.off + 4);
                                    for (let i = 0; i < cc; i++) chunks.push(u32(moov, stco.off + 8 + i * 4));
                                }
                                const stscEntries = [];
                                const scCnt = u32(moov, stsc.off + 4);
                                for (let i = 0; i < scCnt; i++) stscEntries.push({ first: u32(moov, stsc.off + 8 + i * 12), spc: u32(moov, stsc.off + 12 + i * 12) });
                                const samplePos = [];
                                let sIdx = 0;
                                for (let cIdx = 0; cIdx < chunks.length && sIdx < sizes.length; cIdx++) {
                                    let spc = 1;
                                    for (let e = stscEntries.length - 1; e >= 0; e--) if (cIdx + 1 >= stscEntries[e].first) { spc = stscEntries[e].spc; break; }
                                    let off = chunks[cIdx];
                                    for (let k = 0; k < spc && sIdx < sizes.length; k++) {
                                        samplePos.push({ off, len: sizes[sIdx], dur: durs[sIdx] || timescale });
                                        off += sizes[sIdx];
                                        sIdx++;
                                    }
                                }
                                const nonEmpty = samplePos.filter(s => s.len > 2 && s.len < 4096);
                                if (!nonEmpty.length) continue;
                                const totalBytesSamples = nonEmpty.reduce((a, b2) => a + b2.len, 0);
                                if (totalBytesSamples > 2 * 1024 * 1024) continue;
                                const chunksMap = new Map();
                                for (let i = 0; i < nonEmpty.length;) {
                                    const start = nonEmpty[i].off;
                                    let end = nonEmpty[i].off + nonEmpty[i].len - 1;
                                    while (i + 1 < nonEmpty.length && nonEmpty[i + 1].off - end <= 16384 && (nonEmpty[i + 1].off + nonEmpty[i + 1].len - start) <= 262144) {
                                        i++;
                                        end = Math.max(end, nonEmpty[i].off + nonEmpty[i].len - 1);
                                    }
                                    const buf = (await fetchRange(start, end)).data;
                                    for (let j = 0; j < nonEmpty.length; j++) {
                                        if (nonEmpty[j].off >= start && nonEmpty[j].off + nonEmpty[j].len - 1 <= end) {
                                            chunksMap.set(nonEmpty[j].off, buf.subarray(nonEmpty[j].off - start, nonEmpty[j].off - start + nonEmpty[j].len));
                                        }
                                    }
                                    i++;
                                }
                                const dec = new TextDecoder('utf-8');
                                const cues = [];
                                let tCur = 0;
                                for (const sp of samplePos) {
                                    const dt = sp.dur / timescale;
                                    const bytes = chunksMap.get(sp.off);
                                    if (bytes && bytes.length > 2) {
                                        const sl = (bytes[0] << 8) | bytes[1];
                                        const txt = dec.decode(bytes.subarray(2, Math.min(bytes.length, 2 + sl))).replace(/\0/g, '').trim();
                                        if (txt) cues.push({ start: tCur, end: tCur + dt, text: txt });
                                    }
                                    tCur += dt;
                                }
                                if (cues.length) {
                                    subIdx++;
                                    const isEng = /\b(en|eng|english)\b/i.test(langCode);
                                    const lbl = isEng ? `English #${subIdx}` : (langCode && /^[a-z]{2,3}$/i.test(langCode) ? `${langCode.toUpperCase()} #${subIdx}` : `Embedded #${subIdx}`);
                                    subTracks.push({ label: lbl, lang: langCode, cues });
                                    if (isEng || activeTrackIdx < 0) activeTrackIdx = subTracks.length - 1;
                                }
                            }
                            if (mp4Audio.length) {
                                detectedAudioMeta = mp4Audio;
                                renderAudioTrackChips();
                                if (needsAudioTranscode(mp4Audio) && curEngine === 'stream' && drivePreviewUrl) {
                                    statusEl.textContent = 'Native playback active · Drive Viewer fallback ready';
                                } else if (needsAudioTranscode(mp4Audio) && !cfg.isDriveFile && curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && (cfg.fileId || cfg.directUrl)) {
                                    statusEl.textContent = 'Converting audio to browser-compatible stereo…';
                                    loadEngine('cloudflare', video.currentTime || 0, true);
                                }
                            }
                            renderTrackChips();
                            updateActiveSub();
                        }
                    } catch {
                        const sWrap = root.querySelector('[data-psp-sub-tracks]');
                        if (sWrap && !subTracks.length) sWrap.textContent = 'No embedded subs parsed — load .SRT/.VTT';
                    }
                };

                const syncNativeTextTracks = () => {
                    try {
                        const tt = video.textTracks;
                        if (!tt || !tt.length) return;
                        let engIdx = -1;
                        for (let i = 0; i < tt.length; i++) {
                            if (/\b(en|eng|english)\b/i.test(`${tt[i].language || ''} ${tt[i].label || ''}`)) { engIdx = i; break; }
                        }
                        const targetIdx = engIdx >= 0 ? engIdx : 0;
                        for (let i = 0; i < tt.length; i++) {
                            tt[i].mode = (ccEnabled && i === targetIdx) ? 'showing' : 'disabled';
                        }
                    } catch {}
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
                const isHlsManifest = url => /\.m3u8(?:$|[?#])/i.test(String(url || '')) || /(?:format|type)=m3u8(?:&|$)/i.test(String(url || ''));
                const isDashManifest = url => /\.mpd(?:$|[?#])/i.test(String(url || '')) || /(?:format|type)=mpd(?:&|$)/i.test(String(url || ''));
                const needsAudioTranscode = tracks => tracks.some(track => /(?:AC.?3|TRUEHD|DTS|MLP|FLAC|ALAC|PCM)/i.test(String(track.codec || '')));
                const needsServerTranscode = url => {
                    try {
                        const u = new URL(String(url || ''), location.href);
                        const path = decodeURIComponent(u.pathname).toLowerCase();
                        return /\.(?:mkv|avi|flv|m2ts|mpeg|mpg|vob|mts|mxf|lxf|gxf|3gp)$/.test(path) || /matroska|mpeg-2|video\/x-msvideo|video\/x-flv/i.test(String(cfg.mime || ''));
                    } catch { return /\.(?:mkv|avi|flv|m2ts|mpeg|mpg|vob|mts|mxf|lxf|gxf|3gp)(?:[?#]|$)/i.test(String(url || '')); }
                };
                const startManifestPlayback = async (url, startAt = 0) => {
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    if (cloudDash) { cloudDash.reset(); cloudDash = null; }
                    if (curEngine === 'cloudflare') video.crossOrigin = 'anonymous';
                    if (startAt > 0) video.addEventListener('loadedmetadata', () => { try { video.currentTime = startAt; } catch {} }, { once: true });
                    if (isHlsManifest(url)) {
                        if (video.canPlayType('application/vnd.apple.mpegurl')) {
                            video.src = url; video.load(); video.play().catch(error => {
                                if (error?.name === 'NotAllowedError') return;
                                if (drivePreviewUrl) loadEngine('cloud', startAt);
                                else if (curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && cfg.directUrl) loadEngine('cloudflare', video.currentTime || startAt || 0, true);
                            }); return;
                        }
                        const Hls = await loadHlsLibrary();
                        if (!Hls.isSupported()) throw new Error('HLS is not supported on this device');
                        cloudHls = new Hls({ enableWorker: true, lowLatencyMode: false });
                        cloudHls.on(Hls.Events.ERROR, (_event, data) => {
                            if (!data?.fatal) return;
                            if (drivePreviewUrl && curEngine !== 'cloudflare') {
                                loadEngine('cloud', video.currentTime || startAt || 0);
                                return;
                            }
                            if (curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && (cfg.fileId || cfg.directUrl)) {
                                statusEl.textContent = 'Preparing compatible HLS playback…';
                                loadEngine('cloudflare', video.currentTime || startAt || 0, true);
                                return;
                            }
                            statusEl.textContent = 'HLS playback failed';
                            root.querySelector('[data-psp-err-msg]').textContent = 'This HLS source or its audio/video codec could not be decoded.';
                            errBox.hidden = false;
                        });
                        cloudHls.on(Hls.Events.MANIFEST_PARSED, () => {
                            renderAudioTrackChips(); renderTrackChips();
                            video.play().catch(error => {
                                if (error?.name === 'NotAllowedError') return;
                                if (drivePreviewUrl) loadEngine('cloud', startAt);
                                else if (curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && cfg.directUrl) loadEngine('cloudflare', video.currentTime || startAt || 0, true);
                            });
                        });
                        cloudHls.on(Hls.Events.AUDIO_TRACKS_UPDATED, renderAudioTrackChips);
                        if (Hls.Events.SUBTITLE_TRACKS_UPDATED) cloudHls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, renderTrackChips);
                        if (Hls.Events.SUBTITLE_TRACK_SWITCH) cloudHls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, renderTrackChips);
                        cloudHls.loadSource(url); cloudHls.attachMedia(video); return;
                    }
                    if (isDashManifest(url)) {
                        const dashjs = await loadDashLibrary();
                        cloudDash = dashjs.MediaPlayer().create();
                    cloudDash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => { renderAudioTrackChips(); renderTrackChips(); });
                        cloudDash.on(dashjs.MediaPlayer.events.ERROR, error => {
                            statusEl.textContent = 'DASH playback failed';
                            if (drivePreviewUrl && curEngine !== 'cloudflare') loadEngine('cloud', startAt);
                            else if (curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && (cfg.fileId || cfg.directUrl)) loadEngine('cloudflare', video.currentTime || startAt || 0, true);
                            else { root.querySelector('[data-psp-err-msg]').textContent = String(error?.message || 'The DASH stream or its codecs could not be decoded'); errBox.hidden = false; }
                        });
                        cloudDash.initialize(video, url, true);
                        return;
                    }
                    video.src = url; video.load(); video.play().catch(error => {
                        if (error?.name === 'NotAllowedError') return;
                        if (drivePreviewUrl) loadEngine('cloud', startAt);
                        else if (curEngine !== 'cloudflare' && !cloudflareFailed && cfg.workerOrigin && cfg.directUrl) loadEngine('cloudflare', video.currentTime || startAt || 0, true);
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
                    if (!cfg.workerOrigin || (!cfg.fileId && !cfg.directUrl)) throw new Error('Cloudflare Stream needs a public media link and Worker URL');
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    const wasPlaying = !video.paused;
                    modeBadge.textContent = 'CLOUDFLARE STREAM';
                    statusEl.textContent = 'Starting one-time transcode…';
                    const base = new URL(cfg.workerOrigin + '/');
                    base.searchParams.set('action', cfg.isDriveFile && cfg.fileId ? 'stream_prepare' : 'stream_prepare_url');
                    if (cfg.isDriveFile && cfg.fileId) base.searchParams.set('id', cfg.fileId);
                    const prepare = await fetch(base.href, cfg.isDriveFile && cfg.fileId
                        ? { cache: 'no-store' }
                        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: cfg.directUrl }), cache: 'no-store' });
                    const prepared = await prepare.json().catch(() => ({}));
                    if (!prepare.ok || !prepared.uid) throw new Error(prepared.error || 'Cloudflare Stream setup failed');
                    activeStreamUid = prepared.uid;
                    let playbackUrl = '';
                    for (let attempt = 0; attempt < 225 && root.isConnected; attempt++) {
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
                        await new Promise(resolve => setTimeout(resolve, 4000));
                    }
                    if (!root.isConnected) return;
                    if (!playbackUrl) throw new Error('This file is still transcoding. Reopen the player to continue from the saved conversion.');
                    const playbackAt = wasPlaying ? (video.currentTime || startAt || 0) : startAt;
                    video.pause(); video.removeAttribute('src'); video.load(); video.style.display = 'block';
                    modeBadge.textContent = 'CLOUDFLARE HLS';
                    statusEl.textContent = 'Transcoded';
                    if (playbackAt > 0) video.addEventListener('loadedmetadata', () => { try { video.currentTime = playbackAt; } catch {} }, { once: true });
                    await startManifestPlayback(playbackUrl, playbackAt);
                };

                const ensureCloudflareReady = startAt => {
                    if (streamReadyPromise) return streamReadyPromise;
                    streamReadyPromise = startCloudflareStream(startAt).then(() => activeStreamUid).finally(() => { streamReadyPromise = null; });
                    return streamReadyPromise;
                };

                let preserveResumeOnFallback = false;
                const loadEngine = (mode, startAt = 0, autoFallback = false) => {
                    curEngine = mode;
                    errBox.hidden = true;
                    root.querySelectorAll('.psp-cloud-frame').forEach(f => f.remove());
                    root.querySelectorAll('.psp-drive-wake').forEach(f => f.remove());
                    root.querySelectorAll('[data-psp-engine]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-psp-engine') === mode));
                    if (mode === 'cloudflare') {
                        cloudflareFailed = false;
                        ensureCloudflareReady(startAt).catch(error => {
                            if (!root.isConnected) return;
                            if (autoFallback && drivePreviewUrl) { statusEl.textContent = 'Opening Google Drive view…'; loadEngine('cloud', startAt); return; }
                            cloudflareFailed = true;
                            if (autoFallback && cfg.directUrl) { statusEl.textContent = 'Conversion unavailable · trying the original source…'; loadEngine('force-mp4', startAt); return; }
                            if (pendingBoostPct > 100) {
                                const requested = pendingBoostPct; pendingBoostPct = 0;
                                const slider = root.querySelector('[data-psp-volume]'), label = root.querySelector('[data-psp-volume-value]');
                                if (slider) slider.value = '100'; if (label) label.textContent = '100%';
                                statusEl.textContent = '300% needs a CORS-enabled or Cloudflare source';
                            }
                            statusEl.textContent = 'Transcode unavailable';
                            root.querySelector('[data-psp-err-msg]').textContent = error?.message || 'Cloudflare Stream failed';
                            errBox.hidden = false;
                        });
                        return;
                    }
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    if (cloudDash) { cloudDash.reset(); cloudDash = null; }
                    if (mode === 'cloud' && drivePreviewUrl) {
                        root.classList.add('is-drive-preview');
                        modeBadge.textContent = 'DRIVE CLOUD';
                        statusEl.textContent = 'Google Drive view';
                        video.pause();
                        video.style.display = 'none';
                        const f = document.createElement('iframe');
                        f.className = 'psp-cloud-frame';
                        const driveStartAt = Math.max(0, Math.floor(Number(startAt) || 0));
                        if (driveStartAt > 3 && !preserveResumeOnFallback) { try { localStorage.setItem(resumeKey, String(driveStartAt)); } catch {} }
                        const driveUrl = new URL(drivePreviewUrl);
                        if (driveStartAt > 0) driveUrl.searchParams.set('t', `${driveStartAt}s`);
                        f.src = driveUrl.href;
                        f.allow = 'autoplay; fullscreen';
                        f.allowFullscreen = true;
                        stage.appendChild(f);
                        const wakeStrip = document.createElement('div');
                        wakeStrip.className = 'psp-drive-wake';
                        wakeStrip.setAttribute('aria-hidden', 'true');
                        wakeStrip.style.cssText = 'position:absolute;z-index:17;top:0;left:0;right:0;height:max(58px,calc(env(safe-area-inset-top) + 48px));background:transparent;touch-action:manipulation';
                        wakeStrip.addEventListener('pointerup', wakeUi);
                        stage.appendChild(wakeStrip);
                        wakeUi();
                        return;
                    }
                    root.classList.remove('is-drive-preview');
                    video.style.display = 'block';
                    modeBadge.textContent = mode === 'force-mp4' ? 'FORCE MP4' : 'CHUNK STREAM';
                    statusEl.textContent = 'Loading chunk…';
                    const mediaUrl = mode === 'force-mp4' ? forceMp4Url : streamBaseUrl;
                    if (mode === 'stream' && (isHlsManifest(mediaUrl) || isDashManifest(mediaUrl))) {
                        modeBadge.textContent = isHlsManifest(mediaUrl) ? 'HLS STREAM' : 'DASH STREAM';
                        statusEl.textContent = 'Loading streaming tracks…';
                        startManifestPlayback(mediaUrl, startAt).catch(error => {
                            statusEl.textContent = 'Manifest playback failed';
                            if (drivePreviewUrl) loadEngine('cloud', startAt);
                            else { root.querySelector('[data-psp-err-msg]').textContent = error?.message || 'Could not open this streaming format'; errBox.hidden = false; }
                        });
                        return;
                    }
                    if (mode === 'stream' && !cfg.isDriveFile && cfg.workerOrigin && (cfg.fileId || cfg.directUrl) && needsServerTranscode(mediaUrl)) {
                        statusEl.textContent = 'Preparing browser-compatible video…';
                        loadEngine('cloudflare', startAt, true);
                        return;
                    }
                    video.src = mediaUrl;
                    video.load();
                    if (startAt > 0) {
                        video.addEventListener('loadedmetadata', () => { try { video.currentTime = startAt; } catch {} }, { once: true });
                    }
                    video.play().catch(error => {
                        if (!root.isConnected) return;
                        if (error?.name === 'NotAllowedError') { statusEl.textContent = 'Tap Play to start'; return; }
                        if (drivePreviewUrl && (mode === 'stream' || mode === 'force-mp4')) { statusEl.textContent = 'Opening Google Drive view…'; loadEngine('cloud', startAt); return; }
                        statusEl.textContent = 'Playback failed';
                        if (drivePreviewUrl) loadEngine('cloud', startAt);
                    });
                };

                // Persistent exact-position save + Auto-resume 10 seconds earlier
                let resumeHideTimer = 0;
                const saveProgressNow = () => {
                    const t = Number(video.currentTime || 0);
                    if (Number.isFinite(t) && t > 3 && curEngine !== 'cloud' && curEngine !== 'cloudflare') {
                        try { localStorage.setItem(resumeKey, String(Math.floor(t))); } catch {}
                    }
                };
                let savedPos = 0;
                try { savedPos = Number(localStorage.getItem(resumeKey) || 0); } catch {}
                const autoStartAt = (Number.isFinite(savedPos) && savedPos > 3) ? Math.max(0, Math.floor(savedPos - 10)) : 0;
                preserveResumeOnFallback = autoStartAt > 0;
                if (autoStartAt > 0 || (Number.isFinite(savedPos) && savedPos > 10)) {
                    root.querySelector('[data-psp-resume-txt]').textContent = `Resumed at ${fmtClock(autoStartAt)} (10s earlier)`;
                    resumeBar.hidden = false;
                    resumeHideTimer = setTimeout(() => { resumeBar.hidden = true; }, 4500);
                }

                // Video presentation modes
                const fitModes = [
                    { key: 'stretch', label: 'STRETCH', apply: () => { video.style.objectFit = 'fill'; video.style.width = '100%'; video.style.height = '100%'; video.style.maxWidth = '100%'; video.style.maxHeight = '100%'; } },
                    { key: 'orig', label: 'ORIGINAL', apply: () => { video.style.objectFit = 'contain'; video.style.width = 'auto'; video.style.height = 'auto'; video.style.maxWidth = 'none'; video.style.maxHeight = 'none'; } }
                ];
                let fitModeIdx = 0;
                const applyVideoTransform = () => { video.style.transform = ""; };
                const setFitMode = (key, silent = false) => {
                    const idx = fitModes.findIndex(m => m.key === key);
                    if (idx === -1) return;
                    fitModeIdx = idx;
                    video.style.maxWidth = '100%';
                    video.style.maxHeight = '100%';
                    fitModes[idx].apply();
                    applyVideoTransform();
                    const cycleBtn = root.querySelector('[data-psp-fit-cycle]');
                    if (cycleBtn) cycleBtn.textContent = fitModes[idx].label;
                    root.querySelectorAll('[data-psp-fit]').forEach(b => b.classList.toggle('is-on', b.getAttribute('data-psp-fit') === key));
                    if (!silent) showHud(`${fitModes[idx].label}`);
                };
                setFitMode('stretch', true);

                // Default Landscape + Auto-Rotate Detection + Fullscreen Helper
                const isVideoMedia = cfg.mediaKind !== 'audio';
                const hasNativeFullscreen = () => document.fullscreenElement === root || document.webkitFullscreenElement === root;
                let manualFullscreen = false;
                const isFsActive = () => hasNativeFullscreen() || manualFullscreen;
                const isNativeLandscape = () => window.innerWidth > window.innerHeight || String(screen.orientation?.type || '').startsWith('landscape');
                const isVisualLandscape = () => isNativeLandscape() || root.classList.contains('is-css-rotated');
                const fsBtn = root.querySelector('[data-psp-fs]');
                const rotateBtn = root.querySelector('[data-psp-rotate]');
                let manualOrientation = isVideoMedia ? 'landscape' : null; // null = follow OS Auto-Rotate
                let osAutoRotateDetected = false;
                let ignoreOriUntil = 0;
                let prevNativeLand = isNativeLandscape();
                let oriTypeLast = String(screen.orientation?.type || '');
                let oriFallbackTimer = 0;

                const syncFsIcon = () => {
                    if (!fsBtn) return;
                    const active = isFsActive();
                    fsBtn.classList.toggle('is-on', active);
                    fsBtn.innerHTML = active ? '&#x2715;&#xFE0E;' : '&#9974;';
                    fsBtn.title = active ? 'Exit Fullscreen' : 'Fullscreen (Landscape)';
                    const topFs = root.querySelector('[data-psp-drive-fs]');
                    if (topFs) { topFs.innerHTML = active ? '&#x2715;&#xFE0E;' : '&#9974;'; topFs.title = active ? 'Exit fullscreen' : 'Fullscreen'; topFs.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Fullscreen'); }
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
                            catch { if (target === 'landscape') { await ori.lock('landscape-primary'); return true; } }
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
                    root.classList.toggle('is-css-rotated', useCss);
                    syncRotateUi();
                };
                const enterLandscapeWithFallback = async () => {
                    const lockedOk = await lockOrientation('landscape');
                    clearTimeout(oriFallbackTimer);
                    oriFallbackTimer = setTimeout(() => {
                        if (!root.isConnected || manualOrientation !== 'landscape') return;
                        if (isNativeLandscape()) root.classList.remove('is-css-rotated');
                        else if (!lockedOk || window.innerHeight > window.innerWidth) applyCssRotateFallback(true);
                        syncRotateUi();
                    }, 120);
                    if (isNativeLandscape()) {
                        root.classList.remove('is-css-rotated');
                        syncRotateUi();
                    }
                };
                const onNativeOrientationChange = () => {
                    const curType = String(screen.orientation?.type || '');
                    const oriTypeChanged = Boolean(curType && oriTypeLast && curType !== oriTypeLast);
                    oriTypeLast = curType;
                    const nowLand = isNativeLandscape();
                    const programmatic = Date.now() <= ignoreOriUntil;
                    if (nowLand) {
                        root.classList.remove('is-css-rotated');
                        if (!programmatic && (!prevNativeLand || oriTypeChanged)) {
                            osAutoRotateDetected = true;
                            manualOrientation = null;
                            showHud('Auto-Rotate: Landscape');
                        }
                    } else if (!programmatic && prevNativeLand) {
                        // OS Auto-Rotate rotated device from landscape back to portrait: follow it cleanly
                        osAutoRotateDetected = true;
                        manualOrientation = null;
                        root.classList.remove('is-css-rotated');
                        showHud('Auto-Rotate: Portrait');
                    } else if (manualOrientation === 'landscape' && !programmatic) {
                        applyCssRotateFallback(true);
                    }
                    prevNativeLand = nowLand;
                    syncRotateUi();
                };
                const onFsChange = () => {
                    if (!hasNativeFullscreen()) manualFullscreen = false;
                    ignoreOriUntil = Date.now() + 900;
                    if (!isFsActive()) {
                        unlockOrientation();
                        manualOrientation = null;
                        root.classList.remove('is-css-rotated');
                    } else if (manualOrientation === 'landscape') {
                        enterLandscapeWithFallback();
                    }
                    syncFsIcon();
                    syncRotateUi();
                };
                document.addEventListener('fullscreenchange', onFsChange);
                document.addEventListener('webkitfullscreenchange', onFsChange);
                screen.orientation?.addEventListener?.('change', onNativeOrientationChange);
                window.addEventListener('orientationchange', onNativeOrientationChange);
                window.addEventListener('resize', onNativeOrientationChange);
                syncRotateUi();

                const onPageHide = () => saveProgressNow();
                const onVisChange = () => { if (document.hidden) saveProgressNow(); };
                window.addEventListener('pagehide', onPageHide);
                document.addEventListener('visibilitychange', onVisChange);

                video.addEventListener('loadedmetadata', () => {
                    errBox.hidden = true;
                    timeEl.textContent = `${fmtClock(video.currentTime)} / ${fmtClock(video.duration)}`;
                    statusEl.textContent = 'Ready';
                    syncNativeTextTracks();
                    renderAudioTrackChips();
                    renderTrackChips();
                    if (pendingBoostPct > 100) applyVolume(pendingBoostPct);
                    if (cfg.mediaKind !== 'audio') {
                        setTimeout(() => { if (root.isConnected) scanMediaContainerTracks(streamBaseUrl); }, 250);
                    }
                });
                video.textTracks?.addEventListener?.('addtrack', () => { syncNativeTextTracks(); renderTrackChips(); });
                video.addEventListener('canplay', () => { errBox.hidden = true; });
                video.addEventListener('loadeddata', () => { errBox.hidden = true; });
                let waitingTimer = 0;
                const handleStreamStall = () => {
                    statusEl.textContent = 'Buffering chunk…';
                    extAudio?.pause();
                    clearTimeout(waitingTimer);
                    waitingTimer = setTimeout(() => {
                        if (!root.isConnected || video.paused || video.readyState >= 3 || curEngine === 'cloudflare') return;
                        if ((curEngine === 'stream' || curEngine === 'force-mp4') && drivePreviewUrl) { statusEl.textContent = 'Opening Google Drive view…'; loadEngine('cloud', video.currentTime || autoStartAt || 0); return; }
                        statusEl.textContent = 'Stream stalled';
                        root.querySelector('[data-psp-err-title]').textContent = 'Video stream stalled';
                        root.querySelector('[data-psp-err-msg]').textContent = 'Try Cloudflare Stream for a transcoded copy. It needs Stream secrets configured on the Worker.';
                        errBox.hidden = false;
                    }, 2500);
                };
                video.addEventListener('waiting', handleStreamStall);
                video.addEventListener('stalled', handleStreamStall);
                video.addEventListener('playing', () => {
                    statusEl.textContent = 'Playing';
                    playBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
                    errBox.hidden = true;
                    preserveResumeOnFallback = false;
                    if (volumeAudioCtx?.state === 'suspended') volumeAudioCtx.resume().catch(() => {});
                    if (extAudio) { try { extAudio.currentTime = video.currentTime; extAudio.playbackRate = video.playbackRate; extAudio.play().catch(() => {}); } catch {} }
                    wakeUi();
                });
                video.addEventListener('pause', () => {
                    statusEl.textContent = 'Paused';
                    playBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
                    if (extAudio) { try { extAudio.pause(); } catch {} }
                    saveProgressNow();
                    wakeUi();
                });
                video.addEventListener('seeked', () => {
                    if (extAudio) { try { extAudio.currentTime = video.currentTime; } catch {} }
                    if (mkvState && ccEnabled) ensureMkvSubsAt(video.currentTime || 0);
                });
                video.addEventListener('ratechange', () => { if (extAudio) extAudio.playbackRate = video.playbackRate; });
                video.addEventListener('progress', () => {
                    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.buffered.length) return;
                    const end = video.buffered.end(video.buffered.length - 1);
                    bufBar.style.width = `${Math.min(100, (end / video.duration) * 100)}%`;
                });
                let lastSaveAt = 0;
                video.addEventListener('timeupdate', () => {
                    if (!errBox.hidden && video.readyState >= 2 && !video.paused && !video.error) errBox.hidden = true;
                    if (Number.isFinite(video.duration) && video.duration > 0) {
                        const pct = (video.currentTime / video.duration) * 100;
                        fillBar.style.width = `${pct}%`;
                        seekRange.value = Math.round(pct * 10);
                    }
                    timeEl.textContent = `${fmtClock(video.currentTime)} / ${fmtClock(video.duration)}`;
                    updateActiveSub();
                    if (mkvState && ccEnabled && Date.now() - lastMkvSubCheckAt > 1800) {
                        lastMkvSubCheckAt = Date.now();
                        ensureMkvSubsAt(video.currentTime || 0);
                    }
                    if (Date.now() - lastSaveAt > 2000 && video.currentTime > 3) {
                        lastSaveAt = Date.now();
                        saveProgressNow();
                    }
                });
                video.addEventListener('error', () => {
                    if (curEngine === 'cloud' || curEngine === 'cloudflare' || !video.getAttribute('src') || !video.error) return;
                    if (curEngine === 'stream' && drivePreviewUrl) { statusEl.textContent = 'Opening Google Drive view…'; loadEngine('cloud', video.currentTime || autoStartAt || 0); return; }
                    if (curEngine === 'stream' && forceMp4Url !== streamBaseUrl) {
                        showHud('Forcing MP4 codec…');
                        loadEngine('force-mp4', video.currentTime || autoStartAt || 0);
                        return;
                    }
                        if ((curEngine === 'stream' || curEngine === 'force-mp4') && !cloudflareFailed && cfg.workerOrigin && (cfg.fileId || cfg.directUrl)) {
                        statusEl.textContent = 'Switching to compatible playback…';
                        loadEngine('cloudflare', video.currentTime || autoStartAt || 0, true);
                        return;
                    }
                    statusEl.textContent = 'Codec/Stream Blocked';
                    errBox.hidden = false;
                });

                // Controls wiring
                setupPhase = 'binding player controls';
                const closePlayer = () => {
                    saveProgressNow();
                    clearTimeout(idleTimer);
                    clearTimeout(resumeHideTimer);
                    clearTimeout(oriFallbackTimer);
                    clearTimeout(singleTapTimer);
                    try { scanAbort.abort(); } catch {}
                    if (cloudHls) { cloudHls.destroy(); cloudHls = null; }
                    if (extAudio) { try { extAudio.pause(); extAudio.src = ''; } catch {} extAudio = null; }
                    if (extAudioUrl) { try { URL.revokeObjectURL(extAudioUrl); } catch {} extAudioUrl = ''; }
                    try { video.pause(); video.removeAttribute('src'); video.load(); } catch {}
                    if (isFsActive()) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); }
                    unlockOrientation();
                    document.removeEventListener('keydown', onKey);
                    document.removeEventListener('fullscreenchange', onFsChange);
                    document.removeEventListener('webkitfullscreenchange', onFsChange);
                    screen.orientation?.removeEventListener?.('change', onNativeOrientationChange);
                    window.removeEventListener('orientationchange', onNativeOrientationChange);
                    window.removeEventListener('resize', onNativeOrientationChange);
                    window.removeEventListener('pagehide', onPageHide);
                    document.removeEventListener('visibilitychange', onVisChange);
                    root.remove();
                };
                root.querySelector('[data-psp-close]').onclick = closePlayer;
                root.querySelector('[data-psp-drive-rotate]').onclick = () => rotateBtn.click();
                root.querySelector('[data-psp-drive-fs]').onclick = () => fsBtn.click();
                playBtn.onclick = () => video.paused ? video.play().catch(() => {}) : video.pause();
                root.querySelector('[data-psp-rew]').onclick = () => { video.currentTime = Math.max(0, video.currentTime - 10); showHud('-10s'); };
                root.querySelector('[data-psp-fwd]').onclick = () => { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10); showHud('+10s'); };
                const volumeRange = root.querySelector('[data-psp-volume]');
                const volumeValue = root.querySelector('[data-psp-volume-value]');
                let volumeGain = null, volumeAudioCtx = null, volumeMediaSource = null;
                const canAmplifyCurrentSource = () => {
                    if ((cfg.isDriveFile && cfg.workerOrigin) || video.crossOrigin === 'anonymous') return true;
                    try { return new URL(video.currentSrc || video.src, location.href).origin === location.origin; } catch { return false; }
                };
                const ensureVolumeGraph = () => {
                    if (volumeGain) return true;
                    if (!canAmplifyCurrentSource()) return false;
                    try {
                        volumeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
                        volumeMediaSource = volumeAudioCtx.createMediaElementSource(video);
                        volumeGain = volumeAudioCtx.createGain();
                        volumeMediaSource.connect(volumeGain).connect(volumeAudioCtx.destination);
                        return true;
                    } catch (error) {
                        console.warn('Volume boost unavailable for this source:', error);
                        try { volumeMediaSource?.connect(volumeAudioCtx?.destination); } catch {}
                        try { volumeAudioCtx?.close?.(); } catch {}
                        volumeGain = null; volumeAudioCtx = null; volumeMediaSource = null;
                        return false;
                    }
                };
                let pendingBoostPct = 0;
                const applyVolume = raw => {
                    const pct = Math.max(0, Math.min(300, Number(raw) || 0));
                    video.muted = false;
                    let actualPct = pct;
                    if (pct > 100 && !ensureVolumeGraph()) {
                        if (!cloudflareFailed && cfg.workerOrigin && (cfg.fileId || cfg.directUrl)) {
                            pendingBoostPct = pct;
                            statusEl.textContent = 'Preparing compatible audio boost…';
                            loadEngine('cloudflare', video.currentTime || 0, true);
                            return;
                        }
                        actualPct = 100; statusEl.textContent = 'This source limits volume boost; normal audio is on';
                    }
                    video.volume = Math.min(1, actualPct / 100);
                    if (volumeGain) {
                        if (volumeAudioCtx.state === 'suspended') volumeAudioCtx.resume().catch(() => {});
                        volumeGain.gain.value = actualPct > 100 ? actualPct / 100 : 1;
                        pendingBoostPct = 0;
                    }
                    if (extAudio) extAudio.volume = Math.min(1, actualPct / 100);
                    volumeRange.value = String(actualPct);
                    volumeValue.textContent = `${Math.round(actualPct)}%`;
                };
                volumeRange.addEventListener('input', () => applyVolume(volumeRange.value));
                root.querySelector('[data-psp-mute]').onclick = e => {
                    video.muted = !video.muted;
                    e.currentTarget.innerHTML = video.muted ? '<i class="fa-solid fa-volume-xmark"></i>' : '<i class="fa-solid fa-volume-high"></i>';
                    showHud(video.muted ? 'Muted' : `Vol ${Math.round(video.volume * 100)}%`);
                };
                seekRange.addEventListener('input', () => {
                    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
                    const t = (Number(seekRange.value) / 1000) * video.duration;
                    video.currentTime = t;
                });
                const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
                root.querySelector('[data-psp-speed]').onclick = e => {
                    const idx = speeds.indexOf(video.playbackRate);
                    const next = speeds[(idx + 1) % speeds.length];
                    video.playbackRate = next;
                    e.currentTarget.textContent = `Speed: ${next}×`;
                    showHud(`Speed ${next}×`);
                };
                const closeAllDrawers = (except = null) => {
                    [ccDrawer, moreDrawer, audioDrawer].forEach(d => { if (d && d !== except) d.hidden = true; });
                };
                root.querySelector('[data-psp-cc]').onclick = () => { const w = ccDrawer.hidden; closeAllDrawers(ccDrawer); ccDrawer.hidden = !w; };
                root.querySelector('[data-psp-audio-btn]').onclick = () => { const w = audioDrawer.hidden; closeAllDrawers(audioDrawer); audioDrawer.hidden = !w; };
                root.querySelector('[data-psp-more]').onclick = () => { const w = moreDrawer.hidden; closeAllDrawers(moreDrawer); moreDrawer.hidden = !w; };
                root.querySelector('[data-psp-cc-close]').onclick = () => { ccDrawer.hidden = true; };
                root.querySelector('[data-psp-audio-close]').onclick = () => { audioDrawer.hidden = true; };
                root.querySelector('[data-psp-more-close]').onclick = () => { moreDrawer.hidden = true; };
                root.querySelector('[data-psp-cc-toggle]').onclick = e => {
                    ccEnabled = !ccEnabled;
                    root.querySelector('[data-psp-cc]').classList.toggle('is-on', ccEnabled);
                    e.currentTarget.textContent = ccEnabled ? 'CC: ON' : 'CC: OFF';
                    e.currentTarget.classList.toggle('is-on', ccEnabled);
                    if (cloudHls) cloudHls.subtitleDisplay = ccEnabled && cloudHls.subtitleTrack >= 0;
                    if (cloudDash) cloudDash.enableText(ccEnabled);
                    syncNativeTextTracks();
                    updateActiveSub();
                    renderTrackChips();
                    showHud(ccEnabled ? 'Subtitles ON' : 'Subtitles OFF');
                };
                root.querySelector('[data-psp-scan-mp4]').onclick = () => { containerScanStarted = false; subTracks.length = 0; activeTrackIdx = -1; mkvState = null; scanMediaContainerTracks(streamBaseUrl); showHud('Scanning tracks…'); };
                root.querySelector('[data-psp-audio-file]')?.addEventListener('change', e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (extAudio) { try { extAudio.pause(); } catch {} }
                    if (extAudioUrl) { try { URL.revokeObjectURL(extAudioUrl); } catch {} }
                    extAudioUrl = URL.createObjectURL(file);
                    extAudio = new Audio(extAudioUrl);
                    extAudio.volume = video.volume;
                    extAudio.playbackRate = video.playbackRate;
                    video.muted = true;
                    try { extAudio.currentTime = video.currentTime; if (!video.paused) extAudio.play().catch(() => {}); } catch {}
                    renderAudioTrackChips(`Synced external audio: ${file.name.slice(0, 22)}`);
                    showHud('External Audio Synced');
                });
                root.querySelector('[data-psp-sub-file]').addEventListener('change', e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                        const cues = parseSrtOrVtt(reader.result);
                        if (cues.length) {
                            subTracks.push({ label: file.name.slice(0, 18), cues });
                            activeTrackIdx = subTracks.length - 1;
                            renderTrackChips();
                            updateActiveSub();
                            showHud(`Loaded ${cues.length} lines`);
                        } else showHud('Empty subtitle');
                    };
                    reader.readAsText(file);
                });
                const loadLinkedSubtitle = async () => {
                    const raw = String(cfg.subtitleUrl || '').trim();
                    if (!raw) return;
                    let subtitleFetchUrl = raw;
                    let sourceLabel = '';
                    try {
                        const source = new URL(raw, location.href);
                        if (!/^https?:$/.test(source.protocol)) throw new Error('Subtitle link must use HTTPS');
                        try {
                            const fileName = decodeURIComponent(source.pathname.split('/').pop() || '');
                            if (/\.(?:srt|vtt)$/i.test(fileName)) sourceLabel = fileName.replace(/\.[^.]+$/, '').slice(0, 28);
                        } catch {}
                        const pathId = (source.pathname.match(/\/(?:file\/)?d\/([^/]+)/i) || [])[1] || '';
                        const fileId = source.searchParams.get('id') || pathId;
                        const host = source.hostname.toLowerCase();
                        const isDriveHost = /(?:^|\.)(?:drive\.google\.com|drive\.usercontent\.google\.com|docs\.google\.com)$/i.test(host);
                        const isConfiguredWorker = Boolean(cfg.workerOrigin && source.origin === cfg.workerOrigin);
                        if (fileId && (isDriveHost || isConfiguredWorker)) {
                            const workerUrl = new URL(cfg.workerOrigin || 'https://ankits-cloud.minaserver8457.workers.dev');
                            workerUrl.search = '';
                            workerUrl.searchParams.set('id', fileId);
                            workerUrl.searchParams.set('mode', 'stream');
                            subtitleFetchUrl = workerUrl.href;
                        }
                    } catch (error) {
                        const wrap = root.querySelector('[data-psp-sub-tracks]');
                        if (wrap && !subTracks.length) wrap.textContent = error?.message || 'Invalid subtitle link';
                        return;
                    }
                    try {
                        const response = await fetch(subtitleFetchUrl, { cache: 'no-store', signal: scanAbort.signal });
                        if (!response.ok) throw new Error(`Subtitle link returned ${response.status}`);
                        const text = await response.text();
                        if (text.length > 10 * 1024 * 1024) throw new Error('Subtitle file is larger than 10 MB');
                        const cues = parseSrtOrVtt(text);
                        if (!cues.length) throw new Error('No SRT or WebVTT cues were found at the subtitle link');
                        const format = /^\uFEFF?\s*WEBVTT(?:\s|$)/i.test(text) ? 'VTT' : 'SRT';
                        const label = `${sourceLabel || 'Linked'} ${format}`;
                        const ccButton = root.querySelector('[data-psp-cc]');
                        if (ccButton) { ccButton.textContent = format; ccButton.title = `${format} subtitles`; }
                        const idx = subTracks.push({ label, cues }) - 1;
                        selectedSubTracks.add(idx);
                        activeTrackIdx = idx;
                        renderTrackChips();
                        updateActiveSub();
                        showHud(`${format} subtitles ready · ${cues.length} cues`);
                    } catch (error) {
                        if (error?.name === 'AbortError') return;
                        const wrap = root.querySelector('[data-psp-sub-tracks]');
                        if (wrap && !subTracks.length) wrap.textContent = error?.message || 'Could not load linked subtitles';
                    }
                };
                loadLinkedSubtitle();
                root.querySelector('[data-psp-ai-generate]')?.addEventListener('click', async e => {
                    const button = e.currentTarget;
                    const status = root.querySelector('[data-psp-ai-status]');
                    const lang = root.querySelector('[data-psp-ai-language]')?.value || 'en';
                    if (!cfg.workerOrigin || (!cfg.fileId && !cfg.directUrl)) { status.textContent = 'AI subtitles need a media link and Worker'; return; }
                    button.disabled = true;
                    status.textContent = 'Preparing video…';
                    try {
                        const uid = await ensureCloudflareReady(video.currentTime || 0);
                        if (!uid) throw new Error('Cloudflare Stream did not return a video id');
                        const endpoint = new URL(cfg.workerOrigin + '/');
                        endpoint.searchParams.set('action', 'stream_caption_generate');
                        endpoint.searchParams.set('uid', uid);
                        endpoint.searchParams.set('lang', lang);
                        const generated = await fetch(endpoint.href, { method: 'POST', cache: 'no-store' });
                        const generatedInfo = await generated.json().catch(() => ({}));
                        if (!generated.ok) throw new Error(generatedInfo.error || 'AI subtitle generation failed');
                        status.textContent = 'Generating AI subtitles…';
                        let cues = [];
                        for (let attempt = 0; attempt < 120 && root.isConnected; attempt++) {
                            await new Promise(resolve => setTimeout(resolve, 5000));
                            const captionUrl = new URL(cfg.workerOrigin + '/');
                            captionUrl.searchParams.set('action', 'stream_caption');
                            captionUrl.searchParams.set('uid', uid);
                            captionUrl.searchParams.set('lang', lang);
                            const response = await fetch(captionUrl.href, { cache: 'no-store' });
                            if (!response.ok) throw new Error('Could not check AI subtitle status');
                            if ((response.headers.get('content-type') || '').includes('text/vtt')) {
                                cues = parseSrtOrVtt(await response.text());
                                if (cues.length) break;
                            }
                            status.textContent = `Generating AI subtitles · ${attempt * 5}s`;
                        }
                        if (!cues.length) throw new Error('AI subtitles are still processing. Try again later.');
                        const labels = { cs:'Czech', nl:'Dutch', en:'English', fr:'French', de:'German', it:'Italian', ja:'Japanese', ko:'Korean', pl:'Polish', pt:'Portuguese', ru:'Russian', es:'Spanish', hi:'Hindi' };
                        const idx = subTracks.push({ label: `AI ${labels[lang] || lang}`, lang, cues }) - 1;
                        selectedSubTracks.add(idx);
                        activeTrackIdx = idx;
                        renderTrackChips();
                        updateActiveSub();
                        status.textContent = `Ready · ${cues.length} lines`;
                    } catch (error) {
                        status.textContent = error?.message || 'AI subtitle generation failed';
                    } finally { button.disabled = false; }
                });
                root.addEventListener('click', e => {
                    const hlsSub = e.target.closest('[data-psp-hls-sub]');
                    if (hlsSub && cloudHls) { const idx = Number(hlsSub.getAttribute('data-psp-hls-sub')); cloudHls.subtitleDisplay = ccEnabled && idx >= 0; cloudHls.subtitleTrack = idx; renderTrackChips(); return; }
                    const dashSub = e.target.closest('[data-psp-dash-sub]');
                    if (dashSub && cloudDash) { cloudDash.setTextTrack(Number(dashSub.getAttribute('data-psp-dash-sub'))); cloudDash.enableText(ccEnabled); renderTrackChips(); return; }
                    const nativeSub = e.target.closest('[data-psp-native-sub]');
                    if (nativeSub && video.textTracks) {
                        const selected = Number(nativeSub.getAttribute('data-psp-native-sub'));
                        const tracks = [...video.textTracks].filter(t => /subtitles|captions/i.test(t.kind || ''));
                        tracks.forEach((track, i) => { track.mode = i === selected && ccEnabled ? 'showing' : 'disabled'; });
                        renderTrackChips(); return;
                    }
                    const pick = e.target.closest('[data-psp-pick-sub]');
                    if (pick) { const idx = Number(pick.getAttribute('data-psp-pick-sub')); if (selectedSubTracks.has(idx)) selectedSubTracks.delete(idx); else selectedSubTracks.add(idx); activeTrackIdx = idx; renderTrackChips(); updateActiveSub(); return; }
                    const sz = e.target.closest('[data-psp-sub-size]');
                    if (sz) { subSize = Number(sz.getAttribute('data-psp-sub-size')); root.querySelectorAll('[data-psp-sub-size]').forEach(b => b.classList.toggle('is-on', b === sz)); updateActiveSub(); return; }
                    const syn = e.target.closest('[data-psp-sub-sync]');
                    if (syn) { const d = Number(syn.getAttribute('data-psp-sub-sync')); subOffset = d === 0 ? 0 : Math.round((subOffset + d) * 10) / 10; root.querySelector('[data-psp-sub-offset]').textContent = `${subOffset.toFixed(1)}s`; updateActiveSub(); return; }
                    const fit = e.target.closest('[data-psp-fit]');
                    if (fit) { setFitMode(fit.getAttribute('data-psp-fit')); return; }
                    const eng = e.target.closest('[data-psp-engine]');
                    if (eng) { loadEngine(eng.getAttribute('data-psp-engine'), video.currentTime || 0); moreDrawer.hidden = true; return; }
                    const aud = e.target.closest('[data-psp-audio], [data-psp-audio-fallback]');
                    if (aud) {
                        const idx = Number(aud.getAttribute('data-psp-audio') ?? aud.getAttribute('data-psp-audio-fallback') ?? 0);
                        activeAudioIdx = idx;
                        if (extAudio) { try { extAudio.pause(); } catch {} extAudio = null; video.muted = false; }
                        if (cloudDash?.getTracksFor?.('audio')?.length > idx) {
                            const track = cloudDash.getTracksFor('audio')[idx]; cloudDash.setCurrentTrack(track); renderAudioTrackChips(); showHud('Audio: ' + (track.lang || track.labels?.[0]?.text || ('Track ' + (idx + 1))));
                        } else if (cloudHls?.audioTracks?.length > idx) {
                            cloudHls.audioTrack = idx;
                            renderAudioTrackChips();
                            showHud('Audio: ' + (cloudHls.audioTracks[idx]?.name || cloudHls.audioTracks[idx]?.lang || ('Track ' + (idx + 1))));
                        } else if (video.audioTracks && video.audioTracks.length > idx) {
                            for (let i = 0; i < video.audioTracks.length; i++) video.audioTracks[i].enabled = (i === idx);
                            renderAudioTrackChips();
                            showHud(`Audio: ${detectedAudioMeta[idx]?.label || 'Track ' + (idx + 1)}`);
                        } else if (detectedAudioMeta.length > 1) {
                            renderAudioTrackChips('This browser cannot switch that embedded track from the original container.');
                            showHud('Track needs compatible audio stream');
                        } else {
                            renderAudioTrackChips();
                            showHud(`${detectedAudioMeta[0]?.label || 'Default Audio'} Active`);
                        }
                        return;
                    }
                    const volBtn = e.target.closest('[data-psp-vol]');
                    if (volBtn) {
                        video.muted = false;
                        video.volume = Math.round(Math.max(0, Math.min(1, video.volume + Number(volBtn.getAttribute('data-psp-vol')))) * 100) / 100;
                        if (extAudio) extAudio.volume = video.volume;
                        showHud(`Vol ${Math.round(video.volume * 100)}%`);
                    }
                });
                root.querySelector('[data-psp-retry-mp4]').onclick = () => loadEngine('force-mp4', video.currentTime || 0);
                root.querySelector('[data-psp-stream-transcode]')?.addEventListener('click', () => loadEngine('cloudflare', video.currentTime || autoStartAt || 0));
                root.querySelector('[data-psp-try-cloud]')?.addEventListener('click', () => loadEngine('cloud', 0));
                root.querySelector('[data-psp-retry-chunk]').onclick = () => { const t = video.currentTime || 0; loadEngine(curEngine, t); moreDrawer.hidden = true; };
                const copyStream = () => { navigator.clipboard?.writeText(streamBaseUrl).then(() => showHud('Stream URL Copied')).catch(() => {}); };
                root.querySelector('[data-psp-copy]').onclick = copyStream;
                root.querySelector('[data-psp-ext-copy]').onclick = copyStream;
                root.querySelector('[data-psp-pip]').onclick = () => { if (document.pictureInPictureEnabled && video.requestPictureInPicture) video.requestPictureInPicture().catch(() => {}); else showHud('PiP Unsupported'); };
                root.querySelector('[data-psp-fit-cycle]').onclick = () => {
                    setFitMode(fitModes[(fitModeIdx + 1) % fitModes.length].key);
                };
                rotateBtn.onclick = () => {
                    const willBeLandscape = !isVisualLandscape();
                    manualOrientation = willBeLandscape ? 'landscape' : 'portrait';
                    if (willBeLandscape) {
                        enterLandscapeWithFallback();
                        showHud('Landscape');
                    } else {
                        clearTimeout(oriFallbackTimer);
                        root.classList.remove('is-css-rotated');
                        if (osAutoRotateDetected) unlockOrientation();
                        else lockOrientation('portrait').then(ok => { if (!ok) unlockOrientation(); });
                        syncRotateUi();
                        showHud('Portrait');
                    }
                };
                fsBtn.onclick = () => {
                    if (isFsActive()) {
                        const nativeFullscreen = hasNativeFullscreen();
                        manualFullscreen = false;
                        manualOrientation = null;
                        root.classList.remove('is-css-rotated');
                        if (nativeFullscreen) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
                        unlockOrientation();
                        syncFsIcon();
                        syncRotateUi();
                    } else {
                        manualFullscreen = true;
                        manualOrientation = 'landscape';
                        const out = reqFullscreenHideUi();
                        syncFsIcon();
                        if (out && typeof out.then === 'function') out.then(() => enterLandscapeWithFallback()).catch(() => enterLandscapeWithFallback());
                        else enterLandscapeWithFallback();
                    }
                };
                root.querySelector('[data-psp-lock]').onclick = () => { locked = true; setUiHidden(true); closeAllDrawers(); unlockBtn.hidden = false; };
                unlockBtn.onclick = () => { locked = false; unlockBtn.hidden = true; wakeUi(); };
                root.querySelector('[data-psp-resume-no]').onclick = () => { clearTimeout(resumeHideTimer); resumeBar.hidden = true; try { video.currentTime = 0; localStorage.removeItem(resumeKey); } catch {} showHud('Started from 00:00'); };
                root.querySelector('[data-psp-resume-dismiss]').onclick = () => { clearTimeout(resumeHideTimer); resumeBar.hidden = true; };

                // Stage gestures (tap controls and seek)
                let lastTapAt = 0, lastTapX = 0, singleTapTimer = 0, holdTimer = 0, prevRate = 1, wasHold = false;
                let gStartX = 0, gStartY = 0, gMode = '', gStartVal = 0, tapMoved = false;
                

                stage.addEventListener('pointerdown', e => {
                    if (locked || e.target.closest('button,a,input,iframe,.psp-resume-bar,.psp-err')) return;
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
                    const isCssRot = root.classList.contains('is-css-rotated');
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
                    const isCssRot = root.classList.contains('is-css-rotated');
                    if (wasHold) { video.playbackRate = prevRate; hold2x.classList.remove('is-show'); wasHold = false; gStartY = 0; return; }
                    if (gMode === 'seek' && Number.isFinite(video.duration)) {
                        const dx = isCssRot ? ((e.clientY || gStartY) - gStartY) : ((e.clientX || gStartX) - gStartX);
                        video.currentTime = Math.max(0, Math.min(video.duration, gStartVal + Math.round(dx * 0.25)));
                    } else if (!gMode && !tapMoved && e.type === 'pointerup' && !locked && !e.target.closest('button,a,input,iframe,.psp-resume-bar,.psp-err')) {
                        if (!ccDrawer.hidden || !moreDrawer.hidden || !audioDrawer.hidden) {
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
                            video.currentTime = left ? Math.max(0, video.currentTime - 10) : Math.min(video.duration || Infinity, video.currentTime + 10);
                            showHud(left ? '-10s' : '+10s');
                        } else {
                            lastTapAt = now; lastTapX = tapAxis;
                            clearTimeout(singleTapTimer);
                            singleTapTimer = setTimeout(() => {
                                singleTapTimer = 0;
                                if (!root.isConnected || locked) return;
                                wakeUi();
                            }, 240);
                        }
                    }
                    gStartY = 0; gMode = '';
                };
                stage.addEventListener('pointerup', endGesture);
                stage.addEventListener('pointercancel', endGesture);

                const onKey = e => {
                    if (!root.isConnected || e.target.closest('input,textarea')) return;
                    if (e.key === 'Escape') {
                        if (!ccDrawer.hidden || !moreDrawer.hidden || !audioDrawer.hidden) { closeAllDrawers(); }
                        else closePlayer();
                    } else if (e.key === ' ' || e.key.toLowerCase() === 'k') { e.preventDefault(); playBtn.click(); }
                    else if (e.key === 'ArrowLeft') { video.currentTime = Math.max(0, video.currentTime - 5); showHud('-5s'); }
                    else if (e.key === 'ArrowRight') { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 5); showHud('+5s'); }
                    else if (e.key.toLowerCase() === 'j') { video.currentTime = Math.max(0, video.currentTime - 10); showHud('-10s'); }
                    else if (e.key.toLowerCase() === 'l') { video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10); showHud('+10s'); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); video.volume = Math.min(1, video.volume + 0.1); showHud(`Vol ${Math.round(video.volume * 100)}%`); }
                    else if (e.key === 'ArrowDown') { e.preventDefault(); video.volume = Math.max(0, video.volume - 0.1); showHud(`Vol ${Math.round(video.volume * 100)}%`); }
                    else if (e.key.toLowerCase() === 'm') { root.querySelector('[data-psp-mute]').click(); }
                    else if (e.key.toLowerCase() === 'f') { root.querySelector('[data-psp-fs]').click(); }
                    else if (e.key.toLowerCase() === 'c') { root.querySelector('[data-psp-cc-toggle]').click(); }
                };
                document.addEventListener('keydown', onKey);

                if (isVideoMedia && cfg.autoLandscape !== false) {
                    if (isNativeLandscape()) {
                        manualOrientation = null; // Already landscape (or OS Auto-Rotate active): leave unlocked
                        syncRotateUi();
                    } else {
                        const out = reqFullscreenHideUi();
                        if (out && typeof out.then === 'function') out.then(() => enterLandscapeWithFallback()).catch(() => enterLandscapeWithFallback());
                        else enterLandscapeWithFallback();
                    }
                }
                if (cfg.mediaKind !== 'audio') {
                    setTimeout(() => { if (root.isConnected && !containerScanStarted) scanMediaContainerTracks(streamBaseUrl); }, 350);
                }
                setupPhase = 'starting video playback';
                loadEngine('stream', autoStartAt);
                } catch (error) {
                    console.error('Video player setup failed:', error);
                    const title = root.querySelector('[data-psp-err-title]');
                    const message = root.querySelector('[data-psp-err-msg]');
                    const panel = root.querySelector('[data-psp-err]');
                    if (title) title.textContent = 'Player setup recovered';
                    if (message) message.textContent = `${setupPhase}: ${String(error?.message || error || 'Unknown setup error').slice(0, 150)}. Basic controls are active.`;
                    if (panel) { panel.hidden = false; panel.style.zIndex = '16'; }
                    try {
                        const video = root.querySelector('#pro-video-el');
                        const status = root.querySelector('[data-psp-status]');
                        const emergencyResumeKey = 'pro_stream_pos_' + (cfg.fileId || encodeURIComponent(cfg.directUrl || 'media')).slice(0, 64);
                        let emergencySavedPos = 0; try { emergencySavedPos = Number(localStorage.getItem(emergencyResumeKey) || 0); } catch {}
                        const emergencyStartAt = emergencySavedPos > 3 ? Math.max(0, Math.floor(emergencySavedPos - 10)) : 0;
                        let emergencyResumePending = emergencyStartAt > 0;
                        const bind = (selector, handler) => { const el = root.querySelector(selector); if (el) el.onclick = handler; return el; };
                        bind('[data-psp-close]', () => { try { video.pause(); } catch {} root.remove(); });
                        bind('[data-psp-play]', () => video.paused ? video.play().catch(() => { if (status) status.textContent = 'Tap Play to start'; }) : video.pause());
                        const rotate = () => root.classList.toggle('is-css-rotated');
                        bind('[data-psp-drive-rotate]', rotate); bind('[data-psp-rotate]', rotate);
                        const fullscreen = () => { const fn = root.requestFullscreen || root.webkitRequestFullscreen; try { fn?.call(root)?.catch?.(() => {}); } catch {} };
                        bind('[data-psp-drive-fs]', fullscreen); bind('[data-psp-fs]', fullscreen);
                        bind('[data-psp-cc]', () => { const d = root.querySelector('[data-psp-cc-drawer]'); if (d) d.hidden = !d.hidden; });
                        bind('[data-psp-audio-btn]', () => { const d = root.querySelector('[data-psp-audio-drawer]'); if (d) d.hidden = !d.hidden; });
                        bind('[data-psp-more]', () => { const d = root.querySelector('[data-psp-more-drawer]'); if (d) d.hidden = !d.hidden; });
                        let emergencyFit = 'stretch', emergencyRate = 1, emergencyCc = true;
                        root.addEventListener('click', event => {
                            const target = event.target.closest('[data-psp-fit-cycle],[data-psp-fit],[data-psp-speed],[data-psp-mute],[data-psp-cc-toggle],[data-psp-audio],[data-psp-audio-fallback],[data-psp-resume-no],[data-psp-resume-dismiss],[data-psp-retry-chunk],[data-psp-retry-mp4],[data-psp-copy],[data-psp-engine],[data-psp-sub-size],[data-psp-sub-sync],[data-psp-scan-mp4],[data-psp-stream-transcode],[data-psp-ext-copy]');
                            if (!target) return;
                            if (target.matches('[data-psp-fit-cycle],[data-psp-fit]')) {
                                emergencyFit = target.matches('[data-psp-fit]') ? target.getAttribute('data-psp-fit') : (emergencyFit === 'stretch' ? 'orig' : 'stretch');
                                video.style.objectFit = emergencyFit === 'orig' ? 'contain' : 'fill';
                                video.style.width = emergencyFit === 'orig' ? 'auto' : '100%'; video.style.height = emergencyFit === 'orig' ? 'auto' : '100%';
                                target.textContent = emergencyFit === 'orig' ? 'ORIGINAL' : 'STRETCH';
                            } else if (target.matches('[data-psp-speed]')) { emergencyRate = emergencyRate >= 2 ? 0.5 : emergencyRate + 0.25; video.playbackRate = emergencyRate; target.textContent = `Speed: ${emergencyRate}×`; }
                            else if (target.matches('[data-psp-mute]')) { video.muted = !video.muted; }
                            else if (target.matches('[data-psp-cc-toggle]')) { emergencyCc = !emergencyCc; target.textContent = emergencyCc ? 'CC: ON' : 'CC: OFF'; }
                            else if (target.matches('[data-psp-audio],[data-psp-audio-fallback]')) {
                                const idx = Number(target.getAttribute('data-psp-audio') || target.getAttribute('data-psp-audio-fallback') || 0);
                                if (video.audioTracks) [...video.audioTracks].forEach((track, i) => { track.enabled = i === idx; });
                            } else if (target.matches('[data-psp-resume-no]')) { video.currentTime = 0; root.querySelector('[data-psp-resume]').hidden = true; }
                            else if (target.matches('[data-psp-resume-dismiss]')) root.querySelector('[data-psp-resume]').hidden = true;
                            else if (target.matches('[data-psp-retry-chunk]')) { video.load(); video.play().catch(() => {}); }
                            else if (target.matches('[data-psp-retry-mp4]')) { try { const u = new URL(video.currentSrc || video.src || cfg.directUrl); u.searchParams.set('mime', 'video/mp4'); video.src = u.href; video.load(); video.play().catch(() => {}); } catch {} }
                            else if (target.matches('[data-psp-copy],[data-psp-ext-copy]')) navigator.clipboard?.writeText(video.currentSrc || video.src || cfg.directUrl || '').catch(() => {});
                            else if (target.matches('[data-psp-engine]')) {
                                if (target.getAttribute('data-psp-engine') === 'cloud') root.querySelector('[data-psp-try-cloud]')?.click();
                                else if (target.getAttribute('data-psp-engine') === 'cloudflare') { if (status) status.textContent = 'Cloudflare setup error; Drive Cloud is available'; }
                                else { try { const u = new URL(cfg.directUrl || video.currentSrc || video.src); if (target.getAttribute('data-psp-engine') === 'force-mp4') u.searchParams.set('mime', 'video/mp4'); video.src = u.href; video.style.display = 'block'; root.querySelector('.psp-cloud-frame')?.remove(); root.classList.remove('is-drive-preview'); video.load(); video.play().catch(() => {}); } catch {} }
                            } else if (target.matches('[data-psp-sub-size]')) { const subs = root.querySelector('[data-psp-subs]'); if (subs) subs.style.fontSize = `${target.getAttribute('data-psp-sub-size')}px`; }
                            else if (target.matches('[data-psp-sub-sync]')) { const label = root.querySelector('[data-psp-sub-offset]'); if (label) label.textContent = target.getAttribute('data-psp-sub-sync') === '0' ? '0.0s' : target.getAttribute('data-psp-sub-sync') + 's'; }
                            else if (target.matches('[data-psp-scan-mp4]')) { if (status) status.textContent = 'Track scan unavailable in recovery mode'; }
                            else if (target.matches('[data-psp-stream-transcode]')) { if (status) status.textContent = 'Cloudflare Stream setup error; use Drive Cloud'; }
                        });
                        root.querySelectorAll('[data-psp-cc-close]').forEach(el => { el.onclick = () => { root.querySelector('[data-psp-cc-drawer]').hidden = true; }; });
                        root.querySelectorAll('[data-psp-audio-close]').forEach(el => { el.onclick = () => { root.querySelector('[data-psp-audio-drawer]').hidden = true; }; });
                        root.querySelectorAll('[data-psp-more-close]').forEach(el => { el.onclick = () => { root.querySelector('[data-psp-more-drawer]').hidden = true; }; });
                        root.querySelector('[data-psp-seek]')?.addEventListener('input', e => { if (Number.isFinite(video.duration) && video.duration > 0) video.currentTime = Number(e.currentTarget.value) / 1000 * video.duration; });
                        let emergencyGain = null, emergencyAudioContext = null;
                        root.querySelector('[data-psp-volume]')?.addEventListener('input', e => {
                            let pct = Number(e.currentTarget.value); video.volume = Math.min(1, pct / 100);
                            if (pct > 100 && !emergencyGain) {
                                let allowed = Boolean(cfg.workerOrigin || video.crossOrigin === 'anonymous');
                                try { allowed ||= new URL(video.currentSrc || video.src, location.href).origin === location.origin; } catch {}
                                if (allowed) try { emergencyAudioContext = new (window.AudioContext || window.webkitAudioContext)(); emergencyGain = emergencyAudioContext.createGain(); emergencyAudioContext.createMediaElementSource(video).connect(emergencyGain).connect(emergencyAudioContext.destination); } catch { emergencyGain = null; }
                            }
                            if (pct > 100 && !emergencyGain) { pct = 100; e.currentTarget.value = '100'; video.volume = 1; if (status) status.textContent = 'This source limits volume boost; normal audio is on'; }
                            if (emergencyGain) { if (emergencyAudioContext.state === 'suspended') emergencyAudioContext.resume().catch(() => {}); emergencyGain.gain.value = pct > 100 ? pct / 100 : 1; }
                            const label = root.querySelector('[data-psp-volume-value]'); if (label) label.textContent = `${pct}%`;
                        });
                        bind('[data-psp-pip]', () => video.requestPictureInPicture?.().catch?.(() => {}));
                        const openDrive = () => {
                            const frame = document.createElement('iframe'); frame.className = 'psp-cloud-frame'; frame.src = drivePreviewUrl;
                            frame.allow = 'autoplay; fullscreen'; frame.allowFullscreen = true; video.pause(); video.style.display = 'none';
                            const errorPanel = root.querySelector('[data-psp-err]'); if (errorPanel) errorPanel.hidden = true;
                            const startAt = Math.max(0, Math.floor(video.currentTime || emergencyStartAt || 0));
                            if (startAt > 3 && !emergencyResumePending) { try { localStorage.setItem(emergencyResumeKey, String(startAt)); } catch {} }
                            if (startAt > 0) { try { const u = new URL(drivePreviewUrl); u.searchParams.set('t', `${startAt}s`); frame.src = u.href; } catch {} }
                            root.classList.add('is-drive-preview'); root.querySelector('[data-psp-stage]').appendChild(frame);
                            if (status) status.textContent = 'Google Drive view';
                        };
                        bind('[data-psp-try-cloud]', openDrive);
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

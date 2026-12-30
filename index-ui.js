// History menu and category viewers retain the original section-based flow.
        // These account actions must exist on the homepage before a subject is opened.
        window.closeHistoryMenu = function() {
            document.getElementById('history-menu-popup')?.remove();
            window.SceneActivity?.refresh?.();
        };
        window.showTrackerSessionNotice = function(message) {
            const toast = document.createElement('div');
            toast.className = 'fixed bottom-5 left-1/2 z-[100010] w-[min(92vw,360px)] -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-[#08141b]/95 px-4 py-3 text-center text-xs font-bold text-cyan-100  ';
            toast.textContent = message;
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 5000);
        };
        const pendingSessionNotice = sessionStorage.getItem('tracker_session_notice');
        if (pendingSessionNotice) {
            sessionStorage.removeItem('tracker_session_notice');
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => window.showTrackerSessionNotice(pendingSessionNotice), { once: true });
            else setTimeout(() => window.showTrackerSessionNotice(pendingSessionNotice), 0);
        }
        window.studentLogout = function(forced = false, notice = '') {
            if (!forced && !confirm('Logout? Your session will be closed.')) return;
            if (forced && notice) sessionStorage.setItem('tracker_session_notice', notice);
            if (window.studySession?.active) window.stopSpyTracker?.(true);
            localStorage.removeItem('tracker_student_name');
            localStorage.removeItem('tracker_login_at');
            window.studentName = null;
            window.renderHomepageAccountButton?.();
            window.closeHistoryMenu?.();
            window.closeStudentEvents?.();
            location.reload();
        };
        window.expireAdminSession = function(notice = true) {
            if (!window.isAdmin) return;
            localStorage.removeItem('admin_token');
            window.isAdmin = false;
            window.stopAdminSessionMonitor?.();
            if (window.studentName === 'Admin') window.studentName = null;
            if (notice) sessionStorage.setItem('tracker_session_notice', 'New Update By Ankit, Please Login Again');
            location.reload();
        };
        window.adminWorkerRequest = async function(action, payload = {}) {
            const token = localStorage.getItem('admin_token') || '';
            try { return await window.postTrackerJson(action, payload, { token }); }
            catch (error) { if (error.status === 401) window.expireAdminSession?.(); throw error; }
        };
        window.adminLogout = async function() {
            if (!confirm('Logout Admin session?')) return;
            const token = localStorage.getItem('admin_token') || '';
            try { if (token) await window.adminWorkerRequest('admin_logout', { token }); } catch (error) { console.warn('Ankit’s Cloud could not complete admin logout:', error.message); }
            localStorage.removeItem('admin_token');
            window.isAdmin = false;
            window.stopAdminSessionMonitor?.();
            window.renderHomepageAccountButton?.();
            window.closeHistoryMenu?.();
            window.closeStudentEvents?.();
            if (window.studentName && window.studentName !== 'Admin') {
                alert('🟢 Admin Logged Out Successfully. Student session is still active.');
                window.startStudentSessionMonitor?.();
            } else {
                alert('🟢 Admin Logged Out Successfully');
                window.studentName = null;
                location.reload();
            }
        };
        window.renderHomepageAccountButton = function() {
            document.getElementById('homepage-account-logout')?.remove();
            window.renderHomeWeatherDock?.();
            window.renderCloudflareAdminNotice?.();
            if (window.isAdmin) window.startAdminSessionMonitor?.();
            else {
                window.stopAdminSessionMonitor?.();
                if (window.studentName && window.studentName !== 'Admin') window.startStudentSessionMonitor?.();
            }
        };
        window.checkStudentSession = async function() {
            if (!window.studentName || window.studentName === 'Admin' || window.isAdmin) return true;
            const loginAt = window.currentStudentLoginAt();
            if (!loginAt) return true;
            try {
                const result = await window.postTrackerJson('student_session_check', { student: window.studentName, loginAt });
                if (result.forceLogout) { window.studentLogout(true, 'New Update By Ankit, Please Login Again'); return false; }
                return true;
            } catch (error) { if (error.status === 401) window.studentLogout(true, 'New Update By Ankit, Please Login Again'); return false; }
        };
        window.startStudentSessionMonitor = function(skipInitial = false) {
            clearInterval(window._studentSessionCheckTimer);
            window._studentSessionCheckTimer = null;
            if (!window.studentName || window.studentName === 'Admin' || window.isAdmin) return;
            if (!skipInitial) window.checkStudentSession?.();
            window._studentSessionCheckTimer = setInterval(() => { if (!document.hidden) window.checkStudentSession?.(); }, 60000);
        };
        window.stopAdminSessionMonitor = function() {
            clearInterval(window._adminSessionCheckTimer);
            window._adminSessionCheckTimer = null;
        };
        window.checkAdminSession = async function() {
            if (!window.isAdmin) return true;
            const token = localStorage.getItem('admin_token') || '';
            try {
                const response = await (window.trackerFetchWithTimeout
                    ? window.trackerFetchWithTimeout(window.WORKER_URL + '?action=check_admin_session', { headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store' }, 8000)
                    : fetch(window.WORKER_URL + '?action=check_admin_session', { headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store' }));
                if (response.status === 401) { window.expireAdminSession?.(); return false; }
                if (!response.ok) return false;
                return true;
            } catch { return false; }
        };
        window.startAdminSessionMonitor = function() {
            if (!window.isAdmin || window._adminSessionCheckTimer) return;
            window.checkAdminSession?.();
            window._adminSessionCheckTimer = setInterval(() => { if (!document.hidden) window.checkAdminSession?.(); }, 30000);
        };
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) return;
            if (window.isAdmin) window.checkAdminSession?.();
            else window.checkStudentSession?.();
        });
        window.renderHomepageAccountButton();

        window.readHiddenStudentActivity = function() {
            try { const ids = JSON.parse(localStorage.getItem('tracker_hidden_activity_ids') || '[]'); return Array.isArray(ids) ? ids.map(String) : []; }
            catch { return []; }
        };
        window.processHiddenActivityQueue = async function() {
            if (!navigator.onLine || !window.studentName || window.studentName === 'Admin' || window.isAdmin) return false;
            let pending = [];
            try { pending = JSON.parse(localStorage.getItem('tracker_activity_hide_queue') || '[]'); } catch {}
            if (!pending.length) return true;
            const batch = [...new Set(pending)].slice(0, 200);
            try {
                await window.postTrackerJson('hide_student_events', { student: window.studentName, ids: batch });
                const remaining = new Set(batch);
                const stillPending = pending.filter(id => !remaining.has(id));
                localStorage.setItem('tracker_activity_hide_queue', JSON.stringify(stillPending));
                if (stillPending.length) window.scheduleHiddenActivityRetry?.();
                else { window._hiddenActivityRetryDelay = 2000; if (window._hiddenActivityRetryTimer) clearTimeout(window._hiddenActivityRetryTimer); window._hiddenActivityRetryTimer = null; }
                return stillPending.length === 0;
            } catch (error) { console.warn('History hide will retry:', error.message); window.scheduleHiddenActivityRetry?.(); return false; }
        };
        window.scheduleHiddenActivityRetry = function() {
            if (!navigator.onLine || window.isAdmin || window._hiddenActivityRetryTimer) return;
            let pending = []; try { pending = JSON.parse(localStorage.getItem('tracker_activity_hide_queue') || '[]'); } catch {}
            if (!pending.length) return;
            const delay = Math.min(60000, Number(window._hiddenActivityRetryDelay || 2000));
            window._hiddenActivityRetryDelay = Math.min(60000, delay * 2);
            window._hiddenActivityRetryTimer = setTimeout(() => { window._hiddenActivityRetryTimer = null; window.processHiddenActivityQueue?.(); }, delay);
        };
        window.hideOwnStudentEvents = async function(ids) {
            const unique = [...new Set((ids || []).map(String).filter(Boolean))];
            if (!unique.length || !window.studentName || window.isAdmin) return;
            const hidden = new Set(window.readHiddenStudentActivity());
            unique.forEach(id => hidden.add(id));
            localStorage.setItem('tracker_hidden_activity_ids', JSON.stringify([...hidden].slice(-3000)));
            let existingQueue=[]; try { existingQueue=JSON.parse(localStorage.getItem('tracker_activity_hide_queue') || '[]'); } catch {}
            const queue = new Set(Array.isArray(existingQueue) ? existingQueue : []);
            unique.forEach(id => queue.add(id));
            localStorage.setItem('tracker_activity_hide_queue', JSON.stringify([...queue]));
            for (const key of ['tracker_activity_cache', 'tracker_activity_queue']) {
                try { localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key) || '[]').filter(row => !hidden.has(row.id)))); } catch {}
            }
            const synced = await window.processHiddenActivityQueue();
            if (!synced) alert('Removed from this browser. Cloud sync is pending, so other devices may still show it until this page reconnects to the allowed site origin.');
            await window.showStudentHistory(window._historySubject || '', window._historyCategory || 'activity');
        };
        window.addEventListener('online', window.processHiddenActivityQueue);
        window.addEventListener('focus', window.processHiddenActivityQueue);
        try { if (JSON.parse(localStorage.getItem('tracker_activity_hide_queue') || '[]').length) setTimeout(window.processHiddenActivityQueue, 0); } catch {}

        window.deleteStudentEvents = async function(target = {}) {
            if (!window.isAdmin) return;
            const label = target.all ? (target.kind ? `all ${target.kind.replace('_', ' ')} records` : 'all student history')
                : target.student ? `${target.student}'s ${target.kind ? target.kind.replace('_', ' ') + ' ' : ''}history` : 'this history record';
            if (!confirm(`Delete ${label} from Ankit’s Cloud? This cannot be undone.`)) return;
            try {
                const result = await window.adminWorkerRequest('delete_student_events', target);
                alert(`${Number(result.deleted || 0)} cloud record(s) deleted.`);
                await window.showStudentHistory(window._historySubject || '', window._historyCategory || 'activity');
            } catch (error) { alert(error.message || 'Could not delete cloud history.'); }
        };
        window.forceStudentLogout = async function(student = '') {
            if (!window.isAdmin) return;
            const all = !String(student || '').trim();
            const target = all ? 'all students' : String(student).trim();
            if (!confirm(`Force logout ${target}? Their page will sign them out at the next session check.`)) return;
            try {
                await window.adminWorkerRequest('force_student_logout', all ? { all: true } : { student: target });
                await window.showStudentHistory(window._historySubject || '', window._historyCategory || 'activity');
            } catch (error) { alert(error.message || 'Could not force logout.'); }
        };
        window.hideStudentNameFromActivity = async function(student = '') {
            if (!window.isAdmin || !String(student || '').trim()) return;
            const name = String(student).trim();
            if (!confirm(`Hide ${name} from the Activity name list? Their records stay available in Notes/PDF and Downloads history. Their name returns when they log in again.`)) return;
            try {
                await window.adminWorkerRequest('hide_student_name', { student: name });
                await window.showStudentHistory(window._historySubject || '', 'activity');
            } catch (error) { alert(error.message || 'Could not hide the student name.'); }
        };
        window.closeStudentEvents = function() {
            clearInterval(window._historyRefreshTimer);
            window._historyRefreshTimer = null;
            document.getElementById('student-events-modal')?.remove();
            window.SceneActivity?.refresh?.();
        };
        window.showHistoryMenu = function(subject = '') {
            window.closeStudentEvents();
            window.closeHistoryMenu();
            window._historySubject = String(subject || '');
            const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
            const account = window.isAdmin
                ? '<button type="button" data-history-logout title="Admin logout" class="h-8 w-8 rounded-full border border-yellow-500/40 text-yellow-300"><i class="fa-solid fa-right-from-bracket"></i></button>'
                : '<button type="button" data-history-logout title="Student logout" class="h-8 w-8 rounded-full border border-white/20 text-gray-300"><i class="fa-solid fa-power-off"></i></button>';
            const section = (kind, icon, color, title, sub) => `<button type="button" data-history-section="${kind}" class="flex w-full items-center gap-3 rounded-xl border border-gray-800 bg-[#12121a] p-3 text-left   transition-all  active:scale-95"><span class="flex h-9 w-9 items-center justify-center rounded-full border border-${color}-500/30 bg-${color}-500/15 text-${color}-300"><i class="${icon}"></i></span><span><b class="block text-[11px] uppercase tracking-wide text-gray-200">${title}</b><small class="mt-1 block text-[8px] font-black uppercase tracking-widest text-gray-500">${sub}</small></span></button>`;
            const visibleName = window.isAdmin ? 'Admin' : String(window.studentName || '');
            document.body.insertAdjacentHTML('beforeend', `<div id="history-menu-popup" class="fixed inset-0 z-[100000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" onclick="if(event.target===this)window.closeHistoryMenu()"><section class="flex w-full max-w-[320px] flex-col gap-3 rounded-2xl border border-gray-700/60 bg-gradient-to-br from-[#12121a] to-[#0a0a0f] p-5  "><header class="mb-1 flex items-center justify-between border-b border-gray-800 pb-3"><span class="text-xs font-black uppercase tracking-widest text-white"><i class="fa-solid fa-clock-rotate-left mr-2 text-yellow-400"></i>History Logs<small class="mt-1 block text-[10px] normal-case tracking-normal text-cyan-200">${esc(visibleName)}</small></span><div class="flex gap-2">${account}<button type="button" data-history-close class="h-8 w-8 rounded-full border border-red-500/40 text-red-300" aria-label="Close">×</button></div></header>${section('notes','fa-solid fa-file-lines','purple','Open Notes / PDF','Study session duration')}${section('downloads','fa-solid fa-cloud-arrow-down','cyan','Downloads','Completed downloads')}${section('activity','fa-solid fa-chart-line','yellow','Activity','Login records')}</section></div>`);
            const historyPopup = document.getElementById('history-menu-popup');
            const historyThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-history-menu');
            if (historyPopup && historyThemeSwitch) {
                historyThemeSwitch.style.cssText = '--toggle-size:12px;position:relative;align-self:flex-start;margin-top:4px;display:flex;width:68px;height:40px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                historyPopup.querySelector('section')?.appendChild(historyThemeSwitch);
            }
            window.SceneActivity?.refresh?.();
        };
        window.showStudentHistory = async function(subject = '', category = 'activity') {
            window.closeHistoryMenu();
            window.closeStudentEvents();
            window._historySubject = String(subject || '');
            window._historyCategory = category;
            const config = {
                notes: { title: 'Open Notes / PDF', kinds: ['notes_session'] },
                downloads: { title: 'Downloads', kinds: ['homework_tap'], buttonSource: 'GDrive_Link' },
                activity: { title: 'Activity', kinds: ['login'] }
            }[category] || { title: 'Activity', kinds: ['login'] };
            const adminControls = window.isAdmin
                ? `${category === 'activity' ? '<button type="button" data-force-logout-all class="rounded-lg border border-orange-500/40 px-3 py-2 text-[10px] font-bold text-orange-200">Force logout all students</button>' : ''}<button type="button" data-delete-scope class="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-[10px] font-bold text-red-300">Delete this section</button><button type="button" data-delete-all class="rounded-lg border border-red-500/40 px-3 py-2 text-[10px] font-bold text-red-300">Delete all history</button>`
                : `<button type="button" data-hide-scope class="rounded-lg border border-white/15 px-3 py-2 text-[10px] font-bold text-gray-300">Clear this section</button>`;
            const heading = window.isAdmin ? 'Student history' : 'My history';
            document.body.insertAdjacentHTML('beforeend', `<div id="student-events-modal" class="fixed inset-0 z-[100001] flex items-center justify-center bg-black/80 p-3" role="dialog" aria-modal="true"><section class="flex max-h-[88vh] w-[min(94vw,620px)] flex-col rounded-2xl border border-gray-700 bg-[#0a0a0f] p-4"><header class="mb-3 border-b border-gray-800 pb-3"><div class="flex items-start justify-between gap-3"><div class="min-w-0"><h2 class="text-sm font-black uppercase tracking-widest text-white">${heading} · ${config.title}</h2><p class="mt-1 break-words text-[10px] text-gray-400">${subject ? `Subject: ${subject} · ` : ''}${window.isAdmin ? 'Student names and admin controls enabled' : 'Only your records are shown'}</p><p data-events-status class="mt-1 text-[10px] text-cyan-300">Contacting Ankit’s Cloud…</p></div><button type="button" data-close-events class="h-8 w-8 shrink-0 rounded-full border border-white/10 text-white" aria-label="Close">×</button></div><div class="mt-3 flex flex-wrap gap-2"><button type="button" data-history-back class="rounded-lg border border-white/15 px-3 py-2 text-[10px] font-bold text-gray-200"><i class="fa-solid fa-chevron-left mr-1" aria-hidden="true"></i>History sections</button>${adminControls}</div></header><div data-events-content class="min-h-0 flex-1 overflow-y-auto pr-1"></div></section></div>`);
            const root = document.getElementById('student-events-modal');
            const loaderTone = category === 'notes' ? 'purple' : category === 'downloads' ? 'cyan' : 'yellow';
            const loaderMessage = category === 'notes' ? 'Loading notes history…' : category === 'downloads' ? 'Loading download history…' : 'Syncing activity history with Ankit’s Cloud…';
            root.querySelector('[data-events-content]').innerHTML = window.studyLoaderMarkup(loaderMessage, loaderTone);
            const eventsThemeSwitch = window.mountPopupThemeSwitch?.(root, 'night-mode-checkbox-student-events');
            const eventsContent = root.querySelector('[data-events-content]');
            const historyJumpAccent = subject
                ? getSubjectColor(window.resolveSubject(subject).display || subject).solid
                : '#94a3b8';
            window.SharedJumpTop?.mount({
                scroller: eventsContent,
                host: root,
                color: historyJumpAccent,
                bottom: 'calc(16px + env(safe-area-inset-bottom))',
                alignYWith: () => eventsThemeSwitch,
                threshold: 24,
                label: 'Back to top of history'
            });
            window.SceneActivity?.refresh?.();
            const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
            const fmtDate = value => window.formatTrackerDateTime(value);
            const fmtDuration = ms => { const sec=Math.max(0,Math.floor(Number(ms||0)/1000)), h=Math.floor(sec/3600), m=Math.floor((sec%3600)/60), s=sec%60; return h ? `${h}h ${m}m ${s}s` : m ? `${m}m ${s}s` : `${s}s`; };
            const refresh = async () => {
                if (!root.isConnected) return;
                const content=root.querySelector('[data-events-content]'), status=root.querySelector('[data-events-status]');
                try {
                    let rows=await window.loadStudentActivity();
                    rows=rows.filter(item=>config.kinds.includes(item.kind) && (item.kind!=='homework_tap' || !config.buttonSource || item.buttonSource===config.buttonSource));
                    if (subject && category!=='activity') rows=rows.filter(item=>!item.subject || window.historyNameKey(item.subject)===window.historyNameKey(subject));
                    const groups = window.isAdmin ? [...rows.reduce((map,row)=>{const key=window.historyNameKey(row.student); if(!map.has(key))map.set(key,{student:row.student,rows:[]});map.get(key).rows.push(row);return map;},new Map()).values()] : [{student:'',rows}];
                    if (window.isAdmin) {
                        const byName = new Map(groups.map(group => [window.historyNameKey(group.student), group]));
                        for (const student of window._trackerStudentNames || []) {
                            const key = window.historyNameKey(student);
                            if (!byName.has(key)) { const group = { student, rows: [] }; groups.push(group); byName.set(key, group); }
                        }
                    }
                    const sessionNowRef = Date.now();
                    const cards=groups.map(group=>{
                        const eventCards=group.rows.map(item=>{
                            let detail='';
                            if(item.kind==='homework_tap'){
                                const chapter=[item.chapterNumber?`Chapter ${item.chapterNumber}`:'',item.chapterName].filter(Boolean).join(': ');
                                const subject=item.subject||'';
                                const topicTags=chapter?window.renderChapterTopicTags(subject,chapter,true,true):'';
                                const contextRows=`${subject?`<div class="flex flex-wrap items-center gap-x-1 text-[10px] text-gray-300"><b class="text-purple-200">Subject:</b> ${esc(subject)}${topicTags}</div>`:''}${chapter?`<div class="flex flex-wrap items-center gap-x-1 text-[10px] text-gray-300"><b class="text-purple-200">Chapter:</b> ${esc(chapter)}${subject?'':topicTags}</div>`:''}`;
                                detail=contextRows+[[item.buttonName,'Button'],[item.fileSize,'Size'],[item.pageNumber,'Page'],[item.topic,'Topic']].filter(pair=>pair[0]).map(([v,l])=>`<div class="text-[10px] text-gray-300"><b class="text-purple-200">${l}:</b> ${esc(v)}</div>`).join('');
                            } else if(item.kind==='notes_session'){
                                const started=Number(item.startedAt||item.timestamp);
                                const end=Number(item.endedAt||Date.now());
                                const chapter=[item.chapterNumber?`Chapter ${item.chapterNumber}`:'',item.chapterName].filter(Boolean).join(': ');
                                const subject=item.subject||'';
                                const topicTags=chapter?window.renderChapterTopicTags(subject,chapter,true,true):'';
                                const meta=[[item.buttonName||'Notes','Button'],[item.fileSize,'Size'],[item.pageNumber,'Page'],[item.topic,'Topic']].filter(pair=>pair[0]);
                                const chapterContext=subject||chapter?`<div class="mt-1 flex flex-wrap items-center gap-x-1 text-[10px] text-gray-300">${subject?`<span>${esc(subject)}</span>${topicTags}`:''}${subject&&chapter?'<span>·</span>':''}${chapter?`<span>${esc(chapter)}</span>${subject?'':topicTags}`:''}</div>`:'';
                                detail=`<div class="text-[10px] text-cyan-200">Opened: ${esc(fmtDate(started))}</div><div class="text-[10px] text-cyan-200">${item.endedAt?'Closed':'Last saved'}: ${esc(fmtDate(item.endedAt||item.lastSeenAt||item.timestamp))}</div><div class="mt-1 text-xs font-bold text-white">${item.endedAt?'Duration':'Time open'}: ${esc(fmtDuration(item.endedAt?item.duration:end-started))}${item.endedAt?'':' · In progress'}</div>${meta.map(([v,l])=>`<div class="mt-1 text-[10px] text-gray-300"><b>${l}:</b> ${esc(v)}</div>`).join('')}${chapterContext}`;
                            }
                            const label=item.kind==='login'?'Login · name entered':item.kind==='notes_session'?'Session':'Download started';
                            let subHtml=`<div class="mt-1 text-[10px] text-gray-400">${esc(fmtDate(item.timestamp))}</div>`;
                            if(item.kind==='notes_session'){
                                const sb=window.formatTrackerSessionBadge?window.formatTrackerSessionBadge(item.timestamp||item.startedAt,sessionNowRef):null;
                                subHtml=sb?`<div class="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-gray-400">${sb.tag?`<span class="history-rel-tag history-rel-tag--${sb.tone}">${esc(sb.tag)}</span>`:''}<span>${esc(sb.dateText)}</span></div>`:subHtml;
                            }
                            const relatedIds=[item.id];
                            const encodedIds=encodeURIComponent(JSON.stringify(relatedIds));
                            const remove=window.isAdmin?`<button type="button" data-delete-ids="${encodedIds}" data-delete-student="${esc(item.student)}" class="h-8 w-8 rounded-lg border border-red-500/30 text-red-300" aria-label="Delete record">×</button>`:`<button type="button" data-hide-ids="${encodedIds}" class="h-8 w-8 rounded-lg border border-white/15 text-gray-300" aria-label="Delete from my history">×</button>`;
                            return `<article class="mb-2 rounded-xl border border-white/10 bg-[#0a0a0f] p-3"><div class="flex items-start justify-between gap-2"><div><div class="text-xs font-bold text-cyan-200">${label}</div>${subHtml}</div>${remove}</div>${detail?`<div class="mt-2 grid gap-1 rounded-lg border border-purple-500/20 bg-purple-500/5 p-2">${detail}</div>`:''}</article>`;
                        }).join('');
                        if(!window.isAdmin)return eventCards;
                        const deleteStudent=group.student?`<div class="flex flex-wrap justify-end gap-1">${category==='activity'?`${group.rows.length===0?`<button type="button" data-hide-student-name="${esc(group.student)}" class="rounded-lg border border-white/20 px-2 py-1 text-[9px] font-bold text-gray-300">Hide name</button>`:''}<button type="button" data-force-logout-student="${esc(group.student)}" class="rounded-lg border border-orange-500/30 px-2 py-1 text-[9px] font-bold text-orange-200">Force logout</button>`:''}<button type="button" data-delete-student-scope="${esc(group.student)}" class="rounded-lg border border-red-500/30 px-2 py-1 text-[9px] font-bold text-red-300">Delete section</button><button type="button" data-delete-student-all="${esc(group.student)}" class="rounded-lg border border-red-500/30 px-2 py-1 text-[9px] font-bold text-red-300">Delete all</button></div>`:'';
                        return `<section class="mb-3 rounded-xl border border-white/10 p-3"><header class="mb-2 flex flex-wrap items-center justify-between gap-2"><div class="min-w-0"><strong class="text-sm text-white">${esc(group.student||'Unknown student')}</strong></div>${deleteStudent}</header>${eventCards||'<p class="py-3 text-center text-[10px] text-gray-500">No records in this section.</p>'}</section>`;
                    }).join('');
                    content.innerHTML=cards||'<p class="py-8 text-center text-sm text-gray-400">No records in this section.</p>';
                    const pendingCount=window.readActivityQueue().length;
                    const cloudState=window.activityCloudSync||{};
                    status.textContent=window.isAdmin
                        ? `${rows.length} record(s) · refreshed ${new Date().toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})}`
                        : !cloudState.ok
                            ? `${rows.length} local record(s) only · cloud unavailable from ${location.origin}`
                            : pendingCount
                                ? `${rows.length} record(s) · ${pendingCount} waiting to sync`
                                : `${rows.length} record(s) · cloud synced · refreshed ${new Date().toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})}`;
                } catch(error){content.innerHTML=`<p class="py-6 text-center text-sm text-red-300">${esc(error.message||'Could not load history.')}</p>`;status.textContent='Could not refresh';}
            };
            root.addEventListener('click', async event=>{
                const button=event.target.closest('button'); if(!button)return;
                if(button.hasAttribute('data-close-events')){window.closeStudentEvents();return;}
                if(button.hasAttribute('data-history-back')){window.closeStudentEvents();window.showHistoryMenu(subject);return;}
                if(button.hasAttribute('data-force-logout-all')){await window.forceStudentLogout('');return;}
                if(button.hasAttribute('data-force-logout-student')){await window.forceStudentLogout(button.dataset.forceLogoutStudent);return;}
                if(button.hasAttribute('data-hide-student-name')){await window.hideStudentNameFromActivity(button.dataset.hideStudentName);return;}
                if(button.hasAttribute('data-delete-ids')){const ids=JSON.parse(decodeURIComponent(button.dataset.deleteIds||'%5B%5D'));await window.deleteStudentEvents({student:button.dataset.deleteStudent,ids});return;}
                if(button.hasAttribute('data-delete-student-scope')){await window.deleteStudentEvents({student:button.dataset.deleteStudentScope,kinds:config.kinds,buttonSource:config.buttonSource||'',subject:category==='activity'?'':subject});return;}
                if(button.hasAttribute('data-delete-student-all')){await window.deleteStudentEvents({student:button.dataset.deleteStudentAll});return;}
                if(button.hasAttribute('data-delete-scope')){await window.deleteStudentEvents({all:true,kinds:config.kinds,buttonSource:config.buttonSource||'',subject:category==='activity'?'':subject});return;}
                if(button.hasAttribute('data-delete-all')){await window.deleteStudentEvents({all:true});return;}
                if(button.hasAttribute('data-hide-ids')){const ids=JSON.parse(decodeURIComponent(button.dataset.hideIds||'%5B%5D'));if(confirm('Remove this record from your history on this device and your other devices?'))await window.hideOwnStudentEvents(ids);return;}
                if(button.hasAttribute('data-hide-scope')){let rows=await window.loadStudentActivity();rows=rows.filter(item=>config.kinds.includes(item.kind)&&(item.kind!=='homework_tap'||!config.buttonSource||item.buttonSource===config.buttonSource)&&(!subject||category==='activity'||!item.subject||window.historyNameKey(item.subject)===window.historyNameKey(subject)));const ids=rows.map(item=>item.id);if(ids.length&&confirm(`Remove ${ids.length} record(s) from your history on this device and your other devices?`))await window.hideOwnStudentEvents(ids);return;}
            });
            await refresh();
        };
        window.showStudentEvents = function(){ window.showStudentHistory('', 'activity'); };
        if (!window._historyClickBound) {
            window._historyClickBound=true;
            document.addEventListener('click', event=>{
                const icon=event.target.closest('[data-history-open]');
                if(icon){event.preventDefault();window.showHistoryMenu(decodeURIComponent(icon.dataset.historyOpen||''));return;}
                const section=event.target.closest('[data-history-section]');
                if(section){window.showStudentHistory(window._historySubject||'',section.dataset.historySection);return;}
                if(event.target.closest('[data-history-close]')){window.closeHistoryMenu();return;}
                if(event.target.closest('[data-history-logout]')){window.isAdmin?window.adminLogout():window.studentLogout();}
            });
        }
;
(()=>{
        const sheetUrl='https://docs.google.com/spreadsheets/d/e/2PACX-1vTqsWVwkzMK3Q3rgy9o-VKdgiM2kLS4M2Mci5eqkJhDc7zS7P7bYxTXN5Khra9axNMD59WkPvzjz1jC/pub?output=csv';
        const popupSessionKey='tracker_homework_notice_shown_v2';
        const popupFingerprintKey='tracker_homework_sheet_fingerprint_v1';
        const popupNavigationType=(()=>{try{const entries=performance.getEntriesByType('navigation');if(entries&&entries.length)return entries[0].type;}catch{}try{return performance.navigation?.type===1?'reload':'';}catch{}return '';})();
        const popupPageReloaded=popupNavigationType==='reload';
        if(popupPageReloaded){try{sessionStorage.removeItem(popupSessionKey);}catch{}}
        let noticeShown=false,tagTimer=0,notificationPollTimer=null,notificationPollBusy=false,lastNotificationCheckAt=0,liveUpdateToastTimer=0;
        window._homeNoticeRows = window._homeNoticeRows || [];
        window._homeNoticeLoaded = Boolean(window._homeNoticeLoaded);
        window._homeNoticeFailed = Boolean(window._homeNoticeFailed);
        const noticeRowsSigKey = 'tracker_homework_prev_rows_v1';
        const readStoredNoticeSigs = () => { try { const parsed = JSON.parse(sessionStorage.getItem(noticeRowsSigKey) || '[]'); return Array.isArray(parsed) ? parsed : []; } catch { return []; } };
        const saveStoredNoticeSigs = list => { try { sessionStorage.setItem(noticeRowsSigKey, JSON.stringify(list)); } catch {} };
        const serializeNoticeRowSigs = items => items.map(item => {
            if (item && item.isMovieNotice) {
                const mTitle = (item.movieMeta?.title || item.titleHint || item.imdbId || 'Show Update');
                return { key: `mov:${item.groupKey || item.imdbId}`, subject: mTitle, sig: String(item.sig || `${item.imdbId}:${(item.episodeCodes || []).join(',')}:${item.row?.[12] || ''}`) };
            }
            const r = item.row || [];
            const fam = family(r[0]);
            const disp = fam === 'sst' ? 'SST' : fam === 'math' ? 'Maths' : fam === 'science' ? 'Science' : fam === 'english' ? 'English' : (String(r[0] || '').trim() || 'Homework');
            return { key: `${item.index}:${fam}`, subject: disp, sig: JSON.stringify(r.map(v => String(v ?? ''))) };
        });
        const findChangedSubjects = (prevSigs, currItems) => {
            const prevSet = new Set((prevSigs || []).map(x => x.sig));
            const changedSet = new Set();
            serializeNoticeRowSigs(currItems).forEach(entry => {
                if (!prevSet.has(entry.sig)) changedSet.add(entry.subject);
            });
            return [...changedSet];
        };
        const dismissLiveUpdateToast = () => {
            if (liveUpdateToastTimer) { clearTimeout(liveUpdateToastTimer); liveUpdateToastTimer = 0; }
            document.getElementById('tracker-live-update-toast')?.remove();
        };
        const showLiveSheetUpdateToast = (rows, subjects) => {
            dismissLiveUpdateToast();
            const label = subjects.length === 1
                ? `New update in ${subjects[0]}`
                : (subjects.length === 2 ? `New update in ${subjects[0]} & ${subjects[1]}` : (subjects.length > 2 ? `New updates in ${subjects[0]}, ${subjects[1]} +${subjects.length - 2}` : 'New update in Homework'));
            const toast = document.createElement('div');
            toast.id = 'tracker-live-update-toast';
            toast.className = 'hbw-live-toast';
            toast.setAttribute('role', 'status');
            toast.innerHTML = `<span class="hbw-live-toast-dot" aria-hidden="true"></span><span class="hbw-live-toast-txt">${esc(label)}</span><button type="button" class="hbw-live-toast-close" aria-label="Dismiss update notification">×</button>`;
            toast.addEventListener('click', e => {
                if (e.target.closest('.hbw-live-toast-close')) { dismissLiveUpdateToast(); return; }
                dismissLiveUpdateToast();
                if (rows && rows.length) openNotice(rows, { newUpdates: true, force: true });
                else window.openHomeNotificationsFromBell?.();
            });
            document.body.appendChild(toast);
            liveUpdateToastTimer = setTimeout(dismissLiveUpdateToast, 7000);
        };
        window.syncHomeNoticeBellButton = function() {
            const btn = document.querySelector('[data-home-notice-bell]');
            if (!btn) return;
            const count = Array.isArray(window._homeNoticeRows) ? window._homeNoticeRows.length : 0;
            const badge = btn.querySelector('.hbw-notice-count');
            const isEmpty = window._homeNoticeLoaded && !window._homeNoticeFailed && count === 0;
            btn.classList.toggle('is-empty', isEmpty);
            if (badge) {
                badge.hidden = !(count > 0);
                badge.textContent = count > 99 ? '99+' : String(count);
            }
            const label = !window._homeNoticeLoaded
                ? (window._homeNoticeFailed ? 'Updates unavailable. Tap to retry.' : 'Loading homework updates')
                : (count ? `${count} active homework ${count === 1 ? 'update' : 'updates'}` : 'No updates right now');
            btn.setAttribute('aria-label', label);
            btn.title = label;
        };
        const hasTrackerAccess=()=>Boolean(window.studentName||window.isAdmin);
        const popupSeenThisTab=()=>{try{return sessionStorage.getItem(popupSessionKey)==='1';}catch{return false;}};
        const markPopupSeenThisTab=()=>{try{sessionStorage.setItem(popupSessionKey,'1');}catch{}};
        function fingerprintHomeworkRows(rows){const source=JSON.stringify(rows.map(row=>row.map(value=>String(value??''))));let hash=2166136261;for(let i=0;i<source.length;i++){hash^=source.charCodeAt(i);hash=Math.imul(hash,16777619);}return`${rows.length}:${source.length}:${(hash>>>0).toString(36)}`;}
        function readHomeworkFingerprint(){try{return sessionStorage.getItem(popupFingerprintKey)||'';}catch{return'';}}
        function saveHomeworkFingerprint(value){try{sessionStorage.setItem(popupFingerprintKey,value);}catch{}}
        const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        const norm=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g,'');
        const family=v=>{const k=norm(v);if(k.includes('sst')||k.includes('socialstudies')||k.includes('socialscience')||['geography','history','civics','economics','cultureandheritage'].includes(k))return'sst';if(k.includes('science')||['biology','physics','chemistry'].includes(k))return'science';if(k.includes('math'))return'math';if(k.includes('english'))return'english';return k;};
        const activeExpiry=v=>{const m=String(v??'').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);if(!m)return true;const d=new Date(+m[3],+m[2]-1,+m[1],+(m[4]||23),+(m[5]||59),+(m[6]||59));return Number.isNaN(d.getTime())||d.getTime()>=Date.now();};
        const uploadTime=v=>{const m=String(v??'').trim().match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?:[, T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i);if(m){let h=+(m[4]||0);if(m[7])h=m[7].toUpperCase()==='PM'?(h%12)+12:h%12;const d=new Date(+m[3],+m[2]-1,+m[1],h,+(m[5]||0),+(m[6]||0));return Number.isNaN(d.getTime())?0:d.getTime();}return Date.parse(v)||0;};
        const uploadDate=v=>{const raw=String(v??'').trim(),m=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);let d=m?new Date(+m[3],+m[2]-1,+m[1],+(m[4]||0),+(m[5]||0),+(m[6]||0)):new Date(raw);if(Number.isNaN(d.getTime()))return{relative:'Upload date unavailable',full:'',weekday:''};const today=new Date();today.setHours(0,0,0,0);const day=new Date(d.getFullYear(),d.getMonth(),d.getDate()),diff=Math.round((today-day)/86400000);return{relative:diff===0?'Uploaded Today':diff===1?'Uploaded Yesterday':diff>1?`Uploaded ${diff} days ago`:`Uploaded in ${Math.abs(diff)} days`,full:d.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}),weekday:d.toLocaleDateString('en-GB',{weekday:'long'})};};
        const rowImages=value=>{
            const popupOnly=[],covers=[],seenPopup=new Set(),seenCovers=new Set();
            for(const rawLine of String(value??'').split(/\r?\n/)){
                const trimmed=rawLine.trim();if(!trimmed)continue;
                const isPopupOnly=/^no[:：]{2}(?!\s*[:：])/i.test(trimmed),line=isPopupOnly?trimmed.replace(/^no[:：]{2}\s*/i,''):trimmed;
                const candidates=[...line.matchAll(/https?:\/\/[^\s<>"')\]]+/ig)].map(m=>m[0].replace(/[.,;!?]+$/,''));
                for(const found of candidates){
                    try{
                        const u=new URL(found);if(!['http:','https:'].includes(u.protocol))continue;
                        const host=u.hostname.toLowerCase(),path=u.pathname.toLowerCase();
                        const supportedGifHost=/(?:^|\.)(?:media\.giphy\.com|i\.giphy\.com|media\.tenor\.com|c\.tenor\.com)$/.test(host);
                        if(/(?:^|\.)(?:youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|dailymotion\.com|tenor\.com|giphy\.com|docs\.google\.com)$/.test(host)&&!supportedGifHost)continue;
                        if(/\.(?:gifv|mp4|webm|mov|m4v|mkv|avi|m3u8?|ts|ogg|mp3|wav|pdf)$/.test(path))continue;
                        const id=(u.pathname.match(/\/file\/d\/([\w-]+)/)||[])[1]||(u.search.match(/[?&]id=([\w-]+)/)||[])[1],isDrive=Boolean(id&&/(?:^|\.)drive\.google\.com$/.test(host));
                        const finalUrl=isDrive?'https://drive.google.com/uc?export=view&id='+encodeURIComponent(id):u.href;
                        const item={url:finalUrl,fallback:isDrive?'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1200':''};
                        const target=isPopupOnly?popupOnly:covers,seen=isPopupOnly?seenPopup:seenCovers;
                        if(!seen.has(finalUrl)){seen.add(finalUrl);target.push(item);}
                    }catch{}
                }
            }
            return{main:popupOnly[0]?.url||covers[0]?.url||'',popupOnly,covers:covers.map(item=>item.url),bg:covers[0]?.url||''};
        };
        function fitImage(img){
            const card=img.closest('.notice-card'),copy=card?.querySelector('.notice-copy'),stack=img.closest('.notice-image-stack');
            if(!card||!copy||!img.naturalWidth||!img.naturalHeight)return;
            card.style.gridTemplateColumns='';if(stack){stack.style.width='';stack.style.height='';stack.style.marginTop='';}img.style.width='0px';img.style.height='0px';img.style.marginTop='0px';
            const cs=getComputedStyle(card),padL=parseFloat(cs.paddingLeft)||0,padR=parseFloat(cs.paddingRight)||0,gap=parseFloat(cs.columnGap)||10,innerW=Math.max(0,card.getBoundingClientRect().width-padL-padR),copyRect=copy.getBoundingClientRect(),baseH=copyRect.height;
            let maxRight=copyRect.left;copy.querySelectorAll('.notice-chip,.notice-upload').forEach(el=>{const r=el.getBoundingClientRect().right;if(r>maxRight)maxRight=r;});
            const walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT),range=document.createRange();let node;
            while((node=walker.nextNode())){if(!node.nodeValue||!node.nodeValue.trim())continue;range.selectNodeContents(node);const rects=range.getClientRects();for(let i=0;i<rects.length;i++)if(rects[i].right>maxRight)maxRight=rects[i].right;}
            const maxCopyW=Math.floor(innerW*0.57),hasRotating=Boolean(copy.querySelector('.notice-subject-tag[data-tags]'));let leftW=hasRotating?maxCopyW:Math.min(maxCopyW,Math.max(40,Math.ceil(maxRight-copyRect.left)+4));
            card.style.gridTemplateColumns=`${leftW}px minmax(0,1fr)`;if(copy.getBoundingClientRect().height>baseH+1.5){leftW=maxCopyW;card.style.gridTemplateColumns=`${leftW}px minmax(0,1fr)`;}
            const freshCopyRect=copy.getBoundingClientRect(),topEl=copy.querySelector('.notice-subject')||copy.firstElementChild||copy,bottomEl=copy.querySelector('.notice-upload')||copy.lastElementChild||copy,topEdge=topEl.getBoundingClientRect().top,bottomEdge=bottomEl.getBoundingClientRect().bottom,targetH=Math.max(24,bottomEdge-topEdge),topOffset=Math.max(0,topEdge-freshCopyRect.top),availW=Math.max(24,Math.floor(innerW-leftW-gap)),ratio=img.naturalWidth/img.naturalHeight,idealW=targetH*ratio;
            let finalW,finalH,marginTop;if(idealW<=availW){finalH=targetH;finalW=idealW;marginTop=topOffset;}else{finalW=availW;finalH=availW/ratio;marginTop=topOffset+Math.max(0,(targetH-finalH)/2);}
            if(stack){stack.style.width=`${Math.max(1,Math.round(finalW))}px`;stack.style.height=`${Math.max(1,Math.round(finalH))}px`;stack.style.marginTop=`${Math.max(0,Math.round(marginTop))}px`;stack.querySelectorAll('img').forEach(layer=>{layer.style.width='100%';layer.style.height='100%';layer.style.maxWidth='none';layer.style.maxHeight='none';});}
            else{img.style.width=`${Math.max(1,Math.round(finalW))}px`;img.style.height=`${Math.max(1,Math.round(finalH))}px`;img.style.maxWidth='100%';img.style.maxHeight='none';img.style.marginTop=`${Math.max(0,Math.round(marginTop))}px`;}
            syncNoticeFlashBars(card);
        }
        function parseFlashEntries(raw){
            const entries=[];
            const toMediaUrl=url=>{
                try{
                    const u=new URL(url);
                    if(!['http:','https:'].includes(u.protocol))return '';
                    const id=(u.pathname.match(/\/file\/d\/([\w-]+)/)||[])[1]||(u.search.match(/[?&]id=([\w-]+)/)||[])[1];
                    return(id&&/(?:^|\.)drive\.google\.com$/i.test(u.hostname))?`https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}`:u.href;
                }catch{return '';}
            };
            for(const rawLine of String(raw??'').split(/\r?\n/)){
                const line=rawLine.trim();
                if(!line)continue;
                const urlMatch=line.match(/https?:\/\/[^\s<>"')\]]+/i);
                if(!urlMatch){entries.push({text:line,iconUrl:''});continue;}
                const rawUrl=urlMatch[0].replace(/[.,;!?]+$/,'');
                const mediaUrl=toMediaUrl(rawUrl);
                const textOnly=(line.slice(0,urlMatch.index)+' '+line.slice(urlMatch.index+urlMatch[0].length)).replace(/^[\s|:–—-]+|[\s|:–—-]+$/g,'').replace(/\s+/g,' ').trim();
                if(!textOnly&&mediaUrl&&entries.length&&!entries[entries.length-1].iconUrl){
                    entries[entries.length-1].iconUrl=mediaUrl;
                    continue;
                }
                if(textOnly||mediaUrl)entries.push({text:textOnly,iconUrl:mediaUrl});
            }
            return entries;
        }
        window.parseFlashEntries=parseFlashEntries;
        function clearNoticeFlashBar(bar){
            const st=bar?._flashState;
            if(!st)return;
            if(st.timer){clearTimeout(st.timer);st.timer=0;}
            if(st.flipTimer){clearTimeout(st.flipTimer);st.flipTimer=0;}
            if(st.track&&st.onIter){st.track.removeEventListener('animationiteration',st.onIter);}
            st.track=null;st.onIter=null;
        }
        window.clearFlashBar=clearNoticeFlashBar;
        function armNoticeFlashBar(bar,keepMode=false,slotSel='.notice-flash-slot[data-rtl-marquee]'){
            if(!bar||!bar.isConnected)return;
            const slot=bar.querySelector(slotSel);
            if(!slot)return;
            let items=[];try{items=JSON.parse(bar.dataset.flashItems||'[]');}catch{}
            if(items.length<2){
                clearNoticeFlashBar(bar);
                window.syncRtlMarquee?.(bar);
                return;
            }
            const st=bar._flashState||(bar._flashState={idx:0,timer:0,flipTimer:0,track:null,onIter:null,wasScrolling:false,waitingVisible:false,slotSel});
            st.slotSel=slotSel;
            if(keepMode){
                const prevScrolling=st.wasScrolling;
                window.syncRtlMarquee?.(bar);
                const nowScrolling=slot.classList.contains('is-rtl-marquee');
                if(prevScrolling===nowScrolling&&(st.timer||st.flipTimer||st.onIter))return;
            }else{
                window.syncRtlMarquee?.(bar);
            }
            clearNoticeFlashBar(bar);
            const scrolling=slot.classList.contains('is-rtl-marquee');
            st.wasScrolling=scrolling;
            st.waitingVisible=false;
            const scheduleNextFlip=()=>{
                if(!bar.isConnected){clearNoticeFlashBar(bar);return;}
                if(document.hidden){st.waitingVisible=true;clearNoticeFlashBar(bar);return;}
                slot.classList.add('is-flash-flipping');
                st.flipTimer=window.setTimeout(()=>{
                    st.flipTimer=0;
                    if(!bar.isConnected){clearNoticeFlashBar(bar);return;}
                    st.idx=(st.idx+1)%items.length;
                    const entry=items[st.idx]||{};
                    const txt=typeof entry==='string'?entry:String(entry.text||'');
                    const iconUrl=typeof entry==='object'&&entry.iconUrl?String(entry.iconUrl):'';
                    const itemEl=slot.querySelector('[data-rtl-item]');
                    if(itemEl)itemEl.textContent=txt;
                    const thumb=bar.querySelector('.notice-flash-thumb,.hw-flash-thumb');
                    if(thumb){if(iconUrl){thumb.src=iconUrl;thumb.hidden=false;}else{thumb.removeAttribute('src');thumb.hidden=true;}}
                    slot.classList.remove('is-flash-flipping');
                    armNoticeFlashBar(bar,false,slotSel);
                },160);
            };
            const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
            if(scrolling&&!reduced){
                const track=slot.querySelector('[data-rtl-track]');
                if(track){
                    const durMs=Math.max(2000,Math.round((parseFloat(track.style.getPropertyValue('--rtl-mq-dur'))||6)*1000));
                    st.track=track;
                    st.onIter=()=>{
                        if(!bar.isConnected){clearNoticeFlashBar(bar);return;}
                        clearNoticeFlashBar(bar);
                        slot.classList.remove('is-rtl-marquee');
                        track.querySelectorAll('[data-rtl-clone]').forEach(node=>node.remove());
                        track.style.removeProperty('--rtl-mq-dur');
                        st.timer=window.setTimeout(scheduleNextFlip,850);
                    };
                    track.addEventListener('animationiteration',st.onIter);
                    st.timer=window.setTimeout(scheduleNextFlip,durMs+2000);
                    return;
                }
            }
            st.timer=window.setTimeout(scheduleNextFlip,2400);
        }
        window.syncHwFlashBars=function(scope,keepMode=false){
            const root=scope||document.getElementById('subject-overview-popup');
            if(!root)return;
            const cards=root.id&&root.id.startsWith('hw-card-')?[root]:[...root.querySelectorAll('[id^="hw-card-"].has-flash')];
            cards.forEach(card=>{
                const row=card.querySelector('[data-hw-bottom-row]');
                const bar=row?.querySelector('.hw-flash-bar');
                if(!row||!bar)return;
                const rowRect=row.getBoundingClientRect();
                if(!rowRect.width)return;
                const rightEdge=rowRect.right-14;
                let leftBound=rowRect.left+14;
                const togglePill=row.querySelector('[data-hw-toggle-pill]');
                if(togglePill){
                    const tRect=togglePill.getBoundingClientRect();
                    if(tRect.width>0&&tRect.right+12<rightEdge-40){
                        leftBound=Math.max(leftBound,tRect.right+8);
                    }
                }
                const maxW=Math.max(44,Math.floor(rightEdge-leftBound));
                bar.style.maxWidth=`${maxW}px`;
                armNoticeFlashBar(bar,keepMode,'.hw-flash-slot[data-rtl-marquee]');
            });
        };
        window.toggleHomeworkCard=function(cardOrId,forceOpen,clickEvent){
            if(clickEvent&&clickEvent.target&&clickEvent.target.closest('button,a,input,select,textarea,.hw-flash-bar,.slideshow-box'))return;
            if(clickEvent&&window.getSelection?.()?.toString().trim())return;
            const card=typeof cardOrId==='string'?document.getElementById(cardOrId):cardOrId;
            if(!card)return;
            const detailsEl=card.querySelector('[id^="hw-details-"]');
            const arrowEl=card.querySelector('[id^="hw-arrow-"]');
            const txtEl=card.querySelector('[id^="hw-txt-"]');
            if(!detailsEl)return;
            const willOpen=typeof forceOpen==='boolean'?forceOpen:detailsEl.classList.contains('hidden');
            detailsEl.classList.toggle('hidden',!willOpen);
            arrowEl?.classList.toggle('rotate-180',willOpen);
            if(txtEl)txtEl.innerText=willOpen?'TAP TO CLOSE':'TAP TO EXPAND';
            card.classList.toggle('is-hw-expanded',willOpen);
            if(willOpen)window.updateHwExpiryTimers?.(card);
            window.syncHwFlashBars?.(card,true);
            requestAnimationFrame(()=>{ window.hwLetterboxCrop?.refitContainer?.(card); if(willOpen) window.syncRtlMarquee?.(card); });
        };
        if(!window._hwFlashGlobalBound){
            window._hwFlashGlobalBound=true;
            window.addEventListener('resize',()=>requestAnimationFrame(()=>window.syncHwFlashBars?.(null,true)));
            document.addEventListener('visibilitychange',()=>{
                if(document.hidden)return;
                document.querySelectorAll('#subject-overview-popup .hw-flash-bar').forEach(bar=>{
                    if(bar._flashState?.waitingVisible)armNoticeFlashBar(bar,false,bar._flashState.slotSel||'.hw-flash-slot[data-rtl-marquee]');
                });
            });
        }
        function syncNoticeFlashBars(scope,keepMode=false){
            const root=scope||document.getElementById('tracker-homework-notice');
            if(!root)return;
            const cards=root.classList?.contains('notice-card')?[root]:[...root.querySelectorAll('.notice-card.has-flash')];
            cards.forEach(card=>{
                const bar=card.querySelector(':scope > .notice-flash-bar');
                if(!bar)return;
                const cardRect=card.getBoundingClientRect();
                if(!cardRect.width)return;
                const rightEdge=cardRect.right-10;
                let leftBound=cardRect.left+8;
                const uploadEl=card.querySelector('.notice-upload');
                if(uploadEl){
                    const uRect=uploadEl.getBoundingClientRect();
                    if(uRect.width>0&&uRect.right+12<rightEdge-40){
                        leftBound=Math.max(leftBound,uRect.right+6);
                    }
                }
                const maxW=Math.max(44,Math.floor(rightEdge-leftBound));
                bar.style.maxWidth=`${maxW}px`;
                armNoticeFlashBar(bar,keepMode);
            });
        }
        function startNoticeImageCycle(stack){
            let items=[];try{items=JSON.parse(stack.dataset.previewItems||'[]');}catch{}if(!items.length)return;
            const card=stack.closest('.notice-card');let active=stack.querySelector('.is-preview-active'),idle=stack.querySelector('.is-preview-idle'),current=Math.max(0,items.findIndex(item=>item.url===active?.getAttribute('src'))),busy=false;const failed=new Set();let previewSized=false;
            const previewVisible=()=>{if(document.hidden)return false;const r=stack.getBoundingClientRect(),list=stack.closest('.notice-list'),clip=list?.getBoundingClientRect(),top=Math.max(0,clip?.top??0),bottom=Math.min(window.innerHeight,clip?.bottom??window.innerHeight);return r.width>0&&r.height>0&&r.bottom>top&&r.top<bottom&&r.right>0&&r.left<window.innerWidth;};
            const disable=()=>{stack.remove();if(card)card.style.gridTemplateColumns='';};
            const watchActive=(img,index)=>{const item=items[index];let fallbackTried=Boolean(item.fallback&&img.getAttribute('src')===item.fallback);img.onerror=()=>{if(!fallbackTried&&item.fallback){fallbackTried=true;img.src=item.fallback;return;}failed.add(index);if(img===active){if(failed.size>=items.length)disable();else advance();}};};
            const advance=()=>{
                if(!stack.isConnected||busy||items.length<2||(!previewVisible()&&!failed.has(current)))return;
                for(let step=1;step<=items.length;step++){
                    const index=(current+step)%items.length;if(index===current||failed.has(index))continue;busy=true;const item=items[index];let fallbackTried=false,settled=false;
                    idle.onload=()=>{if(settled)return;settled=true;idle.onload=null;if(!stack.isConnected){busy=false;return;}requestAnimationFrame(()=>{if(!stack.isConnected){busy=false;return;}active.classList.remove('is-preview-active');active.classList.add('is-preview-idle');idle.classList.remove('is-preview-idle');idle.classList.add('is-preview-active');const previous=active;active=idle;idle=previous;current=index;if(!previewSized){fitImage(active);previewSized=true;}watchActive(active,index);busy=false;});};
                    idle.onerror=()=>{if(!fallbackTried&&item.fallback){fallbackTried=true;idle.src=item.fallback;return;}if(settled)return;settled=true;failed.add(index);busy=false;if(failed.size>=items.length)disable();else advance();};
                    idle.src=item.url;return;
                }
                if(failed.size>=items.length)disable();
            };
            if(!active)return;const first=items[current];let initialFallback=Boolean(first.fallback&&active.getAttribute('src')===first.fallback);
            active.onload=()=>{if(stack.isConnected){fitImage(active);previewSized=true;watchActive(active,current);}};
            active.onerror=()=>{if(!initialFallback&&first.fallback){initialFallback=true;active.src=first.fallback;return;}failed.add(current);if(items.length===1||failed.size>=items.length)disable();else advance();};
            if(active.complete){if(active.naturalWidth){fitImage(active);previewSized=true;watchActive(active,current);}else active.onerror();}
            else if(active.getAttribute('src')!==first.url)active.src=first.url;
            stack._nextPreview=advance;
        }
        function openNotice(rows,options={}){
            if(!hasTrackerAccess()||(popupSeenThisTab()&&!options.force))return;
            closeNotice();
            let flashToneCounter=0;
            const cards=rows.slice().sort((a,b)=>uploadTime((b.row||[])[12])-uploadTime((a.row||[])[12])).map(item=>{
                if(item.isMovieNotice){
                    const meta=item.movieMeta||{};
                    const r=item.row||[];
                    const mTitle=meta.title||item.titleHint||item.imdbId.toUpperCase();
                    const mYear=meta.year?String(meta.year):'';
                    const isSeries=Boolean(item.episodeSummary||meta.type==='series'||meta.type==='anime');
                    const mType=isSeries?(meta.type==='anime'?'ANIME':'SERIES'):'MOVIE';
                    const mPoster=meta.poster||'';
                    const date=uploadDate(r[12]);
                    const tone=date.relative==='Uploaded Today'?'today':date.relative==='Uploaded Yesterday'?'yesterday':'old';
                    const upload=`<div class="notice-upload is-${tone}" style="margin-top:4px;padding:3px 6px;"><span class="notice-upload-rel">${esc(date.relative)}${date.full?` · ${esc(date.full)}`:''}</span>${date.weekday?`<span class="notice-upload-day">${esc(date.weekday)}</span>`:''}</div>`;
                    const topChips=[`<span class="notice-chip is-mov-type">${esc(isSeries?'📺 '+mType:'🎬 '+mType)}</span>`];
                    if(meta.rating)topChips.push(`<span class="notice-chip is-mov-rate" aria-label="IMDb ${esc(Number(meta.rating).toFixed(1))}"><span class="notice-imdb-logo">IMDb</span><span>★ ${esc(Number(meta.rating).toFixed(1))}</span></span>`);
                    if(meta.age)topChips.push(`<span class="notice-chip is-mov-age">${esc(meta.age)}</span>`);
                    const compactTags=[];
                    const epCodeLowSet=new Set((item.episodeCodes||[]).map(c=>String(c).toLowerCase()));
                    const pushNoticeTag=rawTag=>{
                        const s=String(rawTag||'').trim();
                        if(!s)return;
                        if(item.episodeSummary&&(/^\s*s\d{1,2}(?:\s*e\d{1,3})?\s*$/i.test(s)||epCodeLowSet.has(s.replace(/\s+/g,'').toLowerCase())))return;
                        if(!compactTags.some(x=>x.toLowerCase()===s.toLowerCase()))compactTags.push(s);
                    };
                    (item.labels||[]).forEach(pushNoticeTag);
                    (item.tags||[]).forEach(pushNoticeTag);
                    const finalTags=compactTags.slice(0,2);
                    const metaRowParts=[];
                    if(finalTags.length)metaRowParts.push(...finalTags.map(t=>`<span class="notice-chip notice-chapter" style="min-height:17px;padding:1px 5px;font-size:9px;"><span>${esc(t)}</span></span>`));
                    if(Array.isArray(meta.genres)&&meta.genres.length)metaRowParts.push(`<span class="notice-topic" style="display:inline;margin:0;font-size:9.5px;">${esc(meta.genres.slice(0,2).join(' · '))}</span>`);
                    const subChipsHtml=metaRowParts.length?`<div class="notice-row">${metaRowParts.join('')}</div>`:'';
                    const epLineHtml=item.episodeSummary?`<div class="notice-movie-eps">📺 ${esc(item.episodeSummary)}</div>`:'';
                    const rawPosters=Array.isArray(meta.posters)&&meta.posters.length?meta.posters:(mPoster?[mPoster]:[]);
                    const shufPosters=[...rawPosters];for(let si=shufPosters.length-1;si>0;si--){const sj=Math.floor(Math.random()*(si+1));[shufPosters[si],shufPosters[sj]]=[shufPosters[sj],shufPosters[si]];}
                    const previewItems=shufPosters.map(url=>({url,fallback:mPoster||shufPosters[0]||''}));
                    const firstPoster=previewItems[0]?.url||mPoster;
                    const imageHtml=previewItems.length?`<div class="notice-image-stack" data-preview-items="${esc(JSON.stringify(previewItems))}"><img class="notice-image is-preview-active" src="${esc(firstPoster)}" alt="${esc(mTitle)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"><img class="notice-image is-preview-idle" alt="" aria-hidden="true" decoding="async"></div>`:'';
                    return `<article class="notice-card is-movie-notice" data-notice-open="${item.index}" data-notice-movie-id="${esc(item.imdbId)}" data-notice-movie-season="${item.primarySeason||''}" data-notice-movie-ep="${item.primaryEpisode||''}" data-notice-movie-title="${esc(mTitle)}" role="button" tabindex="0" aria-label="Open ${esc(mTitle)}"><div class="notice-copy"><div class="notice-row">${topChips.join('')}</div><b class="notice-title">${esc(mTitle)}${mYear?` <span style="opacity:.78;font-weight:700">(${esc(mYear)})</span>`:''}</b>${epLineHtml}${subChipsHtml}${upload}</div>${imageHtml}</article>`;
                }
                const r=item.row,subjectCell=window.parseHomeworkLabel(r[0],'Subject'),sub=(subjectCell.custom?subjectCell.label:subjectCell.value)||'Other',type=String(r[8]||'').trim(),f=family(sub);
                const chapterSections=window.parseHomeworkSections(r[1],'Chapter','chapterNumber'),titleSections=window.parseHomeworkSections(r[2],'','chapterName'),pageSections=window.parseHomeworkSections(r[3],'Page No.','page'),topicSections=window.parseHomeworkSections(r[4],'Topic','topic');
                const firstChNum=chapterSections[0]?.lines[0]||'',firstTitle=titleSections[0]?.lines[0]||'',date=uploadDate(r[12]),images=rowImages(r[13]),previewItems=images.popupOnly.length?images.popupOnly:(images.covers[0]?[{url:images.covers[0],fallback:''}]:[]);
                const flashEntries=parseFlashEntries(r[14]);
                const firstFlash=flashEntries[0]||null;
                const hasFlash=flashEntries.length>0,flashTone=hasFlash?((flashToneCounter++)%6):-1;
                const flashHtml=hasFlash?`<div class="notice-flash-bar"${flashEntries.length>1?` data-flash-items="${esc(JSON.stringify(flashEntries))}"`:''}><img class="notice-flash-thumb"${firstFlash.iconUrl?` src="${esc(firstFlash.iconUrl)}"`:' hidden'} alt="" loading="lazy" decoding="async" onerror="this.hidden=true"><span class="notice-flash-slot" data-rtl-marquee><span class="notice-flash-track" data-rtl-track><span class="notice-flash-item" data-rtl-item>${esc(firstFlash.text)}</span></span></span></div>`:'';
                const subject=f==='sst'?'SST':f==='math'?'Maths':f==='science'?'Science':f==='english'?'English':sub;
                const hasSubject=Boolean(sub&&String(sub).toLowerCase()!=='other'),tagChapter=[firstChNum?`Chapter ${firstChNum}`:'',firstTitle].filter(Boolean).join(': ');
                const tags=window.getChapterTopicTags(hasSubject?subject:'',tagChapter);
                const uniqueTags=[...new Set(tags)];
                const rotating=uniqueTags[0]?`<span class="notice-chip notice-subject-tag"${uniqueTags.length>1?` data-tags="${esc(JSON.stringify(uniqueTags))}" data-index="0"`:''}>${esc(uniqueTags[0])}</span>`:'';
                const subjectRow=hasSubject?`<div class="notice-row"><span class="notice-chip notice-subject">${esc(subject)}</span>${rotating}</div>`:'';
                const chapterChips=chapterSections.map(sec=>{const prefix=sec.custom?(sec.label?esc(sec.label)+' ':''):'Chapter ';return`<span class="notice-chip notice-chapter"><span>${prefix}${sec.lines.map(esc).join('<br>')}</span></span>`;}).join('');
                const chapterRow=(type||chapterChips||(!hasSubject&&rotating))?`<div class="notice-row">${type?`<span class="notice-chip notice-type">${esc(type)}</span>`:''}${chapterChips}${!hasSubject?rotating:''}</div>`:'';
                const titleHtml=titleSections.length?titleSections.map((sec,idx)=>`<b class="notice-title"${idx===0?'':' style="margin-top:4px"'}>${sec.label?`<span class="notice-title-label">${esc(sec.label)}:</span>`:''}${sec.lines.map(esc).join('<br>')}</b>`).join(''):`<b class="notice-title">Study item</b>`;
                const firstTopicHtml=topicSections.length>=2?(()=>{const sec=topicSections[0],prefix=sec.custom?(sec.label?`<span class="notice-topic-label">${esc(sec.label)}: </span>`:''):`<span class="notice-topic-label">Topic: </span>`;return`<span class="notice-topic">${prefix}${sec.lines.map(esc).join('<br>')}</span>`;})():'';
                const pageHtml=pageSections.map((sec,idx)=>{const prefix=sec.custom?(sec.label?esc(sec.label)+': ':''):'Page No. ';return`<span class="notice-page"${idx===0?'':' style="margin-top:4px"'}>${prefix}${sec.lines.map(esc).join('<br>')}</span>`;}).join('');
                const imageHtml=previewItems.length?`<div class="notice-image-stack" data-preview-items="${esc(JSON.stringify(previewItems))}"><img class="notice-image is-preview-active" src="${esc(previewItems[0].url)}" alt="Study material" loading="lazy" decoding="async"><img class="notice-image is-preview-idle" alt="" aria-hidden="true" decoding="async"></div>`:'';
                const tone=date.relative==='Uploaded Today'?'today':date.relative==='Uploaded Yesterday'?'yesterday':'old';
                const upload=`<div class="notice-upload is-${tone}"><span class="notice-upload-rel">${esc(date.relative)}</span>${date.full?`<span class="notice-upload-date">${esc(date.full)}</span><span class="notice-upload-day">${esc(date.weekday)}</span>`:''}</div>`;
                return `<article class="notice-card${hasFlash?' has-flash':''}"${hasFlash?` data-flash-tone="${flashTone}"`:''} data-notice-open="${item.index}" data-notice-subject="${esc(sub)}" data-notice-title="${esc(firstTitle||firstChNum||'')}" role="button" tabindex="0" aria-label="Open ${esc(subject)} homework update"><div class="notice-copy">${subjectRow}${chapterRow}${titleHtml}${firstTopicHtml}${pageHtml}${upload}</div>${imageHtml}${flashHtml}</article>`;
            }).join('');
            const clockParts=typeof window.getFormattedClockParts==='function'?window.getFormattedClockParts():{timeText:new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).toUpperCase(),dateText:new Date().toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'})};
            const noticeAcctName=window.isAdmin?'Admin':(window.studentName||localStorage.getItem('tracker_student_name')||'User');
            const noticeAdminFlag=Boolean(window.isAdmin);
            const noticeWeatherHtml=typeof window.getRanchiWeatherStripHtml==='function'?window.getRanchiWeatherStripHtml():'<div class="notice-w-row"><span class="notice-w-left"><span class="notice-w-icon" aria-hidden="true">🌦️</span><span>Loading weather…</span></span></div><div class="notice-clock-row"><span class="notice-aqi-badge">AQI · Syncing</span><div class="notice-flip-box"><span class="notice-flip-text">Syncing…</span></div></div>';
            document.body.insertAdjacentHTML('beforeend',`<div id="tracker-homework-notice" role="dialog" aria-modal="true" aria-label="Homework Updates"><section class="notice-box"><header style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.08)"><div class="notice-head-clock"><span class="notice-head-time" data-notice-clock-time>${esc(clockParts.timeText)}</span><span class="notice-head-date" data-notice-clock-date>${esc(clockParts.dateText)}</span></div><div class="notice-head-actions"><span class="notice-user-pill${noticeAdminFlag?' is-admin':''}" title="${esc(noticeAcctName)}"><i class="fa-solid ${noticeAdminFlag?'fa-shield-halved':'fa-user'}" aria-hidden="true"></i><span data-marquee-wrap><span data-marquee-track>${esc(noticeAcctName)}</span></span></span><button type="button" data-notice-logout class="notice-logout-btn${noticeAdminFlag?' is-admin':''}" title="${esc(noticeAcctName)} · Logout" aria-label="Logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i></button><button type="button" data-notice-close aria-label="Close" style="width:28px;height:28px;border:1px solid rgba(248,113,113,.4);border-radius:50%;background:#3b1118;color:#fca5a5;font-size:17px;flex:0 0 28px;display:grid;place-items:center">×</button></div></header><div class="notice-weather-strip" data-ranchi-weather-strip>${noticeWeatherHtml}</div><div class="notice-list">${cards}</div><footer class="notice-foot" data-notice-foot hidden><span>Tap any update card to open</span></footer></section></div>`);
            markPopupSeenThisTab();
            window.syncNoticeBottomBarLock?.(true);
            window.ensureLiveClockTicker?.();
            const noticeRoot=document.getElementById('tracker-homework-notice');
            const noticeList=noticeRoot?.querySelector('.notice-list');
            const noticeFoot=noticeRoot?.querySelector('[data-notice-foot]');
            const syncNoticeFoot=()=>{
                if(!noticeList||!noticeFoot||!noticeRoot?.isConnected)return;
                const scrollable=noticeList.scrollHeight>noticeList.clientHeight+24;
                noticeFoot.hidden=!scrollable;
                window.SharedJumpTop?.schedule?.();
            };
            if(noticeRoot&&noticeList){
                const noticeBox=noticeRoot.querySelector('.notice-box');
                noticeRoot._jumpTopRecord=window.SharedJumpTop?.mount?.({
                    scroller:noticeList,
                    host:noticeRoot,
                    color:'#38bdf8',
                    alignYWith:noticeFoot||undefined,
                    bottom:()=>noticeBox?.isConnected?Math.max(76,Math.round(window.innerHeight-noticeBox.getBoundingClientRect().bottom+4)):'',
                    right:()=>noticeBox?.isConnected?Math.max(12,Math.round(window.innerWidth-noticeBox.getBoundingClientRect().right+10)):'',
                    threshold:24,
                    label:'Back to top of updates'
                });
            }
            requestAnimationFrame(()=>{syncNoticeFoot();window.syncOverflowMarquee?.(noticeRoot);window.syncRtlMarquee?.(noticeRoot);window.syncWeatherFlippers?.(noticeRoot,false);syncNoticeFlashBars(noticeRoot,false);});
            const stopNoticeEvent=event=>event.stopPropagation();
            ['pointerdown','pointerup','touchstart','touchend'].forEach(type=>noticeRoot.addEventListener(type,stopNoticeEvent,type==='touchstart'?{passive:true}:false));
            noticeRoot.addEventListener('click',event=>{
                event.stopPropagation();
                if(event.target.closest('[data-notice-logout]')){
                    closeNotice(noticeRoot);
                    if(window.isAdmin)window.adminLogout?.();
                    else window.studentLogout?.();
                    return;
                }
                const closeButton=event.target.closest('[data-notice-close]');
                if(event.target===noticeRoot||closeButton){closeNotice(noticeRoot);return;}
                const card=event.target.closest('.notice-card[data-notice-open]');
                if(!card)return;
                card.classList.add('is-pressed');
                const movieImdbId=card.dataset.noticeMovieId;
                if(movieImdbId){
                    const sNum=Number(card.dataset.noticeMovieSeason)||null;
                    const eNum=Number(card.dataset.noticeMovieEp)||null;
                    const tHint=card.dataset.noticeMovieTitle||'';
                    setTimeout(()=>{
                        if(noticeRoot.isConnected)closeNotice(noticeRoot);
                        window.openMovieDetailById?.(movieImdbId,{seasonNum:sNum,episodeNum:eNum,titleHint:tHint});
                    },80);
                    return;
                }
                const subject=card.dataset.noticeSubject,rowIndex=Number(card.dataset.noticeOpen),titleHint=card.dataset.noticeTitle||'';
                setTimeout(()=>{if(noticeRoot.isConnected)openHomeworkInPlace(subject,rowIndex,titleHint);},100);
            });
            noticeRoot.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('.notice-card[data-notice-open]')){event.preventDefault();event.target.click();}});
            const previewStacks=[...noticeRoot.querySelectorAll('.notice-image-stack')];previewStacks.forEach(startNoticeImageCycle);
            const setNoticeInterval=(fn,ms)=>window.SceneActivity?.setVisibleInterval ? window.SceneActivity.setVisibleInterval(noticeRoot, fn, ms) : setInterval(fn, ms);
            const clearNoticeInterval=t=>{if(!t)return;if(typeof t==='object'&&window.SceneActivity?.clearVisibleInterval)window.SceneActivity.clearVisibleInterval(t);else clearInterval(t);};
            noticeRoot._clearNoticeInterval=clearNoticeInterval;
            if(previewStacks.some(stack=>{try{return JSON.parse(stack.dataset.previewItems||'[]').length>1;}catch{return false;}}))noticeRoot._previewCycleTimer=setNoticeInterval(()=>previewStacks.forEach(stack=>stack._nextPreview?.()),2500);
            const refitAll=()=>{document.querySelectorAll('#tracker-homework-notice .notice-image.is-preview-active').forEach(img=>{if(img.complete&&img.naturalWidth)fitImage(img);});syncNoticeFoot();};
            document.querySelectorAll('#tracker-homework-notice .notice-image.is-preview-active').forEach(img=>{if(img.complete&&img.naturalWidth)requestAnimationFrame(()=>{fitImage(img);syncNoticeFoot();});else img.addEventListener('load',()=>requestAnimationFrame(()=>{fitImage(img);syncNoticeFoot();}),{once:true});});
            noticeRoot._onResize=()=>requestAnimationFrame(()=>{refitAll();window.syncOverflowMarquee?.(noticeRoot);window.syncRtlMarquee?.(noticeRoot);window.syncWeatherFlippers?.(noticeRoot,true);syncNoticeFlashBars(noticeRoot,true);});
            noticeRoot._onVisibility=()=>{if(!document.hidden&&noticeRoot.isConnected)noticeRoot.querySelectorAll('.notice-flash-bar').forEach(bar=>{if(bar._flashState?.waitingVisible)armNoticeFlashBar(bar,false);});};
            document.addEventListener('visibilitychange',noticeRoot._onVisibility);
            window.addEventListener('resize',noticeRoot._onResize);
            const rotating=[...document.querySelectorAll('#tracker-homework-notice .notice-subject-tag[data-tags]')];if(rotating.length)tagTimer=setNoticeInterval(()=>rotating.forEach(chip=>{let tags=[];try{tags=JSON.parse(chip.dataset.tags||'[]');}catch{}if(tags.length<2)return;const index=(Number(chip.dataset.index||0)+1)%tags.length;chip.classList.add('is-flipping');setTimeout(()=>{chip.textContent=tags[index];chip.dataset.index=String(index);chip.classList.remove('is-flipping');},110);}),2600);
            window.SceneActivity?.refresh?.();
        }
        function closeNotice(root=document.getElementById('tracker-homework-notice')){if(root?._onResize)window.removeEventListener('resize',root._onResize);if(root?._onVisibility)document.removeEventListener('visibilitychange',root._onVisibility);root?.querySelectorAll?.('.notice-flash-bar')?.forEach(clearNoticeFlashBar);const clearFn=root?._clearNoticeInterval||(t=>clearInterval(t));if(root?._previewCycleTimer)clearFn(root._previewCycleTimer);if(tagTimer){clearFn(tagTimer);tagTimer=0;}root?._jumpTopRecord?.cleanup?.();root?.remove();window.syncNoticeBottomBarLock?.(false);window.SharedJumpTop?.schedule?.();window.SceneActivity?.refresh?.();}
        window.closeHomeworkNotice = closeNotice;
        window.openHomeNotificationsFromBell = async function() {
            if (!hasTrackerAccess()) return;
            dismissLiveUpdateToast();
            if (window._homeNoticeLoaded && Array.isArray(window._homeNoticeRows) && window._homeNoticeRows.length) {
                openNotice(window._homeNoticeRows, { force: true });
                return;
            }
            await checkIndexNotifications(false, true);
        };
        async function checkIndexNotifications(initial=false, manualOpen=false){
            if(!hasTrackerAccess()||(!navigator.onLine&&!manualOpen)||notificationPollBusy)return;
            if(!initial&&!manualOpen&&Date.now()-lastNotificationCheckAt<8000)return;
            notificationPollBusy=true;lastNotificationCheckAt=Date.now();
            try{
                const csvText=await (window.fetchSharedHwCsv ? window.fetchSharedHwCsv(sheetUrl,{force:manualOpen,timeoutMs:12000}) : fetch(sheetUrl,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Sheet is unavailable');return r.text();}));
                const sourceRows=window.parseCSVData(csvText).slice(1);
                const fingerprintRows=sourceRows.filter(row=>row.some(value=>String(value??'').trim()));
                const rawActive=sourceRows.map((row,offset)=>({row,index:offset+1})).filter(item=>item.row[0]?.trim()&&item.row.slice(1).some(value=>String(value??'').trim())&&activeExpiry(item.row[11]));
                const academicRows=[];
                const movieRawRows=[];
                for(const item of rawActive){
                    if(window.MovieSheetSync?.parseTarget?.(item.row[0]))movieRawRows.push(item);
                    else academicRows.push(item);
                }
                let movieNoticeItems=[];
                if(movieRawRows.length&&window.MovieSheetSync?.groupNoticeRows){
                    movieNoticeItems=window.MovieSheetSync.groupNoticeRows(movieRawRows);
                    window.MovieSheetSync.attachCachedMetaForNotices?.(movieNoticeItems);
                }
                const rows=[...academicRows,...movieNoticeItems];
                const prevSigs = readStoredNoticeSigs();
                const currSigs = serializeNoticeRowSigs(rows);
                const changedSubjects = findChangedSubjects(prevSigs, rows);
                saveStoredNoticeSigs(currSigs);
                window._homeNoticeRows = rows;
                window._homeNoticeLoaded = true;
                window._homeNoticeFailed = false;
                window.syncHomeNoticeBellButton?.();
                const fingerprint=fingerprintHomeworkRows(fingerprintRows),previous=readHomeworkFingerprint();
                const changed=Boolean(previous&&fingerprint&&previous!==fingerprint);
                saveHomeworkFingerprint(fingerprint);
                if (manualOpen) {
                    if (rows.length) openNotice(rows, { newUpdates: changed, force: true });
                    else showLiveSheetUpdateToast([], []);
                    return;
                }
                const alreadyOpenNotice = document.getElementById('tracker-homework-notice');
                if (alreadyOpenNotice && changed && rows.length) {
                    openNotice(rows, { newUpdates: true, force: true });
                } else if (rows.length && initial && !popupSeenThisTab()) {
                    openNotice(rows, { newUpdates: false, force: false });
                } else if (changed && rows.length) {
                    showLiveSheetUpdateToast(rows, changedSubjects);
                }
                if (movieNoticeItems.length && window.MovieSheetSync?.prefetchMetaForNotices) {
                    window.MovieSheetSync.prefetchMetaForNotices(movieNoticeItems).then(updated => {
                        if (updated && document.getElementById('tracker-homework-notice')) {
                            openNotice(window._homeNoticeRows || rows, { force: true });
                        }
                    }).catch(() => {});
                }
            }catch(error){
                window._homeNoticeFailed = true;
                window.syncHomeNoticeBellButton?.();
                if(initial)noticeShown=false;
            }
            finally{notificationPollBusy=false;}
        }
        function startNotificationPolling(){
            if(notificationPollTimer)return;
            notificationPollTimer=setInterval(()=>{if(!document.hidden&&navigator.onLine)checkIndexNotifications(false);},90000);
        }
        function syncNotificationsWhenReady(){
            if(!hasTrackerAccess())return;
            startNotificationPolling();
            if(!noticeShown){noticeShown=true;checkIndexNotifications(true);}
        }
        function openHomeworkInPlace(subject,index,titleHint=''){
            const target=norm(subject),names=typeof subjectTotals!=='undefined'?Object.keys(subjectTotals):[],actual=names.find(n=>norm(n)===target)||names.find(n=>norm(n).includes(target)||target.includes(norm(n)))||names.find(n=>family(n)===family(subject)||window.hwSubjectMatches?.(n,subject))||subject;
            window.queuePendingHomeworkRedirect?.(actual,index,titleHint);
            if(!window.requireTrackerLogin(actual)){window.pendingHomeworkTab=true;closeNotice();return;}
            closeNotice();
            if(typeof window.showSubjectOverview!=='function')return;
            window.showSubjectOverview(actual);
        }
        window.addEventListener('keydown',event=>{if(event.key==='Escape')closeNotice();});
        window.addEventListener('online',()=>{if(!hasTrackerAccess())return;if(!noticeShown)syncNotificationsWhenReady();else checkIndexNotifications(false);});
        window.addEventListener('pageshow',event=>{if(!event.persisted||!hasTrackerAccess())return;if(!noticeShown)syncNotificationsWhenReady();else checkIndexNotifications(false);});
        document.addEventListener('visibilitychange',()=>{if(document.hidden||!hasTrackerAccess())return;if(!noticeShown)syncNotificationsWhenReady();else checkIndexNotifications(false);});
        window.addEventListener('tracker-authenticated',()=>setTimeout(syncNotificationsWhenReady,0));
        window.addEventListener('DOMContentLoaded',()=>setTimeout(syncNotificationsWhenReady,850),{once:true});
    })();
;
(() => {
        const nightToggle = document.getElementById('night-mode-checkbox');
        const colorModeKey = 'index-page-color-mode-v1';
        const prefsStorageKey = 'index-theme-preferences-v1';
        const weatherCacheKey = 'ranchi_weather_cache_v1';

        const DEFAULT_LOCATION = {
            name: 'Ranchi',
            state: 'Jharkhand',
            country: 'India',
            lat: 23.3775,
            lon: 85.3055
        };

        const RECENT_LOCATIONS_KEY = 'tracker_recent_locations_v1';
        const readRecentLocations = () => {
            const cur = typeof getActiveLoc === 'function' ? getActiveLoc() : DEFAULT_LOCATION;
            const list = [cur];
            try {
                const raw = JSON.parse(localStorage.getItem(RECENT_LOCATIONS_KEY) || '[]');
                if (Array.isArray(raw)) {
                    raw.forEach(item => {
                        const clean = sanitizeLocationObj(item);
                        if (!list.some(x => getLocationKey(x) === getLocationKey(clean))) list.push(clean);
                    });
                }
            } catch (_) {}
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
            } catch (_) {}
        };
        const hasClearableRecents = curLoc => {
            const activeKey = getLocationKey(curLoc);
            try {
                const raw = JSON.parse(localStorage.getItem(RECENT_LOCATIONS_KEY) || '[]');
                return Array.isArray(raw) && raw.some(it => getLocationKey(sanitizeLocationObj(it)) !== activeKey);
            } catch (_) {
                return false;
            }
        };
        const clearRecentLocations = () => {
            try { localStorage.removeItem(RECENT_LOCATIONS_KEY); } catch (_) {}
        };

        const normalizeBrightnessVal = val => {
            const num = Number(val);
            if (!Number.isFinite(num)) return 100;
            return Math.round(Math.max(30, Math.min(125, num)) * 100) / 100;
        };

        const sanitizeLocationObj = raw => {
            if (!raw || typeof raw !== 'object') return { ...DEFAULT_LOCATION };
            const lat = Number(raw.lat);
            const lon = Number(raw.lon);
            const name = String(raw.name || '').trim();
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
            const safe = sanitizeLocationObj(loc);
            return `${safe.lat.toFixed(3)},${safe.lon.toFixed(3)}`;
        };

        const DEFAULT_PREFS = {
            autoNightEnabled: true,
            nightStart: '18:00',
            nightEnd: '06:00',
            brightness: 100,
            colorFilter: 'none',
            timeFormat: '12',
            manualWindow: '',
            manualMode: '',
            location: { ...DEFAULT_LOCATION }
        };

        const COLOR_FILTERS = [
            { id: 'none', label: 'Normal', dot: '#38bdf8' },
            { id: 'warm', label: 'Warm Eye', dot: '#fb923c' },
            { id: 'sepia', label: 'Sepia', dot: '#b8864b' },
            { id: 'amber', label: 'Bedtime', dot: '#ea580c' },
            { id: 'cool', label: 'Cool Blue', dot: '#3b82f6' },
            { id: 'oled', label: 'Soft Dim', dot: '#334155' },
            { id: 'grayscale', label: 'B&W', dot: '#94a3b8' }
        ];

        const parseMinutes = hhmm => {
            const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
            if (!m) return null;
            const h = Math.max(0, Math.min(23, Number(m[1])));
            const min = Math.max(0, Math.min(59, Number(m[2])));
            return h * 60 + min;
        };

        const isNightBySchedule = prefs => {
            const start = parseMinutes(prefs.nightStart);
            const end = parseMinutes(prefs.nightEnd);
            if (start === null || end === null || start === end) return false;
            const now = new Date();
            const cur = now.getHours() * 60 + now.getMinutes();
            return start > end ? (cur >= start || cur < end) : (cur >= start && cur < end);
        };

        const loadThemePrefs = () => {
            try {
                const raw = localStorage.getItem(prefsStorageKey);
                if (!raw) return { ...DEFAULT_PREFS };
                const parsed = JSON.parse(raw);
                const validFilterIds = new Set(COLOR_FILTERS.map(f => f.id));
                const legacyFilter = validFilterIds.has(parsed.colorFilter)
                    ? parsed.colorFilter
                    : (validFilterIds.has(parsed.dayFilter) && parsed.dayFilter !== 'none'
                        ? parsed.dayFilter
                        : (validFilterIds.has(parsed.nightFilter) ? parsed.nightFilter : 'none'));
                const rawBrightness = parsed.brightness !== undefined
                    ? parsed.brightness
                    : (parsed.dayBrightness !== undefined ? parsed.dayBrightness : parsed.nightBrightness);
                const rawLoc = parsed.location;
                const isOldDefaultRanchi = rawLoc && (rawLoc.name === 'Ratu Road, Ranchi' || (rawLoc.name === 'Ranchi' && Math.abs(Number(rawLoc.lat) - 23.3441) < 0.002 && Math.abs(Number(rawLoc.lon) - 85.3096) < 0.002));
                return {
                    autoNightEnabled: typeof parsed.autoNightEnabled === 'boolean' ? parsed.autoNightEnabled : DEFAULT_PREFS.autoNightEnabled,
                    nightStart: parseMinutes(parsed.nightStart) !== null ? parsed.nightStart : DEFAULT_PREFS.nightStart,
                    nightEnd: parseMinutes(parsed.nightEnd) !== null ? parsed.nightEnd : DEFAULT_PREFS.nightEnd,
                    brightness: normalizeBrightnessVal(rawBrightness),
                    colorFilter: legacyFilter,
                    timeFormat: parsed.timeFormat === '24' ? '24' : '12',
                    manualWindow: parsed.manualWindow === 'day' || parsed.manualWindow === 'night' ? parsed.manualWindow : '',
                    manualMode: parsed.manualMode === 'day' || parsed.manualMode === 'night' ? parsed.manualMode : '',
                    location: isOldDefaultRanchi ? { ...DEFAULT_LOCATION } : sanitizeLocationObj(rawLoc)
                };
            } catch (_) {
                return { ...DEFAULT_PREFS };
            }
        };

        let themePrefs = loadThemePrefs();
        const saveThemePrefs = () => {
            try {
                localStorage.setItem(prefsStorageKey, JSON.stringify(themePrefs));
            } catch (_) {}
        };

        let savedColorMode = '';
        try {
            savedColorMode = localStorage.getItem(colorModeKey) || '';
        } catch (_) {}

        if (nightToggle) {
            const resolveInitialNightState = () => {
                if (themePrefs.autoNightEnabled) {
                    const schedWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
                    if (themePrefs.manualWindow === schedWindow && (themePrefs.manualMode === 'day' || themePrefs.manualMode === 'night')) {
                        return themePrefs.manualMode === 'night';
                    }
                    return schedWindow === 'night';
                }
                return savedColorMode === 'day' ? false : true;
            };
            nightToggle.checked = resolveInitialNightState();
            const themeRoot = document.documentElement;

            const switchAnimStates = new WeakMap();
            const easeOutSoft = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 2.4);
            const sampleAxis = (st, key, now, defaultVal) => {
                if (!st) return defaultVal;
                const s = st[key];
                if (!s) return defaultVal;
                if (!s.dur || now >= s.start + s.dur) return s.to;
                return s.from + (s.to - s.from) * easeOutSoft((now - s.start) / s.dur);
            };
            const animateThemeSwitchVisual = (switchEl, isNight) => {
                if (!switchEl || typeof switchEl.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
                const circle = switchEl.querySelector('.theme-switch__circle-container');
                const moon = switchEl.querySelector('.theme-switch__moon');
                const clouds = switchEl.querySelector('.theme-switch__clouds');
                const stars = switchEl.querySelector('.theme-switch__stars-container');
                const nightBg = switchEl.querySelector('.theme-switch__night-bg');
                if (!circle || !moon) return;
                switchEl.dataset.waapi = 'true';

                const target = isNight ? 1 : 0;
                const now = performance.now();
                let st = switchAnimStates.get(switchEl);
                if (!st) {
                    const initial = isNight ? 0 : 1;
                    st = {
                        gen: 0,
                        remaining: 0,
                        anims: [],
                        circle: { from: initial, to: initial, start: 0, dur: 0 },
                        morph: { from: initial, to: initial, start: 0, dur: 0 }
                    };
                    switchAnimStates.set(switchEl, st);
                }

                const curCircle = sampleAxis(st, 'circle', now, isNight ? 0 : 1);
                const curMorph = sampleAxis(st, 'morph', now, isNight ? 0 : 1);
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

                const ease = 'cubic-bezier(0.22, 0.72, 0.36, 1)';
                pushAnim(circle, [
                    { transform: `translate3d(${(curCircle * 3.125).toFixed(4)}em, 0, 0)` },
                    { transform: `translate3d(${(target * 3.125).toFixed(4)}em, 0, 0)` }
                ], circleDur, ease);
                pushAnim(moon, [
                    { transform: `translate3d(${((1 - curMorph) * 100).toFixed(2)}%, 0, 0)` },
                    { transform: `translate3d(${((1 - target) * 100).toFixed(2)}%, 0, 0)` }
                ], morphDur, ease);
                pushAnim(clouds, [
                    { transform: `translate3d(0, ${(curMorph * 150).toFixed(1)}%, 0)`, opacity: (1 - curMorph).toFixed(3) },
                    { transform: `translate3d(0, ${(target * 150).toFixed(1)}%, 0)`, opacity: (1 - target).toFixed(3) }
                ], morphDur, ease);
                pushAnim(stars, [
                    { transform: `translate3d(0, calc(-50% + ${((1 - curMorph) * -140).toFixed(1)}%), 0)`, opacity: curMorph.toFixed(3) },
                    { transform: `translate3d(0, calc(-50% + ${((1 - target) * -140).toFixed(1)}%), 0)`, opacity: target.toFixed(3) }
                ], morphDur, ease);
                pushAnim(nightBg, [
                    { opacity: curMorph },
                    { opacity: target }
                ], morphDur, 'ease');
                return { commitDelayMs: Math.round(Math.max(circleDur * 0.78, morphDur * 0.48)), morphDur };
            };

            let themeCommitTimer = 0;
            let themePostTimer = 0;
            const applyPageTheme = (animate = false, sourceToggle = nightToggle, snapTransitions = true) => {
                const isNight = Boolean(sourceToggle?.checked);
                const isDay = !isNight;
                const switchEl = sourceToggle?.closest('.theme-switch') || null;

                document.querySelectorAll('.theme-switch__checkbox').forEach(toggle => {
                    if (toggle !== sourceToggle && toggle.checked !== isNight) toggle.checked = isNight;
                });

                if (themeCommitTimer) {
                    clearTimeout(themeCommitTimer);
                    themeCommitTimer = 0;
                }
                if (themePostTimer) {
                    clearTimeout(themePostTimer);
                    themePostTimer = 0;
                }

                if (isNight) window.syncDaySwitchBirds?.(false);
                const animMeta = (animate && snapTransitions && switchEl)
                    ? animateThemeSwitchVisual(switchEl, isNight)
                    : null;

                const finishThemeSideEffects = (immediate = false) => {
                    const saveAndSpawn = () => {
                        try {
                            localStorage.setItem(colorModeKey, isDay ? 'day' : 'night');
                        } catch (_) {}
                        if (isDay) window.syncDaySwitchBirds?.(true);
                    };
                    if (immediate) {
                        saveAndSpawn();
                    } else {
                        const tailDelay = animMeta ? Math.max(80, animMeta.morphDur - animMeta.commitDelayMs + 40) : 80;
                        themePostTimer = window.setTimeout(() => {
                            themePostTimer = 0;
                            saveAndSpawn();
                        }, tailDelay);
                    }
                };

                const commitTheme = (immediateSideEffects = false) => {
                    themeRoot.classList.toggle('day-theme-active', isDay);
                    themeRoot.dataset.colorMode = isDay ? 'day' : 'night';
                    if (document.getElementById('summary-read-modal')) {
                        requestAnimationFrame(() => window.syncSummaryReadTheme?.());
                    }
                    if (themePrefs.colorFilter && themePrefs.colorFilter !== 'none') {
                        window.syncThemeVisualAdjustments?.(isDay);
                    }
                    finishThemeSideEffects(immediateSideEffects);
                };

                if (!animMeta || animMeta.commitDelayMs <= 0) {
                    commitTheme(true);
                } else {
                    // Commit page theme ~480ms into the slide (after launch settles, before unnecessary 1s wait) with 1 single style pass
                    themeCommitTimer = window.setTimeout(() => {
                        themeCommitTimer = 0;
                        requestAnimationFrame(() => commitTheme(false));
                    }, animMeta.commitDelayMs);
                }
            };

            (() => {
                const rand = (min, max) => min + Math.random() * (max - min);
                const minConcurrentBirds = 4;
                const maxConcurrentBirds = 7;
                let waveTimer = 0;
                let currentOwnerSwitch = null;
                const subTimers = new Set();
                const activeBirds = new Set();

                // Cached SVG template avoids repeated HTML/SVG string parsing on very low-end devices
                const birdTemplate = document.createElement('span');
                birdTemplate.className = 'theme-switch__bird-track';
                birdTemplate.innerHTML = '<svg class="theme-switch__bird-wing" viewBox="0 0 16 9" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0.6 6.4C2.6 1.2 5.9 1.1 8 5.1C10.1 1.1 13.4 1.2 15.4 6.4C13 3.4 10.2 3.7 8 7.4C5.8 3.7 3 3.4 0.6 6.4Z" fill="currentColor"></path></svg>';

                // Exact .theme-switch__clouds puff circles in em coordinates (5.625em x 2.5em box)
                const cloudCircles = [
                    [5.062, 0.375, 1.04],  // top-right light-blue puff
                    [5.562, 0.750, 1.04],  // top-right white puff
                    [4.937, 1.875, 0.60],
                    [5.437, 2.188, 0.60],
                    [4.312, 2.063, 0.60],
                    [3.875, 2.188, 0.60],
                    [2.937, 2.188, 0.60],
                    [2.187, 2.438, 0.58],
                    [1.437, 2.375, 0.58],
                    [0.625, 2.188, 0.58],
                    [3.562, 2.500, 0.60],
                    [4.562, 2.438, 0.60]
                ];
                const isPointInClouds = (x, y) => {
                    for (let i = 0; i < cloudCircles.length; i++) {
                        const c = cloudCircles[i];
                        const dx = x - c[0];
                        const dy = y - c[1];
                        if (dx * dx + dy * dy <= c[2] * c[2]) return true;
                    }
                    return y >= 2.05;
                };

                const clearBirds = () => {
                    if (waveTimer) {
                        clearTimeout(waveTimer);
                        waveTimer = 0;
                    }
                    subTimers.forEach(t => clearTimeout(t));
                    subTimers.clear();
                    activeBirds.forEach(entry => {
                        try { entry.anim?.cancel(); } catch {}
                        entry.el?.remove();
                    });
                    activeBirds.clear();
                };

                const isSwitchVisible = sw => {
                    if (!sw || !sw.isConnected || !sw.getClientRects().length) return false;
                    if (sw.closest('[inert], .ui-bg-locked, .hidden, [hidden]')) return false;
                    const overlayBlocked = sw.closest('.opacity-0, .pointer-events-none');
                    if (overlayBlocked && !sw.closest('#module-shortcuts')) return false;
                    const cs = getComputedStyle(sw);
                    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
                };

                const findForegroundThemeSwitch = () => {
                    const topOverlay = window.SceneActivity?.getActiveOverlay?.() || null;
                    if (topOverlay) {
                        const modalSwitches = [...topOverlay.querySelectorAll('.theme-switch')];
                        for (let i = modalSwitches.length - 1; i >= 0; i--) {
                            if (isSwitchVisible(modalSwitches[i])) return modalSwitches[i];
                        }
                        const homeSw = document.querySelector('#module-shortcuts .theme-switch');
                        return isSwitchVisible(homeSw) ? homeSw : null;
                    }
                    const candidates = [...document.querySelectorAll('.theme-switch')];
                    for (let i = candidates.length - 1; i >= 0; i--) {
                        if (isSwitchVisible(candidates[i])) return candidates[i];
                    }
                    return null;
                };

                const getVisibleBirdLayers = () => {
                    const owner = currentOwnerSwitch && isSwitchVisible(currentOwnerSwitch)
                        ? currentOwnerSwitch
                        : findForegroundThemeSwitch();
                    currentOwnerSwitch = owner || null;
                    return {
                        frontLayer: owner?.querySelector('.theme-switch__birds--front') || null,
                        backLayer: owner?.querySelector('.theme-switch__birds--back') || null
                    };
                };

                const samplePathPoint = (pts, u) => {
                    const scaled = Math.max(0, Math.min(1, u)) * 3;
                    const seg = Math.min(2, Math.floor(scaled));
                    const localT = scaled - seg;
                    const a = pts[seg];
                    const b = pts[seg + 1];
                    return [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT];
                };

                const spawnBird = (frontLayer, backLayer) => {
                    if (!frontLayer || !frontLayer.isConnected || activeBirds.size >= maxConcurrentBirds) return;
                    if (document.hidden || !themeRoot.classList.contains('day-theme-active')) return;
                    if (typeof Element.prototype.animate !== 'function') return;

                    // Three natural depth modes — ALL stay strictly in front of the Sun:
                    //  - 'front' (~42%): crisp across Sun, open sky, & clouds
                    //  - 'mist'  (~30%): flies in front of Sun & open sky at full opacity, fades ONLY while coordinates intersect cloud puffs
                    //  - 'back'  (~28%): passes behind clouds (strictly x >= 2.52em, never behind Sun), crisp in open sky
                    const depthRoll = Math.random();
                    const mode = (!backLayer || depthRoll < 0.42)
                        ? 'front'
                        : (depthRoll < 0.72 ? 'mist' : 'back');
                    const targetLayer = mode === 'back' ? backLayer : frontLayer;

                    const leftToRight = Math.random() >= 0.48;
                    const pathStyle = Math.random();
                    let p0;
                    let p1;
                    let p2;
                    let p3;

                    if (mode === 'back') {
                        // Stay strictly right of the yellow Sun (right edge ~2.32em); start/end off-edge or deep behind bottom cloud cover
                        if (pathStyle < 0.36) {
                            // Top-sky dive behind right/bottom clouds or top exit
                            const enterTop = Math.random() >= 0.5;
                            p0 = enterTop ? [rand(2.65, 4.35), -0.52] : [rand(2.58, 3.85), rand(1.95, 2.42)];
                            p1 = [rand(2.85, 4.45), rand(0.38, 1.15)];
                            p2 = [rand(3.45, 5.10), rand(0.45, 1.45)];
                            p3 = enterTop ? [6.15, rand(0.42, 1.90)] : [rand(2.65, 4.55), -0.52];
                        } else {
                            p0 = leftToRight ? [rand(2.54, 3.45), rand(1.95, 2.42)] : [6.15, rand(0.30, 1.85)];
                            p3 = leftToRight ? [6.15, rand(0.32, 1.85)] : [rand(2.54, 3.55), rand(1.95, 2.42)];
                            p1 = leftToRight
                                ? [rand(2.95, 4.10), rand(0.30, 1.35)]
                                : [rand(4.20, 5.20), rand(0.28, 1.55)];
                            p2 = leftToRight
                                ? [rand(4.25, 5.35), rand(0.28, 1.55)]
                                : [rand(2.85, 3.95), rand(0.45, 1.55)];
                        }
                    } else if (pathStyle < 0.24) {
                        // Diagonal top-edge dive or climb over Sun & clouds
                        const swoopRight = Math.random() >= 0.45;
                        p0 = swoopRight ? [rand(-0.55, 2.65), -0.52] : [6.15, rand(0.22, 1.68)];
                        p1 = [rand(1.15, 2.85), rand(0.35, 1.38)];
                        p2 = [rand(2.65, 4.45), rand(0.26, 1.56)];
                        p3 = swoopRight ? [6.15, rand(0.24, 1.75)] : [rand(-0.55, 2.75), -0.52];
                    } else {
                        const yMax = mode === 'mist' ? 1.92 : 1.62;
                        const y0 = rand(0.16, yMax);
                        const y1 = Math.max(0.12, Math.min(yMax, y0 + rand(-0.58, 0.58)));
                        const y2 = Math.max(0.12, Math.min(yMax, y1 + rand(-0.58, 0.58)));
                        const y3 = Math.max(0.14, Math.min(yMax, y2 + rand(-0.46, 0.46)));
                        p0 = [leftToRight ? -1.15 : 6.15, y0];
                        p1 = [leftToRight ? rand(0.85, 2.35) : rand(3.35, 4.85), y1];
                        p2 = [leftToRight ? rand(2.75, 4.65) : rand(0.95, 2.75), y2];
                        p3 = [leftToRight ? 6.15 : -1.15, y3];
                    }

                    const sizeEm = mode === 'back' ? rand(0.56, 0.88) : rand(0.66, 1.08);
                    const heightEm = sizeEm * 0.56;
                    const halfW = sizeEm * 0.5;
                    const halfH = heightEm * 0.5;
                    const dur = Math.round(rand(2350, 5200));
                    const flapDur = rand(0.22, 0.42).toFixed(2);
                    const peakOpacity = rand(0.88, 1.0);
                    const mistOpacity = rand(0.16, 0.30);
                    const midScale = rand(0.86, 1.14);
                    const tiltDeg = rand(-13, 13);

                    const el = birdTemplate.cloneNode(true);
                    el.style.width = `${sizeEm.toFixed(3)}em`;
                    el.style.height = `${heightEm.toFixed(3)}em`;
                    el.style.setProperty('--flap-dur', `${flapDur}s`);
                    const wing = el.firstElementChild;
                    if (wing) wing.style.animationDelay = `${(-rand(0, 0.6)).toFixed(2)}s`;

                    const pts = [p0, p1, p2, p3];
                    const steps = [0, 0.10, 0.22, 0.36, 0.50, 0.64, 0.78, 0.90, 1];
                    const keyframes = steps.map(u => {
                        const [x, y] = samplePathPoint(pts, u);
                        const edgeFade = u === 0 || u === 1;
                        let op = peakOpacity;
                        if (edgeFade) {
                            op = 0;
                        } else if (mode === 'mist' && isPointInClouds(x + halfW, y + halfH)) {
                            op = mistOpacity;
                        }
                        const waveTilt = tiltDeg * Math.cos(u * Math.PI * 1.8);
                        const sc = 0.92 + Math.sin(u * Math.PI) * (midScale - 0.92);
                        return {
                            transform: `translate3d(${x.toFixed(2)}em, ${y.toFixed(2)}em, 0) rotate(${waveTilt.toFixed(1)}deg) scale(${sc.toFixed(2)})`,
                            opacity: op,
                            offset: u
                        };
                    });

                    targetLayer.appendChild(el);
                    const anim = el.animate(keyframes, {
                        duration: dur,
                        easing: Math.random() > 0.4 ? 'linear' : 'ease-in-out'
                    });

                    const entry = { el, anim };
                    activeBirds.add(entry);
                    const cleanup = () => {
                        if (!activeBirds.delete(entry)) return;
                        el.remove();
                        const inFlight = activeBirds.size + subTimers.size;
                        if (!document.hidden && themeRoot.classList.contains('day-theme-active') && inFlight < minConcurrentBirds) {
                            const repId = window.setTimeout(() => {
                                subTimers.delete(repId);
                                const layers = getVisibleBirdLayers();
                                if (layers.frontLayer) spawnBird(layers.frontLayer, layers.backLayer);
                            }, Math.round(rand(50, 260)));
                            subTimers.add(repId);
                        }
                    };
                    anim.onfinish = cleanup;
                    anim.oncancel = cleanup;
                };

                const scheduleWave = (immediate = false) => {
                    if (waveTimer) {
                        clearTimeout(waveTimer);
                        waveTimer = 0;
                    }
                    if (document.hidden || !themeRoot.classList.contains('day-theme-active') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
                        return;
                    }
                    const delay = immediate ? 80 : Math.round(rand(280, 1150));
                    waveTimer = window.setTimeout(() => {
                        waveTimer = 0;
                        if (document.hidden || !themeRoot.classList.contains('day-theme-active')) return;
                        const { frontLayer, backLayer } = getVisibleBirdLayers();
                        if (frontLayer) {
                            // Keep active + queued flock unpredictably between minConcurrentBirds (4) and maxConcurrentBirds (7)
                            const inFlight = activeBirds.size + subTimers.size;
                            const targetTotal = Math.floor(rand(minConcurrentBirds, maxConcurrentBirds + 1));
                            const deficit = Math.max(0, minConcurrentBirds - inFlight);
                            const rawExtra = targetTotal > inFlight ? Math.floor(rand(0, targetTotal - inFlight + 1)) : 0;
                            const count = Math.min(maxConcurrentBirds - inFlight, Math.max(deficit, rawExtra));
                            for (let idx = 0; idx < count; idx++) {
                                if (activeBirds.size + subTimers.size >= maxConcurrentBirds) break;
                                const stagger = idx === 0 && deficit > 0 ? 0 : Math.round(rand(75, 420) * idx);
                                if (!stagger) {
                                    spawnBird(frontLayer, backLayer);
                                } else {
                                    const stId = window.setTimeout(() => {
                                        subTimers.delete(stId);
                                        spawnBird(frontLayer, backLayer);
                                    }, stagger);
                                    subTimers.add(stId);
                                }
                            }
                        }
                        scheduleWave(false);
                    }, delay);
                };

                window.syncDaySwitchBirds = isDay => {
                    const activeSwitch = isDay && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
                        ? findForegroundThemeSwitch()
                        : null;
                    if (!activeSwitch) {
                        currentOwnerSwitch = null;
                        clearBirds();
                        return;
                    }
                    if (activeSwitch !== currentOwnerSwitch) {
                        clearBirds();
                        currentOwnerSwitch = activeSwitch;
                        activeSwitch.querySelectorAll('.theme-switch__birds').forEach(layer => layer.replaceChildren());
                        scheduleWave(true);
                        return;
                    }
                    if (activeBirds.size + subTimers.size < minConcurrentBirds && !waveTimer) {
                        scheduleWave(true);
                    }
                };
            })();

            // =========================================================================
            // Brightness, Colour Filters & Video Aspect Cutout
            // =========================================================================
            const ensureGlobalOverlay = (id, className = 'tracker-global-overlay') => {
                let el = document.getElementById(id);
                if (!el && document.body) {
                    el = document.createElement('div');
                    el.id = id;
                    el.className = className;
                    el.setAttribute('aria-hidden', 'true');
                    document.body.appendChild(el);
                }
                return el;
            };

            const collectActiveVideoRects = () => {
                const rects = [];
                const pushRect = r => {
                    if (!r || r.width < 12 || r.height < 12) return;
                    const l = Math.max(0, Math.floor(r.left));
                    const t = Math.max(0, Math.floor(r.top));
                    const ri = Math.min(window.innerWidth, Math.ceil(r.right));
                    const b = Math.min(window.innerHeight, Math.ceil(r.bottom));
                    if (ri - l >= 12 && b - t >= 12) rects.push([l, t, ri, b]);
                };

                // 1. Dedicated YouTube Homework Modal (only while playing/buffering, not paused)
                if (window.homeworkYouTubeModal && !window.homeworkYouTubeModal.isVideoPaused) {
                    const surf = document.querySelector('#homework-youtube-player-modal [data-weather-video-surface="true"]');
                    if (surf) pushRect(surf.getBoundingClientRect());
                }

                // 2. Native <video> elements currently playing
                document.querySelectorAll('video').forEach(video => {
                    if (!video.paused && !video.ended && video.readyState > 0 && video.offsetParent !== null) {
                        pushRect(video.getBoundingClientRect());
                    }
                });

                // 3. Active G-Docs Notes video iframes (YouTube / Drive) while interacted inside #gdocs-modal
                const gdocsModal = document.getElementById('gdocs-modal');
                if (gdocsModal && !gdocsModal.classList.contains('hidden') && !gdocsModal.classList.contains('opacity-0')) {
                    gdocsModal.querySelectorAll('.n-notes-media-frame[data-video-active="true"]').forEach(frame => {
                        if (frame.offsetParent !== null) pushRect(frame.getBoundingClientRect());
                    });
                }

                return rects;
            };

            const applyPolygonCutout = (el, rects) => {
                if (!el || el.style.display === 'none') return;
                if (!rects.length) {
                    if (el.style.clipPath) el.style.clipPath = '';
                    return;
                }
                const W = Math.max(1, window.innerWidth);
                const H = Math.max(1, window.innerHeight);
                const holes = rects.map(([l, t, r, b]) => `${l}px ${t}px, ${l}px ${b}px, ${r}px ${b}px, ${r}px ${t}px, ${l}px ${t}px`).join(', ');
                el.style.clipPath = `polygon(evenodd, 0px 0px, ${W}px 0px, ${W}px ${H}px, 0px ${H}px, 0px 0px, ${holes})`;
            };

            let cutoutRaf = 0;
            const syncWeatherVideoCutout = () => {
                cutoutRaf = 0;
                const bEl = document.getElementById('tracker-brightness-overlay');
                const cEl = document.getElementById('tracker-color-filter-overlay');
                const videoRects = collectActiveVideoRects();
                applyPolygonCutout(bEl, videoRects);
                applyPolygonCutout(cEl, videoRects);
            };
            const scheduleVideoCutout = () => {
                if (cutoutRaf) return;
                cutoutRaf = requestAnimationFrame(syncWeatherVideoCutout);
            };
            window.syncWeatherVideoCutout = syncWeatherVideoCutout;

            document.addEventListener('play', scheduleVideoCutout, { capture: true, passive: true });
            document.addEventListener('pause', scheduleVideoCutout, { capture: true, passive: true });
            document.addEventListener('ended', scheduleVideoCutout, { capture: true, passive: true });
            window.addEventListener('blur', () => {
                window.setTimeout(() => {
                    const activeEl = document.activeElement;
                    const frame = activeEl && activeEl.tagName === 'IFRAME' ? activeEl.closest('.n-notes-media-frame') : null;
                    if (frame) {
                        frame.dataset.videoActive = 'true';
                        scheduleVideoCutout();
                    }
                }, 0);
            }, { passive: true });
            document.addEventListener('pointerdown', e => {
                if (!e.target.closest?.('.n-notes-media-frame')) {
                    const prev = document.querySelectorAll('.n-notes-media-frame[data-video-active="true"]');
                    if (prev.length) {
                        prev.forEach(node => delete node.dataset.videoActive);
                        scheduleVideoCutout();
                    }
                }
            }, { capture: true, passive: true });
            window.addEventListener('resize', scheduleVideoCutout, { passive: true });
            document.getElementById('gdocs-iframe-container')?.addEventListener('scroll', () => {
                if (document.querySelector('.n-notes-media-frame[data-video-active="true"], #gdocs-modal video')) scheduleVideoCutout();
            }, { passive: true });

            const syncBrightnessOverlayOnly = (rawVal = themePrefs.brightness, skipCutout = false) => {
                const brightness = normalizeBrightnessVal(rawVal);
                const bEl = ensureGlobalOverlay('tracker-brightness-overlay');
                if (bEl) {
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
                }
                if (!skipCutout) scheduleVideoCutout();
            };

            const syncThemeVisualAdjustments = (isDay = themeRoot.classList.contains('day-theme-active')) => {
                syncBrightnessOverlayOnly(themePrefs.brightness, true);
                const filterId = themePrefs.colorFilter || 'none';
                const hasCustomFilter = Boolean(filterId && filterId !== 'none');
                const hasBrightness = Math.abs(normalizeBrightnessVal(themePrefs.brightness) - 100) >= 0.005;

                const cEl = hasCustomFilter ? ensureGlobalOverlay('tracker-color-filter-overlay') : document.getElementById('tracker-color-filter-overlay');
                if (cEl) {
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
                }
                if (hasCustomFilter || hasBrightness) scheduleVideoCutout();
            };
            window.syncThemeVisualAdjustments = syncThemeVisualAdjustments;

            // =========================================================================
            // Live Weather Forecast Display (Static Icons)
            // =========================================================================
            let ranchiWeather = (() => {
                try {
                    const cached = JSON.parse(localStorage.getItem(weatherCacheKey) || 'null');
                    const curKey = getLocationKey(themePrefs.location);
                    if (cached && typeof cached.temp === 'number' && (!cached.locationKey || cached.locationKey === curKey)) {
                        return cached;
                    }
                } catch (_) {}
                return null;
            })();
            let lastWeatherFetchAt = ranchiWeather?.fetchedAt || 0;
            let weatherFetchBusy = false;

            const formatSunTime = (raw, hour12 = themePrefs.timeFormat !== '24') => {
                const s = String(raw || '').trim();
                if (!s) return '';
                let h = 0, m = 0;
                const iso = s.match(/T(\d{2}):(\d{2})/);
                const hms = s.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
                if (iso) {
                    h = Number(iso[1]);
                    m = Number(iso[2]);
                } else if (hms) {
                    h = Number(hms[1]);
                    m = Number(hms[2]);
                    const mer = (hms[3] || '').toUpperCase();
                    if (mer === 'PM' && h < 12) h += 12;
                    else if (mer === 'AM' && h === 12) h = 0;
                } else {
                    return s;
                }
                const mm = String(m).padStart(2, '0');
                if (!hour12) return `${String(h).padStart(2, '0')}:${mm}`;
                const suffix = h >= 12 ? 'PM' : 'AM';
                const h12 = h % 12 || 12;
                return `${String(h12).padStart(2, '0')}:${mm} ${suffix}`;
            };
            const formatVisibilityText = visKm => {
                const v = Number(visKm);
                if (!Number.isFinite(v) || v < 0) return '';
                if (v < 1) return `${Math.round(v * 1000)} m`;
                return `${v >= 10 || Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : v.toFixed(1)} km`;
            };
            const describeWmoCode = (code, isDayFlag) => {
                const c = Number(code);
                if (c === 0) return { label: isDayFlag ? 'Clear sky' : 'Clear night', icon: isDayFlag ? '☀️' : '🌙' };
                if (c === 1) return { label: 'Mainly clear', icon: isDayFlag ? '🌤️' : '🌙' };
                if (c === 2) return { label: 'Partly cloudy', icon: isDayFlag ? '⛅' : '☁️' };
                if (c === 3) return { label: 'Overcast', icon: '☁️' };
                if (c === 45 || c === 48) return { label: 'Fog', icon: '🌫️' };
                if ([51, 53, 55, 56, 57].includes(c)) return { label: 'Drizzle', icon: '🌦️' };
                if ([61, 63, 65, 66, 67, 80, 81, 82].includes(c)) return { label: 'Rain', icon: '🌧️' };
                if ([71, 73, 75, 77, 85, 86].includes(c)) return { label: 'Snow', icon: '❄️' };
                if ([95, 96, 99].includes(c)) return { label: 'Thunderstorm', icon: '⛈️' };
                return { label: 'Fair', icon: isDayFlag ? '⛅' : '🌙' };
            };
            const describeWeatherAndFeeling = w => {
                const base = describeWmoCode(w?.code, w?.isDay !== false);
                const src = w?.sourceDesc && String(w.sourceDesc).trim();
                const label = src || base.label;
                if (!w || typeof w.temp !== 'number') return { ...base, label, feelsText: '', feeling: '', feelingIcon: '🌡️', fullLabel: label };
                const feelsVal = typeof w.feels === 'number' && Number.isFinite(w.feels) ? w.feels : w.temp;
                const feelsRounded = Math.round(feelsVal);
                const humidity = typeof w.humidity === 'number' && Number.isFinite(w.humidity) ? w.humidity : null;
                const wind = typeof w.wind === 'number' && Number.isFinite(w.wind) ? w.wind : null;
                let feeling = 'Pleasant', feelingIcon = '😌';
                if (feelsRounded <= 4) { feeling = 'Freezing'; feelingIcon = '🥶'; }
                else if (feelsRounded <= 10) { feeling = 'Very Cold'; feelingIcon = '🧣'; }
                else if (feelsRounded <= 16) { feeling = 'Chilly'; feelingIcon = '❄️'; }
                else if (feelsRounded <= 21) { feeling = 'Cool'; feelingIcon = '🍃'; }
                else if (feelsRounded <= 26) { feeling = humidity !== null && humidity >= 78 ? 'Muggy' : 'Pleasant'; feelingIcon = humidity !== null && humidity >= 78 ? '😓' : '😌'; }
                else if (feelsRounded <= 31) { feeling = humidity !== null && humidity >= 68 ? 'Warm & Humid' : 'Warm'; feelingIcon = humidity !== null && humidity >= 68 ? '😓' : '🌤️'; }
                else if (feelsRounded <= 37) { feeling = humidity !== null && humidity >= 62 ? 'Hot & Humid' : 'Hot'; feelingIcon = '☀️'; }
                else { feeling = 'Scorching'; feelingIcon = '🔥'; }
                if (wind !== null && wind >= 24 && feelsRounded > 10 && !feeling.includes('Humid')) feeling += ' & Breezy';
                const feelsText = `Feels ${feelsRounded}°C`;
                return { ...base, label, feeling, feelingIcon, feelsRounded, feelsText, fullLabel: `${label} · ${feelsText} — ${feeling}` };
            };

            const AQI_EMOJI_MAP = { good: '😊', moderate: '😐', sensitive: '⚠️', unhealthy: '😷', veryPoor: '🚨', hazardous: '🚨', unknown: '' };
            const classifyRanchiAqi = (aqi, sourceAqiMsg = '') => {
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
                return `<span class="hbw-aqi-num-pill"><span>AQI</span><span>${escapeDockText(aqiMeta.num)}</span></span><span class="hbw-aqi-msg" data-rtl-marquee><span data-rtl-track><span data-rtl-item>${escapeDockText(fullMsg)}</span></span></span>`;
            };
            const buildWeatherDetailMetrics = (w, info) => {
                if (!w) return [];
                const hour12 = themePrefs.timeFormat !== '24';
                const cloudVal = typeof w.cloudCover === 'number' && Number.isFinite(w.cloudCover) ? `${Math.round(w.cloudCover)}%` : '';
                const rainVal = formatRainText(w);
                const metrics = [
                    { key: 'cond', label: 'Condition', flip: `${info.icon} ${info.label}`, card: `${info.icon} ${info.label}` },
                    { key: 'rain', label: 'Rain / Clouds', flip: `🌧️ ${rainVal}${cloudVal ? ` · ☁️ ${cloudVal}` : ''}`, card: `🌧️ ${rainVal}${cloudVal ? ` · ☁️ ${cloudVal}` : ''}` }
                ];
                if (w.humidity !== null && Number.isFinite(Number(w.humidity))) {
                    const h = `${Math.round(Number(w.humidity))}%`;
                    metrics.push({ key: 'hum', label: 'Humidity', flip: `💧 Humidity ${h}`, card: `💧 ${h}` });
                }
                if (typeof w.max === 'number' && typeof w.min === 'number') {
                    metrics.push({ key: 'hilo', label: 'High & Low Temp', flip: `🌡️ High ${Math.round(w.max)}° · Low ${Math.round(w.min)}°`, card: `↑${Math.round(w.max)}°C · ↓${Math.round(w.min)}°C` });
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
                if (vis) {
                    metrics.push({ key: 'vis', label: 'Visibility', flip: `👁️ Visibility ${vis}`, card: `👁️ ${vis}` });
                }
                metrics.push({ key: 'sky', label: 'Sky & Clouds', flip: `☁️ Sky: ${info.label}${cloudVal ? ` · ${cloudVal} clouds` : ''}`, card: `☁️ ${info.label}${cloudVal ? ` (${cloudVal})` : ''}` });
                const sr = formatSunTime(w.sunrise, hour12);
                const ss = formatSunTime(w.sunset, hour12);
                if (sr || ss) {
                    const sunStr = `🌅 ${sr || '--'} · 🌇 ${ss || '--'}`;
                    metrics.push({ key: 'sun', label: 'Sunrise & Sunset', flip: sunStr, card: sunStr });
                }
                if (typeof w.dewPoint === 'number' && Number.isFinite(w.dewPoint)) {
                    const dew = `${Math.round(w.dewPoint)}°C`;
                    metrics.push({ key: 'dew', label: 'Morning Dew', flip: `🌿 Morning Dew ${dew}`, card: `🌿 ${dew}` });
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
                const dateText = now.toLocaleDateString('en-GB', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                });
                const shortDateText = now.toLocaleDateString('en-GB', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short'
                });
                return { timeText, dateText, shortDateText };
            };

            let liveClockTimer = 0;
            const isHomeDockVisible = () => (
                document.body.classList.contains('app-screen-home') &&
                !document.documentElement.classList.contains('ui-modal-open') &&
                !document.body.classList.contains('ui-modal-open') &&
                !document.getElementById('tracker-homework-notice') &&
                !document.getElementById('theme-switcher-menu')
            );

            window.getFormattedClockParts = getFormattedClockParts;

            const syncOverflowMarquee = root => {
                (root || document).querySelectorAll('[data-marquee-wrap]').forEach(wrap => {
                    const track = wrap.querySelector('[data-marquee-track]');
                    if (!track) return;
                    wrap.classList.remove('is-marquee');
                    track.style.removeProperty('--mq-dist');
                    track.style.removeProperty('--mq-dur');
                    const overflowPx = Math.ceil(track.scrollWidth - wrap.clientWidth);
                    if (overflowPx > 2) {
                        track.style.setProperty('--mq-dist', `-${overflowPx + 6}px`);
                        track.style.setProperty('--mq-dur', `${Math.max(3.6, Math.min(9, (overflowPx + 30) / 18)).toFixed(2)}s`);
                        wrap.classList.add('is-marquee');
                    }
                });
            };
            window.syncOverflowMarquee = syncOverflowMarquee;

            const syncRtlMarquee = root => {
                (root || document).querySelectorAll('[data-rtl-marquee]').forEach(wrap => {
                    const track = wrap.querySelector('[data-rtl-track]');
                    const item = wrap.querySelector('[data-rtl-item]');
                    if (!track || !item) return;
                    wrap.classList.remove('is-rtl-marquee');
                    track.querySelectorAll('[data-rtl-clone]').forEach(node => node.remove());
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
            window.syncRtlMarquee = syncRtlMarquee;

            const clearWeatherFlipSlot = el => {
                const st = el?._wFlip;
                if (!st) return;
                if (st.timer) {
                    clearTimeout(st.timer);
                    st.timer = 0;
                }
                if (st.track && st.onIter) {
                    st.track.removeEventListener('animationiteration', st.onIter);
                }
                st.track = null;
                st.onIter = null;
                st.passes = 0;
            };
            const armWeatherFlipSlot = (el, keepMode = false) => {
                if (!el || !el.isConnected) return;
                let items = [];
                try { items = JSON.parse(el.dataset.flipItems || '[]'); } catch (_) {}
                if (items.length < 2) {
                    clearWeatherFlipSlot(el);
                    syncRtlMarquee(el.parentElement || el);
                    return;
                }
                const st = el._wFlip || (el._wFlip = { idx: 0, timer: 0, track: null, onIter: null, passes: 0, wasScrolling: false, waitingVisible: false });
                if (keepMode) {
                    const prevScrolling = st.wasScrolling;
                    syncRtlMarquee(el.parentElement || el);
                    const nowScrolling = el.classList.contains('is-rtl-marquee');
                    if (prevScrolling === nowScrolling && (st.timer || st.onIter)) return;
                } else {
                    syncRtlMarquee(el.parentElement || el);
                }
                clearWeatherFlipSlot(el);
                const scrolling = el.classList.contains('is-rtl-marquee');
                st.wasScrolling = scrolling;
                st.waitingVisible = false;
                const step = () => {
                    if (!el.isConnected) {
                        clearWeatherFlipSlot(el);
                        return;
                    }
                    if (document.hidden) {
                        st.waitingVisible = true;
                        clearWeatherFlipSlot(el);
                        return;
                    }
                    st.idx = (st.idx + 1) % items.length;
                    const nextTxt = String(items[st.idx] || '');
                    const itemEl = el.querySelector('[data-rtl-item]');
                    if (itemEl) itemEl.textContent = nextTxt;
                    else el.textContent = nextTxt;
                    armWeatherFlipSlot(el, false);
                };
                const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
                if (scrolling && !reduced) {
                    const track = el.querySelector('[data-rtl-track]');
                    if (track) {
                        const durMs = Math.max(2000, Math.round((parseFloat(track.style.getPropertyValue('--rtl-mq-dur')) || 6) * 1000));
                        st.passes = 0;
                        st.track = track;
                        st.onIter = () => {
                            if (!el.isConnected) {
                                clearWeatherFlipSlot(el);
                                return;
                            }
                            st.passes += 1;
                            if (st.passes >= 2) step();
                        };
                        track.addEventListener('animationiteration', st.onIter);
                        st.timer = window.setTimeout(step, durMs * 2 + 2500);
                        return;
                    }
                }
                st.timer = window.setTimeout(step, 2800);
            };
            const syncWeatherFlippers = (root, keepMode = false) => {
                (root || document).querySelectorAll('[data-weather-flip]').forEach(el => armWeatherFlipSlot(el, keepMode));
            };
            window.syncWeatherFlippers = syncWeatherFlippers;
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) return;
                document.querySelectorAll('[data-weather-flip]').forEach(el => {
                    if (el._wFlip?.waitingVisible) armWeatherFlipSlot(el, false);
                });
            });
            const ensureWeatherFlipTicker = () => {
                syncWeatherFlippers(document, true);
            };

            const formatRainText = w => {
                if (!w) return 'Rain 0%';
                const mm = typeof w.precipMm === 'number' && w.precipMm > 0 ? `${w.precipMm.toFixed(1)} mm` : '';
                const pct = typeof w.rainChance === 'number' ? `${Math.round(w.rainChance)}%` : '';
                if (mm && pct) return `Rain ${pct} (${mm})`;
                if (mm) return `Rain ${mm}`;
                if (pct) return `Rain ${pct}`;
                return 'Rain 0%';
            };

            const updateAllLiveClocks = () => {
                const menu = document.getElementById('theme-switcher-menu');
                const notice = document.getElementById('tracker-homework-notice');
                const homeVisible = isHomeDockVisible();
                if (!menu && !notice && !homeVisible) {
                    if (liveClockTimer) {
                        clearInterval(liveClockTimer);
                        liveClockTimer = 0;
                    }
                    return;
                }
                const { timeText, dateText } = getFormattedClockParts();
                if (notice) {
                    const nTime = notice.querySelector('[data-notice-clock-time]');
                    const nDate = notice.querySelector('[data-notice-clock-date]');
                    if (nTime) nTime.textContent = timeText;
                    if (nDate && nDate.textContent !== dateText) nDate.textContent = dateText;
                    document.querySelectorAll('[data-live-clock]').forEach(el => {
                        el.textContent = `${timeText} · ${dateText}`;
                    });
                }
                if (menu) {
                    const tEl = menu.querySelector('[data-tsm-clock-time]');
                    const dEl = menu.querySelector('[data-tsm-clock-date]');
                    if (tEl) tEl.textContent = timeText;
                    if (dEl && dEl.textContent !== dateText) dEl.textContent = dateText;
                }
                if (homeVisible) {
                    const dock = document.getElementById('home-bottom-weather-bar');
                    const hTime = dock?.querySelector('[data-home-clock-time]');
                    const hDate = dock?.querySelector('[data-home-clock-date]');
                    if (hTime) hTime.textContent = timeText;
                    if (hDate && hDate.textContent !== dateText) hDate.textContent = dateText;
                }
            };
            const ensureLiveClockTicker = () => {
                updateAllLiveClocks();
                ensureWeatherFlipTicker();
                if (!liveClockTimer) {
                    liveClockTimer = window.setInterval(() => {
                        if (!document.hidden) updateAllLiveClocks();
                    }, 1000);
                }
            };
            window.ensureLiveClockTicker = ensureLiveClockTicker;

            const escapeDockText = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

            const getActiveLoc = () => sanitizeLocationObj(themePrefs.location);

            window.getRanchiWeatherStripHtml = () => {
                const loc = getActiveLoc();
                const cityBtn = `<button type="button" class="notice-city-btn" data-open-location-picker aria-label="Change location (${escapeDockText(loc.name)})"><span>📍 ${escapeDockText(loc.name)} ▾</span></button>`;
                if (!ranchiWeather) {
                    return `<div class="notice-w-row"><span class="notice-w-left"><span class="notice-w-icon" aria-hidden="true">🌦️</span>${cityBtn}<span>${navigator.onLine ? 'Loading weather…' : 'Offline'}</span></span></div><div class="notice-clock-row"><span class="notice-aqi-badge" style="--aqi-bg:rgba(148,163,184,0.18);--aqi-bd:rgba(148,163,184,0.35);--aqi-fg:#cbd5e1;--aqi-day-bg:#e2e8f0;--aqi-day-bd:#94a3b8;--aqi-day-fg:#334155;">AQI · Syncing</span><div class="notice-flip-box"><span class="notice-flip-text">${navigator.onLine ? 'Syncing Metrics…' : 'Offline'}</span></div></div>`;
                }
                const info = describeWeatherAndFeeling(ranchiWeather);
                const aqiMeta = classifyRanchiAqi(ranchiWeather.aqi, ranchiWeather.aqiMsg);
                const tempTxt = `${Math.round(ranchiWeather.temp)}°C`;
                const hiLoStr = (typeof ranchiWeather.max === 'number' && typeof ranchiWeather.min === 'number')
                    ? `↑${Math.round(ranchiWeather.max)}° ↓${Math.round(ranchiWeather.min)}°`
                    : '';
                const detailMetrics = buildWeatherDetailMetrics(ranchiWeather, info);
                const flipItems = detailMetrics.filter(m => m.key !== 'hilo').map(m => m.flip);
                if (info.feeling) flipItems.splice(1, 0, `${info.feelingIcon || '🌡️'} ${info.feeling}`);
                const firstFlip = flipItems[0] || `${info.icon} ${info.label}`;
                const tempGroupHtml = `<span class="notice-w-tempcond"><b class="notice-temp-pill">${tempTxt}</b>${info.feelsText ? `<span class="notice-feels-pill"><span data-rtl-marquee><span data-rtl-track><span data-rtl-item>${escapeDockText(info.feelsText)}</span></span></span></span>` : ''}</span>`;
                return `<div class="notice-w-row"><span class="notice-w-left"><span class="notice-w-icon" aria-hidden="true">${info.icon}</span>${cityBtn}${tempGroupHtml}</span>${hiLoStr ? `<span class="notice-w-hilo">${hiLoStr}</span>` : ''}</div><div class="notice-clock-row"><span class="notice-aqi-badge" style="${aqiMeta.vars}">${renderAqiBadgeInner(aqiMeta)}</span><div class="notice-flip-box"><span class="notice-flip-text" data-rtl-marquee data-weather-flip data-flip-items="${escapeDockText(JSON.stringify(flipItems))}"><span data-rtl-track><span data-rtl-item>${escapeDockText(firstFlip)}</span></span></span></div></div>`;
            };

            const renderHomeWeatherDock = () => {
                const dock = document.getElementById('home-bottom-weather-bar');
                if (!dock) return;
                if (!dock.dataset.dockBound) {
                    dock.dataset.dockBound = '1';
                    dock.addEventListener('click', event => {
                        if (event.target.closest?.('[data-open-location-picker]')) return;
                        const bellBtn = event.target.closest?.('[data-home-notice-bell]');
                        if (bellBtn) {
                            event.stopPropagation();
                            window.openHomeNotificationsFromBell?.();
                            return;
                        }
                        if (event.target.closest?.('[data-movie-search-btn]')) {
                            event.stopPropagation();
                            window.openMovieSearch?.('home');
                            return;
                        }
                        if (event.target.closest?.('[data-movie-requests-btn]')) {
                            event.stopPropagation();
                            window.openMovieRequests?.();
                            return;
                        }
                        const logoutBtn = event.target.closest?.('[data-dock-logout]');
                        if (logoutBtn) {
                            event.stopPropagation();
                            if (window.isAdmin) window.adminLogout?.();
                            else window.studentLogout?.();
                            return;
                        }
                        openThemeSwitcherMenu();
                    });
                }
                const { timeText, dateText } = getFormattedClockParts();
                const loc = getActiveLoc();
                const isAdminAcc = Boolean(window.isAdmin);
                const acctName = isAdminAcc ? 'Admin' : (window.studentName || localStorage.getItem('tracker_student_name') || '');
                const acctTabHtml = acctName
                    ? `<div class="hbw-acct-tab${isAdminAcc ? ' is-admin' : ''}"><i class="fa-solid ${isAdminAcc ? 'fa-user-shield' : 'fa-user'}" aria-hidden="true"></i><span class="hbw-acct-name" data-rtl-marquee><span data-rtl-track><span data-rtl-item>${escapeDockText(acctName)}</span></span></span><button type="button" class="hbw-logout-btn${isAdminAcc ? ' is-admin' : ''}" data-dock-logout aria-label="Logout ${escapeDockText(acctName)}" title="Logout (${escapeDockText(acctName)})"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i></button></div>`
                    : '';
                const bellBtnHtml = `<button type="button" class="hbw-notice-btn" data-home-notice-bell aria-label="Homework updates" title="Homework updates"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg><span class="hbw-notice-count" hidden>0</span></button>`;
                const movieSearchBtnHtml = `<button type="button" class="hbw-movie-btn hbw-movie-btn--search" data-movie-search-btn aria-label="Search movie or show request" title="Movie / Show Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.2"/><polygon points="9.2,7.9 13.4,10.5 9.2,13.1" fill="currentColor" stroke="none"/><path d="m20 20-4.8-4.8"/></svg></button>`;
                const movieReqBtnHtml = `<button type="button" class="hbw-movie-btn hbw-movie-btn--list" data-movie-requests-btn aria-label="Movie request list" title="Request List"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6.5h9.5M9.5 12h9.5M9.5 17.5h9.5"/><circle cx="5.2" cy="6.5" r="1.25" fill="currentColor" stroke="none"/><circle cx="5.2" cy="12" r="1.25" fill="currentColor" stroke="none"/><circle cx="5.2" cy="17.5" r="1.25" fill="currentColor" stroke="none"/></svg><span class="hbw-req-count" data-movie-req-count hidden>0</span></button>`;
                const clockTabHtml = `<div class="hbw-clock-tab"><span class="hbw-time" data-home-clock-time>${timeText}</span><span class="hbw-date" data-home-clock-date>${dateText}</span></div>`;
                const leftGroupHtml = acctTabHtml ? `<div class="hbw-left-group">${acctTabHtml}</div>` : '';
                const rightGroupHtml = `<div class="hbw-right-group"><div class="hbw-right-actions">${bellBtnHtml}${movieSearchBtnHtml}${movieReqBtnHtml}</div>${clockTabHtml}</div>`;
                const tabsRowHtml = `<div class="hbw-tabs-row">${leftGroupHtml}${rightGroupHtml}</div>`;
                const hasState = Boolean(loc.state && loc.state.toLowerCase() !== loc.name.toLowerCase());
                const hasCountry = Boolean(loc.country && loc.country.toLowerCase() !== loc.name.toLowerCase() && (!hasState || loc.country.toLowerCase() !== loc.state.toLowerCase()));
                const cityChipHtml = `<button type="button" class="hbw-city-btn" data-open-location-picker aria-label="Change city (${escapeDockText(loc.name)})"><span data-loc-pin>📍&nbsp;</span><span data-loc-city>${escapeDockText(loc.name)}</span>${hasState ? `<span data-loc-state style="display:none">,&nbsp;${escapeDockText(loc.state)}</span>` : ''}${hasCountry ? `<span data-loc-country style="display:none">,&nbsp;${escapeDockText(loc.country)}</span>` : ''}<span data-loc-caret>&nbsp;▾</span></button>`;

                let tempRightHtml;
                let aqiBadgeHtml;
                let flipBoxHtml;
                let feelBadgeHtml;
                if (!ranchiWeather) {
                    tempRightHtml = `<div class="hbw-temp-right"><span class="hbw-temp-focus"><span class="hbw-weather-icon" aria-hidden="true">🌦️</span><b class="hbw-temp">--°C</b></span><span class="hbw-feels-chip">Feels --°C</span></div>`;
                    aqiBadgeHtml = `<span class="hbw-aqi-badge" style="--aqi-bg:rgba(148,163,184,0.16);--aqi-bd:rgba(148,163,184,0.34);--aqi-fg:#cbd5e1;--aqi-pill-bg:rgba(100,116,139,0.40);--aqi-pill-bd:rgba(148,163,184,0.52);--aqi-pill-fg:#f1f5f9;--aqi-day-bg:#e2e8f0;--aqi-day-bd:#94a3b8;--aqi-day-fg:#334155;--aqi-day-pill-bg:#cbd5e1;--aqi-day-pill-bd:#64748b;--aqi-day-pill-fg:#0f172a;"><span class="hbw-aqi-num-pill"><span>AQI</span><span>--</span></span></span>`;
                    flipBoxHtml = `<div class="hbw-flip-box"><span class="hbw-flip-text">${navigator.onLine ? 'Loading weather…' : 'Offline'}</span></div>`;
                    feelBadgeHtml = `<span class="hbw-feel-badge"><span class="hbw-feel-badge-text">🌡️ --</span></span>`;
                } else {
                    const info = describeWeatherAndFeeling(ranchiWeather);
                    const aqiMeta = classifyRanchiAqi(ranchiWeather.aqi, ranchiWeather.aqiMsg);
                    const detailMetrics = buildWeatherDetailMetrics(ranchiWeather, info);
                    const flipItems = detailMetrics.map(m => m.flip);
                    const firstFlip = flipItems[0] || `${info.icon} ${info.label}`;
                    const feelBadgeTxt = info.feeling ? `${info.feelingIcon || '🌡️'} ${info.feeling}` : '🌡️ --';
                    tempRightHtml = `<div class="hbw-temp-right"><span class="hbw-temp-focus"><span class="hbw-weather-icon" aria-hidden="true">${info.icon}</span><b class="hbw-temp">${Math.round(ranchiWeather.temp)}°C</b></span><span class="hbw-feels-chip">${escapeDockText(info.feelsText || 'Feels --°C')}</span></div>`;
                    aqiBadgeHtml = `<span class="hbw-aqi-badge" style="${aqiMeta.vars}">${renderAqiBadgeInner(aqiMeta)}</span>`;
                    flipBoxHtml = `<div class="hbw-flip-box"><span class="hbw-flip-text" data-rtl-marquee data-weather-flip data-flip-items="${escapeDockText(JSON.stringify(flipItems))}"><span data-rtl-track><span data-rtl-item>${escapeDockText(firstFlip)}</span></span></span></div>`;
                    feelBadgeHtml = `<span class="hbw-feel-badge"><span class="hbw-feel-badge-text" data-rtl-marquee><span data-rtl-track><span data-rtl-item>${escapeDockText(feelBadgeTxt)}</span></span></span></span>`;
                }

                dock.innerHTML = `${tabsRowHtml}<div class="hbw-card${acctTabHtml ? '' : ' no-left-tab'}"><div class="hbw-row-top">${cityChipHtml}<div class="hbw-thermal-top">${tempRightHtml}</div></div><div class="hbw-row-weather">${aqiBadgeHtml}${flipBoxHtml}<div class="hbw-thermal-bottom">${feelBadgeHtml}</div></div></div>`;
                window.syncHomeNoticeBellButton?.();
                window.syncMovieReqBadges?.();
                if (isHomeDockVisible()) {
                    ensureLiveClockTicker();
                    requestAnimationFrame(() => {
                        syncAdaptiveDockLocation(dock);
                        syncOverflowMarquee(dock);
                        syncRtlMarquee(dock);
                        syncWeatherFlippers(dock, false);
                    });
                }
                if (!dock._locResizeObs && typeof ResizeObserver === 'function') {
                    dock._locResizeObs = new ResizeObserver(() => {
                        if (!dock._locRaf) {
                            dock._locRaf = requestAnimationFrame(() => {
                                dock._locRaf = 0;
                                syncAdaptiveDockLocation(dock);
                                syncOverflowMarquee(dock);
                                syncRtlMarquee(dock);
                                syncWeatherFlippers(dock, true);
                            });
                        }
                    });
                    dock._locResizeObs.observe(dock);
                }
            };
            const syncAdaptiveDockLocation = root => {
                const dock = root || document.getElementById('home-bottom-weather-bar');
                if (!dock || !dock.offsetParent) return;
                const row = dock.querySelector('.hbw-row-top');
                const weatherRow = dock.querySelector('.hbw-row-weather');
                const btn = dock.querySelector('.hbw-city-btn');
                const thermalTop = dock.querySelector('.hbw-thermal-top');
                const thermalBottom = dock.querySelector('.hbw-thermal-bottom');
                const stateEl = btn?.querySelector('[data-loc-state]');
                const countryEl = btn?.querySelector('[data-loc-country]');
                if (!row || !btn) return;
                const topRightW = thermalTop ? Math.ceil(thermalTop.getBoundingClientRect().width) : 0;
                const weatherRowW = weatherRow ? weatherRow.clientWidth : row.clientWidth;
                if (thermalBottom && topRightW > 0) {
                    const capW = Math.min(topRightW, Math.max(66, Math.floor((weatherRowW || 320) * 0.36)));
                    thermalBottom.style.maxWidth = `${capW}px`;
                }
                const availW = Math.floor(row.clientWidth - topRightW - (topRightW > 0 ? 8 : 2));
                if (availW <= 40) return;

                btn.style.maxWidth = 'none';
                if (stateEl) stateEl.style.display = '';
                if (countryEl) countryEl.style.display = '';

                if (Math.ceil(btn.getBoundingClientRect().width) > availW) {
                    if (countryEl) countryEl.style.display = 'none';
                    if (stateEl && Math.ceil(btn.getBoundingClientRect().width) > availW) {
                        stateEl.style.display = 'none';
                    }
                }
                btn.style.maxWidth = `${Math.max(54, availW)}px`;
            };
            window.syncAdaptiveDockLocation = syncAdaptiveDockLocation;
            window.renderHomeWeatherDock = renderHomeWeatherDock;

            const refreshWeatherDisplays = () => {
                document.querySelectorAll('[data-ranchi-weather-strip]').forEach(strip => {
                    strip.innerHTML = window.getRanchiWeatherStripHtml();
                    requestAnimationFrame(() => {
                        syncRtlMarquee(strip);
                        syncWeatherFlippers(strip, false);
                    });
                });
                const menu = document.getElementById('theme-switcher-menu');
                if (menu) updateMenuWeatherCard(menu);
                renderHomeWeatherDock();
            };

            const fetchRanchiWeather = async (force = false) => {
                if (weatherFetchBusy) return;
                const loc = getActiveLoc();
                const locKey = getLocationKey(loc);
                if (!force && ranchiWeather && ranchiWeather.version === 2 && ranchiWeather.locationKey === locKey && 'rainChance' in ranchiWeather && 'pressure' in ranchiWeather && typeof ranchiWeather.feels === 'number' && (typeof ranchiWeather.aqi === 'number' || ranchiWeather.aqiAttempted === true) && Date.now() - lastWeatherFetchAt < 4 * 60 * 1000) {
                    refreshWeatherDisplays();
                    return;
                }
                if (!navigator.onLine) {
                    refreshWeatherDisplays();
                    return;
                }
                weatherFetchBusy = true;
                const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
                const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 7000) : 0;
                try {
                    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,surface_pressure,cloud_cover,visibility,dew_point_2m,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto`;
                    const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}&current=us_aqi,european_aqi,pm2_5&timezone=auto`;
                    const [weatherRes, aqiRes] = await Promise.allSettled([
                        fetch(weatherUrl, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }),
                        fetch(aqiUrl, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
                    ]);
                    if (weatherRes.status !== 'fulfilled' || !weatherRes.value.ok) throw new Error('Weather unavailable');
                    const data = await weatherRes.value.json();
                    let aqiData = null;
                    if (aqiRes.status === 'fulfilled' && aqiRes.value.ok) {
                        try { aqiData = await aqiRes.value.json(); } catch (_) {}
                    }
                    const cur = data?.current || {};
                    const aqiCur = aqiData?.current || {};
                    const resolvedAqi = typeof aqiCur.us_aqi === 'number'
                        ? aqiCur.us_aqi
                        : (typeof aqiCur.european_aqi === 'number' ? aqiCur.european_aqi : (ranchiWeather?.locationKey === locKey ? (ranchiWeather?.aqi ?? null) : null));
                    if (typeof cur.temperature_2m === 'number') {
                        ranchiWeather = {
                            version: 2,
                            locationKey: locKey,
                            temp: cur.temperature_2m,
                            feels: typeof cur.apparent_temperature === 'number' ? cur.apparent_temperature : cur.temperature_2m,
                            humidity: cur.relative_humidity_2m ?? null,
                            wind: cur.wind_speed_10m ?? null,
                            precipMm: typeof cur.precipitation === 'number' ? cur.precipitation : null,
                            rainChance: Array.isArray(data?.daily?.precipitation_probability_max) ? data.daily.precipitation_probability_max[0] : null,
                            code: cur.weather_code ?? 0,
                            isDay: cur.is_day !== 0,
                            sourceDesc: '',
                            pressure: typeof cur.surface_pressure === 'number' ? cur.surface_pressure : null,
                            cloudCover: typeof cur.cloud_cover === 'number' ? cur.cloud_cover : null,
                            visKm: typeof cur.visibility === 'number' ? cur.visibility / 1000 : null,
                            dewPoint: typeof cur.dew_point_2m === 'number' ? cur.dew_point_2m : null,
                            sunrise: Array.isArray(data?.daily?.sunrise) ? data.daily.sunrise[0] : '',
                            sunset: Array.isArray(data?.daily?.sunset) ? data.daily.sunset[0] : '',
                            max: Array.isArray(data?.daily?.temperature_2m_max) ? data.daily.temperature_2m_max[0] : null,
                            min: Array.isArray(data?.daily?.temperature_2m_min) ? data.daily.temperature_2m_min[0] : null,
                            aqi: resolvedAqi,
                            aqiAttempted: true,
                            pm25: typeof aqiCur.pm2_5 === 'number' ? aqiCur.pm2_5 : (ranchiWeather?.pm25 ?? null),
                            fetchedAt: Date.now()
                        };
                        lastWeatherFetchAt = ranchiWeather.fetchedAt;
                        try { localStorage.setItem(weatherCacheKey, JSON.stringify(ranchiWeather)); } catch (_) {}
                    }
                } catch (_) {
                    // Preserve cached weather cleanly on slow/offline networks
                } finally {
                    if (timer) clearTimeout(timer);
                    weatherFetchBusy = false;
                    refreshWeatherDisplays();
                }
            };

            // =========================================================================
            // Auto Night Timer (Default 6:00 PM -> 6:00 AM) + Press & Hold Menu
            // =========================================================================
            let lastSchedWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
            const evaluateAutoNightSchedule = (forceImmediate = false) => {
                if (!themePrefs.autoNightEnabled) return;
                const schedWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
                const windowCrossed = schedWindow !== lastSchedWindow;
                lastSchedWindow = schedWindow;
                if (windowCrossed) {
                    themePrefs.manualWindow = '';
                    themePrefs.manualMode = '';
                    saveThemePrefs();
                }
                if (forceImmediate || !themePrefs.manualWindow || themePrefs.manualWindow !== schedWindow) {
                    const targetIsNight = schedWindow === 'night';
                    if (Boolean(nightToggle.checked) !== targetIsNight) {
                        const activeBox = [...document.querySelectorAll('.theme-switch')].find(sw => sw.isConnected && sw.getClientRects().length && !sw.closest('.ui-bg-locked, [inert], .hidden'))?.querySelector('.theme-switch__checkbox') || nightToggle;
                        activeBox.checked = targetIsNight;
                        applyPageTheme(true, activeBox, true);
                    }
                }
            };
            window.setInterval(() => {
                if (!document.hidden) evaluateAutoNightSchedule(false);
            }, 30000);

            const updateMenuWeatherCard = menu => {
                const box = menu?.querySelector('[data-tsm-weather]');
                if (!box) return;
                const loc = getActiveLoc();
                const regionTxt = [loc.state, loc.country].filter(Boolean).join(', ');
                const locBtnHtml = `<button type="button" class="tsm-loc-btn" data-open-location-picker aria-label="Change city, state or country"><span>📍 ${escapeDockText(loc.name)}${regionTxt ? `, ${escapeDockText(regionTxt)}` : ''} ▾</span></button>`;
                if (!ranchiWeather) {
                    box.innerHTML = `<div class="tsm-w-top"><div class="tsm-w-anim"><span class="tsm-w-glyph">🌦️</span></div><div class="tsm-w-meta">${locBtnHtml}<div class="tsm-w-temp">--°C</div><div class="tsm-w-desc">${navigator.onLine ? 'Loading live weather…' : 'Offline · Waiting for network'}</div></div><button type="button" data-tsm-weather-refresh class="tsm-w-refresh" aria-label="Refresh weather"><i class="fa-solid fa-rotate-right"></i></button></div>`;
                    return;
                }
                const info = describeWeatherAndFeeling(ranchiWeather);
                const aqiMeta = classifyRanchiAqi(ranchiWeather.aqi, ranchiWeather.aqiMsg);
                const details = buildWeatherDetailMetrics(ranchiWeather, info);
                const cardsHtml = [];
                if (info.feeling) {
                    cardsHtml.push(`<div class="tsm-w-item"><span class="tsm-w-item-label">Feeling</span><span class="tsm-w-item-val">${info.feelingIcon || '🌡️'} ${escapeDockText(info.feeling)}</span></div>`);
                }
                details.forEach(item => {
                    cardsHtml.push(`<div class="tsm-w-item"><span class="tsm-w-item-label">${escapeDockText(item.label)}</span><span class="tsm-w-item-val">${escapeDockText(item.card)}</span></div>`);
                });
                const pm25Txt = typeof ranchiWeather.pm25 === 'number' && Number.isFinite(ranchiWeather.pm25) ? `PM2.5 ${ranchiWeather.pm25.toFixed(1)} µg/m³` : '';
                box.innerHTML = `<div class="tsm-w-top"><div class="tsm-w-anim"><span class="tsm-w-glyph">${info.icon}</span></div><div class="tsm-w-meta">${locBtnHtml}<div class="tsm-w-temp"><span class="tsm-temp-group"><span class="tsm-temp-pill">${Math.round(ranchiWeather.temp)}°C</span>${info.feelsText ? `<span class="tsm-feels-pill"><span data-rtl-marquee><span data-rtl-track><span data-rtl-item>${escapeDockText(info.feelsText)}</span></span></span></span>` : ''}</span></div></div><button type="button" data-tsm-weather-refresh class="tsm-w-refresh" aria-label="Refresh weather"><i class="fa-solid fa-rotate-right"></i></button></div><div class="tsm-w-grid">${cardsHtml.join('')}</div><span class="tsm-aqi-pill" style="${aqiMeta.vars}">${renderAqiBadgeInner(aqiMeta, pm25Txt)}</span>`;
                requestAnimationFrame(() => syncRtlMarquee(box));
            };

            const closeLocationPicker = () => {
                const picker = document.getElementById('tracker-location-picker');
                if (!picker) return;
                picker._jumpTopRecord?.cleanup?.();
                picker.remove();
                updateAllLiveClocks();
                window.SceneActivity?.refresh?.();
                window.SharedJumpTop?.schedule?.();
            };

            const applySelectedLocation = (loc, opts = {}) => {
                const next = sanitizeLocationObj(loc);
                if (!opts.skipRemember) rememberRecentLocation(next);
                const prevKey = getLocationKey(themePrefs.location);
                const nextKey = getLocationKey(next);
                themePrefs.location = next;
                saveThemePrefs();
                if (prevKey !== nextKey) {
                    ranchiWeather = null;
                    lastWeatherFetchAt = 0;
                    try { localStorage.removeItem(weatherCacheKey); } catch (_) {}
                }
                if (!opts.keepOpen) closeLocationPicker();
                refreshWeatherDisplays();
                fetchRanchiWeather(true);
            };

            const openLocationPicker = () => {
                if (document.getElementById('tracker-location-picker')) return;
                try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}
                document.body.insertAdjacentHTML('beforeend', `
                    <div id="tracker-location-picker" role="dialog" aria-modal="true" data-ui-overlay="true" aria-label="Search Your Location">
                        <section class="tlp-card">
                            <header class="tlp-head">
                                <div class="tlp-title"><i class="fa-solid fa-location-dot" aria-hidden="true"></i><span>Search Your Location</span></div>
                                <div class="tlp-actions">
                                    <button type="button" data-tlp-reset class="tsm-btn-reset" title="Reset to default location" aria-label="Reset to default location">Reset</button>
                                    <button type="button" data-tlp-close class="tsm-btn-close" aria-label="Close">×</button>
                                </div>
                            </header>
                            <div class="tlp-search-wrap">
                                <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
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
                    clearRecentBtn.hidden = qLen >= 2 || !hasClearableRecents(getActiveLoc());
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
                window.SceneActivity?.refresh?.();
                window.SharedJumpTop?.schedule?.();
                let currentItems = [];
                let searchTimer = 0;
                let activeCtrl = null;

                const formatLocRegion = item => geo?.formatItemRegion
                    ? geo.formatItemRegion(item)
                    : [item.state, item.country].filter(Boolean).join(', ');

                const getMergedDefaultRows = () => {
                    const recents = readRecentLocations();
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

                const renderLocRows = (items, nearbyCount = 0) => {
                    currentItems = items;
                    const activeKey = getLocationKey(getActiveLoc());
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
                        const isCur = getLocationKey(item) === activeKey && String(item.name || '').toLowerCase() === String(getActiveLoc().name || '').toLowerCase();
                        const region = formatLocRegion(item);
                        const badges = [];
                        if (item.isCurrentGps) badges.push('<span class="tlp-pill-gps">You</span>');
                        if (typeof item.distKm === 'number' && Number.isFinite(item.distKm)) {
                            badges.push(`<span class="tlp-pill-meta">${item.distKm < 0.2 ? 'Here' : `${item.distKm.toFixed(1)} km`}</span>`);
                        }
                        html.push(`<button type="button" class="tlp-item${isCur ? ' is-active' : ''}" data-tlp-idx="${idx}"><div class="tlp-item-main"><div class="tlp-item-headrow"><span class="tlp-item-city">${escapeDockText(item.name)}</span>${badges.join('')}</div>${region ? `<span class="tlp-item-region">${escapeDockText(region)}</span>` : ''}</div>${isCur ? '<i class="fa-solid fa-circle-check tlp-item-check" aria-hidden="true"></i>' : ''}</button>`);
                    });
                    listEl.innerHTML = html.join('');
                    picker._jumpTopRecord?.update?.();
                    window.SharedJumpTop?.schedule?.();
                };

                const renderDefaultView = () => {
                    const merged = getMergedDefaultRows();
                    renderLocRows(merged.items, merged.nearbyCount);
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

                const runLocationSearch = query => {
                    const q = String(query || '').trim();
                    const ql = q.toLowerCase();
                    const pool = getMergedDefaultRows().items;
                    const localMatches = q
                        ? pool.filter(item => `${item.name} ${item.state} ${item.country} ${item.postcode || ''}`.toLowerCase().includes(ql))
                        : pool;

                    if (q.length < 2) {
                        if (subEl) subEl.textContent = q ? 'Matching Local & Recent' : (nearbyItems.length ? 'Nearby & Recent Locations · Select One' : 'Current & Recent Locations · Type to Search Anywhere');
                        if (q) renderLocRows(localMatches, 0);
                        else renderDefaultView();
                        return;
                    }
                    if (!navigator.onLine) {
                        if (subEl) subEl.textContent = 'Offline · Saved Locations Only';
                        renderLocRows(localMatches, 0);
                        return;
                    }
                    if (subEl) subEl.textContent = `Searching "${q}"…`;
                    if (localMatches.length) renderLocRows(localMatches, 0);
                    if (activeCtrl) activeCtrl.abort();
                    activeCtrl = typeof AbortController === 'function' ? new AbortController() : null;
                    const timeoutId = activeCtrl ? window.setTimeout(() => activeCtrl.abort(), 5500) : 0;
                    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=en&format=json`;
                    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=12&lang=en`;
                    Promise.allSettled([
                        fetch(omUrl, { cache: 'no-store', signal: activeCtrl ? activeCtrl.signal : undefined }).then(r => r.ok ? r.json() : null),
                        fetch(photonUrl, { cache: 'no-store', signal: activeCtrl ? activeCtrl.signal : undefined }).then(r => r.ok ? r.json() : null)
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
                            renderLocRows(merged, 0);
                        })
                        .catch(() => {
                            if (!picker.isConnected || input.value.trim() !== q) return;
                            if (subEl) subEl.textContent = localMatches.length ? 'Recent Locations' : 'Search Unavailable Offline';
                            renderLocRows(localMatches, 0);
                        })
                        .finally(() => {
                            if (timeoutId) clearTimeout(timeoutId);
                        });
                };

                input?.addEventListener('input', () => {
                    if (searchTimer) clearTimeout(searchTimer);
                    const q = input.value;
                    searchTimer = window.setTimeout(() => runLocationSearch(q), 240);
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
            window.openLocationPicker = openLocationPicker;

            const closeThemeSwitcherMenu = () => {
                const menu = document.getElementById('theme-switcher-menu');
                if (!menu) return;
                menu._jumpTopRecord?.cleanup?.();
                menu.remove();
                updateAllLiveClocks();
                window.SceneActivity?.refresh?.();
                window.SharedJumpTop?.schedule?.();
            };

            const renderFilterChips = selectedId => COLOR_FILTERS.map(f =>
                `<button type="button" class="tsm-chip${selectedId === f.id ? ' is-active' : ''}" data-tsm-filter-id="${f.id}"><span class="tsm-chip-dot" style="background:${f.dot}" aria-hidden="true"></span><span>${f.label}</span></button>`
            ).join('');

            const openThemeSwitcherMenu = () => {
                if (document.getElementById('theme-switcher-menu')) return;
                try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}
                const curB = normalizeBrightnessVal(themePrefs.brightness);
                const acctName = window.isAdmin ? 'Admin' : (window.studentName || localStorage.getItem('tracker_student_name') || 'Student');
                const isAdminAcc = Boolean(window.isAdmin);
                const canLogout = Boolean(window.isAdmin || window.studentName || localStorage.getItem('tracker_student_name'));
                const safeAcct = String(acctName).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                const { timeText, dateText } = getFormattedClockParts();
                document.body.insertAdjacentHTML('beforeend', `
                    <div id="theme-switcher-menu" role="dialog" aria-modal="true" data-ui-overlay="true" aria-label="Display settings">
                        <section class="tsm-card">
                            <header class="tsm-header">
                                <div class="tsm-user-group">
                                    <span class="tsm-user-pill${isAdminAcc ? ' is-admin' : ''}" title="${safeAcct}"><i class="fa-solid ${isAdminAcc ? 'fa-shield-halved' : 'fa-user'}" aria-hidden="true"></i><span style="overflow:hidden;text-overflow:ellipsis">${safeAcct}</span></span>
                                    ${canLogout ? `<button type="button" data-tsm-logout class="tsm-logout-btn${isAdminAcc ? ' is-admin' : ''}" title="${safeAcct} · Logout" aria-label="Logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i></button>` : ''}
                                </div>
                                <div class="tsm-actions">
                                    <div class="tsm-switch-slot" data-tsm-switch-slot></div>
                                    <button type="button" data-tsm-reset class="tsm-btn-reset">Reset</button>
                                    <button type="button" data-tsm-close class="tsm-btn-close" aria-label="Close">×</button>
                                </div>
                            </header>

                            <div class="tsm-section">
                                <div class="tsm-clock-bar">
                                    <div class="tsm-clock-copy">
                                        <span class="tsm-clock-time" data-tsm-clock-time>${timeText}</span>
                                        <span class="tsm-clock-date" data-tsm-clock-date>${dateText}</span>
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
                                        <span class="tsm-label"><i class="fa-solid fa-clock"></i> Auto Night Mode Timer</span>
                                        <span class="tsm-sub">Default: 6:00 PM to 6:00 AM</span>
                                    </div>
                                    <button type="button" data-tsm-auto-toggle class="tsm-pill-toggle${themePrefs.autoNightEnabled ? ' is-on' : ''}">${themePrefs.autoNightEnabled ? 'ON' : 'OFF'}</button>
                                </div>
                                <div class="tsm-time-grid">
                                    <label class="tsm-time-field">
                                        <span>Night ON</span>
                                        <input type="time" data-tsm-night-start value="${themePrefs.nightStart}">
                                    </label>
                                    <label class="tsm-time-field">
                                        <span>Night OFF</span>
                                        <input type="time" data-tsm-night-end value="${themePrefs.nightEnd}">
                                    </label>
                                </div>
                            </div>

                            <div class="tsm-section">
                                <div class="tsm-slider-row">
                                    <div class="tsm-row-head">
                                        <span class="tsm-label"><i class="fa-solid fa-sun"></i> Brightness</span>
                                        <span class="tsm-b-controls">
                                            <button type="button" data-tsm-brightness-reset class="tsm-b-reset${Math.abs(curB - 100) < 0.005 ? ' is-default' : ''}" title="Reset brightness to 100%" aria-label="Reset brightness to 100%"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span>Reset</span></button>
                                            <span class="tsm-bval-badge" data-tsm-bval>${curB.toFixed(2)}%</span>
                                        </span>
                                    </div>
                                    <input type="range" min="30" max="125" step="0.01" value="${curB.toFixed(2)}" data-tsm-brightness class="tsm-slider" aria-label="Screen brightness">
                                </div>
                            </div>

                            <div class="tsm-section">
                                <span class="tsm-label"><i class="fa-solid fa-palette"></i> Colour Filter</span>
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
                const switchSlot = menu.querySelector('[data-tsm-switch-slot]');
                const menuSwitchMirror = window.createThemeSwitchMirror?.('night-mode-checkbox-settings-menu');
                if (switchSlot && menuSwitchMirror) {
                    menuSwitchMirror.style.cssText = '--toggle-size:8.5px;position:relative;width:50px;height:26px;margin:0;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                    switchSlot.appendChild(menuSwitchMirror);
                }
                ensureLiveClockTicker();
                updateMenuWeatherCard(menu);
                fetchRanchiWeather(false);

                const applyBrightnessFromUi = (nextVal, skipCutout = false) => {
                    const normalized = normalizeBrightnessVal(nextVal);
                    themePrefs.brightness = normalized;
                    const label = menu.querySelector('[data-tsm-bval]');
                    const range = menu.querySelector('[data-tsm-brightness]');
                    const bResetBtn = menu.querySelector('[data-tsm-brightness-reset]');
                    if (label) label.textContent = `${normalized.toFixed(2)}%`;
                    if (range && Number(range.value) !== normalized) range.value = normalized.toFixed(2);
                    if (bResetBtn) bResetBtn.classList.toggle('is-default', Math.abs(normalized - 100) < 0.005);
                    syncBrightnessOverlayOnly(normalized, skipCutout);
                };

                menu.addEventListener('click', event => {
                    if (event.target.closest('[data-open-location-picker]')) return;
                    if (event.target.closest('[data-tsm-brightness-reset]')) {
                        applyBrightnessFromUi(100, false);
                        saveThemePrefs();
                        return;
                    }
                    if (event.target === menu || event.target.closest('[data-tsm-close]')) {
                        closeThemeSwitcherMenu();
                        return;
                    }
                    if (event.target.closest('[data-tsm-logout]')) {
                        closeThemeSwitcherMenu();
                        if (window.isAdmin) window.adminLogout?.();
                        else window.studentLogout?.();
                        return;
                    }
                    const fmtBtn = event.target.closest('[data-tsm-timefmt]');
                    if (fmtBtn) {
                        themePrefs.timeFormat = fmtBtn.dataset.tsmTimefmt === '24' ? '24' : '12';
                        saveThemePrefs();
                        menu.querySelectorAll('[data-tsm-timefmt]').forEach(btn => {
                            btn.classList.toggle('is-active', btn.dataset.tsmTimefmt === themePrefs.timeFormat);
                        });
                        updateAllLiveClocks();
                        refreshWeatherDisplays();
                        return;
                    }
                    const autoBtn = event.target.closest('[data-tsm-auto-toggle]');
                    if (autoBtn) {
                        themePrefs.autoNightEnabled = !themePrefs.autoNightEnabled;
                        themePrefs.manualWindow = '';
                        themePrefs.manualMode = '';
                        saveThemePrefs();
                        autoBtn.classList.toggle('is-on', themePrefs.autoNightEnabled);
                        autoBtn.textContent = themePrefs.autoNightEnabled ? 'ON' : 'OFF';
                        if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(true);
                        return;
                    }
                    const filterChip = event.target.closest('[data-tsm-filter-id]');
                    if (filterChip) {
                        const fid = filterChip.dataset.tsmFilterId;
                        themePrefs.colorFilter = fid;
                        saveThemePrefs();
                        const grp = menu.querySelector('[data-tsm-filter-group]');
                        if (grp) grp.innerHTML = renderFilterChips(fid);
                        syncThemeVisualAdjustments();
                        return;
                    }
                    if (event.target.closest('[data-tsm-weather-refresh]')) {
                        const icon = event.target.closest('[data-tsm-weather-refresh]').querySelector('i');
                        if (icon) icon.classList.add('fa-spin');
                        fetchRanchiWeather(true).finally(() => icon?.classList.remove('fa-spin'));
                        return;
                    }
                    if (event.target.closest('[data-tsm-reset]')) {
                        const prevLocKey = getLocationKey(themePrefs.location);
                        window.SharedLocationGeo?.setLocMode?.('reset');
                        themePrefs = { ...DEFAULT_PREFS, location: { ...DEFAULT_LOCATION } };
                        saveThemePrefs();
                        if (prevLocKey !== getLocationKey(DEFAULT_LOCATION)) {
                            ranchiWeather = null;
                            lastWeatherFetchAt = 0;
                            try { localStorage.removeItem(weatherCacheKey); } catch (_) {}
                            fetchRanchiWeather(true);
                        }
                        const autoPill = menu.querySelector('[data-tsm-auto-toggle]');
                        if (autoPill) {
                            autoPill.classList.add('is-on');
                            autoPill.textContent = 'ON';
                        }
                        menu.querySelectorAll('[data-tsm-timefmt]').forEach(btn => {
                            btn.classList.toggle('is-active', btn.dataset.tsmTimefmt === '12');
                        });
                        const startIn = menu.querySelector('[data-tsm-night-start]');
                        const endIn = menu.querySelector('[data-tsm-night-end]');
                        const bRange = menu.querySelector('[data-tsm-brightness]');
                        const bVal = menu.querySelector('[data-tsm-bval]');
                        if (startIn) startIn.value = themePrefs.nightStart;
                        if (endIn) endIn.value = themePrefs.nightEnd;
                        if (bRange) bRange.value = '100.00';
                        if (bVal) bVal.textContent = '100.00%';
                        const bResetBtn = menu.querySelector('[data-tsm-brightness-reset]');
                        if (bResetBtn) bResetBtn.classList.add('is-default');
                        const grp = menu.querySelector('[data-tsm-filter-group]');
                        if (grp) grp.innerHTML = renderFilterChips('none');
                        updateAllLiveClocks();
                        syncThemeVisualAdjustments();
                        refreshWeatherDisplays();
                        evaluateAutoNightSchedule(true);
                    }
                });

                menu.addEventListener('input', event => {
                    const target = event.target;
                    if (!(target instanceof HTMLInputElement)) return;
                    if (target.hasAttribute('data-tsm-brightness')) {
                        applyBrightnessFromUi(target.value, true);
                    } else if (target.hasAttribute('data-tsm-night-start')) {
                        if (parseMinutes(target.value) !== null) {
                            themePrefs.nightStart = target.value;
                            themePrefs.manualWindow = '';
                            saveThemePrefs();
                            if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(true);
                        }
                    } else if (target.hasAttribute('data-tsm-night-end')) {
                        if (parseMinutes(target.value) !== null) {
                            themePrefs.nightEnd = target.value;
                            themePrefs.manualWindow = '';
                            saveThemePrefs();
                            if (themePrefs.autoNightEnabled) evaluateAutoNightSchedule(true);
                        }
                    }
                });
                menu.addEventListener('change', event => {
                    const target = event.target;
                    if (target instanceof HTMLInputElement && target.hasAttribute('data-tsm-brightness')) {
                        applyBrightnessFromUi(target.value, false);
                        saveThemePrefs();
                    }
                });

                window.SceneActivity?.refresh?.();
            };
            window.addEventListener('keydown', event => {
                if (event.key !== 'Escape') return;
                if (document.getElementById('tracker-location-picker')) {
                    closeLocationPicker();
                    return;
                }
                if (document.getElementById('theme-switcher-menu')) {
                    closeThemeSwitcherMenu();
                }
            });
            document.addEventListener('click', event => {
                if (event.target?.closest?.('[data-open-location-picker]')) {
                    event.preventDefault();
                    event.stopPropagation();
                    openLocationPicker();
                }
            }, { capture: true });

            // Delegated Press & Hold handler on ANY .theme-switch (Home or popup mirror)
            let holdTimer = 0;
            let holdSwitchEl = null;
            let holdStartX = 0;
            let holdStartY = 0;
            let suppressNextSwitchClickUntil = 0;
            const cancelSwitchHold = () => {
                if (holdTimer) {
                    clearTimeout(holdTimer);
                    holdTimer = 0;
                }
                if (holdSwitchEl) {
                    holdSwitchEl.classList.remove('is-hold-arming');
                    holdSwitchEl = null;
                }
            };
            document.addEventListener('pointerdown', event => {
                const sw = event.target?.closest?.('.theme-switch');
                if (!sw || sw.closest('#theme-switcher-menu') || (typeof event.button === 'number' && event.button !== 0)) return;
                cancelSwitchHold();
                holdSwitchEl = sw;
                holdStartX = event.clientX || 0;
                holdStartY = event.clientY || 0;
                holdTimer = window.setTimeout(() => {
                    holdTimer = 0;
                    if (!holdSwitchEl || !holdSwitchEl.isConnected) return;
                    holdSwitchEl.classList.remove('is-hold-arming');
                    holdSwitchEl = null;
                    suppressNextSwitchClickUntil = Date.now() + 900;
                    try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}
                    openThemeSwitcherMenu();
                }, 460);
                sw.classList.add('is-hold-arming');
            }, { capture: true, passive: true });
            document.addEventListener('pointermove', event => {
                if (!holdSwitchEl) return;
                if (Math.hypot((event.clientX || 0) - holdStartX, (event.clientY || 0) - holdStartY) > 10) {
                    cancelSwitchHold();
                }
            }, { capture: true, passive: true });
            ['pointerup', 'pointercancel'].forEach(evt => document.addEventListener(evt, cancelSwitchHold, { capture: true, passive: true }));
            document.addEventListener('click', event => {
                if (Date.now() < suppressNextSwitchClickUntil && event.target?.closest?.('.theme-switch')) {
                    event.preventDefault();
                    event.stopPropagation();
                    suppressNextSwitchClickUntil = 0;
                }
            }, { capture: true });
            document.addEventListener('contextmenu', event => {
                const t = event.target;
                if (t && !(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable)) {
                    event.preventDefault();
                    try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}
                }
            }, { capture: true });
            document.addEventListener('selectstart', event => {
                const t = event.target;
                if (t && !(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable)) {
                    event.preventDefault();
                }
            }, { capture: true });

            const recordManualSwitchChoice = isNightNow => {
                if (!themePrefs.autoNightEnabled) return;
                themePrefs.manualWindow = isNightBySchedule(themePrefs) ? 'night' : 'day';
                themePrefs.manualMode = isNightNow ? 'night' : 'day';
                saveThemePrefs();
            };

            applyPageTheme(false, nightToggle, false);
            syncThemeVisualAdjustments(!nightToggle.checked);
            renderHomeWeatherDock();
            ensureLiveClockTicker();
            const runBootGeoSync = () => {
                if (!window.SharedLocationGeo) return;
                window.SharedLocationGeo.checkGrantedOnBoot(getActiveLoc(), DEFAULT_LOCATION, gpsLoc => {
                    applySelectedLocation(gpsLoc, { skipRemember: false, keepOpen: true });
                });
            };
            const scheduleBootGeo = () => {
                if (window.SharedLocationGeo) runBootGeoSync();
                else document.addEventListener('DOMContentLoaded', () => window.setTimeout(runBootGeoSync, 30), { once: true });
            };
            if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(() => {
                    fetchRanchiWeather(false);
                    scheduleBootGeo();
                }, { timeout: 220 });
            } else {
                window.setTimeout(() => {
                    fetchRanchiWeather(false);
                    scheduleBootGeo();
                }, 60);
            }

            window.setInterval(() => {
                if (!document.hidden && navigator.onLine) fetchRanchiWeather(false);
            }, 5 * 60 * 1000);
            window.addEventListener('online', () => fetchRanchiWeather(true), { passive: true });
            window.addEventListener('resize', () => {
                syncOverflowMarquee();
                syncRtlMarquee();
                syncAdaptiveDockLocation();
            }, { passive: true });

            const syncFromSharedStorage = () => {
                const prevLocKey = getLocationKey(themePrefs?.location);
                themePrefs = loadThemePrefs();
                const nextLocKey = getLocationKey(themePrefs.location);
                try {
                    const cached = JSON.parse(localStorage.getItem(weatherCacheKey) || 'null');
                    if (cached && cached.locationKey === nextLocKey && (!ranchiWeather || ranchiWeather.locationKey !== nextLocKey || (cached.fetchedAt || 0) > (ranchiWeather.fetchedAt || 0))) {
                        ranchiWeather = cached;
                        lastWeatherFetchAt = cached.fetchedAt || 0;
                    } else if (prevLocKey !== nextLocKey) {
                        ranchiWeather = null;
                        lastWeatherFetchAt = 0;
                    }
                } catch (_) {}
                let targetIsNight = Boolean(nightToggle.checked);
                try {
                    const savedMode = localStorage.getItem(colorModeKey);
                    if (savedMode === 'day') targetIsNight = false;
                    else if (savedMode === 'night') targetIsNight = true;
                } catch (_) {}
                if (themePrefs.autoNightEnabled) {
                    const schedWin = isNightBySchedule(themePrefs) ? 'night' : 'day';
                    if (themePrefs.manualWindow && themePrefs.manualWindow === schedWin && (themePrefs.manualMode === 'day' || themePrefs.manualMode === 'night')) {
                        targetIsNight = themePrefs.manualMode === 'night';
                    } else {
                        targetIsNight = schedWin === 'night';
                    }
                }
                if (Boolean(nightToggle.checked) !== targetIsNight) {
                    nightToggle.checked = targetIsNight;
                    applyPageTheme(false, nightToggle, false);
                }
                syncThemeVisualAdjustments(!nightToggle.checked);
                updateAllLiveClocks();
                refreshWeatherDisplays();
                const openMenu = document.getElementById('theme-switcher-menu');
                if (openMenu) {
                    const curB = normalizeBrightnessVal(themePrefs.brightness);
                    const autoBtn = openMenu.querySelector('[data-tsm-auto-toggle]');
                    if (autoBtn) {
                        autoBtn.classList.toggle('is-on', themePrefs.autoNightEnabled);
                        autoBtn.textContent = themePrefs.autoNightEnabled ? 'ON' : 'OFF';
                    }
                    const sIn = openMenu.querySelector('[data-tsm-night-start]');
                    const eIn = openMenu.querySelector('[data-tsm-night-end]');
                    if (sIn && sIn.value !== themePrefs.nightStart) sIn.value = themePrefs.nightStart;
                    if (eIn && eIn.value !== themePrefs.nightEnd) eIn.value = themePrefs.nightEnd;
                    const bRange = openMenu.querySelector('[data-tsm-brightness]');
                    const bVal = openMenu.querySelector('[data-tsm-bval]');
                    const bReset = openMenu.querySelector('[data-tsm-brightness-reset]');
                    if (bRange) bRange.value = curB.toFixed(2);
                    if (bVal) bVal.textContent = `${curB.toFixed(2)}%`;
                    if (bReset) bReset.classList.toggle('is-default', Math.abs(curB - 100) < 0.005);
                    openMenu.querySelectorAll('[data-tsm-timefmt]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.tsmTimefmt === themePrefs.timeFormat));
                    const grp = openMenu.querySelector('[data-tsm-filter-group]');
                    if (grp) grp.innerHTML = renderFilterChips(themePrefs.colorFilter);
                    updateMenuWeatherCard(openMenu);
                }
                if (prevLocKey !== nextLocKey) fetchRanchiWeather(true);
            };
            window.addEventListener('storage', event => {
                if (!event || !event.key || event.key === prefsStorageKey || event.key === colorModeKey || event.key === weatherCacheKey) {
                    syncFromSharedStorage();
                }
            });

            document.addEventListener('visibilitychange', () => {
                const isHidden = Boolean(document.hidden);
                themeRoot.classList.toggle('tracker-tab-hidden', isHidden);
                window.syncDaySwitchBirds?.(!isHidden && themeRoot.classList.contains('day-theme-active'));
                if (!isHidden) {
                    syncFromSharedStorage();
                    evaluateAutoNightSchedule(false);
                    fetchRanchiWeather(false);
                    ensureLiveClockTicker();
                }
            }, { passive: true });
            window.addEventListener('pageshow', () => {
                syncFromSharedStorage();
                evaluateAutoNightSchedule(false);
                fetchRanchiWeather(false);
            }, { passive: true });

            nightToggle.addEventListener('change', () => {
                recordManualSwitchChoice(nightToggle.checked);
                applyPageTheme(true, nightToggle, true);
            });
            document.addEventListener('change', event => {
                const mirrorToggle = event.target instanceof HTMLInputElement && event.target.matches('.theme-switch__checkbox[data-theme-mirror="true"]') ? event.target : null;
                if (mirrorToggle) {
                    recordManualSwitchChoice(mirrorToggle.checked);
                    applyPageTheme(true, mirrorToggle, true);
                }
            });
        }

        window.createThemeSwitchMirror = inputId => {
            const source = document.querySelector('#module-shortcuts .theme-switch');
            const sourceInput = source?.querySelector('.theme-switch__checkbox');
            if (!source || !sourceInput) return null;
            const mirror = source.cloneNode(true);
            mirror.removeAttribute('data-waapi');
            mirror.querySelectorAll('.theme-switch__birds').forEach(layer => layer.replaceChildren());
            const input = mirror.querySelector('.theme-switch__checkbox');
            if (!input) return null;
            input.id = String(inputId || 'night-mode-checkbox-mirror').replace(/[^a-zA-Z0-9_-]/g, '');
            input.checked = sourceInput.checked;
            input.dataset.themeMirror = 'true';
            window.SceneActivity?.scheduleRefresh?.();
            requestAnimationFrame(() => window.syncDaySwitchBirds?.(document.documentElement.classList.contains('day-theme-active')));
            return mirror;
        };
        window.mountPopupThemeSwitch = (popup, inputId) => {
            const mirror = window.createThemeSwitchMirror?.(inputId);
            if (!mirror) return null;
            mirror.style.cssText = '--toggle-size:12px;position:fixed;left:max(12px,env(safe-area-inset-left));bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147483001;display:flex;width:68px;height:40px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
            popup?.appendChild(mirror);
            return mirror;
        };
        window.movePdfThemeSwitch = target => {
            const toggle = window.pdfThemeSwitchElement || document.getElementById('night-mode-checkbox-pdf')?.closest('.theme-switch');
            const destination = target === 'header' ? document.getElementById('pdf-header-theme-slot') : null;
            if (!toggle || !destination) return;
            destination.appendChild(toggle);
            toggle.style.cssText = '--toggle-size:7px;position:relative;width:46px;height:24px;margin:0;transform:none;z-index:1;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
        };
        const pdfThemeMirror = window.createThemeSwitchMirror?.('night-mode-checkbox-pdf');
        if (pdfThemeMirror) {
            pdfThemeMirror.classList.add('pdf-theme-switch');
            pdfThemeMirror.style.cssText = '--toggle-size:7px;position:relative;width:46px;height:24px;margin:0;transform:none;z-index:1;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
            window.pdfThemeSwitchElement = pdfThemeMirror;
            window.movePdfThemeSwitch?.('header');
        }
        const notesThemeMirror = window.createThemeSwitchMirror?.('night-mode-checkbox-gdocs');
        if (notesThemeMirror) {
            notesThemeMirror.classList.add('pdf-theme-switch');
            notesThemeMirror.style.cssText = '--toggle-size:7px;position:relative;width:46px;height:24px;margin:0;transform:none;z-index:1;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
            document.getElementById('notes-header-theme-slot')?.appendChild(notesThemeMirror);
        }

        const pdfPasswordThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-pdf-password');
        if (pdfPasswordThemeSwitch) {
            pdfPasswordThemeSwitch.style.cssText = '--toggle-size:12px;position:relative;display:flex;width:68px;height:40px;margin-top:10px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
            document.getElementById('pdf-password-form')?.appendChild(pdfPasswordThemeSwitch);
        }

        const nav = document.getElementById('module-shortcuts');
        const timelineContainer = document.getElementById('timeline-container');
        if (timelineContainer && !window.updateMainTimelineRod) {
            window.updateMainTimelineRod = () => {
                const rod = timelineContainer.querySelector(':scope > .timeline-line');
                if (!rod) return;
                const groups = [...timelineContainer.querySelectorAll(':scope > .delay-date-group')];
                if (!groups.length) {
                    rod.style.top = '0px';
                    rod.style.height = '0px';
                    rod.replaceChildren();
                    return;
                }
                const lastGroup = groups[groups.length - 1];
                const endY = lastGroup.offsetTop + lastGroup.offsetHeight + 30;
                const rodLeft=`${Math.max(0, groups[0].offsetLeft + 4.5)}px`,rodHeight=`${Math.max(0,endY)}px`;
                if(rod.style.left!==rodLeft)rod.style.left=rodLeft;
                if(rod.style.top!=='0px')rod.style.top='0px';
                if(rod.style.height!==rodHeight)rod.style.height=rodHeight;
                groups.forEach((group,index) => {
                    const previous=groups[index-1],next=groups[index+1];
                    const groupTop=group.offsetTop,groupBottom=groupTop+group.offsetHeight;
                    const segmentTop=previous?Math.round((previous.offsetTop+previous.offsetHeight+groupTop)/2):groupTop+19;
                    const segmentBottom=next?Math.round((groupBottom+next.offsetTop)/2):endY;
                    const color=`hsl(${Math.round((188+index*137.508)%360)} 82% 65%)`;
                    const segmentClass=`timeline-date-segment${index===groups.length-1?' is-ending':''}`;
                    const segment=rod.children[index]||document.createElement('span');
                    const segmentTopStyle=`${segmentTop}px`,segmentHeightStyle=`${Math.max(1,segmentBottom-segmentTop)}px`;
                    if(segment.className!==segmentClass)segment.className=segmentClass;
                    if(segment.style.top!==segmentTopStyle)segment.style.top=segmentTopStyle;
                    if(segment.style.height!==segmentHeightStyle)segment.style.height=segmentHeightStyle;
                    if(segment.style.getPropertyValue('--segment-color')!==color)segment.style.setProperty('--segment-color',color);
                    if(segment.parentElement!==rod)rod.appendChild(segment);
                    if(group.style.getPropertyValue('--delay-rod-color')!==color)group.style.setProperty('--delay-rod-color',color);
                });
                while(rod.children.length>groups.length)rod.lastElementChild.remove();
            };
            window.addEventListener('resize', () => requestAnimationFrame(window.updateMainTimelineRod), { passive:true });
            if (window.ResizeObserver) {
                const rodObserver = new ResizeObserver(() => requestAnimationFrame(window.updateMainTimelineRod));
                rodObserver.observe(timelineContainer);
            }
        }
        if (!nav || nav.dataset.navigationBound === 'true' || typeof window.setIndexAppScreen === 'function') return;

        const inputs = [...nav.querySelectorAll('input[type="radio"][data-app-screen]')];
        const labels = [...nav.querySelectorAll('label[data-app-screen]')];
        const summaryView = document.getElementById('summary-view');
        const calendarView = document.getElementById('calendar-view');

        const setScreen = screen => {
            const active = ['home', 'delays', 'summary', 'calendar'].includes(screen) ? screen : 'home';
            const prevActive = ['home', 'delays', 'summary', 'calendar'].find(s => document.body.classList.contains(`app-screen-${s}`)) || 'home';
            if (active !== prevActive && active !== 'home' && !window.AppHistory?.isHandlingPop?.()) {
                window.AppHistory?.push?.('screen:' + active);
            }
            window.closeAllScreenPopups?.();
            document.body.classList.remove('app-screen-home', 'app-screen-delays', 'app-screen-summary', 'app-screen-calendar');
            document.documentElement.classList.remove('app-screen-home', 'app-screen-delays', 'app-screen-summary', 'app-screen-calendar');
            document.body.classList.add(`app-screen-${active}`);
            document.documentElement.classList.add(`app-screen-${active}`);
            if (summaryView) {
                summaryView.classList.toggle('hidden', active !== 'summary');
                summaryView.setAttribute('aria-hidden', String(active !== 'summary'));
            }
            if (calendarView) {
                calendarView.classList.toggle('hidden', active !== 'calendar');
                calendarView.setAttribute('aria-hidden', String(active !== 'calendar'));
            }
            inputs.forEach(input => { input.checked = input.dataset.appScreen === active; });
            labels.forEach(label => {
                if (label.dataset.appScreen === active) label.setAttribute('aria-current', 'page');
                else label.removeAttribute('aria-current');
            });
            nav.classList.remove('opacity-0', 'pointer-events-none');
            window.SceneActivity?.scheduleRefresh();
            if (active === 'home') {
                window.renderHomeWeatherDock?.();
                window.ensureLiveClockTicker?.();
                requestAnimationFrame(() => {
                    window.scrollTo({ top: 0, behavior: 'auto' });
                    document.getElementById('left-pane')?.scrollTo({ top: 0, behavior: 'auto' });
                    window.drawWings?.();
                });
            } else if (active === 'delays') {
                requestAnimationFrame(() => {
                    document.getElementById('timeline-container')?.scrollTo({ top: 0, behavior: 'auto' });
                    window.updateMainTimelineRod?.();
                    requestAnimationFrame(() => window.updateMainTimelineRod?.());
                });
            } else if (active === 'calendar' && calendarView) {
                requestAnimationFrame(() => { calendarView.scrollTop = 0; });
            }
        };

        inputs.forEach(input => input.addEventListener('change', () => {
            if (document.body.classList.contains('tracker-notice-nav-only')) return;
            if (input.checked) setScreen(input.dataset.appScreen);
        }));
        labels.forEach(label => label.addEventListener('click', event => {
            event.preventDefault();
            if (document.body.classList.contains('tracker-notice-nav-only')) return;
            const screen = label.dataset.appScreen;
            inputs.forEach(input => { input.checked = input.dataset.appScreen === screen; });
            setScreen(screen);
        }));
        nav.dataset.navigationBound = 'true';
        window.setIndexAppScreen = setScreen;
        setScreen('home');
    })();
;
(() => {
        const mountPageJumpTop = () => {
            const rootScroller = document.scrollingElement || document.documentElement;
            const pageScrollers = [
                rootScroller,
                document.getElementById('left-pane'),
                document.getElementById('right-pane'),
                document.getElementById('summary-view'),
                document.getElementById('calendar-view'),
                document.getElementById('analytics-dashboard')
            ].filter(Boolean);
            window.SharedJumpTop?.mount({
                scroller: rootScroller,
                sources: pageScrollers,
                host: document.body,
                color: '#94a3b8',
                bottom: 'calc(64px + env(safe-area-inset-bottom))',
                left: 'auto',
                right: 'max(12px, env(safe-area-inset-right))',
                threshold: 24
            });
        };
        if (window.SharedJumpTop) mountPageJumpTop();
        else document.addEventListener('DOMContentLoaded', mountPageJumpTop, { once: true });
    })();
;
(() => {
        const MOVIE_REQ_STORAGE_KEY = 'cinespace_saved_requests_v3';
        const MOVIE_NOTIF_STORAGE_KEY = 'cinespace_movie_notifs_v1';
        const MOVIE_NOTIF_CHECK_KEY = 'cinespace_movie_notif_chk_v1';
        const MOVIE_REQ_TTL_MS = 7 * 24 * 60 * 60 * 1000;
        const ASSET_VER = '20261230-v172-lowend-opt';
        const MOVIE_SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTqsWVwkzMK3Q3rgy9o-VKdgiM2kLS4M2Mci5eqkJhDc7zS7P7bYxTXN5Khra9axNMD59WkPvzjz1jC/pub?output=csv';
        const MOVIE_SHEET_META_CACHE_KEY = 'tracker_movie_sheet_meta_v1';
        let portalLoadPromise = null;
        let toastTimer = 0;
        let notifCheckBusy = false;

        // Lightweight G-Sheet Movie/Series Sync + Multi-Line Ctrl+Enter Row + Direct Play + No-Popup V1->V2 Download
        (() => {
            const WORKER_ORIGIN = 'https://ankits-cloud.minaserver8457.workers.dev';
            let memSheetIdx = null;
            let memSheetCsvText = '';
            let memSheetAt = 0;
            let memSheetPromise = null;
            const activeDirectDownloads = new Map();

            const parseSingleTarget = (rawLine) => {
                const raw = String(rawLine || '').trim();
                const idM = raw.match(/\b(tt\d{6,10})\b/i);
                if (!idM) return null;
                const imdbId = idM[1].toLowerCase();
                const epM = raw.match(/\b(?:s|season)\s*0*(\d{1,3})\s*[._:\-\s]*\s*(?:e|ep|episode)\s*0*(\d{1,4})\b/i);
                if (epM) return { imdbId, seasonNum: parseInt(epM[1], 10), episodeNum: parseInt(epM[2], 10) };
                const sOnlyM = raw.match(/\b(?:s|season)\s*0*(\d{1,3})\b/i);
                if (sOnlyM) return { imdbId, seasonNum: parseInt(sOnlyM[1], 10), episodeNum: null };
                return { imdbId, seasonNum: null, episodeNum: null };
            };
            const parseTargets = (colA) => String(colA || '').split(/\r?\n/).map(parseSingleTarget).filter(Boolean);
            const parseTarget = (colA) => parseTargets(colA)[0] || null;

            const isRowActive = (colL) => {
                const expRaw = String(colL || '').trim();
                if (!expRaw) return true;
                const parsedExp = window.parseTrackerSheetDateTime ? window.parseTrackerSheetDateTime(expRaw, 23, 59, 0) : null;
                return !parsedExp || !Number.isFinite(parsedExp.timestamp) || parsedExp.timestamp >= Date.now();
            };

            const splitColLines = (val) => String(val || '').split(/\r?\n/).map(s => s.trim());
            const pickAlignedCell = (lines, idx) => {
                if (!lines.length) return '';
                if (lines[idx] !== undefined && lines[idx] !== '') return lines[idx];
                for (let j = Math.min(idx, lines.length - 1); j >= 0; j--) {
                    if (lines[j]) return lines[j];
                }
                return lines[0] || '';
            };

            const buildLinkObject = (rawLink, rawType, rawSize) => {
                const parsedMedia = window.parseMediaEntry ? window.parseMediaEntry(rawLink) : { mediaUrl: rawLink };
                const mediaUrl = String(parsedMedia?.mediaUrl || rawLink).trim();
                if (!mediaUrl) return null;
                let driveId = window.extractDriveId ? (window.extractDriveId(mediaUrl) || '') : '';
                if (!driveId && window.getMediaLinkKind?.(mediaUrl) === 'drive') {
                    const qm = mediaUrl.match(/[?&]id=([A-Za-z0-9_-]{12,})/);
                    if (qm) driveId = qm[1];
                }
                const ft = window.parseHomeworkFileTypeCell
                    ? window.parseHomeworkFileTypeCell(rawType, { isGDocsSource: false, isDrivePdf: false })
                    : { label: String(rawType || '').replace(/[:;,]/g, ' ').trim() || 'File', kind: 'video', iconClass: 'fa-solid fa-file-video', hasCustomType: Boolean(String(rawType || '').trim()) };
                const cleanLabel = String(ft.label || 'File').replace(/[:,;\s]+$/g, '').trim() || 'File';
                const size = String(rawSize || '').trim();
                const cleanSize = size && !/^not specified$/i.test(size) ? size.toUpperCase() : '';
                const dlUrl = driveId ? `${WORKER_ORIGIN}/?id=${encodeURIComponent(driveId)}` : mediaUrl;
                return {
                    label: cleanLabel,
                    kind: ft.kind || 'video',
                    iconClass: ft.iconClass || 'fa-solid fa-file-video',
                    hasCustomType: Boolean(ft.hasCustomType),
                    size: cleanSize,
                    rawSize: size,
                    url: mediaUrl,
                    sources: Array.isArray(parsedMedia?.sources) && parsedMedia.sources.length ? parsedMedia.sources : [mediaUrl],
                    downloadUrl: dlUrl,
                    driveId
                };
            };

            const parseRowEntries = (row) => {
                const rawALines = splitColLines(row[0]);
                const rawGLines = splitColLines(row[6]);
                const nonEmptyG = rawGLines.filter(Boolean);
                if (!nonEmptyG.length) return [];
                const colH = splitColLines(row[7]);
                const colK = splitColLines(row[10]);
                const colM = splitColLines(row[12]);
                const titleHints = splitColLines(row[2]);

                const targetPairs = [];
                if (rawALines.some(Boolean)) {
                    const usePositional = rawALines.length === rawGLines.length;
                    const compactTargets = [];
                    rawALines.forEach((lineA, rawIdx) => {
                        const t = parseSingleTarget(lineA);
                        if (t) compactTargets.push({ t, rawIdx });
                    });
                    if (compactTargets.length > 1) {
                        compactTargets.forEach(({ t, rawIdx }, cIdx) => {
                            const gIdx = usePositional ? rawIdx : cIdx;
                            const rawLink = usePositional ? (rawGLines[rawIdx] || '') : (nonEmptyG[cIdx] || nonEmptyG[0] || '');
                            const metaIdx = usePositional ? rawIdx : cIdx;
                            const lk = buildLinkObject(rawLink, pickAlignedCell(colH, metaIdx), pickAlignedCell(colK, metaIdx));
                            if (!lk) return;
                            targetPairs.push({
                                tgt: t,
                                links: [lk],
                                titleHint: pickAlignedCell(titleHints, metaIdx),
                                uploadRaw: pickAlignedCell(colM, metaIdx),
                                tags: String(row[8] || '').trim()
                            });
                        });
                        return targetPairs;
                    }
                }

                const tgt = parseTarget(row[0]);
                if (!tgt) return [];
                const links = [];
                nonEmptyG.forEach((rawLink, idx) => {
                    const lk = buildLinkObject(rawLink, pickAlignedCell(colH, idx), pickAlignedCell(colK, idx));
                    if (lk) links.push({ ...lk, uploadRaw: pickAlignedCell(colM, idx) });
                });
                if (!links.length) return [];
                return [{
                    tgt,
                    links,
                    titleHint: String(row[2] || '').trim(),
                    uploadRaw: pickAlignedCell(colM, 0),
                    tags: String(row[8] || '').trim()
                }];
            };

            const parseCsvToIndex = (csvText) => {
                const byMovie = new Map(), byEp = new Map(), bySeason = new Map(), allMovieRows = [];
                if (!csvText || !window.parseCSVData) return { byMovie, byEp, bySeason, allMovieRows };
                const data = window.parseCSVData(csvText);
                for (let i = 1; i < data.length; i++) {
                    const row = data[i];
                    if (!row || !row.length || !isRowActive(row[11])) continue;
                    const rowEntries = parseRowEntries(row);
                    if (!rowEntries.length) continue;
                    for (const itemEntry of rowEntries) {
                        const tgt = itemEntry.tgt;
                        const entryRow = {
                            rowIndex: i,
                            imdbId: tgt.imdbId,
                            seasonNum: tgt.seasonNum,
                            episodeNum: tgt.episodeNum,
                            titleHint: itemEntry.titleHint || '',
                            tags: itemEntry.tags || '',
                            uploadRaw: itemEntry.uploadRaw || '',
                            links: itemEntry.links
                        };
                        allMovieRows.push(entryRow);
                        if (tgt.seasonNum && tgt.episodeNum) {
                            const ek = `${tgt.imdbId}:${tgt.seasonNum}:${tgt.episodeNum}`;
                            if (!byEp.has(ek)) byEp.set(ek, []);
                            byEp.get(ek).push(entryRow);
                        } else if (tgt.seasonNum) {
                            const sk = `${tgt.imdbId}:${tgt.seasonNum}`;
                            if (!bySeason.has(sk)) bySeason.set(sk, []);
                            bySeason.get(sk).push(entryRow);
                        } else {
                            if (!byMovie.has(tgt.imdbId)) byMovie.set(tgt.imdbId, []);
                            byMovie.get(tgt.imdbId).push(entryRow);
                        }
                    }
                }
                return { byMovie, byEp, bySeason, allMovieRows };
            };

            const readCachedIndex = () => {
                try {
                    const cachedCsv = localStorage.getItem('tracker_hw_csv_cache_v1') || '';
                    if (!cachedCsv) return memSheetIdx;
                    if (!memSheetIdx || cachedCsv !== memSheetCsvText) {
                        memSheetIdx = parseCsvToIndex(cachedCsv);
                        memSheetCsvText = cachedCsv;
                        memSheetAt = Date.now();
                    }
                    return memSheetIdx;
                } catch (_) { return memSheetIdx; }
            };

            const refreshIndex = async (forceRefresh = false) => {
                if (!forceRefresh && memSheetIdx && Date.now() - memSheetAt < 45000) return memSheetIdx;
                if (memSheetPromise && !forceRefresh) return memSheetPromise;
                memSheetPromise = (async () => {
                    try {
                        const txt = window.fetchSharedHwCsv
                            ? await window.fetchSharedHwCsv(MOVIE_SHEET_CSV_URL, { force: forceRefresh, timeoutMs: 9000 })
                            : await fetch(MOVIE_SHEET_CSV_URL, { cache: 'no-store' }).then(r => r.ok ? r.text() : '');
                        {
                            if (txt && txt.length > 10) {
                                try { localStorage.setItem('tracker_hw_csv_cache_v1', txt); } catch (_) {}
                                memSheetIdx = parseCsvToIndex(txt);
                                memSheetCsvText = txt;
                                memSheetAt = Date.now();
                                return memSheetIdx;
                            }
                        }
                    } catch (_) {}
                    return readCachedIndex() || { byMovie: new Map(), byEp: new Map(), bySeason: new Map(), allMovieRows: [] };
                })().finally(() => { memSheetPromise = null; });
                return memSheetPromise;
            };

            const getMatchesForShow = (imdbId, seasonNum = null, episodeNum = null) => {
                const idLow = String(imdbId || '').trim().toLowerCase();
                if (!/^tt\d{6,10}$/.test(idLow)) return [];
                const idx = readCachedIndex();
                if (!idx) return [];
                let rows = [];
                if (seasonNum && episodeNum) {
                    rows = [...(idx.byEp.get(`${idLow}:${Number(seasonNum)}:${Number(episodeNum)}`) || [])];
                } else if (seasonNum) {
                    rows = [...(idx.bySeason.get(`${idLow}:${Number(seasonNum)}`) || [])];
                } else {
                    rows = [...(idx.byMovie.get(idLow) || [])];
                }
                const flat = [];
                for (const r of rows) {
                    for (const l of (r.links || [])) flat.push({ ...l, rowIndex: r.rowIndex, seasonNum: r.seasonNum, episodeNum: r.episodeNum, tags: r.tags });
                }
                return flat;
            };

            const hasShow = (reqObj) => {
                if (!reqObj?.imdbId) return false;
                const idLow = String(reqObj.imdbId).trim().toLowerCase();
                const idx = readCachedIndex();
                if (!idx) return false;
                if (reqObj.seasonNum && reqObj.episodeNum) {
                    return Boolean(idx.byEp.get(`${idLow}:${Number(reqObj.seasonNum)}:${Number(reqObj.episodeNum)}`)?.length || idx.bySeason.get(`${idLow}:${Number(reqObj.seasonNum)}`)?.length);
                }
                if (reqObj.seasonNum) return Boolean(idx.bySeason.get(`${idLow}:${Number(reqObj.seasonNum)}`)?.length);
                return Boolean(idx.byMovie.get(idLow)?.length);
            };

            const normalizeUploadGroupKey = (rawDateStr) => {
                const s = String(rawDateStr || '').trim();
                if (!s) return 'nodate';
                if (window.parseTrackerSheetDateTime) {
                    const p = window.parseTrackerSheetDateTime(s, 0, 0, 0);
                    if (p?.date && !Number.isNaN(p.date.getTime())) {
                        const d = p.date;
                        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                    }
                }
                return s.toLowerCase();
            };

            const groupNoticeRows = (movieRowItems) => {
                const groups = new Map();
                for (const it of (movieRowItems || [])) {
                    const r = it?.row || [];
                    const parsedEntries = parseRowEntries(r);
                    const subEntries = parsedEntries.length ? parsedEntries : parseTargets(r[0]).map(tgt => ({ tgt, links: [], titleHint: String(r[2] || '').trim(), uploadRaw: String(r[12] || '').trim(), tags: String(r[8] || '').trim() }));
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
                                index: it.index,
                                row: clonedRow,
                                titleHint: sub.titleHint || String(r[2] || '').trim(),
                                seasonsMap: new Map(),
                                hasWholeShow: false,
                                labels: [],
                                sizes: [],
                                tags: [],
                                episodeCodes: [],
                                latestUploadTs: -1,
                                sigParts: []
                            };
                            groups.set(groupKey, g);
                        }
                        const linkSig = (sub.links || []).map(l => `${l.url}|${l.label}|${l.size}`).join(',');
                        g.sigParts.push(`${tgt.imdbId}:${tgt.seasonNum || ''}:${tgt.episodeNum || ''}:${effectiveDateRaw}:${linkSig}`);
                        const upParsed = effectiveDateRaw && window.parseTrackerSheetDateTime ? window.parseTrackerSheetDateTime(effectiveDateRaw, 0, 0, 0) : null;
                        const upTs = upParsed ? Number(upParsed.timestamp || 0) : 0;
                        if (upTs >= g.latestUploadTs) {
                            g.latestUploadTs = upTs;
                            const updatedRow = [...r];
                            updatedRow[12] = effectiveDateRaw;
                            g.row = updatedRow;
                            g.index = it.index;
                        }
                        if (!g.titleHint && (sub.titleHint || r[2])) g.titleHint = sub.titleHint || String(r[2] || '').trim();
                        if (tgt.seasonNum && tgt.episodeNum) {
                            if (!g.seasonsMap.has(tgt.seasonNum)) g.seasonsMap.set(tgt.seasonNum, new Set());
                            g.seasonsMap.get(tgt.seasonNum).add(tgt.episodeNum);
                        } else if (tgt.seasonNum) {
                            if (!g.seasonsMap.has(tgt.seasonNum)) g.seasonsMap.set(tgt.seasonNum, new Set());
                        } else {
                            g.hasWholeShow = true;
                        }
                        (sub.links || []).forEach(lk => {
                            if (lk.label && !g.labels.includes(lk.label)) g.labels.push(lk.label);
                            if (lk.size && !g.sizes.includes(lk.size)) g.sizes.push(lk.size);
                        });
                        const rawTag = String(sub.tags || r[8] || '').trim();
                        if (rawTag && !g.tags.includes(rawTag)) g.tags.push(rawTag);
                    }
                }
                const out = [];
                for (const g of groups.values()) {
                    const sNums = [...g.seasonsMap.keys()].sort((a, b) => a - b);
                    let epParts = [];
                    let pS = null, pE = null;
                    for (const sn of sNums) {
                        const eps = [...g.seasonsMap.get(sn)].sort((a, b) => a - b);
                        if (pS === null) { pS = sn; pE = eps[0] || null; }
                        if (eps.length) {
                            const sCode = `S${String(sn).padStart(2, '0')}`;
                            const eStr = eps.map(n => `E${String(n).padStart(2, '0')}`).join(', ');
                            epParts.push(`${sCode} ${eStr}`);
                            eps.forEach(n => g.episodeCodes.push(`${sCode}E${String(n).padStart(2, '0')}`));
                        } else {
                            epParts.push(`S${String(sn).padStart(2, '0')}`);
                        }
                    }
                    g.primarySeason = pS;
                    g.primaryEpisode = pE;
                    g.episodeSummary = epParts.join(' · ');
                    g.sig = `${g.groupKey}|${g.sigParts.join('||')}`;
                    out.push(g);
                }
                return out;
            };

            const readMetaCache = () => {
                try {
                    const raw = JSON.parse(localStorage.getItem(MOVIE_SHEET_META_CACHE_KEY) || '{}');
                    return raw && typeof raw === 'object' ? raw : {};
                } catch (_) { return {}; }
            };
            const saveMetaCache = (map) => {
                try {
                    const entries = Object.entries(map).slice(-40);
                    localStorage.setItem(MOVIE_SHEET_META_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
                } catch (_) {}
            };

            const attachCachedMetaForNotices = (items) => {
                if (!Array.isArray(items) || !items.length) return [];
                const cache = readMetaCache();
                const now = Date.now();
                const missing = [];
                for (const it of items) {
                    const c = cache[it.imdbId];
                    if (c && now - Number(c.at || 0) < 24 * 60 * 60 * 1000) {
                        it.movieMeta = c;
                    } else {
                        missing.push(it);
                    }
                }
                return missing;
            };

            const prefetchMetaForNotices = async (items) => {
                if (!Array.isArray(items) || !items.length) return false;
                const cache = readMetaCache();
                const now = Date.now();
                const missing = attachCachedMetaForNotices(items);
                if (!missing.length || !navigator.onLine) return false;
                const fetchOne = async (it) => {
                    const isSeries = Boolean(it.episodeSummary || it.primarySeason);
                    const cmType = isSeries ? 'series' : 'movie';
                    const id = it.imdbId;
                    const prev = cache[id];
                    let meta = (prev && typeof prev === 'object')
                        ? { ...prev }
                        : { imdbId: id, title: it.titleHint || id.toUpperCase(), year: null, poster: '', rating: null, genres: [], age: '', type: cmType, at: now };
                    const fetcher = window.trackerFetchWithTimeout || ((u, opts) => fetch(u, opts));
                    const jobs = [
                        fetcher(`https://v3-cinemeta.strem.io/meta/${cmType}/${id}.json`, {}, 2100)
                            .then(r => r && r.ok ? r.json() : null).then(d => {
                                const m = d?.meta;
                                if (!m) return;
                                if (m.name) meta.title = m.name;
                                if (m.poster) meta.poster = m.poster;
                                const ym = String(m.releaseInfo || m.year || '').match(/\b(19\d\d|20\d\d)\b/);
                                if (ym) meta.year = Number(ym[1]);
                                if (m.imdbRating && !Number.isNaN(Number(m.imdbRating))) meta.rating = Number(m.imdbRating);
                                if (Array.isArray(m.genres) && m.genres.length) meta.genres = m.genres.slice(0, 3);
                                if (m.type) meta.type = m.type;
                            }).catch(() => {}),
                        fetcher(`https://v2.sg.media-imdb.com/suggestion/x/${id}.json`, {}, 2000)
                            .then(r => r && r.ok ? r.json() : null).then(d => {
                                const h = Array.isArray(d?.d) ? d.d.find(x => String(x?.id || '').toLowerCase() === id) || d.d[0] : null;
                                if (!h) return;
                                if (h.l && (!meta.title || meta.title === it.imdbId.toUpperCase())) meta.title = h.l;
                                if (h.y && !meta.year) meta.year = Number(h.y);
                                if (h.i?.imageUrl && !meta.poster) meta.poster = h.i.imageUrl;
                                if (h.qid && !meta.type) meta.type = /tv/i.test(h.qid) ? 'series' : 'movie';
                            }).catch(() => {})
                    ];
                    await Promise.allSettled(jobs);
                    meta.at = Date.now();
                    cache[id] = meta;
                    it.movieMeta = meta;
                };
                await Promise.race([
                    Promise.allSettled(missing.slice(0, 8).map(fetchOne)),
                    new Promise(r => setTimeout(r, 2400))
                ]);
                saveMetaCache(cache);
                return missing.some(it => Boolean(it.movieMeta?.title && it.movieMeta.title !== it.imdbId.toUpperCase()) || Boolean(it.movieMeta?.poster));
            };

            const directPlay = (entry, meta = {}) => {
                if (!entry) return false;
                const trackerMeta = meta.trackerMeta || {
                    subject: meta.showTitle || 'Movies',
                    chapterNumber: meta.episodeCode || '',
                    chapterName: meta.title || entry.label || 'Stream',
                    buttonName: entry.label || 'Play',
                    fileSize: entry.size || '',
                    buttonSource: 'GDrive_Link'
                };
                window.openProStreamPlayer?.({
                    title: meta.title || entry.label || 'Stream Video',
                    sizeText: entry.size || '',
                    sizeBytes: 0,
                    fileId: entry.driveId || '',
                    isDriveFile: Boolean(entry.driveId),
                    workerOrigin: WORKER_ORIGIN,
                    directUrl: entry.driveId ? '' : entry.url,
                    fallbackUrls: Array.isArray(entry.sources) && entry.sources.length ? entry.sources : [entry.url].filter(Boolean),
                    mediaKind: entry.kind === 'audio' ? 'audio' : 'video',
                    mime: '',
                    trackerMeta
                });
                return true;
            };

            const launchV2Stage = (entry) => {
                const fileId = entry.driveId || '';
                let fallbackUrl;
                try {
                    fallbackUrl = fileId ? new URL('https://drive.usercontent.google.com/download') : new URL(entry.downloadUrl || entry.url, location.href);
                } catch (_) { return false; }
                if (fileId) {
                    fallbackUrl.searchParams.set('export', 'download');
                    fallbackUrl.searchParams.set('id', fileId);
                }
                let stage = document.getElementById('dl-v2-browser-stage');
                if (!stage) {
                    stage = document.createElement('section');
                    stage.id = 'dl-v2-browser-stage';
                    stage.setAttribute('role', 'dialog');
                    stage.setAttribute('aria-modal', 'true');
                    stage.setAttribute('aria-label', 'Download V2 browser page');
                    stage.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:var(--ui-page,#0b1220);color:var(--ui-text,#f8fafc)';
                    const header = document.createElement('header');
                    header.style.cssText = 'height:48px;flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 12px;background:var(--ui-surface,#111928);border-bottom:1px solid var(--ui-border,#243247);font:700 14px system-ui,sans-serif';
                    const title = document.createElement('span');
                    title.textContent = "Ankit's Cloud · Download V2";
                    const close = document.createElement('button');
                    close.type = 'button';
                    close.setAttribute('aria-label', 'Close browser download page');
                    close.textContent = '×';
                    close.style.cssText = 'width:36px;height:36px;border:1px solid var(--ui-border,#334155);border-radius:50%;background:var(--ui-surface-soft,#1e293b);color:inherit;font-size:24px;line-height:1;touch-action:manipulation';
                    const frame = document.createElement('iframe');
                    frame.title = "Ankit's Cloud download warning page";
                    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-downloads allow-same-origin');
                    frame.setAttribute('referrerpolicy', 'no-referrer');
                    frame.style.cssText = 'width:100%;height:calc(100% - 48px);flex:1;min-height:0;border:0;background:#fff';
                    close.addEventListener('click', () => { frame.src = 'about:blank'; stage.remove(); });
                    header.append(title, close);
                    stage.append(header, frame);
                    document.body.appendChild(stage);
                }
                const f = stage.querySelector('iframe');
                if (f) f.src = fallbackUrl.href;
                return true;
            };

            if (!window._movieDirectDlMsgBound) {
                window._movieDirectDlMsgBound = true;
                window.addEventListener('message', (event) => {
                    if (event.origin !== WORKER_ORIGIN || event.data?.type !== 'ankits-cloud-download-error') return;
                    const rec = activeDirectDownloads.get(event.data?.attemptId || '');
                    if (!rec || rec.v2Triggered) return;
                    rec.v1Failed = true;
                    rec.v2Triggered = true;
                    if (rec.btnEl?.isConnected) {
                        rec.btnEl.classList.remove('is-v1-loading', 'is-v1-done');
                        rec.btnEl.classList.add('is-v2');
                        const lbl = rec.btnEl.querySelector('[data-mr-dl-state]');
                        if (lbl) lbl.textContent = 'V2…';
                    }
                    showMovieActionToast('V1 fail hua — Download V2 start ho raha hai…');
                    window.setTimeout(() => {
                        launchV2Stage(rec.entry);
                        if (rec.btnEl?.isConnected) {
                            const lbl = rec.btnEl.querySelector('[data-mr-dl-state]');
                            if (lbl) lbl.textContent = 'V2';
                            rec.btnEl.title = 'Tap to retry Download V2';
                            rec.btnEl.setAttribute('aria-label', 'Download V2');
                        }
                    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 20 : 650);
                });
            }

            const directDownload = async (btnEl, entry, meta = {}) => {
                if (!entry) return false;
                if (entry.driveId && (btnEl?.classList?.contains('is-v1-loading') || btnEl?.classList?.contains('is-v1-done') || btnEl?.classList?.contains('is-v2'))) {
                    const prevRec = activeDirectDownloads.get(btnEl._mrDlAttemptId || '');
                    if (prevRec) prevRec.v2Triggered = true;
                    btnEl.classList.remove('is-v1-loading', 'is-v1-done');
                    btnEl.classList.add('is-v2');
                    const lbl = btnEl.querySelector('[data-mr-dl-state]');
                    if (lbl) lbl.textContent = 'V2';
                    btnEl.title = 'Tap to retry Download V2';
                    btnEl.setAttribute('aria-label', 'Download V2');
                    launchV2Stage(entry);
                    return true;
                }
                const subjLabel = meta.showTitle || 'Movies';
                const trackerMeta = meta.trackerMeta || {
                    subject: subjLabel,
                    chapterNumber: meta.episodeCode || '',
                    chapterName: meta.title || entry.label || 'File',
                    buttonName: entry.label || 'Download',
                    fileSize: entry.size || '',
                    buttonSource: 'GDrive_Link'
                };
                if (!window.isAdmin && window.createDownloadActivityRecord && window.recordActivity) {
                    try {
                        const act = window.createDownloadActivityRecord(trackerMeta);
                        if (act) await window.recordActivity(act, { requireCloud: true });
                    } catch (_) {}
                }
                let targetUrl;
                try {
                    const baseDl = entry.driveId
                        ? `${WORKER_ORIGIN}/?id=${encodeURIComponent(entry.driveId)}&subj=${encodeURIComponent(subjLabel)}`
                        : (entry.downloadUrl || entry.url);
                    targetUrl = new URL(baseDl, location.href);
                } catch (_) { return false; }
                const isWorkerDl = /(?:^|\.)workers\.dev$/.test(targetUrl.hostname) && Boolean(entry.driveId);
                if (isWorkerDl) {
                    const attemptId = (window.crypto?.randomUUID?.() || `mdl_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 72);
                    targetUrl.searchParams.set('attempt', attemptId);
                    const rec = { entry, btnEl, v1Failed: false, v2Triggered: false };
                    activeDirectDownloads.set(attemptId, rec);
                    window.setTimeout(() => activeDirectDownloads.delete(attemptId), 90000);
                    if (btnEl?.isConnected) {
                        btnEl._mrDlAttemptId = attemptId;
                        btnEl.classList.remove('is-v1-done', 'is-v2');
                        btnEl.classList.add('is-v1-loading');
                        const lbl = btnEl.querySelector('[data-mr-dl-state]');
                        if (lbl) lbl.textContent = 'V1…';
                        btnEl.title = 'Starting V1 download — tap anytime for V2';
                        btnEl.setAttribute('aria-label', 'Downloading V1, tap anytime for V2');
                    }
                    const frame = document.createElement('iframe');
                    frame.setAttribute('aria-hidden', 'true');
                    frame.setAttribute('tabindex', '-1');
                    frame.title = "Ankit's Cloud movie download";
                    frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;bottom:0;border:0;opacity:0;pointer-events:none';
                    frame.src = targetUrl.href;
                    document.body.appendChild(frame);
                    window.setTimeout(() => { try { frame.src = 'about:blank'; frame.remove(); } catch (_) {} }, 60000);
                    window.setTimeout(() => {
                        if (btnEl?.isConnected && !rec.v1Failed && !rec.v2Triggered && !btnEl.classList.contains('is-v2')) {
                            btnEl.classList.remove('is-v1-loading');
                            btnEl.classList.add('is-v1-done');
                            const lbl = btnEl.querySelector('[data-mr-dl-state]');
                            if (lbl) lbl.textContent = 'V1';
                            btnEl.title = 'V1 started — tap anytime for V2';
                            btnEl.setAttribute('aria-label', 'Download V1 started, tap for V2');
                        }
                    }, 3400);
                    showMovieActionToast(`⬇ "${entry.label || 'File'}" download shuru ho rahi hai!`);
                    return true;
                }
                const a = document.createElement('a');
                a.href = targetUrl.href;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                document.body.appendChild(a);
                a.click();
                a.remove();
                showMovieActionToast(`⬇ "${entry.label || 'File'}" download started!`);
                return true;
            };

            window.MovieSheetSync = {
                parseTarget,
                parseTargets,
                getMatchesForShow,
                hasShow,
                refreshIndex,
                groupNoticeRows,
                attachCachedMetaForNotices,
                prefetchMetaForNotices,
                directPlay,
                directDownload
            };
        })();

        const pruneMovieItems = (raw) => {
            try {
                const parsed = JSON.parse(raw || '[]');
                if (!Array.isArray(parsed)) return [];
                const now = Date.now();
                return parsed.filter(r => r && Number(r.createdAt || r.savedAt || 0) > 0 && now - Number(r.createdAt || r.savedAt || 0) < MOVIE_REQ_TTL_MS);
            } catch (_) {
                return [];
            }
        };

        const getUnreadMovieNotifCount = () => pruneMovieItems(localStorage.getItem(MOVIE_NOTIF_STORAGE_KEY)).filter(n => !n.read).length;
        const getSavedMovieReqCount = () => pruneMovieItems(localStorage.getItem(MOVIE_REQ_STORAGE_KEY)).length;

        const syncMovieReqBadges = () => {
            const unread = getUnreadMovieNotifCount();
            const count = unread > 0 ? unread : getSavedMovieReqCount();
            const label = count > 99 ? '99+' : String(count);
            document.querySelectorAll('[data-movie-req-count]').forEach(el => {
                el.textContent = label;
                el.hidden = count <= 0;
                el.style.background = unread > 0 ? '#16a34a' : '';
            });
        };

        const formatMovieNotifToast = (n) => {
            const t = n.title || 'Show';
            const a = n.actor || 'User';
            if (n.eventType === 'approved') return `✅ Admin ne "${t}" approve kar diya!`;
            if (n.eventType === 'disapproved') return `❌ Admin ne "${t}" rejected kar diya.`;
            if (n.eventType === 'admin_deleted') return `🗑️ Admin ne "${t}" request delete kar di.`;
            if (n.eventType === 'user_deleted') return `🗑️ ${a} ne "${t}" request remove kar di.`;
            if (n.eventType === 'created') return `📩 ${a} ne "${t}" request ki hai.`;
            return `🔔 "${t}" update`;
        };

        const showMovieActionToast = (text, openReqOnTap = false) => {
            let toast = document.getElementById('movie-action-toast');
            if (!toast) {
                toast = document.createElement('div');
                toast.id = 'movie-action-toast';
                toast.className = 'hbw-live-toast movie-action-toast';
                toast.setAttribute('role', 'status');
                toast.setAttribute('aria-live', 'polite');
                document.body.appendChild(toast);
            }
            toast.onclick = () => { toast.remove(); if (openReqOnTap) window.openMovieRequests?.(); };
            toast.innerHTML = `<span class="hbw-live-toast-dot" aria-hidden="true"></span><span class="hbw-live-toast-txt"></span>`;
            const txtEl = toast.querySelector('.hbw-live-toast-txt');
            if (txtEl) txtEl.textContent = text;
            clearTimeout(toastTimer);
            toastTimer = window.setTimeout(() => toast.remove(), openReqOnTap ? 4500 : 2600);
        };
        window.showAppActionToast = showMovieActionToast;

        const checkMovieNotifsLight = async () => {
            if (notifCheckBusy || !navigator.onLine || location.protocol !== 'https:') return;
            const admin = Boolean(window.isAdmin && localStorage.getItem('admin_token'));
            if (!admin) return;
            const lastAt = Number(localStorage.getItem(MOVIE_NOTIF_CHECK_KEY) || 0);
            if (Date.now() - lastAt < 3 * 60 * 1000) return;
            notifCheckBusy = true;
            try { localStorage.setItem(MOVIE_NOTIF_CHECK_KEY, String(Date.now())); } catch (_) {}
            try {
                const base = String(window.WORKER_URL || 'https://ankits-cloud.minaserver8457.workers.dev/').replace(/\/+$/, '') + '/';
                const headers = { Authorization: 'Bearer ' + localStorage.getItem('admin_token') };
                const fetcher = window.trackerFetchWithTimeout || ((u, o) => fetch(u, o));
                const res = await fetcher(base + '?action=movie_requests_list', { method: 'GET', headers, cache: 'no-store' }, 8000);
                if (!res.ok) return;
                const data = await res.json().catch(() => null);
                if (!data || !Array.isArray(data.requests)) return;
                const prevUnread = new Set(pruneMovieItems(localStorage.getItem(MOVIE_NOTIF_STORAGE_KEY)).filter(n => !n.read).map(n => n.id));
                try { localStorage.setItem(MOVIE_REQ_STORAGE_KEY, JSON.stringify(data.requests)); } catch (_) {}
                if (Array.isArray(data.notifications)) {
                    const admNotifs = pruneMovieItems(JSON.stringify(data.notifications)).filter(n => n.eventType === 'user_deleted');
                    try { localStorage.setItem(MOVIE_NOTIF_STORAGE_KEY, JSON.stringify(admNotifs)); } catch (_) {}
                    const fresh = admNotifs.filter(n => !n.read && !prevUnread.has(n.id));
                    if (fresh.length) showMovieActionToast(formatMovieNotifToast(fresh[0]), true);
                }
                syncMovieReqBadges();
            } catch (_) {}
            finally { notifCheckBusy = false; }
        };

        const ensureMoviePortalLoaded = () => {
            if (window.MoviePortal?.__ready) return Promise.resolve(window.MoviePortal);
            if (portalLoadPromise) return portalLoadPromise;
            showMovieActionToast('Loading movie search...');
            portalLoadPromise = new Promise((resolve, reject) => {
                if (!document.getElementById('movie-requests-css')) {
                    const link = document.createElement('link');
                    link.id = 'movie-requests-css';
                    link.rel = 'stylesheet';
                    link.href = './movie-requests.css?v=' + ASSET_VER;
                    document.head.appendChild(link);
                }
                const script = document.createElement('script');
                script.src = './movie-requests.js?v=' + ASSET_VER;
                script.async = true;
                script.onload = () => {
                    document.getElementById('movie-action-toast')?.remove();
                    if (window.MoviePortal?.__ready) resolve(window.MoviePortal);
                    else { portalLoadPromise = null; reject(new Error('Movie module unavailable')); }
                };
                script.onerror = () => {
                    portalLoadPromise = null;
                    reject(new Error('Could not load movie-requests.js'));
                };
                document.head.appendChild(script);
            });
            return portalLoadPromise;
        };

        window.syncMovieReqBadges = syncMovieReqBadges;
        window.openMovieSearch = (ctx) => {
            const mode = ctx === 'subject' || ctx === 'home'
                ? ctx
                : (document.getElementById('subject-overview-popup') ? 'subject' : 'home');
            ensureMoviePortalLoaded()
                .then(portal => portal.openSearch(mode))
                .catch(() => showMovieActionToast('Movie search load nahi hua. Connection check karein.'));
        };
        window.openMovieRequests = () => {
            ensureMoviePortalLoaded()
                .then(portal => portal.openRequests())
                .catch(() => showMovieActionToast('Request list load nahi hui. Connection check karein.'));
        };
        window.openMovieDetailById = (imdbId, opts = {}) => {
            const cleanId = String(imdbId || '').trim().toLowerCase();
            if (!/^tt\d{6,10}$/.test(cleanId)) return;
            ensureMoviePortalLoaded()
                .then(portal => portal.openShowById?.(cleanId, opts))
                .catch(() => showMovieActionToast('Show details load nahi hue. Connection check karein.'));
        };

        document.addEventListener('click', (event) => {
            if (event.target.closest?.('#home-bottom-weather-bar')) return;
            const sBtn = event.target.closest?.('[data-movie-search-btn]');
            if (sBtn) {
                window.openMovieSearch(sBtn.closest('#subject-overview-popup') ? 'subject' : 'home');
                return;
            }
            if (event.target.closest?.('[data-movie-requests-btn]')) {
                window.openMovieRequests();
            }
        });
        window.addEventListener('storage', (event) => {
            if (!event.key || event.key === MOVIE_REQ_STORAGE_KEY || event.key === MOVIE_NOTIF_STORAGE_KEY) syncMovieReqBadges();
        });
        syncMovieReqBadges();
        const scheduleMovieNotifCheck = () => {
            const run = () => { checkMovieNotifsLight(); };
            if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 6000 });
            else window.setTimeout(run, 4500);
        };
        if (document.readyState === 'complete') window.setTimeout(scheduleMovieNotifCheck, 3500);
        else window.addEventListener('load', () => window.setTimeout(scheduleMovieNotifCheck, 3500), { once: true });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') checkMovieNotifsLight();
        });
        try {
            const urlParams = new URLSearchParams(location.search);
            const deepMovieId = String(urlParams.get('movie') || '').trim().toLowerCase();
            if (/^tt\d{6,10}$/.test(deepMovieId)) {
                try { sessionStorage.setItem('tracker_homework_notice_shown_v2', '1'); } catch (_) {}
                try { window.closeHomeworkNotice?.(); } catch (_) {}
                const deepSeason = parseInt(urlParams.get('season') || '', 10) || null;
                const deepEp = parseInt(urlParams.get('ep') || '', 10) || null;
                const deepTitle = String(urlParams.get('mtitle') || '').trim();
                try {
                    const cleanUrl = new URL(location.href);
                    ['movie', 'season', 'ep', 'mtitle'].forEach(k => cleanUrl.searchParams.delete(k));
                    history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
                } catch (_) {}
                const triggerDeepMovie = () => window.setTimeout(() => {
                    window.openMovieDetailById?.(deepMovieId, {
                        seasonNum: deepSeason,
                        episodeNum: deepEp,
                        titleHint: deepTitle
                    });
                }, 40);
                if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', triggerDeepMovie, { once: true });
                else triggerDeepMovie();
            }
        } catch (_) {}
    })();

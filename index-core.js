// delayData (delays-data.js) and syllabusData (chapters-data.js) loaded above
// ================= NAYA: UNIVERSAL DELAY & 13-SUBJECT SMART ENGINE =================
        // Kaam 0: 13+ Subjects ka Auto-Translator (Small/Capital/Short-form sab samjhega)
        window.resolveSubject = function(rawInput) {
            if (!rawInput) return { key: 'unknown', display: 'Subject', shortTag: 'SUB' };
            let clean = String(rawInput).toLowerCase().replace(/[^a-z0-9]/g, '');
            
            const dict = [
                { key: 'maths', display: 'Maths', shortTag: 'MATH', aliases: ['m', 'math', 'maths', 'mathematics', 'ganit', 'mathspart1', 'mathspart2', 'mathpart1', 'mathpart2'] },
                { key: 'sst', display: 'SST', shortTag: 'SST', aliases: ['sst', 'social', 'socialscience', 'socialstudies', 'history', 'civics', 'geography', 'geo', 'sstpart1', 'sstpart2'] },
                { key: 'science', display: 'Science', shortTag: 'SCI', aliases: ['s', 'sc', 'sci', 'science', 'vigyan', 'physics', 'chemistry', 'biology', 'bio', 'scipart1', 'scipart2'] },
                { key: 'english', display: 'English', shortTag: 'ENG', aliases: ['e', 'eng', 'english', 'englishlit', 'englishgrammar', 'englit', 'enggram'] },
                { key: 'gk', display: 'GK', shortTag: 'GK', aliases: ['gk', 'generalknowledge', 'currentaffairs'] },
                { key: 'computer', display: 'Computer', shortTag: 'COMP', aliases: ['c', 'comp', 'computer', 'computers', 'computerscience', 'it', 'ai', 'coding'] },
                { key: 'hindi', display: 'Hindi', shortTag: 'HIN', aliases: ['h', 'hin', 'hindi', 'hindilit', 'hindigrammar'] },
                { key: 'sanskrit', display: 'Sanskrit', shortTag: 'SAN', aliases: ['san', 'skt', 'sanskrit'] },
                { key: 'msc', display: 'M.Sc', shortTag: 'MSC', aliases: ['msc', 'moral', 'moralscience', 'values', 'valueeducation'] },
                { key: 'art', display: 'Art', shortTag: 'ART', aliases: ['art', 'drawing', 'draw', 'craft', 'painting'] },
                { key: 'reasoning', display: 'Reasoning', shortTag: 'REAS', aliases: ['reas', 'reasoning', 'aptitude', 'mentalability', 'logicalreasoning'] },
                { key: 'olympiad', display: 'Olympiad', shortTag: 'OLYM', aliases: ['olym', 'olympiad', 'imo', 'nso', 'ieo'] },
                { key: 'evs', display: 'EVS', shortTag: 'EVS', aliases: ['evs', 'environmental', 'environment'] }
            ];

            for (let item of dict) {
                if (item.aliases.includes(clean) || clean.startsWith(item.key) || (item.key === 'maths' && clean.startsWith('math')) || (item.key === 'science' && clean.startsWith('sci')) || (item.key === 'english' && clean.startsWith('eng')) || (item.key === 'computer' && clean.startsWith('comp')) || (item.key === 'sanskrit' && (clean.startsWith('san') || clean.startsWith('skt')))) {
                    return item;
                }
            }
            let rawTrim = String(rawInput).trim();
            return { key: clean, display: rawTrim.charAt(0).toUpperCase() + rawTrim.slice(1), shortTag: rawTrim.substring(0, 4).toUpperCase() };
        };

        // Normalize date keys once so padded and unpadded days resolve to the same record.
        const trackerDateLookupCache = new WeakMap();
        window.normalizeTrackerDateKey = function(value) {
            const match = String(value || '').trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
            return match ? Number(match[1]) + ' ' + match[2].toLowerCase() + ' ' + Number(match[3]) : String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
        };
        window.getTrackerDateRecord = function(records, dateKey) {
            if (!records || typeof records !== 'object') return undefined;
            if (Object.prototype.hasOwnProperty.call(records, dateKey)) return records[dateKey];
            let index = trackerDateLookupCache.get(records);
            if (!index) {
                index = new Map();
                Object.keys(records).forEach(key => index.set(window.normalizeTrackerDateKey(key), records[key]));
                trackerDateLookupCache.set(records, index);
            }
            return index.get(window.normalizeTrackerDateKey(dateKey));
        };

        window.isTrackerDateToday = function(value) {
            const match = String(value || '').trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
            const now = new Date();
            if (!match) {
                const parsed = new Date(value);
                return !Number.isNaN(parsed.getTime()) && parsed.getDate() === now.getDate() &&
                    parsed.getMonth() === now.getMonth() && parsed.getFullYear() === now.getFullYear();
            }
            const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
            const monthToken = match[2].toLowerCase();
            const monthIndex = monthNames.findIndex(name => name === monthToken || name.slice(0, 3) === monthToken.slice(0, 3));
            return monthIndex === now.getMonth() && Number(match[1]) === now.getDate() && Number(match[3]) === now.getFullYear();
        };
        window.getDelayHistoryState = function(record, dateValue) {
            const classHeld = String(record && record.classHeld !== undefined ? record.classHeld : '').trim().toLowerCase();
            return { isAbsent: classHeld === '' || classHeld === 'off', isToday: window.isTrackerDateToday(dateValue || (record && record.date)) };
        };
        window.renderDelayHistoryStatusBadges = function(state, record = null) {
            if (!state || !state.isToday) return '';
            return '<div class="delay-history-status-row">' +
                (state?.isToday ? '<span class="delay-history-status-pill delay-history-today-pill"><i class="fa-solid fa-bolt"></i> TODAY\'S DELAY</span>' : '') +
                '</div>';
        };
        window.syncDelayAbsentFlipTicker = function() {
            const roots = ['date-detail-popup', 'chapter-info-popup', 'subject-overview-popup', 'right-pane'];
            const hasVisibleFlip = () => !document.hidden && roots.some(id => {
                const root = document.getElementById(id);
                if (!root || root.classList.contains('hidden')) return false;
                const firstFlip = root.querySelector('.delay-history-count-flip');
                return Boolean(firstFlip && firstFlip.getClientRects().length > 0);
            });
            const stopTicker = () => {
                if (window._delayAbsentFlipTimer) {
                    clearInterval(window._delayAbsentFlipTimer);
                    window._delayAbsentFlipTimer = 0;
                }
                document.documentElement.classList.remove('delay-badge-show-absent');
            };
            if (!hasVisibleFlip()) {
                stopTicker();
                return;
            }
            if (!window._delayAbsentFlipTimer) {
                window._delayAbsentFlipTimer = window.setInterval(() => {
                    if (document.hidden) return;
                    if (!hasVisibleFlip()) {
                        stopTicker();
                        return;
                    }
                    document.documentElement.classList.toggle('delay-badge-show-absent');
                }, 1800);
            }
        };
        window.renderDelayHistoryCard = function(entry, opts = {}) {
            if (!entry) return '';
            const safeSubject = opts.subject !== undefined ? String(opts.subject || '') : String(entry.subject || '');
            const dateKey = String(opts.dateKey || entry.date || '');
            const dateLabel = opts.dateLabel ? String(opts.dateLabel) : '';
            const colorObj = getSubjectColor(safeSubject);
            const sGlow = (colorObj && colorObj.glow ? colorObj.glow : 'rgba(192,132,252,0.6)').replace('0.6', '1');
            const historyState = window.getDelayHistoryState(entry, dateKey);
            const statusBadges = window.renderDelayHistoryStatusBadges(historyState, entry);
            const targetChapter = opts.chapter !== undefined ? opts.chapter : entry.targetChapter;
            const matchedCh = opts.showChapterBar === false
                ? null
                : window.getChapterForDelayEntry({ ...entry, subject: safeSubject || entry.subject, targetChapter });
            const topicChapter = opts.topicChapter || (matchedCh && matchedCh.chapter) || targetChapter || '';
            const topicTags = (safeSubject && topicChapter && typeof window.renderChapterTopicTags === 'function')
                ? window.renderChapterTopicTags((matchedCh && matchedCh.subject) || safeSubject, topicChapter, true, true)
                : '';

            let chapterBarHtml = '';
            if (opts.showChapterBar !== false) {
                const rawChapter = matchedCh && matchedCh.startInfo
                    ? String(matchedCh.chapter || '')
                    : String(targetChapter || '');
                if (rawChapter) {
                    let chNumText = rawChapter;
                    let chTitleText = '';
                    if (rawChapter.includes(':')) {
                        const parts = rawChapter.split(':');
                        chNumText = parts[0].trim().replace(/^Ch(?:apter)?\s*/i, 'CH ');
                        chTitleText = parts.slice(1).join(':').trim();
                    } else {
                        chNumText = rawChapter.replace(/^Ch(?:apter)?\s*/i, 'CH ');
                    }
                    const innerHtml =
                        `<span class="delay-history-chapter-main">` +
                            `<span class="delay-history-chapter-num">${chNumText}</span>` +
                            (!safeSubject && topicChapter && typeof window.renderChapterTopicTags === 'function'
                                ? window.renderChapterTopicTags((matchedCh && matchedCh.subject) || safeSubject, topicChapter, true, true)
                                : '') +
                            (chTitleText ? `<span class="delay-history-chapter-title">${chTitleText}</span>` : '') +
                        `</span>`;

                    if (matchedCh && matchedCh.startInfo) {
                        const escJsAttr = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                        const subjSafe = escJsAttr(matchedCh.subject);
                        const chSafe = escJsAttr(matchedCh.chapter);
                        const sDateSafe = escJsAttr(matchedCh.startInfo.date);
                        const pageSafe = matchedCh.startInfo.page ? escJsAttr(matchedCh.startInfo.page) : '';
                        let chClickAction = '';
                        if (matchedCh.endInfo && !matchedCh.isOngoing) {
                            const eDateSafe = escJsAttr(matchedCh.endInfo.date);
                            const sDateObj = parseSyllabusDate(String(matchedCh.startInfo.date));
                            const eDateObj = parseSyllabusDate(String(matchedCh.endInfo.date));
                            const dur = Math.ceil(Math.abs(eDateObj - sDateObj) / (1000 * 60 * 60 * 24)) + 1;
                            chClickAction = `showChapterHistoryDetail('${subjSafe}', '${chSafe}', '${sDateSafe}', '${eDateSafe}', ${dur}, '${pageSafe}')`;
                        } else {
                            chClickAction = `window.showOngoingChapterInfo('${subjSafe}', '${chSafe}', '${sDateSafe}', '${pageSafe}')`;
                        }
                        chapterBarHtml =
                            `<button type="button" onclick="${chClickAction}" class="delay-history-chapter-bar">` +
                                innerHtml +
                                `<i class="fa-solid fa-chevron-right delay-history-chapter-arrow" aria-hidden="true"></i>` +
                            `</button>`;
                    } else {
                        chapterBarHtml = `<div class="delay-history-chapter-bar delay-history-chapter-bar--static">${innerHtml}</div>`;
                    }
                }
            }

            const daysNum = Number(entry.days) || 0;
            const dayWord = daysNum === 1 ? 'Day' : 'Days';
            const reasonHtml = String(entry.reason || '');
            const dayBadgeHtml =
                `<div class="delay-history-day-count${historyState.isAbsent ? ' delay-history-flip-face delay-history-flip-face--day' : ''}" aria-label="${daysNum} ${dayWord.toLowerCase()} delay">` +
                    `<i class="fa-solid fa-triangle-exclamation delay-history-warn-icon" aria-hidden="true"></i>` +
                    `<span class="delay-history-day-num">+${daysNum}</span>` +
                    `<span class="delay-history-day-unit">${dayWord}</span>` +
                `</div>`;
            let countClusterInner = dayBadgeHtml;
            if (historyState.isAbsent) {
                const absentFaceHtml =
                    `<span class="delay-history-absence-badge delay-history-flip-face delay-history-flip-face--absent" aria-label="Absent on this date">` +
                        `<i class="fa-solid fa-user-slash" aria-hidden="true"></i>` +
                        `<span>ABSENT</span>` +
                    `</span>`;
                countClusterInner =
                    `<div class="delay-history-count-flip" aria-label="${daysNum} ${dayWord.toLowerCase()} delay, absent on this date">` +
                        dayBadgeHtml +
                        absentFaceHtml +
                    `</div>`;
                if (!window._delayFlipSyncQueued) {
                    window._delayFlipSyncQueued = true;
                    requestAnimationFrame(() => {
                        window._delayFlipSyncQueued = false;
                        window.syncDelayAbsentFlipTicker?.();
                    });
                }
            }
            return (
                `<article class="calendar-performance-card delay-history-card${historyState.isToday ? ' today-delay-history-card' : ''}">` +
                    statusBadges +
                    `<div class="delay-history-head">` +
                        `<div class="delay-history-lead">` +
                            `<span class="delay-history-accent" style="background-color:${sGlow};" aria-hidden="true"></span>` +
                            `<div class="delay-history-lead-meta">` +
                                `<div class="delay-history-title-row">` +
                                    (safeSubject ? `<span class="delay-history-title-text">${safeSubject}</span>` : '') +
                                    topicTags +
                                `</div>` +
                                (dateLabel ? `<span class="delay-history-inline-date">${dateLabel}</span>` : '') +
                            `</div>` +
                        `</div>` +
                        `<div class="delay-history-count-cluster">` +
                            countClusterInner +
                        `</div>` +
                    `</div>` +
                    chapterBarHtml +
                    `<div class="delay-history-reason">` +
                        `<div class="delay-history-incident-label">Incident details</div>` +
                        `<p class="reason-justify">${reasonHtml}</p>` +
                    `</div>` +
                `</article>`
            );
        };

        // Kaam 0.5: Delay date par check karna ki kaunsa subject padhaya gaya (classHeld: 'off' / 'on' / 'math, sst')
        window.isSubjectAllowedOnDelayDate = function(dateStr, subjectOrShortSub) {
            const delayGroup = window.getTrackerDateRecord(groupedByDate, dateStr);
            if (!delayGroup || !delayGroup.entries || delayGroup.entries.length === 0) {
                return true; // Normal date (No delay) -> Sab dikhao
            }
            let entries = delayGroup.entries;
            let targetKey = window.resolveSubject(subjectOrShortSub).key;
            let allowedAnyAll = false;
            let allowedKeys = new Set();

            entries.forEach(e => {
                let ch = e.classHeld !== undefined ? String(e.classHeld).trim().toLowerCase() : 'off';
                if (ch === 'on' || ch === 'all' || ch === 'yes' || ch === 'true') {
                    allowedAnyAll = true;
                } else if (ch !== 'off' && ch !== 'no' && ch !== 'false' && ch !== '') {
                    ch.split(/[,/|]+|\band\b/).forEach(token => {
                        let t = token.trim();
                        if (t) allowedKeys.add(window.resolveSubject(t).key);
                    });
                }
            });

            if (allowedAnyAll) return true;
            if (allowedKeys.size > 0) return allowedKeys.has(targetKey);
            return false; // Default 'off' -> Delay wale din subject tag/card hide rahega
        };

        window.renderSharedDelayStamp = function(delayCount, extraClass = '') {
            const count = Number(delayCount);
            if (!Number.isFinite(count) || count <= 0) return '';
            const dayTxt = count === 1 ? 'DAY LATE' : 'DAYS LATE';
            const cls = extraClass ? ' ' + extraClass : '';
            return `<span class="shared-delay-stamp${cls}"><span class="shared-delay-num">${count}</span><span class="shared-delay-lbl">${dayTxt}</span></span>`;
        };

        // Kaam 1: Kisi bhi chapter ka exact delay history nikalna
        window.getDelaysForChapter = function(subject, chapterName) {
            let totalDays = 0;
            let delayLogs = [];
            let queryKey = window.resolveSubject(subject).key;
            
            if (typeof delayData !== 'undefined') {
                delayData.forEach(entry => {
                    let entryKey = window.resolveSubject(entry.subject).key;
                    let isSubjectMatch = (queryKey === entryKey);

                    let isChapterMatch = false;
                    if (entry.targetChapter && chapterName) {
                        let safeTargetCh = String(entry.targetChapter).toLowerCase().replace(/chapter|ch/gi, '').trim();
                        let safeQueryCh = String(chapterName).toLowerCase().replace(/chapter|ch/gi, '').trim();
                        isChapterMatch = (safeTargetCh === safeQueryCh);
                    }
                    
                    if (isSubjectMatch && isChapterMatch) {
                        totalDays += entry.days;
                        let dDateObj = new Date(entry.date);
                        let dDayStr = dDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                        delayLogs.push({ ...entry, formattedDay: dDayStr });
                    }
                });
            }
            return { totalDays, delayLogs };
        };

        // Kaam 2: Delay popup ke liye sahi chapter ki details (start/end date) dhoondhna
        window.getChapterForDelayEntry = function(delayEntry) {
            let matchedCh = null;
            let entryKey = window.resolveSubject(delayEntry.subject).key;
            if(typeof chapterMaster !== 'undefined' && delayEntry.targetChapter) {
                Object.values(chapterMaster).forEach(ch => {
                    let chKey = window.resolveSubject(ch.subject).key;
                    let isSubjectMatch = (entryKey === chKey);
                    
                    let safeTargetCh = String(delayEntry.targetChapter).toLowerCase().replace(/chapter|ch/gi, '').trim();
                    let safeMasterCh = String(ch.chapter).toLowerCase().replace(/chapter|ch/gi, '').trim();
                    let isChapterMatch = (safeTargetCh === safeMasterCh);

                    if (isSubjectMatch && isChapterMatch) {
                        matchedCh = ch;
                    }
                });
            }
            return matchedCh;
        };
        // ========================================================================================
        // ========================================================================================
        // 🔄 NAYA: UNIVERSAL SORTING ENGINE (NEWEST TO OLDEST)
        // Ye ek line pure webpage (Timeline, Subject pane, Chapter modal) ke delays ko hamesha Newest first rakhegi
        delayData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        // Calculate Totals & Perfect Absents Count
        let totalDays = 0;
        let totalAbsents = 0;
        const subjectTotals = {};
        const groupedByDate = {};
        const absentDatesSet = new Set(); // NAYA: Duplicate absents rokne ke liye

        delayData.forEach(entry => {
            entry.subject = window.resolveSubject(entry.subject).display;
            totalDays += entry.days;
            
            // 🚨 NAYA FIX: Absent logic sirf ek date par ek baar count hoga
            if (entry.classHeld !== undefined && String(entry.classHeld).trim().toLowerCase() === 'off') {
                if (!absentDatesSet.has(entry.date)) {
                    totalAbsents += 1; // Ek specific date par absent sirf 1 count hoga
                    absentDatesSet.add(entry.date);
                }
            }

            if (!subjectTotals[entry.subject]) {
                subjectTotals[entry.subject] = 0;
            }
            subjectTotals[entry.subject] += entry.days;

            if (!groupedByDate[entry.date]) {
                groupedByDate[entry.date] = {
                    day: entry.day,
                    entries: []
                };
            }
            groupedByDate[entry.date].entries.push(entry);
        });
// ================= SYLLABUS TRACKING DATA =================
        // syllabusData is loaded from ./chapters-data.js (any entry order supported)

        // Advanced Data Processing for Tags & Info Cards
        const chapterMaster = {}; 
        const tagMap = {}; 
        const groupedSyllabus = {}; // Holds info card data
        const subjectFinishedHistory = {}; // NAYA: Finished chapters ki history ke liye
        
        const monthList = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        
        function parseSyllabusDate(dateStr) {
            const parts = String(dateStr || '').trim().split(/\s+/);
            return new Date(parseInt(parts[2], 10), monthList.indexOf(parts[1]), parseInt(parts[0], 10));
        }

        // Sort chronologically (Oldest -> Newest) so entries added anywhere (top/middle/bottom) pair Started -> Finished accurately
        const syllabusStatusRank = s => (/^(started|ongoing)$/i.test(String(s || '').trim()) ? 0 : /^finished$/i.test(String(s || '').trim()) ? 2 : 1);
        const sortedSyllabusData = (typeof syllabusData !== 'undefined' && Array.isArray(syllabusData) ? [...syllabusData] : []).sort((a, b) => {
            const ta = parseSyllabusDate(a.date).getTime() || 0;
            const tb = parseSyllabusDate(b.date).getTime() || 0;
            return ta !== tb ? ta - tb : syllabusStatusRank(a.status) - syllabusStatusRank(b.status);
        });

        // Step 1: Check which chapter is Finished and which is Ongoing
        sortedSyllabusData.forEach(item => {
            let key = item.shortSub + '|' + item.chapter;
            if(!chapterMaster[key]) {
                chapterMaster[key] = { shortSub: item.shortSub, subject: item.subject, chapter: item.chapter, tags: [], startInfo: null, endInfo: null, isOngoing: true };
            }
            if (Array.isArray(item.tags)) {
                chapterMaster[key].tags = [...new Set([...chapterMaster[key].tags, ...item.tags.map(tag => String(tag || '').trim()).filter(Boolean)])];
            }
            if(item.status === 'Started' || item.status === 'Ongoing') {
                chapterMaster[key].startInfo = item;
            } else if(item.status === 'Finished') {
                chapterMaster[key].endInfo = item;
                chapterMaster[key].isOngoing = false;
            }
        });

        const sysDate = new Date();
        const todayMidnight = new Date(sysDate.getFullYear(), sysDate.getMonth(), sysDate.getDate());

        // Step 2: Generate exact Tags and Data for Info Cards
        Object.values(chapterMaster).forEach(ch => {
            if (!ch.startInfo) return;
            let sDate = parseSyllabusDate(ch.startInfo.date);
            // BUG FIX: Format key exactly like the calendar does (removes leading zero safely)
            let sDateKey = `${sDate.getDate()} ${monthList[sDate.getMonth()]} ${sDate.getFullYear()}`;
            
            if (!ch.isOngoing && ch.endInfo) {
                // === COMPLETELY FINISHED CHAPTERS ===
                let eDate = parseSyllabusDate(ch.endInfo.date);
                let eDateKey = `${eDate.getDate()} ${monthList[eDate.getMonth()]} ${eDate.getFullYear()}`;
                let days = Math.ceil(Math.abs(eDate - sDate) / (1000 * 60 * 60 * 24)) + 1;
                
                // History me add karna
                if(!subjectFinishedHistory[ch.subject]) subjectFinishedHistory[ch.subject] = [];
                subjectFinishedHistory[ch.subject].push(`✔️ ${ch.chapter} (${days} Days)`);

                // Started Date Tag (BLUE)
                if(!tagMap[sDateKey]) tagMap[sDateKey] = [];
                tagMap[sDateKey].push({ ...ch.startInfo, tagType: 'Started' });
                
                if(!groupedSyllabus[sDateKey]) groupedSyllabus[sDateKey] = [];
                groupedSyllabus[sDateKey].push({ 
                    ...ch.startInfo, 
                    status: 'Started',
                    durationText: `Finished on ${ch.endInfo.date} (Duration: ${days} days)`,
                    subject: ch.subject,
                    historyObj: subjectFinishedHistory[ch.subject]
                });

                // Finished Date Tag (GREEN)
                if(!tagMap[eDateKey]) tagMap[eDateKey] = [];
                tagMap[eDateKey].push({ ...ch.endInfo, tagType: 'Finished' });
                
                if(!groupedSyllabus[eDateKey]) groupedSyllabus[eDateKey] = [];
                groupedSyllabus[eDateKey].push({ 
                    ...ch.endInfo, 
                    status: 'Finished',
                    durationText: `Started on ${ch.startInfo.date} (Duration: ${days} days)`,
                    subject: ch.subject,
                    historyObj: subjectFinishedHistory[ch.subject]
                });
                
            } else if (ch.isOngoing && ch.startInfo) {
                // === ONGOING CHAPTERS ===
                let loopDate = new Date(sDate);
                let daysCount = Math.ceil(Math.abs(todayMidnight - sDate) / (1000 * 60 * 60 * 24)) + 1;
                
                if(!subjectFinishedHistory[ch.subject]) subjectFinishedHistory[ch.subject] = [];

                // Start date se lekar aaj tak har date par ONGOING (YELLOW) tag
                while(loopDate <= todayMidnight) {
                    let fDateStr = `${loopDate.getDate()} ${monthList[loopDate.getMonth()]} ${loopDate.getFullYear()}`;
                    
                    if(!tagMap[fDateStr]) tagMap[fDateStr] = [];
                    tagMap[fDateStr].push({ ...ch.startInfo, tagType: 'Ongoing' }); 
                    
                    if(!groupedSyllabus[fDateStr]) groupedSyllabus[fDateStr] = [];
                    
                    // Duplicate bachane ke liye check
                    let exists = groupedSyllabus[fDateStr].find(x => x.chapter === ch.chapter);
                    if(!exists) {
                        groupedSyllabus[fDateStr].push({ 
                            ...ch.startInfo, 
                            status: 'Ongoing', 
                            durationText: `Started on ${ch.startInfo.date} (Running for ${daysCount} days)`,
                            subject: ch.subject,
                            historyObj: subjectFinishedHistory[ch.subject] 
                        });
                    }
                    loopDate.setDate(loopDate.getDate() + 1);
                }
            }
        });
        // ===============================================================
        // Subject Colors for aesthetics
        const subjectColors = {
            'Maths': { border: 'border-orange-400', text: 'text-orange-400', bg: 'bg-orange-400/10', glow: 'rgba(251,146,60,0.6)', solid: '#fb923c' },
            'SST': { border: 'border-brand-secondary', text: 'text-brand-secondary', bg: 'bg-brand-secondary/10', glow: 'rgba(255,0,234,0.6)', solid: '#ff00ea' },
            'English': { border: 'border-blue-400', text: 'text-blue-400', bg: 'bg-blue-400/10', glow: 'rgba(96,165,250,0.6)', solid: '#60a5fa' },
            'Science': { border: 'border-green-400', text: 'text-green-400', bg: 'bg-green-400/10', glow: 'rgba(74,222,128,0.6)', solid: '#4ade80' },
            'Default': { border: 'border-purple-400', text: 'text-purple-400', bg: 'bg-purple-400/10', glow: 'rgba(192,132,252,0.6)', solid: '#c084fc' }
        };

        const getSubjectColor = (subject) => subjectColors[subject] || subjectColors['Default'];

        window.parseTrackerSheetDateTime = function(value, defaultHours = 0, defaultMinutes = 0, defaultSeconds = 0) {
            const raw = String(value ?? '').trim();
            if (!raw) return null;
            let year = 0, month = 0, day = 0;
            let hours = defaultHours, minutes = defaultMinutes, seconds = defaultSeconds;
            let timeSource = '';
            const dmyMatch = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?:[, T]+(.+))?$/);
            const isoMatch = !dmyMatch ? raw.match(/^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})(?:[, T]+(.+))?$/) : null;
            if (dmyMatch) {
                day = parseInt(dmyMatch[1], 10);
                month = parseInt(dmyMatch[2], 10);
                year = parseInt(dmyMatch[3], 10);
                timeSource = String(dmyMatch[4] || '').trim();
            } else if (isoMatch) {
                year = parseInt(isoMatch[1], 10);
                month = parseInt(isoMatch[2], 10);
                day = parseInt(isoMatch[3], 10);
                timeSource = String(isoMatch[4] || '').trim();
            } else {
                const parsed = new Date(raw);
                if (Number.isNaN(parsed.getTime())) return null;
                const dayStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
                return { date: parsed, timestamp: parsed.getTime(), dayStart };
            }
            if (timeSource) {
                const timeMatch = timeSource.match(/(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)?/i);
                if (timeMatch) {
                    hours = parseInt(timeMatch[1], 10);
                    minutes = parseInt(timeMatch[2], 10);
                    seconds = timeMatch[3] !== undefined ? parseInt(timeMatch[3], 10) : 0;
                    if (timeMatch[4]) {
                        const meridiem = timeMatch[4].toUpperCase();
                        hours = meridiem === 'PM' ? (hours % 12) + 12 : (hours % 12);
                    }
                }
            }
            const dateObj = new Date(year, month - 1, day, hours, minutes, seconds);
            if (Number.isNaN(dateObj.getTime())) return null;
            const dayStart = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()).getTime();
            return { date: dateObj, timestamp: dateObj.getTime(), dayStart };
        };

        // FIX: Page hamesha ekdum top se load hoga (Syllabus Tracker heading nahi kategi)
        if (history.scrollRestoration) {
            history.scrollRestoration = 'manual';
        }
        window.scrollTo(0, 0);

        (() => {
            if (window.AppHistory) return;
            let handlingPop = false;
            let baseArmed = false;
            let exitWarnUntil = 0;
            let lastPushAt = 0;
            let lastOverlayId = '';
            const SKIP_AUTO_IDS = new Set(['movie-detail-sheet', 'movie-portal-overlay', 'popup-overlay', 'promotion-lock-screen', 'name-prompt-modal', 'mr-ambient-glow']);

            const isVis = id => {
                const el = document.getElementById(id);
                if (!el || !el.isConnected || el.hidden || el.classList.contains('hidden')) return false;
                if (el.style.display === 'none' || el.style.pointerEvents === 'none' || el.style.opacity === '0') return false;
                if (el.classList.contains('pointer-events-none') || el.classList.contains('invisible')) return false;
                if (el.classList.contains('opacity-0') && !el.classList.contains('opacity-100')) return false;
                return true;
            };
            const curScreen = () => {
                for (const s of ['delays', 'summary', 'calendar']) {
                    if (document.body.classList.contains('app-screen-' + s)) return s;
                }
                return 'home';
            };
            const hasActiveLayer = () => Boolean(
                window.MoviePortal?.hasOpenLayer?.()
                || isVis('pdf-password-dialog') || isVis('pdf-native-modal') || isVis('homework-youtube-player-modal')
                || isVis('hw-media-fullview') || isVis('hw-yt-variant-picker') || isVis('download-modal')
                || isVis('gdocs-modal') || isVis('tracker-location-picker') || isVis('theme-switcher-menu')
                || isVis('student-events-modal') || isVis('history-menu-popup') || isVis('student-history-modal')
                || isVis('chapter-info-popup') || isVis('summary-read-modal') || isVis('date-detail-popup')
                || isVis('analytics-dashboard') || isVis('tracker-homework-notice') || isVis('subject-overview-popup')
                || curScreen() !== 'home'
            );
            const armBaseBuffer = () => {
                if (baseArmed || handlingPop) return;
                baseArmed = true;
                try {
                    if (!window.history.state?.__hbwAppRoot && !window.history.state?.__hbwAppGuard && !window.history.state?.__hbwExitBuf) {
                        window.history.replaceState({ __hbwAppRoot: true }, '', location.href);
                    }
                    if (!window.history.state?.__hbwExitBuf && !window.history.state?.__hbwAppGuard) {
                        window.history.pushState({ __hbwExitBuf: true }, '', location.href);
                    }
                } catch (_) {}
            };
            const pushGuard = tag => {
                if (handlingPop) return;
                armBaseBuffer();
                if (window.history.state?.__hbwAppGuard) return;
                lastPushAt = Date.now();
                try {
                    window.history.pushState({ __hbwAppGuard: true, tag: String(tag || 'layer'), t: lastPushAt }, '', location.href);
                } catch (_) {}
            };
            const syncTopOverlay = topId => {
                const clean = String(topId || '');
                if (clean === lastOverlayId) return;
                const prev = lastOverlayId;
                lastOverlayId = clean;
                if (!clean || handlingPop || SKIP_AUTO_IDS.has(clean)) return;
                if (Date.now() - lastPushAt < 180) return;
                if (!prev || prev !== clean) pushGuard('overlay:' + clean);
            };
            const closeTopmostLayer = () => {
                if (isVis('pdf-password-dialog')) {
                    document.querySelector('#pdf-password-dialog [data-pdf-pwd-cancel], #pdf-password-dialog button[type="button"]')?.click();
                    return true;
                }
                if (isVis('pdf-native-modal') && window.closePdfNativeModal) { window.closePdfNativeModal(); return true; }
                if (isVis('homework-youtube-player-modal')) {
                    document.querySelector('#homework-youtube-player-modal button[aria-label="Close video player"]')?.click();
                    return true;
                }
                if (isVis('hw-media-fullview')) {
                    document.querySelector('#hw-media-fullview [data-fv-close]')?.click();
                    return true;
                }
                if (isVis('hw-yt-variant-picker')) {
                    document.querySelector('#hw-yt-variant-picker [data-close-picker]')?.click();
                    return true;
                }
                if (isVis('tracker-location-picker')) {
                    document.querySelector('#tracker-location-picker [data-tlp-close]')?.click();
                    return true;
                }
                if (isVis('theme-switcher-menu')) {
                    document.querySelector('#theme-switcher-menu [data-tsm-close]')?.click();
                    return true;
                }
                if (isVis('download-modal') && window.closeDownloadModal) { window.closeDownloadModal(); return true; }
                if (isVis('gdocs-modal') && window.closeGDocsModal) { window.closeGDocsModal(); return true; }
                if (window.MoviePortal?.handleBack?.()) return true;
                if (isVis('student-events-modal') && window.closeStudentEvents) { window.closeStudentEvents(); return true; }
                if (isVis('history-menu-popup') && window.closeHistoryMenu) { window.closeHistoryMenu(); return true; }
                if (isVis('student-history-modal')) {
                    document.getElementById('student-history-modal')?.classList.add('hidden');
                    window.SceneActivity?.refresh?.();
                    return true;
                }
                if (isVis('chapter-info-popup') && window.closeChapterInfoPopup) { window.closeChapterInfoPopup(); return true; }
                if (isVis('summary-read-modal') && window.closeSummaryReadPopup) { window.closeSummaryReadPopup(); return true; }
                if (isVis('date-detail-popup')) {
                    document.getElementById('close-popup')?.click();
                    return true;
                }
                if (isVis('analytics-dashboard')) {
                    document.getElementById('close-analytics')?.click();
                    return true;
                }
                if (isVis('tracker-homework-notice') && window.closeHomeworkNotice) { window.closeHomeworkNotice(); return true; }
                if (isVis('subject-overview-popup') && window.closePopup) { window.closePopup(); return true; }
                if (curScreen() !== 'home' && window.setIndexAppScreen) {
                    window.setIndexAppScreen('home');
                    return true;
                }
                return false;
            };

            const onFirstGesture = () => {
                if (!baseArmed || Date.now() > exitWarnUntil) armBaseBuffer();
            };
            document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
            document.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });

            window.addEventListener('popstate', (event) => {
                handlingPop = true;
                try {
                    const didClose = closeTopmostLayer();
                    if (didClose) {
                        if (hasActiveLayer() && !window.history.state?.__hbwAppGuard) {
                            window.history.pushState({ __hbwAppGuard: true, tag: 'rearm' }, '', location.href);
                        }
                        return;
                    }
                    const nowMs = Date.now();
                    if (nowMs <= exitWarnUntil) {
                        if (event.state?.__hbwExitBuf) {
                            try { window.history.go(-2); } catch (_) {}
                        }
                        return;
                    }
                    if (event.state?.__hbwAppRoot || event.state?.__hbwExitBuf) {
                        exitWarnUntil = nowMs + 2200;
                        baseArmed = false;
                        window.showAppActionToast?.('Press back again to exit', false);
                    }
                } finally {
                    window.setTimeout(() => { handlingPop = false; }, 0);
                }
            });

            window.AppHistory = {
                push: pushGuard,
                syncTopOverlay,
                isHandlingPop: () => handlingPop,
                hasActiveLayer,
                closeTop: closeTopmostLayer
            };
        })();

        // YAHI LINE MISSING THI JISKI WAJAH SE PURA PAGE CRASH HO RAHA THA
        document.addEventListener('DOMContentLoaded', () => {
            
            // Only looping visual effects are paused off screen; data tracking timers continue independently.
            // Future popups can opt in with data-ui-overlay; dialog and full-screen overlay roots are detected too.
            const sceneController = (() => {
                const overlaySelector = '[data-ui-overlay], [role="dialog"], dialog[open], .fixed.inset-0, #date-detail-popup';
                const pausedAnimations = new Set();
                const visibleIntervals = new Map();
                const visibleTimeouts = new Map();
                let activeOverlay = null;
                let refreshTimer = 0;

                const isRendered = element => {
                    if (!element || !element.isConnected) return false;
                    for (let node = element; node && node !== document.documentElement; node = node.parentElement) {
                        if (node.hidden || node.classList.contains('hidden')) return false;
                        const style = window.getComputedStyle(node);
                        if (style.display === 'none' || style.visibility === 'hidden' || style.contentVisibility === 'hidden') return false;
                    }
                    // SVG paths may be visible even when their own geometric bounds have zero width or height.
                    const isSvgTarget = element.namespaceURI === 'http://www.w3.org/2000/svg';
                    const boundsElement = isSvgTarget && element.ownerSVGElement ? element.ownerSVGElement : element;
                    const rect = boundsElement.getBoundingClientRect();
                    return rect.width > 0 && rect.height > 0;
                };

                const overlayZIndex = element => {
                    const value = Number.parseInt(window.getComputedStyle(element).zIndex, 10);
                    return Number.isFinite(value) ? value : 0;
                };

                const findActiveOverlays = () => Array.from(document.querySelectorAll(overlaySelector))
                    .filter(element => {
                        if (!isRendered(element)) return false;
                        if (element.classList.contains('pointer-events-none') || element.classList.contains('opacity-0') || element.classList.contains('invisible')) return false;
                        const style = window.getComputedStyle(element);
                        // Ignore pointer-events:none from our own .ui-bg-locked class so newly opened modals are never permanently deadlocked.
                        if (!element.classList.contains('ui-bg-locked') && style.pointerEvents === 'none') return false;
                        if (element.style.opacity === '0') return false;
                        return true;
                    })
                    .map(element => ({ element, z: overlayZIndex(element) }))
                    .sort((a, b) => {
                        if (a.element.contains(b.element)) return 1;
                        if (b.element.contains(a.element)) return -1;
                        if (b.z !== a.z) return b.z - a.z;
                        const pos = a.element.compareDocumentPosition(b.element);
                        if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return 1;
                        if (pos & Node.DOCUMENT_POSITION_PRECEDING) return -1;
                        return 0;
                    });

                const baseBgSelectors = '#app-layout, #left-pane, #right-pane, #summary-view, #calendar-view';
                const navBarSafeModals = new Set(['tracker-homework-notice', 'date-detail-popup', 'popup-overlay']);
                const setElementLocked = (el, locked) => {
                    if (!el || !el.isConnected) return;
                    if ('inert' in el && el.inert !== locked) el.inert = locked;
                    el.classList.toggle('ui-bg-locked', locked);
                };
                const syncNoticeBottomBarLock = (navOnly) => {
                    document.body.classList.toggle('tracker-notice-nav-only', Boolean(navOnly));
                    const navEl = document.getElementById('module-shortcuts');
                    if (!navEl) return;
                    navEl.querySelectorAll('input[name="app-screen-nav"]').forEach(inp => {
                        inp.disabled = Boolean(navOnly);
                        if ('inert' in inp) inp.inert = Boolean(navOnly);
                    });
                    navEl.querySelectorAll('label.label[data-app-screen]').forEach(lbl => {
                        if ('inert' in lbl) lbl.inert = Boolean(navOnly);
                        if (navOnly) lbl.setAttribute('aria-disabled', 'true');
                        else lbl.removeAttribute('aria-disabled');
                    });
                };
                window.syncNoticeBottomBarLock = syncNoticeBottomBarLock;
                const syncModalOverlayLocks = (overlays) => {
                    const top = overlays.length ? overlays[0] : null;
                    const hasModal = Boolean(top);
                    const noticeNavOnly = Boolean(top && top.element.id === 'tracker-homework-notice');
                    syncNoticeBottomBarLock(noticeNavOnly);
                    document.documentElement.classList.toggle('ui-modal-open', hasModal);
                    document.body.classList.toggle('ui-modal-open', hasModal);
                    if (!hasModal) window.ensureLiveClockTicker?.();
                    if (typeof window.syncWeatherVideoCutout === 'function') requestAnimationFrame(window.syncWeatherVideoCutout);
                    document.querySelectorAll(baseBgSelectors).forEach(el => setElementLocked(el, hasModal));
                    const navEl = document.getElementById('module-shortcuts');
                    if (navEl) {
                        const allowNav = !hasModal || navBarSafeModals.has(top.element.id);
                        setElementLocked(navEl, !allowNav);
                        // Safe calendar/notice sheets keep the bottom navigation above
                        // their backdrop; during notices only the Day/Night toggle stays active.
                        navEl.style.zIndex = hasModal && allowNav ? '10001' : '';
                    }
                    window.SharedJumpTop?.schedule?.();
                    const topEl = top ? top.element : null;
                    document.querySelectorAll(overlaySelector).forEach(el => {
                        if (!el.isConnected) return;
                        if (!hasModal) {
                            setElementLocked(el, false);
                            return;
                        }
                        const keepInteractive = el === topEl || el.contains(topEl) || (topEl && el.id === 'popup-overlay' && topEl.id === 'date-detail-popup');
                        setElementLocked(el, !keepInteractive);
                    });
                    window.AppHistory?.syncTopOverlay?.(topEl ? topEl.id : '');
                };
                const isBlockedTarget = element => {
                    if (!(element instanceof Element)) return false;
                    return Boolean(element.closest('[inert], .ui-bg-locked'));
                };

                const getOwnerElement = owner => typeof owner === 'function' ? owner() : owner;

                const isForeground = element => {
                    if (!element || !element.isConnected) return false;
                    if (document.hidden || !isRendered(element)) return false;
                    if (activeOverlay) {
                        if (activeOverlay.element === element || activeOverlay.element.contains(element)) return true;
                        if ((activeOverlay.element.id === 'tracker-homework-notice' || activeOverlay.element.id === 'date-detail-popup' || activeOverlay.element.id === 'popup-overlay') && element.closest('#module-shortcuts')) return true;
                        return false;
                    }
                    const rect = element.getBoundingClientRect();
                    const margin = 8;
                    return rect.bottom >= -margin && rect.right >= -margin && rect.top <= window.innerHeight + margin && rect.left <= window.innerWidth + margin;
                };

                const syncVisibleIntervals = () => {
                    visibleIntervals.forEach((record, token) => {
                        const owner = getOwnerElement(record.owner);
                        if (owner && !owner.isConnected) {
                            if (record.timer !== null) window.clearInterval(record.timer);
                            visibleIntervals.delete(token);
                            return;
                        }
                        const shouldRun = isForeground(owner);
                        if (shouldRun && record.timer === null) record.timer = window.setInterval(record.callback, record.delay);
                        else if (!shouldRun && record.timer !== null) { window.clearInterval(record.timer); record.timer = null; }
                    });
                };

                const syncVisibleTimeouts = () => {
                    visibleTimeouts.forEach((record, token) => {
                        const owner = getOwnerElement(record.owner);
                        if (owner && !owner.isConnected) {
                            if (record.timer !== null) window.clearTimeout(record.timer);
                            visibleTimeouts.delete(token);
                            return;
                        }
                        const shouldRun = isForeground(owner);
                        if (shouldRun && record.timer === null) {
                            record.deadline = Date.now() + record.remaining;
                            record.timer = window.setTimeout(() => {
                                record.timer = null;
                                if (!visibleTimeouts.has(token)) return;
                                if (isForeground(getOwnerElement(record.owner))) {
                                    visibleTimeouts.delete(token);
                                    record.callback();
                                } else {
                                    record.remaining = 0;
                                    scheduleRefresh();
                                }
                            }, Math.max(0, record.remaining));
                        } else if (!shouldRun && record.timer !== null) {
                            window.clearTimeout(record.timer);
                            record.remaining = Math.max(0, record.deadline - Date.now());
                            record.timer = null;
                        }
                    });
                };

                let refreshRaf = 0;
                const refresh = () => {
                    refreshTimer = 0;
                    refreshRaf = 0;
                    const overlays = findActiveOverlays();
                    activeOverlay = overlays.length ? overlays[0] : null;
                    syncModalOverlayLocks(overlays);
                    const animations = typeof document.getAnimations === 'function' ? document.getAnimations() : [];
                    const liveAnimations = new Set(animations);
                    animations.forEach(animation => {
                        const target = animation.effect && animation.effect.target;
                        if (!target || !target.isConnected) return;
                        if (target.closest('.theme-switch')) return;
                        const timing = animation.effect && animation.effect.getTiming ? animation.effect.getTiming() : null;
                        const loopsContinuously = Boolean(timing && timing.iterations === Infinity);
                        if (!loopsContinuously) {
                            if (pausedAnimations.delete(animation) && animation.playState === 'paused') { try { animation.play(); } catch (_) { } }
                            return; // One-shot transitions drive reveals, popups, and close/reopen states.
                        }
                        if (isForeground(target)) {
                            if (pausedAnimations.delete(animation) && animation.playState === 'paused') { try { animation.play(); } catch (_) { } }
                        } else if (animation.playState === 'running') {
                            pausedAnimations.add(animation);
                            try { animation.pause(); } catch (_) { pausedAnimations.delete(animation); }
                        }
                    });
                    pausedAnimations.forEach(animation => {
                        if (!liveAnimations.has(animation) || animation.playState === 'finished' || animation.playState === 'idle') pausedAnimations.delete(animation);
                    });
                    syncVisibleIntervals();
                    syncVisibleTimeouts();
                    window.syncDaySwitchBirds?.(!document.hidden && document.documentElement.classList.contains('day-theme-active'));
                    window.syncDelayAbsentFlipTicker?.();
                };

                const scheduleRefresh = () => {
                    if (refreshTimer || document.hidden) return;
                    refreshTimer = window.setTimeout(() => {
                        if (!refreshRaf) refreshRaf = requestAnimationFrame(refresh);
                    }, 90);
                };
                const setVisibleInterval = (owner, callback, delay) => {
                    const token = {};
                    visibleIntervals.set(token, { owner, callback, delay, timer: null });
                    scheduleRefresh();
                    return token;
                };
                const clearVisibleInterval = token => {
                    const record = visibleIntervals.get(token);
                    if (!record) return;
                    if (record.timer !== null) window.clearInterval(record.timer);
                    visibleIntervals.delete(token);
                };
                const setVisibleTimeout = (owner, callback, delay) => {
                    const token = {};
                    visibleTimeouts.set(token, { owner, callback, remaining: Math.max(0, Number(delay) || 0), deadline: 0, timer: null });
                    scheduleRefresh();
                    return token;
                };
                const clearVisibleTimeout = token => {
                    const record = visibleTimeouts.get(token);
                    if (!record) return;
                    if (record.timer !== null) window.clearTimeout(record.timer);
                    visibleTimeouts.delete(token);
                };

                const isNoiseMutation = mutation => {
                    if (mutation.type === 'attributes') {
                        const t = mutation.target;
                        if (!(t instanceof Element)) return true;
                        if (t.classList.contains('timeline-date-segment') || t.classList.contains('tracker-global-overlay')) return true;
                        return false;
                    }
                    const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
                    return nodes.length > 0 && nodes.every(n => n instanceof Element && (n.classList.contains('timeline-date-segment') || n.classList.contains('tracker-global-overlay')));
                };
                const observer = new MutationObserver(mutations => {
                    if (mutations.every(isNoiseMutation)) return;
                    scheduleRefresh();
                });
                observer.observe(document.body, { childList: true });
                ['date-detail-popup', 'popup-overlay', 'student-history-modal', 'gdocs-modal', 'download-modal', 'pdf-native-modal', 'pdf-password-dialog', 'promotion-lock-screen', 'analytics-dashboard']
                    .forEach(id => {
                        const staticOverlay = document.getElementById(id);
                        if (staticOverlay) observer.observe(staticOverlay, { attributes: true, attributeFilter: ['class', 'hidden'] });
                    });
                ['pageshow', 'pagehide', 'focus', 'blur', 'visibilitychange', 'resize'].forEach(eventName => {
                    const target = ['pageshow', 'pagehide', 'focus', 'blur', 'resize'].includes(eventName) ? window : document;
                    target.addEventListener(eventName, scheduleRefresh, { passive: true });
                });
                document.addEventListener('scrollend', scheduleRefresh, { capture: true, passive: true });
                return { refresh, scheduleRefresh, isForeground, isBlockedTarget, hasActiveOverlay: () => Boolean(activeOverlay), getActiveOverlay: () => activeOverlay ? activeOverlay.element : null, setVisibleInterval, clearVisibleInterval, setVisibleTimeout, clearVisibleTimeout };
            })();
            window.SceneActivity = sceneController;
            sceneController.refresh();
            // =======================================================================
            // 1. Update Core UI Values Automatically
            const totalValEl = document.getElementById('total-days-val');
            if (totalValEl) totalValEl.textContent = String(totalDays);
            
            const miniTotalValEl = document.getElementById('mini-total-val');
            if(miniTotalValEl) miniTotalValEl.innerText = totalDays;
            
            const absentValEl = document.getElementById('absent-count-val');
            if (absentValEl) absentValEl.textContent = String(totalAbsents);
// Mini Tracker me Subjects ke badges add karna (Automated Descending Order)
            const miniSubjectsList = document.getElementById('mini-subjects-list');
            miniSubjectsList.innerHTML = '';
            
            // NAYA: Subjects ko unke delays ke hisaab se descending order (sabse zyada pehle) mein sort karna
            const sortedMiniSubjects = Object.keys(subjectTotals).sort((a, b) => subjectTotals[b] - subjectTotals[a]);
            
            sortedMiniSubjects.forEach(subj => {
                const colorObj = getSubjectColor(subj);
                miniSubjectsList.innerHTML += `
                    <span class="px-2 py-0.5 rounded text-[9px] font-bold border ${colorObj.border} ${colorObj.text} bg-black/40 flex items-center gap-1  ">
                        ${subj} <span class="bg-gray-800 text-white px-1.5 rounded-sm ml-0.5">${subjectTotals[subj]}</span>
                    </span>
                `;
            });
            
            // ================= LIVE HOMEWORK SYNC ENGINE =================
            window.parseCSVData = (() => {
                let _lastCsvText = null;
                let _lastCsvRows = null;
                return function(csvText) {
                    const src = String(csvText || '');
                    if (_lastCsvRows && src === _lastCsvText) return _lastCsvRows;
                    const arr = []; let quote = false; let row = 0, col = 0;
                    for (let c = 0; c < src.length; c++) {
                        let cc = src[c], nc = src[c+1];
                        arr[row] = arr[row] || []; arr[row][col] = arr[row][col] || '';
                        if (cc == '"' && quote && nc == '"') { arr[row][col] += cc; ++c; continue; }
                        if (cc == '"') { quote = !quote; continue; }
                        if (cc == ',' && !quote) { ++col; continue; }
                        if (cc == '\r' && nc == '\n' && !quote) { ++row; col = 0; ++c; continue; }
                        if (cc == '\n' && !quote) { ++row; col = 0; continue; }
                        if (cc == '\r' && !quote) { ++row; col = 0; continue; }
                        arr[row][col] += cc;
                    }
                    _lastCsvText = src;
                    _lastCsvRows = arr;
                    return arr;
                };
            })();

	    window.extractDriveId = function(url) {
                if(!url) return null;
                url = String(url).trim().replace(/https\\:\/\//gi, 'https://').replace(/\\+\s*$/, '').trim();
                // Keep notes links separate from downloadable PDF links.
                if(url.includes('docs.google.com/document')) return null;
                let match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
                return match ? match[1] : null;
            };
            window.parseMediaEntry = function(value) {
                const normalize = part => String(part || '').trim().replace(/https\\:\/\//gi, 'https://').replace(/\\+\s*$/, '').replace(/[:;,]+$/, '').trim();
                const raw = String(value || '').trim().replace(/https\\:\/\//gi, 'https://');
                const iframeUrls = [];
                const iframeSrcPattern = /<iframe\b[^>]*\bsrc\s*=\s*"([^"]+)"/gi;
                let iframeMatch;
                while ((iframeMatch = iframeSrcPattern.exec(raw))) iframeUrls.push(iframeMatch[1].trim());
                const sourceText = iframeUrls.length ? iframeUrls.join('\n') : raw;
                const parts = sourceText
                    .split(/\s*(?:,|\r?\n)\s*(?=https?:\/\/)/i)
                    .map(normalize)
                    .filter(Boolean);
                const sources = [];
                for (const p of parts) {
                    const sub = p.match(/^(https?:\/\/.+?)\s*:\s*,\s*(https?:\/\/.+)$/i)
                        || p.match(/^(https?:\/\/.+?),\s*(https?:\/\/.+)$/i);
                    if (sub) {
                        const a = normalize(sub[1]), b = normalize(sub[2]);
                        if (a && !sources.includes(a)) sources.push(a);
                        if (b && !sources.includes(b)) sources.push(b);
                    } else if (/^https?:\/\//i.test(p) && !sources.includes(p)) {
                        sources.push(p);
                    }
                }
                const first = sources[0] || normalize(raw);
                return { mediaUrl: first, sources: sources.length ? sources : (first ? [first] : []) };
            };

            // ================= NAYA: FAIL-PROOF SPY TRACKER ENGINE =================
            window.studySession = { active: false };
            window.homeworkChapterMeta = window.homeworkChapterMeta || [];
            window.cleanTrackerMetadata = function(value, field = '') {
                let text = String(value ?? '').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
                if (field === 'topic') text = text.replace(/^(?:topic|topics)\s*[:：-]\s*/i, '').trim();
                if (field === 'chapterNumber') text = text.replace(/^(?:chapter|ch)\s*/i, '').trim();
                if (field === 'chapterName' && /^(?:chapter|ch)\s*(?:[_-]|n\/?a|none|null)?\s*$/i.test(text)) return '';
                const compact = text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
                if (!compact || ['na','none','null','undefined','unknown','notavailable','notprovided','notentered','notset','notopic','nochapter','topic','chapter'].includes(compact)) return '';
                return text;
            };
            window.parseHomeworkLabel = function(value, defaultLabel, field = '') {
                const raw = String(value ?? '').normalize('NFKC').trim();
                const custom = raw.match(/^([^\r\n:：]*?)\s*(?:[:：]{3}|[:：])\s*,[ \t]*(?:\r?\n)?([\s\S]*)$/);
                if (custom) return { label: custom[1].trim(), value: custom[2].trim(), custom: true };
                let cleaned = raw;
                if (field === 'chapterNumber') cleaned = window.cleanTrackerMetadata(raw, 'chapterNumber');
                if (field === 'topic') cleaned = window.cleanTrackerMetadata(raw, 'topic');
                if (field === 'chapterName') cleaned = window.cleanTrackerMetadata(raw, 'chapterName');
                return { label: defaultLabel, value: cleaned, custom: false };
            };
            window.parseHomeworkFileTypeCell = function(rawLine, { isGDocsSource = false, isDrivePdf = false } = {}) {
                const raw = String(rawLine ?? '').normalize('NFKC').trim();
                const m = raw.match(/^(.*?)\s*[:：]\s*,(.*)$/);
                const defaultName = isDrivePdf ? 'PDF' : (isGDocsSource ? 'Notes' : 'FILE');
                const resolveKind = (hintRaw, allowDefaultWhenBlank) => {
                    const h = String(hintRaw || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
                    if (!h) {
                        if (allowDefaultWhenBlank && isGDocsSource && !isDrivePdf) return { kind: 'gdocs', iconClass: 'fa-solid fa-file-lines', badgeClass: 'is-notes' };
                        return { kind: 'file', iconClass: 'fa-solid fa-file', badgeClass: 'is-file' };
                    }
                    if (/pdf/i.test(h)) return { kind: 'pdf', iconClass: 'fa-solid fa-file-pdf', badgeClass: 'is-pdf' };
                    if (/g\s*docs?|google\s*doc|\bdocs?\b|\bnotes?\b|text|txt|read/i.test(h)) return { kind: 'gdocs', iconClass: 'fa-solid fa-file-lines', badgeClass: 'is-notes' };
                    if (/video|mp4|mkv|mov|webm|avi|m4v|movie|film|\b\d{3,4}p\b/i.test(h)) return { kind: 'video', iconClass: 'fa-solid fa-file-video', badgeClass: 'is-video' };
                    if (/audio|mp3|wav|m4a|aac|ogg|flac|voice|podcast|song/i.test(h)) return { kind: 'audio', iconClass: 'fa-solid fa-file-audio', badgeClass: 'is-audio' };
                    if (/image|img|photo|pic|jpg|jpeg|png|webp|gif|svg|bmp/i.test(h)) return { kind: 'image', iconClass: 'fa-solid fa-file-image', badgeClass: 'is-img' };
                    if (/ppt|pptx|slide|presentation/i.test(h)) return { kind: 'ppt', iconClass: 'fa-solid fa-file-powerpoint', badgeClass: 'is-ppt' };
                    if (/excel|xls|xlsx|sheet|csv/i.test(h)) return { kind: 'sheet', iconClass: 'fa-solid fa-file-excel', badgeClass: 'is-sheet' };
                    if (/zip|rar|7z|tar|gz|archive/i.test(h)) return { kind: 'zip', iconClass: 'fa-solid fa-file-zipper', badgeClass: 'is-zip' };
                    if (/code|html|js|css|json|py|cpp|java/i.test(h)) return { kind: 'code', iconClass: 'fa-solid fa-file-code', badgeClass: 'is-code' };
                    return { kind: 'file', iconClass: 'fa-solid fa-file', badgeClass: 'is-file' };
                };
                if (m) {
                    const btnText = m[1].trim() || defaultName;
                    const media = resolveKind(m[2], true);
                    return { label: btnText, ...media, hasCustomType: true };
                }
                return { label: raw || defaultName, kind: 'file', iconClass: 'fa-solid fa-file', badgeClass: 'is-file', hasCustomType: false };
            };
            window.parseHomeworkSections = function(value, defaultLabel, field = '') {
                const raw = String(value ?? '')
                    .normalize('NFKC')
                    .replace(/[\u200B-\u200D\uFEFF]/g, '')
                    .replace(/\r\n?|\u2028|\u2029/g, '\n')
                    .trim();
                if (!raw) return [];
                const isPlaceholder = text => {
                    const compact = String(text || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
                    return Boolean(compact) && ['na','none','null','undefined','unknown','notavailable','notprovided','notentered','notset','notopic','nochapter','topic','chapter'].includes(compact);
                };
                return raw.split(/\n[^\S\n]*\n+/).map(block => {
                    const trimmed = block.trim();
                    if (!trimmed) return null;
                    const custom = field === 'topic'
                        ? trimmed.match(/^([^\n:：]*?)\s*[:：]{3}\s*,[^\S\n]*\n?([\s\S]*)$/)
                        : trimmed.match(/^([^\n:：]*?)\s*(?:[:：]{3}|[:：])\s*,[^\S\n]*\n?([\s\S]*)$/);
                    let label = defaultLabel;
                    let isCustom = false;
                    let body = trimmed;
                    if (custom) {
                        label = custom[1].trim();
                        body = custom[2].trim();
                        isCustom = true;
                    } else {
                        if (isPlaceholder(trimmed)) return null;
                        if (field === 'chapterName' && /^(?:chapter|ch)\s*(?:[_-]|n\/?a|none|null)?\s*$/i.test(trimmed)) return null;
                    }
                    let lines = body.split('\n').map(line => line.trim()).filter(Boolean);
                    if (!isCustom && lines.length) {
                        if (field === 'chapterNumber') lines[0] = lines[0].replace(/^(?:chapter|ch)\s*/i, '').trim();
                        if (field === 'topic') {
                            lines = lines.map(line => {
                                const exMatch = line.match(/^[:：]{2}\s*,\s*(.*)$/);
                                if (exMatch) {
                                    const exBody = exMatch[1].trim();
                                    return exBody ? (/^(?:[❓?]\s*)?figure\s*it\s*out\b/i.test(exBody) ? exBody : `Figure it Out: ${exBody}`) : 'Figure it Out';
                                }
                                const tpMatch = line.match(/^[:：]\s*,\s*(.+)$/);
                                if (tpMatch) return tpMatch[1].trim();
                                return line;
                            });
                            lines[0] = lines[0].replace(/^(?:topic|topics)\s*[:：-]\s*/i, '').trim();
                        }
                        lines = lines.filter(Boolean);
                    }
                    if (!lines.length) return null;
                    return { label, lines, value: lines.join('\n'), custom: isCustom };
                }).filter(Boolean);
            };
            window.parseHomeworkTopicHierarchy = function(value) {
                const raw = String(value ?? '')
                    .normalize('NFKC')
                    .replace(/[\u200B-\u200D\uFEFF]/g, '')
                    .replace(/\r\n?|\u2028|\u2029/g, '\n')
                    .trim();
                const out = { topics: [], exercises: [], looseItems: [], customSections: [] };
                if (!raw) return out;
                const isPlaceholder = text => {
                    const compact = String(text || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
                    return Boolean(compact) && ['na','none','null','undefined','unknown','notavailable','notprovided','notentered','notset','notopic','nochapter','topic','chapter'].includes(compact);
                };
                let activeTopic = null;
                const pushStructuredLine = line => {
                    const exMatch = line.match(/^[:：]{2}\s*,\s*(.*)$/);
                    if (exMatch) {
                        const rawEx = exMatch[1].trim();
                        const detail = rawEx.replace(/^(?:[❓?]\s*)?figure\s*it\s*out\b[\s:–—-]*/i, '').trim();
                        out.exercises.push({ raw: rawEx || 'Figure it Out', detail });
                        return;
                    }
                    const tpMatch = line.match(/^[:：]\s*,\s*(.+)$/);
                    if (tpMatch) {
                        const title = tpMatch[1].trim();
                        if (title && !isPlaceholder(title)) {
                            activeTopic = { title, subtopics: [] };
                            out.topics.push(activeTopic);
                        }
                        return;
                    }
                    const cleanLine = line.replace(/^(?:topic|topics)\s*[:：-]\s*/i, '').trim();
                    if (!cleanLine || isPlaceholder(cleanLine)) return;
                    if (activeTopic) activeTopic.subtopics.push(cleanLine);
                    else out.looseItems.push(cleanLine);
                };
                raw.split(/\n[^\S\n]*\n+/).forEach(block => {
                    const trimmed = block.trim();
                    if (!trimmed) return;
                    const custom = trimmed.match(/^([^\n:：]*?)\s*[:：]{3}\s*,[^\S\n]*\n?([\s\S]*)$/);
                    if (custom) {
                        const label = custom[1].trim();
                        const lines = custom[2].trim().split('\n').map(l => l.trim()).filter(Boolean);
                        if (lines.length) out.customSections.push({ label, lines });
                        return;
                    }
                    trimmed.split('\n').map(l => l.trim()).filter(Boolean).forEach(pushStructuredLine);
                });
                return out;
            };
            window.parseTrackerChapter = function(value) {
                const raw = String(value ?? '').normalize('NFKC').trim();
                const labeled = raw.match(/^(?:chapter|ch)\s*(.*?)\s*[:：–—]\s*(.*?)\s*$/i);
                if (labeled) return {
                    chapterNumber: window.cleanTrackerMetadata(labeled[1], 'chapterNumber'),
                    chapterName: window.cleanTrackerMetadata(labeled[2], 'chapterName')
                };
                const missingNumber = raw.match(/^(?:chapter|ch)\s+[_-]\s+(.+)$/i);
                if (missingNumber) return { chapterNumber: '', chapterName: window.cleanTrackerMetadata(missingNumber[1], 'chapterName') };
                const numberOnly = raw.match(/^(?:chapter|ch)\s+([0-9]+(?:\.[0-9]+)*|[IVXLCDM]+)\s*$/i);
                if (numberOnly) return {
                    chapterNumber: window.cleanTrackerMetadata(numberOnly[1], 'chapterNumber'),
                    chapterName: ''
                };
                const nameOnly = raw.match(/^(?:chapter|ch)\s+(.+)$/i);
                if (nameOnly) return { chapterNumber: '', chapterName: window.cleanTrackerMetadata(nameOnly[1], 'chapterName') };
                return { chapterNumber: '', chapterName: window.cleanTrackerMetadata(raw, 'chapterName') };
            };
            window.getChapterTopicTags = function(subject, chapter) {
                const cleanKey = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
                const subjectKey = cleanKey(subject);
                const resolvedSubjectKey = subjectKey ? cleanKey(window.resolveSubject(subject).key) : '';
                const hasSubjectPart = Boolean(resolvedSubjectKey && subjectKey.startsWith(resolvedSubjectKey) && subjectKey !== resolvedSubjectKey);
                const parsed = window.parseTrackerChapter(chapter);
                const numberKey = cleanKey(parsed.chapterNumber);
                const nameKey = cleanKey(parsed.chapterName);
                const chapterMatches = Object.values(chapterMaster).filter(item => {
                    const itemSubject = cleanKey(item.subject);
                    const itemChapter = window.parseTrackerChapter(item.chapter);
                    const itemNumber = cleanKey(itemChapter.chapterNumber);
                    const itemName = cleanKey(itemChapter.chapterName);
                    const directSubjectMatch = itemSubject && (subjectKey === itemSubject || subjectKey.includes(itemSubject) || itemSubject.includes(subjectKey));
                    const familySubjectMatch = !hasSubjectPart && resolvedSubjectKey && itemSubject.startsWith(resolvedSubjectKey);
                    const sameSubject = !subjectKey || directSubjectMatch || familySubjectMatch;
                    const sameChapter = nameKey
                        ? Boolean(itemName && (nameKey === itemName || nameKey.includes(itemName) || itemName.includes(nameKey)))
                        : Boolean(numberKey && itemNumber && numberKey === itemNumber);
                    return sameSubject && sameChapter;
                });
                if (!chapterMatches.length) return [];
                const tagSets = chapterMatches.map(item => [...new Set((item.tags || []).map(tag => String(tag || '').trim()).filter(Boolean))]);
                const signatures = new Set(tagSets.map(tags => tags.map(cleanKey).sort().join('|')));
                const hasBroadSubjectMatch = !subjectKey || chapterMatches.some(item => cleanKey(item.subject) !== subjectKey);
                if (hasBroadSubjectMatch && signatures.size > 1) return [];
                return [...new Set(tagSets.flat())];
            };
            const chapterTopicTagPalette = {
                    geography: ['#22d3ee','rgba(34,211,238,.25)','rgba(8,145,178,.12)','#0369a1','rgba(14,116,144,.32)','rgba(224,242,254,.92)'],
                    history: ['#fbbf24','rgba(251,191,36,.25)','rgba(180,83,9,.12)','#b45309','rgba(217,119,6,.36)','rgba(254,243,199,.94)'],
                    civics: ['#c4b5fd','rgba(196,181,253,.25)','rgba(109,40,217,.12)','#6d28d9','rgba(124,58,237,.30)','rgba(237,233,254,.92)'],
                    economics: ['#34d399','rgba(52,211,153,.25)','rgba(4,120,87,.12)','#047857','rgba(5,150,105,.32)','rgba(209,250,229,.92)'],
                    'culture & heritage': ['#f472b6','rgba(244,114,182,.25)','rgba(190,24,93,.12)','#be185d','rgba(219,39,119,.30)','rgba(252,231,243,.92)'],
                    physics: ['#60a5fa','rgba(96,165,250,.25)','rgba(37,99,235,.12)','#1d4ed8','rgba(37,99,235,.30)','rgba(219,234,254,.92)'],
                    biology: ['#4ade80','rgba(74,222,128,.25)','rgba(22,101,52,.12)','#15803d','rgba(22,163,74,.32)','rgba(220,252,231,.92)'],
                    chemistry: ['#fb923c','rgba(251,146,60,.25)','rgba(194,65,12,.12)','#c2410c','rgba(234,88,12,.32)','rgba(255,237,213,.92)']
            };
            window.getChapterTopicTagPalette = function(tag) {
                const key = String(tag || '').normalize('NFKC').trim().toLowerCase();
                if (chapterTopicTagPalette[key]) return chapterTopicTagPalette[key];
                let hash = 2166136261;
                for (const character of key) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
                const hue = (hash >>> 0) % 360;
                return [`hsl(${hue},82%,70%)`,`hsla(${hue},82%,70%,.28)`,`hsla(${hue},82%,30%,.16)`,`hsl(${hue},72%,32%)`,`hsla(${hue},68%,46%,.34)`,`hsla(${hue},82%,93%,.94)`];
            };
            window.renderChapterTopicTags = function(subject, chapter, compact = false, inline = false) {
                const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
                const tags = window.getChapterTopicTags(subject, chapter);
                if (!tags.length) return '';
                const chips = tags.map(tag => {
                    const [color,border,bg,dayColor,dayBorder,dayBg] = window.getChapterTopicTagPalette(tag);
                    return `<span class="chapter-topic-tag" style="--tag-color:${color};--tag-border:${border};--tag-bg:${bg};--tag-color-day:${dayColor};--tag-border-day:${dayBorder};--tag-bg-day:${dayBg}">${escape(tag)}</span>`;
                }).join('');
                return `<div class="chapter-topic-tags${compact ? ' chapter-topic-tags--compact' : ''}${inline ? ' chapter-topic-tags--inline' : ''}" aria-label="Chapter tags">${chips}</div>`;
            };
            window.startNativeTrackerInfoFlip = function(modal) {
                const stage = modal?.querySelector('.native-tracker-info-flip');
                const slides = Array.from(stage?.querySelectorAll('.native-tracker-info-slide') || []);
                if (slides.length < 2 || !window.SceneActivity) return;
                let index = 0;
                window.SceneActivity.setVisibleInterval(stage, () => {
                    slides[index]?.classList.remove('is-active');
                    index = (index + 1) % slides.length;
                    slides[index]?.classList.add('is-active');
                }, 2800);
            };
            window.formatTrackerChapter = function(value) {
                const raw = String(value ?? '').normalize('NFKC').trim();
                if (!raw) return '';
                if (/^(?:chapter|ch)\b/i.test(raw)) {
                    const parsed = window.parseTrackerChapter(raw);
                    return parsed.chapterNumber && parsed.chapterName ? `Chapter ${parsed.chapterNumber}: ${parsed.chapterName}` : parsed.chapterNumber ? `Chapter ${parsed.chapterNumber}` : parsed.chapterName;
                }
                return window.cleanTrackerMetadata(raw, 'chapterName');
            };
            window.cleanDistinctTrackerTopic = function(topic, chapterName) {
                const cleanTopic = window.cleanTrackerMetadata(topic, 'topic');
                const cleanName = window.cleanTrackerMetadata(chapterName, 'chapterName');
                const key = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
                return cleanTopic && cleanName && key(cleanTopic) === key(cleanName) ? '' : cleanTopic;
            };
            window.lookupHomeworkChapterMeta = function(subject, chapter) {
                const clean = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s_-]/g, '');
                const subjectKey = clean(subject);
                const parsed = window.parseTrackerChapter(chapter);
                const number = clean(parsed.chapterNumber);
                const chapterName = parsed.chapterName;
                const matched = window.homeworkChapterMeta.find(meta => {
                    const sameSubject = meta.subjectKey === subjectKey || meta.subjectKey.includes(subjectKey) || subjectKey.includes(meta.subjectKey);
                    const sameNumber = number && meta.chapterKey && meta.chapterKey === number;
                    const sameName = chapterName && meta.chapterName && clean(meta.chapterName) === clean(chapterName);
                    return sameSubject && (sameNumber || sameName);
                });
                return matched ? {
                    ...matched,
                    chapterNumber: window.cleanTrackerMetadata(matched.chapterNumber, 'chapterNumber'),
                    chapterName: window.cleanTrackerMetadata(matched.chapterName, 'chapterName'),
                    topic: window.cleanDistinctTrackerTopic(matched.topic, matched.chapterName)
                } : { chapterNumber: parsed.chapterNumber, chapterName, topic: '' };
            };

            window.activityId = function() { return (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2)).replace(/-/g, ''); };
window.cancelPendingStudySessionStart = function() { window._studySessionStartToken = window.activityId(); };
window.startSpyTracker = async function(subj, chap, requestToken) {
    const startToken = requestToken || window.activityId();
    window._studySessionStartToken = startToken;
    if (window.studySession && window.studySession.active) await window.stopSpyTracker();
    if (window._studySessionStartToken !== startToken) return false;
    if (!window.studentName || window.studentName === 'Admin' || window.isAdmin) { window.studySession = { active: false }; return true; }
    const now = Date.now();
    const notesMeta = window.lookupHomeworkChapterMeta ? window.lookupHomeworkChapterMeta(subj, chap) : {};
    const pendingSubjectMatch = window._pendingHomeworkButton && (window.historyNameKey(window._pendingHomeworkButton.subject) === window.historyNameKey(subj) || Boolean(window.hwSubjectMatches?.(window._pendingHomeworkButton.subject, subj)));
    const pendingButton = pendingSubjectMatch && now - window._pendingHomeworkButton.timestamp < 30000 ? window._pendingHomeworkButton : null;
    const resolvedChapterNumber = pendingButton?.chapterNumber || notesMeta.chapterNumber || '';
    const resolvedChapterName = pendingButton?.chapterName || window.cleanTrackerMetadata(chap, 'chapterName') || notesMeta.chapterName || '';
    const resolvedTopic = pendingButton ? window.cleanDistinctTrackerTopic(pendingButton.topic, resolvedChapterName) : (notesMeta.topic || '');
    const record = { id: window.activityId(), kind: 'notes_session', student: window.studentName, subject: window.cleanTrackerMetadata(subj), chapterNumber: resolvedChapterNumber, chapterName: resolvedChapterName, pageNumber: pendingButton?.pageNumber || '', topic: resolvedTopic, buttonName: pendingButton?.buttonName || 'Notes', buttonSource: pendingButton?.buttonSource || 'GDocs_Link', fileSize: pendingButton?.fileSize || '', timestamp: now, updatedAt: now, startedAt: now, lastSeenAt: now, endedAt: null, duration: 0 };
    window._pendingHomeworkButton = null;
    const saved = await window.recordActivity?.(record, { requireCloud: true });
    if (!saved) {
        if (window._studySessionStartToken === startToken) window.studySession = { active: false };
        return false;
    }
    if (window._studySessionStartToken !== startToken) {
        const endedAt = Date.now();
        Object.assign(record, { updatedAt: endedAt, lastSeenAt: endedAt, endedAt, duration: Math.max(0, endedAt - record.startedAt) });
        await window.recordActivity?.(record, { requireCloud: true, keepalive: true });
        try {
            const pending = JSON.parse(sessionStorage.getItem('tracker_active_notes_session') || 'null');
            if (pending?.id === record.id) sessionStorage.removeItem('tracker_active_notes_session');
        } catch {}
        return false;
    }
    window.studySession = { active: true, activity: record };
    try { sessionStorage.setItem('tracker_active_notes_session', JSON.stringify(record)); } catch {}
    window.studySession.timer = setInterval(function() {
        const active = window.studySession;
        if (!active || !active.active) return;
        const tick = Date.now();
        Object.assign(active.activity, { updatedAt: tick, lastSeenAt: tick, duration: tick - active.activity.startedAt });
        try { sessionStorage.setItem('tracker_active_notes_session', JSON.stringify(active.activity)); } catch {}
        window.recordActivity?.(active.activity);
    }, 30000);
    return record.id;
};
window.stopSpyTracker = function(isBeacon) {
    const session = window.studySession;
    if (!session || !session.active) return;
    const endedAt = Date.now();
    clearInterval(session.timer);
    session.active = false;
    Object.assign(session.activity, { updatedAt: endedAt, lastSeenAt: endedAt, endedAt: endedAt, duration: endedAt - session.activity.startedAt });
    try { sessionStorage.removeItem('tracker_active_notes_session'); } catch {}
    return window.recordActivity && window.recordActivity(session.activity, { requireCloud: true, keepalive: Boolean(isBeacon) });
};
window.addEventListener('pagehide', () => {
    window.cancelPendingStudySessionStart?.();
    if (window.studySession?.active) window.stopSpyTracker(true);
});
document.addEventListener('visibilitychange', function() { window.SceneActivity && window.SceneActivity.scheduleRefresh(); });

window.readerHaptic = function(type = 'tap') {
    try {
        if (!navigator.vibrate) return;
        const patterns = { tap: 10, reached: [14, 26, 24], limit: [8, 18, 8, 18, 8] };
        navigator.vibrate(patterns[type] || patterns.tap);
    } catch (_) {}
};
window.readerLimitHaptic = function() { window.readerHaptic('limit'); };
window.bindPressHoldControl = function(button, action) {
    if (!button || button.dataset.pressHoldBound === 'true') return;
    button.dataset.pressHoldBound = 'true';
    button.dataset.haptic = 'off';
    button.style.webkitUserSelect = 'none';
    button.style.userSelect = 'none';
    button.style.webkitTouchCallout = 'none';
    button.style.touchAction = 'none';
    button.addEventListener('touchstart', event => { event.preventDefault(); }, { passive: false });
    button.addEventListener('selectstart', event => { event.preventDefault(); });
    button.addEventListener('dragstart', event => { event.preventDefault(); });
    let startTimer = 0, repeatTimer = 0, staleClickTimer = 0;
    let pointerHeld = false, suppressPointerClick = false, limitBuzzed = false;
    const run = () => {
        const result = action();
        if (result === false || result === 'limit') {
            if (!limitBuzzed) { window.readerHaptic('limit'); limitBuzzed = true; }
        } else if (result === 'reached') {
            window.readerHaptic('reached');
            limitBuzzed = true;
        } else {
            window.readerHaptic('tap');
            limitBuzzed = false;
        }
    };
    const stop = () => { pointerHeld = false; clearTimeout(startTimer); clearInterval(repeatTimer); startTimer = repeatTimer = 0; };
    button.addEventListener('pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault(); pointerHeld = true; suppressPointerClick = true; limitBuzzed = false;
        clearTimeout(staleClickTimer); try { button.setPointerCapture(event.pointerId); } catch (_) {}
        run(); startTimer = setTimeout(() => { if (pointerHeld) repeatTimer = setInterval(run, 105); }, 360);
        staleClickTimer = setTimeout(() => { suppressPointerClick = false; }, 900);
    });
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointercancel', () => { stop(); suppressPointerClick = false; });
    button.addEventListener('lostpointercapture', stop);
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('click', event => {
        if (suppressPointerClick && event.detail > 0) { event.preventDefault(); suppressPointerClick = false; return; }
        limitBuzzed = false; run();
    });
};
window.updateNativeChapterTitleMarquee = function(modal, prefix) {
    const viewport = modal?.querySelector('#' + prefix + '-chapter-title-viewport');
    const track = modal?.querySelector('#' + prefix + '-chapter-title-track');
    const titleText = modal?.querySelector('#' + prefix + '-chapter-title');
    const duplicate = modal?.querySelector('#' + prefix + '-chapter-title-copy');
    if (!viewport || !track || !titleText || !duplicate) return;
    track.classList.remove('pdf-title-overflow');
    duplicate.classList.add('hidden');
    track.style.removeProperty('--pdf-title-distance');
    track.style.removeProperty('--pdf-title-duration');
    const viewportWidth = viewport.getBoundingClientRect().width;
    const titleWidth = titleText.getBoundingClientRect().width || titleText.scrollWidth;
    if (!viewportWidth || titleWidth <= viewportWidth + 2) return;
    const travel = titleWidth + 32;
    duplicate.classList.remove('hidden');
    track.style.setProperty('--pdf-title-distance', '-' + travel + 'px');
    track.style.setProperty('--pdf-title-duration', Math.max(8, travel / 28) + 's');
    track.classList.add('pdf-title-overflow');
};

window.updateNativeReaderHeader = function(modal, prefix, title, subjectName, emptyDelayNeedsChapter = true) {
    const titleHost = modal?.querySelector('[data-reader-header-title]');
    const metaHost = modal?.querySelector('[data-reader-header-meta]');
    const infoHost = modal?.querySelector('[data-reader-header-info]');
    if (!titleHost && !infoHost) return;
    const cleanSubj = String(subjectName || '').split(' ')[0];
    modal.style?.setProperty('--reader-accent', getSubjectColor(cleanSubj).solid);
    const safeTitleStr = String(title || '');
    const chParts = safeTitleStr.split(':');
    const chNumStr = chParts[0].trim().replace(/^Ch(?:apter)?\s*/i, 'CH ') || (prefix === 'pdf' ? 'PDF' : 'NOTES');
    const chNameStr = chParts.length > 1 ? chParts.slice(1).join(':').trim() : safeTitleStr;
    const delayInfo = window.getDelaysForChapter ? window.getDelaysForChapter(cleanSubj, safeTitleStr) : null;
    const chapterDelayCount = delayInfo ? delayInfo.totalDays : 0;

    let matchedCh = null;
    if (typeof chapterMaster !== 'undefined' && window.resolveSubject) {
        const queryKey = window.resolveSubject(subjectName).key;
        Object.values(chapterMaster).forEach(ch => {
            if (window.resolveSubject(ch.subject).key === queryKey) {
                const safeTargetCh = safeTitleStr.toLowerCase().replace(/chapter|ch/gi, '').trim();
                const safeMasterCh = String(ch.chapter).toLowerCase().replace(/chapter|ch/gi, '').trim();
                if (safeTargetCh === safeMasterCh) matchedCh = ch;
            }
        });
    }

    let startStr = "STARTED: --/--/--", statusStr = "STATUS: UNKNOWN", statusColor = "text-gray-400", statusBg = "bg-gray-800/50", statusBorder = "border-gray-600/50", statusIcon = "fa-chart-line";
    let endStr = "", isFinished = false;
    if (matchedCh && matchedCh.startInfo) {
        const sDateObj = new Date(matchedCh.startInfo.date);
        const shortDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        startStr = 'STARTED: ' + sDateObj.getDate().toString().padStart(2,'0') + '/' + (sDateObj.getMonth()+1).toString().padStart(2,'0') + '/' + sDateObj.getFullYear().toString().substr(-2) + ' ' + shortDays[sDateObj.getDay()];
        if (matchedCh.isOngoing) {
            const today = new Date(); today.setHours(0,0,0,0);
            const diffDays = Math.ceil(Math.abs(today - sDateObj) / (1000 * 60 * 60 * 24)) + 1;
            statusStr = 'ONGOING: ' + diffDays + ' DAYS'; statusColor = "text-yellow-400"; statusBg = "bg-yellow-500/10"; statusBorder = "border-yellow-500/30"; statusIcon = "fa-spinner fa-spin";
        } else if (matchedCh.endInfo) {
            isFinished = true;
            const eDateObj = new Date(matchedCh.endInfo.date);
            const eDiff = Math.ceil(Math.abs(eDateObj - sDateObj) / (1000 * 60 * 60 * 24)) + 1;
            statusStr = 'RAN FOR: ' + eDiff + ' DAYS';
            statusColor = "text-[#ff00ea]"; statusBg = "bg-[#ff00ea]/10"; statusBorder = "border-[#ff00ea]/30"; statusIcon = "fa-bolt";
            endStr = 'ENDED: ' + eDateObj.getDate().toString().padStart(2,'0') + '/' + (eDateObj.getMonth()+1).toString().padStart(2,'0') + '/' + eDateObj.getFullYear().toString().substr(-2) + ' ' + shortDays[eDateObj.getDay()];
        }
    }

    const chapterAbsentCount = delayInfo && Array.isArray(delayInfo.delayLogs) && window.getDelayHistoryState && window.normalizeTrackerDateKey
        ? new Set(delayInfo.delayLogs.filter(d => window.getDelayHistoryState(d).isAbsent).map(d => window.normalizeTrackerDateKey(d.date))).size
        : 0;
    const showDelay = emptyDelayNeedsChapter ? Boolean(chNumStr || chNameStr) : (safeTitleStr.replace(/CHAPTER\s*:\s*/i, '').trim() !== '');
    let delayTag = "";
    if (showDelay) {
        const delayText = chapterAbsentCount > 0 ? 'DELAY: ' + chapterDelayCount + 'D · ABSENT INCLUDED' : 'DELAY: ' + chapterDelayCount + (chapterDelayCount > 1 ? ' DAYS' : ' DAY');
        delayTag = chapterDelayCount > 0
            ? '<span class="border border-red-500/40 bg-red-500/10 text-red-400 px-2 py-[1.5px] rounded border-b-[2px] text-[6.5px] font-black uppercase flex items-center gap-1   w-fit"><i class="fa-solid fa-triangle-exclamation text-[5.5px] animate-pulse"></i>' + delayText + '</span>'
            : '<span class="border border-green-600/40 bg-green-600/10 text-green-500 px-2 py-[1.5px] rounded border-b-[2px] text-[6.5px] font-black uppercase flex items-center gap-1   w-fit"><i class="fa-solid fa-shield-halved text-[5.5px]"></i>NO DELAYS</span>';
    }
    const absentTag = chapterAbsentCount > 0 ? '<span class="border border-fuchsia-500/45 bg-fuchsia-500/10 text-fuchsia-300 px-2 py-[1.5px] rounded border-b-[2px] text-[6.5px] font-black uppercase flex items-center gap-1   w-fit"><i class="fa-solid fa-user-slash text-[5.5px]"></i>ABSENT: ' + chapterAbsentCount + (chapterAbsentCount > 1 ? ' DAYS' : ' DAY') + '</span>' : '';
    const startTag = '<span class="text-blue-400 bg-blue-500/10 border border-blue-500/30 px-2 py-[1.5px] rounded border-b-[2px] text-[6.5px] font-black uppercase flex items-center gap-1   w-fit"><i class="fa-solid fa-play text-[5.5px]"></i>' + startStr + '</span>';
    const statusTag = '<span class="' + statusColor + ' ' + statusBg + ' ' + statusBorder + ' px-2 py-[1.5px] rounded border-b-[2px] text-[6.5px] font-black uppercase flex items-center gap-1   w-fit"><i class="fa-solid ' + statusIcon + ' text-[5.5px]"></i>' + statusStr + '</span>';
    const endTag = isFinished ? '<span class="text-[#4ade80] bg-[#4ade80]/10 border border-[#4ade80]/30 px-2 py-[1.5px] rounded border-b-[2px] text-[6.5px] font-black uppercase flex items-center gap-1   w-fit"><i class="fa-solid fa-flag-checkered text-[5.5px]"></i>' + endStr + '</span>' : '';

    const activeTags = [startTag, statusTag, delayTag];
    if (absentTag) activeTags.push(absentTag);
    if (isFinished) activeTags.push(endTag);
    const tagHtml = window.renderChapterTopicTags ? window.renderChapterTopicTags(subjectName, safeTitleStr, true) : '';
    const infoSlidesHtml = activeTags.filter(Boolean).map((tag, index) => '<div class="native-tracker-info-slide' + (index === 0 ? ' is-active' : '') + '">' + tag + '</div>').join('');
    let tickerHtml = '<div class="native-tracker-meta">';
    if (infoSlidesHtml) tickerHtml += '<div class="native-tracker-info-flip">' + infoSlidesHtml + '</div>';
    if (tagHtml) tickerHtml += '<div class="native-tracker-topic-row">' + tagHtml + '</div>';
    tickerHtml += '</div>';

    const escTitle = s => String(s || '').replace(/[&<>]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' }[c]));
    const safeNum = escTitle(chNumStr), safeName = escTitle(chNameStr);
    const titleRowInner = '<span class="native-chapter-number shrink-0">' + safeNum + '</span><div id="' + prefix + '-chapter-title-viewport" class="flex-1 min-w-0 overflow-hidden whitespace-nowrap"><div id="' + prefix + '-chapter-title-track" class="pdf-title-track inline-flex w-max items-center gap-8 whitespace-nowrap"><span id="' + prefix + '-chapter-title" class="text-white font-extrabold text-[11px] uppercase tracking-wider leading-tight whitespace-nowrap shrink-0">' + safeName + '</span><span id="' + prefix + '-chapter-title-copy" aria-hidden="true" class="hidden text-white font-extrabold text-[11px] uppercase tracking-wider leading-tight whitespace-nowrap shrink-0">' + safeName + '</span></div></div>';
    if (titleHost && metaHost) {
        titleHost.innerHTML = titleRowInner;
        metaHost.innerHTML = tickerHtml;
    } else if (infoHost) {
        infoHost.innerHTML = '<div class="flex items-center gap-1.5 w-full min-w-0 overflow-hidden">' + titleRowInner + '</div><div class="native-reader-meta-row">' + tickerHtml + '</div>';
    }
    window.startNativeTrackerInfoFlip?.(modal);
    requestAnimationFrame(() => window.updateNativeChapterTitleMarquee?.(modal, prefix));
};

window.adaptNativeNotesThemeContent = function(contentDiv) {
    if (!contentDiv) return;
    const parseRgb = str => {
        if (!str || str === 'transparent' || str === 'none') return null;
        const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
        if (!m) return null;
        const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
        return a <= 0.03 ? null : { r: Math.round(+m[1]), g: Math.round(+m[2]), b: Math.round(+m[3]), a };
    };
    const rgbToHsl = (r, g, b) => {
        r /= 255; g /= 255; b /= 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        let h = 0, s = 0; const l = (max + min) / 2;
        if (d > 0) {
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? ((b - r) / d + 2) : ((r - g) / d + 4);
            h /= 6;
        }
        return [h, s, l];
    };
    const hslCss = (h, s, l, a = 1) => `hsla(${Math.round(h * 360)},${Math.round(s * 100)}%,${Math.round(l * 100)}%,${a})`;
    const lum = c => (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;

    // Pass 1: batch all computed-style reads together before any DOM writes to avoid layout thrashing on low-end CPUs.
    const nodes = [...contentDiv.querySelectorAll('table, td, th, tr, blockquote, pre, code, div, p, span, a, li, h1, h2, h3, h4, h5, h6, font, b, strong, i, em, u, sub, sup')];
    const samples = nodes.map(el => {
        if (el.closest('.table-hint-bar, .n-notes-media-frame, video')) return null;
        const cs = window.getComputedStyle(el);
        return {
            el,
            fg: parseRgb(cs.color),
            bg: parseRgb(cs.backgroundColor),
            bd: el.matches('table, td, th, hr, blockquote, pre') ? parseRgb(cs.borderTopColor || cs.borderLeftColor || cs.borderColor) : null
        };
    });

    // Pass 2: pre-compute per-element CSS vars once so runtime Light/Dark switching is pure CSS (0ms JS work).
    const darkInkElems = new WeakSet();
    for (const item of samples) {
        if (!item) continue;
        const { el, fg, bg, bd } = item;
        let bgLightLum = 1.0, bgDarkLum = 0.08;
        if (bg) {
            const bLum = lum(bg), [h, s] = rgbToHsl(bg.r, bg.g, bg.b);
            let bgLight, bgDark;
            if (bLum > 0.90 && s < 0.14) {
                bgLight = 'transparent';
                bgDark = 'transparent';
            } else if (bLum >= 0.56) {
                bgLight = `rgba(${bg.r},${bg.g},${bg.b},${bg.a})`;
                bgDark = hslCss(h, Math.min(1, Math.max(s, 0.35)), 0.24, Math.max(bg.a, 0.85));
                bgDarkLum = 0.24;
            } else if (bLum >= 0.28) {
                bgLight = `rgba(${bg.r},${bg.g},${bg.b},${bg.a})`;
                bgDark = hslCss(h, s, 0.28, Math.max(bg.a, 0.9));
                bgDarkLum = 0.28;
            } else {
                bgLight = `rgba(${bg.r},${bg.g},${bg.b},${bg.a})`;
                bgDark = `rgba(${bg.r},${bg.g},${bg.b},${bg.a})`;
                bgLightLum = bLum;
                bgDarkLum = bLum;
                darkInkElems.add(el);
            }
            el.setAttribute('data-n-bg', '1');
            el.style.setProperty('--n-bg-light', bgLight);
            el.style.setProperty('--n-bg-dark', bgDark);
        }
        if (fg && el.tagName !== 'A') {
            const fLum = lum(fg), [h, s] = rgbToHsl(fg.r, fg.g, fg.b);
            const hasDarkAncBg = Boolean(el.closest('[data-n-dark-box="1"]')) || darkInkElems.has(el);
            if (bgLightLum < 0.30) el.setAttribute('data-n-dark-box', '1');
            let fgLight = `rgb(${fg.r},${fg.g},${fg.b})`, fgDark = fgLight;
            if (fLum < 0.38) {
                fgLight = fLum < 0.08 && s < 0.08 ? '#0f172a' : `rgb(${fg.r},${fg.g},${fg.b})`;
                fgDark = s < 0.18 ? '#e6edf7' : hslCss(h, Math.min(1, Math.max(s, 0.65)), 0.74, 1);
            } else if (fLum > 0.74) {
                fgDark = `rgb(${fg.r},${fg.g},${fg.b})`;
                if (!hasDarkAncBg && bgLightLum > 0.6) fgLight = s < 0.18 ? '#0f172a' : hslCss(h, Math.min(1, s), 0.36, 1);
            } else {
                if (fLum > 0.56 && !hasDarkAncBg) fgLight = s < 0.2 ? '#334155' : hslCss(h, Math.min(1, s), 0.38, 1);
                if (fLum < 0.54 && bgDarkLum < 0.4) fgDark = s < 0.2 ? '#cbd5e1' : hslCss(h, Math.min(1, Math.max(s, 0.55)), 0.72, 1);
            }
            el.setAttribute('data-n-fg', '1');
            el.style.setProperty('--n-fg-light', fgLight);
            el.style.setProperty('--n-fg-dark', fgDark);
        }
        if (bd) {
            const bdLum = lum(bd);
            el.setAttribute('data-n-bd', '1');
            el.style.setProperty('--n-bd-light', bdLum > 0.85 ? '#cbd5e1' : `rgb(${bd.r},${bd.g},${bd.b})`);
            el.style.setProperty('--n-bd-dark', bdLum < 0.25 ? 'rgba(148,163,184,0.38)' : `rgb(${bd.r},${bd.g},${bd.b})`);
        }
    }

    contentDiv.querySelectorAll('svg').forEach(svg => {
        if (!svg.closest('.table-hint-bar, .n-notes-media-frame') && !svg.querySelector('image, foreignObject')) {
            svg.classList.add('n-svg-adapt');
        }
    });
    const tagImg = img => {
        if (!img || img.closest('.table-hint-bar, .n-notes-media-frame')) return;
        img.classList.add('n-doc-img');
        const src = String(img.getAttribute('src') || '');
        const rectH = img.naturalHeight || parseFloat(img.style.height) || 0;
        const rectW = img.naturalWidth || parseFloat(img.style.width) || 0;
        const inlineEq = /equations|drawings/i.test(src) || (rectH > 0 && rectH <= 64 && rectW > 0 && rectW <= 420);
        if (inlineEq) img.classList.add('n-doc-img--inline');
    };
    contentDiv.querySelectorAll('img').forEach(img => {
        if (img.complete) tagImg(img);
        else { img.classList.add('n-doc-img'); img.addEventListener('load', () => tagImg(img), { once: true }); }
    });
};

// ================= NAYA: PRO NATIVE NOTES READER (NO IFRAME, NO HANG, ZOOM FIXED) =================
window.openGDocsModal = async function(title, size, srcUrl, _unusedDownloadUrl, subjectName) {
                if (window._gdocsCloseTimer) { clearTimeout(window._gdocsCloseTimer); window._gdocsCloseTimer = null; }
                const openRequestId = (window._gdocsOpenRequestId || 0) + 1;
                window._gdocsOpenRequestId = openRequestId;
                const studyRequestToken = window.activityId();
                const requestModal = document.getElementById('gdocs-modal');
                if (requestModal) {
                    requestModal.style.zIndex = "25000";
                    window.updateNativeReaderHeader?.(requestModal, 'note', title, subjectName, true);
                }
                const requestContainer = document.getElementById('gdocs-iframe-container');
                if (requestContainer) requestContainer.innerHTML = window.studyLoaderMarkup('Sending request to Ankit’s Cloud…', window.studyLoaderToneForSubject(subjectName), '', 'absolute inset-0 z-0 bg-[#0a0a0f]');
                requestModal?.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
                window.SceneActivity?.refresh?.();
                const trackingReady = await window.startSpyTracker(subjectName || 'Unknown', title, studyRequestToken);
                if (openRequestId !== window._gdocsOpenRequestId) return;
                if (!trackingReady) {
                    if (requestContainer) requestContainer.innerHTML = window.studyLoaderMarkup('Ankit’s Cloud could not confirm this session. Check your connection and retry.', 'red', '', 'absolute inset-0 z-0 bg-[#0a0a0f]');
                    return;
                }
                let modal = document.getElementById('gdocs-modal');
                let iframeContainer = document.getElementById('gdocs-iframe-container');
                iframeContainer.innerHTML = `
                    <style>
        
                        /* NAYA FIX: Har cheez ko screen ke andar force karna taaki overlap na ho */
                        #native-notes-content * { 
                            max-width: 100% !important; 
                            -webkit-hyphens: none !important; 
                            hyphens: none !important; 
                        }
                        #native-notes-content img, #native-notes-content svg, #native-notes-content canvas { height: auto !important; }
                        
                        #native-notes-content::-webkit-scrollbar { display: none !important; }
                        
                        /* NAYA FIX: GPU Acceleration added for Lag-Free Butter Scrolling */
                        #native-notes-content { 
                            -ms-overflow-style: none !important; 
                            scrollbar-width: none !important; 
                            scroll-behavior: smooth; 
                            transform: translateZ(0); 
                            -webkit-transform: translate3d(0,0,0);
                            will-change: scroll-position, transform; 
                            backface-visibility: hidden;
                        }
                        
                        /* NAYA FIX: Normal words safe rahenge, aur lambe words box ke andar tootenge */
                        #native-notes-content p, #native-notes-content span, #native-notes-content div, #native-notes-content td, #native-notes-content th { 
                            word-break: break-word !important; 
                            overflow-wrap: anywhere !important; 
                            white-space: normal !important;
                        }
                        #native-notes-content a { word-break: break-all !important; }
                    </style>
                    <div id="notes-loader" class="absolute inset-0 z-0 bg-[#0a0a0f] flex items-center justify-center overflow-hidden">${window.studyLoaderMarkup('Loading notes from Ankit’s Cloud…', window.studyLoaderToneForSubject(subjectName))}</div>
                    <!-- NAYA FIX: Removed laggy 'transition: zoom' to completely stop CPU overload -->
                    <div id="native-notes-content" class="w-full h-full relative z-10 overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0a0a0f] p-4 sm:p-6 hidden" style="-webkit-overflow-scrolling:touch;padding-bottom:84px;">
                    </div>
                    
                `;
                
                let currentNoteZoom = 1.0;
                
                // NAYA FIX: 100% Native Font Scaling Engine (No CSS Zoom, No Iframe Breaking)
                const updateAllTableHints = () => {
                    document.querySelectorAll('.table-scroll-box').forEach(box => {
                        box.dispatchEvent(new Event('scroll')); 
                    });
                };

                let applySafeFontScale = () => {
                    let contentDiv = document.getElementById('native-notes-content');
                    if (!contentDiv) return;
                    
                    contentDiv.querySelectorAll('[data-orig-size]').forEach(el => {
                        let origVal = parseFloat(el.getAttribute('data-orig-size'));
                        let unit = el.getAttribute('data-orig-unit');
                        el.style.setProperty('font-size', (origVal * currentNoteZoom) + unit, 'important');
                        
                        if(el.hasAttribute('data-orig-lh')) {
                            let origLh = parseFloat(el.getAttribute('data-orig-lh'));
                            let lhUnit = el.getAttribute('data-orig-lh-unit');
                            el.style.setProperty('line-height', (origLh * currentNoteZoom) + lhUnit, 'important');
                        }
                    });

                    // NAYA: Unlocking X-axis scroll when zoomed deeply for diagonal panning
                    if(currentNoteZoom > 1.2) {
                        contentDiv.style.overflowX = 'auto';
                        contentDiv.style.touchAction = 'pan-x pan-y';
                    } else {
                        contentDiv.style.overflowX = 'hidden';
                        contentDiv.style.touchAction = 'pan-y';
                    }

                    updateAllTableHints();
                };

                const notePlus = document.getElementById('btn-note-plus');
                const noteMinus = document.getElementById('btn-note-minus');
                const noteReset = document.getElementById('btn-note-reset');
                const updateNotesZoomControlState = () => {
                    const atMin = currentNoteZoom <= 0.501, atMax = currentNoteZoom >= 2.499, atDefault = Math.abs(currentNoteZoom - 1.0) < 0.001;
                    noteMinus.classList.toggle('font-control-limit', atMin); notePlus.classList.toggle('font-control-limit', atMax); noteReset.classList.toggle('font-control-limit', atDefault);
                    noteMinus.setAttribute('aria-disabled', String(atMin)); notePlus.setAttribute('aria-disabled', String(atMax)); noteReset.setAttribute('aria-disabled', String(atDefault));
                };
                const applySafeFontScaleWithState = applySafeFontScale;
                applySafeFontScale = () => { applySafeFontScaleWithState(); updateNotesZoomControlState(); };
                updateNotesZoomControlState();
                noteReset.dataset.haptic = 'off';
                window._gdocsZoomActions = {
                    plus: () => {
                        if (currentNoteZoom >= 2.499) return 'limit';
                        currentNoteZoom = Math.min(2.5, Math.round((currentNoteZoom + 0.1) * 10) / 10); applySafeFontScale();
                        return currentNoteZoom >= 2.499 ? 'reached' : 'ok';
                    },
                    minus: () => {
                        if (currentNoteZoom <= 0.501) return 'limit';
                        currentNoteZoom = Math.max(0.5, Math.round((currentNoteZoom - 0.1) * 10) / 10); applySafeFontScale();
                        return currentNoteZoom <= 0.501 ? 'reached' : 'ok';
                    },
                    reset: () => {
                        if (Math.abs(currentNoteZoom - 1.0) < 0.001) { window.readerHaptic('limit'); return; }
                        currentNoteZoom = 1.0; applySafeFontScale(); window.readerHaptic('reached');
                    }
                };
                window.bindPressHoldControl(notePlus, () => window._gdocsZoomActions?.plus?.() || 'limit');
                window.bindPressHoldControl(noteMinus, () => window._gdocsZoomActions?.minus?.() || 'limit');
                if (!noteReset.dataset.gdocsResetBound) {
                    noteReset.dataset.gdocsResetBound = 'true';
                    noteReset.addEventListener('click', () => window._gdocsZoomActions?.reset?.());
                }
                // ================= NAYA: PINCH TO ZOOM FOR G-DOCS =================
                let gdocsPinchDist = null;
                let gdocsStartZoom = 1.0;
                let gdocsContainerEl = document.getElementById('native-notes-content');
                const gdocsAccentColor = window.getSubjectColor?.(String(subjectName || '').split(' ')[0])?.solid || 'var(--reader-accent, #94a3b8)';
                window.SharedJumpTop?.mount({
                    scroller: gdocsContainerEl,
                    host: document.getElementById('gdocs-modal'),
                    color: gdocsAccentColor,
                    bottom: 'calc(16px + env(safe-area-inset-bottom))',
                    threshold: 24
                });
                
                gdocsContainerEl.addEventListener('touchstart', (e) => {
                    if(e.touches.length === 2) {
                        gdocsPinchDist = Math.hypot(e.touches[0].pageX - e.touches[1].pageX, e.touches[0].pageY - e.touches[1].pageY);
                        gdocsStartZoom = currentNoteZoom;
                    }
                }, {passive: true});

                gdocsContainerEl.addEventListener('touchmove', (e) => {
                    if(e.touches.length === 2 && gdocsPinchDist) {
                        let currentDist = Math.hypot(e.touches[0].pageX - e.touches[1].pageX, e.touches[0].pageY - e.touches[1].pageY);
                        let scale = currentDist / gdocsPinchDist;
                        let newZoom = Math.min(Math.max(0.5, gdocsStartZoom * scale), 2.5);
                        
                        if(Math.abs(newZoom - currentNoteZoom) > 0.05) {
                            currentNoteZoom = newZoom;
                            applySafeFontScale();
                        }
                    }
                }, {passive: true});

                gdocsContainerEl.addEventListener('touchend', (e) => {
                    if(e.touches.length < 2) gdocsPinchDist = null;
                });
	
                let workerUrl = `https://ankits-cloud.minaserver8457.workers.dev/?action=fetch_notes&url=${encodeURIComponent(srcUrl)}`;
                
                fetch(workerUrl)
                .then(res => {
                    if (!res.ok) throw new Error('Network error');
                    return res.text();
                })
                .then(htmlData => {
                    if (openRequestId !== window._gdocsOpenRequestId) return;
                    let contentDiv = document.getElementById('native-notes-content');
                    if(contentDiv) {
                        contentDiv.style.opacity = '0';
                        
                        // NAYA FIX: 100% Accurate Font & Style Parser
                        let parser = new DOMParser();
                        let doc = parser.parseFromString(htmlData, 'text/html');
                        
                        // Purane notes ke styles hatao taaki alag-alag chapters mix/overlap na hon
                        document.querySelectorAll('.gdocs-style').forEach(el => el.remove());
                        
                        // Scope Google Docs styles strictly to #native-notes-content so main UI (e.g. subject headers) never shifts
                        const scopeGdocsCssText = cssText => {
                            const scopeSelectors = sel => sel.split(',').map(part => {
                                const trimmed = part.trim();
                                if (!trimmed) return '';
                                if (/^(?:html|body)(?=[\s.:#\[]|$)/i.test(trimmed)) {
                                    return trimmed.replace(/^(?:html|body)+/gi, '#native-notes-content');
                                }
                                if (trimmed.startsWith('#native-notes-content')) return trimmed;
                                return `#native-notes-content ${trimmed}`;
                            }).filter(Boolean).join(', ');
                            let out = '', i = 0, n = cssText.length;
                            const readBlock = start => {
                                let depth = 0, j = start, inStr = '';
                                while (j < n) {
                                    const ch = cssText[j];
                                    if (inStr) {
                                        if (ch === '\\') { j += 2; continue; }
                                        if (ch === inStr) inStr = '';
                                    } else {
                                        if (ch === '"' || ch === "'") inStr = ch;
                                        else if (ch === '{') depth++;
                                        else if (ch === '}') { depth--; if (depth === 0) return j + 1; }
                                    }
                                    j++;
                                }
                                return n;
                            };
                            while (i < n) {
                                while (i < n && /\s/.test(cssText[i])) out += cssText[i++];
                                if (i >= n) break;
                                if (cssText[i] === '/' && cssText[i + 1] === '*') {
                                    const endC = cssText.indexOf('*/', i + 2);
                                    const stop = endC === -1 ? n : endC + 2;
                                    out += cssText.slice(i, stop);
                                    i = stop;
                                    continue;
                                }
                                if (cssText[i] === '@') {
                                    const brace = cssText.indexOf('{', i), semi = cssText.indexOf(';', i);
                                    if (semi !== -1 && (brace === -1 || semi < brace)) {
                                        out += cssText.slice(i, semi + 1);
                                        i = semi + 1;
                                        continue;
                                    }
                                    if (brace === -1) { out += cssText.slice(i); break; }
                                    const atHead = cssText.slice(i, brace);
                                    const blockEnd = readBlock(brace);
                                    if (/^@(?:media|supports|document|layer)\b/i.test(atHead.trim())) {
                                        out += atHead + '{' + scopeGdocsCssText(cssText.slice(brace + 1, blockEnd - 1)) + '}';
                                    } else {
                                        out += cssText.slice(i, blockEnd);
                                    }
                                    i = blockEnd;
                                    continue;
                                }
                                const brace = cssText.indexOf('{', i);
                                if (brace === -1) { out += cssText.slice(i); break; }
                                const sel = cssText.slice(i, brace);
                                const blockEnd = readBlock(brace);
                                out += scopeSelectors(sel) + cssText.slice(brace, blockEnd);
                                i = blockEnd;
                            }
                            return out;
                        };
                        let styles = doc.querySelectorAll('style, link[rel="stylesheet"]');
                        styles.forEach(st => {
                            if (st.tagName === 'STYLE') {
                                const scopedEl = document.createElement('style');
                                scopedEl.className = 'gdocs-style';
                                scopedEl.textContent = scopeGdocsCssText(st.textContent || '');
                                document.head.appendChild(scopedEl);
                            } else {
                                let clone = st.cloneNode(true);
                                clone.classList.add('gdocs-style');
                                document.head.appendChild(clone);
                            }
                        });
                        
                        // Ab sirf body ka content inject hoga (HTML rule ke hisaab se ekdum sahi)
                        contentDiv.innerHTML = doc.body.innerHTML;
                        contentDiv.classList.remove('hidden');

                        // Ab browser native tarike se font check karega
                        setTimeout(() => {
                            document.fonts.ready.then(() => {
                                if (openRequestId !== window._gdocsOpenRequestId || !contentDiv.isConnected) return;
                                // NAYA: Auto-save original font sizes for safe zooming (Without breaking videos)
                                const typographyNodes = contentDiv.querySelectorAll('span, p, a, td, th, li, h1, h2, h3, h4, h5, h6');
                                const metrics = [];
                                typographyNodes.forEach(el => {
                                    const compStyle = window.getComputedStyle(el);
                                    metrics.push({ el, fSize: compStyle.fontSize, lHeight: compStyle.lineHeight });
                                });
                                metrics.forEach(({ el, fSize, lHeight }) => {
                                    if (fSize) {
                                        const val = parseFloat(fSize);
                                        const unit = fSize.replace(/[0-9.]/g, '').trim() || 'px';
                                        el.setAttribute('data-orig-size', val);
                                        el.setAttribute('data-orig-unit', unit);
                                    }
                                    if (lHeight && lHeight !== 'normal') {
                                        const val = parseFloat(lHeight);
                                        if (!isNaN(val)) {
                                            const unit = lHeight.replace(/[0-9.]/g, '').trim() || 'px';
                                            el.setAttribute('data-orig-lh', val);
                                            el.setAttribute('data-orig-lh-unit', unit);
                                        }
                                    }
                                });
                                window.adaptNativeNotesThemeContent?.(contentDiv);
                                const notesLoader = document.getElementById('notes-loader');
                                if (notesLoader) notesLoader.style.display = 'none';
                                contentDiv.style.transition = 'opacity 0.25s ease';
                                contentDiv.style.opacity = '1';
                            });
                        }, 100);

                        let tables = contentDiv.querySelectorAll('table');
                        tables.forEach((tbl, idx) => {
                            let wrapper = document.createElement('div');
                            wrapper.className = 'w-full mb-6 relative bg-transparent flex flex-col';
                            
                            // NAYA: Clean Colors, Removed Data Table text & Added Zoom Isolation Class
                            let hintBar = document.createElement('div');
                            hintBar.className = 'table-hint-bar sticky -top-4 sm:-top-6 z-40 bg-white border border-gray-300 p-2 flex-col gap-1.5   rounded-t-lg w-full transition-all duration-300';
                            hintBar.style.display = 'none'; // Default hidden
                            hintBar.innerHTML = `
                                <div class="flex justify-center items-center px-1">
                                    <span id="hint-text-${idx}" class="text-gray-800 text-[11px] font-extrabold tracking-wide flex items-center gap-2">Swipe to see more <i class="fa-solid fa-arrow-right-long text-blue-600 animate-pulse"></i></span>
                                </div>
                                <div class="w-full h-[2.5px] bg-gray-200 rounded-full overflow-hidden">
                                    <div id="tbl-prog-${idx}" class="h-full bg-blue-500 w-0 transition-all duration-75"></div>
                                </div>
                            `;

                            let scrollBox = document.createElement('div');
                            scrollBox.style.cssText = "scrollbar-width: none; -ms-overflow-style: none;";
                            scrollBox.className = 'table-scroll-box w-full overflow-x-auto overflow-y-hidden pt-1 pb-3 px-1 [&::-webkit-scrollbar]:hidden relative z-10 bg-white/5 border-l border-r border-b border-gray-800/30 rounded-b-lg';
                            
                            tbl.style.setProperty('display', 'table', 'important');
                            tbl.style.setProperty('table-layout', 'fixed', 'important'); 
                            tbl.style.setProperty('width', '100%', 'important'); 
                            tbl.style.setProperty('min-width', 'max(100%, 450px)', 'important'); 
                            
                            let firstRow = tbl.querySelector('tr');
                            if (firstRow) {
                                let cols = firstRow.querySelectorAll('td, th');
                                let totalW = 0;
                                let wArray = [];
                                cols.forEach(col => {
                                    let w = parseFloat(col.style.width) || 100;
                                    totalW += w;
                                    wArray.push(w);
                                });
                                cols.forEach((col, i) => {
                                    let relPercent = (wArray[i] / totalW) * 100;
                                    col.style.setProperty('width', relPercent + '%', 'important');
                                });
                            }

                            let allTds = tbl.querySelectorAll('td, th');
                            allTds.forEach(td => {
                                td.style.setProperty('white-space', 'normal', 'important');
                                td.style.setProperty('height', 'auto', 'important');
                                td.style.setProperty('word-break', 'normal', 'important'); 
                                td.style.setProperty('overflow-wrap', 'break-word', 'important'); 
                            });

                            tbl.parentNode.insertBefore(wrapper, tbl);
                            wrapper.appendChild(hintBar);
                            wrapper.appendChild(scrollBox);
                            scrollBox.appendChild(tbl);

                            const updateHint = () => {
                                let max = scrollBox.scrollWidth - scrollBox.clientWidth;
                                let curr = scrollBox.scrollLeft;
                                let perc = max > 0 ? (curr / max) * 100 : 0;
                                
                                let pb = document.getElementById('tbl-prog-' + idx);
                                if(pb) pb.style.width = perc + '%';

                                let hint = document.getElementById('hint-text-' + idx);
                                
                                // NAYA: Auto Hide/Show Logic
                                if(max <= 2) {
                                    hintBar.style.display = 'none'; // Table fit hai, tab gayab
                                } else {
                                    hintBar.style.display = 'flex'; // Scroll hai, tab show
                                    if(curr <= 5) {
                                        hint.innerHTML = 'Swipe to see more <i class="fa-solid fa-arrow-right-long text-blue-600 animate-pulse text-[12px]"></i>';
                                    } else if(curr >= max - 5) {
                                        hint.innerHTML = '<i class="fa-solid fa-arrow-left-long text-blue-600 animate-pulse text-[12px]"></i> Swipe back';
                                    } else {
                                        hint.innerHTML = '<i class="fa-solid fa-arrow-left-long text-blue-600 text-[12px]"></i> Swipe <i class="fa-solid fa-arrow-right-long text-blue-600 text-[12px]"></i>';
                                    }
                                }
                            };

                            scrollBox.addEventListener('scroll', updateHint);
                            setTimeout(updateHint, 250); 
                        });


			// =========================================================================
                        // THE ULTIMATE 3-ENGINE SYSTEM: ZERO BOUNDARY & PURE BLEND
                        // =========================================================================
                        let allLinks = contentDiv.querySelectorAll('a');
                        let processedLinks = new Set(); 

                        // CSS HACK: Completely invisible boundaries and strict light color scheme
                        let safeMediaCss = "filter: none !important; -webkit-filter: none !important; mix-blend-mode: normal !important; transform: translateZ(0) !important;";

                        allLinks.forEach(link => {
                            let rawUrl = link.href || link.innerText;
                            
                            // 1. Google Redirect Bypass
                            let actualUrl = rawUrl;
                            if (actualUrl.includes('google.com/url')) {
                                try { actualUrl = new URL(actualUrl).searchParams.get('q') || actualUrl; } catch(e){}
                            }
                            
                            // NAYA: Raw link detection
                            let linkText = link.innerText.trim();
                            let isRawLink = linkText.startsWith('http') || linkText === rawUrl;

                            // 2. Duplicate Detection (Raw links hidden, G-Docs color kept)
                            if (processedLinks.has(actualUrl)) {
                                if (link.querySelector('img') || isRawLink) link.style.display = 'none'; 
                                else {
                                    link.style.textDecoration = 'underline';
                                    link.style.textUnderlineOffset = '3px';
                                }
                                return; 
                            }

                            let ytMatch = actualUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
                            let driveMatch = actualUrl.match(/(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
                            
                            let mediaEl = null;

                            // ENGINE 1: IFRAME PLAYER (YouTube & Google Drive)
                            if (ytMatch || driveMatch) {
                                processedLinks.add(actualUrl);
                                mediaEl = document.createElement('div');
                                mediaEl.className = 'n-notes-media-frame relative w-full max-w-[600px] overflow-hidden z-10 mx-auto mt-6 mb-6';
                                mediaEl.style.cssText = `padding-bottom: 56.25%; ${safeMediaCss}`;
                                
                                if (ytMatch) {
                                    // Iframe ke ANDAR direct color inversion blocker aur boundary removal lagaya hai
                                    mediaEl.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}?rel=0" title="YouTube video player" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; ${safeMediaCss}"></iframe>`;
                                } else {
                                    mediaEl.innerHTML = `<iframe src="https://drive.google.com/file/d/${driveMatch[1]}/preview" allowfullscreen style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; ${safeMediaCss}"></iframe>`;
                                }
                            } 
                            // ENGINE 2: DIRECT & HLS VIDEO STREAMS (MP4, WebM, Ogg, M3U8)
                            else if (actualUrl.match(/\.(mp4|webm|ogg|m3u8|m4v|mov)(\?.*)?$/i)) {
                                processedLinks.add(actualUrl);
                                mediaEl = document.createElement('video');
                                mediaEl.src = actualUrl;
                                mediaEl.controls = true;
                                mediaEl.setAttribute('playsinline', '');
                                mediaEl.preload = 'metadata';
                                mediaEl.className = 'n-notes-video w-full max-w-[600px] mt-6 mb-6 mx-auto block';
                                mediaEl.style.cssText = safeMediaCss;
                            }
                            // ENGINE 3: UNIVERSAL IMAGE + "NO-EXTENSION" ADAPTER
                            else {
                                if (!actualUrl.startsWith('https://docs.google.com') && !actualUrl.startsWith('#')) {
                                    processedLinks.add(actualUrl);
                                    mediaEl = document.createElement('img');
                                    
                                    // NAYA FIX: Initially hide karenge aur 0.5s ka smooth fade-in denge
                                    mediaEl.className = 'n-doc-img w-[95%] max-w-[500px] h-auto mt-6 mb-6 mx-auto block opacity-0 transition-opacity duration-500';
                                    mediaEl.style.cssText = safeMediaCss; 
                                    mediaEl.loading = 'lazy';
                                    
                                    // Jaise hi media 100% download hoga, ye function use dikha dega
                                    mediaEl.onload = function() {
                                        this.classList.remove('opacity-0');
                                    };
                                    
                                    mediaEl.src = actualUrl; // URL hamesha onload set hone ke BAAD assign karna chahiye
                                    
                                    mediaEl.onerror = function() {
                                        let vidFallback = document.createElement('video');
                                        vidFallback.src = actualUrl;
                                        vidFallback.controls = true;
                                        vidFallback.setAttribute('playsinline', '');
                                        vidFallback.preload = 'metadata';
                                        vidFallback.className = 'n-notes-video w-full max-w-[600px] mt-6 mb-6 mx-auto block';
                                        vidFallback.style.cssText = safeMediaCss;
                                        
                                        vidFallback.onloadedmetadata = function() {
                                            if (mediaEl.parentNode) mediaEl.parentNode.replaceChild(vidFallback, mediaEl);
                                        };
                                        vidFallback.onerror = function() {
                                            mediaEl.remove();
                                            vidFallback.remove();
                                            processedLinks.delete(actualUrl);
                                        };
                                    };
                                }
                            }

                            // Secure placement
                            if (mediaEl) {
                                if (link.querySelector('img') || isRawLink) link.style.display = 'none';
                                else {
                                    link.style.textDecoration = 'underline';
                                    link.style.textUnderlineOffset = '3px';
                                }

                                let rootBlock = link.closest('p, li, h1, h2, h3, h4') || link.parentNode;
                                if (rootBlock.nextSibling) rootBlock.parentNode.insertBefore(mediaEl, rootBlock.nextSibling);
                                else rootBlock.parentNode.appendChild(mediaEl);
                            }
                        });
                        // =========================================================================

                        // Preserve native layout styles on Google Docs images; theme isolation & matte are handled via .n-doc-img CSS rules.

                    }
                })
                .catch(err => {
                    const notesLoader = document.querySelector('#notes-loader .parachute-loader');
                    const loaderTxt = document.querySelector('#notes-loader .parachute-loader-text');
                    if (notesLoader) { notesLoader.dataset.tone = 'red'; notesLoader.dataset.error = 'true'; }
                    if (loaderTxt) loaderTxt.textContent = 'Could not load notes';
                });
                
                modal.classList.remove('hidden');
                setTimeout(() => modal.classList.remove('opacity-0', 'pointer-events-none'), 50);
            };

            window.closeGDocsModal = function() {
                window._gdocsOpenRequestId = (window._gdocsOpenRequestId || 0) + 1;
                window.cancelPendingStudySessionStart?.();
                let modal = document.getElementById('gdocs-modal');
                
                // NAYA: Spy Tracker Stop & History Save
                if (window.studySession && window.studySession.active) {
                    window.stopSpyTracker();
                }

                modal.classList.add('opacity-0', 'pointer-events-none');
                window.syncWeatherVideoCutout?.();
                window.SceneActivity?.refresh?.();
                if (window._gdocsCloseTimer) clearTimeout(window._gdocsCloseTimer);
                window._gdocsCloseTimer = setTimeout(() => {
                    window._gdocsCloseTimer = null;
                    modal.classList.add('hidden');
                    document.getElementById('gdocs-iframe-container').innerHTML = ''; 
                    document.querySelectorAll('.gdocs-style').forEach(el => el.remove());
                    window.SceneActivity?.refresh?.();
                }, 160);
            };

            // ================= PRO DOWNLOAD MANAGER (ANKIT'S CLOUD) =================
window.openDownloadModal = function(title, size, type, downloadUrl, subjectName, imageLinks = '', sheetMetaJson = '') {
                window.cleanupDownloadYouTubeCarousel();
                const modal = document.getElementById('download-modal');
                const sourceEntry = String(downloadUrl || '').trim();
                const parsedSourceEntry = window.parseMediaEntry(sourceEntry);
                const mediaDownloadUrl = parsedSourceEntry.mediaUrl;
                if (modal._downloadCloseTimer) { clearTimeout(modal._downloadCloseTimer); modal._downloadCloseTimer = null; }
                modal.style.zIndex = '20000';
                const escapeHtml = value => String(value || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                let sheetMeta = null;
                if (sheetMetaJson) { try { sheetMeta = typeof sheetMetaJson === 'string' ? JSON.parse(sheetMetaJson) : sheetMetaJson; } catch (_) {} }
                const trackerMeta = sheetMeta && sheetMeta.trackerMeta ? sheetMeta.trackerMeta : null;
                const youtubeItems = [];
                const dlYtGroups = new Map();
                String(imageLinks || '').split(/\r?\n/).forEach(line => {
                    const rawLine = line.trim();
                    if (!rawLine || /^no[:：]{2}/i.test(rawLine)) return;
                    const text = rawLine;
                    if (!text) return;
                    const markdown = text.match(/\[([^\]]*)\]\((https?:\/\/[^)]+)\)/i);
                    const rawUrlMatch = text.match(/https?:\/\/[^\s<>"')\]]+/i);
                    const rawUrl = markdown ? markdown[2] : (rawUrlMatch ? rawUrlMatch[0] : '');
                    if (!rawUrl) return;
                    let parsed;
                    try { parsed = new URL(rawUrl); } catch (_) { return; }
                    if (!['http:', 'https:'].includes(parsed.protocol)) return;
                    const host = parsed.hostname.toLowerCase();
                    if (!/(^|\.)youtube\.com$/.test(host) && !/(^|\.)youtu\.be$/.test(host)) return;
                    let videoId = parsed.searchParams.get('v') || (host === 'youtu.be'
                        ? parsed.pathname.split('/').filter(Boolean)[0]
                        : (parsed.pathname.match(/\/(?:embed|shorts|live|v)\/([\w-]{11})/i) || [])[1]) || '';
                    if (!/^[\w-]{11}$/.test(videoId)) return;
                    let videoTitle = markdown
                        ? (text.slice(0, markdown.index).trim() || (/^https?:\/\//i.test(markdown[1]) ? '' : markdown[1].trim()))
                        : text.slice(0, text.indexOf(rawUrl)).trim();
                    videoTitle = videoTitle.replace(/\[[^\[]*$/, '').replace(/[\s|:–—-]+$/, '').replace(/^[\s|:–—-]+/, '').trim();
                    const info = window.parseYouTubeVariantTitle(videoTitle);
                    if (info.group) {
                        if (dlYtGroups.has(info.group)) {
                            dlYtGroups.get(info.group).variants.push({ videoId, label: info.variant || info.title });
                        } else {
                            const entry = { videoId, title: info.title, variants: [{ videoId, label: info.variant || info.title }] };
                            dlYtGroups.set(info.group, entry);
                            youtubeItems.push(entry);
                        }
                    } else {
                        youtubeItems.push({ videoId, title: videoTitle, variants: [] });
                    }
                });
                const safeTitle = escapeHtml(title || 'Download file');
                const safeSubject = escapeHtml(subjectName || 'Subject');
                const safeSize = escapeHtml(size || 'Not specified');
                const chSections = sheetMeta ? window.parseHomeworkSections(sheetMeta.chapterRaw, 'Chapter', 'chapterNumber') : [];
                const nameSections = sheetMeta ? window.parseHomeworkSections(sheetMeta.chapterNameRaw, '', 'chapterName') : [];
                const dlTagBadge = sheetMeta && sheetMeta.tagType ? `<span class="inline-flex items-center rounded-lg border border-purple-400/40 bg-purple-500/20 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-purple-200">${escapeHtml(sheetMeta.tagType)}</span>` : '';
                const dlChapterBadges = chSections.map(sec => {
                    const prefix = sec.custom ? (sec.label ? escapeHtml(sec.label) + ' ' : '') : 'Chapter ';
                    return `<span class="inline-flex items-center rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-200">${prefix}${sec.lines.map(escapeHtml).join('<br>')}</span>`;
                }).join('');
                const dlHeadingHtml = nameSections.length
                    ? nameSections.map((sec, idx) => `<div class="${idx > 0 ? 'mt-1.5' : ''}">${sec.label ? `<span class="block text-[9px] font-black uppercase tracking-[0.16em] text-purple-300/90 mb-0.5">${escapeHtml(sec.label)}</span>` : ''}<h2 class="break-words text-[19px] font-semibold leading-snug tracking-tight text-white sm:text-[21px]">${sec.lines.map(escapeHtml).join('<br>')}</h2></div>`).join('')
                    : `<h2 class="break-words text-[19px] font-semibold leading-snug tracking-tight text-white sm:text-[21px]">${safeTitle}</h2>`;
                const youtubeCarousel = youtubeItems.length ? `
                    <section class="download-carousel-section">
                        <div id="dl-youtube-carousel" class="slideshow-box relative overflow-hidden rounded-2xl border border-white/10 bg-black  ">
                            ${youtubeItems.length > 1 ? `<span data-download-yt-count class="absolute right-2 top-2 z-50 rounded-full border border-white/15 bg-black/70 px-2.5 py-1 text-[9px] font-bold tabular-nums text-white">1/${youtubeItems.length}</span>` : ''}
                            ${youtubeItems.map((item, index) => {
                                const poster = `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
                                const first = index === 0;
                                return `<div class="slide-wrapper absolute inset-0 cursor-pointer ${first ? 'is-active-slide' : ''}" data-download-youtube-id="${item.videoId}" data-download-youtube-title="${escapeHtml(item.title || '')}" ${item.variants && item.variants.length > 1 ? `data-download-youtube-variants="${encodeURIComponent(JSON.stringify(item.variants))}"` : ''}>
                                    <div class="slide-blur" aria-hidden="true"></div>
                                    <div class="dl-thumb-loader absolute inset-0 z-20 flex items-center justify-center bg-[#0b1019] pointer-events-none"><span class="w-7 h-7 rounded-full border-2 border-cyan-400/25 border-t-cyan-300 animate-spin"></span></div>
                                    <div class="slide-fg-crop z-10"><img ${first ? `src="${poster}"` : `data-slide-src="${poster}"`} alt="YouTube thumbnail" loading="${first ? 'eager' : 'lazy'}" decoding="async" onload="if(window.onHwSlideImgLoad){window.onHwSlideImgLoad(this);}else{this.classList.remove('opacity-0');this.closest('.slide-wrapper')?.querySelector('.dl-thumb-loader')?.remove();}" onerror="if(window.onHwSlideImgError){window.onHwSlideImgError(this);}else{this.closest('.slide-wrapper')?.querySelector('.dl-thumb-loader')?.remove();}" class="slide-fg-img opacity-0 transition-opacity duration-200"></div>
                                    ${item.title ? `<span class="slide-title absolute left-2 top-2 z-30 max-w-[72%] truncate rounded-lg border border-white/20 bg-black/70 px-2.5 py-1.5 text-[10px] font-extrabold text-white   pointer-events-none">${escapeHtml(item.title)}</span>` : ''}
                                    <button type="button" aria-label="Play ${escapeHtml(item.title || 'YouTube video')}" class="yt-play-button absolute right-2.5 bottom-2.5 z-40 flex items-center gap-1.5 rounded-full border border-white/60 bg-red-600/90 px-3 py-1.5 text-[9.5px] font-black uppercase tracking-wider text-white   active:scale-95"><span class="h-0 w-0 border-y-[4.5px] border-y-transparent border-l-[7px] border-l-white"></span>Play</button>
                                </div>`;
                            }).join('')}
                        </div>
                        ${youtubeItems.length > 1 ? `<div class="download-carousel-nav mt-2 flex items-center justify-center gap-4"><button type="button" data-download-yt-prev aria-label="Previous video" class="h-8 w-8 rounded-full border border-white/10 bg-white/5 text-lg text-slate-200 active:scale-95">‹</button><button type="button" data-download-yt-next aria-label="Next video" class="h-8 w-8 rounded-full border border-white/10 bg-white/5 text-lg text-slate-200 active:scale-95">›</button></div>` : ''}
                    </section>` : '';

                modal.innerHTML = `
                    <div id="dl-pop-box" class="download-popup-card relative max-h-[calc(100vh-16px)] w-full max-w-[430px] overflow-hidden rounded-[24px] border border-slate-700/80 bg-[#0c1119] p-3 text-left   transition-all duration-300 scale-90 sm:p-5">
                        <div class="dl-header mb-3 flex flex-none items-start justify-between gap-3 border-b border-white/10 pb-3">
                            <div class="min-w-0">
                                <p class="text-[9px] font-bold uppercase tracking-[.2em] text-cyan-300">DOWNLOAD CENTER</p>
                                <p class="mt-1 text-[21px] font-bold leading-tight tracking-tight text-white sm:text-[23px]">Ankit's Cloud</p>
                            </div>
                            <button type="button" data-close-download aria-label="Close download details" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-600/70 bg-slate-800/60 text-lg text-slate-300 transition-transform active:scale-90">×</button>
                        </div>
                        <div class="dl-subject mb-1.5 flex flex-wrap items-center gap-1.5 flex-none"><span class="inline-flex max-w-full items-center rounded-lg border border-cyan-400/20 bg-cyan-400/[.08] px-2.5 py-1 text-[10px] font-semibold text-cyan-200">${safeSubject}</span>${dlTagBadge}${dlChapterBadges}</div>
                        ${dlHeadingHtml}
                        ${youtubeCarousel}
                        <div class="dl-file-size mt-3 flex flex-none items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-[#111925] px-3.5 py-2.5">
                            <span class="text-[10px] font-semibold uppercase tracking-[.12em] text-slate-400">File size</span>
                            <span data-dl-size-value class="break-all text-right text-[13px] font-semibold text-slate-100">${safeSize}</span>
                        </div>
                        <div class="dl-container dl-button-area mt-4 flex-none">
                            <label id="btn-confirm-download" class="dl-label" role="button" tabindex="0" aria-label="Download file">
                                <input type="checkbox" class="dl-input" aria-label="Download file">
                                <span class="dl-circle"><svg class="dl-icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 19V5m0 14-4-4m4 4 4-4"/></svg><span class="dl-square"></span></span>
                                <span class="dl-title">Download</span>
                                <span class="dl-title"> 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️</span>
                            </label>
                            <button type="button" id="dl-play-stream-btn" hidden class="dl-stream-btn" aria-label="Play media stream">
                                <span class="dl-stream-ico" aria-hidden="true"><i class="fa-solid fa-play"></i></span>
                                <span class="dl-stream-copy">
                                    <span class="dl-stream-title" data-dl-play-title>Play</span>
                                    <span class="dl-stream-sub" data-dl-play-sub>Stream Ready</span>
                                </span>
                            </button>
                        </div>
                        <p data-download-hint class="dl-download-hint" hidden><span class="dl-hint-mark">!</span><span class="dl-hint-spinner" aria-hidden="true" hidden></span><span data-download-hint-text>✅Download initiated! If not, try clicking the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️ button.☝️</span></p>
                    </div>`;

                const downloadThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-download');
                if (downloadThemeSwitch) {
                    downloadThemeSwitch.style.cssText = '--toggle-size:12px;position:absolute;left:max(12px,env(safe-area-inset-left));bottom:calc(12px + env(safe-area-inset-bottom));z-index:50;display:flex;width:68px;height:40px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                    modal.appendChild(downloadThemeSwitch);
                }
                modal.querySelector('[data-close-download]').onclick = window.closeDownloadModal;
                const downloadButton = modal.querySelector('#btn-confirm-download');
                const downloadToggle = modal.querySelector('.dl-input');
                const downloadHint = modal.querySelector('[data-download-hint]');
                const downloadHintText = modal.querySelector('[data-download-hint-text]');
                const downloadHintMark = modal.querySelector('.dl-hint-mark');
                const downloadHintSpinner = modal.querySelector('.dl-hint-spinner');
                if (modal._downloadAutoV2Timer) clearTimeout(modal._downloadAutoV2Timer);
                modal._downloadAttemptId = (window.crypto?.randomUUID?.() || `dl_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
                modal._downloadV1Failed = false;
                modal._downloadAutoV2Triggered = false;
                modal._downloadAutoV2Pending = false;
                modal._downloadActivityRecorded = false;
                modal._downloadV1Frame = null;
                if (downloadHintSpinner) downloadHintSpinner.hidden = true;
                if (downloadHintMark) downloadHintMark.hidden = false;
                const scheduleAutomaticV2 = () => {
                    if (!modal._downloadV1Failed || modal._downloadAutoV2Triggered || modal._downloadAutoV2Pending || !downloadButton.isConnected || !downloadButton.classList.contains('is-done')) return;
                    modal._downloadAutoV2Pending = true;
                    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 950;
                    modal._downloadAutoV2Timer = setTimeout(() => {
                        modal._downloadAutoV2Timer = null;
                        if (!modal._downloadAutoV2Pending || !modal._downloadV1Failed || !downloadButton.isConnected || modal.classList.contains('hidden') || !downloadButton.classList.contains('is-done') || downloadToggle.disabled) {
                            modal._downloadAutoV2Pending = false;
                            return;
                        }
                        downloadToggle.checked = true;
                        downloadToggle.dispatchEvent(new Event('change', { bubbles: true }));
                    }, delay);
                };
                modal._scheduleAutomaticDownloadV2 = scheduleAutomaticV2;
                if (!window._ankitsCloudDownloadMessageBound) {
                    window.addEventListener('message', event => {
                        if (event.origin !== window._ankitsCloudDownloadOrigin || event.data?.type !== 'ankits-cloud-download-error') return;
                        const openModal = document.getElementById('download-modal');
                        const openButton = openModal?.querySelector('#btn-confirm-download');
                        const openHint = openModal?.querySelector('[data-download-hint]');
                        const openHintText = openModal?.querySelector('[data-download-hint-text]');
                        const sourceFrame = openModal?._downloadV1Frame;
                        if (!openModal || openModal.classList.contains('hidden') || !openButton?.isConnected || !openHintText || !sourceFrame || event.source !== sourceFrame.contentWindow || event.data.version !== 1 || event.data.attemptId !== openModal._downloadAttemptId || openModal._downloadAutoV2Triggered) return;
                        openModal._downloadV1Failed = true;
                        openHintText.textContent = event.data.message || '❌ Download failed! Trying the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️, Please Wait 🫸';
                        if (openHint) openHint.hidden = false;
                        const mark = openModal.querySelector('.dl-hint-mark');
                        const spinner = openModal.querySelector('.dl-hint-spinner');
                        if (mark) mark.hidden = true;
                        if (spinner) spinner.hidden = false;
                        openModal._scheduleAutomaticDownloadV2?.();
                    });
                    window._ankitsCloudDownloadMessageBound = true;
                }
                downloadToggle.addEventListener('change', async () => {
                    if (!downloadToggle.checked) return;
                    const useVersion2 = downloadButton.classList.contains('is-done');
                    const isAutomaticVersion2 = useVersion2 && modal._downloadAutoV2Pending;
                    if (useVersion2) {
                        modal._downloadAutoV2Pending = false;
                        modal._downloadAutoV2Triggered = true;
                        if (modal._downloadAutoV2Timer) clearTimeout(modal._downloadAutoV2Timer);
                        modal._downloadAutoV2Timer = null;
                    } else {
                        modal._downloadV1Failed = false;
                        modal._downloadAutoV2Triggered = false;
                        modal._downloadAutoV2Pending = false;
                        if (modal._downloadAutoV2Timer) clearTimeout(modal._downloadAutoV2Timer);
                        modal._downloadAutoV2Timer = null;
                    }
                    downloadToggle.disabled = true;
                    downloadButton.classList.remove('is-done', 'is-mutating', 'is-v2-loading');
                    if (!isAutomaticVersion2) {
                        downloadHint.hidden = true;
                        if (downloadHintSpinner) downloadHintSpinner.hidden = true;
                        if (downloadHintMark) downloadHintMark.hidden = false;
                        downloadHintText.textContent = '✅Download initiated! If not, try clicking the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️ button.☝️';
                    }
                    if (!window.isAdmin && !isAutomaticVersion2 && !modal._downloadActivityRecorded) {
                        const activity = window.createDownloadActivityRecord?.(trackerMeta);
                        const saved = activity ? await window.recordActivity?.(activity, { requireCloud: true }) : false;
                        if (!saved) {
                            if (downloadButton.isConnected) {
                                downloadToggle.checked = false;
                                downloadToggle.disabled = false;
                                downloadHint.hidden = false;
                                downloadHintText.textContent = 'Could not record the download yet. Check your connection, then try again.';
                            }
                            return;
                        }
                        modal._downloadActivityRecorded = true;
                    }
                    if (!downloadButton.isConnected) return;
                    downloadButton.classList.add(useVersion2 ? 'is-v2-loading' : 'is-mutating');
                    const downloadStarted = window.startProDownload(mediaDownloadUrl, useVersion2);
                    modal._downloadV2StartFailed = useVersion2 && downloadStarted === false;
                    setTimeout(() => {
                        if (!downloadButton.isConnected) return;
                        downloadToggle.checked = false;
                        downloadToggle.disabled = false;
                        downloadButton.classList.remove('is-mutating', 'is-v2-loading');
                        downloadButton.classList.add('is-done');
                        downloadHint.hidden = false;
                        if (useVersion2) {
                            if (downloadHintSpinner) downloadHintSpinner.hidden = true;
                            if (downloadHintMark) downloadHintMark.hidden = false;
                            downloadHintText.textContent = modal._downloadV2StartFailed
                                ? 'Ankit’s Cloud could not show the Download V2 page. Tap Download V2 to retry.'
                                : '✅Download initiated! If not, try clicking the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️ button.☝️';
                        } else if (modal._downloadV1Failed) {
                            downloadHintText.textContent = '❌ Download failed! Trying the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️, Please Wait 🫸';
                            if (downloadHintMark) downloadHintMark.hidden = true;
                            if (downloadHintSpinner) downloadHintSpinner.hidden = false;
                            scheduleAutomaticV2();
                        } else {
                            if (downloadHintSpinner) downloadHintSpinner.hidden = true;
                            if (downloadHintMark) downloadHintMark.hidden = false;
                            downloadHintText.textContent = '✅Download initiated! If not, try clicking the 𝗗𝗢𝗪𝗡𝗟𝗢𝗔𝗗 𝗩𝟮✌️ button.☝️';
                        }
                    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 3900);
                });
                downloadButton.addEventListener('keydown', event => {
                    if ((event.key === 'Enter' || event.key === ' ') && !downloadToggle.disabled) {
                        event.preventDefault();
                        downloadToggle.checked = true;
                        downloadToggle.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
                modal.querySelectorAll('.slide-wrapper[data-download-youtube-id]').forEach(slide => slide.addEventListener('click', event => {
                    const carouselEl = slide.closest('#dl-youtube-carousel');
                    if (carouselEl && carouselEl.dataset.justSwiped) return;
                    event.stopPropagation();
                    const trigger = slide.querySelector('.yt-play-button') || slide;
                    if (slide.dataset.downloadYoutubeVariants) {
                        window.openHomeworkYouTubeVariantPicker(trigger, slide.dataset.downloadYoutubeTitle || '', slide.dataset.downloadYoutubeVariants);
                    } else {
                        window.openHomeworkYouTubePlayer(slide.dataset.downloadYoutubeId, trigger);
                    }
                }));
                window.initDownloadYouTubeCarousel();

                // Smart Streaming Play Button (auto-visible ONLY when video/audio playback is available)
                if (modal._probeAbortController) { try { modal._probeAbortController.abort(); } catch {} modal._probeAbortController = null; }
                const playStreamBtn = modal.querySelector('#dl-play-stream-btn');
                const sourceLinks = window.getSourcePlayerLinks?.({ url: mediaDownloadUrl, sources: parsedSourceEntry.sources }) || [];
                const sourceBtn = document.createElement('button');
                sourceBtn.type = 'button';
                sourceBtn.className = 'dl-stream-btn';
                sourceBtn.textContent = 'Play on source';
                sourceBtn.hidden = !sourceLinks.length;
                sourceBtn.onclick = () => window.openSourcePlayer?.(sourceLinks);
                playStreamBtn?.insertAdjacentElement('afterend', sourceBtn);
                const hasNativeSource = [mediaDownloadUrl, ...(parsedSourceEntry.sources || [])]
                    .some(u => u && window.getMediaLinkKind?.(u) !== 'embed');
                const dlSizeValEl = modal.querySelector('[data-dl-size-value]');
                let streamInfo = {
                    playable: false,
                    mediaKind: sheetMeta?.mediaKind === 'audio' ? 'audio' : (sheetMeta?.mediaKind === 'video' ? 'video' : 'file'),
                    mime: '',
                    filename: '',
                    fileId: '',
                    driveFile: false,
                    workerOrigin: '',
                    directUrl: mediaDownloadUrl || '',
                    fallbackUrls: (Array.isArray(sheetMeta?.mediaSources) && sheetMeta.mediaSources.length) ? sheetMeta.mediaSources : (parsedSourceEntry.sources || []),
                    sizeBytes: null
                };
                try {
                    const u = new URL(mediaDownloadUrl, window.location.href);
                    const pId = (u.pathname.match(/\/(?:file\/)?d\/([^/]+)/) || [])[1] || '';
                    const fid = u.searchParams.get('id') || pId;
                    const isDriveHost = /(?:^|\.)(?:drive\.google\.com|drive\.usercontent\.google\.com|docs\.google\.com)$/i.test(u.hostname);
                    const isWorkerHost = /(?:^|\.)workers\.dev$/i.test(u.hostname);
                    streamInfo.driveFile = Boolean(fid && (isDriveHost || (isWorkerHost && (u.searchParams.has('mode') || u.searchParams.has('subj') || u.searchParams.get('action') === 'download'))));
                    if (streamInfo.driveFile) streamInfo.fileId = fid;
                    if (isWorkerHost && streamInfo.driveFile) streamInfo.workerOrigin = u.origin;
                    if (streamInfo.driveFile && !streamInfo.workerOrigin) streamInfo.workerOrigin = 'https://ankits-cloud.minaserver8457.workers.dev';
                    if (!streamInfo.workerOrigin && /^https:\/\//i.test(streamInfo.directUrl)) streamInfo.workerOrigin = 'https://ankits-cloud.minaserver8457.workers.dev';
                } catch {}
                const mediaHintText = `${type || ''} ${title || ''} ${mediaDownloadUrl || ''}`;
                const looksAudioHint = streamInfo.mediaKind === 'audio' || /\b(?:audio|mp3|m4a|wav|aac|flac|ogg|opus|podcast|voice|song)\b/i.test(mediaHintText);
                const looksVideoHint = streamInfo.mediaKind === 'video' || /\b(?:video|stream|hls|dash|m3u8|mpd|mpegurl|mp4|mkv|webm|mov|m4v|avi|ts|m2ts|flv|3gp|1080p|720p|480p|360p|2160p|4k|uhd|movie|film)\b/i.test(mediaHintText);
                const looksNonMedia = !looksAudioHint && !looksVideoHint && /\b(?:pdf|ppt|pptx|excel|xls|xlsx|csv|zip|rar|7z|apk|exe|image|jpg|png|webp)\b/i.test(String(type || ''));
                const formatProbeBytes = b => {
                    if (!Number.isFinite(b) || b <= 0) return '';
                    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
                    let idx = 0, val = b;
                    while (val >= 1024 && idx < units.length - 1) { val /= 1024; idx++; }
                    return `${val.toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`;
                };
                const refreshPlayStreamButton = () => {
                    if (!playStreamBtn || !playStreamBtn.isConnected) return;
                    playStreamBtn.hidden = !streamInfo.playable || !hasNativeSource;
                    const tEl = playStreamBtn.querySelector('[data-dl-play-title]');
                    const sEl = playStreamBtn.querySelector('[data-dl-play-sub]');
                    const icoEl = playStreamBtn.querySelector('.dl-stream-ico i');
                    if (tEl) tEl.textContent = streamInfo.mediaKind === 'audio' ? 'Listen' : 'Play';
                    if (sEl) sEl.textContent = 'Stream';
                    if (icoEl) icoEl.className = streamInfo.mediaKind === 'audio' ? 'fa-solid fa-headphones' : 'fa-solid fa-play';
                };
                const hasDirectMediaUrl = /^https?:\/\//i.test(streamInfo.directUrl);
                if ((looksVideoHint || looksAudioHint || hasDirectMediaUrl) && (streamInfo.fileId || hasDirectMediaUrl) && !looksNonMedia) {
                    streamInfo.playable = true;
                    streamInfo.mediaKind = looksAudioHint ? 'audio' : 'video';
                    refreshPlayStreamButton();
                }
                if (streamInfo.workerOrigin && streamInfo.driveFile && streamInfo.fileId && !looksNonMedia) {
                    const ac = new AbortController();
                    modal._probeAbortController = ac;
                    fetch(`${streamInfo.workerOrigin}/?action=probe&id=${encodeURIComponent(streamInfo.fileId)}`, { signal: ac.signal })
                        .then(r => r.ok ? r.json() : null)
                        .then(probe => {
                            if (!probe || ac.signal.aborted || !modal.contains(playStreamBtn)) return;
                            if (probe.ok) {
                                streamInfo.playable = Boolean(probe.playable);
                                streamInfo.mediaKind = probe.mediaKind || streamInfo.mediaKind;
                                streamInfo.mime = probe.mime || '';
                                streamInfo.filename = probe.filename || '';
                                streamInfo.sizeBytes = Number(probe.sizeBytes) || null;
                                if (dlSizeValEl && streamInfo.sizeBytes && (!size || /^not specified$/i.test(dlSizeValEl.textContent.trim()))) {
                                    dlSizeValEl.textContent = formatProbeBytes(streamInfo.sizeBytes);
                                }
                                refreshPlayStreamButton();
                            }
                        })
                        .catch(() => {});
                }
                playStreamBtn?.addEventListener('click', () => {
                    window.openProStreamPlayer?.({
                        title: streamInfo.filename || title || 'Stream Video',
                        sizeText: (dlSizeValEl?.textContent?.trim() || size || ''),
                        sizeBytes: streamInfo.sizeBytes,
                        fileId: streamInfo.fileId,
                        isDriveFile: streamInfo.driveFile,
                        workerOrigin: streamInfo.workerOrigin,
                        directUrl: streamInfo.directUrl,
                        fallbackUrls: streamInfo.fallbackUrls,
                        mediaKind: streamInfo.mediaKind,
                        mime: streamInfo.mime,
                        trackerMeta
                    });
                });

                const box = document.getElementById('dl-pop-box');
                modal.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
                if (box) box.classList.remove('scale-90');
                window.SceneActivity?.refresh?.();
            };

            window.startProDownload = function(url, useVersion2 = false) {
                const modal = document.getElementById('download-modal');
                if (!modal || modal.classList.contains('hidden')) return;
                window.cleanupDownloadYouTubeCarousel();
                let targetUrl;
                try { targetUrl = new URL(url, window.location.href); } catch { return; }
                if (!['http:', 'https:'].includes(targetUrl.protocol)) return false;
                const pathFileId = (targetUrl.pathname.match(/\/(?:file\/)?d\/([^/]+)/) || [])[1] || '';
                const fileId = targetUrl.searchParams.get('id') || pathFileId;
                const isWorkerDownload = /(?:^|\.)workers\.dev$/.test(targetUrl.hostname) && Boolean(fileId);
                if (isWorkerDownload && !useVersion2) targetUrl.searchParams.set('attempt', modal._downloadAttemptId || '');
                if (useVersion2) {
                    // Do not open a new window: automatic fallback runs after an async
                    // failure and browsers correctly block that as a popup. Keep the
                    // warning page in this site's sandboxed browser frame instead.
                    const isDriveHost = /(?:^|\.)(?:drive\.google\.com|drive\.usercontent\.google\.com)$/.test(targetUrl.hostname);
                    const fallbackUrl = (isWorkerDownload || (isDriveHost && fileId))
                        ? new URL('https://drive.usercontent.google.com/download')
                        : targetUrl;
                    if (fallbackUrl !== targetUrl) {
                        fallbackUrl.searchParams.set('export', 'download');
                        fallbackUrl.searchParams.set('id', fileId);
                    }
                    let stage = modal.querySelector('#dl-v2-browser-stage');
                    if (!stage) {
                        stage = document.createElement('section');
                        stage.id = 'dl-v2-browser-stage';
                        stage.setAttribute('role', 'dialog');
                        stage.setAttribute('aria-modal', 'true');
                        stage.setAttribute('aria-label', 'Download V2 browser page');
                        stage.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:var(--ui-page);color:var(--ui-text)';
                        const header = document.createElement('header');
                        header.style.cssText = 'height:48px;flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 12px;background:var(--ui-surface);border-bottom:1px solid var(--ui-border);font:700 14px system-ui,sans-serif';
                        const title = document.createElement('span');
                        title.textContent = "Ankit's Cloud · Download V2";
                        const close = document.createElement('button');
                        close.type = 'button';
                        close.setAttribute('aria-label', 'Close browser download page');
                        close.textContent = '×';
                        close.style.cssText = 'width:36px;height:36px;border:1px solid var(--ui-border);border-radius:50%;background:var(--ui-surface-soft);color:var(--ui-text);font-size:24px;line-height:1;touch-action:manipulation';
                        const frame = document.createElement('iframe');
                        frame.title = 'Ankit’s Cloud download warning page';
                        frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-downloads allow-same-origin');
                        frame.setAttribute('referrerpolicy', 'no-referrer');
                        frame.style.cssText = 'width:100%;height:calc(100% - 48px);flex:1;min-height:0;border:0;background:#fff';
                        close.addEventListener('click', () => {
                            frame.src = 'about:blank';
                            stage.remove();
                        });
                        header.append(title, close);
                        stage.append(header, frame);
                        modal.appendChild(stage);
                    }
                    const fallbackFrame = stage.querySelector('iframe');
                    if (!fallbackFrame) return false;
                    fallbackFrame.src = fallbackUrl.href;
                    return true;
                }
                if (isWorkerDownload) {
                    window._ankitsCloudDownloadOrigin = targetUrl.origin;
                    const frame = document.createElement('iframe');
                    frame.setAttribute('aria-hidden', 'true');
                    frame.setAttribute('tabindex', '-1');
                    frame.title = "Ankit's Cloud download";
                    frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;bottom:0;border:0;opacity:0;pointer-events:none';
                    if (modal._downloadV1Frame) { try { modal._downloadV1Frame.src = 'about:blank'; modal._downloadV1Frame.remove(); } catch {} }
                    modal._downloadV1Frame = frame;
                    frame.src = targetUrl.href;
                    document.body.appendChild(frame);
                    setTimeout(() => { if (frame.isConnected && modal._downloadV1Frame !== frame) frame.remove(); }, 60000);
                    return true;
                }
                const link = document.createElement('a');
                link.href = targetUrl.href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                document.body.appendChild(link);
                link.click();
                link.remove();
                return true;
            };

            window.closeDownloadModal = function() {
                window.cleanupDownloadYouTubeCarousel();
                let modal = document.getElementById('download-modal');
                if (modal?._downloadV1Frame) { try { modal._downloadV1Frame.src = 'about:blank'; modal._downloadV1Frame.remove(); } catch {} modal._downloadV1Frame = null; }
                if (modal?._probeAbortController) { try { modal._probeAbortController.abort(); } catch {} modal._probeAbortController = null; }
                let box = document.getElementById('dl-pop-box');
                if(box) box.classList.add('scale-90');
                modal.classList.add('opacity-0', 'pointer-events-none');
                window.syncWeatherVideoCutout?.();
                window.SceneActivity?.refresh?.();
                if (modal._downloadCloseTimer) clearTimeout(modal._downloadCloseTimer);
                modal._downloadCloseTimer = setTimeout(() => {
                    modal.classList.add('hidden');
                    modal.innerHTML = ''; 
                    modal._downloadCloseTimer = null;
                    window.SceneActivity?.refresh?.();
                }, 300);
            };

            // ================= NAYA: PDF.JS NATIVE RENDERING ENGINE =================
            window.currentPdfDoc = null;
            window.currentPdfZoom = 1.0;
            const updatePdfZoomControlState = () => {
                const minus = document.getElementById('btn-pdf-zoom-out'), plus = document.getElementById('btn-pdf-zoom-in'), reset = document.getElementById('btn-pdf-zoom-reset');
                if (!minus || !plus || !reset) return;
                const atMin = window.currentPdfZoom <= 0.601, atMax = window.currentPdfZoom >= 2.999, atDefault = Math.abs(window.currentPdfZoom - 1.0) < 0.001;
                minus.classList.toggle('font-control-limit', atMin); plus.classList.toggle('font-control-limit', atMax); reset.classList.toggle('font-control-limit', atDefault);
                minus.setAttribute('aria-disabled', String(atMin)); plus.setAttribute('aria-disabled', String(atMax)); reset.setAttribute('aria-disabled', String(atDefault));
            };

            // Each PDF open gets its own guarded operation so a cancelled/stale
            // download or render can never write into the next PDF's modal.
            let activePdfOperation = null;
            const pdfPasswordCache = new Map();
            window.addEventListener('pagehide', () => pdfPasswordCache.clear());
            const getPdfPasswordCacheKey = pdfUrl => {
                try {
                    const parsedUrl = new URL(pdfUrl, window.location.href);
                    const driveFileId = parsedUrl.searchParams.get('id');
                    if (driveFileId && parsedUrl.hostname.toLowerCase().endsWith('.workers.dev')) {
                        return parsedUrl.origin + parsedUrl.pathname + '?id=' + encodeURIComponent(driveFileId);
                    }
                    parsedUrl.hash = '';
                    return parsedUrl.href;
                } catch (_) {
                    return String(pdfUrl || '');
                }
            };
            let pdfCloseTimer = null;
            let pdfLoaderHideTimer = null;
            let pdfModalRevealTimer = null;
            const isCurrentPdfOperation = operation => activePdfOperation === operation && !operation.cancelled;
            let pdfCleanupPromise = Promise.resolve();
            let pdfOpenRequestId = 0;
            const releasePdfPage = operation => {
                if (operation.pageCanvas) {
                    operation.pageCanvas.width = 0;
                    operation.pageCanvas.height = 0;
                    operation.pageCanvas.remove();
                    operation.pageCanvas = null;
                }
                if (operation.pageProxy && typeof operation.pageProxy.cleanup === 'function') {
                    try { operation.pageProxy.cleanup(); } catch (_) {}
                }
                operation.pageProxy = null;
                if (operation.pageSlot) operation.pageSlot.remove();
                operation.pageSlot = null;
            };
            const cancelActivePdfOperation = () => {
                const operation = activePdfOperation;
                if (!operation) return pdfCleanupPromise;
                operation.cancelled = true;
                if (operation.progressTimer) clearTimeout(operation.progressTimer);
                operation.progressTimer = null;
                operation.pendingProgress = null;
                activePdfOperation = null;
                if (operation.downloadRequest) {
                    try { operation.downloadRequest.abort(); } catch (_) {}
                    operation.downloadRequest = null;
                }
                if (operation.renderTask) {
                    try { operation.renderTask.cancel(); } catch (_) {}
                    operation.renderTask = null;
                }
                if (!operation.isRenderingPage) releasePdfPage(operation);
                else if (operation.pageSlot) operation.pageSlot.remove();
                if (operation.wrapper) operation.wrapper.replaceChildren();
                if (operation.loadingTask) {
                    const task = operation.loadingTask;
                    operation.loadingTask = null;
                    pdfCleanupPromise = Promise.resolve().then(() => task.destroy()).catch(() => {});
                }
                window.currentPdfDoc = null;
                return pdfCleanupPromise;
            };
            const formatPdfBytes = bytes => {
                if (!Number.isFinite(bytes) || bytes < 0) return '—';
                const units = ['B', 'KB', 'MB', 'GB'];
                let value = bytes, unit = 0;
                while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
                const digits = unit === 0 ? 0 : (unit === 1 ? 1 : 2);
                const formatted = value.toFixed(digits);
                return (digits ? formatted.replace(/\.?0+$/, '') : formatted) + ' ' + units[unit];
            };
            const formatPdfSpeed = bytesPerSecond => {
                if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return 'measuring speed…';
                return formatPdfBytes(bytesPerSecond) + '/s';
            };
            const setPdfDownloadStatus = (loaderText, title, percent, loaded, total, speed) => {
                if (!loaderText) return;
                const registering = /sending request/i.test(title);
                const complete = /download complete/i.test(title);
                const progressLabel = percent === null ? (registering ? 'Waiting…' : 'Preparing…') : `${percent}%`;
                const sizeLabel = total > 0
                    ? `${formatPdfBytes(loaded)} / ${formatPdfBytes(total)}`
                    : complete ? `${formatPdfBytes(loaded)} downloaded` : `${formatPdfBytes(loaded)} / Calculating…`;
                const speedLabel = complete ? 'Download complete' : (registering ? 'Ankit’s Cloud confirmation' : formatPdfSpeed(speed));
                loaderText.classList.add('pdf-download-status');
                document.getElementById('pdf-loader')?.classList.add('pdf-download-active');
                let ui = loaderText._pdfStatusUI;
                if (!ui || ui.card.parentElement !== loaderText) {
                    loaderText.innerHTML = '<div class="pdf-download-card"><div class="pdf-download-title"></div><div class="pdf-download-progress-head"><span>Download progress</span><strong class="pdf-download-progress-value"></strong></div><div class="pdf-download-track" role="progressbar" aria-label="Download progress" aria-valuemin="0" aria-valuemax="100"><div class="pdf-download-fill"></div></div><div class="pdf-download-details"><div class="pdf-download-row"><span>Downloaded / total</span><span class="pdf-download-size"></span></div><div class="pdf-download-row"><span>Download speed</span><span class="pdf-download-speed"></span></div></div></div>';
                    const card = loaderText.querySelector('.pdf-download-card');
                    ui = {
                        card,
                        title: card.querySelector('.pdf-download-title'),
                        progress: card.querySelector('.pdf-download-progress-value'),
                        track: card.querySelector('.pdf-download-track'),
                        fill: card.querySelector('.pdf-download-fill'),
                        size: card.querySelector('.pdf-download-size'),
                        speed: card.querySelector('.pdf-download-speed')
                    };
                    loaderText._pdfStatusUI = ui;
                }
                loaderText.dataset.downloadState = complete ? 'complete' : registering ? 'registering' : 'active';
                ui.title.textContent = title;
                ui.progress.textContent = progressLabel;
                ui.size.textContent = sizeLabel;
                ui.speed.textContent = speedLabel;
                ui.track.setAttribute('aria-valuenow', percent === null ? '0' : String(percent));
                ui.fill.style.transform = `scaleX(${percent === null ? 0 : Math.max(0, Math.min(100, percent)) / 100})`;
                loaderText.setAttribute('aria-label', `${title}. Download progress ${progressLabel}. Downloaded ${sizeLabel}. Download speed ${speedLabel}.`);
            };
            const updatePdfDownloadProgress = (operation, progress) => {
                if (!isCurrentPdfOperation(operation) || operation.documentReady || operation.downloadComplete || operation.passwordUpdate) return;
                const loaded = Math.max(operation.loadedBytes || 0, Number(progress.loaded) || 0);
                const total = Number(progress.total) || operation.totalBytes || 0;
                const now = performance.now();
                const elapsed = (now - (operation.lastProgressAt || now)) / 1000;
                if (elapsed > 0 && loaded > (operation.lastSampleBytes || 0)) {
                    const sample = (loaded - (operation.lastSampleBytes || 0)) / elapsed;
                    operation.speedBytesPerSecond = operation.speedBytesPerSecond
                        ? operation.speedBytesPerSecond * 0.65 + sample * 0.35
                        : sample;
                    operation.lastSampleBytes = loaded;
                    operation.lastProgressAt = now;
                }
                operation.loadedBytes = loaded;
                operation.totalBytes = total;
                const percent = total > 0 ? Math.min(99, Math.floor((loaded / total) * 100)) : null;
                operation.pendingProgress = { percent, loaded, total, speed: operation.speedBytesPerSecond };
                if (!operation.progressTimer) operation.progressTimer = setTimeout(() => {
                    operation.progressTimer = null;
                    const pending = operation.pendingProgress;
                    operation.pendingProgress = null;
                    if (!pending || !isCurrentPdfOperation(operation)) return;
                    const loaderText = document.getElementById('pdf-loader-text');
                    setPdfDownloadStatus(loaderText, "Downloading PDF from Ankit's Cloud…", pending.percent, pending.loaded, pending.total, pending.speed);
                }, 120);
            };
            const downloadPdfWithProgress = (operation, pdfUrl, loaderText) => new Promise((resolve, reject) => {
                const request = new XMLHttpRequest();
                operation.downloadRequest = request;
                request.open('GET', pdfUrl, true);
                request.responseType = 'arraybuffer';
                request.onprogress = event => updatePdfDownloadProgress(operation, event);
                request.onerror = () => { operation.downloadRequest = null; reject(new Error('PDF download failed. Check your connection.')); };
                request.onabort = () => { operation.downloadRequest = null; reject(new Error('PDF download was cancelled.')); };
                request.onload = () => {
                    if (!isCurrentPdfOperation(operation)) { reject(new Error('PDF download was cancelled.')); return; }
                    operation.downloadRequest = null;
                    if (request.status < 200 || request.status >= 300) { reject(new Error(`Server response (${request.status})`)); return; }
                    if (!(request.response instanceof ArrayBuffer)) { reject(new Error('The file source returned no PDF data.')); return; }
                    const data = new Uint8Array(request.response);
                    const loaded = data.byteLength;
                    operation.downloadComplete = true;
                    operation.loadedBytes = loaded;
                    operation.totalBytes = loaded;
                    if (operation.progressTimer) clearTimeout(operation.progressTimer);
                    operation.progressTimer = null;
                    operation.pendingProgress = null;
                    setPdfDownloadStatus(loaderText, 'Download complete', 100, loaded, loaded, operation.speedBytesPerSecond);
                    resolve(data);
                };
                request.send();
            });

            let activePdfPasswordPromptOperation = null;
            let pdfPasswordViewportFrame = 0;
            const syncPdfPasswordDialogViewport = () => {
                const dialog = document.getElementById('pdf-password-dialog');
                if (!dialog || dialog.classList.contains('hidden')) return;
                const viewport = window.visualViewport;
                if (viewport && viewport.width > 0 && viewport.height > 0) {
                    dialog.style.inset = `${Math.round(viewport.offsetTop)}px auto auto ${Math.round(viewport.offsetLeft)}px`;
                    dialog.style.width = `${Math.round(viewport.width)}px`;
                    dialog.style.height = `${Math.round(viewport.height)}px`;
                } else {
                    dialog.style.inset = '0';
                    dialog.style.width = '';
                    dialog.style.height = '';
                }
            };
            const schedulePdfPasswordDialogViewportSync = () => {
                const dialog = document.getElementById('pdf-password-dialog');
                if (!dialog || dialog.classList.contains('hidden')) return;
                if (pdfPasswordViewportFrame) return;
                pdfPasswordViewportFrame = requestAnimationFrame(() => {
                    pdfPasswordViewportFrame = 0;
                    syncPdfPasswordDialogViewport();
                });
            };
            window.addEventListener('resize', schedulePdfPasswordDialogViewportSync, { passive: true });
            if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
                window.visualViewport.addEventListener('resize', schedulePdfPasswordDialogViewportSync, { passive: true });
                window.visualViewport.addEventListener('scroll', schedulePdfPasswordDialogViewportSync, { passive: true });
            }
            const hidePdfPasswordPrompt = () => {
                if (activePdfPasswordPromptOperation) {
                    activePdfPasswordPromptOperation.passwordUpdate = null;
                    if (activePdfPasswordPromptOperation.passwordAutoTimer) clearTimeout(activePdfPasswordPromptOperation.passwordAutoTimer);
                    activePdfPasswordPromptOperation.passwordAutoTimer = null;
                }
                activePdfPasswordPromptOperation = null;
                const dialog = document.getElementById('pdf-password-dialog');
                const input = document.getElementById('pdf-password-input');
                const feedback = document.getElementById('pdf-password-feedback');
                if (input) input.value = '';
                if (feedback) feedback.textContent = '';
                if (input) input.type = 'password';
                const toggle = document.getElementById('pdf-password-toggle');
                const toggleIcon = document.getElementById('pdf-password-toggle-icon');
                if (toggle) { toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-label', 'Show password'); }
                if (toggleIcon) toggleIcon.className = 'fa-solid fa-eye';
                if (dialog) { dialog.classList.add('hidden'); dialog.classList.remove('flex'); }
                window.SceneActivity?.refresh?.();
            };
            const requestPdfPassword = (operation, updatePassword, reason) => {
                if (!isCurrentPdfOperation(operation)) return;
                const attemptedPassword = operation.passwordCandidate;
                const attemptWasAutomatic = operation.passwordAttemptAutomatic === true;
                const attemptVersion = Number(operation.passwordAttemptVersion || 0);
                const inputVersion = Number(operation.passwordInputVersion || 0);
                const userChangedAfterAttempt = inputVersion > attemptVersion;
                const showIncorrect = reason === 2 && (!attemptWasAutomatic || operation.passwordManualSubmitPending) && !userChangedAfterAttempt;
                if (reason === 2) {
                    pdfPasswordCache.delete(operation.passwordCacheKey);
                    operation.passwordCandidate = null;
                }
                const dialog = document.getElementById('pdf-password-dialog');
                const input = document.getElementById('pdf-password-input');
                const feedback = document.getElementById('pdf-password-feedback');
                const loaderText = document.getElementById('pdf-loader-text');
                if (!dialog || !input || !feedback) return;
                if (operation.progressTimer) clearTimeout(operation.progressTimer);
                operation.progressTimer = null;
                operation.pendingProgress = null;
                activePdfPasswordPromptOperation = operation;
                operation.passwordUpdate = updatePassword;
                if (!(reason === 2 && userChangedAfterAttempt)) input.value = reason === 2 && typeof attemptedPassword === 'string' ? attemptedPassword : '';
                input.type = 'password';
                const toggle = document.getElementById('pdf-password-toggle');
                const toggleIcon = document.getElementById('pdf-password-toggle-icon');
                if (toggle) { toggle.setAttribute('aria-pressed', 'false'); toggle.setAttribute('aria-label', 'Show password'); }
                if (toggleIcon) toggleIcon.className = 'fa-solid fa-eye';
                operation.passwordCandidate = null;
                feedback.textContent = showIncorrect
                    ? 'That password was incorrect. Please try again.'
                    : '';
                if (loaderText) { loaderText.classList.remove('pdf-download-status'); document.getElementById('pdf-loader')?.classList.remove('pdf-download-active'); loaderText.textContent = 'Waiting for PDF password…'; }
                dialog.classList.remove('hidden');
                dialog.classList.add('flex');
                window.SceneActivity?.refresh?.();
                operation.passwordAttemptAutomatic = false;
                operation.passwordManualSubmitPending = false;
                if (reason === 2 && userChangedAfterAttempt && input.value) {
                    if (operation.passwordAutoTimer) clearTimeout(operation.passwordAutoTimer);
                    const changedVersion = inputVersion;
                    operation.passwordAutoTimer = setTimeout(() => {
                        operation.passwordAutoTimer = null;
                        if (activePdfPasswordPromptOperation === operation && operation.passwordInputVersion === changedVersion) submitPdfPassword(operation, true);
                    }, 0);
                }
                requestAnimationFrame(() => {
                    if (isCurrentPdfOperation(operation) && activePdfPasswordPromptOperation === operation) {
                        syncPdfPasswordDialogViewport();
                        input.focus();
                    }
                });
            };
            const submitPdfPassword = (operation, automatic = false) => {
                if (!operation || activePdfPasswordPromptOperation !== operation || !isCurrentPdfOperation(operation)) return;
                if (typeof operation.passwordUpdate !== 'function') {
                    if (!automatic) operation.passwordManualSubmitPending = true;
                    return;
                }
                const updatePassword = operation.passwordUpdate;
                const input = document.getElementById('pdf-password-input');
                const dialog = document.getElementById('pdf-password-dialog');
                const feedback = document.getElementById('pdf-password-feedback');
                const loaderText = document.getElementById('pdf-loader-text');
                const password = input ? input.value : '';
                if (!password) return;
                if (operation.passwordAutoTimer) clearTimeout(operation.passwordAutoTimer);
                operation.passwordAutoTimer = null;
                operation.passwordCandidate = password;
                operation.passwordAttemptVersion = Number(operation.passwordInputVersion || 0);
                operation.passwordAttemptAutomatic = Boolean(automatic);
                operation.passwordManualSubmitPending = false;
                operation.passwordUpdate = null;
                if (!automatic) activePdfPasswordPromptOperation = null;
                if (feedback) feedback.textContent = automatic ? 'Checking password…' : '';
                if (!automatic && dialog) { dialog.classList.add('hidden'); dialog.classList.remove('flex'); }
                if (loaderText) { loaderText.classList.remove('pdf-download-status'); document.getElementById('pdf-loader')?.classList.remove('pdf-download-active'); loaderText.textContent = 'Checking PDF password…'; }
                try { updatePassword(password); }
                catch (_) { requestPdfPassword(operation, updatePassword, 2); }
            };
            const passwordForm = document.getElementById('pdf-password-form');
            if (passwordForm) passwordForm.addEventListener('submit', event => {
                event.preventDefault();
                submitPdfPassword(activePdfPasswordPromptOperation);
            });
            const passwordInput = document.getElementById('pdf-password-input');
            if (passwordInput) {
                passwordInput.addEventListener('input', event => {
                    const operation = activePdfPasswordPromptOperation;
                    if (!operation || !isCurrentPdfOperation(operation)) return;
                    operation.passwordInputVersion = Number(operation.passwordInputVersion || 0) + 1;
                    const isPaste = event.inputType === 'insertFromPaste' || event.inputType === 'insertFromDrop';
                    if (!isPaste) {
                        const feedback = document.getElementById('pdf-password-feedback');
                        if (feedback) feedback.textContent = '';
                        if (operation.passwordAutoTimer) clearTimeout(operation.passwordAutoTimer);
                        operation.passwordAutoTimer = null;
                        const version = operation.passwordInputVersion;
                        if (passwordInput.value) operation.passwordAutoTimer = setTimeout(() => {
                            operation.passwordAutoTimer = null;
                            if (activePdfPasswordPromptOperation === operation && operation.passwordInputVersion === version) submitPdfPassword(operation, true);
                        }, 650);
                        return;
                    }
                    if (passwordInput.value.length) submitPdfPassword(operation, false);
                });
                passwordInput.addEventListener('paste', () => {
                    const operation = activePdfPasswordPromptOperation;
                    if (!operation || !isCurrentPdfOperation(operation)) return;
                    setTimeout(() => {
                        if (activePdfPasswordPromptOperation === operation && passwordInput.value.length) submitPdfPassword(operation, false);
                    }, 0);
                });
                passwordInput.addEventListener('keydown', event => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        submitPdfPassword(activePdfPasswordPromptOperation, false);
                    }
                });
            }
            const passwordToggleButton = document.getElementById('pdf-password-toggle');
            if (passwordToggleButton) passwordToggleButton.addEventListener('click', () => {
                const input = document.getElementById('pdf-password-input');
                const icon = document.getElementById('pdf-password-toggle-icon');
                if (!input || !icon) return;
                const shouldShow = input.type === 'password';
                input.type = shouldShow ? 'text' : 'password';
                passwordToggleButton.setAttribute('aria-pressed', String(shouldShow));
                passwordToggleButton.setAttribute('aria-label', shouldShow ? 'Hide password' : 'Show password');
                icon.className = shouldShow ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
                input.focus();
            });

            const pastePasswordButton = document.getElementById('pdf-password-paste');
            if (pastePasswordButton) pastePasswordButton.addEventListener('click', async () => {
                const input = document.getElementById('pdf-password-input');
                const feedback = document.getElementById('pdf-password-feedback');
                const promptOperation = activePdfPasswordPromptOperation;
                if (!promptOperation || !isCurrentPdfOperation(promptOperation) || !input) return;
                input.focus();
                if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
                    if (feedback) feedback.textContent = 'Press and hold the password field, then choose Paste.';
                    return;
                }
                try {
                    const pastedPassword = await navigator.clipboard.readText();
                    if (activePdfPasswordPromptOperation !== promptOperation || !isCurrentPdfOperation(promptOperation)) return;
                    if (!pastedPassword.length) {
                        if (feedback) feedback.textContent = 'Clipboard is empty.';
                        return;
                    }
                    input.value = pastedPassword;
                    if (feedback) feedback.textContent = '';
                    const pasteInputEvent = typeof InputEvent === 'function'
                        ? new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: pastedPassword })
                        : new Event('input', { bubbles: true });
                    input.dispatchEvent(pasteInputEvent);
                } catch (_) {
                    if (activePdfPasswordPromptOperation !== promptOperation || !isCurrentPdfOperation(promptOperation)) return;
                    if (feedback) feedback.textContent = 'Clipboard permission is controlled by your browser. Press and hold the field, then choose Paste.';
                    input.focus();
                }
            });
            const cancelPasswordButton = document.getElementById('pdf-password-cancel');
            if (cancelPasswordButton) cancelPasswordButton.addEventListener('click', () => {
                if (activePdfPasswordPromptOperation && isCurrentPdfOperation(activePdfPasswordPromptOperation)) window.closePdfNativeModal();
            });

            window.openPdfNativeModal = async function(title, size, pdfUrl, subjectName) {
                if (pdfCloseTimer) { clearTimeout(pdfCloseTimer); pdfCloseTimer = null; }
                if (pdfLoaderHideTimer) { clearTimeout(pdfLoaderHideTimer); pdfLoaderHideTimer = null; }
                if (pdfModalRevealTimer) { clearTimeout(pdfModalRevealTimer); pdfModalRevealTimer = null; }
                const requestId = ++pdfOpenRequestId;
                await cancelActivePdfOperation();
                if (requestId !== pdfOpenRequestId) return;
                const requestModal = document.getElementById('pdf-native-modal');
                const requestLoader = document.getElementById('pdf-loader');
                const requestLoaderText = document.getElementById('pdf-loader-text');
                const requestPageControls = document.getElementById('pdf-page-controls');
                const requestRotateControls = document.getElementById('pdf-rotate-controls');
                if (requestPageControls) { requestPageControls.classList.add('hidden'); requestPageControls.style.display = 'none'; }
                if (requestRotateControls) { requestRotateControls.classList.add('hidden'); requestRotateControls.style.display = 'none'; }
                if (requestLoader) { requestLoader.style.display = 'flex'; requestLoader.style.opacity = '1'; }
                if (requestLoaderText) setPdfDownloadStatus(requestLoaderText, 'Sending request to Ankit’s Cloud…', null, 0, 0, 0);
                if (requestModal) {
                    window.updateNativeReaderHeader?.(requestModal, 'pdf', title, subjectName, false);
                    window.updatePdfChapterTitleMarquee = () => window.updateNativeChapterTitleMarquee(requestModal, 'pdf');
                }
                requestModal?.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
                window.SceneActivity?.refresh?.();
                const studyRequestToken = window.activityId();
                const trackingReady = await window.startSpyTracker(subjectName || 'Unknown', title, studyRequestToken);
                if (requestId !== pdfOpenRequestId) return;
                if (!trackingReady) {
                    setPdfDownloadStatus(requestLoaderText, 'Ankit’s Cloud could not confirm this session', null, 0, 0, 0);
                    const requestVisual = requestLoader?.querySelector('.parachute-loader');
                    if (requestVisual) { requestVisual.dataset.tone = 'red'; requestVisual.dataset.error = 'true'; }
                    return;
                }
                hidePdfPasswordPrompt();
                const passwordCacheKey = getPdfPasswordCacheKey(pdfUrl);
                const operation = {
                    url: pdfUrl, passwordCacheKey, passwordCandidate: null, documentReady: false, downloadComplete: false, downloadRequest: null, cancelled: false, loadingTask: null, renderTask: null,
                    loadedBytes: 0, totalBytes: 0, lastSampleBytes: 0,
                    lastProgressAt: performance.now(), speedBytesPerSecond: 0, progressTimer: null, pendingProgress: null,
                    pageSlot: null, pageCanvas: null, pageProxy: null,
                    rotations: new Map(), currentPage: 0, rotation: 0, pageWidth: 1, pageHeight: 1,
                    isRenderingPage: false, pageSwitching: false, changePage: null
                };
                activePdfOperation = operation;
                let modal = document.getElementById('pdf-native-modal');
                const pageControls = document.getElementById('pdf-page-controls');
                if (pageControls) { pageControls.classList.add('hidden'); pageControls.style.display = 'none'; }
                const rotateControls = document.getElementById('pdf-rotate-controls');
                if (rotateControls) { rotateControls.classList.add('hidden'); rotateControls.style.display = 'none'; }
                const pageIndicator = document.getElementById('pdf-page-indicator');
                const previousButton = document.getElementById('pdf-prev-page');
                const nextButton = document.getElementById('pdf-next-page');
                const rotateLeftButton = document.getElementById('btn-pdf-rotate-left');
                const rotateRightButton = document.getElementById('btn-pdf-rotate-right');
                if (pageIndicator) pageIndicator.textContent = '—/—';
                [previousButton, nextButton, rotateLeftButton, rotateRightButton].forEach(button => { if (button) { button.disabled = true; button.style.opacity = '.68'; } });
                
                let wrapper = document.getElementById('pdf-pages-wrapper');
                operation.wrapper = wrapper;
                let loader = document.getElementById('pdf-loader');
                let loaderText = document.getElementById('pdf-loader-text');
                requestAnimationFrame(() => window.updatePdfChapterTitleMarquee?.());
                wrapper.innerHTML = '';
                loader.style.display = 'flex';
                loader.style.opacity = '1';
                loaderText.classList.remove('pdf-download-status');
                loader.classList.remove('pdf-download-active');
                delete loaderText.dataset.downloadState;
                loaderText.innerText = "Opening PDF from Ankit's Cloud…";
                const loaderVisual = loader.querySelector('.parachute-loader');
                if (loaderVisual) { loaderVisual.dataset.tone = window.studyLoaderToneForSubject(subjectName); delete loaderVisual.dataset.error; }
                window.currentPdfZoom = 1.0;
                updatePdfZoomControlState();
                window.bindPressHoldControl(document.getElementById('btn-pdf-zoom-in'), () => changePdfZoom(1));
                window.bindPressHoldControl(document.getElementById('btn-pdf-zoom-out'), () => changePdfZoom(-1));
                const pdfZoomReset = document.getElementById('btn-pdf-zoom-reset');
                if (pdfZoomReset) {
                    pdfZoomReset.dataset.haptic = 'off';
                    pdfZoomReset.onclick = () => {
                        if (Math.abs(window.currentPdfZoom - 1.0) < 0.001) { window.readerHaptic('limit'); return; }
                        if (pinchZoomFrame) cancelAnimationFrame(pinchZoomFrame);
                        pinchZoomFrame = 0; pendingPinchZoom = null;
                        const oldZoom = window.currentPdfZoom; window.currentPdfZoom = 1.0;
                        const container = document.getElementById('pdf-render-container'), rect = container.getBoundingClientRect();
                        applyPdfZoom(rect.left + rect.width / 2, rect.top + rect.height / 2, oldZoom);
                        window.readerHaptic('reached');
                    };
                }
                
                let pdfContainer = document.getElementById('pdf-render-container');
                pdfContainer.style.cssText = "-ms-overflow-style: none; scrollbar-width: none; -webkit-overflow-scrolling: touch; overflow-x: hidden; touch-action: pan-y;";
                pdfContainer.scrollTop = 0;
                pdfContainer.scrollLeft = 0;
                wrapper.classList.remove('items-start');
                wrapper.classList.add('items-center');
                if(!document.getElementById('pdf-scroll-hide')) {
                    document.head.insertAdjacentHTML('beforeend', `<style id="pdf-scroll-hide">#pdf-render-container::-webkit-scrollbar { display: none !important; }</style>`);
                }
                
                modal.classList.remove('hidden');
                pdfModalRevealTimer = setTimeout(() => {
                    if (isCurrentPdfOperation(operation)) modal.classList.remove('opacity-0', 'pointer-events-none');
                    pdfModalRevealTimer = null;
                }, 50);

                try {
                    setPdfDownloadStatus(loaderText, "Preparing PDF viewer…", null, 0, 0, 0);
                    await ensurePdfJsLoaded();
                    if (!isCurrentPdfOperation(operation)) return;
                    setPdfDownloadStatus(loaderText, "Downloading PDF from Ankit's Cloud…", null, 0, 0, 0);
                    const pdfData = await downloadPdfWithProgress(operation, pdfUrl, loaderText);
                    if (!isCurrentPdfOperation(operation)) return;
                    const pdfOptions = { data: pdfData };
                    if (pdfPasswordCache.has(passwordCacheKey)) pdfOptions.password = pdfPasswordCache.get(passwordCacheKey);
                    const loadingTask = window['pdfjs-dist/build/pdf'].getDocument(pdfOptions);
                    operation.loadingTask = loadingTask;
                    loadingTask.onPassword = (updatePassword, reason) => requestPdfPassword(operation, updatePassword, reason);
                    const pdfDoc = await loadingTask.promise;
                    if (!isCurrentPdfOperation(operation)) return;
                    operation.documentReady = true;
                    const completeBytes = Math.max(operation.loadedBytes || 0, operation.totalBytes || 0);
                    setPdfDownloadStatus(loaderText, 'Download complete', 100, completeBytes, completeBytes, operation.speedBytesPerSecond);
                    if (operation.progressTimer) clearTimeout(operation.progressTimer);
                    operation.progressTimer = null;
                    operation.pendingProgress = null;
                    if (typeof operation.passwordCandidate === 'string') {
                        pdfPasswordCache.set(passwordCacheKey, operation.passwordCandidate);
                        operation.passwordCandidate = null;
                    }
                    hidePdfPasswordPrompt();
                    const passwordInput = document.getElementById('pdf-password-input');
                    if (passwordInput) { passwordInput.value = ''; passwordInput.type = 'password'; }
                    const passwordToggle = document.getElementById('pdf-password-toggle');
                    const passwordToggleIcon = document.getElementById('pdf-password-toggle-icon');
                    if (passwordToggle) { passwordToggle.setAttribute('aria-pressed', 'false'); passwordToggle.setAttribute('aria-label', 'Show password'); }
                    if (passwordToggleIcon) passwordToggleIcon.className = 'fa-solid fa-eye';
                    window.currentPdfDoc = pdfDoc;
                    const totalPages = pdfDoc.numPages;
                    const pageIndicator = document.getElementById('pdf-page-indicator');
                    const pageJump = document.getElementById('pdf-page-jump');
                    const previousButton = document.getElementById('pdf-prev-page');
                    const nextButton = document.getElementById('pdf-next-page');
                    if (pageJump) {
                        const options = document.createDocumentFragment();
                        for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
                            const option = document.createElement('option');
                            option.value = String(pageNumber);
                            option.textContent = 'Page ' + pageNumber;
                            options.appendChild(option);
                        }
                        pageJump.replaceChildren(options);
                        pageJump.value = '1';
                    }
                    let currentPage = 0;
                    let isPageSwitching = false;
                    let pageSlot = null;
                    let pageCanvas = null;
                    let pageProxy = null;
                    if (pageIndicator) pageIndicator.textContent = '—/' + totalPages;
                    const updatePageControls = () => {
                        if (pageIndicator) pageIndicator.textContent = (currentPage || '—') + '/' + totalPages;
                        const prevDisabled = isPageSwitching || currentPage <= 1;
                        const nextDisabled = isPageSwitching || currentPage >= totalPages;
                        if (previousButton) { previousButton.disabled = prevDisabled; previousButton.style.opacity = prevDisabled ? '.68' : '1'; }
                        if (nextButton) { nextButton.disabled = nextDisabled; nextButton.style.opacity = nextDisabled ? '.68' : '1'; }
                        if (pageJump) {
                            pageJump.disabled = isPageSwitching || currentPage < 1;
                            if (currentPage > 0) pageJump.value = String(currentPage);
                        }
                    };
                    const animatePageTurn = async (element, direction, entering) => {
                        if (!element || !element.animate || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
                        const origin = direction > 0 ? (entering ? 'right center' : 'left center') : (entering ? 'left center' : 'right center');
                        element.style.transformOrigin = origin;
                        element.style.backfaceVisibility = 'hidden';
                        wrapper.style.perspective = '1100px';
                        const angle = direction > 0 ? (entering ? 76 : -76) : (entering ? -76 : 76);
                        const from = entering ? 'perspective(1100px) rotateY(' + angle + 'deg)' : 'perspective(1100px) rotateY(0deg)';
                        const to = entering ? 'perspective(1100px) rotateY(0deg)' : 'perspective(1100px) rotateY(' + angle + 'deg)';
                        const animation = element.animate([{ transform: from, opacity: entering ? .72 : 1 }, { transform: to, opacity: entering ? 1 : .55 }], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' });
                        try { await animation.finished; } catch (_) {}
                        animation.cancel();
                    };
                    const renderPdfPage = async (pageNum, direction = 1, initial = false) => {
                        if (!isCurrentPdfOperation(operation) || isPageSwitching || pageNum < 1 || pageNum > totalPages) return;
                        isPageSwitching = true;
                        operation.pageSwitching = true;
                        setPdfRotateButtons(false);
                        const previousPage = currentPage;
                        const shouldResetZoom = initial || pageNum !== previousPage;
                        if (shouldResetZoom && pinchZoomFrame) {
                            cancelAnimationFrame(pinchZoomFrame);
                            pinchZoomFrame = 0;
                            pendingPinchZoom = null;
                        }
                        currentPage = pageNum;
                        updatePageControls();
                        let page = null;
                        let canvas = null;
                        let pageStarted = false;
                        try {
                            page = await pdfDoc.getPage(pageNum);
                            if (!isCurrentPdfOperation(operation)) { page.cleanup?.(); return; }
                            const base = page.getViewport({ scale: 1 });
                            const maxCanvasPixels = 24 * 1024 * 1024;
                            const maxSafeScale = Math.sqrt(maxCanvasPixels / (base.width * base.height));
                            const viewport = page.getViewport({ scale: Math.min(5.0, maxSafeScale) });
                            operation.currentPage = pageNum;
                            operation.pageWidth = viewport.width;
                            operation.pageHeight = viewport.height;
                            operation.rotation = operation.rotations.get(pageNum) || 0;
                            if (pageSlot && !initial) await animatePageTurn(pageSlot, direction, false);
                            if (!isCurrentPdfOperation(operation)) { page.cleanup?.(); return; }
                            if (shouldResetZoom) { window.currentPdfZoom = 1.0; updatePdfZoomControlState(); }
                            if (pageCanvas) { pageCanvas.width = 0; pageCanvas.height = 0; pageCanvas.remove(); pageCanvas = null; }
                            if (pageProxy) { pageProxy.cleanup?.(); pageProxy = null; }
                            if (pageSlot) { pageSlot.remove(); pageSlot = null; }
                            operation.pageCanvas = null;
                            operation.pageProxy = page;
                            pageProxy = page;
                            pdfContainer.scrollTop = 0;
                            pdfContainer.scrollLeft = 0;
                            const slot = document.createElement('div');
                            slot.className = 'pdf-page-slot w-full rounded-lg bg-[#11151d]   flex items-center justify-center overflow-hidden';
                            slot.style.position = 'relative';
                            const containerCss = getComputedStyle(pdfContainer);
                            const horizontalPadding = parseFloat(containerCss.paddingLeft) + parseFloat(containerCss.paddingRight);
                            const basePageWidth = Math.max(1, Math.min(800, pdfContainer.clientWidth - horizontalPadding));
                            slot.dataset.baseWidth = basePageWidth;
                            const loading = document.createElement('div');
                            loading.className = 'flex flex-col items-center gap-3 text-cyan-300 text-xs font-semibold';
                            loading.innerHTML = '<span class="w-7 h-7 rounded-full border-2 border-cyan-400/25 border-t-cyan-300 animate-spin"></span><span>Opening page ' + pageNum + '…</span>';
                            slot.appendChild(loading);
                            wrapper.replaceChildren(slot);
                            pageSlot = slot;
                            operation.pageSlot = slot;
                            if (shouldResetZoom) applyPdfZoom();
                            else updatePdfPageLayout();
                            pageStarted = true;
                            canvas = document.createElement('canvas');
                            canvas.className = 'pdf-page-canvas w-full h-auto rounded-lg   bg-white block';
                            canvas.width = viewport.width;
                            canvas.height = viewport.height;
                            const context = canvas.getContext('2d', { alpha: false });
                            if (!context) throw new Error('Canvas unavailable');
                            const renderTask = page.render({ canvasContext: context, viewport });
                            operation.renderTask = renderTask;
                            operation.isRenderingPage = true;
                            await renderTask.promise;
                            operation.isRenderingPage = false;
                            operation.renderTask = null;
                            if (!isCurrentPdfOperation(operation)) {
                                canvas.width = 0; canvas.height = 0; canvas.remove(); page.cleanup?.();
                                operation.pageCanvas = null; operation.pageProxy = null; pageCanvas = null; pageProxy = null; return;
                            }
                            slot.replaceChildren(canvas);
                            pageCanvas = canvas;
                            operation.pageCanvas = canvas;
                            currentPage = pageNum;
                            updatePdfPageLayout();
                            setPdfRotateButtons(true);
                            if (!initial) await animatePageTurn(slot, direction, true);
                            if (initial) {
                                pdfLoaderHideTimer = setTimeout(() => {
                                    if (isCurrentPdfOperation(operation)) {
                                        loader.style.opacity = '0';
                                        loader.style.display = 'none';
                                        if (pageControls) { pageControls.classList.remove('hidden'); pageControls.style.display = 'grid'; }
                                        if (rotateControls) { rotateControls.classList.remove('hidden'); rotateControls.style.display = 'flex'; }
                                        window.pdfJumpTop?.update?.();
                                    }
                                    pdfLoaderHideTimer = null;
                                }, 800);
                            }
                        } catch (error) {
                            operation.isRenderingPage = false;
                            operation.renderTask = null;
                            if (canvas) { canvas.width = 0; canvas.height = 0; canvas.remove(); }
                            if (page) { try { page.cleanup?.(); } catch (_) {} }
                            if (!isCurrentPdfOperation(operation)) return;
                            if (pageStarted) {
                                pageCanvas = null; pageProxy = null;
                                operation.pageCanvas = null; operation.pageProxy = null;
                                if (pageSlot) {
                                    pageSlot.replaceChildren();
                                    const message = document.createElement('span');
                                    message.className = 'text-red-300 text-xs font-semibold text-center px-3';
                                    message.textContent = 'Page ' + pageNum + ' could not be displayed';
                                    pageSlot.appendChild(message);
                                }
                                if (initial) loader.style.display = 'none';
                                currentPage = pageNum;
                            } else {
                                currentPage = previousPage;
                                setPdfRotateButtons(Boolean(operation.pageCanvas));
                            }
                        } finally {
                            if (isCurrentPdfOperation(operation)) {
                                isPageSwitching = false;
                                operation.pageSwitching = false;
                                operation.isRenderingPage = false;
                                updatePageControls();
                            }
                        }
                    };
                    operation.changePage = direction => renderPdfPage(currentPage + direction, direction, false);
                    operation.goToPage = pageNumber => {
                        const targetPage = Math.trunc(Number(pageNumber));
                        if (!Number.isFinite(targetPage) || targetPage < 1 || targetPage > totalPages || targetPage === currentPage) return;
                        renderPdfPage(targetPage, targetPage > currentPage ? 1 : -1, false);
                    };
                    updatePageControls();
                    loaderText.classList.remove('pdf-download-status');
                    loader.classList.remove('pdf-download-active');
                    loaderText.textContent = 'Preparing first page…';
                    await renderPdfPage(1, 1, true);
                } catch(err) {
                    if (!isCurrentPdfOperation(operation)) return;
                    hidePdfPasswordPrompt();
                    operation.passwordCandidate = null;
                    loaderText.classList.remove('pdf-download-status');
                    loader.classList.remove('pdf-download-active');
                    const loadError = String(err && err.message || '');
                    loaderText.textContent = /server response\s*\((?:401|403|404|502)\)/i.test(loadError)
                        ? 'Ankit’s Cloud did not return the PDF. Check the file link and access.'
                        : /invalid pdf|missing pdf|pdf header|startxref/i.test(loadError)
                            ? 'The file source did not return valid PDF data. Check the file and try again.'
                            : 'Could not load PDF. Check the file link and connection.';
                    const loaderVisual = loader.querySelector('.parachute-loader');
                    if (loaderVisual) { loaderVisual.dataset.tone = 'red'; loaderVisual.dataset.error = 'true'; }
                }
            };

            window.closePdfNativeModal = function() {
                ++pdfOpenRequestId;
                window.cancelPendingStudySessionStart?.();
                let modal = document.getElementById('pdf-native-modal');
                if (pdfLoaderHideTimer) { clearTimeout(pdfLoaderHideTimer); pdfLoaderHideTimer = null; }
                if (pdfModalRevealTimer) { clearTimeout(pdfModalRevealTimer); pdfModalRevealTimer = null; }
                hidePdfPasswordPrompt();
                cancelActivePdfOperation();
                window.currentPdfDoc = null;
                
                // NAYA: Spy Tracker Stop & History Save for PDF
                if (window.studySession && window.studySession.active) {
                    window.stopSpyTracker();
                }

                modal.classList.add('opacity-0', 'pointer-events-none');
                window.syncWeatherVideoCutout?.();
                window.SceneActivity?.refresh?.();
                if (pdfCloseTimer) clearTimeout(pdfCloseTimer);
                pdfCloseTimer = setTimeout(() => {
                    modal.classList.add('hidden');
                    document.getElementById('pdf-pages-wrapper').innerHTML = ''; 
                    pdfCloseTimer = null;
                    window.SceneActivity?.refresh?.();
                }, 160);
            };

            // ================= NAYA: SMARTPHONE TOUCH-PAN & PINCH-ZOOM ENGINE =================
            const setPdfRotateButtons = enabled => {
                ['btn-pdf-rotate-left', 'btn-pdf-rotate-right'].forEach(id => {
                    const button = document.getElementById(id);
                    if (button) { button.disabled = !enabled; button.style.opacity = enabled ? '1' : '.68'; }
                });
            };
            const updatePdfPageLayout = () => {
                const operation = activePdfOperation;
                const slot = operation && operation.pageSlot;
                if (!slot) return;
                const width = Number(slot.dataset.baseWidth) || slot.clientWidth / window.currentPdfZoom;
                const sideways = Math.abs(operation.rotation % 180) === 90;
                const ratio = operation.pageWidth / Math.max(1, operation.pageHeight);
                slot.style.aspectRatio = sideways ? operation.pageHeight + ' / ' + operation.pageWidth : operation.pageWidth + ' / ' + operation.pageHeight;
                slot.style.width = (width * window.currentPdfZoom) + 'px';
                const canvas = operation.pageCanvas;
                if (!canvas) return;
                canvas.style.position = 'absolute';
                canvas.style.left = '50%';
                canvas.style.top = '50%';
                canvas.style.width = (width * window.currentPdfZoom * (sideways ? ratio : 1)) + 'px';
                canvas.style.height = 'auto';
                canvas.style.maxWidth = 'none';
                canvas.style.transformOrigin = 'center center';
                canvas.style.transform = 'translate(-50%, -50%) rotate(' + operation.rotation + 'deg)';
            };
            const rotateCurrentPdfPage = direction => {
                const operation = activePdfOperation;
                if (!operation || !operation.pageCanvas || !operation.currentPage || operation.isRenderingPage || operation.pageSwitching) return;
                operation.rotation = (operation.rotation + direction * 90 + 360) % 360;
                operation.rotations.set(operation.currentPage, operation.rotation);
                updatePdfPageLayout();
            };
            const applyPdfZoom = (focalX = null, focalY = null, oldZoom = 1.0) => {
                const pdfContainer = document.getElementById('pdf-render-container');
                const wrapper = document.getElementById('pdf-pages-wrapper');
                const cRect = pdfContainer.getBoundingClientRect();
                const scrollL = pdfContainer.scrollLeft;
                const scrollT = pdfContainer.scrollTop;
                let docX, docY;
                if (focalX !== null && focalY !== null) {
                    docX = focalX - cRect.left + scrollL;
                    docY = focalY - cRect.top + scrollT;
                }
                updatePdfPageLayout();
                updatePdfZoomControlState();
                if (window.currentPdfZoom > 1.0) {
                    pdfContainer.style.overflowX = 'auto';
                    pdfContainer.style.touchAction = 'pan-x pan-y';
                    wrapper.classList.remove('items-center');
                    wrapper.classList.add('items-start');
                } else {
                    pdfContainer.style.overflowX = 'hidden';
                    pdfContainer.style.touchAction = 'pan-y';
                    wrapper.classList.remove('items-start');
                    wrapper.classList.add('items-center');
                }
                if (focalX !== null && focalY !== null && oldZoom > 0) {
                    const ratio = window.currentPdfZoom / oldZoom;
                    pdfContainer.scrollLeft = (docX * ratio) - (focalX - cRect.left);
                    pdfContainer.scrollTop = (docY * ratio) - (focalY - cRect.top);
                }
            };

            const pdfModal = document.getElementById('pdf-native-modal');
            const isPdfPasswordFieldTarget = target => target instanceof Element && Boolean(target.closest('#pdf-password-input'));
            pdfModal.addEventListener('selectstart', event => { if (!isPdfPasswordFieldTarget(event.target)) event.preventDefault(); });
            pdfModal.addEventListener('contextmenu', event => { if (!isPdfPasswordFieldTarget(event.target)) event.preventDefault(); });
            document.addEventListener('selectionchange', () => {
                if (document.activeElement && document.activeElement.id === 'pdf-password-input') return;
                const selection = window.getSelection();
                const node = selection && selection.anchorNode;
                const element = node && (node.nodeType === 1 ? node : node.parentElement);
                if (selection && !selection.isCollapsed && element && pdfModal.contains(element)) selection.removeAllRanges();
            });
            const changePdfZoom = direction => {
                if (pinchZoomFrame) cancelAnimationFrame(pinchZoomFrame);
                pinchZoomFrame = 0;
                pendingPinchZoom = null;
                const oldZoom = window.currentPdfZoom;
                const nextZoom = Math.max(0.6, Math.min(3.0, oldZoom + direction * 0.2));
                if (nextZoom === oldZoom) return 'limit';
                window.currentPdfZoom = Math.round(nextZoom * 10) / 10;
                const container = document.getElementById('pdf-render-container');
                const rect = container.getBoundingClientRect();
                applyPdfZoom(rect.left + rect.width / 2, rect.top + rect.height / 2, oldZoom);
                return (window.currentPdfZoom <= 0.601 || window.currentPdfZoom >= 2.999) ? 'reached' : 'ok';
            };
            pdfModal.addEventListener('click', event => {
                const target = event.target instanceof Element ? event.target : event.target.parentElement;
                if (!target) return;
                if (target.closest('#btn-pdf-rotate-left')) rotateCurrentPdfPage(-1);
                else if (target.closest('#btn-pdf-rotate-right')) rotateCurrentPdfPage(1);
            });

            let initialPinchDist = null;
            let startZoom = 1.0;
            let pendingPinchZoom = null;
            let pinchZoomFrame = 0;
            let pageSwipeStart = null;
            let pdfContainerEl = document.getElementById('pdf-render-container');
            window.pdfJumpTop = window.SharedJumpTop?.mount({
                scroller: pdfContainerEl,
                host: document.getElementById('pdf-native-modal'),
                color: 'var(--reader-accent, #94a3b8)',
                bottom: 'calc(16px + env(safe-area-inset-bottom))',
                alignYWith: () => {
                    const modal = document.getElementById('pdf-native-modal');
                    const controls = document.getElementById('pdf-rotate-controls');
                    if (!modal || modal.classList.contains('hidden') || !controls || controls.classList.contains('hidden')) return null;
                    if (getComputedStyle(controls).display === 'none') return null;
                    return controls;
                },
                threshold: 24,
                label: 'Back to top of PDF'
            });
            
            pdfContainerEl.addEventListener('touchstart', (e) => {
                if (e.touches.length === 1) pageSwipeStart = { x: e.touches[0].pageX, y: e.touches[0].pageY };
                else pageSwipeStart = null;
                if(e.touches.length === 2) {
                    initialPinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
                    startZoom = window.currentPdfZoom;
                }
            }, {passive: true});

            pdfContainerEl.addEventListener('touchmove', (e) => {
                if(e.touches.length === 2 && initialPinchDist) {
                    let currentDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
                    let scale = currentDist / initialPinchDist;
                    let newZoom = Math.min(Math.max(0.6, startZoom * scale), 3.0);
                    
                    const baselineZoom = pendingPinchZoom ? pendingPinchZoom.zoom : window.currentPdfZoom;
                    if (Math.abs(newZoom - baselineZoom) > 0.02) {
                        pendingPinchZoom = {
                            zoom: newZoom,
                            x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
                            y: (e.touches[0].clientY + e.touches[1].clientY) / 2
                        };
                        if (!pinchZoomFrame) pinchZoomFrame = requestAnimationFrame(() => {
                            pinchZoomFrame = 0;
                            const pending = pendingPinchZoom;
                            pendingPinchZoom = null;
                            if (!pending) return;
                            const oldZoom = window.currentPdfZoom;
                            window.currentPdfZoom = pending.zoom;
                            applyPdfZoom(pending.x, pending.y, oldZoom);
                        });
                    }
                }
            }, {passive: true});

            pdfContainerEl.addEventListener('touchend', (e) => {
                if(e.touches.length < 2) initialPinchDist = null;
                if (pageSwipeStart && e.changedTouches.length === 1 && window.currentPdfZoom <= 1.05) {
                    const dx = e.changedTouches[0].pageX - pageSwipeStart.x;
                    const dy = e.changedTouches[0].pageY - pageSwipeStart.y;
                    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.25) {
                        const operation = activePdfOperation;
                        if (operation && operation.changePage) operation.changePage(dx < 0 ? 1 : -1);
                    }
                }
                pageSwipeStart = null;
            });

            window.addEventListener('resize', () => {
                if (window.updatePdfChapterTitleMarquee) window.updatePdfChapterTitleMarquee();
                if (window.updateNativeChapterTitleMarquee) window.updateNativeChapterTitleMarquee(document.getElementById('gdocs-modal'), 'note');
                const slot = activePdfOperation && activePdfOperation.pageSlot;
                if (!slot) return;
                const container = document.getElementById('pdf-render-container');
                const css = getComputedStyle(container);
                const padding = parseFloat(css.paddingLeft) + parseFloat(css.paddingRight);
                const baseWidth = Math.max(1, Math.min(800, container.clientWidth - padding));
                slot.dataset.baseWidth = baseWidth;
                updatePdfPageLayout();
            });

            const pageControls = document.getElementById('pdf-page-controls');
            const pageJumpControl = document.getElementById('pdf-page-jump');
            pageJumpControl.addEventListener('change', () => {
                const operation = activePdfOperation;
                if (operation && operation.goToPage) operation.goToPage(pageJumpControl.value);
            });
            pageControls.addEventListener('selectstart', event => event.preventDefault());
            pageControls.addEventListener('contextmenu', event => event.preventDefault());
            pageControls.style.webkitUserSelect = 'none';
            pageControls.style.userSelect = 'none';
            pageControls.style.webkitTouchCallout = 'none';
            const pdfNavTouch = { id: null, ignoreClickUntil: 0 };
            const navigatePdfButton = button => {
                if (!button || button.disabled) return;
                const operation = activePdfOperation;
                if (operation && operation.changePage) operation.changePage(button.id === 'pdf-prev-page' ? -1 : 1);
            };
            pageControls.addEventListener('touchstart', event => {
                const target = event.target instanceof Element ? event.target.closest('#pdf-prev-page, #pdf-next-page') : null;
                if (!target) return;
                event.preventDefault();
                pdfNavTouch.id = target.id;
            }, { capture: true, passive: false });
            pageControls.addEventListener('touchend', event => {
                if (!pdfNavTouch.id) return;
                event.preventDefault();
                const button = document.getElementById(pdfNavTouch.id);
                pdfNavTouch.id = null;
                pdfNavTouch.ignoreClickUntil = Date.now() + 650;
                navigatePdfButton(button);
            }, { capture: true, passive: false });
            pageControls.addEventListener('touchcancel', () => { pdfNavTouch.id = null; }, { capture: true, passive: true });
            pageControls.addEventListener('click', event => {
                if (Date.now() < pdfNavTouch.ignoreClickUntil) { event.preventDefault(); return; }
                const target = event.target instanceof Element ? event.target : event.target.parentElement;
                if (!target) return;
                navigatePdfButton(target.closest('#pdf-prev-page, #pdf-next-page'));
            });

            window.hwTimers = []; 

            window.ensureHomeworkYouTubeAPI = function() {
                if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
                if (window.homeworkYouTubeApiPromise) return window.homeworkYouTubeApiPromise;
                window.homeworkYouTubeApiPromise = new Promise((resolve, reject) => {
                    let settled = false;
                    const previousReady = window.onYouTubeIframeAPIReady;
                    const finish = (error) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(timeout);
                        if (error) reject(error);
                        else resolve(window.YT);
                    };
                    const timeout = setTimeout(() => finish(new Error('YouTube player took too long to load')), 15000);
                    window.onYouTubeIframeAPIReady = function() {
                        try { if (typeof previousReady === 'function') previousReady(); }
                        finally { finish(window.YT && window.YT.Player ? null : new Error('YouTube player is unavailable')); }
                    };
                    let script = document.querySelector('script[data-homework-youtube-api]');
                    if (!script) {
                        script = document.createElement('script');
                        script.src = 'https://www.youtube.com/iframe_api';
                        script.async = true;
                        script.dataset.homeworkYoutubeApi = 'true';
                        script.onerror = () => finish(new Error('Could not load YouTube player'));
                        document.head.appendChild(script);
                    }
                }).catch(error => {
                    window.homeworkYouTubeApiPromise = null;
                    throw error;
                });
                return window.homeworkYouTubeApiPromise;
            };

            window.closeHomeworkYouTubePlayer = function() {
                const modal = window.homeworkYouTubeModal;
                if (!modal) return;
                const returnToPicker = modal.returnToPicker && Array.isArray(modal.variants) && modal.variants.length > 1 && modal.playButton?.isConnected;
                modal.saveResumePosition?.();
                modal.dismissYouTubeHandoff?.();
                modal.clearResumeTimers?.();
                if (modal.bufferingStatusTimer) window.clearTimeout(modal.bufferingStatusTimer);
                window.homeworkYouTubeModal = null;
                modal.closed = true;
                document.removeEventListener('keydown', modal.onKeyDown);
                if (modal.player) { try { modal.player.destroy(); } catch (_) {} }
                modal.overlay.remove();
                window.syncWeatherVideoCutout?.();
                window.SceneActivity?.refresh?.();
                document.body.style.overflow = modal.previousBodyOverflow;
                if (modal.slideshow && returnToPicker) modal.slideshow.dataset.youtubePlaying = 'true';
                else if (modal.slideshow) delete modal.slideshow.dataset.youtubePlaying;
                const controller = modal.controller || (modal.slideshow && modal.slideshow._slideController);
                if (returnToPicker) {
                    window.openHomeworkYouTubeVariantPicker(modal.playButton, modal.rawTitle, encodeURIComponent(JSON.stringify(modal.variants)), modal.activeVideoId);
                } else if (controller) controller.resumeAfterVideo(3500);
            };

            window.parseYouTubeVariantTitle = function(rawTitle) {
                const text = String(rawTitle || '').trim();
                const m = text.match(/^(\d+)\s*(.*?)(?:\s*\(([^)]+)\))?\s*$/);
                if (!m) return { group: '', title: text, variant: '' };
                return { group: m[1], title: (m[2] || '').trim(), variant: (m[3] || '').trim() };
            };

            window.openHomeworkYouTubeVariantPicker = function(playButton, rawTitle, encodedVariants, selectedVideoId = '') {
                let variants = [];
                try { variants = JSON.parse(decodeURIComponent(encodedVariants || '[]')); } catch (_) {}
                if (!variants.length) return;
                if (variants.length === 1) {
                    window.openHomeworkYouTubePlayer(variants[0].videoId, playButton);
                    return;
                }
                document.getElementById('hw-yt-variant-picker')?.remove();
                const slideshow = playButton && playButton.closest('.slideshow-box');
                const controller = slideshow && slideshow._slideController;
                if (slideshow) slideshow.dataset.youtubePlaying = 'true';
                if (controller) controller.pauseForVideo();

                const esc = v => String(v || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                const overlay = document.createElement('div');
                overlay.id = 'hw-yt-variant-picker';
                overlay.setAttribute('role', 'dialog');
                overlay.setAttribute('aria-modal', 'true');
                overlay.style.cssText = 'position:fixed;inset:0;z-index:2147482900;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--ui-overlay);';

                const closePicker = (resume = true) => {
                    overlay.remove();
                    window.SceneActivity?.refresh?.();
                    if (resume) {
                        if (slideshow) delete slideshow.dataset.youtubePlaying;
                        if (controller) controller.resumeAfterVideo();
                    }
                };

                const buttonsHtml = variants.map((v, idx) => {
                    const label = String(v.label || v.title || `Option ${idx + 1}`).trim();
                    const selected = v.videoId === selectedVideoId;
                    return `
                    <button type="button" data-pick-yt="${esc(v.videoId)}" aria-label="Play ${esc(label)}" aria-pressed="${selected}" class="w-full flex items-center gap-2.5 p-2 rounded-xl border text-left active:bg-white/10" style="min-height:76px;">
                        <img src="https://i.ytimg.com/vi/${esc(v.videoId)}/mqdefault.jpg" alt="" loading="lazy" decoding="async" class="shrink-0 block rounded-md" style="width:108px;height:60px;object-fit:cover;border:0;outline:none;background:#111827;">
                        <span data-picker-title class="min-w-0 flex-1" style="display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;font:700 12px/1.25 Arial,sans-serif;">${esc(label)}</span>
                        <span data-picker-play aria-hidden="true" class="shrink-0 rounded-full" style="width:30px;height:30px;display:grid;place-items:center;">
                            <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path fill="#ffffff" d="M6 3.8v12.4L16 10z"></path></svg>
                        </span>
                    </button>`;
                }).join('');

                overlay.innerHTML = `
                    <div class="w-full max-w-[360px] max-h-[82dvh] flex flex-col rounded-2xl border border-white/10 bg-[#0d111a] p-4  ">
                        <div class="flex items-center justify-between gap-2 pb-3 mb-2.5 border-b border-white/10">
                            <div class="min-w-0 flex-1">
                                <span class="block text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">Select Video</span>
                                <h3 class="text-white font-bold text-[15px] leading-tight truncate mt-0.5">${esc(rawTitle || 'Choose Option')}</h3>
                            </div>
                            <div class="flex items-center gap-2 shrink-0" data-picker-actions>
                                <button type="button" data-close-picker aria-label="Close" class="w-8 h-8 rounded-full bg-white/10 text-slate-200 text-lg flex items-center justify-center shrink-0 active:scale-90">×</button>
                            </div>
                        </div>
                        <div class="flex flex-col gap-2 overflow-y-auto overscroll-contain">${buttonsHtml}</div>
                    </div>
                `;

                const pickerActions = overlay.querySelector('[data-picker-actions]');
                const pickerCloseBtn = pickerActions?.querySelector('[data-close-picker]');
                const pickerThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-yt-picker');
                if (pickerActions && pickerCloseBtn && pickerThemeSwitch) {
                    pickerThemeSwitch.style.cssText = '--toggle-size:8px;position:relative;flex:0 0 auto;display:flex;width:48px;height:26px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                    pickerActions.insertBefore(pickerThemeSwitch, pickerCloseBtn);
                }

                overlay.addEventListener('click', event => {
                    if (event.target === overlay || event.target.closest('[data-close-picker]')) {
                        closePicker(true);
                        return;
                    }
                    const btn = event.target.closest('[data-pick-yt]');
                    if (!btn) return;
                    const vid = btn.dataset.pickYt;
                    closePicker(false);
                    window.openHomeworkYouTubePlayer(vid, playButton, variants, rawTitle);
                });

                document.body.appendChild(overlay);
                window.SceneActivity?.refresh?.();
            };

            window.openHomeworkYouTubePlayer = function(videoId, playButton, variants = [], rawTitle = '') {
                if (!/^[\w-]{11}$/.test(String(videoId || ''))) return;
                if (window.homeworkYouTubeModal) {
                    window.homeworkYouTubeModal.returnToPicker = false;
                    window.closeHomeworkYouTubePlayer();
                }
                const variantChoices = Array.isArray(variants)
                    ? variants.filter(item => /^[\w-]{11}$/.test(String(item?.videoId || '')))
                        .filter((item, index, all) => all.findIndex(candidate => candidate.videoId === item.videoId) === index)
                    : [];
                const hasVariantChoices = variantChoices.length > 1;
                const slideshow = playButton && playButton.closest('.slideshow-box');
                const controller = slideshow && slideshow._slideController;
                if (slideshow) slideshow.dataset.youtubePlaying = 'true';
                if (controller) controller.pauseForVideo();

                const overlay = document.createElement('div');
                overlay.id = 'homework-youtube-player-modal';
                overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom));background:var(--ui-overlay);';
                overlay.setAttribute('role', 'dialog');
                overlay.setAttribute('aria-modal', 'true');
                overlay.setAttribute('aria-label', 'YouTube video player');
                const panel = document.createElement('div');
                panel.style.cssText = 'box-sizing:border-box;position:relative;width:min(94vw,620px);max-height:calc(100dvh - 20px);overflow:auto;overscroll-behavior:contain;padding:10px;border:1px solid var(--ui-border);border-radius:22px;background:radial-gradient(ellipse at 12% 0%,var(--ui-accent-soft),transparent 45%),linear-gradient(155deg,var(--ui-surface-raised),var(--ui-page-soft) 72%);';
                const videoTitle = (playButton && playButton.closest('.slide-wrapper') && playButton.closest('.slide-wrapper').querySelector('.slide-title')?.textContent.trim()) || rawTitle || '';
                const closeButton = document.createElement('button');
                closeButton.type = 'button';
                closeButton.setAttribute('aria-label', 'Close video player');
                closeButton.title = 'Close video player';
                closeButton.textContent = '×';
                closeButton.style.cssText = 'flex:0 0 38px;width:38px;height:38px;display:grid;place-items:center;border:1px solid rgba(220,108,112,.45);border-radius:50%;background:var(--ui-surface-soft);color:#d96c72;font:500 25px/1 sans-serif;';
                const playerHost = document.createElement('div');
                playerHost.id = 'homework-youtube-player-' + Date.now();
                const frameHeightLimit = Math.max(120, Math.floor(window.innerHeight * (hasVariantChoices ? 0.31 : 0.64)));
                const playerWidth = Math.min(594, Math.max(180, Math.floor(window.innerWidth * 0.94) - 22), Math.floor(frameHeightLimit * 16 / 9));
                const playerHeight = Math.round(playerWidth * 9 / 16);
                const playerSurface = document.createElement('div');
                playerSurface.dataset.weatherVideoSurface = 'true';
                playerSurface.style.cssText = 'position:relative;width:min(100%,' + playerWidth + 'px);height:' + playerHeight + 'px;margin:0 auto;overflow:hidden;border-radius:12px;background:#000;';
                playerHost.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:hidden;';
                const handoffPreview = document.createElement('div');
                handoffPreview.setAttribute('role', 'button');
                handoffPreview.setAttribute('aria-label', 'Select video to open on YouTube');
                handoffPreview.style.cssText = 'position:absolute;inset:0;z-index:5;display:none;overflow:hidden;align-items:center;justify-content:center;background:#000;touch-action:manipulation;cursor:pointer;';
                const handoffPreviewImage = document.createElement('img');
                handoffPreviewImage.src = 'https://i.ytimg.com/vi/' + videoId + '/hqdefault.jpg';
                handoffPreviewImage.alt = '';
                handoffPreviewImage.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;opacity:.9;';
                const handoffPreviewPlay = document.createElement('span');
                handoffPreviewPlay.textContent = '▶';
                handoffPreviewPlay.style.cssText = 'position:absolute;left:50%;top:50%;display:grid;width:48px;height:34px;place-items:center;transform:translate(-50%,-50%);border-radius:10px;background:#ff0033;color:#fff;font:900 18px/1 sans-serif;';
                const handoffPreviewTitle = document.createElement('span');
                handoffPreviewTitle.style.cssText = 'position:absolute;left:0;right:0;bottom:0;padding:22px 10px 8px;overflow:hidden;background:linear-gradient(transparent,rgba(0,0,0,.92));color:#fff;font:800 11px/1.25 sans-serif;text-overflow:ellipsis;white-space:nowrap;';
                handoffPreviewTitle.textContent = rawTitle || videoTitle || 'Video';
                handoffPreview.append(handoffPreviewImage, handoffPreviewPlay, handoffPreviewTitle);
                const startOverButton = document.createElement('button');
                startOverButton.type = 'button';
                startOverButton.textContent = 'START OVER VIDEO';
                startOverButton.setAttribute('aria-label', 'Start this video over');
                startOverButton.style.cssText = 'display:none;position:relative;flex:0 0 auto;align-self:center;margin-left:auto;min-height:30px;padding:7px 8px;border:1px solid var(--ui-border);border-radius:9px;background:linear-gradient(135deg,var(--ui-surface-soft),var(--ui-surface-raised));color:var(--ui-text);font:900 9px/1 sans-serif;letter-spacing:.03em;white-space:nowrap;touch-action:manipulation;';
                playerSurface.append(playerHost, handoffPreview);
                const status = document.createElement('span');
                status.textContent = 'STARTING VIDEO…';
                status.setAttribute('role', 'status');
                status.setAttribute('aria-live', 'polite');
                status.style.cssText = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';
                const currentVideoName = document.createElement('div');
                currentVideoName.style.cssText = 'display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap;margin:6px 0 7px;padding:6px;border:1px solid var(--ui-border);border-radius:12px;background:linear-gradient(105deg,var(--ui-surface-raised),var(--ui-surface-soft));';
                const currentVideoThumb = document.createElement('img');
                currentVideoThumb.src = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
                currentVideoThumb.alt = '';
                currentVideoThumb.style.cssText = 'display:block;flex:0 0 68px;width:68px;height:38px;object-fit:cover;border-radius:7px;background:#020617;';
                const currentVideoDetails = document.createElement('div');
                currentVideoDetails.style.cssText = 'display:flex;min-width:0;flex:1;flex-direction:column;gap:3px;';
                const currentVideoCaption = document.createElement('span');
                currentVideoCaption.textContent = 'NOW PLAYING';
                currentVideoCaption.style.cssText = 'color:var(--ui-accent);font:800 8px/1.1 sans-serif;letter-spacing:.14em;';
                const currentVideoLabel = document.createElement('span');
                currentVideoLabel.style.cssText = 'overflow:hidden;text-overflow:ellipsis;color:var(--ui-text);font:800 12px/1.2 sans-serif;';
                const variantName = activeId => {
                    const index = variantChoices.findIndex(item => item.videoId === activeId);
                    return variantChoices[index]?.label || (index >= 0 ? `Option ${index + 1}` : rawTitle || videoTitle || 'Video');
                };
                currentVideoLabel.textContent = variantName(videoId);
                currentVideoThumb.alt = `Thumbnail for ${currentVideoLabel.textContent}`;
                currentVideoDetails.append(currentVideoCaption, currentVideoLabel);
                currentVideoName.append(currentVideoThumb, currentVideoDetails, startOverButton);
                const openOnYouTube = document.createElement('a');
                openOnYouTube.href = 'https://www.youtube.com/watch?v=' + videoId;
                openOnYouTube.target = '_blank';
                openOnYouTube.rel = 'noopener noreferrer';
                openOnYouTube.textContent = 'Open on YouTube';
                openOnYouTube.style.cssText = 'display:none;margin:8px auto 0;text-align:center;color:var(--ui-accent);font:700 12px sans-serif;';
                closeButton.onclick = window.closeHomeworkYouTubePlayer;
                overlay.onclick = event => { if (event.target === overlay) window.closeHomeworkYouTubePlayer(); };
                const closeButtonWrap = document.createElement('div');
                closeButtonWrap.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 6px;padding:0 0 6px;border-bottom:1px solid var(--ui-border);';
                const playerHeading = document.createElement('div');
                playerHeading.style.cssText = 'flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px;';
                const playerEyebrow = document.createElement('span');
                playerEyebrow.textContent = hasVariantChoices ? 'VIDEO VERSIONS' : 'NOW PLAYING';
                playerEyebrow.style.cssText = 'color:var(--ui-accent);font:800 9px/1.1 sans-serif;letter-spacing:.16em;';
                const playerGroupTitle = document.createElement('strong');
                playerGroupTitle.textContent = rawTitle || videoTitle || 'Video';
                playerGroupTitle.style.cssText = 'display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ui-text);font:800 15px/1.2 sans-serif;';
                playerHeading.append(playerEyebrow, playerGroupTitle);
                const playerHeaderActions = document.createElement('div');
                playerHeaderActions.style.cssText = 'display:flex;align-items:center;gap:8px;flex:0 0 auto;';
                const playerThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-yt-player');
                if (playerThemeSwitch) {
                    playerThemeSwitch.style.cssText = '--toggle-size:8.5px;position:relative;flex:0 0 auto;display:flex;width:50px;height:28px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                    playerHeaderActions.appendChild(playerThemeSwitch);
                }
                playerHeaderActions.appendChild(closeButton);
                closeButtonWrap.append(playerHeading, playerHeaderActions);
                const modal = {
                    overlay, controller, slideshow, player: null, closed: false,
                    variants: variantChoices, rawTitle: rawTitle || videoTitle, playButton,
                    activeVideoId: videoId, playerReady: false, returnToPicker: hasVariantChoices, autoplayNext: true, isVideoPaused: false,
                    playbackQueue: variantChoices.slice(variantChoices.findIndex(item => item.videoId === videoId) + 1),
                    deferredVideos: [], deferredVideoIds: new Set(), youtubeHandoffTimer: 0, bufferingStatusTimer: 0, adCheckTimer: 0, isVideoAd: false,
                    playerVideoId: videoId, resumeAppliedVideoId: '', resumePromptTimer: 0, resumeSaveTimer: 0, resumeSeekingUntil: 0,
                    isAdPlayingNow() {
                        if (this.closed || !this.playerReady || !this.player || this.youtubeHandoffActive) return false;
                        const expectedId = String(this.playerVideoId || this.activeVideoId || '');
                        if (!expectedId) return false;
                        let state = -1;
                        try { state = this.player.getPlayerState?.(); } catch (_) {}
                        let dataId = '';
                        try { dataId = String(this.player.getVideoData?.()?.video_id || '').trim(); } catch (_) {}
                        let urlId = '';
                        try {
                            const urlStr = String(this.player.getVideoUrl?.() || '');
                            urlId = urlStr.match(/[?&]v=([\w-]{11})/)?.[1] || '';
                        } catch (_) {}
                        if ((urlId && urlId !== expectedId) || (dataId && dataId !== expectedId)) return true;
                        if (state === window.YT?.PlayerState?.PLAYING && !dataId) return true;
                        return false;
                    },
                    setVideoAd(isAd) {
                        const nextAd = Boolean(isAd);
                        if (this.adCheckTimer) {
                            window.clearInterval(this.adCheckTimer);
                            this.adCheckTimer = 0;
                        }
                        this.isVideoAd = nextAd;
                        if (nextAd) {
                            this.isVideoBuffering = false;
                            this.isVideoPaused = false;
                            if (this.bufferingStatusTimer) {
                                window.clearTimeout(this.bufferingStatusTimer);
                                this.bufferingStatusTimer = 0;
                            }
                            this.adCheckTimer = window.setInterval(() => {
                                if (this.closed || !this.isVideoAd) {
                                    window.clearInterval(this.adCheckTimer);
                                    this.adCheckTimer = 0;
                                    return;
                                }
                                let state = -1;
                                try { state = this.player?.getPlayerState?.(); } catch (_) {}
                                let dataId = '';
                                try { dataId = String(this.player?.getVideoData?.()?.video_id || '').trim(); } catch (_) {}
                                const expectedId = String(this.playerVideoId || this.activeVideoId || '');
                                if (state === window.YT?.PlayerState?.PLAYING && dataId && dataId === expectedId) {
                                    this.setVideoAd(false);
                                    this.tryResumeCurrentVideo?.();
                                    this.setPlayerStatus?.('');
                                }
                            }, 1500);
                        }
                        this.autoplayIndicator?.classList.remove('is-video-paused', 'is-video-buffering');
                        this.autoplayIndicator?.classList.toggle('is-video-ad', nextAd);
                        this.autoplayLabel?.classList.remove('is-video-paused', 'is-video-buffering');
                        this.autoplayLabel?.classList.toggle('is-video-ad', nextAd);
                        this.refreshAutoplayText?.();
                        window.syncWeatherVideoCutout?.();
                    },
                    setVideoPaused(paused) {
                        this.isVideoPaused = Boolean(paused);
                        this.isVideoBuffering = false;
                        if (this.isVideoPaused) this.setVideoAd(false);
                        if (this.bufferingStatusTimer) window.clearTimeout(this.bufferingStatusTimer);
                        this.bufferingStatusTimer = 0;
                        if (this.isVideoPaused) this.setVideoSwitching(false);
                        this.autoplayIndicator?.classList.toggle('is-video-paused', this.isVideoPaused);
                        this.autoplayIndicator?.classList.remove('is-video-buffering');
                        this.autoplayLabel?.classList.toggle('is-video-paused', this.isVideoPaused);
                        this.autoplayLabel?.classList.remove('is-video-buffering');
                        this.refreshAutoplayText?.();
                        this.updatePlayPauseControl?.();
                        window.syncWeatherVideoCutout?.();
                    },
                    setVideoBuffering(buffering) {
                        this.isVideoBuffering = Boolean(buffering);
                        this.isVideoPaused = false;
                        if (this.isVideoBuffering) this.setVideoAd(false);
                        if (this.bufferingStatusTimer) window.clearTimeout(this.bufferingStatusTimer);
                        this.bufferingStatusTimer = 0;
                        this.autoplayIndicator?.classList.remove('is-video-paused');
                        this.autoplayIndicator?.classList.toggle('is-video-buffering', this.isVideoBuffering);
                        this.autoplayLabel?.classList.remove('is-video-paused');
                        this.autoplayLabel?.classList.toggle('is-video-buffering', this.isVideoBuffering);
                        this.refreshAutoplayText?.();
                        window.syncWeatherVideoCutout?.();
                        if (this.isVideoBuffering && this.playerReady && this.player) {
                            this.bufferingStatusTimer = window.setTimeout(() => {
                                this.bufferingStatusTimer = 0;
                                if (this.closed || !this.isVideoBuffering) return;
                                let state = -1;
                                try { state = this.player?.getPlayerState?.(); } catch (_) {}
                                if (state === window.YT?.PlayerState?.PLAYING) {
                                    this.setVideoBuffering(false);
                                    if (!this.isVideoSwitching && this.isAdPlayingNow?.()) {
                                        this.setVideoAd(true);
                                    } else {
                                        this.tryResumeCurrentVideo?.();
                                        this.setVideoSwitching(false);
                                        this.setPlayerStatus?.('');
                                    }
                                }
                            }, 1200);
                        }
                    },
                    setVideoSwitching(switching) {
                        this.isVideoSwitching = Boolean(switching);
                        this.autoplayIndicator?.classList.toggle('is-video-switching', this.isVideoSwitching);
                        this.autoplayLabel?.classList.toggle('is-video-switching', this.isVideoSwitching);
                        this.refreshAutoplayText?.();
                    },
                    previousBodyOverflow: document.body.style.overflow,
                    onKeyDown: event => { if (event.key === 'Escape') window.closeHomeworkYouTubePlayer(); }
                };
                window.homeworkYouTubeModal = modal;
                const autoplayRow = document.createElement('div');
                autoplayRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:5px;width:100%;min-width:0;margin:0 2px 7px;flex-wrap:wrap;';
                const autoplayGroup = document.createElement('div');
                autoplayGroup.style.cssText = 'display:flex;align-items:center;gap:3px;flex:1 1 160px;min-width:0;padding:3px 5px;border:1px solid var(--ui-border);border-radius:10px;background:var(--ui-surface);';
                const autoplaySwitch = document.createElement('div');
                autoplaySwitch.className = 'deadbolt-checkbox-box';
                autoplaySwitch.setAttribute('title', 'AUTO-PLAY NEXT VIDEO');
                const autoplayToggle = document.createElement('input');
                autoplayToggle.type = 'checkbox';
                autoplayToggle.id = 'deadbolt-trigger';
                autoplayToggle.className = 'deadbolt-input';
                autoplayToggle.checked = true;
                autoplayToggle.setAttribute('aria-label', 'AUTO-PLAY NEXT VIDEO');
                const autoplayLabel = document.createElement('label');
                autoplayLabel.htmlFor = autoplayToggle.id;
                autoplayLabel.className = 'deadbolt-autoplay-label';
                autoplayLabel.textContent = 'AUTO-PLAY NEXT VIDEO';
                autoplayLabel.style.cssText = 'flex:1 1 auto;min-width:0;max-width:none;padding:2px 1px;border:0;border-radius:0;background:transparent;overflow:hidden;text-overflow:ellipsis;font:800 8px/1.1 sans-serif;letter-spacing:.01em;white-space:nowrap;';
                const updateAutoplayLabel = () => {
                    modal.autoplayNext = autoplayToggle.checked;
                    autoplayLabel.classList.toggle('is-autoplay-on', modal.autoplayNext);
                    autoplayLabel.classList.toggle('is-autoplay-off', !modal.autoplayNext);
                    autoplayLabel.title = 'AUTO-PLAY NEXT VIDEO: ' + (modal.autoplayNext ? 'ON' : 'OFF');
                    modal.refreshAutoplayText?.();
                };
                autoplayToggle.addEventListener('change', updateAutoplayLabel);
                const autoplayFrame = document.createElement('label');
                autoplayFrame.className = 'deadbolt-frame';
                autoplayFrame.htmlFor = autoplayToggle.id;
                const boltReceiver = document.createElement('div');
                boltReceiver.className = 'bolt-receiver';
                const boltBar = document.createElement('div');
                boltBar.className = 'bolt-bar';
                const boltRivet = document.createElement('div');
                boltRivet.className = 'bolt-rivet';
                boltBar.appendChild(boltRivet);
                const statusDrum = document.createElement('div');
                statusDrum.className = 'status-drum';
                autoplayFrame.append(boltReceiver, boltBar, statusDrum);
                autoplaySwitch.append(autoplayToggle, autoplayFrame);
                modal.autoplayIndicator = autoplaySwitch;
                modal.autoplayLabel = autoplayLabel;
                updateAutoplayLabel();
                autoplayGroup.append(autoplaySwitch, autoplayLabel, status);

                const mediaControls = document.createElement('div');
                mediaControls.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:3px;flex:0 0 auto;padding:3px;border:1px solid var(--ui-border);border-radius:10px;background:var(--ui-surface);';
                const createMediaControl = (label, glyph) => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.setAttribute('aria-label', label);
                    button.title = label;
                    button.textContent = glyph;
                    button.style.cssText = 'display:grid;place-items:center;flex:0 0 25px;width:25px;height:25px;padding:0;border:1px solid var(--ui-border);border-radius:7px;background:var(--ui-surface-raised);color:var(--ui-text);font:900 15px/1 sans-serif;touch-action:manipulation;';
                    return button;
                };
                const previousVideoButton = createMediaControl('Previous video', '‹');
                const playPauseButton = createMediaControl('Pause video', 'Ⅱ');
                const nextVideoButton = createMediaControl('Next video', '›');
                modal.playPauseButton = playPauseButton;
                modal.updatePlayPauseControl = () => {
                    const paused = Boolean(modal.isVideoPaused);
                    playPauseButton.textContent = paused ? '▶' : 'Ⅱ';
                    playPauseButton.setAttribute('aria-label', paused ? 'Play video' : 'Pause video');
                    playPauseButton.title = paused ? 'Play video' : 'Pause video';
                };
                previousVideoButton.addEventListener('click', () => modal.selectRelatedVideoByOffset?.(-1));
                nextVideoButton.addEventListener('click', () => modal.selectRelatedVideoByOffset?.(1));
                playPauseButton.addEventListener('click', () => {
                    if (!modal.playerReady || !modal.player) return;
                    if (modal.isVideoPaused) modal.player.playVideo();
                    else modal.player.pauseVideo();
                });
                mediaControls.append(previousVideoButton, playPauseButton, nextVideoButton);
                autoplayRow.append(autoplayGroup, mediaControls);
                modal.refreshAutoplayText = () => {
                    const text = modal.isVideoSwitching ? 'PLAYING NEXT VIDEO…'
                        : modal.isVideoAd ? 'VIDEO WILL PLAY AFTER AD'
                        : modal.isVideoBuffering ? 'VIDEO LOADING…'
                        : modal.isVideoPaused ? 'VIDEO PAUSED'
                        : (status.textContent || 'AUTO-PLAY NEXT VIDEO');
                    autoplayLabel.textContent = text;
                    autoplayLabel.classList.toggle('is-video-switching', Boolean(modal.isVideoSwitching));
                    if (mediaControls.isConnected) modal.updatePlayPauseControl?.();
                };
                modal.setPlayerStatus = message => {
                    status.textContent = String(message || '');
                    modal.refreshAutoplayText?.();
                };
                modal.refreshAutoplayText();
                const youtubeHandoffRow = document.createElement('div');
                youtubeHandoffRow.style.cssText = 'display:none;align-items:center;gap:4px;width:100%;min-width:0;margin:0 2px 7px;flex-wrap:wrap;';
                const youtubeBrandButton = document.createElement('button');
                youtubeBrandButton.type = 'button';
                youtubeBrandButton.setAttribute('aria-label', 'Open selected video on YouTube');
                youtubeBrandButton.style.cssText = 'display:flex;align-items:center;gap:5px;flex:1 1 104px;min-width:0;padding:4px 6px;border:1px solid rgba(255,0,51,.45);border-radius:8px;background:rgba(255,0,51,.12);color:#fff;text-align:left;touch-action:manipulation;';
                const youtubeLogo = document.createElement('span');
                youtubeLogo.setAttribute('aria-hidden', 'true');
                youtubeLogo.style.cssText = 'display:grid;place-items:center;flex:0 0 22px;width:22px;height:16px;border-radius:5px;background:#ff0033;color:#fff;font:900 10px/1 sans-serif;';
                youtubeLogo.innerHTML = '<svg viewBox="0 0 24 17" width="17" height="12" aria-hidden="true"><path fill="#fff" d="M9 4.2v8.6l7-4.3z"/></svg>';
                const youtubeHandoffLabel = document.createElement('span');
                youtubeHandoffLabel.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fff;font:900 8px/1 sans-serif;letter-spacing:.02em;';
                youtubeBrandButton.append(youtubeLogo, youtubeHandoffLabel);
                const openYouTubeNow = document.createElement('button');
                openYouTubeNow.type = 'button';
                openYouTubeNow.textContent = 'OPEN';
                openYouTubeNow.style.cssText = 'flex:0 0 auto;padding:6px 7px;border:1px solid rgba(255,0,51,.58);border-radius:8px;background:rgba(255,0,51,.2);color:#fff;font:900 8px/1 sans-serif;touch-action:manipulation;';
                const previousYouTubeButton = document.createElement('button');
                previousYouTubeButton.type = 'button';
                previousYouTubeButton.textContent = '‹';
                previousYouTubeButton.setAttribute('aria-label', 'Previous video');
                previousYouTubeButton.title = 'Previous video';
                previousYouTubeButton.style.cssText = 'display:grid;place-items:center;flex:0 0 26px;width:26px;height:25px;padding:0;border:1px solid var(--ui-border);border-radius:7px;background:var(--ui-surface-soft);color:var(--ui-text);font:900 16px/1 sans-serif;touch-action:manipulation;';
                const nextYouTubeButton = document.createElement('button');
                nextYouTubeButton.type = 'button';
                nextYouTubeButton.textContent = '›';
                nextYouTubeButton.setAttribute('aria-label', 'Next video');
                nextYouTubeButton.title = 'Next video';
                nextYouTubeButton.style.cssText = 'display:grid;place-items:center;flex:0 0 26px;width:26px;height:25px;padding:0;border:1px solid var(--ui-border);border-radius:7px;background:var(--ui-surface-soft);color:var(--ui-text);font:900 16px/1 sans-serif;touch-action:manipulation;';
                const cancelYouTubeOpen = document.createElement('button');
                cancelYouTubeOpen.type = 'button';
                cancelYouTubeOpen.textContent = 'CANCEL';
                cancelYouTubeOpen.style.cssText = 'flex:0 0 auto;padding:6px 7px;border:1px solid var(--ui-border);border-radius:8px;background:var(--ui-surface-soft);color:var(--ui-text);font:900 7px/1 sans-serif;touch-action:manipulation;';
                youtubeHandoffRow.append(youtubeBrandButton, openYouTubeNow, previousYouTubeButton, nextYouTubeButton, cancelYouTubeOpen);
                let youtubeHandoffVideoId = '';
                modal.youtubeHandoffActive = false;
                modal.youtubeHandoffCancelled = false;
                modal.dismissYouTubeHandoff = () => {
                    if (modal.youtubeHandoffTimer) window.clearInterval(modal.youtubeHandoffTimer);
                    modal.youtubeHandoffTimer = 0;
                    modal.youtubeHandoffActive = false;
                    modal.youtubeHandoffCancelled = false;
                    youtubeHandoffRow.style.display = 'none';
                    handoffPreview.style.display = 'none';
                    autoplayRow.style.display = 'flex';
                    mediaControls.style.display = 'flex';
                    cancelYouTubeOpen.style.display = '';
                    modal.setPlayerStatus?.('');
                };
                modal.cancelYouTubeHandoff = () => {
                    if (modal.youtubeHandoffTimer) window.clearInterval(modal.youtubeHandoffTimer);
                    modal.youtubeHandoffTimer = 0;
                    modal.youtubeHandoffCancelled = true;
                    youtubeHandoffLabel.textContent = 'OPEN IN YOUTUBE';
                    youtubeBrandButton.title = 'Open selected video on YouTube';
                    openYouTubeNow.textContent = 'OPEN';
                    cancelYouTubeOpen.style.display = 'none';
                    youtubeHandoffRow.style.display = 'flex';
                };
                modal.navigateToYouTube = () => {
                    const targetId = String(youtubeHandoffVideoId || modal.activeVideoId || '');
                    if (!/^[\w-]{11}$/.test(targetId)) return;
                    if (modal.youtubeHandoffTimer) window.clearInterval(modal.youtubeHandoffTimer);
                    modal.youtubeHandoffTimer = 0;
                    const targetUrl = 'https://www.youtube.com/watch?v=' + targetId;
                    if (typeof window.location.assign === 'function') window.location.assign(targetUrl);
                    else window.location.href = targetUrl;
                };
                modal.startYouTubeHandoff = item => {
                    const targetId = String(item?.videoId || modal.activeVideoId || '');
                    if (!/^[\w-]{11}$/.test(targetId) || modal.closed) return;
                    modal.clearResumePrompt?.();
                    modal.dismissYouTubeHandoff();
                    const selected = item || { videoId: targetId, label: variantName(targetId) };
                    modal.setCurrentVideo(selected);
                    if (!modal.deferredVideoIds.has(targetId)) {
                        modal.deferredVideoIds.add(targetId);
                        modal.deferredVideos.push(selected);
                    }
                    youtubeHandoffVideoId = targetId;
                    modal.youtubeHandoffActive = true;
                    modal.youtubeHandoffCancelled = false;
                    handoffPreviewImage.src = 'https://i.ytimg.com/vi/' + targetId + '/hqdefault.jpg';
                    handoffPreviewTitle.textContent = selected.label || currentVideoLabel.textContent || 'Video';
                    handoffPreview.style.display = 'flex';
                    autoplayRow.style.display = 'none';
                    mediaControls.style.display = 'none';
                    youtubeHandoffRow.style.display = 'flex';
                    cancelYouTubeOpen.style.display = '';
                    youtubeHandoffLabel.textContent = 'OPENING IN YOUTUBE · 5S';
                    modal.setPlayerStatus?.('');
                    modal.renderVariantChoices?.();
                    let secondsRemaining = 5;
                    modal.youtubeHandoffTimer = window.setInterval(() => {
                        secondsRemaining -= 1;
                        if (secondsRemaining <= 0) {
                            modal.navigateToYouTube();
                            return;
                        }
                        youtubeHandoffLabel.textContent = 'OPENING IN YOUTUBE · ' + secondsRemaining + 'S';
                    }, 1000);
                };
                youtubeBrandButton.addEventListener('click', () => modal.navigateToYouTube());
                openYouTubeNow.addEventListener('click', () => modal.navigateToYouTube());
                cancelYouTubeOpen.addEventListener('click', () => modal.cancelYouTubeHandoff());
                previousYouTubeButton.addEventListener('click', () => modal.selectRelatedVideoByOffset?.(-1));
                nextYouTubeButton.addEventListener('click', () => modal.selectRelatedVideoByOffset?.(1));
                handoffPreview.addEventListener('click', () => {
                    if (modal.youtubeHandoffActive) {
                        modal.startYouTubeHandoff({ videoId: modal.activeVideoId, label: currentVideoLabel.textContent });
                    }
                });
                modal.setCurrentVideo = item => {
                    if (!item?.videoId) return;
                    if (modal.activeVideoId !== item.videoId) {
                        modal.saveResumePosition?.();
                        modal.clearResumePrompt?.();
                    }
                    modal.activeVideoId = item.videoId;
                    modal.resumeAppliedVideoId = '';
                    const labelText = item.label || variantName(item.videoId);
                    currentVideoLabel.textContent = labelText;
                    currentVideoThumb.src = 'https://i.ytimg.com/vi/' + item.videoId + '/mqdefault.jpg';
                    currentVideoThumb.alt = 'Thumbnail for ' + labelText;
                    handoffPreviewImage.src = 'https://i.ytimg.com/vi/' + item.videoId + '/hqdefault.jpg';
                    handoffPreviewImage.alt = 'Thumbnail for ' + labelText;
                    handoffPreviewTitle.textContent = labelText;
                    openOnYouTube.href = 'https://www.youtube.com/watch?v=' + item.videoId;
                };
                modal.selectRelatedVideoByOffset = offset => {
                    if (variantChoices.length < 2) return false;
                    const currentIndex = variantChoices.findIndex(item => item.videoId === modal.activeVideoId);
                    if (currentIndex < 0) return false;
                    const targetIndex = (currentIndex + offset + variantChoices.length) % variantChoices.length;
                    const target = variantChoices[targetIndex];
                    if (modal.deferredVideoIds.has(target.videoId)) {
                        modal.startYouTubeHandoff(target);
                        return true;
                    }
                    modal.dismissYouTubeHandoff?.();
                    modal.playbackQueue = variantChoices.slice(targetIndex + 1);
                    modal.setCurrentVideo(target);
                    modal.renderVariantChoices?.();
                    modal.changePlayerVideo(target);
                    return true;
                };
                let resumeStudentKey = 'guest';
                try {
                    resumeStudentKey = String(window.studentName || window.localStorage.getItem('tracker_student_name') || 'guest').trim().toLowerCase() || 'guest';
                } catch (_) {}
                const resumeStorageKey = id => 'homework_video_resume_v1_' + encodeURIComponent(resumeStudentKey) + '_' + id;
                modal.readResumePosition = id => {
                    try {
                        const saved = JSON.parse(window.localStorage.getItem(resumeStorageKey(id)) || 'null');
                        if (!saved || saved.videoId !== id) return null;
                        return {
                            videoId: id,
                            position: Math.max(0, Number(saved.position) || 0),
                            duration: Math.max(0, Number(saved.duration) || 0)
                        };
                    } catch (_) { return null; }
                };
                modal.clearSavedResumePosition = id => {
                    try { window.localStorage.removeItem(resumeStorageKey(id)); } catch (_) {}
                };
                modal.clearResumePrompt = () => {
                    if (modal.resumePromptTimer) window.clearTimeout(modal.resumePromptTimer);
                    modal.resumePromptTimer = 0;
                    startOverButton.style.display = 'none';
                };
                modal.showResumePrompt = () => {
                    modal.clearResumePrompt();
                    startOverButton.style.display = 'block';
                    modal.resumePromptTimer = window.setTimeout(() => {
                        startOverButton.style.display = 'none';
                        modal.resumePromptTimer = 0;
                    }, 10000);
                };
                modal.tryResumeCurrentVideo = () => {
                    if (!modal.playerReady || !modal.player || modal.youtubeHandoffActive || modal.isVideoAd || modal.isAdPlayingNow?.()) return 'waiting';
                    const id = modal.playerVideoId;
                    if (!/^[\w-]{11}$/.test(String(id || '')) || modal.activeVideoId !== id) return 'waiting';
                    if (modal.resumeAppliedVideoId === id) return 'done';
                    const saved = modal.readResumePosition(id);
                    if (!saved) {
                        modal.resumeAppliedVideoId = id;
                        return 'none';
                    }
                    try {
                        const currentUrl = String(modal.player.getVideoUrl?.() || '');
                        const actualId = currentUrl.match(/[?&]v=([\w-]{11})/)?.[1];
                        if (actualId && actualId !== id) return 'waiting';
                    } catch (_) {}
                    let duration = 0;
                    try { duration = Number(modal.player.getDuration?.()) || 0; } catch (_) {}
                    if (!duration) return 'waiting';
                    if (saved.position <= 20 || duration - saved.position <= 20) {
                        modal.clearSavedResumePosition(id);
                        modal.resumeAppliedVideoId = id;
                        return 'invalid';
                    }
                    modal.resumeAppliedVideoId = id;
                    modal.resumeSeekingUntil = Date.now() + 2000;
                    modal.player.seekTo(saved.position, true);
                    modal.player.playVideo();
                    modal.showResumePrompt();
                    return 'resumed';
                };
                modal.saveResumePosition = () => {
                    if (modal.closed || modal.youtubeHandoffActive || !modal.playerReady || !modal.player) return;
                    const id = modal.playerVideoId;
                    if (!/^[\w-]{11}$/.test(String(id || '')) || modal.activeVideoId !== id) return;
                    try {
                        const url = String(modal.player.getVideoUrl?.() || '');
                        const actualId = url.match(/[?&]v=([\w-]{11})/)?.[1];
                        if (actualId && actualId !== id) return;
                    } catch (_) {}
                    const resumeState = modal.tryResumeCurrentVideo();
                    if (resumeState === 'waiting' || resumeState === 'resumed') return;
                    if (Date.now() < Number(modal.resumeSeekingUntil || 0)) return;
                    let position = 0;
                    let duration = 0;
                    try {
                        position = Number(modal.player.getCurrentTime?.()) || 0;
                        duration = Number(modal.player.getDuration?.()) || 0;
                    } catch (_) {}
                    const saved = modal.readResumePosition(id);
                    duration = duration || saved?.duration || 0;
                    if (!duration) return;
                    if (position <= 20 || duration - position <= 20) {
                        modal.clearSavedResumePosition(id);
                        return;
                    }
                    try {
                        window.localStorage.setItem(resumeStorageKey(id), JSON.stringify({
                            videoId: id,
                            position,
                            duration,
                            updatedAt: Date.now()
                        }));
                    } catch (_) {}
                };
                modal.startOverCurrentVideo = () => {
                    const id = modal.playerVideoId;
                    modal.clearResumePrompt();
                    modal.clearSavedResumePosition(id);
                    modal.resumeAppliedVideoId = id;
                    modal.resumeSeekingUntil = Date.now() + 2000;
                    if (modal.player && typeof modal.player.seekTo === 'function') {
                        modal.player.seekTo(0, true);
                        modal.player.playVideo?.();
                    }
                    modal.setVideoPaused(false);
                    modal.setPlayerStatus?.('');
                };
                modal.changePlayerVideo = item => {
                    if (!item?.videoId || !modal.playerReady || !modal.player) return false;
                    modal.saveResumePosition();
                    modal.clearResumePrompt();
                    modal.playerVideoId = item.videoId;
                    modal.resumeAppliedVideoId = '';
                    modal.setVideoPaused(false);
                    modal.setVideoSwitching(true);
                    modal.setPlayerStatus?.('PLAYING NEXT VIDEO…');
                    modal.setVideoBuffering(true);
                    modal.player.loadVideoById(item.videoId);
                    return true;
                };
                modal.clearResumeTimers = () => {
                    if (modal.resumeSaveTimer) window.clearInterval(modal.resumeSaveTimer);
                    if (modal.resumePromptTimer) window.clearTimeout(modal.resumePromptTimer);
                    modal.resumeSaveTimer = 0;
                    modal.resumePromptTimer = 0;
                    if (modal.bufferingStatusTimer) window.clearTimeout(modal.bufferingStatusTimer);
                    if (modal.adCheckTimer) window.clearInterval(modal.adCheckTimer);
                    modal.bufferingStatusTimer = 0;
                    modal.adCheckTimer = 0;
                    startOverButton.style.display = 'none';
                    if (modal.resumePageHideHandler) window.removeEventListener?.('pagehide', modal.resumePageHideHandler);
                    if (modal.resumeVisibilityHandler) document.removeEventListener('visibilitychange', modal.resumeVisibilityHandler);
                };
                modal.resumePageHideHandler = () => modal.saveResumePosition();
                modal.resumeVisibilityHandler = () => {
                    if (document.visibilityState === 'hidden') modal.saveResumePosition();
                };
                window.addEventListener?.('pagehide', modal.resumePageHideHandler);
                document.addEventListener('visibilitychange', modal.resumeVisibilityHandler);
                startOverButton.addEventListener('click', () => modal.startOverCurrentVideo());
                modal.resumeSaveTimer = window.setInterval(() => {
                    modal.tryResumeCurrentVideo();
                    modal.saveResumePosition();
                }, 5000);
                modal.handleUnplayableVideo = ({ canContinue = true } = {}) => {
                    const failedVideo = variantChoices.find(item => item.videoId === modal.activeVideoId) || {
                        videoId: modal.activeVideoId,
                        label: variantName(modal.activeVideoId)
                    };
                    if (!modal.deferredVideoIds.has(failedVideo.videoId)) {
                        modal.deferredVideoIds.add(failedVideo.videoId);
                        modal.deferredVideos.push(failedVideo);
                    }
                    modal.setVideoPaused(false);
                    modal.setVideoSwitching(false);
                    modal.setPlayerStatus?.('');
                    if (canContinue && modal.autoplayNext && modal.playNextRelatedVideo?.()) return;
                    modal.startYouTubeHandoff(failedVideo);
                };
                modal.setVideoBuffering(true);


                if (hasVariantChoices) {
                    const variantSection = document.createElement('section');
                    variantSection.style.cssText = 'margin:0;padding:9px;border:1px solid var(--ui-border);border-radius:15px;background:linear-gradient(140deg,var(--ui-surface-raised),var(--ui-surface-soft));';
                    const variantSectionHeader = document.createElement('div');
                    variantSectionHeader.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 1px 8px;';
                    const variantHeading = document.createElement('span');
                    variantHeading.textContent = 'Other related videos';
                    variantHeading.style.cssText = 'color:var(--ui-text);font:800 12px/1.2 sans-serif;letter-spacing:-.01em;';
                    const variantCount = document.createElement('span');
                    variantCount.style.cssText = 'color:var(--ui-muted);font:700 8px/1.2 sans-serif;text-align:right;';
                    variantSectionHeader.append(variantHeading, variantCount);
                    const variantStrip = document.createElement('div');
                    variantStrip.setAttribute('role', 'group');
                    variantStrip.setAttribute('aria-label', 'Choose another related video');
                    variantStrip.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(148,163,184,.45) transparent;-webkit-overflow-scrolling:touch;';

                    const renderVariantChoices = () => {
                        const alternatives = variantChoices.filter(item => item.videoId !== modal.activeVideoId);
                        const hasMoreToScroll = alternatives.length > 6;
                        variantCount.textContent = hasMoreToScroll ? `${alternatives.length} videos · scroll for more ↓` : `${alternatives.length} ${alternatives.length === 1 ? 'video' : 'videos'}`;
                        variantStrip.style.maxHeight = hasMoreToScroll ? `${Math.max(120, Math.min(202, window.innerHeight - playerHeight - 154))}px` : 'none';
                        variantStrip.style.overflowY = hasMoreToScroll ? 'auto' : 'visible';
                        variantStrip.replaceChildren();
                        alternatives.forEach(item => {
                            const idx = variantChoices.indexOf(item);
                            const labelText = item.label || `Option ${idx + 1}`;
                            const button = document.createElement('button');
                            button.type = 'button';
                            button.setAttribute('aria-label', `Switch to ${labelText}`);
                            button.style.cssText = 'min-width:0;display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:4px;border:1px solid var(--ui-border);border-radius:10px;background:linear-gradient(150deg,var(--ui-surface-raised),var(--ui-surface));color:var(--ui-text);text-align:left;';
                            const thumbnailFrame = document.createElement('span');
                            thumbnailFrame.style.cssText = 'position:relative;display:block;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:6px;background:#020617;';
                            const thumb = document.createElement('img');
                            thumb.src = `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`;
                            thumb.alt = '';
                            thumb.loading = 'lazy';
                            thumb.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover;';
                            const playMark = document.createElement('span');
                            playMark.textContent = '▶';
                            playMark.style.cssText = 'position:absolute;right:4px;bottom:4px;display:grid;width:16px;height:16px;place-items:center;border-radius:50%;background:rgba(220,38,38,.94);color:#fff;font:900 7px/1 sans-serif;';
                            thumbnailFrame.append(thumb, playMark);
                            const label = document.createElement('span');
                            label.textContent = labelText;
                            label.style.cssText = 'display:-webkit-box;min-height:21px;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:2;word-break:break-word;color:var(--ui-text);font:750 8px/1.2 sans-serif;';
                            button.append(thumbnailFrame, label);
                            button.addEventListener('click', () => {
                                if (modal.deferredVideoIds.has(item.videoId)) {
                                    modal.startYouTubeHandoff(item);
                                    return;
                                }
                                modal.dismissYouTubeHandoff?.();
                                const selectedIndex = variantChoices.indexOf(item);
                                modal.playbackQueue = selectedIndex >= 0 ? variantChoices.slice(selectedIndex + 1) : [];
                                modal.setCurrentVideo(item);
                                modal.renderVariantChoices?.();
                                modal.changePlayerVideo(item);
                            });
                            variantStrip.appendChild(button);
                        });
                    };
                    modal.playNextRelatedVideo = () => {
                        while (modal.playbackQueue.length) {
                            const next = modal.playbackQueue.shift();
                            if (!next || modal.deferredVideoIds.has(next.videoId)) continue;
                            if (!modal.playerReady || !modal.player || typeof modal.player.loadVideoById !== 'function') return false;
                            modal.dismissYouTubeHandoff?.();
                            modal.setCurrentVideo(next);
                            modal.renderVariantChoices?.();
                            modal.changePlayerVideo(next);
                            return true;
                        }
                        const deferredVideo = modal.deferredVideos[0];
                        if (deferredVideo) {
                            modal.startYouTubeHandoff(deferredVideo);
                            return true;
                        }
                        return false;
                    };
                    modal.renderVariantChoices = renderVariantChoices;
                    renderVariantChoices();
                    variantSection.append(variantSectionHeader, variantStrip);
                    panel.append(closeButtonWrap, playerSurface, currentVideoName, autoplayRow, youtubeHandoffRow, variantSection);
                } else {
                    panel.append(closeButtonWrap, playerSurface, currentVideoName, autoplayRow, youtubeHandoffRow);
                }
                overlay.appendChild(panel);
                document.body.appendChild(overlay);
                document.body.style.overflow = 'hidden';
                window.syncWeatherVideoCutout?.();
                window.SceneActivity?.refresh?.();
                document.addEventListener('keydown', modal.onKeyDown);

                window.ensureHomeworkYouTubeAPI().then(YT => {
                    if (modal.closed || !playerHost.isConnected) return;
                    modal.player = new YT.Player(playerHost, {
                        width: playerWidth, height: playerHeight, videoId,
                        playerVars: { autoplay: 1, controls: 1, playsinline: 1, rel: 0, enablejsapi: 1, origin: window.location.origin },
                        events: {
                            onReady: event => {
                                if (modal.closed) return;
                                modal.playerReady = true;
                                const iframe = event.target.getIframe();
                                // YT.Player replaces the host div with its iframe, so
                                // size the actual iframe directly (not the removed host).
                                if (iframe) iframe.style.cssText = `display:block;width:100%;height:${playerHeight}px;max-height:75vh;border:0;border-radius:10px;`;
                                modal.playerVideoId = modal.activeVideoId;
                                modal.resumeAppliedVideoId = '';
                                if (modal.activeVideoId !== videoId) event.target.loadVideoById(modal.activeVideoId);
                                else {
                                    const resumeState = modal.tryResumeCurrentVideo?.();
                                    if (resumeState !== 'resumed') event.target.playVideo();
                                }
                                modal.setPlayerStatus?.('STARTING VIDEO…');
                            },
                            onStateChange: event => {
                                if (modal.closed) return;
                                if (event.data === YT.PlayerState.ENDED) {
                                    modal.clearResumePrompt?.();
                                    modal.clearSavedResumePosition?.(modal.playerVideoId);
                                    modal.setVideoPaused(false);
                                    if (!modal.autoplayNext || !modal.playNextRelatedVideo?.()) {
                                        modal.setVideoSwitching(false);
                                        modal.setPlayerStatus?.('VIDEO ENDED');
                                    }
                                }
                                else if (event.data === YT.PlayerState.PAUSED) { modal.setVideoPaused(true); modal.setPlayerStatus?.('VIDEO PAUSED'); }
                                else if (event.data === YT.PlayerState.PLAYING) {
                                    if (modal.isAdPlayingNow?.()) {
                                        modal.setVideoSwitching(false);
                                        modal.setVideoPaused(false);
                                        modal.setVideoAd(true);
                                    } else {
                                        modal.setVideoAd(false);
                                        modal.tryResumeCurrentVideo?.();
                                        modal.setVideoSwitching(false);
                                        modal.setVideoPaused(false);
                                        modal.setPlayerStatus?.('');
                                    }
                                }
                                else if (event.data === YT.PlayerState.BUFFERING) {
                                    if (modal.isAdPlayingNow?.()) modal.setVideoAd(true);
                                    else { modal.setVideoBuffering(true); modal.setPlayerStatus?.('VIDEO LOADING…'); }
                                }
                                else if (event.data === YT.PlayerState.UNSTARTED && modal.isAdPlayingNow?.()) {
                                    modal.setVideoAd(true);
                                }
                            },
                            onError: () => {
                                if (modal.closed) return;
                                modal.setVideoPaused(false);
                                modal.handleUnplayableVideo();
                            }
                        }
                    });
                }).catch(() => {
                    if (!modal.closed) {
                        modal.handleUnplayableVideo({ canContinue: false });
                    }
                });
            };
            
            window.cleanupDownloadYouTubeCarousel = function() {
                const carousel = document.getElementById('dl-youtube-carousel');
                if (carousel && carousel._downloadCarouselCleanup) carousel._downloadCarouselCleanup();
            };
            window.initDownloadYouTubeCarousel = function() {
                const root = document.getElementById('download-modal');
                const carousel = root && root.querySelector('#dl-youtube-carousel');
                if (!carousel) return;
                const slides = Array.from(carousel.querySelectorAll('.slide-wrapper'));
                if (!slides.length) return;
                let index = 0, timer = null, paused = false;
                const schedule = () => {
                    clearTimeout(timer);
                    if (!paused && slides.length > 1) timer = setTimeout(() => show((index + 1) % slides.length), 5200);
                };
                const show = nextIndex => {
                    if (nextIndex < 0 || nextIndex >= slides.length) return;
                    slides.forEach((s, i) => s.classList.toggle('is-active-slide', i === nextIndex));
                    const img = slides[nextIndex].querySelector('img');
                    if (img) {
                        if (!img.getAttribute('src') && img.dataset.slideSrc) img.src = img.dataset.slideSrc;
                        if (img.complete && img.naturalWidth) {
                            if (window.onHwSlideImgLoad) window.onHwSlideImgLoad(img);
                            else { img.classList.remove('opacity-0'); img.closest('.slide-wrapper')?.querySelector('.dl-thumb-loader')?.remove(); }
                        }
                    }
                    index = nextIndex;
                    const counter = root.querySelector('[data-download-yt-count]');
                    if (counter) counter.textContent = `${index + 1}/${slides.length}`;
                    schedule();
                };
                carousel._slideController = {
                    pauseForVideo: () => { paused = true; clearTimeout(timer); timer = null; },
                    resumeAfterVideo: (delayMs = 3500) => {
                        if (!paused || !carousel.isConnected) return;
                        paused = false;
                        clearTimeout(timer);
                        timer = setTimeout(() => { if (!paused && carousel.isConnected) schedule(); }, Math.max(0, Number(delayMs) || 0));
                    }
                };
                root.querySelector('[data-download-yt-prev]')?.addEventListener('click', () => show((index - 1 + slides.length) % slides.length));
                root.querySelector('[data-download-yt-next]')?.addEventListener('click', () => show((index + 1) % slides.length));
                let swipeX = 0, swipeY = 0, swiping = false;
                carousel.addEventListener('touchstart', e => {
                    if (e.touches.length === 1) { swipeX = e.touches[0].clientX; swipeY = e.touches[0].clientY; swiping = false; }
                }, { passive: true });
                carousel.addEventListener('touchmove', e => {
                    if (slides.length < 2 || e.touches.length !== 1) return;
                    const dx = e.touches[0].clientX - swipeX, dy = e.touches[0].clientY - swipeY;
                    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { swiping = true; e.preventDefault(); }
                }, { passive: false });
                carousel.addEventListener('touchend', e => {
                    if (slides.length < 2 || !e.changedTouches.length) return;
                    const dx = swipeX - e.changedTouches[0].clientX, dy = swipeY - e.changedTouches[0].clientY;
                    if (Math.abs(dx) > 24 && (swiping || Math.abs(dx) > Math.abs(dy))) {
                        carousel.dataset.justSwiped = '1';
                        setTimeout(() => delete carousel.dataset.justSwiped, 350);
                        show(dx > 0 ? (index + 1) % slides.length : (index - 1 + slides.length) % slides.length);
                    }
                    swiping = false;
                }, { passive: true });
                carousel._downloadCarouselCleanup = () => { paused = true; clearTimeout(timer); delete carousel._slideController; };
                show(0);
            };

            // ================= DATA SYNC FIX, LOGIC ROUTING & FINAL UI =================
            window.hwSubjectMatches = function(a, b) {
                const sA = String(a || '').trim().toLowerCase();
                const sB = String(b || '').trim().toLowerCase();
                if (!sA || !sB) return false;
                if (sA === sB || sA.includes(sB) || sB.includes(sA)) return true;
                if (typeof window.resolveSubject === 'function') {
                    const rA = window.resolveSubject(a);
                    const rB = window.resolveSubject(b);
                    if (rA?.key && rA.key !== 'unknown' && rA.key === rB?.key) return true;
                }
                return false;
            };
            window.queuePendingHomeworkRedirect = function(subjectName, rowIndex, titleHint) {
                if (!subjectName) return;
                window._pendingHomeworkTarget = {
                    subject: String(subjectName || ''),
                    rowIndex: Number(rowIndex) || 0,
                    titleHint: String(titleHint || '').trim(),
                    expiresAt: Date.now() + 25000
                };
            };
            window.isPendingHomeworkForSubject = function(subjectName) {
                const t = window._pendingHomeworkTarget;
                return Boolean(t && t.expiresAt > Date.now() && window.hwSubjectMatches(t.subject, subjectName));
            };
            window.focusTargetHomeworkCard = function(subjectName, safeID, hwContainer) {
                const target = window._pendingHomeworkTarget;
                if (!target || target.expiresAt <= Date.now() || !window.hwSubjectMatches(target.subject, subjectName)) return false;
                const root = hwContainer || document.getElementById(`hw-list-${safeID}`);
                if (!root) return false;
                let card = target.rowIndex > 0 ? document.getElementById(`hw-card-${safeID}-${target.rowIndex}`) : null;
                if (!card && target.titleHint) {
                    const needle = target.titleHint.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
                    const cards = root.querySelectorAll('[id^="hw-card-"]');
                    for (let k = 0; k < cards.length; k++) {
                        const titleEl = cards[k].querySelector('.hw-card-title');
                        const hay = String((titleEl ? titleEl.textContent : cards[k].textContent) || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
                        if (needle && hay.includes(needle)) { card = cards[k]; break; }
                    }
                }
                if (!card) card = root.querySelector('[id^="hw-card-"]');
                window._pendingHomeworkTarget = null;
                const hwBento = document.getElementById(`bento-homework-${safeID}`);
                if (hwBento) hwBento.dataset.openOnLoad = 'false';
                if (!card) return false;

                window.toggleHomeworkCard?.(card, true);

                window.setTimeout(() => {
                    if (!card.isConnected) return;
                    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    card.classList.remove('hw-card-notice-blink');
                    void card.offsetWidth;
                    card.classList.add('hw-card-notice-blink');
                    clearTimeout(card._hwBlinkTimer);
                    card._hwBlinkTimer = window.setTimeout(() => {
                        if (card.isConnected) card.classList.remove('hw-card-notice-blink');
                    }, 1950);
                    window.SharedJumpTop?.schedule?.();
                }, 90);
                return true;
            };
            window.fetchAndRenderHomework = function(subjectName, safeID) {
                const sheetCSV = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTqsWVwkzMK3Q3rgy9o-VKdgiM2kLS4M2Mci5eqkJhDc7zS7P7bYxTXN5Khra9axNMD59WkPvzjz1jC/pub?output=csv";
                const hwCacheKey = 'tracker_hw_csv_cache_v1';
                const hwContainer = document.getElementById(`hw-list-${safeID}`);
                const hwLoader = document.getElementById(`hw-loader-${safeID}`);
                if(!hwContainer || !hwLoader) return;
                
                const readCachedHomeworkCsv = () => { try { return localStorage.getItem(hwCacheKey) || ''; } catch { return ''; } };
                const saveCachedHomeworkCsv = text => { try { if (text && text.length > 20) localStorage.setItem(hwCacheKey, text); } catch {} };
                const fetchSheetCsv = () => {
                    const freshUrl = new URL(sheetCSV, location.href);
                    freshUrl.searchParams.set('_sync', Date.now().toString(36));
                    const req = typeof window.trackerFetchWithTimeout === 'function'
                        ? window.trackerFetchWithTimeout(freshUrl.href, { cache: 'no-store' }, 12000)
                        : fetch(freshUrl.href, { cache: 'no-store' });
                    return req.then(res => {
                        if (!res.ok) throw new Error('HTTP ' + res.status);
                        return res.text();
                    }).then(text => { saveCachedHomeworkCsv(text); return text; });
                };

                (navigator.onLine === false && readCachedHomeworkCsv()
                    ? Promise.resolve(readCachedHomeworkCsv())
                    : fetchSheetCsv().catch(err => {
                        const cached = readCachedHomeworkCsv();
                        if (cached) return cached;
                        throw err;
                    }))
                .then(csvText => {
                    hwContainer._lastCsv = String(csvText || '').trim();
                    const ownerPopup = document.getElementById('subject-overview-popup');
                    if (ownerPopup && !ownerPopup._hwLiveSyncBound) {
                        ownerPopup._hwLiveSyncBound = true;
                        ownerPopup._hwLivePollTimer = window.SceneActivity?.setVisibleInterval?.(ownerPopup, () => {
                            if (!hwContainer.isConnected || navigator.onLine === false) return;
                            fetchSheetCsv().then(freshCsv => {
                                const freshNorm = String(freshCsv || '').trim();
                                if (freshNorm && freshNorm !== hwContainer._lastCsv && hwContainer.isConnected) {
                                    window.fetchAndRenderHomework(subjectName, safeID);
                                }
                            }).catch(() => {});
                        }, 75000);
                    }
                    const prevExpandedIds = [...hwContainer.querySelectorAll('.hw3-card')]
                        .filter(cardEl => {
                            const det = cardEl.querySelector('[id^="hw-details-"]');
                            return cardEl.classList.contains('is-hw-expanded') || (det && !det.classList.contains('hidden'));
                        })
                        .map(cardEl => cardEl.id)
                        .filter(Boolean);
                    const data = window.parseCSVData(csvText);
                    window.hwTimers.forEach(t => {
                        if (typeof t === 'number') clearInterval(t);
                        else window.SceneActivity?.clearVisibleInterval(t);
                    });
                    window.hwTimers = [];
                    window.homeworkChapterMeta = (window.homeworkChapterMeta || []).filter(meta => meta.subjectKey !== String(subjectName || '').normalize('NFKC').toLowerCase().replace(/[\s_-]/g, ''));
                    const metadataSubjectKey = String(subjectName || '').normalize('NFKC').toLowerCase().replace(/[\s_-]/g, '');
                    let validHomeworks = [];
                    

                    for(let i = 1; i < data.length; i++) {
                        let row = data[i]; 
                        if(row.length < 5) continue; 
                        if (/^tt\d{6,10}\b/i.test(String(row[0] || '').trim())) continue;
                        
                        const subjectCell = window.parseHomeworkLabel(row[0], 'Subject');
                        let rSubj = subjectCell.custom ? subjectCell.label : subjectCell.value;
                        if(!rSubj) continue; // On/Off Switch: Blank hone par pura row ignore hoga
                        
                        if(window.hwSubjectMatches ? window.hwSubjectMatches(rSubj, subjectName) : (String(rSubj).toLowerCase().includes(String(subjectName).toLowerCase()) || String(subjectName).toLowerCase().includes(String(rSubj).toLowerCase()))) {
                            
                            
                            let expRaw = row[11] ? row[11].trim() : ""; 
                            let uploadRaw = row[12] ? row[12].trim() : ""; // NAYA: Column M (Upload Date)
                            let chName = window.cleanTrackerMetadata(row[2], 'chapterName');
                            const metadataChapterNumber = window.parseHomeworkLabel(row[1], 'Chapter', 'chapterNumber').value;
                            const metadataChapterKey = metadataChapterNumber.normalize('NFKC').toLowerCase().replace(/[\s_-]/g, '');
                            const metadataTopic = window.parseHomeworkLabel(row[4], 'Topic', 'topic').value;
                            if (metadataChapterNumber || chName) {
                                let existingMeta = window.homeworkChapterMeta.find(meta => meta.subjectKey === metadataSubjectKey && ((metadataChapterKey && meta.chapterKey === metadataChapterKey) || (chName && meta.chapterName === chName)));
                                if (!existingMeta) {
                                    existingMeta = { subject: subjectName, subjectKey: metadataSubjectKey, chapterNumber: metadataChapterNumber, chapterKey: metadataChapterKey, chapterName: chName, topic: metadataTopic };
                                    window.homeworkChapterMeta.push(existingMeta);
                                } else {
                                    existingMeta.chapterNumber = existingMeta.chapterNumber || metadataChapterNumber;
                                    existingMeta.chapterKey = existingMeta.chapterKey || metadataChapterKey;
                                    existingMeta.chapterName = existingMeta.chapterName || chName;
                                    if (metadataTopic && !existingMeta.topic.split(/\r?\n/).includes(metadataTopic)) {
                                        existingMeta.topic = [existingMeta.topic, metadataTopic].filter(Boolean).join('\n');
                                    }
                                }
                            }
                            let targetTime = NaN;
                            let exactExpiryStr = "";
                            if (expRaw) {
                                const parsedExp = window.parseTrackerSheetDateTime(expRaw, 23, 59, 0);
                                if (parsedExp) {
                                    targetTime = parsedExp.timestamp;
                                    exactExpiryStr = parsedExp.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + " | " + parsedExp.date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
                                }
                            }
                            
                            if (!isNaN(targetTime) && targetTime < Date.now()) continue;
                            
                            // NAYA: Smart Backup Logic & Date Parsing
                            let trackKey = 'hw_' + safeID + '_' + chName.replace(/\s+/g, '').substring(0,8);
                            let finalDateStr = uploadRaw;
                            if (!finalDateStr) {
                                finalDateStr = localStorage.getItem(trackKey);
                                if (!finalDateStr) {
                                    finalDateStr = new Date().toLocaleDateString('en-GB'); // DD/MM/YYYY format
                                    localStorage.setItem(trackKey, finalDateStr);
                                }
                            }
                            
                            const parsedUpload = window.parseTrackerSheetDateTime(finalDateStr, 0, 0, 0);
                            const sortTime = parsedUpload ? parsedUpload.timestamp : 0;
                            
                            validHomeworks.push({row: row, subjectName: rSubj, customHomeworkBtnName: (subjectCell.custom && subjectCell.value) ? subjectCell.value.split(/\r?\n/)[0].trim() : '', index: i, targetTime, exactExpiryStr, finalDateStr, sortTime});
                        }
                    }

                    // NAYA: Smart Sort - Newest First strictly (even on single-digit/AM-PM dates or equal timestamps)
                    validHomeworks.sort((a, b) => {
                        const aTime = Number.isFinite(a.sortTime) ? a.sortTime : 0;
                        const bTime = Number.isFinite(b.sortTime) ? b.sortTime : 0;
                        if (bTime !== aTime) return bTime - aTime;
                        return b.index - a.index;
                    });

                    let foundCount = validHomeworks.length;
                    let isMulti = foundCount > 1; 
                    let hwFlashToneCounter = 0;
                    let html = '';
                    let hasHomeworkYouTube = false;

                    validHomeworks.forEach(hwItem => {
                        let row = hwItem.row;
                        let sheetSubjectName = hwItem.subjectName || subjectName;
                        let i = hwItem.index;
                        let targetTime = hwItem.targetTime;
                        let exactExpiryStr = hwItem.exactExpiryStr;
                        
                        let chapterSections = window.parseHomeworkSections(row[1], 'Chapter', 'chapterNumber');
                        let chapterNameSections = window.parseHomeworkSections(row[2], '', 'chapterName');
                        let pageSections = window.parseHomeworkSections(row[3], 'Page No.', 'page');
                        let topicSections = window.parseHomeworkSections(row[4], 'Topic', 'topic');
                        let topicParsed = window.parseHomeworkTopicHierarchy ? window.parseHomeworkTopicHierarchy(row[4]) : { topics: [], exercises: [], looseItems: [], customSections: [] };
                        let chNum = chapterSections[0] ? chapterSections[0].lines[0] : '';
                        let chName = chapterNameSections[0] ? chapterNameSections[0].lines[0] : '';
                        let page = pageSections.map(s => s.value).join(' | ');
                        let topic = topicSections.map(s => s.value).join('\n');
                        let gDocsLink = row[5]; let gDriveLink = row[6]; let fType = row[7]; let tagType = row[8];
                        let gDocsSize = row[9]; let gDriveSize = row[10]; 
                        
                        // NAYA: Column N (Index 13) se Image Link uthana
                        let imgLink = row[13] ? row[13].trim() : ''; 
                        
                                                let docSrc = '';
                        if(gDocsLink && gDocsLink.includes('src=')) {
                            let match = gDocsLink.match(/src="([^"]+)"/);
                            docSrc = match ? match[1] : '';
                        } else { docSrc = gDocsLink; }

                        // NAYA FIX: Auto-Detect if Notes Link is actually a G-Drive PDF/File
                        let docDriveID = window.extractDriveId(docSrc);
                        let isDocActuallyDrive = !!docDriveID;
                        let pdfDirectDL = isDocActuallyDrive ? `https://ankits-cloud.minaserver8457.workers.dev/?id=${docDriveID}&subj=${encodeURIComponent(sheetSubjectName || 'Subject')}` : '';

                        let cardId = `hw-card-${safeID}-${i}`;
                        let timerId = `timer-${safeID}-${i}`;
                        let detailsId = `hw-details-${safeID}-${i}`;
                        let arrowId = `hw-arrow-${safeID}-${i}`;

			let docsArr = String(gDocsLink || '').split('\n').map(s => s.trim()).filter(Boolean);
			let driveArr = String(gDriveLink || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
                        let fTypeArr = String(fType || '').split('\n').map(s => s.trim());
                        let docsSizeArr = String(gDocsSize || '').split('\n').map(s => s.trim());
                        let driveSizeArr = String(gDriveSize || '').split('\n').map(s => s.trim());
                        let normalizeFileType = value => { const raw = String(value || '').trim(); return /^notes$/i.test(raw) ? 'Notes' : raw.replace(/^(\d{3,4})\s*p$/i, '$1P'); };

                        let totalBtns = docsArr.length + driveArr.length;
                        let isSingleActionTile = totalBtns === 1;
                        let canInlinePageBtn = isSingleActionTile && isNaN(targetTime) && pageSections.length === 1;
                        let gridClass = isSingleActionTile ? 'hw3-actions-single' : 'hw3-actions-grid';

                        let inlineBtnHtml = '';
                        let btnHtml = `<div class="${gridClass}">`;
                        let fullTitle = chNum && chName ? `CHAPTER ${chNum}: ${chName}` : chNum ? `CHAPTER ${chNum}` : chName;
                        let safeSubj = subjectName ? subjectName.replace(/'/g, "\\'") : 'Unknown';
                        let safeTitle = fullTitle.replace(/'/g, "\\'");
                        const escHw = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                        const buildHwTile = ({ action, iconClass, badgeClass, label, subLabel, sizeText, isDownload }) => {
                            const verb = isDownload ? 'GET' : 'OPEN';
                            const ctaArrow = isDownload ? 'fa-arrow-down' : 'fa-arrow-up-right-from-square';
                            const lblHtml = `<span class="hw3-btn-lbl hw-file-btn-label" data-rtl-marquee><span data-rtl-track><span data-rtl-item>${escHw(label)}</span></span></span>`;
                            if (canInlinePageBtn) {
                                inlineBtnHtml = `<button type="button" onclick="${action}" class="hw3-btn is-inline${isDownload ? ' is-dl' : ''} active:scale-[0.985]"><span class="hw3-btn-ico ${badgeClass}"><i class="${iconClass}"></i></span><span class="hw3-btn-copy">${lblHtml}<span class="hw3-btn-sub">${escHw(subLabel)}</span></span><span class="hw3-btn-cta${isDownload ? ' is-dl' : ''}"><span>${verb} · ${escHw(sizeText)}</span><i class="fa-solid ${ctaArrow}" aria-hidden="true"></i></span></button>`;
                            }
                            if (isSingleActionTile) {
                                return `<button type="button" onclick="${action}" class="hw3-btn is-single${isDownload ? ' is-dl' : ''} active:scale-[0.985]"><span class="hw3-btn-ico ${badgeClass}"><i class="${iconClass}"></i></span><span class="hw3-btn-copy">${lblHtml}<span class="hw3-btn-sub">${escHw(subLabel)}</span></span><span class="hw3-btn-cta${isDownload ? ' is-dl' : ''}"><span>${verb} · ${escHw(sizeText)}</span><i class="fa-solid ${ctaArrow}" aria-hidden="true"></i></span></button>`;
                            }
                            return `<button type="button" onclick="${action}" class="hw3-btn is-grid${isDownload ? ' is-dl' : ''} active:scale-[0.98]"><div class="hw3-btn-top"><span class="hw3-btn-ico ${badgeClass}"><i class="${iconClass}"></i></span><div class="hw3-btn-copy">${lblHtml}<span class="hw3-btn-sub">${escHw(subLabel)}</span></div></div><div class="hw3-btn-foot${isDownload ? ' is-dl' : ''}"><span>${escHw(sizeText)}</span><span class="hw3-btn-foot-act">${verb} <i class="fa-solid ${isDownload ? 'fa-download' : 'fa-arrow-right'}" aria-hidden="true"></i></span></div></button>`;
                        };

                        const peekFiles = [];
                        docsArr.forEach((link, idx) => {
                            let docSrcUrl = link;
                            if (link.includes('src=')) { let match = link.match(/src="([^"]+)"/); docSrcUrl = match ? match[1] : link; }
                            let docDriveID = window.extractDriveId(docSrcUrl);
                            let isDocActuallyDrive = !!docDriveID;
                            let pdfDirectDL = isDocActuallyDrive ? `https://ankits-cloud.minaserver8457.workers.dev/?id=${docDriveID}&subj=${encodeURIComponent(sheetSubjectName || 'Subject')}` : '';
                            
                            let dSizeStr = docsSizeArr[idx] ? String(docsSizeArr[idx]).toUpperCase() : 'AUTO';
                            const ftInfo = window.parseHomeworkFileTypeCell(fTypeArr[idx] || '', { isGDocsSource: true, isDrivePdf: isDocActuallyDrive });
                            let docsType = normalizeFileType(ftInfo.label) || (isDocActuallyDrive ? 'PDF' : 'Notes');
                            peekFiles.push({ iconClass: ftInfo.iconClass, sizeText: dSizeStr });
                            let docsAction = isDocActuallyDrive ? `window.openPdfNativeModal('${safeTitle}', '${docsSizeArr[idx] || 'PDF'}', '${pdfDirectDL}', '${safeSubj}')` : `window.openGDocsModal('${safeTitle}', '${docsSizeArr[idx] || ''}', '${docSrcUrl}', '', '${safeSubj}')`;
                            let docsTap = encodeURIComponent(JSON.stringify({ subject: subjectName, chapterNumber: chNum, chapterName: chName, pageNumber: page, topic, buttonName: docsType, fileSize: docsSizeArr[idx] || '', buttonSource: 'GDocs_Link' })).replace(/'/g, '%27');
                            docsAction = `window.prepareNotesTrackerMetadata('${docsTap}');` + docsAction;
                            btnHtml += buildHwTile({ action: docsAction, iconClass: ftInfo.iconClass, badgeClass: ftInfo.badgeClass, label: docsType, subLabel: isDocActuallyDrive ? 'Tap to Open' : 'Read Live Notes', sizeText: dSizeStr, isDownload: false });
                        });

                        driveArr.forEach((link, idx) => {
                            const parsedMediaEntry = window.parseMediaEntry(link);
                            const mediaLink = parsedMediaEntry.mediaUrl;
                            let driveID = window.extractDriveId(mediaLink);
                            let directDL = driveID ? `https://ankits-cloud.minaserver8457.workers.dev/?id=${driveID}&subj=${encodeURIComponent(sheetSubjectName || 'Subject')}` : mediaLink;
                            let drvSizeStr = driveSizeArr[idx] ? String(driveSizeArr[idx]).toUpperCase() : 'AUTO';
                            const rawDriveType = (fTypeArr[docsArr.length + idx] !== undefined && fTypeArr[docsArr.length + idx] !== '') ? fTypeArr[docsArr.length + idx] : (fTypeArr[idx] || '');
                            const ftInfo = window.parseHomeworkFileTypeCell(rawDriveType, { isGDocsSource: false, isDrivePdf: false });
                            let fTypeStr = normalizeFileType(ftInfo.label) ? normalizeFileType(ftInfo.label).toUpperCase() : 'FILE';
                            peekFiles.push({ iconClass: ftInfo.iconClass, sizeText: drvSizeStr });
                            let dlSheetMeta = JSON.stringify({ chapterRaw: row[1] || '', chapterNameRaw: row[2] || '', tagType: tagType || '', mediaKind: ftInfo.kind || 'file', mediaSources: parsedMediaEntry.sources || [], trackerMeta: { subject: subjectName || 'Unknown', chapterNumber: chNum, chapterName: chName, pageNumber: page, topic, buttonName: normalizeFileType(ftInfo.label) || 'FILE', fileSize: driveSizeArr[idx] || '', buttonSource: 'GDrive_Link' } });
                            let downloadArgs = [fullTitle, driveSizeArr[idx] || '', fTypeStr, directDL, subjectName || 'Unknown', imgLink || '', dlSheetMeta].map(value => `decodeURIComponent('${encodeURIComponent(String(value)).replace(/'/g, '%27')}')`);
                            let driveAction = `window.openDownloadModal(${downloadArgs.join(',')})`;
                            btnHtml += buildHwTile({ action: driveAction, iconClass: ftInfo.iconClass, badgeClass: ftInfo.badgeClass || 'is-dl', label: fTypeStr, subLabel: 'Save to Device', sizeText: drvSizeStr, isDownload: true });
                        });

                        btnHtml += '</div>';
                        if (canInlinePageBtn && inlineBtnHtml) btnHtml = '';

                        const formatChapterSec = sec => {
                            const hasLabel = sec.custom ? Boolean(sec.label) : true;
                            const prefix = sec.custom ? (sec.label ? escHw(sec.label) + ' ' : '') : 'CH. ';
                            const icon = hasLabel ? '<i class="fa-solid fa-bookmark text-[8px] opacity-85" aria-hidden="true"></i> ' : '';
                            return `${icon}<span>${prefix}${sec.lines.map(escHw).join('<br>')}</span>`;
                        };
                        let chapterFirstHtml = chapterSections.length ? `<span class="hw3-seg-ch">${formatChapterSec(chapterSections[0])}</span>` : '';
                        let chapterExtraHtml = chapterSections.length > 1
                            ? `<div class="hw3-ch-extra-list">${chapterSections.slice(1).map(sec => `<div class="hw3-ch-extra">${formatChapterSec(sec)}</div>`).join('')}</div>`
                            : '';
                        let chapterNameHtml = chapterNameSections.map((sec, idx) => {
                            const labelHtml = sec.label
                                ? `<span class="hw3-title-kicker">${escHw(sec.label)}</span>`
                                : '';
                            const gapBottom = idx === chapterNameSections.length - 1 ? 'mb-0' : 'mb-1';
                            return `<div class="${gapBottom}">${labelHtml}<h4 class="hw-card-title hw3-title">${sec.lines.map(escHw).join('<br>')}</h4></div>`;
                        }).join('');

                        let contentClass = isMulti ? 'hidden' : '';
                        let headerCursor = isMulti ? 'cursor-pointer active:scale-[0.99]' : '';
                        let txtId = `hw-txt-${safeID}-${i}`;
                        let toggleScript = isMulti ? `onclick="window.toggleHomeworkCard?.('${cardId}', undefined, event)"` : '';
                        const hwFlashEntries = window.parseFlashEntries ? window.parseFlashEntries(row[14]) : String(row[14] ?? '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ text, iconUrl: '' }));
                        const firstHwFlash = hwFlashEntries[0] || null;
                        const hasHwFlash = hwFlashEntries.length > 0;
                        const hwFlashTone = hasHwFlash ? ((hwFlashToneCounter++) % 6) : -1;
                        const hwFlashPillHtml = hasHwFlash
                            ? `<div class="hw-flash-bar pointer-events-auto"${hwFlashEntries.length > 1 ? ` data-flash-items="${escHw(JSON.stringify(hwFlashEntries))}"` : ''} onclick="event.stopPropagation();"><img class="hw-flash-thumb"${firstHwFlash.iconUrl ? ` src="${escHw(firstHwFlash.iconUrl)}"` : ' hidden'} alt="" loading="lazy" decoding="async" onerror="this.hidden=true"><span class="hw-flash-slot" data-rtl-marquee><span class="hw-flash-track" data-rtl-track><span class="hw-flash-item" data-rtl-item>${escHw(firstHwFlash.text)}</span></span></span></div>`
                            : '';

                        let topicHtml = '';
                        const topicBlocksArr = [];
                        if (topicParsed.topics.length) {
                            const totalSub = topicParsed.topics.reduce((n, t) => n + t.subtopics.length, 0);
                            const countText = totalSub > 0
                                ? `${topicParsed.topics.length} ${topicParsed.topics.length === 1 ? 'Topic' : 'Topics'} · ${totalSub} ${totalSub === 1 ? 'Subtopic' : 'Subtopics'}`
                                : `${topicParsed.topics.length} ${topicParsed.topics.length === 1 ? 'Topic' : 'Topics'}`;
                            const itemsHtml = topicParsed.topics.map((tp, tIdx) => {
                                const subHtml = tp.subtopics.length
                                    ? `<div class="hw3-subtopic-list">${tp.subtopics.map(st => `<div class="hw3-subtopic-row"><span class="hw3-sub-mark" aria-hidden="true">›</span><span class="hw3-sub-txt">${escHw(st)}</span></div>`).join('')}</div>`
                                    : '';
                                return `<div class="hw3-topic-group"><div class="hw3-topic-item"><span class="hw3-topic-idx">${String(tIdx + 1).padStart(2, '0')}</span><span class="hw3-topic-txt is-main">${escHw(tp.title)}</span></div>${subHtml}</div>`;
                            }).join('');
                            topicBlocksArr.push(`<div class="hw3-topics"><div class="hw3-topics-hd"><span><i class="fa-solid fa-layer-group text-[8.5px]" aria-hidden="true"></i> Topics</span><span class="hw3-topics-cnt">${countText}</span></div><div class="hw3-topic-stack">${itemsHtml}</div></div>`);
                        } else if (topicParsed.looseItems.length) {
                            if (topicParsed.looseItems.length === 1) {
                                topicBlocksArr.push(`<div class="hw3-topics"><div class="hw3-topics-hd"><span><i class="fa-solid fa-layer-group text-[8.5px]" aria-hidden="true"></i> Topic</span></div><div class="hw3-topic-one">${escHw(topicParsed.looseItems[0])}</div></div>`);
                            } else {
                                const looseHtml = topicParsed.looseItems.map((t, tIdx) => `<div class="hw3-topic-item"><span class="hw3-topic-idx">${String(tIdx + 1).padStart(2, '0')}</span><span class="hw3-topic-txt">${escHw(t)}</span></div>`).join('');
                                topicBlocksArr.push(`<div class="hw3-topics"><div class="hw3-topics-hd"><span><i class="fa-solid fa-layer-group text-[8.5px]" aria-hidden="true"></i> Topics</span><span class="hw3-topics-cnt">${topicParsed.looseItems.length}</span></div><div class="hw3-topic-stack">${looseHtml}</div></div>`);
                            }
                        }
                        if (topicParsed.customSections.length) {
                            topicParsed.customSections.forEach(sec => {
                                const cLead = sec.label ? `<div class="hw3-topics-hd"><span><i class="fa-solid fa-layer-group text-[8.5px]" aria-hidden="true"></i> ${escHw(sec.label)}</span>${sec.lines.length > 1 ? `<span class="hw3-topics-cnt">${sec.lines.length}</span>` : ''}</div>` : '';
                                if (sec.lines.length === 1) {
                                    topicBlocksArr.push(`<div class="hw3-topics">${cLead}<div class="hw3-topic-one">${escHw(sec.lines[0])}</div></div>`);
                                } else {
                                    const cItems = sec.lines.map((t, tIdx) => `<div class="hw3-topic-item"><span class="hw3-topic-idx">${String(tIdx + 1).padStart(2, '0')}</span><span class="hw3-topic-txt">${escHw(t)}</span></div>`).join('');
                                    topicBlocksArr.push(`<div class="hw3-topics">${cLead}<div class="hw3-topic-stack">${cItems}</div></div>`);
                                }
                            });
                        }
                        if (topicParsed.exercises.length) {
                            const exHtml = topicParsed.exercises.map(ex => `<div class="hw3-ex-box"><span class="hw3-ex-badge"><i class="fa-solid fa-circle-question text-[9px]" aria-hidden="true"></i><span>Figure it Out</span></span>${ex.detail ? `<span class="hw3-ex-detail">${escHw(ex.detail)}</span>` : '<span class="hw3-ex-detail is-hint">Book Exercise</span>'}</div>`).join('');
                            topicBlocksArr.push(exHtml);
                        }
                        if (topicBlocksArr.length) {
                            topicHtml = `<div class="flex flex-col gap-1.5 w-full">${topicBlocksArr.join('')}</div>`;
                        }

                        const buildPageCell = sec => {
                            let pLabel = sec.custom ? sec.label : 'Page No.';
                            let pIcon = !sec.custom
                                ? '<i class="fa-solid fa-book-open text-[8.5px]" aria-hidden="true"></i> '
                                : (/time|duration|runtime|min|hr|length/i.test(pLabel || '') ? '<i class="fa-regular fa-clock text-[8.5px]" aria-hidden="true"></i> ' : '');
                            let valHtml = sec.lines.map(escHw).join('<br>');
                            return `<div class="hw3-meta-cell hw-page-chip">${pLabel ? `<span class="hw3-meta-k">${pIcon}${escHw(pLabel)}</span>` : ''}<span class="hw3-meta-v">${valHtml}</span></div>`;
                        };
                        let pageSectionHtml = '';
                        if (pageSections.length || !isNaN(targetTime)) {
                            const hasTimer = !isNaN(targetTime);
                            const primaryPage = pageSections.length ? buildPageCell(pageSections[0]) : `<div class="hw3-meta-cell"><span class="hw3-meta-k"><i class="fa-solid fa-clock text-[8.5px]" aria-hidden="true"></i> Status</span><span class="hw3-meta-v">Timed Task</span></div>`;
                            const extraPages = pageSections.length > 1 ? `<div class="hw3-extra-pages">${pageSections.slice(1).map(buildPageCell).join('')}</div>` : '';
                            if (hasTimer) {
                                pageSectionHtml = `<div class="hw3-console"><div class="hw3-console-top">${primaryPage}<div class="hw3-meta-cell is-limit"><span class="hw3-meta-k">Due Limit</span><span class="hw3-meta-v">${exactExpiryStr}</span></div></div>${extraPages}<div class="hw3-console-timer hw-expiry-box"><div class="hw3-timer-note hw-expiry-warn"><i class="fa-solid fa-triangle-exclamation text-[9px] shrink-0" aria-hidden="true"></i><span>Finish or save before time runs out</span></div><div class="hw3-clock-wrap"><span class="hw3-clock-lbl hw-expiry-label">Left</span><span id="${timerId}" class="hw3-clock hw-expiry-countdown tabular-nums" data-target="${targetTime}">--:--:--</span></div></div></div>`;
                            } else if (canInlinePageBtn && inlineBtnHtml) {
                                pageSectionHtml = `<div class="hw3-inline-row">${primaryPage}${inlineBtnHtml}</div>`;
                            } else {
                                pageSectionHtml = `<div class="hw3-page-only">${pageSections.map(buildPageCell).join('')}</div>`;
                            }
                        }

                        // Collapsed Overview Strip (ultra-compact: no preview text, icon+size only for files)
                        let peekHtml = '';
                        if (isMulti) {
                            const mainTopicCnt = topicParsed.topics.length;
                            const subCnt = topicParsed.topics.reduce((n, t) => n + t.subtopics.length, 0);
                            const exCnt = topicParsed.exercises.length;
                            const looseCnt = topicParsed.looseItems.length;
                            const peekChips = [];
                            pageSections.forEach(sec => {
                                const valTxt = sec.lines.join(', ');
                                if (!valTxt) return;
                                if (sec.custom) {
                                    const timeIcon = /time|duration|runtime|min|hr|length/i.test(sec.label || '') ? '<i class="fa-regular fa-clock text-[8px]" aria-hidden="true"></i>' : '';
                                    const copyHtml = sec.label
                                        ? `<span><strong class="opacity-80">${escHw(sec.label)}:</strong> ${escHw(valTxt)}</span>`
                                        : `<span>${escHw(valTxt)}</span>`;
                                    peekChips.push(`<span class="hw3-peek-chip">${timeIcon}${copyHtml}</span>`);
                                } else {
                                    peekChips.push(`<span class="hw3-peek-chip"><i class="fa-solid fa-book-open text-[8px]" aria-hidden="true"></i><span>Pg. ${escHw(valTxt)}</span></span>`);
                                }
                            });
                            if (mainTopicCnt > 0) {
                                const tBase = `${mainTopicCnt} ${mainTopicCnt === 1 ? 'Topic' : 'Topics'}`;
                                const subHtml = subCnt > 0 ? `<span class="hw3-peek-sub">(${subCnt})</span>` : '';
                                peekChips.push(`<span class="hw3-peek-chip is-topic"><i class="fa-solid fa-list-check text-[8px]" aria-hidden="true"></i><span>${tBase}</span>${subHtml}</span>`);
                            } else if (looseCnt > 0) {
                                peekChips.push(`<span class="hw3-peek-chip is-topic"><i class="fa-solid fa-list-check text-[8px]" aria-hidden="true"></i><span>${looseCnt} ${looseCnt === 1 ? 'Topic' : 'Topics'}</span></span>`);
                            }
                            if (exCnt > 0) peekChips.push(`<span class="hw3-peek-chip is-ex"><i class="fa-solid fa-circle-question text-[8px]" aria-hidden="true"></i><span>Figure it Out${exCnt > 1 ? ' ×' + exCnt : ''}</span></span>`);
                            peekFiles.forEach(pf => {
                                peekChips.push(`<span class="hw3-peek-chip is-file"><i class="${pf.iconClass} text-[8.5px]" aria-hidden="true"></i><span>${escHw(pf.sizeText)}</span></span>`);
                            });
                            if (!isNaN(targetTime)) peekChips.push(`<span class="hw3-peek-chip is-due"><i class="fa-regular fa-clock text-[8px]" aria-hidden="true"></i><span data-hw-mini-timer="${targetTime}" class="tabular-nums">--:--:--</span></span>`);
                            if (peekChips.length) {
                                peekHtml = `<div class="hw3-peek"><div class="hw3-peek-chips">${peekChips.join('')}</div></div>`;
                            }
                        }

                        // Delay Stamp (shared single helper; hidden cleanly when 0 delays)
                        let cleanSubj_hw = String(subjectName).split(' ')[0]; 
                        let safeNum_hw = chNum.toString().replace(/^(?:CH|CHAPTER)\s*/i, '');
                        let chFullName_hw = "Chapter " + safeNum_hw + ": " + chName;
                        let delayInfo_hw = window.getDelaysForChapter(cleanSubj_hw, chFullName_hw);
                        let hwDelayCount = delayInfo_hw ? delayInfo_hw.totalDays : 0;
                        let hwDelayBadgeHtml = (chNum && String(chNum).trim() !== '' && window.renderSharedDelayStamp)
                            ? window.renderSharedDelayStamp(hwDelayCount, 'hw-delay-badge')
                            : '';

                       // 🖼️ NAYA: CINEMATIC IMAGE/GIF SLIDESHOW ENGINE (COMPACT GLIDER & AUTO-SCROLL)
                        let imageBannerHtml = '';
                        if (imgLink) {
                            const escapeSlideValue = value => String(value || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                            let imgArr = [];
                            const hwYtGroups = new Map();
                            String(imgLink).split(/\r?\n/).forEach(line => {
                                const rawLine = String(line || '').trim();
                                if (!rawLine || /^no[:：]{2}/i.test(rawLine)) return;
                                const text = rawLine;
                                if (!text) return;
                                const markdown = text.match(/\[([^\]]*)\]\((https?:\/\/[^)]+)\)/i);
                                const rawUrlMatch = text.match(/https?:\/\/[^\s<>"')\]]+/i);
                                const rawUrl = markdown ? markdown[2] : (rawUrlMatch ? rawUrlMatch[0] : '');
                                if (!rawUrl) return;
                                let parsedUrl;
                                try { parsedUrl = new URL(rawUrl); } catch (_) { return; }
                                if (!['http:', 'https:'].includes(parsedUrl.protocol)) return;
                                let title = markdown
                                    ? (text.slice(0, markdown.index).trim() || (/^https?:\/\//i.test(markdown[1]) ? '' : markdown[1].trim()))
                                    : text.slice(0, text.indexOf(rawUrl)).trim();
                                title = title.replace(/\[[^\[]*$/, '').replace(/[\s|:–—-]+$/, '').replace(/^[\s|:–—-]+/, '').trim();
                                let videoId = '';
                                if (/youtube\.com$|(^|\.)youtube\.com$/i.test(parsedUrl.hostname) || /(^|\.)youtu\.be$/i.test(parsedUrl.hostname)) {
                                    videoId = parsedUrl.searchParams.get('v') || (parsedUrl.hostname.toLowerCase() === 'youtu.be'
                                        ? parsedUrl.pathname.split('/').filter(Boolean)[0]
                                        : (parsedUrl.pathname.match(/\/(?:embed|shorts|live|v)\/([\w-]{11})/i) || [])[1]) || '';
                                    if (/^[\w-]{11}$/.test(videoId)) hasHomeworkYouTube = true;
                                    else videoId = '';
                                }
                                if (videoId) {
                                    const info = window.parseYouTubeVariantTitle(title);
                                    if (info.group) {
                                        if (hwYtGroups.has(info.group)) {
                                            hwYtGroups.get(info.group).variants.push({ videoId, label: info.variant || info.title });
                                        } else {
                                            const entry = { url: parsedUrl.href, title: info.title, videoId, isGif: false, variants: [{ videoId, label: info.variant || info.title }] };
                                            hwYtGroups.set(info.group, entry);
                                            imgArr.push(entry);
                                        }
                                        return;
                                    }
                                }
                                imgArr.push({ url: parsedUrl.href, title, videoId, isGif: /\.gif$/i.test(parsedUrl.pathname), variants: [] });
                            });
                            if (imgArr.length) {
                            let slidesHtml = '';
                            
                            imgArr.forEach((item, idx) => {
                                const src = item.videoId ? `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg` : item.url;
                                const safeSrc = escapeSlideValue(src);
                                const safeTitle = escapeSlideValue(item.title);
                                let duration = item.isGif ? 8000 : (item.videoId ? 6000 : 2800); 
                                let activeClass = idx === 0 ? 'opacity-100 z-20 visible pointer-events-auto' : 'opacity-0 z-10 invisible pointer-events-none';
                                const imageSourceAttr = idx === 0 ? `src="${safeSrc}"` : `data-slide-src="${safeSrc}"`;
                                const blurStyle = idx === 0 ? `style="background-image:url(&quot;${safeSrc}&quot;)"` : '';
                                const titleHtml = item.title ? `<span class="slide-title absolute top-2 left-2 z-40 max-w-[70%] truncate rounded-md border border-white/20 bg-black/65 px-2 py-1 text-[9px] font-black tracking-wide text-white   pointer-events-none">${safeTitle}</span>` : '';
                                const ytAttrs = item.videoId
                                    ? `data-hw-yt-id="${item.videoId}" data-hw-yt-title="${escapeSlideValue(item.title || '')}" ${item.variants && item.variants.length > 1 ? `data-hw-yt-variants="${encodeURIComponent(JSON.stringify(item.variants))}"` : ''}`
                                    : '';
                                const playHtml = item.videoId ? `<button type="button" aria-label="Play YouTube video" class="yt-play-button absolute right-2.5 bottom-2.5 z-40 flex items-center gap-1.5 rounded-full border border-white/70 bg-red-600/90 px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-white   active:scale-95"><span class="inline-block h-0 w-0 border-y-[4.5px] border-y-transparent border-l-[7px] border-l-white"></span>Play</button>` : '';
                                slidesHtml += `
                                <div class="slide-wrapper absolute inset-0 overflow-hidden transition-opacity duration-300 ease-in-out ${activeClass}" data-duration="${duration}" ${ytAttrs}>
                                    <div class="slide-blur" ${blurStyle}></div>
                                    <div class="hw-slide-loader absolute inset-0 z-20 flex items-center justify-center bg-[#050508]/75 pointer-events-none"><span class="w-7 h-7 rounded-full border-2 border-cyan-400/25 border-t-cyan-300 animate-spin"></span></div>
                                    <div class="slide-fg-crop">
                                        <img ${imageSourceAttr} data-gif="${item.isGif ? 'true' : 'false'}" alt="${safeTitle || (item.videoId ? 'YouTube video thumbnail' : 'Homework image')}" loading="${idx === 0 ? 'eager' : 'lazy'}" decoding="async" onload="if(window.onHwSlideImgLoad){window.onHwSlideImgLoad(this);}else{this.classList.remove('opacity-0');const wr=this.closest('.slide-wrapper');const ld=wr&&wr.querySelector('.hw-slide-loader');if(ld)ld.style.display='none';const bl=wr&&wr.querySelector('.slide-blur');if(bl&&this.src)bl.style.backgroundImage='url('+JSON.stringify(this.src)+')';}" onerror="if(window.onHwSlideImgError){window.onHwSlideImgError(this);}else{const wr=this.closest('.slide-wrapper');const ld=wr&&wr.querySelector('.hw-slide-loader');if(ld)ld.style.display='none';}" class="slide-fg-img opacity-0 transition-opacity duration-200">
                                    </div>
                                    ${titleHtml}${playHtml}
                                </div>`;
                            });

                            let slideScript = imgArr.length > 1 ? `
                                onload="if(!this.started){ 
                                    this.started = true; 
                                    let p = this.closest('.slideshow-box'); 
                                    let slides = p.querySelectorAll('.slide-wrapper'); 
                                    let counter = p.querySelector('[data-hw-slide-count]');
                                    let idx = 0; let timer;
                                    let videoPaused = p.dataset.youtubePlaying === 'true';
                                    let scheduleSlideTimer = (callback, delay) => window.SceneActivity ? window.SceneActivity.setVisibleTimeout(p, callback, delay) : setTimeout(callback, delay);
                                    let clearSlideTimer = token => { if (token && typeof token === 'object' && window.SceneActivity) window.SceneActivity.clearVisibleTimeout(token); else clearTimeout(token); };
                                    
                                    let loadSlideMedia = (slideEl) => {
                                        let img = slideEl?.querySelector('img');
                                        let ld = slideEl?.querySelector('.hw-slide-loader');
                                        if (!img) return;
                                        if (!img.getAttribute('src') && img.dataset.slideSrc) {
                                            img.classList.add('opacity-0');
                                            if (ld) ld.style.display = 'flex';
                                            img.src = img.dataset.slideSrc;
                                        }
                                        if (img.complete && img.naturalWidth > 0) {
                                            if (window.onHwSlideImgLoad) {
                                                window.onHwSlideImgLoad(img);
                                            } else {
                                                img.classList.remove('opacity-0');
                                                if (ld) ld.style.display = 'none';
                                            }
                                        } else if (ld) {
                                            ld.style.display = 'flex';
                                        }
                                    };

                                    let doTransition = (newIdx, scheduleNext = true) => {
                                        if (newIdx === idx) return;
                                        clearSlideTimer(timer);
                                        let oldIdx = idx;
                                        slides[oldIdx].classList.remove('opacity-100', 'z-20', 'pointer-events-auto'); 
                                        slides[oldIdx].classList.add('opacity-0', 'z-10', 'pointer-events-none');
                                        
                                        setTimeout(() => {
                                            if (idx !== oldIdx) {
                                                slides[oldIdx].classList.add('invisible');
                                                let oldImg = slides[oldIdx].querySelector('img');
                                                if (oldImg && oldImg.dataset.gif === 'true') {
                                                    oldImg.removeAttribute('src');
                                                    oldImg.classList.add('opacity-0');
                                                    let oldBlur = slides[oldIdx].querySelector('.slide-blur');
                                                    if (oldBlur) oldBlur.style.backgroundImage = 'none';
                                                }
                                            }
                                        }, 350);

                                        idx = newIdx;
                                        loadSlideMedia(slides[idx]);
                                        slides[idx].classList.remove('invisible', 'opacity-0', 'z-10', 'pointer-events-none'); 
                                        slides[idx].classList.add('opacity-100', 'z-20', 'pointer-events-auto'); 
                                        if (counter) counter.textContent = (idx + 1) + '/' + slides.length;

                                        let peekIdx = (idx + 1) % slides.length;
                                        let peekImg = slides[peekIdx]?.querySelector('img');
                                        if (peekImg && peekImg.dataset.gif !== 'true' && !peekImg.getAttribute('src') && peekImg.dataset.slideSrc) {
                                            peekImg.src = peekImg.dataset.slideSrc;
                                        }
                                        
                                        if (!videoPaused && scheduleNext) timer = scheduleSlideTimer(() => doTransition((idx + 1) % slides.length), parseInt(slides[idx].getAttribute('data-duration')));
                                    };
                                    
                                    p._slideController = {
                                        pauseForVideo: () => { videoPaused = true; clearSlideTimer(timer); timer = null; },
                                        syncTo: newIdx => {
                                            if (!Number.isInteger(newIdx) || newIdx < 0 || newIdx >= slides.length) return;
                                            doTransition(newIdx, false);
                                        },
                                        resumeAfterVideo: (delayMs = 3500) => {
                                            if (!videoPaused) return;
                                            videoPaused = false;
                                            delete p.dataset.youtubePlaying;
                                            if (!p.isConnected || slides.length < 2) return;
                                            clearSlideTimer(timer);
                                            timer = scheduleSlideTimer(() => {
                                                if (videoPaused || !p.isConnected) return;
                                                timer = scheduleSlideTimer(() => doTransition((idx + 1) % slides.length), parseInt(slides[idx].getAttribute('data-duration')) || 2800);
                                            }, Math.max(0, Number(delayMs) || 0));
                                        }
                                    };
                                    loadSlideMedia(slides[0]);
                                    if (!videoPaused) timer = scheduleSlideTimer(() => doTransition(1), parseInt(slides[0].getAttribute('data-duration')));

                                    let startX = 0, startY = 0, isSwiping = false;
                                    p.addEventListener('touchstart', e => {
                                        if (e.touches.length === 1) { startX = e.touches[0].clientX; startY = e.touches[0].clientY; isSwiping = false; }
                                    }, {passive: true});
                                    p.addEventListener('touchmove', e => {
                                        if (e.touches.length !== 1) return;
                                        let dx = e.touches[0].clientX - startX, dy = e.touches[0].clientY - startY;
                                        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { isSwiping = true; e.preventDefault(); }
                                    }, {passive: false});
                                    p.addEventListener('touchend', e => {
                                        if (!e.changedTouches.length) return;
                                        let dx = startX - e.changedTouches[0].clientX, dy = startY - e.changedTouches[0].clientY;
                                        if (Math.abs(dx) > 24 && (isSwiping || Math.abs(dx) > Math.abs(dy))) {
                                            p.dataset.justSwiped = '1';
                                            setTimeout(() => delete p.dataset.justSwiped, 350);
                                            doTransition(dx > 0 ? (idx + 1) % slides.length : (idx - 1 + slides.length) % slides.length);
                                        }
                                        isSwiping = false;
                                    }, {passive: true});
                                }"` : "";

                            imageBannerHtml = `
                            <div class="slideshow-box relative w-full h-[140px] sm:h-[160px] rounded-[12px] overflow-hidden mb-3 border border-gray-700/50 touch-pan-y">
                                ${slidesHtml}
                                ${imgArr.length > 1 ? `<span data-hw-slide-count class="absolute right-2 top-2 z-40 rounded-full border border-white/25 bg-slate-900/85 px-2.5 py-0.5 text-[9px] font-bold tabular-nums text-white pointer-events-none">1/${imgArr.length}</span>` : ''}
                                <div class="hw-slide-vignette absolute inset-0   z-30 pointer-events-none"></div>
                                <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" class="hidden" ${slideScript}>
                            </div>`;
                            }
                        }

                        html += `
                            <div id="${cardId}"${hasHwFlash ? ` data-flash-tone="${hwFlashTone}"` : ''} class="hw3-card${hasHwFlash ? ' has-flash' : ''}${hasHwFlash && !isMulti ? ' is-hw-expanded' : ''}${isMulti ? ' is-collapsible' : ''}${imageBannerHtml ? ' has-hw-media' : ''} relative overflow-hidden group mb-3" ${toggleScript}>
                                <div class="hw3-topbar ${headerCursor}">
                                    <div class="hw3-topbar-left">
                                        ${(tagType || chapterFirstHtml) ? `<div class="hw3-seg">${tagType ? `<span class="hw3-seg-type hw-tag-badge">${tagType}</span>` : ''}${chapterFirstHtml}</div>` : ''}
                                        <div class="hw3-date-slot">
                                                ${(() => {
                                                    if(!document.getElementById('pro-flip-css')) {
                                                        document.head.insertAdjacentHTML('beforeend', `<style id="pro-flip-css">
                                                            .pro-flip-scene { display: inline-flex; align-items: center; justify-content: center; perspective: 800px; }
                                                            .pro-flip-card { display: inline-grid; grid-template-areas: "face"; transform-style: preserve-3d; animation: smooth-flip 10s infinite cubic-bezier(0.6, -0.2, 0.4, 1.2); }
                                                            .pro-face { grid-area: face; backface-visibility: hidden; width: max-content; display: flex; align-items: center; justify-content: center; gap: 4px; padding: 4px 6.5px 3px 6.5px; border-radius: 5px; font-size: 8px; font-weight: 900; letter-spacing: 0.4px; text-transform: uppercase; white-space: nowrap; line-height: 1; box-sizing: border-box; }
                                                            .pro-back { transform: rotateX(180deg); background-color: #161f33; }
                                                            @keyframes smooth-flip { 
                                                                0%, 45% { transform: rotateX(0deg); } 
                                                                50%, 95% { transform: rotateX(180deg); } 
                                                                100% { transform: rotateX(360deg); } 
                                                            }
                                                        </style>`);
                                                    }

                                                    const parsedCardDate = window.parseTrackerSheetDateTime(hwItem.finalDateStr, 0, 0, 0);
                                                    let fullDateText = hwItem.finalDateStr;
                                                    let relativeText = "";
                                                    let isToday = false; let isYesterday = false;
                                                    
                                                    if (parsedCardDate) {
                                                        let dObj = new Date(parsedCardDate.dayStart);
                                                        let todayObj = new Date(); todayObj.setHours(0,0,0,0);
                                                        
                                                        let dayNamesShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                                                        let pad = (n) => n.toString().padStart(2, '0');
                                                        
                                                        fullDateText = dayNamesShort[dObj.getDay()] + ", " + pad(dObj.getDate()) + "/" + pad(dObj.getMonth()+1) + "/" + dObj.getFullYear();
                                                        
                                                        let diffDays = Math.round((todayObj.getTime() - dObj.getTime()) / 86400000);
                                                        
                                                        if (diffDays <= 0) { relativeText = "TODAY"; isToday = true; }
                                                        else if (diffDays === 1) { relativeText = "YESTERDAY"; isYesterday = true; }
                                                        else {
                                                            let y = Math.floor(diffDays / 365); let rem = diffDays % 365;
                                                            let m = Math.floor(rem / 30); rem = rem % 30;
                                                            let w = Math.floor(rem / 7); let d = rem % 7;
                                                            
                                                            if (y >= 2) relativeText = (rem>0) ? "+"+y+" years ago" : y+" years ago";
                                                            else if (y === 1) relativeText = (rem>0) ? "+1 year ago" : "1 year ago";
                                                            else {
                                                                let fParts = [];
                                                                if (m > 0) fParts.push(m + (m>1?" months":" month"));
                                                                if (w > 0) fParts.push(w + (w>1?" weeks":" week"));
                                                                if (d > 0) fParts.push(d + (d>1?" days":" day"));
                                                                relativeText = fParts.join(' ') + " ago";
                                                            }
                                                        }
                                                    } else { relativeText = hwItem.finalDateStr; }
                                                    
                                                    let frontStyle = isToday ? "border border-green-500/40 text-green-400 bg-green-500/10" : 
                                                                     isYesterday ? "border border-yellow-500/40 text-yellow-500 bg-yellow-500/10" : 
                                                                     "border border-slate-500/45 text-slate-300 bg-slate-800/70";
                                                                     
                                                    let backStyle = isToday ? "border border-green-500/40 text-green-400" : 
                                                                    isYesterday ? "border border-yellow-500/40 text-yellow-500" : 
                                                                    "border border-slate-500/45 text-slate-300";
                                                    
                                                    let frontIcon = isToday ? '<div class="relative flex h-[6.5px] w-[6.5px] shrink-0"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span><span class="relative inline-flex rounded-full h-[6.5px] w-[6.5px] bg-green-500"></span></div>' : 
                                                                    isYesterday ? '<i class="fa-solid fa-clock-rotate-left text-[8.5px] shrink-0"></i>' : 
                                                                    '<i class="fa-solid fa-calendar-day text-[8.5px] shrink-0"></i>';
                                                    
                                                    let backIcon = '<i class="fa-regular fa-calendar-check text-[8.5px] shrink-0"></i>';
                                                    
                                                    let frontHTML = '<div class="pro-face ' + frontStyle + '">' + frontIcon + '<span>' + relativeText + '</span></div>';
                                                    let backHTML = '<div class="pro-face pro-back ' + backStyle + '">' + backIcon + '<span>' + fullDateText + '</span></div>';
                                                    
                                                    return '<div class="pro-flip-scene"><div class="pro-flip-card">' + frontHTML + backHTML + '</div></div>';
                                                })()}
                                        </div>
                                    </div>
                                    ${hwDelayBadgeHtml}
                                </div>
                                <div class="hw3-stage ${headerCursor}">
                                    ${chapterExtraHtml}
                                    ${window.renderChapterTopicTags(subjectName, fullTitle, true, true)}
                                    ${chapterNameHtml}
                                    <div class="shared-double-rule" aria-hidden="true"></div>
                                    ${peekHtml}
                                </div>
                                ${imageBannerHtml ? `<div class="hw3-media-wrap">${imageBannerHtml}</div>` : ''}
                                <div id="${detailsId}" class="hw3-details ${contentClass}">
                                    ${topicHtml}
                                    ${pageSectionHtml}
                                    ${btnHtml}
                                </div>
                                ${(isMulti || hasHwFlash) ? `
                                <div data-hw-bottom-row class="hw3-bottom-row ${hasHwFlash ? (isMulti ? 'is-split' : 'is-right') : 'is-center'}">
                                    ${isMulti ? `<div data-hw-toggle-pill class="hw3-toggle-tab cursor-pointer active:scale-95">
                                        <span id="${txtId}" class="hw3-toggle-txt">TAP TO EXPAND</span>
                                        <i id="${arrowId}" class="fa-solid fa-chevron-down hw3-toggle-arr transition-transform duration-300"></i>
                                    </div>` : ''}
                                    ${hwFlashPillHtml}
                                </div>` : ''}
                            </div>
                        `;
                    });
                    
                    hwContainer.querySelectorAll('.hw-flash-bar').forEach(bar => window.clearFlashBar?.(bar));
                    hwContainer.innerHTML = foundCount > 0 ? html : '';
                    if (foundCount > 0) {
                        prevExpandedIds.forEach(expId => {
                            const restored = document.getElementById(expId);
                            if (restored && restored.classList.contains('is-collapsible')) window.toggleHomeworkCard?.(restored, true);
                        });
                        window.updateHwExpiryTimers?.(hwContainer);
                        requestAnimationFrame(() => { window.syncHwFlashBars?.(hwContainer, false); window.syncRtlMarquee?.(hwContainer); });
                    }
                    if (!window._hwSlideTapBound) {
                        window._hwSlideTapBound = true;
                        let hwTapStart = null, lastHwTapAt = 0, lastHwPinchAt = 0, hwZoomGesture = null;
                        const hwDistance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),hwMidpoint=(a,b)=>({x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2});
                        const applyHwZoom=(img,state)=>{if(state.scale<=1.01){state.scale=1;state.x=0;state.y=0;if(state.originalTransform)img.style.transform=state.originalTransform;else img.style.removeProperty('transform');if(state.originalTransformOrigin)img.style.transformOrigin=state.originalTransformOrigin;else img.style.removeProperty('transform-origin');return;}img.style.transformOrigin='center';img.style.transform=(state.baseTransform&&state.baseTransform!=='none'?state.baseTransform+' ':'')+'translate3d('+state.x+'px,'+state.y+'px,0) scale('+state.scale+')';};
                        document.addEventListener('touchstart',event=>{const img=event.target.closest?.('.slideshow-box .slide-wrapper:not([data-hw-yt-id]) img'),box=img?.closest('.slideshow-box');if(!img||!box||box.id==='dl-youtube-carousel')return;const state=img._hwZoomState||(img._hwZoomState={scale:1,x:0,y:0,baseTransform:getComputedStyle(img).transform,originalTransform:img.style.transform,originalTransformOrigin:img.style.transformOrigin});if(event.touches.length>=2){const mid=hwMidpoint(event.touches[0],event.touches[1]);hwZoomGesture={img,box,state,type:'pinch',distance:Math.max(1,hwDistance(event.touches[0],event.touches[1])),scale:state.scale,x:state.x,y:state.y,midX:mid.x,midY:mid.y,moved:true};box._slideController?.pauseForVideo();event.preventDefault();}else if(event.touches.length===1&&state.scale>1){hwZoomGesture={img,box,state,type:'pan',x:event.touches[0].clientX,y:event.touches[0].clientY,startX:state.x,startY:state.y,moved:false};box._slideController?.pauseForVideo();}}, {capture:true,passive:false});
                        document.addEventListener('touchmove',event=>{if(!hwZoomGesture)return;if(hwZoomGesture.type==='pinch'&&event.touches.length>=2){const g=hwZoomGesture,mid=hwMidpoint(event.touches[0],event.touches[1]);g.state.scale=Math.max(1,Math.min(5,g.scale*hwDistance(event.touches[0],event.touches[1])/g.distance));g.state.x=g.x+mid.x-g.midX;g.state.y=g.y+mid.y-g.midY;applyHwZoom(g.img,g.state);event.preventDefault();}else if(hwZoomGesture.type==='pan'&&event.touches.length===1){const g=hwZoomGesture,t=event.touches[0];if(Math.hypot(t.clientX-g.x,t.clientY-g.y)>3)g.moved=true;g.state.x=g.startX+t.clientX-g.x;g.state.y=g.startY+t.clientY-g.y;applyHwZoom(g.img,g.state);event.preventDefault();}}, {capture:true,passive:false});
                        const endHwZoomGesture=()=>{if(!hwZoomGesture)return;if(hwZoomGesture.type==='pinch'||hwZoomGesture.moved)lastHwPinchAt=Date.now();hwTapStart=null;hwZoomGesture.box._slideController?.resumeAfterVideo(1500);hwZoomGesture=null;};
                        document.addEventListener('touchend',event=>{if(hwZoomGesture&&(!event.touches.length||hwZoomGesture.type==='pinch'))endHwZoomGesture();},{capture:true,passive:true});
                        document.addEventListener('touchcancel',endHwZoomGesture,{capture:true,passive:true});

                        window.openHomeworkMediaViewer = function(box, items, startIdx = 0) {
                            if (!items || !items.length) return;
                            document.getElementById('hw-media-fullview')?.remove();
                            const controller = box && box._slideController;
                            if (box) box.dataset.youtubePlaying = 'true';
                            if (controller) controller.pauseForVideo();

                            let cur = Math.max(0, Math.min(startIdx, items.length - 1)),fvScale=1,fvX=0,fvY=0,fvGesture=null,fvSuppressClickUntil=0,fvSuppressSwipe=false;
                            const overlay = document.createElement('div');
                            overlay.id = 'hw-media-fullview';
                            overlay.setAttribute('role', 'dialog');
                            overlay.setAttribute('aria-modal', 'true');
                            overlay.style.cssText = 'position:fixed;inset:0;z-index:2147482950;display:flex;flex-direction:column;background:rgba(0,0,0,.96);touch-action:none;overscroll-behavior:contain;';

                            overlay.innerHTML = `
                                <div class="flex items-center justify-between gap-2 px-3 pt-3 pb-2 shrink-0" style="padding-top:max(12px,env(safe-area-inset-top))">
                                    <div class="flex items-center gap-2 min-w-0">
                                        ${items.length > 1 ? `<span data-fv-count class="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold tabular-nums text-white shrink-0"></span>` : ''}
                                        <span data-fv-title class="text-white text-[12px] font-bold truncate"></span>
                                    </div>
                                    <button type="button" data-fv-close aria-label="Close full view" class="w-10 h-10 rounded-full border border-red-500/40 bg-red-500/15 text-red-300 text-xl flex items-center justify-center shrink-0 active:scale-90">×</button>
                                </div>
                                <div data-fv-stage class="relative flex-1 min-h-0 w-full flex items-center justify-center p-2 overflow-hidden">
                                    <div data-fv-loader class="absolute inset-0 flex items-center justify-center pointer-events-none"><span class="w-8 h-8 rounded-full border-2 border-cyan-400/25 border-t-cyan-300 animate-spin"></span></div>
                                    <img data-fv-img alt="Full view" class="max-w-full max-h-full object-contain rounded-lg opacity-0 transition-opacity duration-200 select-none">
                                </div>
                            `;

                            const imgEl = overlay.querySelector('[data-fv-img]');
                            const loaderEl = overlay.querySelector('[data-fv-loader]');
                            const countEl = overlay.querySelector('[data-fv-count]');
                            const titleEl = overlay.querySelector('[data-fv-title]');
                            const stageEl = overlay.querySelector('[data-fv-stage]');

                            const renderSlide = idx => {
                                cur = (idx + items.length) % items.length;
                                const item = items[cur];
                                fvScale=1;fvX=0;fvY=0;imgEl.style.transform='';
                                if (controller && Number.isInteger(item.sourceIndex) && controller.syncTo) controller.syncTo(item.sourceIndex);
                                if (countEl) countEl.textContent = `${cur + 1}/${items.length}`;
                                if (titleEl) titleEl.textContent = item.title || '';
                                imgEl.classList.add('opacity-0');
                                imgEl.style.clipPath = '';
                                imgEl.style.webkitClipPath = '';
                                loaderEl.style.display = 'flex';
                                const applyFvCrop = () => {
                                    imgEl.classList.remove('opacity-0');
                                    loaderEl.style.display = 'none';
                                    if (window.hwLetterboxCrop) window.hwLetterboxCrop.applyFullview(imgEl);
                                };
                                imgEl.onload = applyFvCrop;
                                imgEl.onerror = () => { loaderEl.style.display = 'none'; };
                                imgEl.src = item.src;
                                if (imgEl.complete && imgEl.naturalWidth > 0) {
                                    applyFvCrop();
                                }
                            };

                            const closeViewer = () => {
                                document.removeEventListener('keydown', onKey);
                                overlay.remove();
                                window.SceneActivity?.refresh?.();
                                if (box) delete box.dataset.youtubePlaying;
                                if (controller) controller.resumeAfterVideo(1500);
                            };
                            const onKey = e => { if (e.key === 'Escape') closeViewer(); };
                            document.addEventListener('keydown', onKey);

                            overlay.addEventListener('click', e => {
                                if(Date.now()<fvSuppressClickUntil){e.preventDefault();e.stopPropagation();return;}
                                if (e.target.closest('[data-fv-close]') || e.target === stageEl || e.target === overlay) closeViewer();
                            });

                            let sx=0,sy=0,swiping=false;
                            const fvDistance=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),fvMid=(a,b)=>({x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}),applyFv=()=>{if(fvScale<=1.01){fvScale=1;fvX=0;fvY=0;imgEl.style.transform='';return;}imgEl.style.transform='translate3d('+fvX+'px,'+fvY+'px,0) scale('+fvScale+')';};
                            stageEl.addEventListener('touchstart',e=>{if(e.touches.length>=2){fvSuppressSwipe=true;const m=fvMid(e.touches[0],e.touches[1]);fvGesture={type:'pinch',distance:Math.max(1,fvDistance(e.touches[0],e.touches[1])),scale:fvScale,x:fvX,y:fvY,mx:m.x,my:m.y};swiping=false;e.preventDefault();}else if(e.touches.length===1){sx=e.touches[0].clientX;sy=e.touches[0].clientY;swiping=false;if(fvScale>1){fvSuppressSwipe=true;fvGesture={type:'pan',x:sx,y:sy,startX:fvX,startY:fvY};}}}, {passive:false});
                            stageEl.addEventListener('touchmove',e=>{if(fvGesture?.type==='pinch'&&e.touches.length>=2){const m=fvMid(e.touches[0],e.touches[1]);fvScale=Math.max(1,Math.min(6,fvGesture.scale*fvDistance(e.touches[0],e.touches[1])/fvGesture.distance));fvX=fvGesture.x+m.x-fvGesture.mx;fvY=fvGesture.y+m.y-fvGesture.my;applyFv();e.preventDefault();return;}if(fvGesture?.type==='pan'&&e.touches.length===1){fvX=fvGesture.startX+e.touches[0].clientX-fvGesture.x;fvY=fvGesture.startY+e.touches[0].clientY-fvGesture.y;applyFv();e.preventDefault();return;}if(items.length<2||e.touches.length!==1||fvScale>1)return;const dx=e.touches[0].clientX-sx,dy=e.touches[0].clientY-sy;if(Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)){swiping=true;e.preventDefault();}}, {passive:false});
                            stageEl.addEventListener('touchend',e=>{if(fvGesture){fvSuppressClickUntil=Date.now()+750;fvGesture=null;swiping=false;}if(fvSuppressSwipe){if(!e.touches.length)fvSuppressSwipe=false;return;}if(items.length<2||!e.changedTouches.length)return;const dx=sx-e.changedTouches[0].clientX,dy=sy-e.changedTouches[0].clientY;if(fvScale<=1&&Math.abs(dx)>25&&(swiping||Math.abs(dx)>Math.abs(dy)))renderSlide(dx>0?cur+1:cur-1);swiping=false;}, {passive:true});
                            stageEl.addEventListener('touchcancel',()=>{if(fvGesture)fvSuppressClickUntil=Date.now()+750;fvGesture=null;fvSuppressSwipe=false;swiping=false;},{passive:true});

                                                        document.body.appendChild(overlay);
                            renderSlide(cur);
                            window.SceneActivity?.refresh?.();
                        };

                        const triggerHwSlide = box => {
                            const activeSlide = box.querySelector('.slide-wrapper.opacity-100') || box.querySelector('.slide-wrapper');
                            if (!activeSlide) return false;
                            if (activeSlide.dataset.hwYtId) {
                                const btn = activeSlide.querySelector('.yt-play-button') || activeSlide;
                                if (activeSlide.dataset.hwYtVariants) {
                                    window.openHomeworkYouTubeVariantPicker(btn, activeSlide.dataset.hwYtTitle || '', activeSlide.dataset.hwYtVariants);
                                } else {
                                    window.openHomeworkYouTubePlayer(activeSlide.dataset.hwYtId, btn);
                                }
                                return true;
                            }
                            const mediaSlides = Array.from(box.querySelectorAll('.slide-wrapper:not([data-hw-yt-id])'));
                            const sourceSlides = Array.from(box.querySelectorAll('.slide-wrapper'));
                            const items = [];
                            let startIdx = 0;
                            mediaSlides.forEach(s => {
                                const img = s.querySelector('img');
                                const src = img ? (img.getAttribute('src') || img.dataset.slideSrc || '') : '';
                                if (!src) return;
                                if (s === activeSlide) startIdx = items.length;
                                items.push({ src, title: s.querySelector('.slide-title')?.textContent.trim() || '', sourceIndex: sourceSlides.indexOf(s) });
                            });
                            if (!items.length) return false;
                            window.openHomeworkMediaViewer(box, items, startIdx);
                            return true;
                        };

                        document.addEventListener('touchstart', e => {
                            const box = e.target.closest?.('.slideshow-box');
                            if (!box || box.id === 'dl-youtube-carousel' || e.touches.length !== 1) { hwTapStart = null; return; }
                            hwTapStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, time: Date.now(), box };
                        }, { capture: true, passive: true });
                        document.addEventListener('touchend', e => {
                            if (!hwTapStart || e.changedTouches.length !== 1) return;
                            const t = e.changedTouches[0];
                            const moved = Math.hypot(t.clientX - hwTapStart.x, t.clientY - hwTapStart.y);
                            const elapsed = Date.now() - hwTapStart.time;
                            const box = hwTapStart.box;
                            hwTapStart = null;
                            if (moved > 14 || elapsed > 500 || !box.isConnected) return;
                            if (triggerHwSlide(box)) {
                                e.preventDefault();
                                e.stopPropagation();
                                lastHwTapAt = Date.now();
                            }
                        }, { capture: true, passive: false });
                        document.addEventListener('click', e => {
                            if(Date.now()-lastHwPinchAt<750){e.preventDefault();e.stopPropagation();return;}
                            const box = e.target.closest?.('.slideshow-box');
                            if (!box || box.id === 'dl-youtube-carousel' || box.dataset.justSwiped) return;
                            if (Date.now() - lastHwTapAt < 650) { e.preventDefault(); e.stopPropagation(); return; }
                            if (triggerHwSlide(box)) { e.preventDefault(); e.stopPropagation(); }
                        }, true);
                    }
                    if (hasHomeworkYouTube && typeof window.ensureHomeworkYouTubeAPI === 'function') window.ensureHomeworkYouTubeAPI().catch(() => {});
                    hwLoader.style.opacity = '0'; setTimeout(() => hwLoader.style.display = 'none', 500);

// ================= NAYA: MASTER ROUTING & LOCK LOGIC (BUG FIXED) =================
                    const hwBento = document.getElementById('bento-homework-' + safeID);
                    const customHwBtnText = validHomeworks.find(v => v.customHomeworkBtnName)?.customHomeworkBtnName || '';
                    window.subjectHomeworkLabelMap = window.subjectHomeworkLabelMap || {};
                    if (customHwBtnText) window.subjectHomeworkLabelMap[metadataSubjectKey] = customHwBtnText;
                    else if (foundCount > 0) delete window.subjectHomeworkLabelMap[metadataSubjectKey];
                    const syncOngoingHomeworkJump = (count, btnLabel) => {
                        const ongoingPane = document.getElementById('pane-ongoing-' + safeID);
                        if (!ongoingPane) return;
                        const labelSafe = String(btnLabel || 'HOMEWORK').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
                        const updWord = count === 1 ? 'Update' : 'Updates';
                        ongoingPane.querySelectorAll('[data-og-hw-jump]').forEach(slot => {
                            if (count > 0) {
                                slot.hidden = false;
                                slot.innerHTML = `<button type="button" onclick="window.switchBento('homework', true)" class="og4-hw-btn active:scale-[0.985]"><span class="og4-hw-ico"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></span><span class="og4-hw-copy"><span class="og4-hw-title">${labelSafe}</span><span class="og4-hw-sub">Tap to view ${count} homework ${updWord.toLowerCase()}</span></span><span class="og4-hw-arrow"><span class="og4-hw-cnt">${count}</span><i class="fa-solid fa-arrow-right text-[9px]" aria-hidden="true"></i></span></button>`;
                            } else {
                                slot.hidden = true;
                                slot.innerHTML = '';
                            }
                        });
                    };
                    if (hwBento) {
                        const hwBtnTitleEl = hwBento.querySelector('[data-hw-btn-label]');
                        if (hwBtnTitleEl) hwBtnTitleEl.textContent = customHwBtnText || 'HOMEWORK';
                        syncOngoingHomeworkJump(foundCount, customHwBtnText || 'HOMEWORK');
                        if (foundCount > 0) {
                            hwBento.hidden = false;
                            const ongoingBento = document.getElementById('bento-ongoing-' + safeID);
                            const hasOngoing = Boolean(ongoingBento && !ongoingBento.hidden);
                            const pendingHw = Boolean(window.isPendingHomeworkForSubject?.(subjectName));
                            const wantsHw = hwBento.dataset.openOnLoad === 'true' || pendingHw;
                            if (wantsHw || (!window.userManuallySwitchedBento && !hasOngoing)) {
                                window.switchBento('homework', true);
                            }
                            if (pendingHw) {
                                window.focusTargetHomeworkCard?.(subjectName, safeID, hwContainer);
                            }
                        } else {
                            hwBento.hidden = true;
                            if (window.activeTabId === 'homework') {
                                const fallback = ['ongoing', 'finished', 'delays'].find(tab => {
                                    const widget = document.getElementById('bento-' + tab + '-' + safeID);
                                    return widget && !widget.hidden;
                                });
                                if (fallback) {
                                    window.switchBento(fallback, true);
                                } else {
                                    window.activeTabId = null;
                                    ['delays', 'ongoing', 'finished', 'homework'].forEach(tab => {
                                        const widget = document.getElementById('bento-' + tab + '-' + safeID);
                                        const pane = document.getElementById('pane-' + tab + '-' + safeID);
                                        widget?.classList.remove('active');
                                        widget?.setAttribute('aria-pressed', 'false');
                                        pane?.classList.remove('active-pane', 'pane-enter');
                                        pane?.classList.add('hidden-pane');
                                    });
                                }
                            }
                        }
                    }

                    // ================= ADVANCED COUNTDOWN ENGINE =================
                    window.updateHwExpiryTimers = function(scope) {
                        const root = scope || document;
                        let currentTime = Date.now();
                        let allDone = true;
                        let foundTimers = 0;

                        root.querySelectorAll('[id^="timer-"], [data-hw-mini-timer]').forEach(el => {
                            const isMini = el.hasAttribute('data-hw-mini-timer');
                            if (!isMini) foundTimers++;
                            let tTime = parseInt(el.getAttribute(isMini ? 'data-hw-mini-timer' : 'data-target'), 10);
                            if (isNaN(tTime)) { if (!isMini) allDone = false; return; }
                            let diff = tTime - currentTime;
                            if (diff <= 0) {
                                el.innerText = "EXPIRED";
                                if (!isMini) {
                                    let card = el.closest('[id^="hw-card-"]');
                                    if (card && !card.classList.contains('removing')) {
                                        card.classList.add('removing');
                                        card.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
                                        card.style.opacity = '0';
                                        card.style.transform = 'scale(0.95) translateY(-10px)';
                                        setTimeout(() => card.remove(), 360);
                                    }
                                }
                            } else {
                                if (!isMini) allDone = false;
                                let d = Math.floor(diff / 86400000);
                                let h = Math.floor((diff % 86400000) / 3600000);
                                let m = Math.floor((diff % 3600000) / 60000);
                                let s = Math.floor((diff % 60000) / 1000);
                                let timeStr = (d > 0 ? d + 'd ' : '') + `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
                                el.innerText = timeStr;
                            }
                        });
                        return foundTimers > 0 && allDone;
                    };
                    if(foundCount > 0) {
                        window.updateHwExpiryTimers(hwContainer);
                        let timerInterval = window.SceneActivity.setVisibleInterval(() => (hwContainer.isConnected ? hwContainer : null), () => {
                            if (window.updateHwExpiryTimers?.(hwContainer)) {
                                if (typeof timerInterval === 'number') clearInterval(timerInterval);
                                else window.SceneActivity?.clearVisibleInterval?.(timerInterval);
                            }
                        }, 1000);
                        window.hwTimers.push(timerInterval);
                    }
                })
                .catch(err => {
                    hwContainer.innerHTML = `<div class="flex flex-col items-center gap-2 text-center mt-8"><span class="text-red-500 text-[11px] font-semibold uppercase tracking-widest">${navigator.onLine === false ? 'Offline / Slow Network' : 'Connection Timeout'}</span><button type="button" onclick="window.fetchAndRenderHomework('${String(subjectName).replace(/'/g, "\\'")}', '${safeID}')" class="px-3.5 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-500 text-[10px] font-black uppercase tracking-wider active:scale-95">Retry Sync</button></div>`;
                    hwLoader.style.opacity = '0'; setTimeout(() => hwLoader.style.display = 'none', 500);
                });
            };
            // ==========================================================

            // Admin login is always permanent and single-device.
            window.adminTapCount = 0;
            window.adminTapTimer = null;
            window.isAdmin = Boolean(localStorage.getItem('admin_token'));

            window.handleAdminTap = async function(subj) {
                window.adminTapCount++;
                clearTimeout(window.adminTapTimer);
                if (window.adminTapCount >= 3) {
                    window.adminTapCount = 0;
                    let pwd = prompt("Enter Master Password:");
                    if (pwd) {
                        try {
                            let nameModal = document.getElementById('name-prompt-modal');
                            let res = await (window.trackerFetchWithTimeout ? window.trackerFetchWithTimeout(window.WORKER_URL + '?action=verify_admin', {
                                method: 'POST', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ pwd, mode: 'permanent' })
                            }, 10000) : fetch(window.WORKER_URL + '?action=verify_admin', {
                                method: 'POST', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ pwd, mode: 'permanent' })
                            }));
                            if (res.ok) {
                                let data = await res.json();
                                if (data.success) {
                                    window.isAdmin = true;
                                    localStorage.setItem('admin_token', data.token);
                                    if (!window.studentName) window.studentName = 'Admin';
                                    window.startAdminSessionMonitor?.();
                                    window.renderHomepageAccountButton?.();
                                    if (nameModal) {
                                        document.documentElement.classList.remove('tracker-auth-required');
                                        nameModal.classList.add('opacity-0');
                                        setTimeout(() => {
                                            nameModal.remove();
                                            if (window.pendingSubject) window.showSubjectOverview(window.pendingSubject);
                                            window.dispatchEvent(new Event('tracker-authenticated'));
                                        }, 300);
                                    } else {
                                        if (subj) window.showHistoryMenu(subj);
                                    }
                                    alert("🟢 Admin login active on this device.");
                                    return;
                                }
                            }
                            alert("🔴 Access Denied: Incorrect Password!");
                        } catch(err) {
                            console.error('Admin verification request failed:', err);
                            const pageOrigin = location.origin === 'null' ? 'null (local file or opaque origin)' : location.origin;
                            alert("🔴 Ankit’s Cloud admin verification could not be reached. Page origin: " + pageOrigin + ". Allowed origin: https://anki0007.github.io. Open the hosted page or update the service origin setting and redeploy Ankit’s Cloud.");
                        }
                    }
                } else {
                    window.adminTapTimer = setTimeout(() => { window.adminTapCount = 0; }, 600);
                }
            };

		// ==========================================
            // PHASE 3: GLOBAL CLOUD SYNC ENGINE (KV DB)
            // ==========================================
            window.WORKER_URL = "https://ankits-cloud.minaserver8457.workers.dev/";
            window.hwLetterboxCrop = (() => {
                const CACHE_KEY = 'hw_letterbox_crop_cache_v1';
                const MAX_CACHE = 100;
                const SAMPLE_W = 48;
                let memCache = null;
                let sharedCanvas = null;
                let sharedCtx = null;
                const pending = new Map();
                let proxyBroken = false;
                let resizeBound = false;

                function normUrl(src) {
                    if (!src) return '';
                    const s = String(src).trim();
                    const hash = s.indexOf('#');
                    return hash >= 0 ? s.slice(0, hash) : s;
                }

                function loadStore() {
                    if (memCache) return memCache;
                    memCache = {};
                    try {
                        const raw = localStorage.getItem(CACHE_KEY);
                        if (raw) {
                            const parsed = JSON.parse(raw);
                            if (parsed && typeof parsed === 'object') memCache = parsed;
                        }
                    } catch (_) {}
                    return memCache;
                }

                function saveStore(key, t, b) {
                    const store = loadStore();
                    const keys = Object.keys(store);
                    if (keys.length >= MAX_CACHE && !Object.prototype.hasOwnProperty.call(store, key)) {
                        for (let i = 0; i <= keys.length - MAX_CACHE; i++) {
                            delete store[keys[i]];
                        }
                    }
                    store[key] = [Math.round(t * 10000) / 10000, Math.round(b * 10000) / 10000];
                    try {
                        localStorage.setItem(CACHE_KEY, JSON.stringify(store));
                    } catch (_) {}
                }

                function getCached(src) {
                    const key = normUrl(src);
                    if (!key) return null;
                    const entry = loadStore()[key];
                    if (!Array.isArray(entry) || entry.length < 2) return null;
                    return { t: Number(entry[0]) || 0, b: Number(entry[1]) || 0 };
                }

                function shouldSkipImg(img) {
                    if (!img) return true;
                    const src = normUrl(img.currentSrc || img.src);
                    if (!src) return true;
                    if (img.dataset && img.dataset.gif === 'true') return true;
                    if (/\.gif($|\?)/i.test(src) || /\.svg($|\?)/i.test(src) || /^data:image\/svg/i.test(src)) return true;
                    if (img.naturalWidth < 80 || img.naturalHeight < 60) return true;
                    return false;
                }

                function getCtx(nw, nh) {
                    const h = Math.max(96, Math.min(160, Math.round((112 * nh) / Math.max(1, nw))));
                    if (!sharedCanvas) {
                        sharedCanvas = document.createElement('canvas');
                        sharedCtx = sharedCanvas.getContext('2d', { willReadFrequently: true }) || sharedCanvas.getContext('2d');
                    }
                    if (!sharedCtx) return null;
                    if (sharedCanvas.width !== SAMPLE_W || sharedCanvas.height !== h) {
                        sharedCanvas.width = SAMPLE_W;
                        sharedCanvas.height = h;
                    }
                    return { ctx: sharedCtx, w: SAMPLE_W, h: h };
                }

                function analyzePixels(img) {
                    const nw = img.naturalWidth || img.width || 0;
                    const nh = img.naturalHeight || img.height || 0;
                    if (nw < 80 || nh < 60) return { t: 0, b: 0 };
                    const target = getCtx(nw, nh);
                    if (!target) return { t: 0, b: 0 };
                    const ctx = target.ctx;
                    const w = target.w;
                    const h = target.h;
                    ctx.clearRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    const data = ctx.getImageData(0, 0, w, h).data;

                    const x0 = 2;
                    const x1 = w - 2;
                    const cols = x1 - x0;
                    const mR = new Float32Array(h);
                    const mG = new Float32Array(h);
                    const mB = new Float32Array(h);
                    const avgDev = new Float32Array(h);
                    const inlier = new Float32Array(h);
                    const alphaOk = new Uint8Array(h);

                    for (let y = 0; y < h; y++) {
                        let sR = 0, sG = 0, sB = 0, opq = 0;
                        const rowOff = y * w * 4;
                        for (let x = x0; x < x1; x++) {
                            const idx = rowOff + x * 4;
                            sR += data[idx];
                            sG += data[idx + 1];
                            sB += data[idx + 2];
                            if (data[idx + 3] >= 235) opq++;
                        }
                        alphaOk[y] = opq >= cols * 0.85 ? 1 : 0;
                        const rMean = sR / cols;
                        const gMean = sG / cols;
                        const bMean = sB / cols;
                        mR[y] = rMean;
                        mG[y] = gMean;
                        mB[y] = bMean;

                        let devSum = 0;
                        let inCnt = 0;
                        for (let x = x0; x < x1; x++) {
                            const idx = rowOff + x * 4;
                            const dR = Math.abs(data[idx] - rMean);
                            const dG = Math.abs(data[idx + 1] - gMean);
                            const dB = Math.abs(data[idx + 2] - bMean);
                            devSum += (dR + dG + dB) / 3;
                            if (Math.max(dR, dG, dB) <= 16) inCnt++;
                        }
                        avgDev[y] = devSum / cols;
                        inlier[y] = inCnt / cols;
                    }

                    function scanSide(fromTop) {
                        const anchorY = fromTop ? 1 : h - 2;
                        const edgeY = fromTop ? 0 : h - 1;
                        if (!alphaOk[anchorY] || !alphaOk[edgeY]) return 0;
                        const aR = mR[anchorY], aG = mG[anchorY], aB = mB[anchorY];
                        const edgeDiff = Math.max(Math.abs(mR[edgeY] - aR), Math.abs(mG[edgeY] - aG), Math.abs(mB[edgeY] - aB));
                        if (avgDev[anchorY] > 6.5 || inlier[anchorY] < 0.86 || edgeDiff > 16) return 0;

                        const maxRows = Math.floor(h * 0.34);
                        let run = 0;
                        for (let i = 0; i < maxRows; i++) {
                            const y = fromTop ? i : h - 1 - i;
                            if (!alphaOk[y] || avgDev[y] > 6.5 || inlier[y] < 0.86) break;
                            const dAnchor = Math.max(Math.abs(mR[y] - aR), Math.abs(mG[y] - aG), Math.abs(mB[y] - aB));
                            if (dAnchor > 11) break;
                            run++;
                        }
                        const frac = run / h;
                        if (frac < 0.035 || frac > 0.34) return 0;
                        return run;
                    }

                    let topRows = scanSide(true);
                    let botRows = scanSide(false);
                    if (topRows === 0 && botRows === 0) return { t: 0, b: 0 };

                    function verifySeam(rows, fromTop) {
                        if (rows <= 0) return false;
                        const anchorY = fromTop ? 1 : h - 2;
                        const aR = mR[anchorY], aG = mG[anchorY], aB = mB[anchorY];
                        const isNearWhite = Math.min(aR, aG, aB) >= 215;

                        let bestJump = 0;
                        for (let step = 0; step < 2; step++) {
                            const y = fromTop ? rows + step : h - 1 - rows - step;
                            if (y < 0 || y >= h) continue;
                            const rowOff = y * w * 4;
                            let jumped = 0;
                            for (let x = x0; x < x1; x++) {
                                const idx = rowOff + x * 4;
                                const d = Math.max(Math.abs(data[idx] - aR), Math.abs(data[idx + 1] - aG), Math.abs(data[idx + 2] - aB));
                                if (d >= 15) jumped++;
                            }
                            const frac = jumped / cols;
                            if (frac > bestJump) bestJump = frac;
                        }

                        const loEnd = Math.min(x1, x0 + 3);
                        const hiStart = Math.max(x0, x1 - 3);
                        const intStart = Math.max(rows, 1);
                        const intEnd = Math.min(h - 1, h - 1 - (botRows || 0));
                        let outerSameRows = 0;
                        let intCount = 0;
                        for (let y = intStart; y <= intEnd; y++) {
                            intCount++;
                            const rowOff = y * w * 4;
                            let match = 0;
                            let cnt = 0;
                            for (let x = x0; x < loEnd; x++) {
                                const idx = rowOff + x * 4;
                                if (Math.max(Math.abs(data[idx] - aR), Math.abs(data[idx + 1] - aG), Math.abs(data[idx + 2] - aB)) <= 14) match++;
                                cnt++;
                            }
                            for (let x = hiStart; x < x1; x++) {
                                const idx = rowOff + x * 4;
                                if (Math.max(Math.abs(data[idx] - aR), Math.abs(data[idx + 1] - aG), Math.abs(data[idx + 2] - aB)) <= 14) match++;
                                cnt++;
                            }
                            if (cnt > 0 && match / cnt >= 0.75) outerSameRows++;
                        }
                        const outerSameFrac = intCount > 0 ? outerSameRows / intCount : 1;

                        const minJump = isNearWhite ? 0.72 : 0.56;
                        const maxOuter = isNearWhite ? 0.42 : 0.50;
                        return bestJump >= minJump && outerSameFrac < maxOuter;
                    }

                    if (topRows > 0 && !verifySeam(topRows, true)) topRows = 0;
                    if (botRows > 0 && !verifySeam(botRows, false)) botRows = 0;
                    if (topRows === 0 && botRows === 0) return { t: 0, b: 0 };

                    const kStart = topRows;
                    const kEnd = h - 1 - botRows;
                    const kTotal = kEnd - kStart + 1;
                    if (kTotal <= 0 || kTotal / h < 0.36) return { t: 0, b: 0 };

                    const topA = topRows > 0 ? [mR[1], mG[1], mB[1]] : null;
                    const botA = botRows > 0 ? [mR[h - 2], mG[h - 2], mB[h - 2]] : null;
                    let activeRows = 0;
                    for (let y = kStart; y <= kEnd; y++) {
                        let differs = avgDev[y] >= 8;
                        if (!differs && topA) {
                            if (Math.max(Math.abs(mR[y] - topA[0]), Math.abs(mG[y] - topA[1]), Math.abs(mB[y] - topA[2])) >= 18) differs = true;
                        }
                        if (!differs && botA) {
                            if (Math.max(Math.abs(mR[y] - botA[0]), Math.abs(mG[y] - botA[1]), Math.abs(mB[y] - botA[2])) >= 18) differs = true;
                        }
                        if (differs) activeRows++;
                    }
                    if (activeRows < Math.max(4, Math.round(kTotal * 0.25))) return { t: 0, b: 0 };

                    const t = topRows > 0 ? Math.min(0.35, topRows / h + 0.003) : 0;
                    const b = botRows > 0 ? Math.min(0.35, botRows / h + 0.003) : 0;
                    if (1 - t - b < 0.36) return { t: 0, b: 0 };
                    return { t: t, b: b };
                }

                function tryProxyFetch(src) {
                    const worker = (window.WORKER_URL || '').replace(/\/+$/, '');
                    if (!worker || proxyBroken || !/^https:\/\//i.test(src)) return Promise.resolve(null);
                    return fetch(worker + '/?action=proxy_img&url=' + encodeURIComponent(src), { mode: 'cors' })
                        .then((res) => {
                            if (res.status === 404) { proxyBroken = true; return null; }
                            if (!res.ok) return null;
                            return res.blob();
                        })
                        .then((blob) => {
                            if (!blob) return null;
                            return new Promise((resolve) => {
                                const objUrl = URL.createObjectURL(blob);
                                const tmp = new Image();
                                tmp.onload = () => {
                                    let resCrop = { t: 0, b: 0 };
                                    try { resCrop = analyzePixels(tmp); } catch (_) {}
                                    URL.revokeObjectURL(objUrl);
                                    resolve(resCrop);
                                };
                                tmp.onerror = () => {
                                    URL.revokeObjectURL(objUrl);
                                    resolve(null);
                                };
                                tmp.src = objUrl;
                            });
                        })
                        .catch(() => null);
                }

                function probeUrl(src) {
                    const key = normUrl(src);
                    if (!key) return Promise.resolve({ t: 0, b: 0 });
                    const cached = getCached(key);
                    if (cached) return Promise.resolve(cached);
                    if (pending.has(key)) return pending.get(key);

                    const p = new Promise((resolve) => {
                        const finish = (crop, persist) => {
                            const out = crop || { t: 0, b: 0 };
                            if (persist) saveStore(key, out.t, out.b);
                            pending.delete(key);
                            resolve(out);
                        };
                        const probeImg = new Image();
                        probeImg.crossOrigin = 'anonymous';
                        probeImg.onload = () => {
                            try {
                                finish(analyzePixels(probeImg), true);
                            } catch (_) {
                                tryProxyFetch(key).then((c) => finish(c, !!c));
                            }
                        };
                        probeImg.onerror = () => {
                            tryProxyFetch(key).then((c) => finish(c, !!c));
                        };
                        probeImg.src = key;
                    });
                    pending.set(key, p);
                    return p;
                }

                function ensureResizeListener() {
                    if (resizeBound) return;
                    resizeBound = true;
                    let tmr = null;
                    window.addEventListener('resize', () => {
                        if (tmr) clearTimeout(tmr);
                        tmr = setTimeout(() => {
                            const nodes = document.querySelectorAll('.slideshow-box .slide-wrapper[data-hw-cropped="1"]');
                            for (let i = 0; i < nodes.length; i++) {
                                if (nodes[i]._hwCrop) applySlide(nodes[i], nodes[i]._hwCrop);
                            }
                        }, 120);
                    }, { passive: true });
                }

                function resetSlide(wr) {
                    if (!wr) return;
                    const cropBox = wr.querySelector('.slide-fg-crop');
                    const img = wr.querySelector('.slide-fg-img');
                    const bl = wr.querySelector('.slide-blur');
                    if (cropBox) {
                        cropBox.classList.remove('has-hw-crop');
                        cropBox.style.width = '';
                        cropBox.style.height = '';
                    }
                    if (img) {
                        img.style.height = '';
                        img.style.top = '';
                    }
                    if (bl) bl.style.transform = '';
                    delete wr.dataset.hwCropped;
                }

                function applySlide(wr, crop) {
                    if (!wr) return;
                    const t = crop ? crop.t : 0;
                    const b = crop ? crop.b : 0;
                    if (t <= 0 && b <= 0) {
                        wr._hwCrop = null;
                        resetSlide(wr);
                        return;
                    }
                    const keep = 1 - t - b;
                    if (keep < 0.36) return;
                    const img = wr.querySelector('.slide-fg-img');
                    const cropBox = wr.querySelector('.slide-fg-crop');
                    const bl = wr.querySelector('.slide-blur');
                    if (!img || !cropBox || !img.naturalWidth || !img.naturalHeight) return;

                    wr._hwCrop = { t: t, b: b };
                    wr.dataset.hwCropped = '1';
                    ensureResizeListener();

                    const boxW = wr.clientWidth;
                    const boxH = wr.clientHeight;
                    if (boxW <= 0 || boxH <= 0) {
                        if (!wr._hwRetry) {
                            wr._hwRetry = 1;
                            requestAnimationFrame(() => {
                                wr._hwRetry = 0;
                                if (wr._hwCrop && wr.isConnected) applySlide(wr, wr._hwCrop);
                            });
                        }
                        return;
                    }

                    const visW = img.naturalWidth;
                    const visH = img.naturalHeight * keep;
                    const scale = Math.min(boxW / visW, boxH / visH);
                    const dispW = Math.round(visW * scale);
                    const dispH = Math.round(visH * scale);

                    cropBox.style.width = dispW + 'px';
                    cropBox.style.height = dispH + 'px';
                    cropBox.classList.add('has-hw-crop');
                    img.style.height = (100 / keep).toFixed(4) + '%';
                    img.style.top = ((-100 * t) / keep).toFixed(4) + '%';

                    if (bl) {
                        const blScale = Math.min(2.4, 1 / keep);
                        const blShiftY = (b - t) * 50;
                        bl.style.transform = 'translateY(' + blShiftY.toFixed(2) + '%) scale(' + blScale.toFixed(4) + ')';
                    }
                }

                function applyFullview(imgEl, crop) {
                    if (!imgEl) return;
                    if (shouldSkipImg(imgEl)) {
                        imgEl.style.clipPath = '';
                        imgEl.style.webkitClipPath = '';
                        return;
                    }
                    const src = normUrl(imgEl.currentSrc || imgEl.src);
                    const c = crop || getCached(src);
                    if (c) {
                        if (c.t > 0 || c.b > 0) {
                            const ins = (c.t * 100).toFixed(2) + '% 0 ' + (c.b * 100).toFixed(2) + '% 0';
                            imgEl.style.clipPath = 'inset(' + ins + ')';
                            imgEl.style.webkitClipPath = 'inset(' + ins + ')';
                        } else {
                            imgEl.style.clipPath = '';
                            imgEl.style.webkitClipPath = '';
                        }
                        return;
                    }
                    const runProbe = () => {
                        probeUrl(src).then((res) => {
                            if (normUrl(imgEl.currentSrc || imgEl.src) === src) {
                                applyFullview(imgEl, res);
                            }
                        });
                    };
                    if (window.requestIdleCallback) window.requestIdleCallback(runProbe, { timeout: 1000 });
                    else setTimeout(runProbe, 24);
                }

                function scheduleSlide(wr, img) {
                    if (!wr || !img || shouldSkipImg(img)) return;
                    const src = normUrl(img.currentSrc || img.src);
                    if (!src) return;
                    const cached = getCached(src);
                    if (cached) {
                        if (cached.t > 0 || cached.b > 0) applySlide(wr, cached);
                        return;
                    }
                    const run = () => {
                        if (!wr.isConnected || wr.classList.contains('invisible')) return;
                        if (normUrl(img.currentSrc || img.src) !== src || shouldSkipImg(img)) return;
                        const cNow = getCached(src);
                        if (cNow) {
                            if (cNow.t > 0 || cNow.b > 0) applySlide(wr, cNow);
                            return;
                        }
                        probeUrl(src).then((res) => {
                            if (wr.isConnected && normUrl(img.currentSrc || img.src) === src) {
                                applySlide(wr, res);
                            }
                        });
                    };
                    requestAnimationFrame(() => {
                        if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1200 });
                        else setTimeout(run, 32);
                    });
                }

                function refitContainer(root) {
                    const scope = root || document;
                    const nodes = scope.querySelectorAll('.slideshow-box .slide-wrapper[data-hw-cropped="1"]');
                    for (let i = 0; i < nodes.length; i++) {
                        if (nodes[i]._hwCrop) applySlide(nodes[i], nodes[i]._hwCrop);
                    }
                }

                return {
                    getCached: getCached,
                    applySlide: applySlide,
                    resetSlide: resetSlide,
                    applyFullview: applyFullview,
                    scheduleSlide: scheduleSlide,
                    refitContainer: refitContainer
                };
            })();

            window.onHwSlideImgLoad = function(img) {
                if (!img) return;
                img.classList.remove('opacity-0');
                const wr = img.closest('.slide-wrapper');
                if (!wr) return;
                const ld = wr.querySelector('.hw-slide-loader,.dl-thumb-loader');
                if (ld) ld.style.display = 'none';
                const bl = wr.querySelector('.slide-blur');
                if (bl && img.src) bl.style.backgroundImage = 'url(' + JSON.stringify(img.src) + ')';
                if (!window.hwLetterboxCrop) return;
                const crop = window.hwLetterboxCrop.getCached(img.currentSrc || img.src);
                if (crop) {
                    window.hwLetterboxCrop.applySlide(wr, crop);
                } else {
                    window.hwLetterboxCrop.resetSlide(wr);
                    window.hwLetterboxCrop.scheduleSlide(wr, img);
                }
            };

            window.onHwSlideImgError = function(img) {
                if (!img) return;
                const wr = img.closest('.slide-wrapper');
                const ld = wr && wr.querySelector('.hw-slide-loader,.dl-thumb-loader');
                if (ld) ld.style.display = 'none';
            };
            window.historyNameKey = value => String(value || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
            const previousLoginAt = localStorage.getItem('tracker_presence_login_at');
            if (!localStorage.getItem('tracker_login_at') && previousLoginAt) localStorage.setItem('tracker_login_at', previousLoginAt);
            localStorage.removeItem('tracker_presence_login_at');
            sessionStorage.removeItem('tracker_presence_id');
            sessionStorage.removeItem('temp_admin_token');
            for (const key of Object.keys(localStorage)) {
                if (key.startsWith('local_notes_') || key.startsWith('local_dl_') || key.startsWith('tracker_hidden_history_') || ['tracker_offline_queue', 'tracker_event_queue', 'tracker_student_login_at'].includes(key)) localStorage.removeItem(key);
            }
            // ================= PERSISTENT ACTIVITY OUTBOX =================
window._trackerSyncBusy = false;
window._activitySyncedIds ||= new Map();
window._activityRetryDelay = 2000;
window.readActivityQueue = function() { try { const value = JSON.parse(localStorage.getItem('tracker_activity_queue') || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
window.activityCache = function() { try { const value = JSON.parse(localStorage.getItem('tracker_activity_cache') || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
try {
    const keep = row => row && row.kind !== 'visit' && !(row.kind === 'homework_tap' && row.buttonSource === 'GDocs_Link');
    localStorage.setItem('tracker_activity_cache', JSON.stringify(window.activityCache().filter(keep).slice(0, 3000)));
    localStorage.setItem('tracker_activity_queue', JSON.stringify(window.readActivityQueue().filter(keep)));
} catch {}
window.rememberActivity = function(record) {
    const rows = window.activityCache(), index = rows.findIndex(row => row.id === record.id);
    if (index < 0) rows.unshift(record); else if (Number(record.updatedAt || 0) >= Number(rows[index].updatedAt || 0)) rows[index] = record;
    localStorage.setItem('tracker_activity_cache', JSON.stringify(rows.slice(0, 3000)));
};
window.discardLocalActivity = function(id) {
    const keep = row => row && row.id !== id;
    try { localStorage.setItem('tracker_activity_queue', JSON.stringify(window.readActivityQueue().filter(keep))); } catch {}
    try { localStorage.setItem('tracker_activity_cache', JSON.stringify(window.activityCache().filter(keep))); } catch {}
};
window.recordActivity = async function(record, options = {}) {
    if (!record || !record.id || !record.student || record.student === 'Admin' || record.student === 'Unknown' || window.isAdmin) return Boolean(window.isAdmin);
    if (!record.loginAt) record.loginAt = window.historyNameKey(record.student) === window.historyNameKey(window.studentName) ? window.currentStudentLoginAt() : 0;
    try { window.rememberActivity(record); } catch {}
    const queue = window.readActivityQueue(), index = queue.findIndex(row => row.id === record.id);
    if (index < 0) queue.push(record); else if (Number(record.updatedAt || 0) >= Number(queue[index].updatedAt || 0)) queue[index] = record;
    try { localStorage.setItem('tracker_activity_queue', JSON.stringify(queue)); }
    catch (error) { console.warn('Could not persist activity for retry:', error); }
    if (options.requireCloud) {
        try {
            const response = await window.syncActivityBatch([record], { keepalive: Boolean(options.keepalive) });
            if (response.forceLogout && (!response.forceLogoutStudents || response.forceLogoutStudents.some(name => window.historyNameKey(name) === window.historyNameKey(record.student)))) { window.studentLogout?.(true, 'New Update By Ankit, Please Login Again'); return false; }
            const saved = Number(response.saved || 0) > 0;
            if (saved) window.discardLocalActivity(record.id);
            else if (!record.endedAt) window.discardLocalActivity(record.id);
            else window.scheduleActivityRetry?.();
            return saved;
        } catch (error) {
            if (!record.endedAt) window.discardLocalActivity(record.id);
            else window.scheduleActivityRetry?.();
            return false;
        }
    }
    if (options.immediate) window.processOfflineQueue({ keepalive: Boolean(options.keepalive) });
    else window.scheduleActivityRetry?.();
    return true;
};
window.prepareNotesTrackerMetadata = function(encoded) {
    if (!window.studentName || window.studentName === 'Admin' || window.isAdmin) { window._pendingHomeworkButton = null; return; }
    try {
        const source = JSON.parse(decodeURIComponent(encoded));
        const timestamp = Date.now();
        const clean = (value, field) => window.cleanTrackerMetadata(value, field || '');
        const chapterName = clean(source.chapterName, 'chapterName');
        const rawType = clean(source.buttonName);
        const buttonName = /^notes$/i.test(rawType) ? 'Notes' : rawType.replace(/^(\d{3,4})\s*p$/i, '$1P');
        if (source.buttonSource !== 'GDocs_Link') { window._pendingHomeworkButton = null; return; }
        window._pendingHomeworkButton = { buttonName, buttonSource: source.buttonSource, fileSize: clean(source.fileSize), subject: clean(source.subject), chapterNumber: clean(source.chapterNumber, 'chapterNumber'), chapterName, pageNumber: clean(source.pageNumber), topic: clean(source.topic, 'topic'), timestamp };
    } catch { window._pendingHomeworkButton = null; }
};
window.createDownloadActivityRecord = function(source) {
    if (!source || !window.studentName || window.studentName === 'Admin' || window.isAdmin) return null;
    const clean = (value, field) => window.cleanTrackerMetadata(value, field || '');
    const timestamp = Date.now();
    const chapterName = clean(source.chapterName, 'chapterName');
    return {
        id: window.activityId(), kind: 'homework_tap', student: window.studentName, timestamp, updatedAt: timestamp,
        subject: clean(source.subject), chapterNumber: clean(source.chapterNumber, 'chapterNumber'), chapterName,
        pageNumber: clean(source.pageNumber), topic: window.cleanDistinctTrackerTopic(source.topic, chapterName),
        buttonName: clean(source.buttonName), fileSize: clean(source.fileSize), buttonSource: 'GDrive_Link'
    };
};
window.renderCloudflareAdminNotice = function() {
    const key = 'tracker_cloudflare_worker_notice';
    const nodeId = 'cloudflare-worker-admin-notice';
    const node = document.getElementById(nodeId);
    if (!window.isAdmin) { node?.remove(); return; }
    let issue = null;
    try { issue = JSON.parse(localStorage.getItem(key) || 'null'); } catch {}
    if (!issue || Date.now() - Number(issue.at || 0) > 24 * 60 * 60 * 1000) { node?.remove(); return; }
    const banner = node || document.createElement('div');
    banner.id = nodeId;
    banner.className = 'fixed right-3 top-12 z-[100002] max-w-[260px] rounded-xl border border-amber-400/50 bg-[#211809]/95 p-3 text-left text-[10px] text-amber-100   backdrop-blur';
    banner.innerHTML = '<div class="flex items-start gap-2"><span class="text-amber-300">⚠</span><div><b class="block text-[11px]">Ankit’s Cloud sync issue</b><span data-worker-notice-message></span><div class="mt-1 text-[9px] text-amber-200/70">Local records stay on this device and retry when Ankit’s Cloud responds.</div></div><button type="button" data-dismiss-worker-notice class="ml-1 text-sm leading-none text-amber-200" aria-label="Dismiss">×</button></div>';
    banner.querySelector('[data-worker-notice-message]').textContent = issue.message || 'Repeated sync failures. Check the connection or service usage limits.';
    banner.querySelector('[data-dismiss-worker-notice]')?.addEventListener('click', () => { try { localStorage.removeItem(key); } catch {} banner.remove(); });
    if (!node) document.body.appendChild(banner);
};
window.noteCloudflareWorkerFailure = function(error) {
    const now = Date.now();
    if (!window._workerFailureWindow || now - window._workerFailureWindow > 60000) { window._workerFailureWindow = now; window._workerFailureCount = 0; }
    window._workerFailureCount = Number(window._workerFailureCount || 0) + 1;
    const status = Number(error?.status || 0);
    const message = String(error?.message || 'Worker request failed');
    const limitSignal = status === 429 || status === 1027 || /(?:error\s*)?1027\b|quota|daily request limit|daily limit|rate limit|too many requests|exceeded.*limit/i.test(message);
    if (!limitSignal && window._workerFailureCount < 3) return;
    const notice = { at: now, failures: window._workerFailureCount, status, message: status === 1027 || /1027\b/.test(message) ? 'Ankit’s Cloud error 1027: the daily request limit was reached.' : limitSignal ? `The service returned a limit error${status ? ` (${status})` : ''}.` : `The service failed ${window._workerFailureCount} times in one minute. This may be a usage limit or a connection issue.` };
    try { localStorage.setItem('tracker_cloudflare_worker_notice', JSON.stringify(notice)); } catch {}
    window.renderCloudflareAdminNotice?.();
};
window.noteCloudflareWorkerSuccess = function() {
    window._workerFailureWindow = 0;
    window._workerFailureCount = 0;
    try { localStorage.removeItem('tracker_cloudflare_worker_notice'); } catch {}
    document.getElementById('cloudflare-worker-admin-notice')?.remove();
};
window.postTrackerJson = async function(action, payload, options = {}) {
    let response;
    const studentKey = options.studentKey || (!window.isAdmin ? window.studentName : '');
    const studentHeaders = !options.token && studentKey && studentKey !== 'Admin'
        ? { 'X-Student-Key': encodeURIComponent(studentKey) } : {};
    try {
        response = await (window.trackerFetchWithTimeout
            ? window.trackerFetchWithTimeout(window.WORKER_URL + '?action=' + encodeURIComponent(action), { method: 'POST', headers: { 'Content-Type': 'application/json', ...studentHeaders, ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}) }, body: JSON.stringify(payload), keepalive: Boolean(options.keepalive), cache: 'no-store' }, 10000)
            : fetch(window.WORKER_URL + '?action=' + encodeURIComponent(action), { method: 'POST', headers: { 'Content-Type': 'application/json', ...studentHeaders, ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}) }, body: JSON.stringify(payload), keepalive: Boolean(options.keepalive), cache: 'no-store' }));
    } catch (error) { window.noteCloudflareWorkerFailure(error); throw error; }
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); }
    catch {
        const error = new Error(/1027\b/.test(raw) ? 'Ankit’s Cloud daily request limit reached' : `The service returned an invalid response (${response.status})`);
        error.status = response.status;
        window.noteCloudflareWorkerFailure(error);
        throw error;
    }
    if (!response.ok) { const error = new Error(data.error || 'Cloud sync failed (' + response.status + ')'); error.status = response.status; window.noteCloudflareWorkerFailure(error); throw error; }
    window.noteCloudflareWorkerSuccess();
    return data;
};
window.formatTrackerDateTime = function(value) {
    const date = new Date(Number(value));
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(date);
};
window.formatTrackerSessionBadge = function(value, refNow) {
    const date = new Date(Number(value));
    if (Number.isNaN(date.getTime())) return { tag: '', tone: 'old', dateText: '—' };
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fmt = window._trackerIstDayFmt || (window._trackerIstDayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'long' }));
    const getIst = dt => {
        const map = {};
        for (const p of fmt.formatToParts(dt)) map[p.type] = p.value;
        return { year: Number(map.year), month: Number(map.month), day: Number(map.day), weekday: map.weekday || '' };
    };
    const t = getIst(date);
    const n = getIst(refNow ? new Date(Number(refNow)) : new Date());
    const dateText = `${String(t.day).padStart(2, '0')} ${monthNames[t.month - 1] || ''} ${t.year}, ${t.weekday}`;
    const diffDays = Math.round((Date.UTC(n.year, n.month - 1, n.day) - Date.UTC(t.year, t.month - 1, t.day)) / 86400000);
    let tag = '';
    let tone = 'old';
    if (diffDays <= 0) {
        tag = 'Today';
        tone = 'today';
    } else if (diffDays === 1) {
        tag = 'Yesterday';
        tone = 'yesterday';
    } else {
        const calMonths = (n.year - t.year) * 12 + (n.month - t.month) - (n.day < t.day ? 1 : 0);
        if (calMonths >= 12) {
            const yrs = Math.floor(calMonths / 12);
            tag = `${yrs} ${yrs === 1 ? 'Year' : 'Years'} Ago`;
        } else if (calMonths >= 1) {
            tag = `${calMonths} ${calMonths === 1 ? 'Month' : 'Months'} Ago`;
        } else if (diffDays >= 7) {
            const wks = Math.floor(diffDays / 7);
            tag = `${wks} ${wks === 1 ? 'Week' : 'Weeks'} Ago`;
        } else {
            tag = `${diffDays} Days Ago`;
        }
    }
    return { tag, tone, dateText };
};
window.currentStudentLoginAt = function() {
    let loginAt = Number(localStorage.getItem('tracker_login_at') || 0);
    if (!loginAt && window.studentName && window.studentName !== 'Admin' && !window.isAdmin) {
        loginAt = Date.now();
        localStorage.setItem('tracker_login_at', String(loginAt));
    }
    return loginAt;
};
window.syncActivityBatch = function(batch, options = {}) {
    const prior = options.keepalive ? Promise.resolve() : (window._activitySyncChain || Promise.resolve());
    const task = prior.catch(() => {}).then(async () => {
        if (!navigator.onLine) throw new Error('Internet connection is unavailable');
        if (window.isAdmin) return { success: true, saved: 0 };
        const hidden = new Set(window.readHiddenStudentActivity?.() || []);
        const queue = window.readActivityQueue();
        const syncedIds = window._activitySyncedIds || new Map();
        const available = batch.filter(row => !hidden.has(row.id) && queue.some(queued => queued.id === row.id && Number(queued.updatedAt || 0) >= Number(row.updatedAt || 0)));
        const alreadySynced = batch.filter(row => !hidden.has(row.id) && Number(syncedIds.get(row.id) || 0) >= Number(row.updatedAt || 0));
        if (!available.length) return { success: true, saved: alreadySynced.length };
        const groups = new Map();
        for (const row of available) {
            const owner = String(row.student || '').trim();
            if (!owner || owner === 'Admin') continue;
            if (!groups.has(owner)) groups.set(owner, []);
            groups.get(owner).push(row);
        }
        let saved = alreadySynced.length;
        const forceLogoutStudents = [];
        for (const [owner, records] of groups) {
            const loginAt = Number(records.find(row => Number(row.loginAt) > 0)?.loginAt || (window.historyNameKey(owner) === window.historyNameKey(window.studentName) ? window.currentStudentLoginAt() : 0));
            if (!loginAt) continue;
            const response = await window.postTrackerJson('student_activity', { records, loginAt }, { keepalive: Boolean(options.keepalive), studentKey: owner });
            if (response.forceLogout) {
                forceLogoutStudents.push(owner);
                const blockedIds = new Set(records.map(row => row.id));
                localStorage.setItem('tracker_activity_queue', JSON.stringify(window.readActivityQueue().filter(row => !blockedIds.has(row.id))));
                localStorage.setItem('tracker_activity_cache', JSON.stringify(window.activityCache().filter(row => !blockedIds.has(row.id))));
                continue;
            }
            const synced = new Map(records.map(row => [row.id, Number(row.updatedAt || 0)]));
            const remainingForOwner = window.readActivityQueue().filter(row => !synced.has(row.id) || Number(row.updatedAt || 0) > synced.get(row.id));
            localStorage.setItem('tracker_activity_queue', JSON.stringify(remainingForOwner));
            window._activitySyncedIds ||= new Map();
            records.forEach(row => window._activitySyncedIds.set(row.id, Number(row.updatedAt || 0)));
            saved += Number(response.saved || 0);
        }
        const remaining = window.readActivityQueue();
        window._activitySyncError = '';
        window.activityCloudSync = { ok: true, error: '', origin: location.origin, checkedAt: Date.now(), pending: remaining.length };
        window._activityRetryDelay = 2000;
        if (window._activityRetryTimer && !remaining.length) { clearTimeout(window._activityRetryTimer); window._activityRetryTimer = null; }
        return { success: true, saved, forceLogout: forceLogoutStudents.length > 0, forceLogoutStudents };
    });
    if (!options.keepalive) window._activitySyncChain = task.catch(() => {});
    return task;
};
window.scheduleActivityRetry = function() {
    if (!navigator.onLine || window.isAdmin || !window.readActivityQueue().length || window._activityRetryTimer) return;
    const delay = Math.min(60000, Number(window._activityRetryDelay || 2000));
    window._activityRetryDelay = Math.min(60000, delay * 2);
    window._activityRetryTimer = setTimeout(() => { window._activityRetryTimer = null; window.processOfflineQueue?.(); }, delay);
};
window.processOfflineQueue = async function(options = {}) {
    if (window._trackerSyncBusy || !navigator.onLine || window.isAdmin) return;
    const hidden = new Set(window.readHiddenStudentActivity ? window.readHiddenStudentActivity() : []);
    const pending = window.readActivityQueue();
    const currentStudent = window.studentName && window.studentName !== 'Admin' ? window.studentName : '';
    const batch = pending.filter(row => !hidden.has(row.id) && (Number(row.loginAt) > 0 || (currentStudent && window.historyNameKey(row.student) === window.historyNameKey(currentStudent)))).slice(0, options.keepalive ? 1 : 100);
    if (batch.length !== pending.length) localStorage.setItem('tracker_activity_queue', JSON.stringify(pending.filter(row => !hidden.has(row.id))));
    if (!batch.length) return;
    window._trackerSyncBusy = true;
    try {
        const response = await window.syncActivityBatch(batch, { keepalive: Boolean(options.keepalive) });
        if (response.forceLogout && currentStudent && response.forceLogoutStudents?.some(name => window.historyNameKey(name) === window.historyNameKey(currentStudent))) { window.studentLogout?.(true, 'New Update By Ankit, Please Login Again'); return; }
        if (window.readActivityQueue().some(row => Number(row.loginAt) > 0 || (currentStudent && window.historyNameKey(row.student) === window.historyNameKey(currentStudent)))) window.scheduleActivityRetry();
    } catch (error) {
        window._activitySyncError = error.message || 'Cloud sync failed';
        window.activityCloudSync = { ok: false, error: window._activitySyncError, origin: location.origin };
        window.scheduleActivityRetry();
    }
    finally { window._trackerSyncBusy = false; }
};
window.addEventListener('online', window.processOfflineQueue);
window.addEventListener('focus', window.processOfflineQueue);
document.addEventListener('visibilitychange', () => { if (!document.hidden) window.processOfflineQueue(); });
window.loadStudentActivity = async function() {
    const params = new URLSearchParams({ action: 'get_student_events' });
    const token = localStorage.getItem('admin_token') || '';
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    const local = window.isAdmin ? [] : window.activityCache().filter(row => Number(row.timestamp || 0) >= cutoff && window.historyNameKey(row.student) === window.historyNameKey(window.studentName));
    let cloud = [];
    const studentNames = [];
    const hiddenIds = new Set(window.readHiddenStudentActivity ? window.readHiddenStudentActivity() : []);
    try {
        let page = null;
        do {
            if (window.isAdmin && page !== null) params.set('page', String(page));
            const headers = token ? { Authorization: 'Bearer ' + token } : (!window.isAdmin && window.studentName ? { 'X-Student-Key': encodeURIComponent(window.studentName) } : {});
            const response = await (window.trackerFetchWithTimeout
                ? window.trackerFetchWithTimeout(window.WORKER_URL + '?' + params.toString(), { headers, cache: 'no-store' }, 10000)
                : fetch(window.WORKER_URL + '?' + params.toString(), { headers, cache: 'no-store' }));
            const payload = await response.json().catch(() => ({}));
            if (response.ok && !Array.isArray(payload.records)) { const error = new Error('Worker returned an invalid history response'); error.status = response.status; window.noteCloudflareWorkerFailure(error); throw error; }
            if (!response.ok) { const error = new Error(payload.error || 'Activity could not be loaded (' + response.status + ')'); error.status = response.status; window.noteCloudflareWorkerFailure(error); if (window.isAdmin && response.status === 401) window.expireAdminSession?.(); throw error; }
            cloud.push(...(Array.isArray(payload.records) ? payload.records : []));
            if (window.isAdmin && Array.isArray(payload.students)) studentNames.push(...payload.students);
            if (!window.isAdmin && Array.isArray(payload.hiddenIds)) payload.hiddenIds.forEach(id => hiddenIds.add(String(id)));
            if (!window.isAdmin && Array.isArray(payload.deletedIds)) payload.deletedIds.forEach(id => hiddenIds.add(String(id)));
            page = window.isAdmin ? payload.nextPage : null;
        } while (page !== null);
        window.noteCloudflareWorkerSuccess?.();
        window._trackerStudentNames = [...new Map(studentNames.map(name => [window.historyNameKey(name), name])).values()];
        window.activityCloudSync = { ok: true, error: '', origin: location.origin, checkedAt: Date.now() };
        if (!window.isAdmin) {
            localStorage.setItem('tracker_hidden_activity_ids', JSON.stringify([...hiddenIds].slice(-3000)));
            for (const key of ['tracker_activity_cache', 'tracker_activity_queue']) {
                try { localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key) || '[]').filter(row => !hiddenIds.has(row.id) && Number(row.timestamp || 0) >= cutoff))); } catch {}
            }
        }
    } catch (error) {
        if (!error.status) window.noteCloudflareWorkerFailure?.(error);
        window.activityCloudSync = { ok: false, error: error.message || 'Cloud history unavailable', origin: location.origin, checkedAt: Date.now() };
        if (window.isAdmin || !local.length) throw error;
    }
    const merged = new Map();
    [...cloud, ...local].forEach(row => { if (!window.isAdmin && hiddenIds.has(row.id)) return; const old = merged.get(row.id); if (!old || Number(row.updatedAt || 0) >= Number(old.updatedAt || 0)) merged.set(row.id, row); });
    return [...merged.values()].sort((x,y) => Number(y.timestamp) - Number(x.timestamp));
};
window.recoverInterruptedNotesSession = function() {
    clearTimeout(window._notesRecoveryTimer);
    const inspect = () => {
        try {
            if (window.studySession?.active) return;
            let session = JSON.parse(sessionStorage.getItem('tracker_active_notes_session') || 'null');
            const fromLegacyLocalStorage = !session;
            if (!session) session = JSON.parse(localStorage.getItem('tracker_active_notes_session') || 'null');
            if (!session || session.endedAt || window.historyNameKey(session.student) !== window.historyNameKey(window.studentName)) return;
            const now = Date.now(), lastSeenAt = Number(session.lastSeenAt || session.startedAt || session.timestamp);
            if (fromLegacyLocalStorage && now - lastSeenAt < 60000) {
                window._notesRecoveryTimer = setTimeout(inspect, 15000);
                return;
            }
            const endedAt = Number.isFinite(lastSeenAt) ? Math.min(now, lastSeenAt) : now;
            Object.assign(session, { endedAt, duration: Math.max(0, endedAt - Number(session.startedAt || session.timestamp)), updatedAt: now, recovered: true });
            try { sessionStorage.removeItem('tracker_active_notes_session'); } catch {}
            try { localStorage.removeItem('tracker_active_notes_session'); } catch {}
            window.recordActivity(session, { immediate: true });
            return;
        } catch {}
        window._notesRecoveryTimer = setTimeout(inspect, 15000);
    };
    inspect();
};

// ================= NAYA: SMART NAME CACHE & SESSION ENGINE =================
            window.studentName = localStorage.getItem('tracker_student_name') || (localStorage.getItem('admin_token') ? 'Admin' : null);
            if (window.studentName && window.studentName !== 'Admin') window.recoverInterruptedNotesSession();
            window.recordStudentEvent = async function(kind) {
                const student = window.studentName;
                if (!student || student === 'Admin' || window.isAdmin || kind !== 'login') return;
                const timestamp = Date.now();
                window.recordActivity({ id: window.activityId(), student, kind, timestamp, updatedAt: timestamp }, { immediate: true });
            };
            if (window.readActivityQueue().length) setTimeout(window.processOfflineQueue, 0);

            window.closeAllScreenPopups = function() {
                window.closeHomeworkNotice?.();
                document.getElementById('summary-read-modal')?.remove();
                document.getElementById('chapter-info-popup')?.remove();
                document.getElementById('history-menu-popup')?.remove();
                document.getElementById('student-events-modal')?.remove();
                document.getElementById('student-history-modal')?.classList.add('hidden');
                const popupBox = document.getElementById('date-detail-popup');
                const popupOverlay = document.getElementById('popup-overlay');
                if (popupBox) {
                    popupBox.classList.add('scale-90', 'opacity-0', 'hidden');
                }
                if (popupOverlay) {
                    popupOverlay.classList.add('opacity-0', 'hidden');
                }
                document.getElementById('mini-tracker')?.classList.remove('blur-sm', 'opacity-40', 'pointer-events-none');
                document.getElementById('calendar-tabs-container')?.classList.remove('blur-sm', 'opacity-40', 'pointer-events-none');
                document.getElementById('calendar-grid-container')?.classList.remove('blur-sm', 'opacity-40', 'pointer-events-none');
                document.body.classList.remove('overflow-hidden');
                window.SceneActivity?.refresh?.();
            };
            window.closeSummaryReadPopup = function() {
                if (window._summaryIframeObserver) {
                    try { window._summaryIframeObserver.disconnect(); } catch {}
                    window._summaryIframeObserver = null;
                }
                document.getElementById('summary-read-modal')?.remove();
                document.body.classList.remove('overflow-hidden');
                window.SharedJumpTop?.schedule?.();
                window.SceneActivity?.refresh?.();
            };
            window.syncSummaryReadTheme = function() {
                const modal = document.getElementById('summary-read-modal');
                if (!modal) return;
                const isDay = document.documentElement.classList.contains('day-theme-active');
                modal.dataset.colorMode = isDay ? 'day' : 'night';
                const iframe = modal.querySelector('iframe');
                if (!iframe) return;
                iframe.style.colorScheme = isDay ? 'light' : 'dark';
                iframe.style.backgroundColor = isDay ? '#ffffff' : '#0a0c12';
                try {
                    iframe.contentWindow?.postMessage({ type: 'tracker-theme-change', theme: isDay ? 'day' : 'night', isDay }, '*');
                } catch {}
                try {
                    const doc = iframe.contentDocument;
                    if (!doc || !doc.documentElement) return;
                    doc.documentElement.classList.toggle('day-theme-active', isDay);
                    doc.documentElement.classList.toggle('light-mode', isDay);
                    doc.body?.classList.toggle('day-theme-active', isDay);
                    doc.body?.classList.toggle('day-theme', isDay);
                    doc.defaultView?.SharedJumpTop?.schedule?.();
                    doc.documentElement.dataset.colorMode = isDay ? 'day' : 'night';
                    doc.documentElement.style.colorScheme = isDay ? 'light' : 'dark';
                    let dayStyle = doc.getElementById('tracker-summary-day-style');
                    if (isDay && !doc.documentElement.hasAttribute('data-native-day-theme')) {
                        if (!dayStyle && doc.head) {
                            dayStyle = doc.createElement('style');
                            dayStyle.id = 'tracker-summary-day-style';
                            dayStyle.textContent = `
                                html.day-theme-active, html.day-theme-active body { background:#f8fbff !important; background-color:#f8fbff !important; color:#0f172a !important; }
                                html.day-theme-active header, html.day-theme-active nav, html.day-theme-active main, html.day-theme-active section, html.day-theme-active article, html.day-theme-active aside, html.day-theme-active [role="toolbar"], html.day-theme-active .card, html.day-theme-active .summary-card, html.day-theme-active [class*="bg-[#"], html.day-theme-active [class*="bg-gray-9"], html.day-theme-active [class*="bg-slate-9"], html.day-theme-active [class*="bg-black"] { background:#ffffff !important; background-color:#ffffff !important; color:#0f172a !important; border-color:#cbd5e1 !important; }
                                html.day-theme-active button, html.day-theme-active [role="button"] { background:#f1f5f9 !important; background-color:#f1f5f9 !important; color:#0f172a !important; border-color:#94a3b8 !important; }
                                html.day-theme-active h1, html.day-theme-active h2, html.day-theme-active h3, html.day-theme-active h4, html.day-theme-active p, html.day-theme-active li, html.day-theme-active span, html.day-theme-active td, html.day-theme-active th, html.day-theme-active blockquote, html.day-theme-active em, html.day-theme-active small { color:#1e293b !important; }
                                html.day-theme-active strong, html.day-theme-active b { color:#0f172a !important; }
                                html.day-theme-active a { color:#0369a1 !important; }
                            `;
                            doc.head.appendChild(dayStyle);
                        }
                        const view = doc.defaultView;
                        if (view && doc.body) {
                            const parseRgb = str => {
                                const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
                                if (!m) return null;
                                return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
                            };
                            const pendingWrites = [];
                            const skipTags = new Set(['SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'IMG', 'VIDEO', 'CANVAS', 'SCRIPT', 'STYLE', 'BR', 'HR']);
                            doc.body.querySelectorAll('*').forEach(el => {
                                const tag = el.tagName;
                                if (!tag || skipTags.has(tag)) return;
                                const cs = view.getComputedStyle(el);
                                const bg = parseRgb(cs.backgroundColor);
                                const bgLum = bg ? ((0.299 * bg.r + 0.587 * bg.g + 0.114 * bg.b) / 255) : 1;
                                const bgSpread = bg ? (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) : 0;
                                const hasDarkNeutralBg = bg && bg.a > 0.2 && bgLum < 0.44 && bgSpread <= 42;
                                const hasDarkGradient = /linear-gradient|radial-gradient/i.test(cs.backgroundImage) && /rgba?\(\s*([0-2]?\d)\s*,\s*([0-3]?\d)\s*,\s*([0-4]?\d)/i.test(cs.backgroundImage);
                                let nextBg = '';
                                let convertedToLight = false;
                                if (hasDarkNeutralBg || hasDarkGradient) {
                                    nextBg = tag === 'A' ? '#eff6ff' : ((tag === 'BUTTON' || el.getAttribute('role') === 'button') ? '#f1f5f9' : '#ffffff');
                                    convertedToLight = true;
                                }
                                let nextFg = '';
                                const fg = parseRgb(cs.color);
                                const onDarkBadge = !convertedToLight && bg && bg.a > 0.5 && bgSpread > 42 && bgLum < 0.55;
                                if (fg && fg.a > 0.2 && !onDarkBadge) {
                                    const lum = (0.299 * fg.r + 0.587 * fg.g + 0.114 * fg.b) / 255;
                                    const spread = Math.max(fg.r, fg.g, fg.b) - Math.min(fg.r, fg.g, fg.b);
                                    if (lum > 0.44) {
                                        if (spread < 38) nextFg = '#1e293b';
                                        else if (fg.r > fg.g && fg.g >= fg.b) nextFg = '#b45309';
                                        else if (fg.b >= fg.r && fg.g >= fg.r) nextFg = '#0369a1';
                                        else if (fg.g > fg.r && fg.g > fg.b) nextFg = '#15803d';
                                        else nextFg = '#7e22ce';
                                    }
                                }
                                if (nextBg || nextFg) pendingWrites.push([el, nextBg, nextFg]);
                            });
                            pendingWrites.forEach(([el, nextBg, nextFg]) => {
                                if (nextBg) {
                                    if (!('trackerOrigBg' in el.dataset)) el.dataset.trackerOrigBg = el.style.backgroundColor || '';
                                    if (!('trackerOrigBgImg' in el.dataset)) el.dataset.trackerOrigBgImg = el.style.backgroundImage || '';
                                    if (!('trackerOrigBorder' in el.dataset)) el.dataset.trackerOrigBorder = el.style.borderColor || '';
                                    el.style.setProperty('background', nextBg, 'important');
                                    el.style.setProperty('background-image', 'none', 'important');
                                    el.style.setProperty('border-color', '#94a3b8', 'important');
                                }
                                if (nextFg) {
                                    if (!('trackerOrigColor' in el.dataset)) el.dataset.trackerOrigColor = el.style.color || '';
                                    el.style.setProperty('color', nextFg, 'important');
                                }
                            });
                        }
                    } else if (!isDay) {
                        if (dayStyle) dayStyle.remove();
                        if (doc.body) {
                            doc.body.querySelectorAll('[data-tracker-orig-bg], [data-tracker-orig-color]').forEach(el => {
                                if ('trackerOrigBg' in el.dataset) {
                                    if (el.dataset.trackerOrigBg) el.style.backgroundColor = el.dataset.trackerOrigBg;
                                    else el.style.removeProperty('background');
                                    delete el.dataset.trackerOrigBg;
                                }
                                if ('trackerOrigBgImg' in el.dataset) {
                                    if (el.dataset.trackerOrigBgImg) el.style.backgroundImage = el.dataset.trackerOrigBgImg;
                                    else el.style.removeProperty('background-image');
                                    delete el.dataset.trackerOrigBgImg;
                                }
                                if ('trackerOrigBorder' in el.dataset) {
                                    if (el.dataset.trackerOrigBorder) el.style.borderColor = el.dataset.trackerOrigBorder;
                                    else el.style.removeProperty('border-color');
                                    delete el.dataset.trackerOrigBorder;
                                }
                                if ('trackerOrigColor' in el.dataset) {
                                    if (el.dataset.trackerOrigColor) el.style.color = el.dataset.trackerOrigColor;
                                    else el.style.removeProperty('color');
                                    delete el.dataset.trackerOrigColor;
                                }
                            });
                        }
                    }
                } catch {}
            };
            window.openSummaryReadPopup = function(chapterNumber, pageName = 'sst.html', subjectLabel = 'SST', accent = '#c084fc') {
                const number = String(chapterNumber ?? '').replace(/[^0-9]/g, '');
                if (!number) return;
                const page = pageName === 'science.html' ? 'science.html' : 'sst.html';
                const label = subjectLabel === 'Science' ? 'Science' : 'SST';
                const kind = label === 'Science' ? 'science' : 'sst';
                const isDay = document.documentElement.classList.contains('day-theme-active');
                const safeAccent = /^#[0-9a-f]{6}$/i.test(String(accent)) ? accent : (label === 'Science' ? '#4ade80' : '#c084fc');
                const headerAccent = isDay ? (kind === 'science' ? '#15803d' : '#7e22ce') : safeAccent;
                window.closeSummaryReadPopup();
                document.body.classList.add('overflow-hidden');
                document.body.insertAdjacentHTML('beforeend', `<div id="summary-read-modal" data-color-mode="${isDay ? 'day' : 'night'}" class="fixed inset-0 z-[100000] flex items-center justify-center bg-black/85 p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="${label} chapter summary" onclick="if(event.target===this)window.closeSummaryReadPopup()"><section class="flex w-full max-w-[760px] min-h-0 flex-col overflow-hidden rounded-2xl bg-[#090b12]  " style="border:1px solid ${headerAccent}66"><header class="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5"><div class="min-w-0 flex-1"><b data-summary-accent-kind="${kind}" class="block text-[11px] font-black uppercase tracking-widest truncate" style="color:${headerAccent}">Chapter ${number} · ${label} Summary</b><span class="block text-[9px] text-gray-500">Read on this tracker page</span></div><div data-summary-header-actions class="flex shrink-0 items-center gap-2"><button type="button" data-summary-close onclick="window.closeSummaryReadPopup()" aria-label="Close summary" class="h-9 w-9 shrink-0 rounded-full border border-red-400/40 bg-red-500/10 text-lg text-red-300">×</button></div></header><iframe title="${label} chapter ${number} summary" src="${page}?read=1&ch=${number}&theme=${isDay ? 'day' : 'night'}&accent=${encodeURIComponent(headerAccent)}" class="min-h-0 w-full flex-1 border-0 ${isDay ? 'bg-white' : 'bg-[#0a0c12]'}" style="color-scheme:${isDay ? 'light' : 'dark'};background:${isDay ? '#ffffff' : '#0a0c12'}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></section></div>`);
                const summaryPopup = document.getElementById('summary-read-modal');
                const summaryThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-summary-read');
                if (summaryPopup && summaryThemeSwitch) {
                    summaryThemeSwitch.style.cssText = '--toggle-size:7.5px;position:relative;flex:0 0 auto;display:flex;width:48px;height:26px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                    const headerActions = summaryPopup.querySelector('[data-summary-header-actions]');
                    const closeBtn = headerActions?.querySelector('[data-summary-close]');
                    if (headerActions && closeBtn) headerActions.insertBefore(summaryThemeSwitch, closeBtn);
                }
                const iframe = document.querySelector('#summary-read-modal iframe');
                if (iframe) iframe.addEventListener('load', () => {
                    window.syncSummaryReadTheme();
                    try {
                        const doc = iframe.contentDocument;
                        if (doc && doc.body && window.MutationObserver) {
                            if (window._summaryIframeObserver) window._summaryIframeObserver.disconnect();
                            let syncRaf = 0;
                            window._summaryIframeObserver = new MutationObserver(() => {
                                if (syncRaf) return;
                                syncRaf = requestAnimationFrame(() => {
                                    syncRaf = 0;
                                    if (document.documentElement.classList.contains('day-theme-active')) window.syncSummaryReadTheme();
                                });
                            });
                            window._summaryIframeObserver.observe(doc.body, { childList: true, subtree: true });
                        }
                    } catch {}
                }, { passive: true });
                window.SceneActivity?.refresh?.();
            };
            window.summaryChapterControls = function(subject, chapter, themeAccent = '') {
                const subjectKey = String(subject || '').toLowerCase().replace(/[^a-z]/g, '');
                const isSST = subjectKey.includes('sst') || subjectKey.includes('socialstudies') || subjectKey.includes('socialscience') || ['geography','history','civics','economics','cultureandheritage'].includes(subjectKey);
                const isScience = subjectKey.includes('science') || ['biology','physics','chemistry'].includes(subjectKey);
                if (!isSST && !isScience) return '';
                const page = isScience ? 'science.html' : 'sst.html';
                const label = isScience ? 'Science' : 'SST';
                const kind = isScience ? 'science' : 'sst';
                const parsed = window.parseTrackerChapter(chapter);
                const number = String(parsed?.chapterNumber || String(chapter || '').match(/\d+/)?.[0] || '').replace(/[^0-9]/g, '');
                if (!number) return '';
                const readColor = themeAccent || (isScience ? '#4ade80' : '#c084fc');
                const visitColor = themeAccent || (isScience ? '#86efac' : '#67e8f9');
                return `<div class="chapter-info-summary w-full" data-summary-subject="${kind}"><div class="mb-1.5 text-[10px] font-black uppercase tracking-[0.12em]" style="color:${readColor}">${label} Summary</div><div class="grid grid-cols-2 gap-2"><a href="#" role="button" data-summary-action="read" onclick="event.preventDefault();event.stopPropagation();window.openSummaryReadPopup(${number},'${page}','${label}','${readColor}')" class="min-h-[38px] rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1" style="text-decoration:none;border:1px solid ${readColor};color:${readColor};background:${readColor}18"><i class="fa-solid fa-book-open"></i> Read</a><a href="${page}?ch=${number}" data-summary-action="visit" onclick="event.stopPropagation()" class="min-h-[38px] rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1" style="text-decoration:none;border:1px solid ${visitColor};color:${visitColor};background:${visitColor}18">Visit</a></div></div>`;
            };
            window.handleSubjectClick = function(subj) {
                if (!window.requireTrackerLogin(subj)) return;
                window.showSubjectOverview(subj);
            };

            window.showNamePrompt = function() {
                let existing = document.getElementById('name-prompt-modal');
                if(existing) existing.remove();
                if (!document.getElementById('nebula-login-styles')) {
                    document.head.insertAdjacentHTML('beforeend', `<style id="nebula-login-styles">
                        .nebula-login-card{position:relative;overflow:hidden;border:1px solid #00f3ff55;background:linear-gradient(145deg,#121a27,#090c13 72%);}
                        .nebula-login-card:before{position:absolute;top:0;left:12%;width:76%;height:1px;background:linear-gradient(90deg,transparent,#44efff,transparent);content:""}
                        .nebula-login-icon{display:grid;width:64px;height:64px;place-items:center;margin:0 auto 18px;border:1px solid #00f3ff55;border-radius:22px;background:linear-gradient(145deg,#00f3ff22,#347cf322);color:#64edff;}
                        .nebula-input{position:relative;width:100%;margin:28px auto 18px}
                        .nebula-input .input{box-sizing:border-box;width:100%;height:58px;padding:17px 15px 12px;border:1px solid #344154;border-radius:12px;outline:none;background:#080d15;color:#fff;font-size:16px;font-weight:650;transition:border-color .25s}
                        .nebula-input .input:focus{border-color:#48e5f5;}
                        .nebula-input .user-label{position:absolute;top:18px;left:14px;padding:0 5px;pointer-events:none;background:#080d15;color:#8492a7;font-size:14px;transition:transform .25s,top .25s,font-size .25s,color .25s}
                        .nebula-input .input:focus~.user-label,.nebula-input .input:not(:placeholder-shown)~.user-label{top:-8px;left:11px;color:#68ebf6;font-size:11px}
                        .nebula-input .input.border-red-500{border-color:#ef4444;}
                        .nebula-particle{position:absolute;top:50%;left:12px;width:5px;height:5px;border-radius:50%;pointer-events:none;opacity:0;filter:blur(.5px);mix-blend-mode:screen}
                        .nebula-input .input:focus~.nebula-particle{animation:nebula-float 1.8s var(--delay) ease-out both}
                        @keyframes nebula-float{0%{transform:translate(0,-50%) scale(.65);opacity:0;background:#c774ff}20%{opacity:.85}100%{transform:translate(var(--tx),var(--ty)) scale(1.1);opacity:0;background:#6df2ff}}
                        @media(prefers-reduced-motion:reduce){.nebula-login-card *,.nebula-login-card *:before,.nebula-login-card *:after{animation:none!important;transition:none!important}}
                    </style>`);
                }
                let html = `
                <div id="name-prompt-modal" class="fixed inset-0 z-[999999] flex items-center justify-center bg-black/90 backdrop-blur-md p-4 opacity-0 transition-opacity duration-300">
                    <div class="nebula-login-card w-full max-w-[370px] rounded-[26px] p-6 sm:p-7 transform scale-95 transition-all duration-300 text-center">
                        <div class="nebula-login-icon"><i class="fa-solid fa-user-astronaut text-[27px]"></i></div>
                        <h3 onclick="window.handleAdminTap(window.pendingSubject)" class="text-white text-[21px] font-extrabold tracking-tight mb-1 cursor-pointer select-none">Hi, I'm Ankit.</h3>
                        <p class="text-slate-400 text-[10px] font-bold tracking-[.18em] uppercase">What's your username?</p>
                        <div class="nebula-input">
                            <input required type="text" name="username" id="student-name-input" placeholder=" " class="input" autocomplete="off" aria-label="Username">
                            <label for="student-name-input" class="user-label">Username</label>
                            <div class="nebula-particle" style="--tx:28px;--ty:-14px;--delay:.1s"></div>
                            <div class="nebula-particle" style="--tx:70px;--ty:-7px;--delay:.3s"></div>
                            <div class="nebula-particle" style="--tx:42px;--ty:11px;--delay:.5s"></div>
                            <div class="nebula-particle" style="--tx:98px;--ty:4px;--delay:.2s"></div>
                            <div class="nebula-particle" style="--tx:14px;--ty:-25px;--delay:.4s"></div>
                            <div class="nebula-particle" style="--tx:84px;--ty:14px;--delay:.6s"></div>
                        </div>
                        <button onclick="window.saveStudentName()" class="w-full rounded-xl bg-gradient-to-r from-cyan-300 to-sky-400 py-3.5 text-[12px] font-black uppercase tracking-[.14em] text-slate-950   transition-transform active:scale-[.98]">
                            Continue <i class="fa-solid fa-arrow-right ml-2"></i>
                        </button>
                    </div>
                </div>`;
                document.body.insertAdjacentHTML('beforeend', html);
                
                setTimeout(() => {
                    let modal = document.getElementById('name-prompt-modal');
                    if(modal) {
                        modal.classList.remove('opacity-0');
                        modal.firstElementChild.classList.remove('scale-95');
                        window.SceneActivity?.refresh?.();
                        document.getElementById('student-name-input').focus();
                    }
                }, 50);
            };

            const initialIndexParams = new URLSearchParams(location.search);
            const initialRouteSubject = String(initialIndexParams.get('subject') || '').trim();
            const initialRouteTab = String(initialIndexParams.get('tab') || '').trim().toLowerCase();
            const initialRouteRow = Number(initialIndexParams.get('row') || 0);
            const initialRouteTitle = String(initialIndexParams.get('hwtitle') || '').trim();
            if (initialRouteSubject) {
                window.pendingSubject = initialRouteSubject;
                if (initialRouteTab === 'homework') {
                    window.pendingHomeworkTab = true;
                    window.queuePendingHomeworkRedirect?.(initialRouteSubject, initialRouteRow, initialRouteTitle);
                }
            }
            window.requireTrackerLogin = function(subjectName) {
                if (window.studentName || window.isAdmin) return true;
                if (subjectName) window.pendingSubject = subjectName;
                document.documentElement.classList.add('tracker-auth-required');
                if (!document.getElementById('name-prompt-modal')) window.showNamePrompt();
                return false;
            };
            if (!window.studentName && !window.isAdmin) window.showNamePrompt();

            window.saveStudentName = function() {
                let input = document.getElementById('student-name-input');
                let name = input.value.trim();
                if(name.length < 2) {
                    input.classList.add('border-red-500');
                    setTimeout(() => input.classList.remove('border-red-500'), 1000);
                    return;
                }
                
                localStorage.setItem('tracker_student_name', name);
                localStorage.setItem('tracker_login_at', String(Date.now()));
                window.studentName = name;
                window.renderHomepageAccountButton?.();
                window.recoverInterruptedNotesSession();
                window.recordStudentEvent('login');
                window.startStudentSessionMonitor?.(true);
                document.documentElement.classList.remove('tracker-auth-required');
                
                let modal = document.getElementById('name-prompt-modal');
                modal.classList.add('opacity-0');
                modal.firstElementChild.classList.add('scale-95');
                
                setTimeout(() => {
                    modal.remove();
                    window.SceneActivity?.refresh?.();
                    if(window.pendingSubject) window.showSubjectOverview(window.pendingSubject);
                    if (window.pendingHomeworkTab) {
                        window.pendingHomeworkTab = false;
                        setTimeout(() => window.switchBento?.('homework', true), 100);
                    }
                    window.dispatchEvent(new Event('tracker-authenticated'));
                }, 300);
            };

            window.showSubjectOverview = function(subjectName) {
                if (!window.requireTrackerLogin(subjectName)) return;
                let existing = document.getElementById('subject-overview-popup');
                if(existing) existing.remove();

                // 1. Premium UI Styles & Fixes (Static Top, Scrollable Bottom, No Marquee, 7-Sec Bilingual Flip)
                if(!document.getElementById('bento-hud-styles')) {
                    document.head.insertAdjacentHTML('beforeend', `
                    <style id="bento-hud-styles">
                        /* Native Scroll for Content Pane ONLY */
                        .content-pane-scroll { overflow-y: auto !important; -webkit-overflow-scrolling: touch !important; overscroll-behavior-y: contain !important; touch-action: pan-y !important; padding-bottom: 160px; }
                        .content-pane-scroll::-webkit-scrollbar { display: none; }
                        
                        /* Compact, subject-colored status tiles. */
                         .bento-widget { order:0;appearance:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;position:relative;display:flex;align-items:center;gap:8px;width:100%;min-width:0;min-height:48px;box-sizing:border-box;padding:6px;text-align:left;border:1px solid var(--ui-border);border-left:3px solid var(--bento-accent);border-radius:12px;background:linear-gradient(145deg,var(--ui-surface-raised),var(--ui-surface));transition:transform .12s ease; }
 .bento-widget:active { transform:scale(.985); }
 .bento-count-tile { display:grid;place-items:center;flex:0 0 28px;width:28px;height:28px;box-sizing:border-box;border:1px solid var(--ui-border);border-radius:9px;background:var(--ui-surface-soft);color:var(--bento-accent);font-size:13px;font-weight:900;line-height:1; }
 .bento-count-tile i { color:var(--bento-accent);font-size:12px; }
 .bento-tile-copy { display:flex;flex:1;min-width:0;flex-direction:column;gap:2px;overflow:hidden; }
 .bento-tile-copy > span:first-child { overflow:hidden;color:var(--ui-text);font-size:10px;font-weight:900;line-height:1.1;letter-spacing:.055em;text-overflow:ellipsis;text-transform:uppercase;white-space:nowrap; }
 .bento-tile-copy > span:last-child { overflow:hidden;color:var(--ui-muted);font-size:8px;font-weight:750;line-height:1.1;letter-spacing:.045em;text-overflow:ellipsis;text-transform:uppercase;white-space:nowrap; }
 .bento-widget.active { border-color:var(--bento-accent); }
 .bento-widget:focus-visible { outline:2px solid var(--bento-accent);outline-offset:2px; }
 @keyframes bento-pane-enter { from { opacity:.72;transform:translateY(3px); } to { opacity:1;transform:translateY(0); } }
 .pane-enter { animation:bento-pane-enter 140ms ease-out both; }
 @keyframes hwNoticeCardBlink { 0%, 100% { opacity:0; } 35%, 65% { opacity:1; } }
 /* Shared Delay Badge (Single Definition for Homework + Ongoing Cards; hidden if <=0) */
 #subject-overview-popup .shared-delay-stamp { flex:none; display:inline-flex; align-items:center; gap:4px; padding:3px 7px; border-radius:8px; border:1.5px solid rgba(248,113,113,.65); background:rgba(127,29,29,.42); color:#fecaca; pointer-events:none; }
 #subject-overview-popup .shared-delay-num { font-size:12.5px; font-weight:950; line-height:1; font-variant-numeric:tabular-nums; color:#fca5a5; }
 #subject-overview-popup .shared-delay-lbl { font-size:7px; font-weight:900; letter-spacing:.08em; text-transform:uppercase; line-height:1; color:#fee2e2; }
 html.day-theme-active #subject-overview-popup .shared-delay-stamp { border-color:#ef4444; background:#fee2e2; color:#991b1b; }
 html.day-theme-active #subject-overview-popup .shared-delay-num { color:#b91c1c; }
 html.day-theme-active #subject-overview-popup .shared-delay-lbl { color:#991b1b; }
 #subject-overview-popup .shared-double-rule { height:4px; margin:5px 0 9px; border-top:1px solid rgba(148,163,184,.42); border-bottom:1px solid rgba(148,163,184,.42); }
 html.day-theme-active #subject-overview-popup .shared-double-rule { border-top-color:#cbd5e1; border-bottom-color:#cbd5e1; }

 /* Brand-New Homework Card (hw3: Editorial Left-Rail + Header Band + Unified Console) */
 #subject-overview-popup .hw3-card { position:relative; border:1.5px solid rgba(56,189,248,.22); border-left:4.5px solid #6366f1; border-radius:16px; background:linear-gradient(165deg,#0f172a 0%,#0b1120 100%); color:#e2e8f0; padding-bottom:10px; }
 #subject-overview-popup .hw3-card.is-collapsible { cursor:pointer; }
 #subject-overview-popup .hw3-card.is-collapsible, #subject-overview-popup .hw3-card.has-flash { padding-bottom:28px; }
 #subject-overview-popup .hw3-card.has-flash:not(.is-hw-expanded):not(.hw-card-notice-blink) { border-width:2px; border-left-width:4.5px; border-style:solid; border-color:var(--flash-border,#f59e0b); animation:noticeFlashOutline .75s ease-in-out infinite alternate; }
 #subject-overview-popup .hw3-topbar { position:relative; z-index:10; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; border-bottom:1px solid rgba(148,163,184,.18); background:rgba(15,23,42,.92); }
 #subject-overview-popup .hw3-topbar-left { display:flex; flex-wrap:wrap; align-items:center; gap:6px; min-width:0; }
 #subject-overview-popup .hw3-seg { display:inline-flex; align-items:stretch; border-radius:7px; border:1px solid rgba(139,92,246,.45); overflow:hidden; }
 #subject-overview-popup .hw3-seg-type { display:inline-flex; align-items:center; padding:3px 7px; background:#6d28d9; color:#ffffff; font-size:8px; font-weight:950; text-transform:uppercase; letter-spacing:.1em; line-height:1; }
 #subject-overview-popup .hw3-seg-ch { display:inline-flex; align-items:center; gap:4px; padding:3px 7px; background:rgba(30,41,59,.92); color:#e2e8f0; font-size:8px; font-weight:900; text-transform:uppercase; letter-spacing:.07em; line-height:1; }
 #subject-overview-popup .hw3-date-slot { display:inline-flex; align-items:center; }
 #subject-overview-popup .hw3-stage { position:relative; z-index:10; padding:9px 12px 0; }
 #subject-overview-popup .hw3-ch-extra-list { display:flex; flex-direction:column; gap:2px; margin-bottom:4px; color:#94a3b8; font-size:8.5px; font-weight:800; text-transform:uppercase; }
 #subject-overview-popup .hw3-title-kicker { display:block; margin-bottom:2px; color:#a78bfa; font-size:8px; font-weight:900; text-transform:uppercase; letter-spacing:.14em; }
 #subject-overview-popup .hw3-title { margin:2px 0 0; color:#f8fafc; font-size:15.5px; font-weight:950; line-height:1.22; letter-spacing:-.01em; word-break:break-word; }
 #subject-overview-popup .hw3-media-wrap { position:relative; z-index:10; padding:0 12px 9px; }
 #subject-overview-popup .hw3-media-wrap .slideshow-box { margin-bottom:0 !important; border-radius:12px !important; }
 #subject-overview-popup .hw3-details { position:relative; z-index:10; padding:0 12px; display:flex; flex-direction:column; gap:9px; }
 #subject-overview-popup .hw3-details.hidden { display:none !important; }
 #subject-overview-popup .hw3-card.is-collapsible:not(.is-hw-expanded) .shared-double-rule { display:none !important; }
 #subject-overview-popup .hw3-card.is-collapsible:not(.is-hw-expanded) .hw3-topbar { padding:6px 10px; }
 #subject-overview-popup .hw3-card.is-collapsible:not(.is-hw-expanded) .hw3-stage { padding:6px 10px 0; }
 #subject-overview-popup .hw3-card.is-collapsible:not(.is-hw-expanded) .hw3-title { font-size:13.5px; line-height:1.18; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) { display:grid; grid-template-columns:minmax(0,1fr) 104px; align-items:center; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-topbar { grid-column:1 / -1; grid-row:1; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-stage { grid-column:1; grid-row:2; padding:6px 8px 4px 10px; min-width:0; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-media-wrap { grid-column:2; grid-row:2; padding:6px 10px 4px 0; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-media-wrap .slideshow-box { height:64px !important; border-radius:9px !important; margin-bottom:0 !important; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-media-wrap [data-hw-slide-count],
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-media-wrap .slide-title { display:none !important; }
 #subject-overview-popup .hw3-card.is-collapsible.has-hw-media:not(.is-hw-expanded) .hw3-media-wrap .yt-play-button { right:3px; bottom:3px; padding:2px 6px; font-size:7.5px; }
 #subject-overview-popup .hw3-peek { display:flex; flex-direction:column; width:100%; padding:4px 0 4px; }
 #subject-overview-popup .hw3-card.is-hw-expanded .hw3-peek { display:none !important; }
 #subject-overview-popup .hw3-peek-chips { display:flex; flex-wrap:wrap; align-items:center; width:100%; gap:4px; }
 #subject-overview-popup .hw3-peek-chip { display:inline-flex; align-items:center; gap:3.5px; padding:2px 6.5px; border-radius:6px; border:1px solid rgba(56,189,248,.3); background:rgba(15,23,42,.82); color:#cbd5e1; font-size:8px; font-weight:850; line-height:1.15; }
 #subject-overview-popup .hw3-peek-chip.is-topic { border-color:rgba(139,92,246,.35); color:#ddd6fe; }
 #subject-overview-popup .hw3-peek-sub { color:#38bdf8; font-weight:950; }
 html.day-theme-active #subject-overview-popup .hw3-peek-sub { color:#c2410c; }
 #subject-overview-popup .hw3-peek-chip.is-ex { border-color:rgba(245,158,11,.45); background:rgba(120,53,15,.35); color:#fde68a; }
 #subject-overview-popup .hw3-peek-chip.is-file { border-color:rgba(56,189,248,.38); color:#7dd3fc; }
 #subject-overview-popup .hw3-peek-chip.is-due { border-color:rgba(244,63,94,.45); background:rgba(69,10,18,.78); color:#fecdd3; font-weight:950; }
 #subject-overview-popup .hw3-peek-preview { margin:0; color:#94a3b8; font-size:9.5px; font-weight:700; line-height:1.28; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
 #subject-overview-popup .hw3-inline-row { display:flex; flex-wrap:wrap; align-items:stretch; gap:7px; width:100%; }
 #subject-overview-popup .hw3-inline-row .hw3-meta-cell { flex:0 1 auto; max-width:100%; justify-content:center; }
 #subject-overview-popup .hw3-btn.is-inline { flex:1 1 178px; min-width:0; display:flex; align-items:center; gap:8px; min-height:44px; padding:6px 8px; text-align:left; }
 #subject-overview-popup .hw3-btn.is-inline .hw3-btn-ico { width:30px; height:30px; font-size:13px; }
 #subject-overview-popup .hw3-btn.is-inline .hw3-btn-cta { padding:4px 8px; font-size:8px; }
 #subject-overview-popup .hw3-topics { border:1px solid rgba(139,92,246,.28); border-radius:11px; background:rgba(15,23,42,.74); overflow:hidden; }
 #subject-overview-popup .hw3-topics-hd { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:5px 9px; border-bottom:1px solid rgba(139,92,246,.2); background:rgba(109,40,217,.16); color:#c4b5fd; font-size:7.5px; font-weight:950; text-transform:uppercase; letter-spacing:.14em; }
 #subject-overview-popup .hw3-topics-cnt { padding:1px 6px; border-radius:999px; background:rgba(139,92,246,.28); color:#e9d5ff; font-size:8px; font-weight:950; }
 #subject-overview-popup .hw3-topic-one { padding:7px 9px; color:#e2e8f0; font-size:10.5px; font-weight:750; line-height:1.35; word-break:break-word; }
 #subject-overview-popup .hw3-topic-stack { display:flex; flex-direction:column; gap:5px; padding:7px 9px; }
 #subject-overview-popup .hw3-topic-group { display:flex; flex-direction:column; gap:2px; }
 #subject-overview-popup .hw3-topic-item { display:flex; align-items:flex-start; gap:7px; }
 #subject-overview-popup .hw3-topic-idx { flex:none; min-width:19px; padding:1.5px 4px; border-radius:5px; background:rgba(139,92,246,.22); color:#c4b5fd; font-size:8px; font-weight:950; text-align:center; font-variant-numeric:tabular-nums; }
 #subject-overview-popup .hw3-topic-txt { flex:1; min-width:0; color:#e2e8f0; font-size:10.5px; font-weight:750; line-height:1.35; word-break:break-word; }
 #subject-overview-popup .hw3-topic-txt.is-main { font-weight:900; color:#f8fafc; }
 #subject-overview-popup .hw3-subtopic-list { display:flex; flex-direction:column; gap:2px; margin:2px 0 0 9px; padding-left:9px; border-left:2px solid rgba(139,92,246,.35); }
 #subject-overview-popup .hw3-subtopic-row { display:flex; align-items:flex-start; gap:5px; }
 #subject-overview-popup .hw3-sub-mark { color:#a78bfa; font-size:10px; font-weight:900; line-height:1.25; flex:none; }
 #subject-overview-popup .hw3-sub-txt { color:#cbd5e1; font-size:9.8px; font-weight:700; line-height:1.28; word-break:break-word; }
 #subject-overview-popup .hw3-ex-box { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:6px 9px; border:1px solid rgba(245,158,11,.42); border-radius:10px; background:rgba(120,53,15,.26); }
 #subject-overview-popup .hw3-ex-badge { display:inline-flex; align-items:center; gap:4px; padding:2.5px 7px; border-radius:6px; background:rgba(245,158,11,.22); border:1px solid rgba(251,191,36,.45); color:#fde68a; font-size:8px; font-weight:950; text-transform:uppercase; letter-spacing:.08em; flex:none; }
 #subject-overview-popup .hw3-ex-detail { color:#fef3c7; font-size:10px; font-weight:800; line-height:1.25; word-break:break-word; }
 #subject-overview-popup .hw3-ex-detail.is-hint { color:#cbd5e1; font-size:9px; font-weight:750; }
 #subject-overview-popup .hw3-page-only { display:flex; flex-wrap:wrap; gap:6px; width:100%; }
 #subject-overview-popup .hw3-console { border:1.5px solid rgba(244,63,94,.42); border-radius:12px; background:rgba(36,9,16,.84); overflow:hidden; }
 #subject-overview-popup .hw3-console-top { display:grid; grid-template-columns:1fr 1.2fr; gap:6px; padding:7px 9px; border-bottom:1px solid rgba(244,63,94,.24); background:rgba(15,23,42,.55); }
 #subject-overview-popup .hw3-extra-pages { display:flex; flex-wrap:wrap; gap:6px; padding:6px 9px; border-bottom:1px solid rgba(244,63,94,.2); }
 #subject-overview-popup .hw3-meta-cell { display:flex; flex-direction:column; gap:2px; min-width:0; padding:5px 8px; border:1px solid rgba(56,189,248,.28); border-radius:8px; background:rgba(15,23,42,.82); }
 #subject-overview-popup .hw3-meta-cell.is-limit { border-color:rgba(244,63,94,.3); background:rgba(69,10,18,.6); }
 #subject-overview-popup .hw3-meta-k { color:#94a3b8; font-size:7px; font-weight:900; text-transform:uppercase; letter-spacing:.12em; display:inline-flex; align-items:center; gap:4px; }
 #subject-overview-popup .hw3-meta-v { color:#f8fafc; font-size:10px; font-weight:900; line-height:1.25; word-break:break-word; }
 #subject-overview-popup .hw3-console-timer { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:7px 9px; }
 #subject-overview-popup .hw3-timer-note { display:flex; align-items:center; gap:5px; min-width:0; color:#fecdd3; font-size:8px; font-weight:850; line-height:1.2; }
 #subject-overview-popup .hw3-clock-wrap { flex:none; display:inline-flex; align-items:center; gap:6px; padding:4px 8px; border-radius:8px; border:1px solid rgba(244,63,94,.55); background:#4c0519; }
 #subject-overview-popup .hw3-clock-lbl { color:#fda4af; font-size:6.5px; font-weight:950; text-transform:uppercase; letter-spacing:.12em; }
 #subject-overview-popup .hw3-clock { color:#ffffff; font-size:12px; font-weight:950; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; line-height:1; letter-spacing:.06em; }
 #subject-overview-popup .hw3-actions-single { display:flex; width:100%; }
 #subject-overview-popup .hw3-actions-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; width:100%; }
 #subject-overview-popup .hw3-btn { width:100%; min-width:0; border:1.5px solid rgba(56,189,248,.42); border-radius:12px; background:linear-gradient(135deg,#172540 0%,#0f172a 100%); color:#f8fafc; overflow:hidden; transition:transform .12s ease; }
 #subject-overview-popup .hw3-btn.is-dl { border-color:rgba(217,70,239,.44); background:linear-gradient(135deg,#2b1542 0%,#120e24 100%); }
 #subject-overview-popup .hw3-btn.is-single { display:flex; align-items:center; gap:9px; min-height:48px; padding:7px 9px; text-align:left; }
 #subject-overview-popup .hw3-btn.is-grid { display:flex; flex-direction:column; align-items:stretch; padding:0; text-align:left; }
 #subject-overview-popup .hw3-btn-top { display:flex; align-items:center; gap:8px; padding:8px; }
 #subject-overview-popup .hw3-btn-foot { width:100%; display:flex; align-items:center; justify-content:space-between; padding:4px 8px; border-top:1px solid rgba(56,189,248,.24); background:rgba(8,47,73,.55); color:#67e8f9; font-size:8.5px; font-weight:950; letter-spacing:.06em; text-transform:uppercase; }
 #subject-overview-popup .hw3-btn-foot.is-dl { border-top-color:rgba(217,70,239,.28); background:rgba(74,4,78,.45); color:#f5d0fe; }
 #subject-overview-popup .hw3-btn-foot-act { display:inline-flex; align-items:center; gap:4px; }
 #subject-overview-popup .hw3-btn-ico { width:34px; height:34px; border-radius:9px; display:inline-grid; place-items:center; font-size:14px; flex:none; }
 #subject-overview-popup .hw3-btn-ico.is-pdf { background:rgba(244,63,94,.2); border:1px solid rgba(251,113,133,.4); color:#fb7185; }
 #subject-overview-popup .hw3-btn-ico.is-notes { background:rgba(56,189,248,.22); border:1px solid rgba(56,189,248,.4); color:#38bdf8; }
 #subject-overview-popup .hw3-btn-ico.is-video { background:rgba(139,92,246,.24); border:1px solid rgba(167,139,250,.4); color:#c4b5fd; }
 #subject-overview-popup .hw3-btn-ico.is-audio { background:rgba(245,158,11,.22); border:1px solid rgba(251,191,36,.42); color:#fbbf24; }
 #subject-overview-popup .hw3-btn-ico.is-img { background:rgba(16,185,129,.22); border:1px solid rgba(52,211,153,.4); color:#34d399; }
 #subject-overview-popup .hw3-btn-ico.is-ppt { background:rgba(249,115,22,.22); border:1px solid rgba(251,146,60,.4); color:#fb923c; }
 #subject-overview-popup .hw3-btn-ico.is-sheet { background:rgba(34,197,94,.22); border:1px solid rgba(74,222,128,.4); color:#4ade80; }
 #subject-overview-popup .hw3-btn-ico.is-zip { background:rgba(234,179,8,.22); border:1px solid rgba(250,204,21,.4); color:#facc15; }
 #subject-overview-popup .hw3-btn-ico.is-code { background:rgba(99,102,241,.22); border:1px solid rgba(129,140,248,.4); color:#818cf8; }
 #subject-overview-popup .hw3-btn-ico.is-file { background:rgba(148,163,184,.2); border:1px solid rgba(148,163,184,.38); color:#cbd5e1; }
 #subject-overview-popup .hw3-btn-ico.is-dl { background:rgba(217,70,239,.24); border:1px solid rgba(232,121,249,.4); color:#f0abfc; }
 #subject-overview-popup .hw3-btn-copy { display:flex; flex-direction:column; gap:1px; min-width:0; flex:1 1 auto; }
 #subject-overview-popup .hw3-btn-lbl { width:100%; flex:0 0 auto; font-size:10px; font-weight:950; letter-spacing:.06em; text-transform:uppercase; color:#f8fafc; overflow:hidden; white-space:nowrap; }
 #subject-overview-popup .hw3-btn-sub { font-size:7.5px; font-weight:800; color:#94a3b8; letter-spacing:.04em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
 #subject-overview-popup .hw3-btn-cta { flex:none; display:inline-flex; align-items:center; gap:5px; padding:5px 10px; border-radius:8px; background:#0284c7; color:#ffffff; font-size:8.5px; font-weight:950; letter-spacing:.05em; text-transform:uppercase; }
 #subject-overview-popup .hw3-btn-cta.is-dl { background:#9333ea; }
 #subject-overview-popup .hw3-bottom-row { position:absolute; bottom:0; left:0; width:100%; display:flex; align-items:flex-end; gap:8px; padding:0 12px; z-index:20; pointer-events:none; }
 #subject-overview-popup .hw3-bottom-row.is-center { justify-content:center; }
 #subject-overview-popup .hw3-bottom-row.is-split { justify-content:space-between; }
 #subject-overview-popup .hw3-bottom-row.is-right { justify-content:flex-end; }
 #subject-overview-popup .hw3-toggle-tab { pointer-events:auto; flex:none; display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:4px 10px; border:1.5px solid rgba(148,163,184,.36); border-bottom:0; border-radius:8px 8px 0 0; background:#162033; color:#c4b5fd; }
 #subject-overview-popup .hw3-toggle-txt { font-size:7px; font-weight:900; text-transform:uppercase; letter-spacing:.18em; line-height:1; }
 #subject-overview-popup .hw3-toggle-arr { font-size:8px; line-height:1; }
 #subject-overview-popup .hw3-card.is-hw-expanded .hw-flash-bar { display:none !important; }
 #subject-overview-popup .hw3-card.is-hw-expanded .hw3-bottom-row.is-split { justify-content:center; }

 /* Brand-New Ongoing Card (og4: Clean Timeline Capsule + Hero Active Metric) */
 #subject-overview-popup .og4-card { position:relative; width:100%; border:1.5px solid rgba(56,189,248,.24); border-left:4.5px solid var(--og-accent,#38bdf8); border-radius:16px; background:linear-gradient(165deg,#0f172a 0%,#0b1120 100%); color:#e2e8f0; overflow:hidden; margin-bottom:12px; }
 #subject-overview-popup .og4-card:last-child { margin-bottom:0; }
 #subject-overview-popup .og4-top { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; border-bottom:1px solid rgba(148,163,184,.16); background:rgba(15,23,42,.92); }
 #subject-overview-popup .og4-top-left { display:flex; flex-wrap:wrap; align-items:center; gap:6px; min-width:0; }
 #subject-overview-popup .og4-ch { display:inline-flex; align-items:center; gap:5px; padding:3px 8px; border-radius:7px; border:1px solid color-mix(in srgb,var(--og-accent,#38bdf8) 45%,transparent); background:color-mix(in srgb,var(--og-accent,#38bdf8) 14%,rgba(15,23,42,.92)); color:#f8fafc; font-size:8.5px; font-weight:950; text-transform:uppercase; letter-spacing:.08em; }
 #subject-overview-popup .og4-stage { padding:10px 12px 12px; }
 #subject-overview-popup .og4-title { margin:0; color:#f8fafc; font-size:16px; font-weight:950; line-height:1.22; word-break:break-word; }
 #subject-overview-popup .og4-gauge { display:flex; align-items:stretch; justify-content:space-between; gap:8px; padding:8px; border-radius:12px; border:1px solid rgba(148,163,184,.2); background:rgba(15,23,42,.72); }
 #subject-overview-popup .og4-gauge-days { flex:none; min-width:86px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; padding:6px 10px; border-radius:9px; border:1px solid color-mix(in srgb,var(--og-accent,#38bdf8) 50%,transparent); background:color-mix(in srgb,var(--og-accent,#38bdf8) 16%,rgba(15,23,42,.9)); text-align:center; }
 #subject-overview-popup .og4-gauge-top { display:inline-flex; align-items:center; gap:5px; }
 #subject-overview-popup .og4-live-dot { width:6.5px; height:6.5px; border-radius:999px; background:#4ade80; flex:none; }
 #subject-overview-popup .og4-gauge-num { font-size:19px; font-weight:950; line-height:1; color:var(--og-accent,#38bdf8); font-variant-numeric:tabular-nums; }
 #subject-overview-popup .og4-gauge-lbl { font-size:7px; font-weight:950; letter-spacing:.1em; text-transform:uppercase; color:#cbd5e1; }
 #subject-overview-popup .og4-gauge-meta { flex:1; min-width:0; display:flex; flex-direction:column; justify-content:center; gap:5px; }
 #subject-overview-popup .og4-meta-row { display:flex; align-items:center; justify-content:space-between; gap:6px; min-width:0; padding-bottom:4px; border-bottom:1px dashed rgba(148,163,184,.2); }
 #subject-overview-popup .og4-meta-row:last-child { padding-bottom:0; border-bottom:0; }
 #subject-overview-popup .og4-meta-k { display:inline-flex; align-items:center; gap:4px; color:#94a3b8; font-size:7.5px; font-weight:900; text-transform:uppercase; letter-spacing:.08em; flex:none; }
 #subject-overview-popup .og4-meta-v { color:#f8fafc; font-size:10px; font-weight:900; text-align:right; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
 #subject-overview-popup .og4-logs-btn { display:grid; grid-template-columns:28px 1fr auto; align-items:center; gap:8px; width:100%; margin-top:8px; padding:7px 9px; border:1.5px solid rgba(248,113,113,.45); border-radius:11px; background:linear-gradient(90deg,rgba(127,29,29,.34),rgba(69,10,18,.4)); color:#fecaca; text-align:left; transition:transform .12s ease; }
 #subject-overview-popup .og4-logs-btn-ico { width:28px; height:28px; border-radius:8px; display:inline-grid; place-items:center; background:rgba(239,68,68,.22); color:#f87171; font-size:11px; }
 #subject-overview-popup .og4-logs-btn-txt { font-size:9px; font-weight:950; text-transform:uppercase; letter-spacing:.08em; }
 #subject-overview-popup .og4-logs-btn-arr { padding:2px 7px; border-radius:6px; border:1px solid rgba(248,113,113,.4); background:rgba(15,23,42,.6); color:#fca5a5; font-size:8.5px; font-weight:900; }
 #subject-overview-popup .og4-hw-btn { display:grid; grid-template-columns:28px 1fr auto; align-items:center; gap:8px; width:100%; padding:7px 9px; border:1.5px solid rgba(167,139,250,.48); border-radius:11px; background:linear-gradient(90deg,rgba(91,33,182,.32),rgba(30,27,75,.52)); color:#ede9fe; text-align:left; transition:transform .12s ease; }
 #subject-overview-popup .og4-hw-ico { width:28px; height:28px; border-radius:8px; display:inline-grid; place-items:center; background:rgba(139,92,246,.28); color:#c4b5fd; font-size:11px; }
 #subject-overview-popup .og4-hw-copy { display:flex; flex-direction:column; gap:1px; min-width:0; }
 #subject-overview-popup .og4-hw-title { font-size:9px; font-weight:950; text-transform:uppercase; letter-spacing:.08em; color:#f5f3ff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
 #subject-overview-popup .og4-hw-sub { font-size:7.5px; font-weight:800; color:#c4b5fd; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
 #subject-overview-popup .og4-hw-arrow { display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:7px; background:#7c3aed; color:#ffffff; font-size:9.5px; font-weight:950; font-variant-numeric:tabular-nums; }

 /* Day Theme Overrides for hw3 & og3 */
 html.day-theme-active #subject-overview-popup .hw3-card { border-color:#cbd5e1; border-left-color:#4f46e5; background:#ffffff; color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-topbar { border-bottom-color:#cbd5e1; background:#f1f5f9; }
 html.day-theme-active #subject-overview-popup .hw3-seg { border-color:#a5b4fc; }
 html.day-theme-active #subject-overview-popup .hw3-seg-type { background:#4f46e5; color:#ffffff; }
 html.day-theme-active #subject-overview-popup .hw3-seg-ch { background:#ffffff; color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-ch-extra-list { color:#475569; }
 html.day-theme-active #subject-overview-popup .hw3-title-kicker { color:#5b21b6; }
 html.day-theme-active #subject-overview-popup .hw3-title { color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-topics { border-color:#cbd5e1; background:#f8fafc; }
 html.day-theme-active #subject-overview-popup .hw3-topics-hd { border-bottom-color:#e2e8f0; background:#ede9fe; color:#5b21b6; }
 html.day-theme-active #subject-overview-popup .hw3-topics-cnt { background:#6d28d9; color:#ffffff; }
 html.day-theme-active #subject-overview-popup .hw3-topic-one, html.day-theme-active #subject-overview-popup .hw3-topic-txt { color:#1e293b; }
 html.day-theme-active #subject-overview-popup .hw3-topic-txt.is-main { color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-subtopic-list { border-left-color:#c4b5fd; }
 html.day-theme-active #subject-overview-popup .hw3-sub-mark { color:#6d28d9; }
 html.day-theme-active #subject-overview-popup .hw3-sub-txt { color:#475569; }
 html.day-theme-active #subject-overview-popup .hw3-ex-box { border-color:#f59e0b; background:#fffbeb; }
 html.day-theme-active #subject-overview-popup .hw3-ex-badge { border-color:#d97706; background:#fef3c7; color:#b45309; }
 html.day-theme-active #subject-overview-popup .hw3-ex-detail { color:#78350f; }
 html.day-theme-active #subject-overview-popup .hw3-ex-detail.is-hint { color:#92400e; }
 html.day-theme-active #subject-overview-popup .hw3-peek-chip.is-ex { border-color:#f59e0b; background:#fef3c7; color:#b45309; }
 html.day-theme-active #subject-overview-popup .hw3-topic-idx { background:#ddd6fe; color:#4c1d95; }
 html.day-theme-active #subject-overview-popup .hw3-console { border-color:#f43f5e; background:#fff1f2; }
 html.day-theme-active #subject-overview-popup .hw3-console-top { border-bottom-color:#fecdd3; background:#ffe4e6; }
 html.day-theme-active #subject-overview-popup .hw3-meta-cell { border-color:#cbd5e1; background:#ffffff; }
 html.day-theme-active #subject-overview-popup .hw3-meta-cell.is-limit { border-color:#fda4af; background:#ffffff; }
 html.day-theme-active #subject-overview-popup .hw3-meta-k { color:#475569; }
 html.day-theme-active #subject-overview-popup .hw3-meta-v { color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-timer-note { color:#9f1239; }
 html.day-theme-active #subject-overview-popup .hw3-clock-wrap { border-color:#e11d48; background:#e11d48; }
 html.day-theme-active #subject-overview-popup .hw3-clock-lbl { color:#ffe4e6; }
 html.day-theme-active #subject-overview-popup .hw3-btn { border-color:#7dd3fc; background:linear-gradient(135deg,#f8fcff 0%,#e0f2fe 100%); color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-btn.is-dl { border-color:#e879f9; background:linear-gradient(135deg,#fdf4ff 0%,#fae8ff 100%); }
 html.day-theme-active #subject-overview-popup .hw3-btn-lbl { color:#0f172a; }
 html.day-theme-active #subject-overview-popup .hw3-btn-sub { color:#475569; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-pdf { background:#ffe4e6; border-color:#fda4af; color:#be123c; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-notes { background:#bae6fd; border-color:#38bdf8; color:#0369a1; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-video { background:#ddd6fe; border-color:#a78bfa; color:#5b21b6; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-audio { background:#fef3c7; border-color:#fbbf24; color:#b45309; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-img { background:#d1fae5; border-color:#34d399; color:#047857; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-ppt { background:#ffedd5; border-color:#fdba74; color:#c2410c; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-sheet { background:#dcfce7; border-color:#4ade80; color:#15803d; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-zip { background:#fef9c3; border-color:#fde047; color:#a16207; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-code { background:#e0e7ff; border-color:#818cf8; color:#4338ca; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-file { background:#e2e8f0; border-color:#94a3b8; color:#334155; }
 html.day-theme-active #subject-overview-popup .hw3-btn-ico.is-dl { background:#f5d0fe; border-color:#e879f9; color:#86198f; }
 html.day-theme-active #subject-overview-popup .hw3-btn-foot { border-top-color:#7dd3fc; background:#bae6fd; color:#0c4a6e; }
 html.day-theme-active #subject-overview-popup .hw3-btn-foot.is-dl { border-top-color:#e879f9; background:#f5d0fe; color:#701a75; }
 html.day-theme-active #subject-overview-popup .hw3-toggle-tab { border-color:#94a3b8; background:#f1f5f9; color:#4f46e5; }
 html.day-theme-active #subject-overview-popup .hw3-peek-chip { border-color:#cbd5e1; background:#f8fafc; color:#334155; }
 html.day-theme-active #subject-overview-popup .hw3-peek-chip.is-topic { border-color:#c4b5fd; background:#f5f3ff; color:#5b21b6; }
 html.day-theme-active #subject-overview-popup .hw3-peek-chip.is-ex { border-color:#fcd34d; background:#fef3c7; color:#92400e; }
 html.day-theme-active #subject-overview-popup .hw3-peek-chip.is-file { border-color:#7dd3fc; background:#f0f9ff; color:#0369a1; }
 html.day-theme-active #subject-overview-popup .hw3-peek-chip.is-due { border-color:#fda4af; background:#ffe4e6; color:#be123c; }
 html.day-theme-active #subject-overview-popup .hw3-peek-preview { color:#475569; }
 html.day-theme-active #subject-overview-popup .hw3-inline-row .hw3-meta-cell { border-color:#cbd5e1; background:#f8fafc; }
 html.day-theme-active #subject-overview-popup .og4-card { border-color:#cbd5e1; border-left-color:var(--og-accent,#0284c7); background:#ffffff; color:#0f172a; }
 html.day-theme-active #subject-overview-popup .og4-top { border-bottom-color:#cbd5e1; background:#f1f5f9; }
 html.day-theme-active #subject-overview-popup .og4-ch { border-color:#94a3b8; background:#ffffff; color:#0f172a; }
 html.day-theme-active #subject-overview-popup .og4-title { color:#0f172a; }
 html.day-theme-active #subject-overview-popup .og4-gauge { border-color:#cbd5e1; background:#f8fafc; }
 html.day-theme-active #subject-overview-popup .og4-gauge-days { border-color:color-mix(in srgb,var(--og-accent,#0284c7) 45%,transparent); background:color-mix(in srgb,var(--og-accent,#0284c7) 10%,#ffffff); }
 html.day-theme-active #subject-overview-popup .og4-live-dot { background:#16a34a; }
 html.day-theme-active #subject-overview-popup .og4-gauge-num { color:var(--og-accent,#0369a1); }
 html.day-theme-active #subject-overview-popup .og4-gauge-lbl { color:#475569; }
 html.day-theme-active #subject-overview-popup .og4-meta-row { border-bottom-color:#cbd5e1; }
 html.day-theme-active #subject-overview-popup .og4-meta-k { color:#475569; }
 html.day-theme-active #subject-overview-popup .og4-meta-v { color:#0f172a; }
 html.day-theme-active #subject-overview-popup .og4-logs-btn { border-color:#ef4444; background:linear-gradient(90deg,#fff1f2,#fee2e2); color:#991b1b; }
 html.day-theme-active #subject-overview-popup .og4-logs-btn-ico { background:#fecaca; color:#b91c1c; }
 html.day-theme-active #subject-overview-popup .og4-logs-btn-arr { background:#ffffff; border-color:#fca5a5; color:#b91c1c; }
 html.day-theme-active #subject-overview-popup .og4-hw-btn { border-color:#8b5cf6; background:linear-gradient(90deg,#f5f3ff,#ede9fe); color:#4c1d95; }
 html.day-theme-active #subject-overview-popup .og4-hw-ico { background:#ddd6fe; color:#5b21b6; }
 html.day-theme-active #subject-overview-popup .og4-hw-title { color:#4c1d95; }
 html.day-theme-active #subject-overview-popup .og4-hw-sub { color:#6d28d9; }
 html.day-theme-active #subject-overview-popup .og4-hw-arrow { background:#6d28d9; color:#ffffff; }
 #subject-overview-popup [id^="hw-card-"].hw-card-notice-blink::after { content:""; position:absolute; inset:0; border-radius:inherit; pointer-events:none; z-index:60; border:2.5px solid #38bdf8; background:rgba(56,189,248,0.18); animation:hwNoticeCardBlink 0.6s ease-in-out 3; will-change:opacity; }
 html.day-theme-active #subject-overview-popup [id^="hw-card-"].hw-card-notice-blink::after { border-color:#0284c7; background:rgba(14,165,233,0.17); }
 @keyframes hwFlashTabPulse { 0% { background:var(--flash-bg); } 100% { background:var(--flash-bg-hi); } }
 #subject-overview-popup .hw-flash-bar { margin-bottom:0; display:inline-flex; align-items:center; gap:4px; width:max-content; max-width:100%; min-width:0; padding:3.5px 9px; border:1.5px solid var(--flash-pill-bd,#fbbf24); border-bottom:0; border-radius:8px 8px 0 0; background:var(--flash-bg,rgba(15,23,42,.95)); color:var(--flash-fg,#fef08a); font-size:9.5px; font-weight:900; line-height:1.2; letter-spacing:.01em; overflow:hidden; white-space:nowrap; animation:hwFlashTabPulse .85s ease-in-out infinite alternate; }
 #subject-overview-popup .hw-flash-thumb { width:11px; height:11px; flex:none; object-fit:contain; border-radius:2px; display:block; }
 #subject-overview-popup .hw-flash-thumb[hidden] { display:none !important; }
 #subject-overview-popup .hw-flash-slot { display:inline-flex; flex:0 1 auto; min-width:0; max-width:100%; overflow:hidden; white-space:nowrap; transition:transform .16s ease,opacity .16s ease; }
 #subject-overview-popup .hw-flash-slot.is-flash-flipping { transform:rotateX(75deg); opacity:.2; }
 #subject-overview-popup .hw-flash-track { display:inline-flex; align-items:center; white-space:nowrap; }
 #subject-overview-popup .hw-flash-item { display:inline-block; flex:none; white-space:nowrap; }
 html.tracker-tab-hidden #subject-overview-popup [id^="hw-card-"].has-flash, html.tracker-tab-hidden #subject-overview-popup .hw-flash-bar { animation-play-state:paused !important; }
 @media (prefers-reduced-motion:reduce) { .pane-enter { animation:none !important; } .bento-widget { transition:none !important; } #subject-overview-popup [id^="hw-card-"].hw-card-notice-blink::after { animation:none !important; opacity:1; } #subject-overview-popup [id^="hw-card-"].has-flash:not(.is-hw-expanded), #subject-overview-popup .hw-flash-bar { animation:none !important; } #subject-overview-popup .hw-flash-slot { transition:none !important; } }
/* Keep one content pane visible at a time, without a page-turn effect. */
                        .content-pane-container { position: relative; width: 100%; min-height: 250px; }
                        .pane-wrapper { position: relative; width: 100%; min-height: 250px; }
                        .active-pane { display: flex !important; }
                        .hidden-pane { display: none !important; }

                        /* Full Chapter Name Reveal - Marquee Hata Diya */
                        .chapter-name-wrap { white-space: normal; word-break: break-word; line-height: 1.3; }
                        #subject-overview-popup .subject-popup-pill h3 { margin: 0 !important; padding: 0 !important; font-size: 17px !important; line-height: 1 !important; }

                    </style>`);
                }

                let safeID = subjectName.replace(/\s+/g, '');
                
                // 7th Fix: Dynamic Theme System
                const getDynamicTheme = (subj) => {
                    const themes = {
                        'Maths': { glow: 'rgba(251,146,60,0.6)', solid: '#fb923c', text: 'text-orange-400', border: 'border-orange-400/30', bg: 'bg-orange-900/20' },
                        'SST': { glow: 'rgba(255,0,234,0.6)', solid: '#ff00ea', text: 'text-[#ff00ea]', border: 'border-[#ff00ea]/30', bg: 'bg-[#ff00ea]/10' },
                        'English': { glow: 'rgba(96,165,250,0.6)', solid: '#60a5fa', text: 'text-blue-400', border: 'border-blue-400/30', bg: 'bg-blue-900/20' },
                        'Science': { glow: 'rgba(74,222,128,0.6)', solid: '#4ade80', text: 'text-green-400', border: 'border-green-400/30', bg: 'bg-green-900/20' }
                    };
                    let defaultTheme = { glow: 'rgba(168,85,247,0.6)', solid: '#a855f7', text: 'text-purple-400', border: 'border-purple-400/30', bg: 'bg-purple-900/20' };
                    for (let key in themes) {
                        if (String(subj).toLowerCase().includes(key.toLowerCase())) return themes[key];
                    }
                    return defaultTheme;
                };

                const theme = getDynamicTheme(subjectName);
                
                // Data Fetching
                let totalSubjDelay = subjectTotals[subjectName] || 0;
                let subjChapters = Object.values(chapterMaster).filter(ch => {
                    return String(ch.subject).toLowerCase().includes(String(subjectName).toLowerCase()) || String(subjectName).toLowerCase().includes(String(ch.subject).toLowerCase());
                });
                let subjDelays = (typeof delayData !== 'undefined') ? delayData.filter(d => {
                    return String(d.subject).toLowerCase().includes(String(subjectName).toLowerCase());
                }) : [];

                let ongoingChaps = subjChapters.filter(ch => ch.isOngoing);
                let finishedChaps = subjChapters.filter(ch => !ch.isOngoing);

                window.userManuallySwitchedBento = false;
                window.activeTabId = null;
                const routeParams = new URLSearchParams(location.search);
                const routeSubject = String(routeParams.get('subject') || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
                const normalizedSubjectName = String(subjectName).normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
                const routeMatchesSubject = routeSubject && (routeSubject === normalizedSubjectName || routeSubject.includes(normalizedSubjectName) || normalizedSubjectName.includes(routeSubject) || window.hwSubjectMatches?.(routeParams.get('subject'), subjectName));
                const routeWantsHomework = (routeParams.get('tab') === 'homework' && Boolean(routeMatchesSubject)) || Boolean(window.isPendingHomeworkForSubject?.(subjectName));
                const defaultActive = ongoingChaps.length ? 'ongoing' : (finishedChaps.length ? 'finished' : (totalSubjDelay > 0 ? 'delays' : null));

                // ================= PANE 1: DELAYS DATA (Delay History) =================
                let delayHtml = '';
                if(totalSubjDelay > 0) {
                    
                    // 🎛️ NAYA: SMART FILTER ENGINE FOR SUBJECT DELAYS PANE (CASE 2)
                    window.subjDelaysData = subjDelays;
                    window.subjFilterState = { sort: 'newest', month: 'all', chapter: 'all', absence: 'all' };

                    let uMonths = [...new Set(subjDelays.map(d => new Date(d.date).toLocaleString('en-US', { month: 'short', year: 'numeric' })))];
                    let uChapters = [...new Set(subjDelays.map(d => d.targetChapter || 'Unknown'))];

                    let mOpts = `<option value="all">All Months</option>` + uMonths.map(m => `<option value="${m}">${m}</option>`).join('');
                    let cOpts = `<option value="all">All Chapters</option>` + uChapters.map(c => {
                        let cName = c.replace(/^Ch(?:apter)?\s*/i, 'CH ');
                        let shortName = cName.length > 25 ? cName.substring(0,25)+'...' : cName;
                        let topicTags = window.getChapterTopicTags(subjectName, c).join(', ');
                        return `<option value="${c}">${shortName}${topicTags ? ` · ${topicTags}` : ''}</option>`;
                    }).join('');

                    window.renderSubjDelays = function() {
                        let filtered = [...window.subjDelaysData];
                        
                        // 1. Month Filter
                        if (window.subjFilterState.month !== 'all') {
                            filtered = filtered.filter(d => new Date(d.date).toLocaleString('en-US', { month: 'short', year: 'numeric' }) === window.subjFilterState.month);
                        }
                        // 2. Chapter Filter
                        if (window.subjFilterState.chapter !== 'all') {
                            filtered = filtered.filter(d => (d.targetChapter || 'Unknown') === window.subjFilterState.chapter);
                        }
                        if (window.subjFilterState.absence !== 'all') {
                            const wantsAbsent = window.subjFilterState.absence === 'with';
                            filtered = filtered.filter(d => window.getDelayHistoryState(d).isAbsent === wantsAbsent);
                        }
                        // 3. Sort Filter
                        if (window.subjFilterState.sort === 'oldest') {
                            filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                        } else {
                            filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                        }

                        let html = filtered.map(d => {
                            let dDateObj = new Date(d.date.replace(/ 202[0-9]/, ` ${new Date().getFullYear()}`)); 
                            let dDayStr = isNaN(dDateObj) ? '' : dDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                            let displayDate = dDayStr ? `${dDayStr}, ${d.date.replace(/ 202[0-9]/, '')}` : d.date.replace(/ 202[0-9]/, '');
                            return window.renderDelayHistoryCard(d, { subject: subjectName, dateKey: d.date, dateLabel: displayDate });
                        }).join('');

                        if(filtered.length === 0) html = `<div class="text-center text-gray-500 text-[10px] font-bold uppercase mt-4">No Delays Match Filters</div>`;
                        let listContainer = document.getElementById('subj-delays-list');
                        if (listContainer) listContainer.innerHTML = html;
                    };

                    window.resetSubjDelayFilters = function(button) {
                        window.subjFilterState = { sort: 'newest', month: 'all', chapter: 'all', absence: 'all' };
                        const panel = button && button.closest('.delay-filter-panel');
                        if (panel) panel.querySelectorAll('select').forEach(select => { select.value = select.dataset.default || 'all'; });
                        window.renderSubjDelays();
                    };

                    delayHtml = `
                        <div class="flex flex-col w-full mb-1">
                            <div class="flex justify-between items-center w-full mb-3">
                                <span class="text-gray-500 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                                    <i class="fa-solid fa-clock-rotate-left text-red-400"></i> Incident History
                                </span>
                                <!-- Filter Toggle Button -->
                                <button onclick="document.getElementById('subj-filter-panel').classList.toggle('hidden')" class="w-7 h-7 rounded bg-gray-800/80 border border-gray-700 text-gray-400  flex items-center justify-center transition-all   active:scale-90">
                                    <i class="fa-solid fa-sliders text-[11px]"></i>
                                </button>
                            </div>
                            
                            <div id="subj-filter-panel" class="hidden flex flex-col gap-2 delay-filter-panel mb-3">
                                <div class="delay-filter-head">
                                    <div class="flex items-center gap-2">
                                        <i class="fa-solid fa-filter text-[#ff00ea] text-[9px]"></i>
                                        <span class="delay-filter-title">History Filters</span>
                                    </div>
                                    <button type="button" class="delay-filter-reset" onclick="window.resetSubjDelayFilters(this)"><i class="fa-solid fa-rotate-left"></i> Reset</button>
                                </div>
                                <div class="delay-filter-grid">
                                    <label class="delay-filter-field">
                                        <span class="delay-filter-label">Sort by</span>
                                        <select data-default="newest" onchange="window.subjFilterState.sort = this.value; window.renderSubjDelays();" class="delay-filter-select">
                                            <option value="newest">Newest first</option>
                                            <option value="oldest">Oldest first</option>
                                        </select>
                                    </label>
                                    <label class="delay-filter-field">
                                        <span class="delay-filter-label">Month</span>
                                        <select data-default="all" onchange="window.subjFilterState.month = this.value; window.renderSubjDelays();" class="delay-filter-select">
                                            ${mOpts}
                                        </select>
                                    </label>
                                    <label class="delay-filter-field">
                                        <span class="delay-filter-label">Target chapter</span>
                                        <select data-default="all" onchange="window.subjFilterState.chapter = this.value; window.renderSubjDelays();" class="delay-filter-select">
                                            ${cOpts}
                                        </select>
                                    </label>
                                    <label class="delay-filter-field">
                                        <span class="delay-filter-label">Attendance</span>
                                        <select data-default="all" onchange="window.subjFilterState.absence = this.value; window.renderSubjDelays();" class="delay-filter-select">
                                            <option value="all">All delays</option>
                                            <option value="with">With absence</option>
                                            <option value="without">Without absence</option>
                                        </select>
                                    </label>
                                </div>
                            </div>
                        </div>

                        <!-- Data Container -->
                        <div id="subj-delays-list" class="w-full flex flex-col">
                            <!-- JS Auto Render -->
                        </div>
                    `;
                } else {
                    delayHtml = `<div class="py-12 flex flex-col items-center justify-center gap-4 bg-[#0a0a0f] rounded-[24px] border border-gray-800/50  "><div class="w-16 h-16 rounded-full bg-[#4ade80]/10 flex items-center justify-center border border-[#4ade80]/30  "><i class="fa-solid fa-shield-halved text-[#4ade80] text-[30px]  "></i></div><span class="text-[#4ade80] text-[12px] font-black tracking-[0.3em] uppercase">System Clean</span></div>`;
                }

                // ================= PANE 2: ONGOING DATA =================
                if(!document.getElementById('og-ticker-css')) {
                    document.head.insertAdjacentHTML('beforeend', `
                    <style id="og-ticker-css">
                        @keyframes og-flip-4 { 0%, 15% { transform: translateY(0); } 20%, 40% { transform: translateY(-14px); } 45%, 65% { transform: translateY(-28px); } 70%, 90% { transform: translateY(-42px); } 95%, 100% { transform: translateY(-56px); } }
                        @keyframes og-title-scroll { from { transform: translateX(0); } to { transform: translateX(var(--og-title-distance)); } }
                        .og-title-track.og-title-overflow { animation: og-title-scroll var(--og-title-duration, 8s) linear infinite; will-change: transform; }
                    </style>`);
                }

                window.ogFilterState = window.ogFilterState || {};
                
                window.renderOgLogsList = function(subj, chap, targetId) {
                    let state = window.ogFilterState[targetId];
                    let logs = (typeof delayData !== 'undefined') ? delayData.filter(d => window.resolveSubject(d.subject).key === window.resolveSubject(subj).key && d.targetChapter && d.targetChapter.toLowerCase().replace(/chapter|ch/gi, '').trim() === chap.toLowerCase().replace(/chapter|ch/gi, '').trim()) : [];
                    if (state.month !== 'all') logs = logs.filter(d => new Date(d.date).toLocaleString('en-US', { month: 'short', year: 'numeric' }) === state.month);
                    if (state.absence !== 'all') logs = logs.filter(d => window.getDelayHistoryState(d).isAbsent === (state.absence === 'with'));
                    logs.sort((a,b) => state.sort === 'oldest' ? new Date(a.date) - new Date(b.date) : new Date(b.date) - new Date(a.date));
                    
                    let logsHtml = logs.map(d => {
                        let dDateObj = new Date(d.date.replace(/ 202[0-9]/, ` ${new Date().getFullYear()}`));
                        let dDayStr = isNaN(dDateObj) ? '' : dDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                        let displayDate = dDayStr ? `${dDayStr}, ${d.date.replace(/ 202[0-9]/, '')}` : d.date.replace(/ 202[0-9]/, '');
                        return window.renderDelayHistoryCard(d, {
                            subject: subj,
                            chapter: chap,
                            topicChapter: chap,
                            dateKey: d.date,
                            dateLabel: displayDate,
                            showChapterBar: false
                        });
                    }).join('');

                    if(!logsHtml) logsHtml = '<div class="text-center text-gray-500 text-[10px] font-bold uppercase mt-4 mb-4">No Delays Match Filters</div>';
                    
                    let listContainer = document.getElementById('list-' + targetId);
                    if(listContainer) listContainer.innerHTML = logsHtml;
                    return logsHtml;
                };

                window.renderOgLogs = function(subj, chap, page, startStr, diffDays, delayCount, targetId, cardId, themeSolid) {
                    if(!window.ogFilterState[targetId]) window.ogFilterState[targetId] = { sort: 'newest', month: 'all', absence: 'all' };
                    let state = window.ogFilterState[targetId];
                    
                    let logs = (typeof delayData !== 'undefined') ? delayData.filter(d => window.resolveSubject(d.subject).key === window.resolveSubject(subj).key && d.targetChapter && d.targetChapter.toLowerCase().replace(/chapter|ch/gi, '').trim() === chap.toLowerCase().replace(/chapter|ch/gi, '').trim()) : [];
                    let uMonths = [...new Set(logs.map(d => new Date(d.date).toLocaleString('en-US', { month: 'short', year: 'numeric' })))];
                    let mOpts = '<option value="all">All Months</option>' + uMonths.map(m => '<option value="'+m+'">'+m+'</option>').join('');
                    
                    let filterId = 'og-filter-' + targetId;
                    let parts = chap.split(':');
                    let justChNum = parts[0].trim();
                    let justChName = parts.slice(1).join(':').trim() || chap;

                    let item1 = page ? 'PAGE NO. ' + page : 'PAGE N/A';
                    let item2 = 'STARTED ON: ' + startStr;
                    let item3 = 'ACTIVE FOR: ' + diffDays + ' DAY' + (diffDays>1?'S':'');
                    let item4 = delayCount > 0 ? delayCount + ' DAY' + (delayCount>1?'S':'') + ' LATE' : 'NO DELAYS';
                    let item4Color = delayCount > 0 ? 'text-red-500' : 'text-[#4ade80]';
                    
                    let flipHtml = `
                    <div class="h-[14px] overflow-hidden relative w-full mt-[2.5px]">
                        <div class="flex flex-col transition-transform" style="animation: og-flip-4 12s infinite cubic-bezier(0.4, 0, 0.2, 1);">
                            <div class="h-[14px] flex items-center"><span class="text-gray-400 text-[9px] font-black tracking-widest uppercase">${item1}</span></div>
                            <div class="h-[14px] flex items-center"><span class="text-gray-400 text-[9px] font-black tracking-widest uppercase">${item2}</span></div>
                            <div class="h-[14px] flex items-center"><span class="text-gray-400 text-[9px] font-black tracking-widest uppercase">${item3}</span></div>
                            <div class="h-[14px] flex items-center"><span class="${item4Color} text-[9px] font-black tracking-widest uppercase  ">${item4}</span></div>
                            <div class="h-[14px] flex items-center"><span class="text-gray-400 text-[9px] font-black tracking-widest uppercase">${item1}</span></div>
                        </div>
                    </div>`;

                    document.getElementById(targetId).innerHTML = `
                        <div class="og-logs-sticky-header sticky top-[-1px] z-40 backdrop-blur-3xl px-4 py-2.5 -mx-4 -mt-3 mb-3 border-b border-gray-10 rounded-t-[21px]" style="background: linear-gradient(145deg, rgba(5,5,8,0.95) -30%, ${themeSolid}15 100%); ">
                            <div class="w-full flex justify-between items-center">
                                <div onclick="window.toggleOgLogs('${subj}', '${chap.replace(/'/g, "\\'")}', '${page}', '${startStr}', '${diffDays}', '${delayCount}', '${targetId}', '${cardId}', '${themeSolid}')" class="flex items-center gap-3 cursor-pointer active:scale-95 transition-transform flex-1 min-w-0 pr-2">
                                    <div class="flex flex-col items-center justify-center rounded-lg px-1.5 py-1   shrink-0" style="background-color: ${themeSolid}26; border: 3px solid ${themeSolid}66; color: ${themeSolid};">
                                        <i class="fa-solid fa-chevron-left text-[20px]"></i>
                                        <span class="text-[6.5px] font-black uppercase tracking-widest mt-[1px] leading-none">BACK</span>
                                    </div>
                                    <div class="flex flex-col min-w-0 flex-1 overflow-hidden">
                                        <div class="flex items-center gap-1.5 w-full">
                                            <span class="text-gray-200 text-[12.5px] font-black uppercase tracking-wider shrink-0 leading-none">${justChNum}:</span>
                                            <div id="og-title-viewport-${targetId}" class="flex-1 min-w-0 overflow-hidden relative flex items-center">
                                                <div id="og-title-track-${targetId}" class="og-title-track inline-flex w-max items-center gap-6 whitespace-nowrap">
                                                    <span id="og-title-${targetId}" class="text-white text-[12.5px] font-black uppercase tracking-wider leading-none  ">${justChName}</span>
                                                    <span id="og-title-copy-${targetId}" aria-hidden="true" class="hidden text-white text-[12.5px] font-black uppercase tracking-wider leading-none  ">${justChName}</span>
                                                </div>
                                            </div>
                                            ${window.renderChapterTopicTags(subj, chap, true, true)}
                                        </div>
                                        ${flipHtml}
                                    </div>
                                </div>
                                <button onclick="const f=document.getElementById('${filterId}'); if(!f)return; const wasHidden=f.classList.contains('hidden'); f.classList.toggle('hidden'); if(wasHidden){ const sc=this.closest('.content-pane-scroll'); const hdr=this.closest('.og-logs-sticky-header'); if(sc){ const minTop=(hdr?hdr.getBoundingClientRect().bottom+6:sc.getBoundingClientRect().top+8); const fTop=f.getBoundingClientRect().top; if(fTop<minTop) sc.scrollTop=Math.max(0,sc.scrollTop+(fTop-minTop)); } }" class="w-9 h-9 rounded-lg   active:scale-100 shrink-0 ml-2" style="background-color: ${themeSolid}26; border: 3px solid ${themeSolid}66; color: ${themeSolid};">
                                    <i class="fa-solid fa-sliders text-[18px]"></i>
                                </button>
                            </div>
                        </div>

                        <div id="${filterId}" class="og-logs-filter-box hidden" style="background-color: #08090d; border: 1px solid ${themeSolid}4D;">
                            <div class="og-filter-grid">
                                <label class="og-filter-field">
                                    <span class="og-filter-label">Sort by</span>
                                    <select onchange="window.ogFilterState['${targetId}'].sort=this.value; window.renderOgLogsList('${subj}', '${chap.replace(/'/g, "\\'")}', '${targetId}')" class="og-filter-select outline-none"><option value="newest" ${state.sort==='newest'?'selected':''}>Newest first</option><option value="oldest" ${state.sort==='oldest'?'selected':''}>Oldest first</option></select>
                                </label>
                                <label class="og-filter-field">
                                    <span class="og-filter-label">Month</span>
                                    <select onchange="window.ogFilterState['${targetId}'].month=this.value; window.renderOgLogsList('${subj}', '${chap.replace(/'/g, "\\'")}', '${targetId}')" class="og-filter-select outline-none">${mOpts.replace('value="'+state.month+'"', 'value="'+state.month+'" selected')}</select>
                                </label>
                                <div class="og-filter-bottom">
                                    <label class="og-filter-field">
                                        <span class="og-filter-label">Attendance</span>
                                        <select onchange="window.ogFilterState['${targetId}'].absence=this.value; window.renderOgLogsList('${subj}', '${chap.replace(/'/g, "\\'")}', '${targetId}')" class="og-filter-select outline-none"><option value="all" ${state.absence==='all'?'selected':''}>All delays</option><option value="with" ${state.absence==='with'?'selected':''}>With absence</option><option value="without" ${state.absence==='without'?'selected':''}>Without absence</option></select>
                                    </label>
                                    <button type="button" onclick="window.ogFilterState['${targetId}']={sort:'newest',month:'all',absence:'all'}; document.querySelectorAll('#${filterId} select').forEach(s=>s.selectedIndex=0); window.renderOgLogsList('${subj}', '${chap.replace(/'/g, "\\'")}', '${targetId}')" class="og-filter-reset delay-filter-reset active:scale-95"><i class="fa-solid fa-rotate-left"></i> Reset</button>
                                </div>
                            </div>
                        </div>
                        
                        <div id="list-${targetId}" class="w-full flex flex-col mb-1"></div>
                    `;
                    window.renderOgLogsList(subj, chap, targetId);

                    requestAnimationFrame(() => {
                        setTimeout(() => {
                            const track = document.getElementById('og-title-track-' + targetId);
                            const viewport = document.getElementById('og-title-viewport-' + targetId);
                            const titleText = document.getElementById('og-title-' + targetId);
                            const duplicate = document.getElementById('og-title-copy-' + targetId);
                            
                            if(track && viewport && titleText && duplicate) {
                                track.classList.remove('og-title-overflow');
                                duplicate.classList.add('hidden');
                                track.style.removeProperty('--og-title-distance');
                                track.style.removeProperty('--og-title-duration');
                                
                                let textWidth = titleText.getBoundingClientRect().width;
                                let viewWidth = viewport.getBoundingClientRect().width;
                                
                                if(textWidth > viewWidth + 1) { 
                                    const travel = textWidth + 24;
                                    duplicate.classList.remove('hidden');
                                    track.style.setProperty('--og-title-distance', '-' + travel + 'px');
                                    track.style.setProperty('--og-title-duration', Math.max(5, travel / 25) + 's');
                                    track.classList.add('og-title-overflow');
                                }
                            }
                        }, 200); 
                    });
                };
                
                window.toggleOgLogs = function(subj, chap, page, startStr, diffDays, delayCount, targetId, cardId, themeSolid) {
                    let box = document.getElementById(targetId); let card = document.getElementById(cardId);
                    let mainBody = card.querySelector('.og-main-body');
                    let badge = card.querySelector('.og-delay-badge');
                    let ambientGlow = card.querySelector('.og-ambient-glow');
                    
                    if(box.innerHTML.trim() !== '') { 
                        box.innerHTML = ''; 
                        mainBody.classList.remove('hidden'); 
                        if(badge) badge.classList.remove('hidden');
                        if(ambientGlow) ambientGlow.classList.remove('hidden');
                        card.classList.add('overflow-hidden'); 
                        return; 
                    }
                    mainBody.classList.add('hidden'); 
                    if(badge) badge.classList.add('hidden');
                    if(ambientGlow) ambientGlow.classList.add('hidden');
                    card.classList.remove('overflow-hidden'); 
                    window.renderOgLogs(subj, chap, page, startStr, diffDays, delayCount, targetId, cardId, themeSolid);
                    window.syncDelayAbsentFlipTicker?.();
                };

                let ongoingHtml = '';
                if(ongoingChaps.length > 0) {
                    ongoingChaps.forEach((ch, idx) => {
                        let parts = ch.chapter.split(':');
                        let chNum = parts[0].replace(/^Ch(?:apter)?\s*/i, 'CHAPTER ').trim();
                        let chName = parts.slice(1).join(':').trim() || '';
                        let sDateObj = new Date(ch.startInfo.date);
                        let sDay = sDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                        let sDayShort = sDateObj.toLocaleDateString('en-US', { weekday: 'short' });
                        let pad = (n) => n.toString().padStart(2, '0');
                        let startStr = pad(sDateObj.getDate()) + "/" + pad(sDateObj.getMonth()+1) + "/" + sDateObj.getFullYear() + " " + sDayShort;

                        let today = new Date(); today.setHours(0,0,0,0); sDateObj.setHours(0,0,0,0);
                        let diffDays = Math.ceil(Math.abs(today - sDateObj) / (1000 * 60 * 60 * 24)) + 1;

                        let delayInfo = window.getDelaysForChapter(subjectName, ch.chapter);
                        let chapterDelayCount = delayInfo ? delayInfo.totalDays : 0;
                        let delayDayTxt = chapterDelayCount === 1 ? 'DAY LATE' : 'DAYS LATE';
                        let delayBadgeHtml = window.renderSharedDelayStamp ? window.renderSharedDelayStamp(chapterDelayCount, 'og-delay-badge') : '';

                        let safeChapStr = ch.chapter.replace(/'/g, "\\'");
                        let safePageStr = ch.startInfo.page ? String(ch.startInfo.page).replace(/'/g, "\\'") : '';
                        let cardId = 'og-card-' + safeID + '-' + idx;
                        let logsId = 'og-logs-' + safeID + '-' + idx;
                        
                        let viewLogsBtnHtml = chapterDelayCount > 0 
                            ? `<button type="button" onclick="window.toggleOgLogs('${subjectName}', '${safeChapStr}', '${safePageStr}', '${startStr}', '${diffDays}', '${chapterDelayCount}', '${logsId}', '${cardId}', '${theme.solid}')" class="og4-logs-btn active:scale-[0.985]"><span class="og4-logs-btn-ico"><i class="fa-solid fa-clock-rotate-left"></i></span><span class="og4-logs-btn-txt">View ${chapterDelayCount} ${delayDayTxt} Logs</span><span class="og4-logs-btn-arr">OPEN →</span></button>` 
                            : '';
                        
                        let rawChNum = parts[0].replace(/\D/g, ''); 
                        let readSummaryBtnHtml = rawChNum ? window.summaryChapterControls(subjectName, ch.chapter) : '';
                        const startCompactDate = (ch.startInfo.date || '').trim();
                        const startCompactFull = startCompactDate ? `${startCompactDate}${sDayShort ? ' · ' + sDayShort : ''}` : '--';

                        ongoingHtml += `
                            <div id="${cardId}" style="--og-accent:${theme.solid}" class="og4-card">
                                <div class="og-main-body">
                                    <div class="og4-top">
                                        <div class="og4-top-left">
                                            <span class="og4-ch"><i class="fa-solid fa-layer-group text-[8px]" style="color:${theme.solid}" aria-hidden="true"></i><span>${chNum}</span></span>
                                            ${window.renderChapterTopicTags(subjectName, ch.chapter, true, true)}
                                        </div>
                                        ${delayBadgeHtml}
                                    </div>
                                    <div class="og4-stage">
                                        <h4 class="og4-title">${chName}</h4>
                                        <div class="shared-double-rule" aria-hidden="true"></div>
                                        <div class="og4-gauge">
                                            <div class="og4-gauge-days">
                                                <div class="og4-gauge-top"><span class="og4-live-dot" aria-hidden="true"></span><span class="og4-gauge-num">${diffDays}</span></div>
                                                <span class="og4-gauge-lbl">${diffDays === 1 ? 'DAY ACTIVE' : 'DAYS ACTIVE'}</span>
                                            </div>
                                            <div class="og4-gauge-meta">
                                                <div class="og4-meta-row"><span class="og4-meta-k"><i class="fa-regular fa-calendar text-[8px]" aria-hidden="true"></i> Started On</span><span class="og4-meta-v">${startCompactFull}</span></div>
                                                <div class="og4-meta-row">${ch.startInfo.page ? `<span class="og4-meta-k"><i class="fa-solid fa-book-open text-[8px]" aria-hidden="true"></i> Page No.</span><span class="og4-meta-v">${ch.startInfo.page}</span>` : `<span class="og4-meta-k"><i class="fa-solid fa-signal text-[8px]" aria-hidden="true"></i> Status</span><span class="og4-meta-v">Running</span>`}</div>
                                            </div>
                                        </div>
                                        ${viewLogsBtnHtml}
                                        ${readSummaryBtnHtml ? `<div class="mt-2">${readSummaryBtnHtml}</div>` : ''}
                                    </div>
                                </div>
                                <div id="${logsId}" class="w-full relative z-20 empty:hidden px-3 py-2"></div>
                            </div>`;
                    });
                    ongoingHtml += `<div data-og-hw-jump hidden class="mt-3 w-full"></div>`;
                } else {
                    ongoingHtml = `<div class="py-12 text-center flex flex-col items-center justify-center gap-2 text-gray-500 text-[11px] font-black tracking-widest uppercase bg-[#0a0a0f] rounded-[24px] border border-dashed border-gray-800  "><i class="fa-solid fa-power-off text-gray-700 text-[24px] mb-1"></i> 0 Active Processes</div>`;
                }

                // ================= PANE 3: COMPLETED DATA (Finished Chapters) =================
                let finishedHtml = '';
                if(finishedChaps.length > 0) {
                    finishedChaps.forEach(ch => {
                        let parts = ch.chapter.split(':');
                        let chNum = parts[0].replace(/^Ch(?:apter)?\s*/i, 'CHAPTER ').trim();
                        let chName = parts.slice(1).join(':').trim() || '';
                        let subjSafe = String(ch.subject).replace(/'/g, "\\'");
                        let chSafe = String(ch.chapter).replace(/'/g, "\\'");
                        let sDateSafe = String(ch.startInfo.date);
                        let eDateSafe = String(ch.endInfo.date);
                        let d = Math.ceil(Math.abs(new Date(eDateSafe) - new Date(sDateSafe))/(1000*60*60*24)) + 1;
                        let pageSafe = ch.startInfo.page ? String(ch.startInfo.page).replace(/'/g, "\\'") : '';

                        let sDateObj = new Date(sDateSafe);
                        let eDateObj = new Date(eDateSafe);
                        let sDay = sDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                        let eDay = eDateObj.toLocaleDateString('en-US', { weekday: 'long' });

                        // INTEGRATING "READ SUMMARY" BUTTON FOR SST (FINISHED)
                        let rawChNum = parts[0].replace(/\D/g, ''); 
                        let readSummaryBtnHtml = rawChNum ? window.summaryChapterControls(subjectName, ch.chapter) : '';

                        finishedHtml += `
                            <button onclick="showChapterHistoryDetail('${subjSafe}', '${chSafe}', '${sDateSafe}', '${eDateSafe}', ${d}, '${pageSafe}')" class="w-full text-left bg-[#12121a] p-4 rounded-[16px] border border-gray-800 mb-3 last:mb-0 flex flex-col gap-2 transition-all active:scale-95 group   relative overflow-hidden">
                                <div class="absolute left-0 top-0 bottom-0 w-[4px] bg-[#4ade80]/20 transition-colors"></div>
                                
                                <div class="flex justify-between items-center w-full pl-2">
                                    <div class="flex flex-col w-[85%] gap-1">
                                        <div class="flex flex-wrap items-center gap-2"><span class="text-[#4ade80] text-[9.5px] font-black tracking-widest uppercase flex items-center gap-1.5"><i class="fa-solid fa-check text-[8.5px]"></i> ${chNum}</span>${window.renderChapterTopicTags(subjectName, ch.chapter, true, true)}</div>
                                        <span class="text-gray-200 text-[14px] font-bold leading-snug chapter-name-wrap w-full transition-colors">${chName}</span>
                                    </div>
                                    <div class="w-8 h-8 rounded-full bg-[#050508] flex items-center justify-center border border-gray-700 shrink-0 transition-colors  ">
                                        <i class="fa-solid fa-chevron-right text-[11px] text-[#4ade80]"></i>
                                    </div>
                                </div>
                                
                                <div class="flex items-center gap-3 pl-2 w-full border-t border-gray-800/80 pt-2.5">
                                    <div class="flex flex-col">
                                        <span class="text-[7.5px] text-gray-500 font-bold uppercase tracking-widest mb-0.5">Finished On</span>
                                        <span class="text-gray-300 font-bold text-[9px] uppercase">${eDay}, ${eDateSafe}</span>
                                    </div>
                                </div>
                                
                                ${readSummaryBtnHtml}
                            </button>`;
                    });
                } else {
                    finishedHtml = `<div class="py-12 text-center flex flex-col items-center justify-center gap-2 text-gray-500 text-[11px] font-black tracking-widest uppercase bg-[#0a0a0f] rounded-[24px] border border-dashed border-gray-800  "><i class="fa-solid fa-folder-open text-gray-700 text-[24px] mb-1"></i> Database Empty</div>`;
                }

                // ================= PANE 4: HOMEWORK / MATERIALS DATA =================
                let homeworkHtml = `
                    <div id="hw-container-${safeID}" class="w-full flex flex-col gap-3 min-h-[200px] relative">
                        <!-- Loading State (Ye tab tak dikhega jab tak API fetch karega) -->
                        <div id="hw-loader-${safeID}" class="absolute inset-0 flex items-center justify-center bg-[#0a0a0f]/80 rounded-[24px] border border-purple-500/20 backdrop-blur-sm z-10 transition-opacity duration-500">${window.studyLoaderMarkup('Fetching homework from Ankit’s Cloud…', window.studyLoaderToneForSubject(subjectName), '', 'parachute-loader--compact')}</div>
                        
                        <!-- Yahan JavaScript se Cards Inject Honge -->
                        <div id="hw-list-${safeID}" class="flex flex-col gap-3 w-full pb-4">
                            <!-- Live CSV data will dynamically appear here -->
                        </div>
                    </div>`;

                // ================= BENTO SWITCHING LOGIC =================
                window.activeTabId = null; // Track current tab


                window.switchBento = function(tabId, forceOn = false) {
                    if (!window.requireTrackerLogin(subjectName)) return;
                    const tabs = ['delays', 'ongoing', 'finished', 'homework'];
                    if (!tabs.includes(tabId)) return;
                    const selectedWidget = document.getElementById('bento-' + tabId + '-' + safeID);
                    const selectedPane = document.getElementById('pane-' + tabId + '-' + safeID);
                    if (!selectedWidget || selectedWidget.hidden || !selectedPane) return;
                    if (!forceOn) window.userManuallySwitchedBento = true;
                    const wasAlreadyActive = window.activeTabId === tabId;
                    window.activeTabId = tabId;
                    tabs.forEach(t => {
                        const widget = document.getElementById('bento-' + t + '-' + safeID);
                        const pane = document.getElementById('pane-' + t + '-' + safeID);
                        if (t === tabId) {
                            widget?.classList.add('active');
                            widget?.setAttribute('aria-pressed', 'true');
                            pane?.classList.remove('hidden-pane');
                            pane?.classList.add('active-pane');
                            if (!wasAlreadyActive && pane) {
                                pane.classList.add('pane-enter');
                                setTimeout(() => pane.classList.remove('pane-enter'), 170);
                            } else {
                                pane?.classList.remove('pane-enter');
                            }
                        } else {
                            widget?.classList.remove('active');
                            widget?.setAttribute('aria-pressed', 'false');
                            pane?.classList.remove('active-pane', 'pane-enter');
                            pane?.classList.add('hidden-pane');
                        }
                    });
                    window.SceneActivity?.scheduleRefresh?.();
                    if (tabId === 'homework') {
                        window.updateHwExpiryTimers?.(selectedPane);
                        requestAnimationFrame(() => { window.syncHwFlashBars?.(selectedPane, true); window.syncRtlMarquee?.(selectedPane); });
                    }
                };

                window.closePopup = function() {
                    let p = document.getElementById('subject-overview-popup');
                    if (!p) return;
                    if (p.classList.contains('is-movie-search-open')) {
                        window.closeMovieSearchMode?.();
                        return;
                    }
                    window._pendingHomeworkTarget = null;
                    p.querySelectorAll('.hw-flash-bar').forEach(bar => window.clearFlashBar?.(bar));
                    p.classList.remove('opacity-100');
                    p.style.pointerEvents = 'none';
                    window.SceneActivity?.refresh?.();
                    setTimeout(()=> { p.remove(); window.SceneActivity?.refresh?.(); }, 300);
                };

                // ================= FULL PAGE OVERLAY & SCROLL FIX =================
                let popHtml = `
                <div id="subject-overview-popup" class="fixed inset-0 z-[10000] bg-[#030305]/98 opacity-0 transition-opacity duration-200 pointer-events-auto flex flex-col" onclick="if(event.target === this) { closePopup(); }">
                    
                    <!-- Ambient Glow -->
                    <div class="absolute top-0 left-1/2 transform -translate-x-1/2 w-[120%] h-44 opacity-[0.16] pointer-events-none" style="background:radial-gradient(ellipse at 50% 0%, ${theme.solid}, transparent 70%);"></div>

                    <!-- STATIC TOP SECTION (Does Not Scroll) -->
                    <div class="w-full max-w-[400px] mx-auto px-4 pt-5 pb-2 relative z-20 shrink-0 bg-transparent">
                        
                        <!-- 1. Ultra-Compact Floating Header -->
                        <div class="subject-popup-pill flex justify-between items-center mb-3 bg-[#12121a]/90 border border-gray-700/50 p-1.5 pl-3.5 rounded-full">
                            <div class="subj-pill-left flex items-center gap-2.5 cursor-pointer select-none min-w-0 flex-1 pr-2" onclick="window.handleAdminTap('${subjectName}')">
                                <div class="relative flex h-2 w-2 shrink-0">
                                  <span class="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style="background-color: ${theme.solid};"></span>
                                  <span class="relative inline-flex rounded-full h-2 w-2" style="background-color: ${theme.solid};"></span>
                                </div>
                                <div class="flex items-center gap-1.5 min-w-0">
                                    <h3 class="subj-pill-title m-0 p-0 text-[17px] font-black tracking-widest uppercase text-white leading-none">${subjectName}</h3>
                                </div>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <button type="button" data-movie-search-btn aria-label="Search movie or show request" title="Movie / Show Search" class="subj-movie-btn subj-movie-btn--search">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.2"/><polygon points="9.2,7.9 13.4,10.5 9.2,13.1" fill="currentColor" stroke="none"/><path d="m20 20-4.8-4.8"/></svg>
                                </button>
                                <button type="button" data-movie-requests-btn aria-label="Movie request list" title="Request List" class="subj-movie-btn subj-movie-btn--list">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6.5h9.5M9.5 12h9.5M9.5 17.5h9.5"/><circle cx="5.2" cy="6.5" r="1.25" fill="currentColor" stroke="none"/><circle cx="5.2" cy="12" r="1.25" fill="currentColor" stroke="none"/><circle cx="5.2" cy="17.5" r="1.25" fill="currentColor" stroke="none"/></svg>
                                    <span class="subj-req-count" data-movie-req-count hidden>0</span>
                                </button>
                                <button type="button" data-history-open="${encodeURIComponent(subjectName)}" aria-label="Open activity history" title="Activity history" class="w-8 h-8 rounded-full bg-white/5 border border-gray-700/50 text-gray-300  flex items-center justify-center active:scale-90 transition-all  ">
                                    <i class="fa-solid fa-clock-rotate-left text-[12px]"></i>
                                </button>
                                <button onclick="closePopup()" class="w-8 h-8 rounded-full bg-red-500/10 border border-red-500/30 text-red-500   flex items-center justify-center active:scale-90 transition-all  ">
                                    <i class="fa-solid fa-xmark text-[13px]"></i>
                                </button>
                            </div>
                        </div>

                        <!-- 2. Compact 2x2 Bento Grid -->
                                                <div class="bento-grid grid grid-cols-2 gap-2">
                            ${ongoingChaps.length ? `<button id="bento-ongoing-${safeID}" type="button" aria-pressed="false" style="--bento-accent:#d8ab4d" onclick="switchBento('ongoing')" class="bento-widget"><span class="bento-count-tile">${ongoingChaps.length}</span><span class="bento-tile-copy"><span>ONGOING</span><span>ACTIVE CHAPTER</span></span></button>` : ''}
                            ${totalSubjDelay > 0 ? `<button id="bento-delays-${safeID}" type="button" aria-pressed="false" style="--bento-accent:#e9787d" onclick="switchBento('delays')" class="bento-widget"><span class="bento-count-tile">${totalSubjDelay}</span><span class="bento-tile-copy"><span>DELAYS</span><span>CHECK REASONS</span></span></button>` : ''}
                            ${finishedChaps.length ? `<button id="bento-finished-${safeID}" type="button" aria-pressed="false" style="--bento-accent:#55c58d" onclick="switchBento('finished')" class="bento-widget"><span class="bento-count-tile">${finishedChaps.length}</span><span class="bento-tile-copy"><span>CH. FINISHED</span><span>VIEW CH. LIST</span></span></button>` : ''}
                            <button id="bento-homework-${safeID}" type="button" aria-pressed="false" hidden data-open-on-load="${routeWantsHomework ? 'true' : 'false'}" style="--bento-accent:#ad8bef" onclick="switchBento('homework')" class="bento-widget"><span class="bento-count-tile"><i class="fa-solid fa-folder-open"></i></span><span class="bento-tile-copy"><span data-hw-btn-label>${(() => { const k = String(subjectName || '').normalize('NFKC').toLowerCase().replace(/[\s_-]/g, ''); const saved = window.subjectHomeworkLabelMap?.[k]; return saved ? String(saved).replace(/[&<>"\']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"\'":'&#39;'}[c])) : 'HOMEWORK'; })()}</span><span>EXPLORE FILES</span></span></button>
                        </div>
                    </div>

                    <!-- SCROLLABLE BOTTOM SECTION -->
                    <div class="flex-1 content-pane-scroll w-full max-w-[400px] mx-auto px-4 mt-1 relative z-10">
                        <div class="content-pane-container">
                            <div id="pane-ongoing-${safeID}" class="pane-wrapper hidden-pane flex-col">${ongoingHtml}</div>
                            <div id="pane-delays-${safeID}" class="pane-wrapper hidden-pane flex-col">${delayHtml}</div>
                            <div id="pane-finished-${safeID}" class="pane-wrapper hidden-pane flex-col">${finishedHtml}</div>
                            <div id="pane-homework-${safeID}" class="pane-wrapper hidden-pane flex-col">${homeworkHtml}</div>
                        </div>
                    </div>
                    

                </div>`;
                
                document.body.insertAdjacentHTML('beforeend', popHtml);
                window.syncMovieReqBadges?.();
                let popEl = document.getElementById('subject-overview-popup');
                if (popEl) popEl.dataset.jumpAccent = theme.solid;
                const bentoThemeSwitch = window.createThemeSwitchMirror?.('night-mode-checkbox-bento-' + safeID);
                if (bentoThemeSwitch) {
                    bentoThemeSwitch.style.cssText = '--toggle-size:12px;position:absolute;left:max(12px,env(safe-area-inset-left));bottom:calc(12px + env(safe-area-inset-bottom));z-index:10001;display:flex;width:68px;height:40px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                    popEl.appendChild(bentoThemeSwitch);
                }
                const subjectDelayScroll = popEl?.querySelector('.content-pane-scroll');
                const subjectDelayJumpTop = window.SharedJumpTop?.mount({
                    scroller: subjectDelayScroll,
                    host: popEl,
                    color: theme.solid,
                    bottom: 'calc(12px + env(safe-area-inset-bottom))',
                    threshold: 24
                });

                                // NAYA: Background mein Live Cloud Sync start karna
                window.fetchAndRenderHomework(subjectName, safeID);
                
                setTimeout(() => {
                    popEl.classList.remove('opacity-0');
                    popEl.classList.add('opacity-100');
                    
                    // Select the first tab that has data. Keep a tab selected until the user chooses another.
                    const initialActive = window.activeTabId || defaultActive || null;
                    window.activeTabId = initialActive;
                    const tabs = ['delays', 'ongoing', 'finished', 'homework'];
                    tabs.forEach(t => {
                        const pane = document.getElementById('pane-' + t + '-' + safeID);
                        const widget = document.getElementById('bento-' + t + '-' + safeID);
                        pane?.classList.remove('active-pane', 'pane-enter');
                        pane?.classList.add('hidden-pane');
                        widget?.classList.remove('active');
                        widget?.setAttribute('aria-pressed', 'false');
                    });
                    if (initialActive) {
                        const pane = document.getElementById('pane-' + initialActive + '-' + safeID);
                        const widget = document.getElementById('bento-' + initialActive + '-' + safeID);
                        if (pane && widget && !widget.hidden) {
                            pane.classList.remove('hidden-pane');
                            pane.classList.add('active-pane');
                            widget.classList.add('active');
                            widget.setAttribute('aria-pressed', 'true');
                        } else {
                            window.activeTabId = null;
                        }
                    }
                    
                    // Filter Render Call                    // Filter Render Call
                    if(typeof window.renderSubjDelays === 'function') window.renderSubjDelays();
                    subjectDelayJumpTop?.update();
                    window.SceneActivity?.refresh?.();
                }, 10);
            };

            window.addEventListener('DOMContentLoaded', () => {
                const params = new URLSearchParams(location.search);
                const wantedSubject = String(params.get('subject') || '').trim();
                if (!wantedSubject) return;
                const wantedTab = String(params.get('tab') || '').trim().toLowerCase();
                const wantedRow = Number(params.get('row') || 0);
                const wantedTitle = String(params.get('hwtitle') || '').trim();
                const names = Object.keys(subjectTotals);
                const norm = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                const target = norm(wantedSubject);
                const selected = names.find(name => norm(name) === target)
                    || names.find(name => target.includes(norm(name)) || norm(name).includes(target))
                    || names.find(name => window.hwSubjectMatches?.(name, wantedSubject));
                const finalSubject = selected || wantedSubject;
                if (wantedTab === 'homework') {
                    window.queuePendingHomeworkRedirect?.(finalSubject, wantedRow, wantedTitle);
                    window.pendingHomeworkTab = true;
                }
                if (window.studentName || window.isAdmin) {
                    window.showSubjectOverview(finalSubject);
                } else {
                    window.requireTrackerLogin(finalSubject);
                }
                try {
                    if (window.history?.replaceState) window.history.replaceState(null, '', location.pathname + location.hash);
                } catch (_) {}
            });
            /// 2. Render Subject Orbs (Automated Descending Order with CLICK functionality)
            
 const subjectContainer = document.getElementById('subject-orbs-container');
            if (subjectContainer && !window._subjectTapHandlerBound) {
                let touchStartPos = null;
                let lastTouchOpenAt = 0;

                const isAnyModalOpen = () => {
                    if (!document.body.classList.contains('app-screen-home') || window.SceneActivity?.hasActiveOverlay?.()) return true;
                    if (document.getElementById('subject-overview-popup') || document.getElementById('tracker-homework-notice') || document.getElementById('name-prompt-modal') || document.getElementById('chapter-info-popup') || document.getElementById('history-menu-popup') || document.getElementById('student-events-modal') || document.getElementById('student-history-modal') || document.getElementById('summary-read-modal') || document.getElementById('hw-yt-variant-picker') || document.getElementById('homework-youtube-player-modal') || document.getElementById('hw-media-fullview')) return true;
                    const hiddenChecks = ['calendar-view', 'date-detail-popup', 'popup-overlay', 'gdocs-modal', 'download-modal', 'pdf-native-modal'];
                    return hiddenChecks.some(id => {
                        const el = document.getElementById(id);
                        return el && !el.classList.contains('hidden');
                    });
                };

                const findTappedSubject = (clientX, clientY) => {
                    const buttons = subjectContainer.querySelectorAll('.subject-node');
                    for (const btn of buttons) {
                        const rect = btn.getBoundingClientRect();
                        if (!rect.width || !rect.height) continue;
                        const topLimit = btn.classList.contains('has-sheet-tag') ? rect.top - 36 : rect.top - 4;
                        if (clientX >= rect.left - 6 && clientX <= rect.right + 6 && clientY >= topLimit && clientY <= rect.bottom + 6) {
                            return btn;
                        }
                    }
                    return null;
                };

                document.addEventListener('touchstart', event => {
                    if (event.touches.length !== 1 || isAnyModalOpen()) { touchStartPos = null; return; }
                    if (event.target.closest && event.target.closest('#module-shortcuts, #homepage-account-logout')) { touchStartPos = null; return; }
                    const t = event.touches[0];
                    touchStartPos = { x: t.clientX, y: t.clientY, time: Date.now() };
                }, { capture: true, passive: true });

                document.addEventListener('touchend', event => {
                    if (!touchStartPos || event.changedTouches.length !== 1) return;
                    const t = event.changedTouches[0];
                    const moved = Math.hypot(t.clientX - touchStartPos.x, t.clientY - touchStartPos.y);
                    const elapsed = Date.now() - touchStartPos.time;
                    touchStartPos = null;
                    if (moved > 16 || elapsed > 500 || isAnyModalOpen()) return;
                    if (event.target.closest && event.target.closest('#module-shortcuts, #homepage-account-logout')) return;

                    const btn = findTappedSubject(t.clientX, t.clientY);
                    if (!btn) return;
                    // Prevent the browser's synthesized click from landing on a popup control
                    // that appears under the finger after this touch opens the subject panel.
                    if (event.cancelable) event.preventDefault();
                    lastTouchOpenAt = Date.now();
                    const subjName = btn.dataset.subject || btn.getAttribute('aria-label')?.replace(/^Open\s+/, '');
                    if (subjName) window.handleSubjectClick?.(subjName);
                }, { capture: true, passive: false });

                document.addEventListener('touchcancel', () => { touchStartPos = null; }, { capture: true, passive: true });

                subjectContainer.addEventListener('click', event => {
                    if (Date.now() - lastTouchOpenAt < 700) {
                        event.preventDefault();
                        event.stopPropagation();
                        return;
                    }
                    const subjectButton = event.target.closest('.subject-node');
                    if (!subjectButton) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const subjName = subjectButton.dataset.subject || subjectButton.getAttribute('aria-label')?.replace(/^Open\s+/, '');
                    if (subjName) window.handleSubjectClick?.(subjName);
                }, true);

                window._subjectTapHandlerBound = true;
            }
             
            const subjects = Object.keys(subjectTotals).sort((a, b) => subjectTotals[b] - subjectTotals[a]);

            // Use the same Started/Finished chapter state as the tracker. An unfinished
            // chapter is ranked by how long it has been running, not by delay totals.
            const ongoingBySubject = new Map();
            Object.values(chapterMaster).forEach(ch => {
                if (!ch.isOngoing || !ch.startInfo?.date) return;
                const resolved = window.resolveSubject(ch.subject);
                const startDate = parseSyllabusDate(ch.startInfo.date);
                if (Number.isNaN(startDate.getTime())) return;
                const startMidnight = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
                const runningDays = Math.max(0, Math.floor((todayMidnight - startMidnight) / 86400000) + 1);
                let state = ongoingBySubject.get(resolved.key);
                if (!state) {
                    state = { display: resolved.display, days: 0, tags: new Set() };
                    ongoingBySubject.set(resolved.key, state);
                }
                state.days = Math.max(state.days, runningDays);
                (Array.isArray(ch.tags) ? ch.tags : []).forEach(tag => {
                    const cleanTag = String(tag || '').trim();
                    if (cleanTag) state.tags.add(cleanTag);
                });
            });
            ongoingBySubject.forEach((state, key) => {
                if (!subjects.some(name => window.resolveSubject(name).key === key)) subjects.push(state.display);
            });

            // Position priority for ongoing chapters: left (Maths slot), right
            // (English slot), center (SST slot), then bottom (Science slot).
            const subjectSlots = [
                { name: 'left', column: 1, row: 1, defaultKey: 'maths' },
                { name: 'right', column: 3, row: 1, defaultKey: 'english' },
                { name: 'center', column: 2, row: 1, defaultKey: 'sst' },
                { name: 'bottom', column: 2, row: 2, defaultKey: 'science' }
            ];
            const defaultSlotByKey = new Map(subjectSlots.map((slot, index) => [slot.defaultKey, index]));
            const subjectByKey = new Map(subjects.map(name => [window.resolveSubject(name).key, name]));
            const slotAssignments = new Array(subjectSlots.length).fill(null);
            const placedSubjects = new Set();
            const activeSubjects = subjects
                .filter(name => ongoingBySubject.has(window.resolveSubject(name).key))
                .sort((a, b) => {
                    const aState = ongoingBySubject.get(window.resolveSubject(a).key);
                    const bState = ongoingBySubject.get(window.resolveSubject(b).key);
                    const durationDifference = bState.days - aState.days;
                    if (durationDifference) return durationDifference;
                    return (defaultSlotByKey.get(window.resolveSubject(a).key) ?? 99) -
                        (defaultSlotByKey.get(window.resolveSubject(b).key) ?? 99);
                });

            activeSubjects.slice(0, subjectSlots.length).forEach((subject, index) => {
                slotAssignments[index] = subject;
                placedSubjects.add(subject);
            });

            // Subjects without an ongoing chapter keep their usual named position
            // whenever that position is still free.
            subjectSlots.forEach((slot, slotIndex) => {
                const subject = subjectByKey.get(slot.defaultKey);
                if (subject && !ongoingBySubject.has(slot.defaultKey) && !placedSubjects.has(subject) && !slotAssignments[slotIndex]) {
                    slotAssignments[slotIndex] = subject;
                    placedSubjects.add(subject);
                }
            });

            const remainingSubjects = [
                ...activeSubjects.slice(subjectSlots.length),
                ...subjects.filter(subject => !placedSubjects.has(subject) && !activeSubjects.slice(subjectSlots.length).includes(subject))
            ];
            subjectSlots.forEach((_, slotIndex) => {
                if (slotAssignments[slotIndex] || !remainingSubjects.length) return;
                const subject = remainingSubjects.shift();
                slotAssignments[slotIndex] = subject;
                placedSubjects.add(subject);
            });

            const orbLayout = slotAssignments
                .map((subject, slotIndex) => subject ? { subject, ...subjectSlots[slotIndex] } : null)
                .filter(Boolean);
            remainingSubjects.forEach((subject, index) => {
                const extraIndex = index;
                orbLayout.push({
                    subject,
                    name: `extra-${extraIndex + 1}`,
                    column: (extraIndex % 3) + 1,
                    row: 3 + Math.floor(extraIndex / 3)
                });
            });
            
            // NAYA: Liquid Loading Bar Animation CSS
            if(!document.getElementById('liquid-flow-css')) {
                document.head.insertAdjacentHTML('beforeend', `
                <style id="liquid-flow-css">
                    @keyframes liquid-flow {
                        0% { transform: translateX(-100%); }
                        50% { transform: translateX(150%); }
                        100% { transform: translateX(-100%); }
                    }
                </style>`);
            }

            const escapeOrbText = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
            if (subjectContainer) subjectContainer.classList.add('syllabus-orb-grid');

            orbLayout.forEach(({ subject: subj, name: slotName, column, row }) => {
                const colorObj = getSubjectColor(subj);
                const delayCount = Number(subjectTotals[subj]) || 0;
                const ongoingState = ongoingBySubject.get(window.resolveSubject(subj).key);
                const isOngoing = Boolean(ongoingState);
                const activeTags = ongoingState ? Array.from(ongoingState.tags) : [];
                const tagPalettes = activeTags.map(tag => ({ tag, colors: window.getChapterTopicTagPalette(tag) }));
                const tagSlidesHtml = tagPalettes.map(({ tag, colors }, index) => {
                    const words = String(tag || '').trim().split(/\s+/).filter(Boolean);
                    const isSingleWord = words.length <= 1;
                    let displayText = escapeOrbText(tag);
                    if (words.length > 1) {
                        let splitAt = 1;
                        let bestBalance = Infinity;
                        for (let indexToTry = 1; indexToTry < words.length; indexToTry++) {
                            const firstLine = words.slice(0, indexToTry).join(' ');
                            const secondLine = words.slice(indexToTry).join(' ');
                            const balance = Math.abs(firstLine.length - secondLine.length);
                            if (balance < bestBalance) {
                                bestBalance = balance;
                                splitAt = indexToTry;
                            }
                        }
                        displayText = `${escapeOrbText(words.slice(0, splitAt).join(' '))}<br>${escapeOrbText(words.slice(splitAt).join(' '))}`;
                    }
                    return `<span class="subject-topic-tag-slide${index === 0 ? ' is-active' : ''}" data-tag-index="${index}" data-tag-color="${colors[0]}" data-tag-border="${colors[1]}" data-tag-background="${colors[2]}" data-tag-color-day="${colors[3]}" data-tag-border-day="${colors[4]}" data-tag-background-day="${colors[5]}"><span class="subject-topic-tag-text" data-single-word="${isSingleWord ? 'true' : 'false'}" style="color:${colors[0]};};">${displayText}</span></span>`;
                }).join('');
                const firstTagColors = tagPalettes[0]?.colors;
                const tagBoxStyle = firstTagColors
                    ? `--tag-color:${firstTagColors[0]};--tag-border:${firstTagColors[1]};--tag-bg:${firstTagColors[2]};--tag-color-day:${firstTagColors[3]};--tag-border-day:${firstTagColors[4]};--tag-bg-day:${firstTagColors[5]};`
                    : '';
                const tagsHtml = tagSlidesHtml
                    ? `<span class="subject-topic-tags z-10" style="${tagBoxStyle}" title="${escapeOrbText(activeTags.join(' · '))}" aria-label="Chapter tags"><span class="subject-topic-tag-flip-stage">${tagSlidesHtml}</span></span>`
                    : '';
                const safeSubject = escapeOrbText(subj);

                // NAYA: Liquid Bar HTML (Integrated into Bottom Core)
                let liquidBar = '';
                if(isOngoing) {
                    let sGlow = colorObj.glow.replace('0.6', '1');
                    liquidBar = `
                        <div class="absolute top-0 left-0 w-full h-[2px] bg-black/60 overflow-hidden z-20">
                            <div class="absolute top-0 left-0 w-[50%] h-full rounded-full" 
                                 style="background: linear-gradient(90deg, transparent, ${sGlow}, transparent); 
                                        animation: liquid-flow 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite;">
                            </div>
                        </div>
                    `;
                }

                // 🚀 NAYA: "The Holographic Monolith" - Safe & Optimized for Android (No Freezes)
                const orbHtml = `
                 <button type="button" aria-label="Open ${safeSubject}" data-subject="${safeSubject}" data-layout-slot="${slotName}" data-ongoing="${isOngoing ? 'true' : 'false'}" class="subject-node relative flex flex-col items-center justify-end w-[82px] h-[100px] cursor-pointer touch-manipulation select-none transition-transform duration-200 active:scale-[0.92] z-10" style="grid-column:${column};grid-row:${row};appearance:none;border:0;padding:0;background:transparent;color:inherit;font:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation">

                    <!-- 1. Top Hardware Emitter (Center Socket) -->
                    <div class="subject-emitter absolute top-0 w-[55px] h-[8px] bg-[#12121a] rounded-t-[6px] border-t-[2px] border-x border-gray-700/80 z-20 flex justify-center p-[2px]  " style="border-top-color: ${colorObj.glow.replace('0.6','0.8')};">
                        <!-- Socket now perfectly centered -->
                        <div class="w-[4px] h-[4px] rounded-full bg-black border border-white/10  "></div>
                    </div>

                    <!-- 2. Holographic Projection Field (GPU SAFE - Overflow fixed) -->
                    <div class="subject-display w-full flex-1 flex flex-col items-center justify-center relative z-10 mt-[7px] mb-[32px] overflow-hidden"
                         style="background: linear-gradient(to bottom, ${colorObj.glow.replace('0.6','0.15')} 0%, transparent 20%, transparent 80%, ${colorObj.glow.replace('0.6','0.05')} 100%); 
                                border-left: 1px solid ${colorObj.glow.replace('0.6','0.15')}; 
                                border-right: 1px solid ${colorObj.glow.replace('0.6','0.15')};">
                        
                        <!-- Sci-Fi Scanline Overlay -->
                        <div class="subject-display-scanlines absolute inset-0 opacity-[0.45] pointer-events-none" style="background: repeating-linear-gradient(0deg, transparent, transparent 2px, ${colorObj.glow.replace('0.6','0.3')} 2px, ${colorObj.glow.replace('0.6','0.3')} 4px);"></div>

                        <!-- 🚀 NAYA: Text Arrangement (Scaled to fit perfectly) -->
                        <div class="relative z-10 flex flex-row items-end justify-center gap-1 w-full px-1 mt-1 pointer-events-none">
                            
                            <span class="text-[32px] font-black leading-[0.85] tracking-tighter text-gray-100 shrink-0">
                                ${String(delayCount).padStart(2, '0')}
                            </span>
                            
                            <div class="flex flex-col pb-[-5px] shrink-0">
                                <div class="bg-[#12121a] px-0.75 py-[2.8px] rounded-[10px] border border-gray-700   mb-[2px] w-full flex items-center justify-center">
                                    <span class="text-[7.5px] font-black uppercase tracking-widest text-white leading-none block">Day${delayCount > 1 ? 's' : ''}</span>
                                </div>
                                <span class="text-[8px] font-black uppercase tracking-[0.35em] ${colorObj.text} opacity-100 pl-[3px]" style="">Late</span>
                            </div>
                        </div>
                    </div>

                    <!-- 3. Bottom Hardware Core (Solid Subject Base) -->
                    <div class="subject-nameplate absolute top-[68px] w-full h-[22px] bg-[#0c0c12] rounded-t-[7px] border border-gray-700/60 flex flex-col items-center justify-center   z-10 overflow-hidden" style="border-color:${colorObj.solid}66;};">
                        ${liquidBar}
                        <!-- Subject Name -->
                        <span class="text-[12px] font-black text-white tracking-[0.1em] uppercase   z-10 mt-0.5">${safeSubject}</span>
                    </div>
                    ${tagsHtml}

                </button>
                `;
                subjectContainer.insertAdjacentHTML('beforeend', orbHtml);
            });

            // Fit each tag to the actual pill dimensions. Try larger type first,
            // then reduce only as needed; long labels wrap instead of clipping.
            const fitSubjectTopicPills = () => {
                subjectContainer.querySelectorAll('.subject-node').forEach(orb => {
                    const pill = orb.querySelector('.subject-topic-tags');
                    const stage = pill?.querySelector('.subject-topic-tag-flip-stage');
                    const slides = Array.from(stage?.querySelectorAll('.subject-topic-tag-slide') || []);
                    if (!pill || !stage || !slides.length) return;

                    slides.forEach(slide => {
                        const text = slide.querySelector('.subject-topic-tag-text');
                        if (!text) return;
                        const maxTextWidth = Math.max(1, slide.clientWidth - 8);
                        const maxTextHeight = Math.max(1, slide.clientHeight - 1);
                        text.style.maxWidth = `${maxTextWidth}px`;

                        let low = 4;
                        let high = 14;
                        let best = low;
                        const fits = size => {
                            text.style.fontSize = `${size}px`;
                            return text.scrollWidth <= maxTextWidth + 1 && text.scrollHeight <= maxTextHeight + 1;
                        };

                        const smallestFontFits = fits(low);
                        if (smallestFontFits) {
                            best = low;
                            for (let step = 0; step < 9; step++) {
                                const testSize = (low + high) / 2;
                                if (fits(testSize)) {
                                    best = testSize;
                                    low = testSize;
                                } else {
                                    high = testSize;
                                }
                            }
                        } else if (text.dataset.singleWord === 'true') {
                            // Keep a single-word label on one line, scaling it to its measured width.
                            const measuredWidth = Math.max(1, text.scrollWidth);
                            best = Math.max(1, low * (maxTextWidth / measuredWidth) * .96);
                            text.style.fontSize = `${best}px`;
                            if (text.scrollWidth > maxTextWidth + 1) {
                                best *= maxTextWidth / text.scrollWidth * .96;
                            }
                            text.style.fontSize = `${best}px`;
                        } else {
                            // Keep every tag inside the fixed pill so loading a new label cannot
                            // resize a subject node or move the connected pipes.
                            const measuredWidth = Math.max(1, text.scrollWidth);
                            const measuredHeight = Math.max(1, text.scrollHeight);
                            const fitScale = Math.min(1, maxTextWidth / measuredWidth, maxTextHeight / measuredHeight) * .96;
                            best = Math.max(1, low * fitScale);
                        }
                        text.style.fontSize = `${best}px`;
                    });

                    if (slides.length > 1 && window.SceneActivity?.setVisibleInterval) {
                        let activeTagIndex = 0;
                        window.SceneActivity.setVisibleInterval(orb, () => {
                            slides[activeTagIndex]?.classList.remove('is-active');
                            activeTagIndex = (activeTagIndex + 1) % slides.length;
                            const activeSlide = slides[activeTagIndex];
                            activeSlide?.classList.add('is-active');
                            if (activeSlide) {
                                pill.style.setProperty('--tag-color', activeSlide.dataset.tagColor);
                                pill.style.setProperty('--tag-border', activeSlide.dataset.tagBorder);
                                pill.style.setProperty('--tag-bg', activeSlide.dataset.tagBackground);
                                pill.style.setProperty('--tag-color-day', activeSlide.dataset.tagColorDay);
                                pill.style.setProperty('--tag-border-day', activeSlide.dataset.tagBorderDay);
                                pill.style.setProperty('--tag-bg-day', activeSlide.dataset.tagBackgroundDay);
                            }
                        }, 2800);
                    }
                });
            };
            let topicFitFrame = 0;
            const scheduleSubjectTopicFit = () => {
                if (topicFitFrame) cancelAnimationFrame(topicFitFrame);
                topicFitFrame = requestAnimationFrame(() => {
                    topicFitFrame = 0;
                    fitSubjectTopicPills();
                });
            };
            scheduleSubjectTopicFit();
            if (document.fonts?.ready) document.fonts.ready.then(scheduleSubjectTopicFit);
            window.addEventListener('resize', scheduleSubjectTopicFit, { passive: true });

            // ================= NAYA: GLOBAL HOMEWORK TAG SYNC (THE CHEAT CODE) =================
            const globalSheetCSV = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTqsWVwkzMK3Q3rgy9o-VKdgiM2kLS4M2Mci5eqkJhDc7zS7P7bYxTXN5Khra9axNMD59WkPvzjz1jC/pub?output=csv";
            const readGlobalCache = () => { try { return localStorage.getItem('tracker_hw_csv_cache_v1') || ''; } catch { return ''; } };
            const saveGlobalCache = text => { try { if (text && text.length > 20) localStorage.setItem('tracker_hw_csv_cache_v1', text); } catch {} };
            const globalCsvUrl = (() => { const u = new URL(globalSheetCSV, location.href); u.searchParams.set('_sync', Date.now().toString(36)); return u.href; })();
            const globalSyncReady = new Promise(resolve => {
                const scheduleSync = () => {
                    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => resolve(), { timeout: 350 });
                    else window.setTimeout(resolve, 120);
                };
                if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scheduleSync, { once: true });
                else scheduleSync();
            });
            globalSyncReady.then(() => (window.fetchSharedHwCsv
                ? window.fetchSharedHwCsv(globalSheetCSV, { timeoutMs: 12000 }).catch(err => { const cached = readGlobalCache(); if (cached) return cached; throw err; })
                : fetch(globalCsvUrl, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })))
            .then(csvText => {
                if(typeof window.parseCSVData !== 'function') return;
                const data = window.parseCSVData(csvText);
                const currentTime = new Date().getTime();
                
                let subjectTagsMap = {}; // NAYA: Ek subject ke saare tags store karne ke liye
                let subjectLatestUploadMap = {}; // Track latest upload day per subject regardless of tag
                let subjectBtnLabelMap = {};

                for(let i = 1; i < data.length; i++) {
                    if(data[i].length < 5) continue; 
                    if (/^tt\d{6,10}\b/i.test(String(data[i][0] || '').trim())) continue;
                    const subjectCell = window.parseHomeworkLabel(data[i][0], 'Subject');
                    let subj = subjectCell.custom ? subjectCell.label : subjectCell.value;
                    if(!subj) continue; // NAYA: Blank subject hone par ye row skip ho jayegi aur Tag leak nahi hoga
                    let rawTag = data[i][8] ? data[i][8].trim() : ''; 

                    let expRaw = data[i][11] ? data[i][11].trim() : '';
                    const parsedExp = expRaw ? window.parseTrackerSheetDateTime(expRaw, 23, 59, 0) : null;
                    const targetTime = parsedExp ? parsedExp.timestamp : NaN;
                    
                    if (isNaN(targetTime) || targetTime > currentTime) {
                        let uploadRaw = data[i][12] ? data[i][12].trim() : "";
                        let chN = data[i][2] ? data[i][2].trim() : "";
                        let resolvedSubjObj = window.resolveSubject ? window.resolveSubject(subj) : { key: String(subj).toLowerCase(), display: subj };
                        let resolvedSubj = resolvedSubjObj.display;
                        let resolvedKey = resolvedSubjObj.key;
                        let safeID = resolvedSubj.replace(/\s+/g, '');
                        let tKey = 'hw_' + safeID + '_' + chN.replace(/\s+/g, '').substring(0,8);
                        
                        let finalDateStr = uploadRaw;
                        if (!finalDateStr) {
                            finalDateStr = localStorage.getItem(tKey);
                            if (!finalDateStr) {
                                finalDateStr = new Date().toLocaleDateString('en-GB');
                                localStorage.setItem(tKey, finalDateStr);
                            }
                        }
                        
                        const parsedUpload = window.parseTrackerSheetDateTime(finalDateStr, 0, 0, 0);
                        const sortTime = parsedUpload ? parsedUpload.timestamp : 0;
                        const dayStart = parsedUpload ? parsedUpload.dayStart : 0;
                        if (dayStart > 0 && (!subjectLatestUploadMap[resolvedKey] || dayStart > subjectLatestUploadMap[resolvedKey])) {
                            subjectLatestUploadMap[resolvedKey] = dayStart;
                        }

                        if (subjectCell.custom && subjectCell.value) {
                            const customBtnName = subjectCell.value.split(/\r?\n/)[0].trim();
                            if (customBtnName) {
                                const k = String(resolvedSubj || subj).normalize('NFKC').toLowerCase().replace(/[\s_-]/g, '');
                                const prev = subjectBtnLabelMap[k];
                                if (!prev || sortTime > prev.sortTime || (sortTime === prev.sortTime && i > prev.index)) {
                                    subjectBtnLabelMap[k] = { label: customBtnName, sortTime, index: i };
                                }
                            }
                        }
                        
                        if (rawTag && rawTag !== '') {
                            if(!subjectTagsMap[subj]) subjectTagsMap[subj] = [];
                            subjectTagsMap[subj].push({tag: rawTag, sortTime: sortTime, dayStart: dayStart});
                        }
                    }
                }
                window.subjectHomeworkLabelMap = Object.assign(window.subjectHomeworkLabelMap || {}, Object.fromEntries(Object.entries(subjectBtnLabelMap).map(([k, v]) => [k, v.label])));
                document.querySelectorAll('[id^="bento-homework-"] [data-hw-btn-label]').forEach(el => {
                    const btn = el.closest('[id^="bento-homework-"]');
                    const subjSlug = btn ? btn.id.replace(/^bento-homework-/, '').toLowerCase() : '';
                    if (subjSlug && window.subjectHomeworkLabelMap[subjSlug]) el.textContent = window.subjectHomeworkLabelMap[subjSlug];
                });



                // 🚀 NAYA: Seamless Hardware Tag Integration & Built-in LED Socket (Smart Marquee Fix)
                if(!document.getElementById('smart-tag-css')) {
                    document.head.insertAdjacentHTML('beforeend', `<style id="smart-tag-css">
                        .tag-connection-nozzle { position: absolute; top: -5px; left: 50%; transform: translateX(-50%) translateZ(2px); width: 14px; height: 5px; z-index: 60; background: #12121a; border: 1px solid rgba(255,255,255,.35); border-bottom: 0; border-radius: 2px 2px 0 0;  }
                        .tag-floating-capsule { position: absolute; top: -32px; left: 50%; transform: translateX(-50%); width: 88px; height: 22px; perspective: 800px; z-index: 25; pointer-events: none; }
                        /* Bridges the 5px gap to the existing subject hardware bar; leaves the tag nozzle untouched. */
                        .tag-floating-capsule::after { content: ""; position: absolute; top: 100%; left: 50%; transform: translateX(-50%); width: 8px; height: 5px; z-index: 1; pointer-events: none; background: linear-gradient(90deg, #12121a, var(--tag-bridge-color) 50%, #12121a); border-left: 1px solid var(--tag-bridge-color); border-right: 1px solid var(--tag-bridge-color);  }
                        .tag-inner { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; transition: transform 0.7s cubic-bezier(0.34, 1.56, 0.64, 1); }
                        .tag-inner.flip-it { transform: rotateX(180deg); }
                        .tag-face { position: absolute; inset: 0; backface-visibility: hidden; border-radius: 12px; display: flex; align-items: center; justify-content: center;  overflow: hidden; border: 1.5px solid rgba(255,255,255,0.15); background: #0c0c12; }
                        .tag-back { transform: rotateX(180deg); }

                        .tag-scroll-box { width: 100%; height: 100%; position: relative; overflow: hidden; display: flex; align-items: center; }
                        .tag-slide { position: absolute; inset: 0; display: flex; align-items: center; opacity: 0; transform: translateY(5px); transition: all 0.4s ease; padding: 0 8px; }
                        .tag-slide.active { opacity: 1; transform: translateY(0); }
                        .tag-text { font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; color: #fff; white-space: nowrap;  }
                        
                        /* BUG FIX: Default mein animation hata di hai. */
                        .marquee-run { display: inline-block; padding-right: 14px; }
                        
                        /* Sirf tabhi scroll hoga jab slide '.active' (screen par) hogi */
                        .tag-slide.active .marquee-run { animation: tag-marquee 4.5s linear infinite; }
                        
                        @keyframes tag-marquee { 0%, 15% { transform: translateX(0); } 85%, 100% { transform: translateX(calc(-100% + 65px)); } }
                    </style>`);
                }

                Object.keys(subjectTagsMap).forEach(subj => {
                    let tags = subjectTagsMap[subj];
                    tags.sort((a, b) => b.sortTime - a.sortTime);

                    document.querySelectorAll('.subject-node').forEach(node => {
                        const rawMatch = `${node.getAttribute('onclick') || ''} ${node.dataset.subject || ''} ${node.getAttribute('aria-label') || ''}`.toLowerCase();
                        const sheetSubj = String(subj || '').toLowerCase();
                        const resolvedNode = window.resolveSubject ? window.resolveSubject(node.dataset.subject || subj).key : '';
                        const resolvedSheet = window.resolveSubject ? window.resolveSubject(subj).key : '';

                        if ((sheetSubj && rawMatch.includes(sheetSubj)) || (resolvedNode && resolvedSheet && resolvedNode === resolvedSheet)) {
                            if (!node.querySelector('.tag-floating-capsule')) {
                                const pipeTagOffset = 32;
                                node.style.top = pipeTagOffset + 'px';
                                node.style.marginBottom = '20px';
                                node.dataset.pipeTagOffset = String(pipeTagOffset);

                                const resolvedTagSubj = window.resolveSubject ? window.resolveSubject(subj).display : subj;
                                const colorObj = (typeof getSubjectColor === 'function') ? getSubjectColor(resolvedTagSubj) : { text: 'text-purple-400', border: 'border-purple-400', glow: 'rgba(168,85,247,0.6)' };

                                const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);
                                const todayMs = todayMidnight.getTime();
                                const latestDay = subjectLatestUploadMap[resolvedSheet] || Math.max(0, ...tags.map(t => t.dayStart || 0));
                                const ledDiffDays = latestDay > 0 ? Math.round((todayMs - latestDay) / 86400000) : 99;
                                // Today -> Green (#4ade80), Yesterday -> Yellow (#facc15), Older -> Grey (#9ca3af)
                                let masterLedColor = ledDiffDays <= 0 ? '#4ade80' : (ledDiffDays === 1 ? '#facc15' : '#9ca3af');
                                let masterLedGlow = ledDiffDays === 1 ? '0 0 8px #eab308, 0 0 0 1px rgba(161,98,7,0.45)' : `0 0 10px ${masterLedColor}`;

                                let slidesHtml = '';
                                tags.forEach((tData, idx) => {
                                    const isEmoji = /^[\p{Extended_Pictographic}\s]+$/u.test(tData.tag);
                                    const isLong = tData.tag.length > 7;
                                    if (isEmoji) {
                                        slidesHtml += `<div class="tag-slide ${idx === 0 ? 'active' : ''} justify-center"><span class="text-[14px] leading-none  ">${tData.tag}</span></div>`;
                                    } else {
                                        slidesHtml += `<div class="tag-slide ${idx === 0 ? 'active' : ''} ${isLong ? 'justify-start' : 'justify-center'}"><span class="tag-text ${isLong ? 'marquee-run' : ''}">${tData.tag}</span></div>`;
                                    }
                                });

                                const overlayHtml = `
                                <div class="absolute top-[-5px] left-1/2 transform -translate-x-1/2 w-[32px] h-[6px] bg-[#12121a] border-x border-gray-700/80 rounded-[3px] z-10" style="background: linear-gradient(180deg, ${colorObj.glow.replace('0.6','0.78')} 0%, ${colorObj.glow.replace('0.6','0.3')} 42%, #12121a 100%); border: 1px solid ${colorObj.glow.replace('0.6','0.9')}; }, inset 0 1px 0 ${colorObj.glow.replace('0.6','0.95')};"></div>
                                <div class="hw-master-led absolute top-[2.4px] left-1/2 transform -translate-x-1/2 w-[5px] h-[5px] z-30 flex items-center justify-center pointer-events-none"><span class="animate-ping absolute inline-flex h-[12px] w-[12px] rounded-full opacity-80" style="background-color: ${masterLedColor};"></span><span class="hw-master-led-dot relative inline-flex rounded-full h-[5px] w-[5px]" style="background-color: ${masterLedColor}; };"></span></div>
                                <div class="tag-floating-capsule absolute" style="top: -32px; left: 50%; transform: translateX(-50%); width: 88px; height: 22px; perspective: 800px; z-index: 50; pointer-events: none; --tag-bridge-color: ${colorObj.glow.replace('0.6','0.95')};"><div class="tag-connection-nozzle" aria-hidden="true" style="border-color: ${colorObj.glow}; };"></div><div class="tag-inner"><div class="tag-face tag-front"><span class="text-[9px] font-black text-[#00f3ff] uppercase tracking-widest animate-pulse  ">✨ Update</span></div><div class="tag-face tag-back" style="border-color: ${colorObj.glow.replace('0.6','0.6')}; };"><div class="tag-scroll-box">${slidesHtml}</div></div></div></div>`;

                                node.classList.add('has-sheet-tag');
                                node.insertAdjacentHTML('beforeend', overlayHtml);

                                const tagInner = node.querySelector('.tag-inner');
                                setTimeout(() => { if (tagInner) tagInner.classList.add('flip-it'); }, 2500);

                                if (tags.length > 1) {
                                    const slides = node.querySelectorAll('.tag-slide');
                                    let cIdx = 0;
                                    setTimeout(() => {
                                        window.SceneActivity.setVisibleInterval(node, () => {
                                            slides[cIdx].classList.remove('active');
                                            cIdx = (cIdx + 1) % slides.length;
                                            slides[cIdx].classList.add('active');
                                        }, 5500);
                                    }, 2500);
                                }
                            }
                        }
                    });
                });

                // Also apply LED status to any subject node that has active sheet updates even without a Column I floating tag.
                const todayMidnightLed = new Date(); todayMidnightLed.setHours(0, 0, 0, 0);
                const todayLedMs = todayMidnightLed.getTime();
                document.querySelectorAll('.subject-node').forEach(node => {
                    if (node.querySelector('.hw-master-led')) return;
                    const resolvedNodeKey = window.resolveSubject ? window.resolveSubject(node.dataset.subject || '').key : '';
                    const latestDay = resolvedNodeKey ? (subjectLatestUploadMap[resolvedNodeKey] || 0) : 0;
                    if (!latestDay) return;
                    const diffDays = Math.round((todayLedMs - latestDay) / 86400000);
                    const ledColor = diffDays <= 0 ? '#4ade80' : (diffDays === 1 ? '#facc15' : '#9ca3af');
                    const ledGlow = diffDays === 1 ? '0 0 8px #eab308, 0 0 0 1px rgba(161,98,7,0.45)' : `0 0 10px ${ledColor}`;
                    node.insertAdjacentHTML('beforeend', `<div class="hw-master-led absolute top-[2.4px] left-1/2 transform -translate-x-1/2 w-[5px] h-[5px] z-30 flex items-center justify-center pointer-events-none"><span class="animate-ping absolute inline-flex h-[12px] w-[12px] rounded-full opacity-80" style="background-color: ${ledColor};"></span><span class="hw-master-led-dot relative inline-flex rounded-full h-[5px] w-[5px]" style="background-color: ${ledColor}; };"></span></div>`);
                });

                // Execute Engine: Checkpoint syncs avoid running a continuous 60fps layout loop on low-end devices.
                const runSyncFixes = () => {
                    if (typeof drawWings === 'function') drawWings(); 
                };
                requestAnimationFrame(runSyncFixes);
                setTimeout(runSyncFixes, 120);
                setTimeout(runSyncFixes, 420);
                setTimeout(runSyncFixes, 880);
            }).catch(e => console.log("Cheat Code Sync Error:", e));
            // ===================================================================================

            // 3. 🎛️ NAYA: SMART MAIN TIMELINE FILTER ENGINE (CASE 3)
            const timelineContainer = document.getElementById('timeline-container');
            const mountTimelineJumpTop = () => {
                const timelineJumpTop = window.SharedJumpTop?.mount({
                    scroller: timelineContainer,
                    host: document.getElementById('summary-view'),
                    color: '#94a3b8',
                    bottom: 'calc(64px + env(safe-area-inset-bottom))',
                    left: 'auto',
                    right: 'max(12px, env(safe-area-inset-right))',
                    threshold: 24
                });
                window.updateTimelineTopButton = timelineJumpTop?.update;
            };
            if (window.SharedJumpTop) mountTimelineJumpTop();
            else document.addEventListener('DOMContentLoaded', mountTimelineJumpTop, { once: true });
            let lastRodEndY = -1;
            const updateTimelineRod = () => {
                timelineRodFrame = 0;
                const rod = timelineContainer?.querySelector(':scope > .timeline-line');
                if (!rod) return;
                const groups = [...timelineContainer.querySelectorAll(':scope > .delay-date-group')];
                if (!groups.length) {
                    lastRodEndY = 0;
                    rod.style.top = '0px';
                    rod.style.height = '0px';
                    rod.replaceChildren();
                    return;
                }
                const isDayMode = document.documentElement.classList.contains('day-theme-active');
                const rodColors = groups.map((_, index) => `hsl(${Math.round((188 + index * 137.508) % 360)} ${isDayMode ? 76 : 82}% ${isDayMode ? 44 : 65}%)`);
                const lastGroup = groups[groups.length - 1];
                const endY = lastGroup.offsetTop + lastGroup.offsetHeight + 18;
                const markerCenter = groups[0].offsetLeft + 8.5;
                const rodLeft = `${Math.max(0, markerCenter - 4)}px`;
                const rodHeight = `${Math.max(0, endY)}px`;
                lastRodEndY = endY;
                if (rod.style.left !== rodLeft) rod.style.left = rodLeft;
                if (rod.style.top !== '0px') rod.style.top = '0px';
                if (rod.style.height !== rodHeight) rod.style.height = rodHeight;
                groups.forEach((group, index) => {
                    if (timelineRodObserver) timelineRodObserver.observe(group);
                    const groupTop = group.offsetTop;
                    const groupBottom = groupTop + group.offsetHeight;
                    const previous = groups[index - 1];
                    const next = groups[index + 1];
                    const segmentTop = previous
                        ? Math.round((previous.offsetTop + previous.offsetHeight + groupTop) / 2)
                        : groupTop + 19;
                    const segmentBottom = next
                        ? Math.round((groupBottom + next.offsetTop) / 2)
                        : endY;
                    const segmentClass = `timeline-date-segment${index === groups.length - 1 ? ' is-ending' : ''}`;
                    const segment = rod.children[index] || document.createElement('span');
                    const segmentTopStyle = `${segmentTop}px`;
                    const segmentHeightStyle = `${Math.max(1, segmentBottom - segmentTop)}px`;
                    if (segment.className !== segmentClass) segment.className = segmentClass;
                    if (segment.style.top !== segmentTopStyle) segment.style.top = segmentTopStyle;
                    if (segment.style.height !== segmentHeightStyle) segment.style.height = segmentHeightStyle;
                    if (segment.style.getPropertyValue('--segment-color') !== rodColors[index]) segment.style.setProperty('--segment-color', rodColors[index]);
                    if (segment.parentElement !== rod) rod.appendChild(segment);
                    if (group.style.getPropertyValue('--delay-rod-color') !== rodColors[index]) group.style.setProperty('--delay-rod-color', rodColors[index]);
                });
                while (rod.children.length > groups.length) rod.lastElementChild.remove();
            };
            const scheduleTimelineRod = () => {
                if (timelineRodFrame) return;
                timelineRodFrame = requestAnimationFrame(updateTimelineRod);
            };
            window.updateMainTimelineRod = updateTimelineRod;
            window.addEventListener('resize', scheduleTimelineRod, { passive:true });
            if (timelineContainer) {
                timelineContainer.addEventListener('contentvisibilityautostatechange', scheduleTimelineRod, { passive:true });
                timelineContainer.addEventListener('scroll', () => {
                    const last = timelineContainer.querySelector(':scope > .delay-date-group:last-of-type');
                    if (last && (last.offsetTop + last.offsetHeight + 18) !== lastRodEndY) scheduleTimelineRod();
                }, { passive:true });
            }
            if (window.ResizeObserver && timelineContainer) {
                timelineRodObserver = new ResizeObserver(scheduleTimelineRod);
                timelineRodObserver.observe(timelineContainer);
            }
            
            window.mainFilterState = { sort: 'newest', month: 'all', subject: 'all', chapter: 'all', absence: 'all' };

            // Fill Dropdowns Automatically based on data
            let mAllMonths = [...new Set(delayData.map(d => new Date(d.date).toLocaleString('en-US', { month: 'short', year: 'numeric' })))];
            let mAllSubjects = [...new Set(delayData.map(d => d.subject))];
            
            let domMonth = document.getElementById('main-filter-month');
            let domSubj = document.getElementById('main-filter-subject');
            let domChap = document.getElementById('main-filter-chapter');
            let domSort = document.getElementById('main-filter-sort');
            let domAbsence = document.getElementById('main-filter-absence');

            if(domMonth) domMonth.innerHTML = `<option value="all">All Months</option>` + mAllMonths.map(m => `<option value="${m}">${m}</option>`).join('');
            if(domSubj) domSubj.innerHTML = `<option value="all">All Subjects</option>` + mAllSubjects.map(s => `<option value="${s}">${s}</option>`).join('');

            // Chapter Dropdown Sirf tab khulega jab koi specific subject select ho
            window.updateMainChapterDropdown = function() {
                if(!domChap) return;
                window.mainFilterState.chapter = 'all'; // reset
                if(window.mainFilterState.subject === 'all') {
                    domChap.innerHTML = `<option value="all">All Chapters</option>`;
                    domChap.disabled = true;
                    domChap.classList.add('opacity-50');
                } else {
                    let chaps = [...new Set(delayData.filter(d => d.subject === window.mainFilterState.subject).map(d => d.targetChapter || 'Unknown'))];
                    domChap.innerHTML = `<option value="all">All Chapters</option>` + chaps.map(c => {
                        let cName = c.replace(/^Ch(?:apter)?\s*/i, 'CH ');
                        let topicTags = window.getChapterTopicTags(window.mainFilterState.subject, c).join(', ');
                        return `<option value="${c}">${cName.length > 20 ? cName.substring(0,20)+'...' : cName}${topicTags ? ` · ${topicTags}` : ''}</option>`;
                    }).join('');
                    domChap.disabled = false;
                    domChap.classList.remove('opacity-50');
                }
            };
            window.updateMainChapterDropdown();

            window.resetMainDelayFilters = function() {
                window.mainFilterState = { sort: 'newest', month: 'all', subject: 'all', chapter: 'all', absence: 'all' };
                if (domSort) domSort.value = 'newest';
                if (domMonth) domMonth.value = 'all';
                if (domSubj) domSubj.value = 'all';
                if (domAbsence) domAbsence.value = 'all';
                window.updateMainChapterDropdown();
                if (domChap) domChap.value = 'all';
                window.renderMainTimeline();
            };

            window.renderMainTimeline = function() {
                let filteredData = [...delayData];
                
                // 1. Month Filter
                if (window.mainFilterState.month !== 'all') {
                    filteredData = filteredData.filter(d => new Date(d.date).toLocaleString('en-US', { month: 'short', year: 'numeric' }) === window.mainFilterState.month);
                }
                // 2. Subject Filter
                if (window.mainFilterState.subject !== 'all') {
                    filteredData = filteredData.filter(d => d.subject === window.mainFilterState.subject);
                }
                // 3. Chapter Filter
                if (window.mainFilterState.chapter !== 'all') {
                    filteredData = filteredData.filter(d => (d.targetChapter || 'Unknown') === window.mainFilterState.chapter);
                }
                if (window.mainFilterState.absence !== 'all') {
                    const wantsAbsent = window.mainFilterState.absence === 'with';
                    filteredData = filteredData.filter(d => window.getDelayHistoryState(d).isAbsent === wantsAbsent);
                }

                // 4. Sorting Filter
                if (window.mainFilterState.sort === 'oldest') {
                    filteredData.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                } else {
                    filteredData.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                }

                // Dynamic Regrouping after Filter
                let localGrouped = {};
                filteredData.forEach(entry => {
                    if (!localGrouped[entry.date]) localGrouped[entry.date] = { day: entry.day, entries: [] };
                    localGrouped[entry.date].entries.push(entry);
                });

                timelineContainer.innerHTML = '';

                let keys = Object.keys(localGrouped);
                if (keys.length === 0) {
                    timelineContainer.innerHTML += `<div class="text-center text-gray-500 font-bold uppercase tracking-widest text-[11px] mt-10 bg-black/40 py-6 rounded-xl border border-gray-800  ">No delays match your filters</div>`;
                    return;
                }

                timelineContainer.innerHTML = '<div class="timeline-line" aria-hidden="true"></div>';
                const timelineFragment = document.createDocumentFragment();
                keys.forEach(dateKey => {
                    const dayData = localGrouped[dateKey];
                    const isMulti = dayData.entries.length > 1;
                    
                    const dateBlock = document.createElement('div');
                    const isTodayHistoryDate = window.isTrackerDateToday(dateKey);
                    dateBlock.className = 'delay-date-group' + (isTodayHistoryDate ? ' today-delay-history-group' : '');

                    const headerHtml = `
                        <header class="delay-date-heading ${isTodayHistoryDate ? 'today-delay-history-date' : ''}">
                            <i class="fa-solid fa-calendar-day text-[15px]" aria-hidden="true"></i>
                            <span class="delay-date-value">${dateKey}</span>
                            ${dayData.day ? `<span class="delay-date-weekday">${dayData.day}</span>` : ''}
                            ${isTodayHistoryDate ? '<span class="delay-date-count-label">Today</span>' : ''}
                        </header>
                    `;

                    const dateBoxClass = isMulti ? 'delay-date-record-box delay-date-record-box--multi' : 'delay-date-record-box';
                    const dateGroupLabel = isMulti ? `<div class="delay-date-group-label">Same date · ${dayData.entries.length} delays</div>` : '';
                    let cardsHtml = `<section class="${dateBoxClass}" aria-label="${dayData.entries.length} delay records on ${dateKey}">${dateGroupLabel}<div class="flex flex-col gap-1.5">`;
                    
                    dayData.entries.forEach(entry => {
                        cardsHtml += window.renderDelayHistoryCard(entry, { dateKey });
                    });
                    
                    cardsHtml += `</div></section>`;
                    dateBlock.innerHTML = headerHtml + cardsHtml;
                    timelineFragment.appendChild(dateBlock);
                });
                timelineContainer.appendChild(timelineFragment);
                if (timelineRodObserver) {
                    timelineRodObserver.disconnect();
                    timelineRodObserver.observe(timelineContainer);
                    timelineContainer.querySelectorAll(':scope > .delay-date-group').forEach(group => timelineRodObserver.observe(group));
                }
                updateTimelineTopButton();
                requestAnimationFrame(() => requestAnimationFrame(updateTimelineRod));

            };

            // First time UI load
            window.renderMainTimeline();

            // 4. Initialize Wings drawing
            // FIX: Animation (0.8s) puri hone ke baad (850ms par) lines draw hongi taaki positions 100% perfect aayein
            setTimeout(() => {
                drawWings();
            }, 850); 
            
            // FIX: Mobile pe scroll karte time address bar hide/show hone se lines toot ti thi. 
            // Ab hum sirf phone ko landscape/portrait ghumane (rotate) par hi lines redraw karenge.
            window.addEventListener('orientationchange', () => {
                setTimeout(drawWings, 300);
            });

            // ================= DIRECT SUMMARY / CALENDAR SCREEN TABS =================
            const moduleShortcuts = document.getElementById('module-shortcuts');
            const summaryView = document.getElementById('summary-view');
            const calendarView = document.getElementById('calendar-view');
            const appNavInputs = [...moduleShortcuts.querySelectorAll('input[data-app-screen]')];
            const appNavButtons = [...moduleShortcuts.querySelectorAll('label[data-app-screen]')];
            const setAppScreen = screen => {
                const allowed = ['home', 'delays', 'summary', 'calendar'];
                const active = allowed.includes(screen) ? screen : 'home';
                window.closeAllScreenPopups?.();
                document.body.classList.remove('app-screen-home', 'app-screen-delays', 'app-screen-summary', 'app-screen-calendar');
                document.documentElement.classList.remove('app-screen-home', 'app-screen-delays', 'app-screen-summary', 'app-screen-calendar');
                document.body.classList.add('app-screen-' + active);
                document.documentElement.classList.add('app-screen-' + active);
                summaryView.classList.toggle('hidden', active !== 'summary');
                summaryView.setAttribute('aria-hidden', String(active !== 'summary'));
                calendarView.classList.toggle('hidden', active !== 'calendar');
                calendarView.setAttribute('aria-hidden', String(active !== 'calendar'));
                const activeNavInput = appNavInputs.find(input => input.dataset.appScreen === active);
                if (activeNavInput) activeNavInput.checked = true;
                appNavButtons.forEach(button => {
                    if (button.dataset.appScreen === active) button.setAttribute('aria-current', 'page');
                    else button.removeAttribute('aria-current');
                });
                moduleShortcuts.classList.remove('opacity-0', 'pointer-events-none');
                window.SceneActivity?.scheduleRefresh();
                if (active === 'home') {
                    requestAnimationFrame(() => {
                        window.scrollTo({ top: 0, behavior: 'auto' });
                        document.getElementById('left-pane')?.scrollTo({ top: 0, behavior: 'auto' });
                        requestAnimationFrame(() => requestAnimationFrame(drawWings));
                    });
                } else if (active === 'delays') {
                    requestAnimationFrame(() => {
                        document.getElementById('timeline-container')?.scrollTo({ top: 0, behavior: 'auto' });
                        window.updateMainTimelineRod?.();
                        requestAnimationFrame(() => window.updateMainTimelineRod?.());
                    });
                } else if (active === 'calendar') {
                    requestAnimationFrame(() => { calendarView.scrollTop = 0; });
                }
            };
            appNavInputs.forEach(input => input.addEventListener('change', () => {
                if (input.checked) setAppScreen(input.dataset.appScreen);
            }));
            appNavButtons.forEach(label => label.addEventListener('click', event => {
                event.preventDefault();
                const screen = label.dataset.appScreen;
                const input = document.getElementById(label.htmlFor);
                if (input) input.checked = true;
                setAppScreen(screen);
            }));
            moduleShortcuts.dataset.navigationBound = 'true';
            window.setIndexAppScreen = setAppScreen;
            setAppScreen('home');
            // ================= DIRECT SHORTCUTS END =================

           // ================= NAYA STEP 4 & 5: TABS + CALENDAR ENGINE (WITH TIME MACHINE) =================
            const yearBtns = document.querySelectorAll('.year-btn');
            const monthTabsContainer = document.getElementById('month-tabs');
            const calendarGrid = document.getElementById('calendar-grid'); 
            
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const fullMonthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
            
            // SYSTEM SE AAJ KI DATE NIKALNA (Current Date Engine)
            const currentDate = new Date();
            const currentYear = currentDate.getFullYear();
            const currentMonth = currentDate.getMonth(); 
            const currentDay = currentDate.getDate();

            // Default selection set to Today
            let selectedYear = currentYear;
            let selectedMonth = currentMonth;

            // Some mobile browsers fail to synthesize click reliably for small calendar tiles.
            // Match taps by screen coordinates so the calendar remains usable in portrait mode.
            let calendarTouchStart = null;
            let lastCalendarTouchOpenAt = 0;
            const findCalendarDateAtPoint = (clientX, clientY) => {
                const dateCells = calendarGrid.querySelectorAll('[data-calendar-date]');
                for (const cell of dateCells) {
                    const rect = cell.getBoundingClientRect();
                    if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) return cell;
                }
                return null;
            };
            const canOpenCalendarDate = () => {
                if (!document.body.classList.contains('app-screen-calendar') || window.SceneActivity?.hasActiveOverlay?.()) return false;
                if (calendarView.classList.contains('hidden') || calendarView.classList.contains('pointer-events-none')) return false;
                const openIds = ['date-detail-popup', 'popup-overlay', 'gdocs-modal', 'download-modal', 'pdf-native-modal'];
                if (openIds.some(id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); })) return false;
                return !document.querySelector('#subject-overview-popup, #chapter-info-popup, #history-menu-popup, #student-events-modal, #student-history-modal, #summary-read-modal, #tracker-homework-notice, #name-prompt-modal, #hw-yt-variant-picker, #homework-youtube-player-modal, #hw-media-fullview');
            };
            document.addEventListener('touchstart', event => {
                if (event.touches.length !== 1 || !canOpenCalendarDate()) { calendarTouchStart = null; return; }
                const targetEl = event.target instanceof Element ? event.target : null;
                if (!targetEl || !calendarGrid.contains(targetEl) || window.SceneActivity?.isBlockedTarget?.(targetEl)) { calendarTouchStart = null; return; }
                const touch = event.touches[0];
                const cell = targetEl.closest('[data-calendar-date]') || findCalendarDateAtPoint(touch.clientX, touch.clientY);
                calendarTouchStart = cell ? { cell, x: touch.clientX, y: touch.clientY, time: Date.now() } : null;
            }, { capture: true, passive: true });
            document.addEventListener('touchend', event => {
                if (!calendarTouchStart || event.changedTouches.length !== 1 || !canOpenCalendarDate()) { calendarTouchStart = null; return; }
                const touch = event.changedTouches[0];
                const moved = Math.hypot(touch.clientX - calendarTouchStart.x, touch.clientY - calendarTouchStart.y);
                const elapsed = Date.now() - calendarTouchStart.time;
                const cell = findCalendarDateAtPoint(touch.clientX, touch.clientY);
                const startCell = calendarTouchStart.cell;
                calendarTouchStart = null;
                if (cell !== startCell || moved > 18 || elapsed > 650) return;

                // Prevent mobile ghost-click from firing onto the newly opened #date-detail-popup underneath the finger.
                if (event.cancelable) event.preventDefault();
                lastCalendarTouchOpenAt = Date.now();
                window.showDateDetail(cell.dataset.calendarDate, cell.calendarDelayData, cell.calendarSyllabusData);
            }, { capture: true, passive: false });
            document.addEventListener('touchcancel', () => { calendarTouchStart = null; }, { capture: true, passive: true });

            // Saal (Year) buttons ko check karna (Future saal hide karna)
            yearBtns.forEach(btn => {
                const btnYear = parseInt(btn.getAttribute('data-year'));
                if (btnYear > currentYear) {
                    btn.style.display = 'none'; // Future saal ko hide kardo
                }
            });

            // ======= CALENDAR DATES BANANE WALA ENGINE =======
            function renderDates(year, month) {
                calendarGrid.innerHTML = '';
// NAYA: Week Days Header Highlighting (Sun, Mon, Tue...)
                const daysContainer = calendarGrid.previousElementSibling; 
                const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                const isCurrentMonthView = (year === currentYear && month === currentMonth);
                const todayDayIndex = currentDate.getDay(); 
                
                let todayFormattedStr = `${currentDate.getDate()} ${fullMonthNames[currentMonth]} ${currentYear}`;
                let todayGroup = window.getTrackerDateRecord(groupedByDate, todayFormattedStr);
                let todayHasDelay = Boolean(todayGroup && todayGroup.entries && todayGroup.entries.length > 0);

                let headerHTML = '';
                dayNames.forEach((d, idx) => {
                    if (isCurrentMonthView && idx === todayDayIndex) {
                        // NAYA: Square Box highlighting (Delay = Orange, Normal = White)
                        if (todayHasDelay) {
                            headerHTML += `<div class="bg-[#ff6b00]/20 border border-[#ff6b00]/80 text-[#ff6b00] font-black   animate-pulse scale-105 transition-transform rounded flex items-center justify-center py-0.5">${d}</div>`;
                        } else {
                            headerHTML += `<div class="bg-white/15 border border-white/60 text-white font-black   scale-105 transition-transform rounded flex items-center justify-center py-0.5">${d}</div>`;
                        }
                    } else {
                        headerHTML += `<div class="flex items-center justify-center py-0.5">${d}</div>`;
                    }
                });
                daysContainer.innerHTML = headerHTML;

                const firstDay = new Date(year, month, 1).getDay();
                const daysInMonth = new Date(year, month + 1, 0).getDate();

                for (let i = 0; i < firstDay; i++) {
                    const emptyDiv = document.createElement('div');
                    calendarGrid.appendChild(emptyDiv);
                }

                for (let day = 1; day <= daysInMonth; day++) {
                    const dateDiv = document.createElement('div');
                    // FIX: Compact Premium 3D Tiles (Height slightly increased to h-9 for bigger tags)
                    dateDiv.className = 'w-full h-9 sm:h-11 flex items-center justify-center rounded-lg text-xs border border-gray-700/30 bg-gray-800/20   relative overflow-hidden touch-manipulation';
                    
                    if (year === 2026 && month === 8 && day < 21) {
                        dateDiv.innerText = '';
                        calendarGrid.appendChild(dateDiv);
                        continue; 
                    }

                   // ====== NAYA VISUAL TAGS LOGIC (HIGH-VISIBILITY + 4.5s PAIR-FLIP ENGINE) ======
                    if (!document.getElementById('cal-pair-flip-css')) {
                        document.head.insertAdjacentHTML('beforeend', `
                        <style id="cal-pair-flip-css">
                            .cal-flip-stage { position: relative; width: 100%; height: 15.5px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                            .cal-flip-slide { position: absolute; top: 0; left: 0; width: 100%; height: 15.5px; display: flex; flex-direction: row; flex-wrap: nowrap; align-items: center; justify-content: center; gap: 1.5px; padding: 0 1px; box-sizing: border-box; transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.35s ease; }
                            .cal-flip-slide.slide-active { opacity: 1; transform: translateY(0px) scaleY(1); }
                            .cal-flip-slide.slide-hidden { opacity: 0; transform: translateY(7px) scaleY(0.1); pointer-events: none; }
                            .cal-tag-pill { display: inline-flex; align-items: center; justify-content: center; height: 11px; padding: 0 2px; font-size: 5.8px; font-weight: 900; border-radius: 2px; text-transform: uppercase; line-height: 1; letter-spacing: -0.25px; white-space: nowrap; vertical-align: middle; box-sizing: border-box; margin: 0; flex-shrink: 1; min-width: 0; }
                            .cal-tag-pill.single-tag { font-size: 6.5px; padding: 0 3.5px; letter-spacing: 0px; height: 11.5px; }
                        </style>`);
                    }
                    if (!window.calPairFlipTimer) {
                        window.calPairFlipTimer = window.SceneActivity.setVisibleInterval(calendarView, () => {
                            document.querySelectorAll('.cal-flip-stage').forEach(stage => {
                                const slides = stage.querySelectorAll('.cal-flip-slide');
                                if (slides.length <= 1) return;
                                let currentIdx = parseInt(stage.getAttribute('data-idx') || '0');
                                let nextIdx = (currentIdx + 1) % slides.length;
                                slides.forEach((s, idx) => {
                                    if (idx === nextIdx) {
                                        s.classList.remove('slide-hidden');
                                        s.classList.add('slide-active');
                                    } else {
                                        s.classList.remove('slide-active');
                                        s.classList.add('slide-hidden');
                                    }
                                });
                                stage.setAttribute('data-idx', nextIdx);
                            });
                        }, 4500);
                    }

                    const formattedDate = `${day} ${fullMonthNames[month]} ${year}`;
                    const hasDelay = window.getTrackerDateRecord(groupedByDate, formattedDate);
                    const hasSyllabus = window.getTrackerDateRecord(groupedSyllabus, formattedDate);
                    
                    // Date ka number niche fix
                    let dateInnerHtml = `<span class="absolute bottom-[2px] z-10 text-[11px] sm:text-[13px] font-bold leading-none">${day}</span>`;
                    
                    let barHtml = `<div class="absolute top-0 left-0 w-full bg-black/75 h-[15.5px] rounded-t-lg border-b border-gray-700/60 flex flex-nowrap justify-center items-center gap-[1.5px] px-[1px] z-20 pointer-events-none overflow-hidden">`;
                    
                    const rawDayTags = window.getTrackerDateRecord(tagMap, formattedDate) || [];
                    // Filter tags based on classHeld switch ('off' / 'on' / 'math, sst')
                    const allowedDayTags = rawDayTags.filter(tag => window.isSubjectAllowedOnDelayDate(formattedDate, tag.subject || tag.shortSub));

                    // NAYA LOGIC: Check for completely absent day
                    let isCompletelyAbsent = false;
                    if (hasDelay) {
                        isCompletelyAbsent = hasDelay.entries.every(e => {
                            let ch = e.classHeld !== undefined ? String(e.classHeld).trim().toLowerCase() : 'off';
                            return ch === 'off' || ch === 'no' || ch === 'false' || ch === '';
                        });
                    }

                    if (isCompletelyAbsent) {
                        // ABSENT RED TAG
                        barHtml += `<span class="cal-tag-pill single-tag bg-red-500/10 text-red-500 border border-red-500/40  " style="letter-spacing: 0.5px;">ABSENT</span>`;
                    } else if (allowedDayTags.length > 0) {
                        let uniqueTags = new Set();
                        let finalTagsData = [];
                        
                        // Newest to Oldest order (Reverse array so newest added/updated comes first)
                        allowedDayTags.slice().reverse().forEach(tag => {
                            let shortLabel = window.resolveSubject(tag.shortSub || tag.subject).shortTag;
                            let tagIdentifier = shortLabel + '|' + tag.tagType;
                            if (!uniqueTags.has(tagIdentifier)) {
                                uniqueTags.add(tagIdentifier);
                                
                                let tagStyle = "";
                                if (tag.tagType === 'Started') {
                                    tagStyle = "bg-[#00f3ff] text-black border border-[#0284c7]  "; 
                                } else if (tag.tagType === 'Finished') {
                                    tagStyle = "bg-[#4ade80] text-black border border-[#16a34a]  "; 
                                } else if (tag.tagType === 'Ongoing') {
                                    tagStyle = "bg-[#facc15] text-black border border-[#ca8a04]   animate-pulse"; 
                                }
                                
                                finalTagsData.push({ label: shortLabel, style: tagStyle });
                            }
                        });

                        const buildPill = (tObj, isSingle) => `<span class="cal-tag-pill ${isSingle ? 'single-tag' : ''} ${tObj.style}">${tObj.label}</span>`;

                        // 1 ya 2 tags hain toh normal static dikhao
                        if (finalTagsData.length === 1) {
                            barHtml += buildPill(finalTagsData[0], true);
                        } else if (finalTagsData.length === 2) {
                            barHtml += buildPill(finalTagsData[0], false) + buildPill(finalTagsData[1], false);
                        } 
                        // 2 se zyada tags (3, 4, 5...) hain toh 2-2 ke pairs me flip + last single center aligned
                        else {
                            let chunks = [];
                            for (let c = 0; c < finalTagsData.length; c += 2) {
                                chunks.push(finalTagsData.slice(c, c + 2));
                            }
                            barHtml += `<div class="cal-flip-stage" data-idx="0">`;
                            chunks.forEach((chunk, cIdx) => {
                                let stateClass = cIdx === 0 ? 'slide-active' : 'slide-hidden';
                                let isSingleInChunk = (chunk.length === 1);
                                let pillsHtml = chunk.map(tObj => buildPill(tObj, isSingleInChunk)).join('');
                                barHtml += `<div class="cal-flip-slide ${stateClass}">${pillsHtml}</div>`;
                            });
                            barHtml += `</div>`;
                        }
                    }
                    barHtml += `</div>`;
                    dateInnerHtml += barHtml;
                    
                    dateDiv.innerHTML = dateInnerHtml;

                    const isFuture = (year > currentYear) || (year === currentYear && month > currentMonth) || (year === currentYear && month === currentMonth && day > currentDay);
                    const isToday = (year === currentYear && month === currentMonth && day === currentDay);

                    if (isFuture && !hasDelay) dateDiv.classList.add('future-date');
                    if (isToday) dateDiv.classList.add('today-date');

                    if (hasDelay || hasSyllabus) {
                        if (isToday && hasDelay) {
                            dateDiv.classList.remove('today-date'); 
                            dateDiv.classList.add('today-delayed');
                        } else if (hasDelay) {
                            if (isToday) dateDiv.classList.remove('today-date');
                            dateDiv.classList.add('delayed-date');
                        } else if (hasSyllabus && !isToday && !hasDelay) {
                            dateDiv.classList.add('border-gray-600/40', 'bg-gray-800/60');
                        }
                        
                        // Universal Click Event
                        if (!isFuture || hasDelay) {
                            dateDiv.style.cursor = 'pointer';
                            dateDiv.dataset.calendarDate = formattedDate;
                            dateDiv.dataset.hasDelay = String(Boolean(hasDelay));
                            dateDiv.dataset.hasSyllabus = String(Boolean(hasSyllabus));
                            dateDiv.calendarDelayData = hasDelay;
                            dateDiv.calendarSyllabusData = hasSyllabus;
                            dateDiv.setAttribute('role', 'button');
                            dateDiv.setAttribute('tabindex', '0');
                            dateDiv.setAttribute('aria-label', `Open details for ${formattedDate}`);
                            dateDiv.addEventListener('click', (event) => {
                                if (Date.now() - lastCalendarTouchOpenAt < 900) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    return;
                                }
                                showDateDetail(formattedDate, hasDelay, hasSyllabus);
                            });
                            dateDiv.addEventListener('keydown', event => {
                                if (event.key !== 'Enter' && event.key !== ' ') return;
                                event.preventDefault();
                                showDateDetail(formattedDate, hasDelay, hasSyllabus);
                            });
                        }
                    } else if (!isFuture && !isToday) {
                        dateDiv.classList.add('text-gray-300');
                    }

                    calendarGrid.appendChild(dateDiv);
                    // ===============================================
                }
            }
            // =================================================
function renderMonths(year) {
                monthTabsContainer.innerHTML = ''; 
                let availableMonths = [];
                
                if (year === 2026) {
                    availableMonths = [8, 9, 10, 11]; 
                } else if (year === 2027) {
                    availableMonths = [0, 1, 2, 3]; 
                }
                
                availableMonths = availableMonths.filter(m => {
                    if (year < currentYear) return true;
                    if (year === currentYear && m <= currentMonth) return true;
                    return false;
                });
                
                if (availableMonths.length > 0 && !availableMonths.includes(selectedMonth)) {
                    selectedMonth = availableMonths[availableMonths.length - 1]; 
                }

                // NAYA: WhatsApp Style Notification Badge Calculator (Direct Array se)
                let monthlyDelays = {};
                if(typeof delayData !== 'undefined') {
                    delayData.forEach(entry => {
                        let dObj = new Date(entry.date);
                        if(dObj.getFullYear() === year) {
                            let m = dObj.getMonth();
                            monthlyDelays[m] = (monthlyDelays[m] || 0) + entry.days;
                        }
                    });
                }

                availableMonths.forEach(monthIndex => {
                    const isSelected = (monthIndex === selectedMonth);
                    const btnHtml = document.createElement('button');
                    
                   // NAYA: Buttons ke beech mein gap badhane ke liye 'mx-1.5' add kiya hai
                    let baseClasses = isSelected 
                        ? 'relative px-3 py-1 mx-1.5 rounded-full text-[10px] font-extrabold bg-brand-primary text-brand-dark   scale-105 transition-all duration-300'
                        : 'relative px-3 py-1 mx-1.5 rounded-full text-[10px] font-medium border border-gray-700/50 text-gray-400 bg-gray-800/40   transition-all duration-300';
                    
                    btnHtml.className = baseClasses;
                    
                    // NAYA: Badge ko thoda compact (16px) aur andar (-right-1) shift kiya
                    let badgeHtml = '';
                    if(monthlyDelays[monthIndex] > 0) {
                        badgeHtml = `<span class="absolute -top-1.5 -right-1 bg-white text-red-600 text-[8.5px] font-black min-w-[16px] h-[16px] flex items-center justify-center rounded-md   border border-red-500 z-10 px-0.5 leading-none">${monthlyDelays[monthIndex]}</span>`;
                    }
                    
                    btnHtml.innerHTML = `${monthNames[monthIndex]}${badgeHtml}`;
                    
                    btnHtml.addEventListener('click', () => {
                        selectedMonth = monthIndex;
                        renderMonths(year); 
                    });
                    
                    monthTabsContainer.appendChild(btnHtml);
                });

                renderDates(year, selectedMonth);
            }

            yearBtns.forEach(btn => {
                btn.addEventListener('click', (e) => {
                    selectedYear = parseInt(e.target.getAttribute('data-year'));
                    
                    // FIX: Premium UI for Year Tabs (Segmented Control style)
                    yearBtns.forEach(b => {
                        b.className = 'year-btn px-6 py-1.5 rounded-full text-gray-500 font-medium  transition-all text-sm tracking-wide';
                    });
                    e.target.className = 'year-btn active-year px-6 py-1.5 rounded-full text-brand-primary font-bold bg-gray-800   transition-all text-sm tracking-wide';
                    
                    if (selectedYear < currentYear) {
                        selectedMonth = selectedYear === 2026 ? 8 : 0; 
                    } else {
                        selectedMonth = currentMonth;
                    }
                    
                    renderMonths(selectedYear); 
                });
            });

            // Start karo default saal se (Initial Load Styles)
            yearBtns.forEach(b => {
                const bYear = parseInt(b.getAttribute('data-year'));
                if(bYear === selectedYear) {
                    b.className = 'year-btn active-year px-6 py-1.5 rounded-full text-brand-primary font-bold bg-gray-800   transition-all text-sm tracking-wide';
                } else {
                    b.className = 'year-btn px-6 py-1.5 rounded-full text-gray-500 font-medium  transition-all text-sm tracking-wide';
                }
            });
            
            renderMonths(selectedYear);
            // ================= NAYA STEP 4 & 5: TABS + CALENDAR ENGINE (END) =================

            // ================= NAYA STEP 6: POP-UP DETAIL VIEWER START =================
            const popupBox = document.getElementById('date-detail-popup');
            const popupTitle = document.getElementById('popup-date-title');
            const popupContent = document.getElementById('popup-content');
            const closePopupBtn = document.getElementById('close-popup');
            // NAYA: UNIVERSAL ZOOM LOGIC (Scales Text + UI Together Intelligently)
            const btnTextPlus = document.getElementById('btn-text-plus');
            const btnTextMinus = document.getElementById('btn-text-minus');
            const btnTextReset = document.getElementById('btn-text-reset');
            
            // Inject dynamic zoom style for the entire popup content
            if(!document.getElementById('dynamic-zoom-style')) {
                document.head.insertAdjacentHTML('beforeend', `
                <style id="dynamic-zoom-style">
                    #popup-content {
                        zoom: var(--dynamic-zoom-level, 1);
                    }
                    .font-control-limit { opacity:.34 !important; filter:saturate(.58); }
                    @keyframes btn-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
                </style>`);
            }

            let currentZoom = 1.0; // Default 100% Size
            const minZoom = 0.7;   // Minimum 70%
            const maxZoom = 1.5;   // Maximum 150%

            window.updateFontUI = function(isShakingBtn = null) {
                // Apply Zoom globally to the whole popup content
                popupContent.style.setProperty('--dynamic-zoom-level', currentZoom);

                const atMin = currentZoom <= minZoom + 0.001, atMax = currentZoom >= maxZoom - 0.001, atDefault = Math.abs(currentZoom - 1.0) < 0.001;
                btnTextMinus.classList.toggle('font-control-limit', atMin);
                btnTextPlus.classList.toggle('font-control-limit', atMax);
                btnTextReset.classList.toggle('font-control-limit', atDefault);
                btnTextMinus.setAttribute('aria-disabled', String(atMin));
                btnTextPlus.setAttribute('aria-disabled', String(atMax));
                btnTextReset.setAttribute('aria-disabled', String(atDefault));
                if ((isShakingBtn === 'minus' && atMin) || (isShakingBtn === 'plus' && atMax)) {
                    const target = isShakingBtn === 'minus' ? btnTextMinus : btnTextPlus;
                    target.style.animation = 'btn-shake 0.3s ease-in-out';
                    setTimeout(() => target.style.animation = '', 300);
                }
            };
            
            // Initial UI Setup
            window.updateFontUI();
            const popupJumpTop = window.SharedJumpTop?.mount({
                scroller: popupContent,
                host: popupBox,
                color: '#00f3ff',
                bottom: () => {
                    if (!popupBox || popupBox.classList.contains('hidden')) return '';
                    return Math.max(76, Math.round(window.innerHeight - popupBox.getBoundingClientRect().bottom + 12));
                },
                right: () => {
                    if (!popupBox || popupBox.classList.contains('hidden')) return '';
                    return Math.max(12, Math.round(window.innerWidth - popupBox.getBoundingClientRect().right + 12));
                },
                threshold: 24,
                label: 'Back to top of date details'
            });

            const changePopupZoom = direction => {
                const next = Math.max(minZoom, Math.min(maxZoom, Math.round((currentZoom + direction * 0.1) * 100) / 100));
                if (Math.abs(next - currentZoom) < 0.001) { window.updateFontUI(direction < 0 ? 'minus' : 'plus'); return false; }
                currentZoom = next; window.updateFontUI(); window.SharedJumpTop?.schedule?.(); return true;
            };
            window.bindPressHoldControl(btnTextPlus, () => changePopupZoom(1));
            window.bindPressHoldControl(btnTextMinus, () => changePopupZoom(-1));
            btnTextReset.addEventListener('click', () => {
                if (Math.abs(currentZoom - 1.0) < 0.001) return;
                currentZoom = 1.0; window.updateFontUI(); window.SharedJumpTop?.schedule?.();
            });
            window.closeChapterInfoPopup = function() {
                window.chapterInfoDelayRecords = null;
                document.getElementById('chapter-info-popup')?.remove();
                window.SceneActivity?.refresh?.();
            };
            window.toggleChapterInfoDelays = function(button) {
                const list = button?.nextElementSibling;
                if (!list) return;
                if (!list.classList.contains('hidden')) {
                    list.dataset.savedScrollTop = String(list.scrollTop || 0);
                }
                const isHidden = list.classList.toggle('hidden');
                if (!isHidden && list.dataset.rendered !== 'true') {
                    const records = Array.isArray(window.chapterInfoDelayRecords) ? window.chapterInfoDelayRecords : [];
                    list.innerHTML = records.map(record => {
                        const displayDate = [record.formattedDay || '', String(record.date || '').replace(/ 202[0-9]/, '')].filter(Boolean).join(', ');
                        return window.renderDelayHistoryCard(record, {
                            dateKey: record.date,
                            dateLabel: displayDate,
                            showChapterBar: false
                        });
                    }).join('');
                    list.dataset.rendered = 'true';
                }
                if (!isHidden && Number(list.dataset.savedScrollTop) > 0 && list.scrollTop === 0) {
                    list.scrollTop = Number(list.dataset.savedScrollTop);
                }
                button.setAttribute('aria-expanded', String(!isHidden));
                button.setAttribute('aria-label', (isHidden ? 'Show' : 'Hide') + ' delay records');
                const chevron = button.querySelector('[data-delay-chevron]');
                if (chevron) chevron.className = 'fa-solid ' + (isHidden ? 'fa-chevron-down' : 'fa-chevron-up') + ' text-[9px]';
                const infoCard = document.getElementById('chapter-info-card');
                const infoBody = infoCard?.querySelector('.chapter-info-body');
                if (isHidden) {
                    if (infoCard) infoCard.scrollTop = 0;
                    if (infoBody) infoBody.scrollTop = 0;
                }
                document.getElementById('chapter-info-popup')?.dispatchEvent(new Event('chapter-info-delay-list-toggle'));
                window.syncDelayAbsentFlipTicker?.();
            };
            window.openChapterInfoPopup = function(subject, chapter, startDate, endDate, duration, page) {
                window.chapterInfoDelayRecords = null;
                document.getElementById('chapter-info-popup')?.remove();
                document.getElementById('chapter-history-popup')?.remove();
                document.getElementById('ongoing-chap-modal')?.remove();

                const resolvedSubject = window.resolveSubject(subject || '');
                const displaySubject = subject || resolvedSubject.display;
                const theme = getSubjectColor(resolvedSubject.display);
                const accent = theme.solid || '#c084fc';
                const escapeText = value => String(value ?? '').replace(/[&<>"]/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[character]));
                const parseDate = value => {
                    const raw = String(value || '').trim();
                    const match = raw.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
                    if (match) {
                        const month = monthList.find(name => name.toLowerCase() === match[2].toLowerCase());
                        if (month) return parseSyllabusDate(match[1] + ' ' + month + ' ' + match[3]);
                    }
                    const parsedDate = new Date(raw);
                    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
                };
                const formatDate = value => value ? value.toLocaleDateString('en-GB', { weekday:'long', day:'2-digit', month:'long', year:'numeric' }) : 'Not available';
                const start = parseDate(startDate);
                const finish = parseDate(endDate);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const measuredDays = start ? Math.max(1, Math.ceil((today.getTime() - new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) / 86400000) + 1) : 0;
                const suppliedDuration = Number(duration);
                const durationDays = Number.isFinite(suppliedDuration) && suppliedDuration > 0 ? suppliedDuration : measuredDays;
                const parsedChapter = window.parseTrackerChapter(chapter);
                const chapterNumber = parsedChapter.chapterNumber ? 'CHAPTER ' + escapeText(parsedChapter.chapterNumber) : 'CHAPTER';
                const chapterTitle = escapeText(parsedChapter.chapterName || String(chapter || '').replace(/^(chapter|ch)\s*/i, ''));
                const topicTags = window.renderChapterTopicTags(subject, chapter, true, true);
                const delayInfo = window.getDelaysForChapter(subject, chapter) || {};
                const totalDelayDays = Number(delayInfo.totalDays) || 0;
                const delayLogs = Array.isArray(delayInfo.delayLogs) ? delayInfo.delayLogs : [];
                window.chapterInfoDelayRecords = delayLogs;
                const delaysPanel = totalDelayDays > 0
                    ? '<button type="button" class="chapter-info-delay-toggle" aria-expanded="false" aria-controls="chapter-info-delay-list" aria-label="Show delay records" style="border-color:' + accent + ';background-color:' + accent + '18" onclick="window.toggleChapterInfoDelays(this)"><span class="inline-flex items-center gap-2"><span>View Delay Records</span><span class="rounded border px-1.5 py-0.5 text-[9px] font-black" style="border-color:' + accent + ';color:' + accent + '">' + delayLogs.length + '</span></span><span class="inline-flex items-center gap-2"><strong>' + totalDelayDays + ' ' + (totalDelayDays === 1 ? 'day' : 'days') + '</strong><i data-delay-chevron class="fa-solid fa-chevron-down text-[9px]" aria-hidden="true"></i></span></button><div id="chapter-info-delay-list" class="chapter-info-delay-list hidden"></div>'
                    : '<div class="chapter-info-meta" style="border-color:' + accent + ';color:' + accent + '"><span class="text-[10px] font-black uppercase tracking-wide">Delays</span><strong class="ml-2 text-[12px]">No delays</strong></div>';
                const summaryHtml = window.summaryChapterControls(subject, chapter, accent);
                const finishStatus = finish ? 'FINISHED ON' : 'CURRENT STATUS';
                const finishValue = finish
                    ? escapeText(formatDate(finish))
                    : '<span class="inline-flex items-center gap-1.5"><span class="chapter-info-spinner" aria-hidden="true"></span><span>Still going</span></span>';
                const pageHtml = page ? '<span class="inline-flex min-h-[26px] items-center rounded-md border px-2 text-[10px] font-bold" style="border-color:' + accent + ';color:' + accent + '">PAGE NO. ' + escapeText(page) + '</span>' : '';

                const modalHtml = '<div id="chapter-info-popup" role="dialog" aria-modal="true" aria-labelledby="chapter-info-title" onclick="if(event.target===this)window.closeChapterInfoPopup()">' +
                    '<section id="chapter-info-card" class="chapter-info-card" style="--chapter-accent:' + accent + '">' +
                        '<div class="chapter-info-body">' +
                            '<header class="flex items-center justify-between gap-3">' +
                                '<div class="flex min-w-0 flex-wrap items-center gap-1.5"><span class="inline-flex min-h-[26px] items-center rounded-md border px-2 text-[10px] font-black uppercase tracking-wide" style="border-color:' + accent + ';color:' + accent + '">' + escapeText(displaySubject) + '</span>' + topicTags + pageHtml + '</div>' +
                                '<button type="button" onclick="window.closeChapterInfoPopup()" aria-label="Close chapter details" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-lg font-bold" style="border-color:' + accent + ';color:' + accent + '">×</button>' +
                            '</header>' +
                            '<div class="mt-3 border-b border-gray-700 pb-3">' +
                                '<span class="text-[10px] font-black tracking-wider" style="color:' + accent + '">' + chapterNumber + '</span>' +
                                '<h2 id="chapter-info-title" class="mt-1 text-[20px] font-black leading-tight tracking-tight text-white">' + chapterTitle + '</h2>' +
                            '</div>' +
                            '<div class="mt-3 grid grid-cols-2 gap-2">' +
                                '<div class="chapter-info-meta"><span class="chapter-info-label"><i class="fa-solid fa-play" style="color:' + accent + '" aria-hidden="true"></i><span>Started on</span></span><strong class="mt-1 block text-[13px] leading-snug" style="color:' + accent + '">' + formatDate(start) + '</strong></div>' +
                                '<div class="chapter-info-meta" style="border-color:' + accent + '"><span class="chapter-info-label"><i class="fa-solid ' + (finish ? 'fa-flag-checkered' : 'fa-circle-notch') + '" style="color:' + accent + '" aria-hidden="true"></i><span>' + finishStatus + '</span></span><strong class="mt-1 block text-[13px] leading-snug" style="color:' + accent + '">' + finishValue + '</strong></div>' +
                            '</div>' +
                            '<div class="mt-2 grid grid-cols-2 gap-2">' +
                                '<div class="chapter-info-meta"><span class="block text-[9px] font-black uppercase tracking-wide text-gray-400">Total delay</span><strong class="mt-1 block text-[13px] font-black text-white">' + totalDelayDays + ' ' + (totalDelayDays === 1 ? 'day' : 'days') + '</strong></div>' +
                                '<div class="chapter-info-meta"><span class="block text-[9px] font-black uppercase tracking-wide text-gray-400">Chapter ran for</span><strong class="mt-1 block text-[13px] font-black text-white">' + durationDays + ' ' + (durationDays === 1 ? 'day' : 'days') + '</strong></div>' +
                            '</div>' +
                            '<div class="mt-2">' + delaysPanel + '</div>' +
                        '</div>' +
                        summaryHtml +
                        '</section>' +
                        '' +
                    '</div>';
                document.body.insertAdjacentHTML('beforeend', modalHtml);
                const chapterInfoPopup = document.getElementById('chapter-info-popup');
                const chapterInfoCard = document.getElementById('chapter-info-card');
                const chapterInfoBody = chapterInfoCard?.querySelector('.chapter-info-body');
                const chapterInfoSummary = chapterInfoCard?.querySelector('.chapter-info-summary');
                const chapterInfoSummaryButtons = chapterInfoSummary?.children?.[1] || chapterInfoSummary;
                const chapterThemeSwitch = window.mountPopupThemeSwitch?.(chapterInfoPopup, 'night-mode-checkbox-chapter-info');
                window.SceneActivity?.refresh?.();
                let activeChapterInfoScroll = chapterInfoCard;
                const chapterInfoDelayList = chapterInfoCard?.querySelector('#chapter-info-delay-list');
                const isChapterScrollerUsable = el => Boolean(el && el.isConnected && !el.closest('.hidden') && el.scrollHeight > el.clientHeight + 1);
                const UNDOCKED_THEME_SWITCH_CSS = '--toggle-size:12px;position:fixed;left:max(12px,env(safe-area-inset-left));bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147483001;display:flex;width:68px;height:40px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                const syncChapterThemeSwitchPosition = () => {
                    if (!chapterThemeSwitch || !chapterInfoPopup?.isConnected) return;
                    if (!chapterInfoPopup.classList.contains('is-summary-docked') || !chapterInfoSummary) {
                        chapterThemeSwitch.style.cssText = UNDOCKED_THEME_SWITCH_CSS;
                        return;
                    }
                    const cardRect = chapterInfoCard.getBoundingClientRect();
                    const rowRect = (chapterInfoSummaryButtons || chapterInfoSummary).getBoundingClientRect();
                    if (cardRect.width <= 0 || rowRect.height <= 0) return;
                    const switchHeight = 38;
                    const leftPx = Math.max(8, Math.round(cardRect.left + 12));
                    const bottomPx = Math.max(8, Math.round(window.innerHeight - rowRect.top - rowRect.height / 2 - switchHeight / 2));
                    chapterThemeSwitch.style.cssText = '--toggle-size:11px;position:fixed;left:' + leftPx + 'px;bottom:' + bottomPx + 'px;z-index:2147483001;display:flex;width:62px;height:' + switchHeight + 'px;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
                };
                const syncChapterInfoDock = () => {
                    if (!chapterInfoPopup?.isConnected || !chapterInfoCard) return;
                    if (!chapterInfoSummary) {
                        chapterInfoPopup.classList.remove('is-summary-docked', 'has-jump-top');
                        syncChapterThemeSwitchPosition();
                        return;
                    }
                    const prevBodyScroll = chapterInfoBody ? chapterInfoBody.scrollTop : 0;
                    const prevCardScroll = chapterInfoCard.scrollTop || 0;
                    const prevListScroll = chapterInfoDelayList && !chapterInfoDelayList.classList.contains('hidden')
                        ? chapterInfoDelayList.scrollTop
                        : null;
                    chapterInfoPopup.classList.remove('is-summary-docked');
                    const cardRect = chapterInfoCard.getBoundingClientRect();
                    const summaryRect = chapterInfoSummary.getBoundingClientRect();
                    const cardClientBottom = cardRect.top + chapterInfoCard.clientTop + chapterInfoCard.clientHeight;
                    const fitsUndocked = chapterInfoCard.scrollHeight <= chapterInfoCard.clientHeight + 2
                        && summaryRect.bottom <= cardClientBottom - 1;
                    const shouldDock = !fitsUndocked;
                    chapterInfoPopup.classList.toggle('is-summary-docked', shouldDock);
                    if (prevListScroll !== null && chapterInfoDelayList) {
                        chapterInfoDelayList.scrollTop = prevListScroll;
                    }
                    if (shouldDock) {
                        chapterInfoCard.scrollTop = 0;
                        if (chapterInfoBody) chapterInfoBody.scrollTop = prevBodyScroll || prevCardScroll || 0;
                    } else {
                        if (chapterInfoBody) chapterInfoBody.scrollTop = 0;
                        chapterInfoCard.scrollTop = prevCardScroll || prevBodyScroll || 0;
                    }
                    syncChapterThemeSwitchPosition();
                };
                const getChapterInfoScrollTarget = () => {
                    const docked = Boolean(chapterInfoPopup?.classList.contains('is-summary-docked'));
                    const primaryCardScroller = docked ? (chapterInfoBody || chapterInfoCard) : chapterInfoCard;
                    if (isChapterScrollerUsable(activeChapterInfoScroll)) {
                        if ((activeChapterInfoScroll === chapterInfoCard || activeChapterInfoScroll === chapterInfoBody)
                            && isChapterScrollerUsable(chapterInfoDelayList)
                            && chapterInfoDelayList.scrollTop > 24
                            && activeChapterInfoScroll.scrollTop <= 24) {
                            return chapterInfoDelayList;
                        }
                        return activeChapterInfoScroll;
                    }
                    if (isChapterScrollerUsable(chapterInfoDelayList)) return chapterInfoDelayList;
                    return isChapterScrollerUsable(primaryCardScroller) ? primaryCardScroller : chapterInfoCard;
                };
                const chapterInfoJumpTop = window.SharedJumpTop?.mount({
                    scroller: chapterInfoCard,
                    getScroller: getChapterInfoScrollTarget,
                    sources: [chapterInfoCard, chapterInfoBody, chapterInfoDelayList],
                    host: chapterInfoPopup,
                    color: accent,
                    bottom: 'calc(12px + env(safe-area-inset-bottom))',
                    alignYWith: () => chapterInfoPopup?.classList.contains('is-summary-docked') ? (chapterInfoSummaryButtons || chapterInfoSummary) : null,
                    right: () => {
                        if (!chapterInfoPopup?.classList.contains('is-summary-docked') || !chapterInfoCard?.isConnected) return '';
                        const rect = chapterInfoCard.getBoundingClientRect();
                        return Math.max(12, Math.round(window.innerWidth - rect.right + 12));
                    },
                    threshold: 24,
                    canShow: ({ scroller }) => !chapterInfoPopup?.isConnected || scroller === chapterInfoCard || scroller === chapterInfoBody || scroller === chapterInfoDelayList,
                    onVisibilityChange: ({ visible }) => {
                        if (!chapterInfoPopup?.isConnected) return;
                        chapterInfoPopup.classList.toggle('has-jump-top', Boolean(visible && chapterInfoPopup.classList.contains('is-summary-docked')));
                    },
                    label: 'Back to top of chapter history'
                });
                const syncChapterInfoLayout = () => {
                    if (!chapterInfoPopup?.isConnected) return;
                    const listVisible = Boolean(chapterInfoDelayList && !chapterInfoDelayList.classList.contains('hidden'));
                    if (listVisible && Number(chapterInfoDelayList.dataset.savedScrollTop) > 0 && chapterInfoDelayList.scrollTop === 0) {
                        chapterInfoDelayList.scrollTop = Number(chapterInfoDelayList.dataset.savedScrollTop);
                    }
                    syncChapterInfoDock();
                    if (listVisible && (chapterInfoDelayList.scrollTop > 24 || isChapterScrollerUsable(chapterInfoDelayList))) {
                        activeChapterInfoScroll = chapterInfoDelayList;
                    } else if (chapterInfoPopup.classList.contains('is-summary-docked') && isChapterScrollerUsable(chapterInfoBody)) {
                        activeChapterInfoScroll = chapterInfoBody;
                    } else {
                        activeChapterInfoScroll = chapterInfoCard;
                    }
                    chapterInfoJumpTop?.update();
                    const jumpVisible = Boolean(chapterInfoJumpTop?.button?.classList.contains('is-visible'));
                    chapterInfoPopup.classList.toggle('has-jump-top', jumpVisible && chapterInfoPopup.classList.contains('is-summary-docked'));
                };
                let chapterInfoResizeFrame = 0;
                const onChapterInfoResize = () => {
                    if (!chapterInfoPopup?.isConnected) {
                        window.removeEventListener('resize', onChapterInfoResize);
                        return;
                    }
                    if (chapterInfoResizeFrame) return;
                    chapterInfoResizeFrame = requestAnimationFrame(() => {
                        chapterInfoResizeFrame = 0;
                        syncChapterInfoLayout();
                    });
                };
                window.addEventListener('resize', onChapterInfoResize, { passive: true });
                chapterInfoPopup?.addEventListener('chapter-info-delay-list-toggle', () => {
                    // Reopening the list does not emit a scroll event. Restore scroll & active scroller synchronously and after layout.
                    syncChapterInfoLayout();
                    requestAnimationFrame(syncChapterInfoLayout);
                });
                chapterInfoCard?.addEventListener('scroll', event => {
                    const delayList = chapterInfoDelayList || chapterInfoCard.querySelector('#chapter-info-delay-list');
                    if (event.target === chapterInfoCard || event.target === chapterInfoBody || event.target === delayList) activeChapterInfoScroll = event.target;
                    chapterInfoJumpTop?.update();
                }, { capture:true, passive:true });
                syncChapterInfoLayout();
                requestAnimationFrame(syncChapterInfoLayout);
            };
            window.showChapterHistoryDetail = function(subject, chapter, startDate, endDate, duration, page) {
                return window.openChapterInfoPopup(subject, chapter, startDate, endDate, duration, page);
            };
            window.showOngoingChapterInfo = function(subject, chapter, startDate, page) {
                return window.openChapterInfoPopup(subject, chapter, startDate, '', 0, page);
            };

            window.toggleCompletedChapterList = function(bar, event) {
                if (!bar || event?.target?.closest?.('.completed-chapter-action')) return;
                const expanded = bar.dataset.expanded !== 'true';
                bar.dataset.expanded = String(expanded);
                bar.setAttribute('aria-expanded', String(expanded));
                bar.style.borderRadius = expanded ? '12px' : '9999px';
                const numberList = bar.querySelector('.completed-chapter-number-list');
                const expandedList = bar.querySelector('.completed-chapter-expanded-list');
                if (numberList) {
                    numberList.classList.toggle('hidden', expanded);
                    numberList.style.display = expanded ? 'none' : 'flex';
                }
                if (expandedList) {
                    expandedList.classList.toggle('hidden', !expanded);
                    expandedList.style.display = expanded ? 'flex' : 'none';
                }
                const toggle = bar.querySelector('.completed-chapters-toggle');
                if (toggle) {
                    toggle.setAttribute('aria-expanded', String(expanded));
                    toggle.setAttribute('aria-label', expanded ? 'Hide completed chapter names' : 'Show completed chapter names');
                }
                bar.querySelector('.completed-chapters-chevron')?.classList.toggle('rotate-180', expanded);
            };
            window.openCompletedChapterHistory = function(button, event) {
                event?.stopPropagation?.();
                try {
                    const entry = JSON.parse(decodeURIComponent(button?.dataset?.completedChapterPayload || ''));
                    window.showChapterHistoryDetail(entry.subject, entry.chapter, entry.startDate, entry.endDate, entry.duration, entry.page || '');
                } catch (error) {
                    console.error('Could not open completed chapter details.', error);
                }
            };

            // Main Info Card (Pop-up) dikhane ka function
            window.showDateDetail = function(dateString, dayData, syllabusItems) {
                document.getElementById('mini-tracker')?.classList.add('pointer-events-none');
                document.getElementById('calendar-tabs-container')?.classList.add('pointer-events-none');
                document.getElementById('calendar-grid-container')?.classList.add('pointer-events-none');
                const overlayEl = document.getElementById('popup-overlay');
                if (overlayEl) {
                    overlayEl.classList.remove('hidden', 'opacity-0');
                }

                currentZoom = 1.0;
                if (typeof window.updateFontUI === 'function') window.updateFontUI();

                try {
                    const targetDateObj = new Date(dateString);
                    targetDateObj.setHours(0, 0, 0, 0);
                    if (!Number.isNaN(targetDateObj.getTime())) {
                        const elDay = document.getElementById('cyber-day-full');
                        const elNum = document.getElementById('cyber-date-num');
                        const elMonthYear = document.getElementById('cyber-month-year');
                        if (elDay && elNum && elMonthYear) {
                            const dateText = targetDateObj.getDate() + ' ' + fullMonthNames[targetDateObj.getMonth()] + ' ' + targetDateObj.getFullYear();
                            const delayRecord = window.getTrackerDateRecord(groupedByDate, dateText);
                            const hasDelay = Boolean(delayRecord && delayRecord.entries && delayRecord.entries.length);
                            const today = new Date();
                            today.setHours(0, 0, 0, 0);
                            const isToday = today.getTime() === targetDateObj.getTime();
                            let color = '#00f3ff';
                            let background = 'rgba(0,243,255,0.1)';
                            let dateStatus = 'normal';
                            if (isToday && hasDelay) { color = '#ff6b00'; background = 'rgba(255,107,0,0.1)'; dateStatus = 'today-delayed'; }
                            else if (hasDelay) { color = '#ff4d4d'; background = 'rgba(255,77,77,0.1)'; dateStatus = 'delayed'; }
                            else if (isToday) { color = '#ffffff'; background = 'rgba(255,255,255,0.1)'; dateStatus = 'today'; }

                            const tabahiHeader = document.getElementById('tabahi-header');
                            if (tabahiHeader) tabahiHeader.dataset.dateStatus = dateStatus;

                            elDay.textContent = targetDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                            elNum.textContent = String(targetDateObj.getDate()).padStart(2, '0');
                            elMonthYear.textContent = fullMonthNames[targetDateObj.getMonth()] + ' ' + targetDateObj.getFullYear();

                            const dateBox = elNum.parentElement;
                            if (dateBox) {
                                dateBox.style.borderColor = color + '80';
                                dateBox.style.backgroundColor = '#0b1018';
                                if (dateBox.firstElementChild) dateBox.firstElementChild.style.backgroundColor = color;
                            }
                            const dayBadge = elDay.parentElement;
                            if (dayBadge) {
                                dayBadge.style.borderColor = color + '60';
                                dayBadge.style.backgroundColor = background;
                                const icon = dayBadge.querySelector('i');
                                if (icon) icon.style.color = color;
                            }
                            elDay.style.color = color;
                        }
                    }
                } catch (error) {
                    console.log('Date header update skipped safely.', error);
                }
                popupContent.innerHTML = ''; 

                const hasDelayRecord = (dayData && dayData.entries && dayData.entries.length > 0);

              // --- 1. DELAY CONTENT FIRST (ALWAYS ON TOP IF DELAY EXISTS) ---
                if (hasDelayRecord) {
                    // Chapter details use the shared themed popup.

                    let delayHtml = `
                        <div class="w-full relative flex flex-col gap-2 mt-1 mb-2">
                    `;
                    dayData.entries.forEach(entry => {
                        delayHtml += window.renderDelayHistoryCard(entry, { dateKey: dateString });
                    });
                    delayHtml += `</div>`;
                    popupContent.innerHTML += delayHtml;
                }

               // --- 2. SYLLABUS CONTENT BELOW DELAY (FILTERED BY classHeld SWITCH) ---
                let allowedSyllabusItems = (syllabusItems || []).filter(item => window.isSubjectAllowedOnDelayDate(dateString, item.subject || item.shortSub));

                if (allowedSyllabusItems.length > 0) {
                    let syllabusHtml = `<div class="mb-5 w-full relative mt-2">`;
                    
                    // Smart Sorting - "Ongoing" cards humesha Top par rahenge!
                    allowedSyllabusItems.sort((a, b) => {
                        if (a.status === 'Ongoing' && b.status !== 'Ongoing') return -1;
                        if (b.status === 'Ongoing' && a.status !== 'Ongoing') return 1;
                        return 0;
                    });

                    let processedSubjects = new Set();
                    const escapeCompletedChapterText = value => String(value || '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
                    allowedSyllabusItems.forEach(item => {
                        const colorObj = getSubjectColor(window.resolveSubject(item.subject).display);
                        let isFinishedLocal = item.status === 'Finished';
                        let statusConfig = item.status === 'Started' ? { color: '#00f3ff', glow: 'rgba(0,243,255,0.4)', icon: 'fa-play', bg: 'rgba(0,243,255,0.1)' } : 
                                           isFinishedLocal ? { color: '#4ade80', glow: 'rgba(74,222,128,0.4)', icon: 'fa-check-double', bg: 'rgba(74,222,128,0.1)' } : 
                                           { color: '#facc15', glow: 'rgba(250,204,21,0.4)', icon: 'fa-spinner fa-spin calendar-ongoing-motion', bg: 'rgba(250,204,21,0.1)' }; 
                        let subjectGlowColor = colorObj.glow.replace('0.6', '1');
                        let completedChapterBorderColor = colorObj.glow.replace('0.6', '0.5');
                        let completedChapterBgColor = colorObj.glow.replace('0.6', '0.14');
                        let completedChapterSectionBorderColor = colorObj.glow.replace('0.6', '0.35');
                        let completedChapterDividerColor = colorObj.glow.replace('0.6', '0.25');
                        let subjectLabel = String(item.subject || '').trim();
                        let chNum = item.chapter; let chName = "";
                        if(item.chapter.includes(':')) {
                            let parts = item.chapter.split(':');
                            chNum = parts[0].trim().replace(/^Ch\s*/i, 'CHAPTER ');
                            chName = parts.slice(1).join(':').trim();
                        } else {
                            chNum = chNum.replace(/^Ch\s*/i, 'CHAPTER ');
                        }
                        let timeHtml = '';
                        if(item.durationText) {
                            let text = item.durationText;
                            if(text.includes('(')) {
                                let parts = text.split('(');
                                let actionPart = parts[0].trim(); 
                                let durationPart = parts[1].replace(')', '').trim(); 
                                let isFin = actionPart.toLowerCase().includes('finished');
                                let actLabel = isFin ? 'CHAPTER FINISHED ON:' : 'CHAPTER STARTED ON:';
                                let actDate = actionPart.replace(/Finished on|Started on/i, '').trim();
                                let actDateObj = new Date(actDate);
                                let actDayName = actDateObj.toLocaleDateString('en-US', { weekday: 'long' });
                                let durLabel = 'TIME TAKEN';
                                let durVal = durationPart.replace(/Duration:|Running for:/i, '').trim();
                                timeHtml = `
                                    <div class="flex justify-between items-center bg-[#050508]/80 px-2 py-1 rounded-md border border-gray-800 mt-1 w-full relative z-20">
                                        <div class="flex flex-col flex-1 pr-1">
                                            <span class="text-[7.5px] text-gray-500 font-black uppercase tracking-wide mb-0.5">${actLabel}</span>
                                            <div class="flex items-baseline gap-1 flex-wrap leading-none">
                                                <span class="text-gray-400 font-bold text-[8.5px] uppercase tracking-wider">${actDayName},</span>
                                                <span class="${isFin ? 'text-[#4ade80]' : 'text-[#00f3ff]'} font-black text-[10px] tracking-wide">${actDate}</span>
                                            </div>
                                        </div>
                                        <div class="w-[1px] h-5 bg-gray-700/50 mx-1 shrink-0"></div>
                                        <div class="flex flex-col items-end shrink-0 pl-1">
                                            <span class="text-[7.5px] text-gray-500 font-black uppercase tracking-wide mb-0.5">${durLabel}</span>
                                            <span class="text-[#ff00ea] font-black text-[10px] tracking-wide">${durVal}</span>
                                        </div>
                                    </div>
                                `;
                            } else {
                                timeHtml = `<div class="mt-1 text-[9px] text-gray-300 bg-gray-800 px-2 py-1 rounded w-full text-center relative z-20">${item.durationText}</div>`;
                            }
                        }
                        let { totalDays: chapterDelayCount } = window.getDelaysForChapter(item.subject, item.chapter);
                        const inlineTopicTags = window.renderChapterTopicTags(subjectLabel, item.chapter, true, true);
                        const delayIndicator = chapterDelayCount > 0
                            ? `<span class="inline-flex items-center rounded border border-red-500/40 bg-red-500/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-red-300">${chapterDelayCount} day${chapterDelayCount === 1 ? '' : 's'} late</span>`
                            : `<span class="inline-flex items-center rounded border border-green-500/30 bg-green-500/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-green-300">No delays</span>`;

                        syllabusHtml += `
                            <div class="calendar-performance-card relative bg-[#10131a] p-2.5 rounded-lg border border-gray-700/70 border-l-[3px] mb-2" style="border-left-color:${subjectGlowColor}">
                                <div class="flex flex-col gap-1.5">
                                    <div class="flex flex-wrap justify-between items-center gap-x-2 gap-y-1">
                                        <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 flex-1">
                                            ${subjectLabel ? `<span class="inline-flex items-center rounded border border-gray-600/70 bg-black/30 px-1.5 py-0.5 font-bold tracking-wide uppercase text-[9px]" style="color:${subjectGlowColor}">${subjectLabel}</span>` : ''}
                                            ${subjectLabel ? inlineTopicTags : ''}
                                        </div>
                                        <div class="calendar-status-pill inline-flex items-center gap-1 px-1.5 py-0.5 rounded border" data-status="${String(item.status || '').toLowerCase()}" style="background-color:${statusConfig.bg};border-color:${statusConfig.color}66">
                                            <i class="fa-solid ${statusConfig.icon} text-[8px]" style="color:${statusConfig.color}"></i>
                                            <span class="font-black uppercase tracking-wide text-[8px]" style="color:${statusConfig.color}">${item.status}</span>
                                        </div>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                        <span class="text-[9px] font-black tracking-wide text-gray-400 uppercase">${chNum}</span>
                                        ${!subjectLabel ? inlineTopicTags : ''}
                                        ${item.page ? `<span class="inline-flex items-center rounded border border-gray-700/60 bg-[#050508]/60 px-1.5 py-0.5 text-[8px] font-bold tracking-wide uppercase text-gray-300">PAGE NO: <span class="text-white font-black ml-1">${item.page}</span></span>` : ''}
                                        ${delayIndicator}
                                    </div>
                                    <h4 class="text-white font-extrabold tracking-wide text-[13px] leading-snug whitespace-normal break-words">${chName || chNum}</h4>
                                    ${timeHtml}
                                    ${window.summaryChapterControls(item.subject, item.chapter)}
                                </div>
                            </div>
                        `;
                        if(!processedSubjects.has(item.subject)) {
                            processedSubjects.add(item.subject);
                            let historyBtnsHtml = '';
                            let historyListHtml = '';
                            Object.values(chapterMaster).forEach(ch => {
                                if(ch.subject === item.subject && !ch.isOngoing && ch.endInfo) {
                                    let sDateObj = parseSyllabusDate(ch.startInfo.date);
                                    let eDateObj = parseSyllabusDate(ch.endInfo.date);
                                    let d = Math.ceil(Math.abs(eDateObj - sDateObj)/(1000*60*60*24)) + 1;
                                    let parsedChapter = window.parseTrackerChapter(ch.chapter);
                                    let numMatch = ch.chapter.match(/Ch(?:apter)?\s*(\d+)/i);
                                    let badgeNum = parsedChapter.chapterNumber || (numMatch ? numMatch[1] : ch.chapter);
                                    let chapterName = parsedChapter.chapterName || String(ch.chapter).replace(/^Ch(?:apter)?\s*\d+\s*:?\s*/i, '').trim() || `Chapter ${badgeNum}`;
                                    let pageData = ch.startInfo.page || ''; 
                                    let payload = encodeURIComponent(JSON.stringify({ subject: ch.subject, chapter: ch.chapter, startDate: ch.startInfo.date, endDate: ch.endInfo.date, duration: d, page: pageData }));
                                    const payloadAttr = `data-completed-chapter-payload="${payload}"`;
                                    const openAction = 'onclick="window.openCompletedChapterHistory(this,event)"';
                                    const escapedNum = escapeCompletedChapterText(badgeNum);
                                    const escapedName = escapeCompletedChapterText(chapterName);

                                    historyBtnsHtml += `<button type="button" ${payloadAttr} ${openAction} class="completed-chapter-action completed-chapter-number w-[30px] h-[30px] rounded-full border flex shrink-0 items-center justify-center font-black text-[11px]" style="border-color:${completedChapterBorderColor};background-color:${completedChapterBgColor};color:${subjectGlowColor}" aria-label="Open completed chapter ${escapedNum}">${escapedNum}</button>`;
                                    historyListHtml += `<button type="button" ${payloadAttr} ${openAction} class="completed-chapter-action completed-chapter-entry w-full flex flex-wrap items-center gap-1.5 rounded-md border border-gray-700/70 bg-[#10131a] px-1.5 py-1 text-left"><span class="w-7 min-h-7 shrink-0 rounded border flex items-center justify-center font-black text-[11px]" style="border-color:${completedChapterBorderColor};background-color:${completedChapterBgColor};color:${subjectGlowColor}">${escapedNum}</span><span class="min-w-0 flex-1 text-[12px] font-bold leading-tight text-gray-100" style="white-space:normal;overflow-wrap:anywhere">${escapedName}</span>${window.renderChapterTopicTags(ch.subject, ch.chapter, true, true)}</button>`;
                                }
                            });
                            if(historyBtnsHtml !== '') {
                                syllabusHtml += `<div class="completed-chapters-bar mb-1 -mt-3 relative z-0 w-full rounded-full border bg-[#0d1016] p-[3px]" style="border-color:${completedChapterSectionBorderColor}" data-expanded="false" aria-expanded="false" onclick="window.toggleCompletedChapterList(this,event)"><div class="flex flex-wrap items-center gap-0.5"><button type="button" class="completed-chapters-toggle flex min-h-[30px] items-center gap-1 rounded-full px-1 text-left" aria-label="Show completed chapter names" aria-expanded="false" onclick="event.stopPropagation();window.toggleCompletedChapterList(this.closest('.completed-chapters-bar'),event)"><span class="flex flex-col text-[9px] font-black uppercase tracking-wide leading-[0.95]"><span class="text-gray-300">Completed</span><span style="color:${subjectGlowColor}">Chapters</span></span><i class="completed-chapters-chevron fa-solid fa-chevron-down text-[8px]" style="color:${completedChapterBorderColor}" aria-hidden="true"></i></button><div class="completed-chapter-number-list flex flex-wrap items-center gap-1" style="display:flex">${historyBtnsHtml}</div></div><div class="completed-chapter-expanded-list hidden mt-1.5 border-t pt-1.5 flex flex-col gap-1" style="display:none;border-color:${completedChapterDividerColor}">${historyListHtml}</div></div>`;
                            }
                        }
                    });
                    syllabusHtml += `</div>`;
                    popupContent.innerHTML += syllabusHtml;
                }

                    popupBox.classList.remove('hidden', 'scale-90', 'opacity-0');
                    window.SceneActivity?.refresh?.();
                    
                    // BUG FIX: Browser display:none me scroll reset ignore karta hai, 
                    // isliye 'hidden' hatane ke turant baad scroll 0 karna zaroori hai!
                    popupContent.scrollTop = 0; 
                    popupJumpTop?.update?.();
                };

            popupBox.addEventListener('click', event => {
                if (Date.now() - lastCalendarTouchOpenAt < 360) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }, { capture: true });

            const closePopupBackdrop = () => {
                popupBox.classList.add('scale-90', 'opacity-0', 'hidden');
                const overlayEl = document.getElementById('popup-overlay');
                if (overlayEl) overlayEl.classList.add('opacity-0', 'hidden');
                document.getElementById('mini-tracker')?.classList.remove('blur-sm', 'opacity-40', 'pointer-events-none');
                document.getElementById('calendar-tabs-container')?.classList.remove('blur-sm', 'opacity-40', 'pointer-events-none');
                document.getElementById('calendar-grid-container')?.classList.remove('blur-sm', 'opacity-40', 'pointer-events-none');
                window.SharedJumpTop?.schedule?.();
                window.SceneActivity?.refresh?.();
            };
            closePopupBtn.addEventListener('click', closePopupBackdrop);
            document.getElementById('popup-overlay')?.addEventListener('click', closePopupBackdrop);
            // ================= NAYA STEP 6: POP-UP DETAIL VIEWER END =================
            // ================= NAYA PHASE 3 & 4: LOGIC (Time Machine & Analytics) =================
            const lockScreen = document.getElementById('promotion-lock-screen');
            const btnSeeDelayed = document.getElementById('btn-see-delayed');
            const btnOverallData = document.getElementById('btn-overall-data');
            const analyticsDashboard = document.getElementById('analytics-dashboard');
            const closeAnalytics = document.getElementById('close-analytics');
            
            // TIME MACHINE: 30 March 2027 (JS me Month 0=Jan, 2=March hota hai)
            const cutoffDate = new Date(2027, 2, 30); 
            
            if (currentDate >= cutoffDate) {
                // Background lock aur Congratulation screen show karna
                document.body.classList.add('overflow-hidden');
                setTimeout(() => {
                    lockScreen.classList.remove('opacity-0', 'pointer-events-none');
                    window.SceneActivity?.refresh?.();
                }, 800); 
            }

            // BUTTON 1: Calendar wapas access karne ke liye (Updated with Naya Button & Header Logic)
            const btnBackCongrats = document.getElementById('btn-back-congrats');
            
            btnSeeDelayed.addEventListener('click', () => {
                lockScreen.classList.add('opacity-0', 'pointer-events-none');
                document.body.classList.remove('overflow-hidden');
                window.SceneActivity?.refresh?.();
                
                // Top par Back button ko show karna
                btnBackCongrats.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-[-20px]');
            });

            // NAYA BUTTON: Wapas Congratulations page pe aane ke liye
            btnBackCongrats.addEventListener('click', () => {
                // Back button ko wapas hide karna
                btnBackCongrats.classList.add('opacity-0', 'pointer-events-none', 'translate-y-[-20px]');
                
                // Lock screen wapas lana
                document.body.classList.add('overflow-hidden');
                lockScreen.classList.remove('opacity-0', 'pointer-events-none');
                window.SceneActivity?.refresh?.();
            });

            // BUTTON 2: Dashboard calculate aur dikhane ke liye
            btnOverallData.addEventListener('click', () => {
                document.getElementById('analytics-total-days').innerText = totalDays;
                
                // Smart Grammar lagana Total text par
                document.getElementById('analytics-total-text').innerText = `Total Day${totalDays > 1 ? 's' : ''} Delayed`;
                
                // Subjects Calculation
                const anSubj = document.getElementById('analytics-subjects');
                anSubj.innerHTML = '';
                Object.keys(subjectTotals).forEach(subj => {
                    const colorObj = getSubjectColor(subj);
                    anSubj.innerHTML += `
                        <div class="flex justify-between items-center bg-gray-900/50 p-2.5 rounded-lg border border-gray-800">
                            <div class="flex items-center gap-2">
                                <div class="w-2.5 h-2.5 rounded-full ${colorObj.bg.replace('/10','')}"></div>
                                <span class="text-xs font-bold text-gray-200 uppercase">${subj}</span>
                            </div>
                            <span class="text-xs font-black text-white bg-black px-2 py-1 rounded border border-gray-800  ">${subjectTotals[subj]} Day${subjectTotals[subj] > 1 ? 's' : ''}</span>
                        </div>
                    `;
                });

                // Months Calculation (Auto grouping from delayData)
                const monthCounts = {};
                delayData.forEach(entry => {
                    const parts = entry.date.split(' ');
                    const monthYear = parts[1] + ' ' + parts[2]; // e.g. "October 2026"
                    if(!monthCounts[monthYear]) monthCounts[monthYear] = 0;
                    monthCounts[monthYear] += entry.days;
                });

                const anMonths = document.getElementById('analytics-months');
                anMonths.innerHTML = '';
                Object.keys(monthCounts).forEach(my => {
                    anMonths.innerHTML += `
                        <div class="flex justify-between items-center bg-gray-900/50 p-2.5 rounded-lg border border-gray-800">
                            <span class="text-[11px] font-bold text-gray-400 uppercase tracking-wide"><i class="fa-regular fa-calendar-days text-brand-secondary mr-2"></i>${my}</span>
                            <span class="text-xs font-black text-brand-secondary">${monthCounts[my]} Day${monthCounts[my] > 1 ? 's' : ''}</span>
                        </div>
                    `;
                });

                analyticsDashboard.classList.remove('opacity-0', 'pointer-events-none');
                window.SceneActivity?.refresh?.();
            });

            // Dashboard Close Button
            closeAnalytics.addEventListener('click', () => {
                analyticsDashboard.classList.add('opacity-0', 'pointer-events-none');
                window.SceneActivity?.refresh?.();
            });
            // ==============================================================================
// ================= NAYA: BILINGUAL AUTO-SWITCH & MECH BUTTON =================
            const langToggleBtn = document.getElementById('lang-toggle-btn');
            const enTexts = document.querySelectorAll('.lang-en');
            const hiTexts = document.querySelectorAll('.lang-hi');
            
            let isHindiMode = false;
            let langTimer;

            function switchLanguage() {
                isHindiMode = !isHindiMode;
                langToggleBtn.innerText = isHindiMode ? 'A' : 'अ';
                
                enTexts.forEach(el => el.classList.toggle('hidden', isHindiMode));
                hiTexts.forEach(el => el.classList.toggle('hidden', !isHindiMode));
            }

            // Auto-switch har 15 second me
            langTimer = window.SceneActivity.setVisibleInterval(langToggleBtn, switchLanguage, 15000);

            // Manual button click (Timer stop karna)
            langToggleBtn.addEventListener('click', () => {
                window.SceneActivity.clearVisibleInterval(langTimer); // Manual selection disables the automatic flip.
                switchLanguage();
            });

            // Touch-first patterns; call window.triggerPremiumHaptic('success') after a successful action.
            (() => {
                const patterns = { tap: 8, select: [8, 18, 12], action: [16, 24, 18], success: [12, 20, 12, 26, 22], warning: [24, 32, 14], error: [30, 40, 16, 28, 22] };
                const vibrate = navigator.vibrate?.bind(navigator);
                const targets = 'button, a[href], [onclick], [role="button"], [role="tab"], .delayed-date, .today-delayed, .subject-node, .year-btn, .mech-btn, #calendar-grid > div, [data-haptic]';
                let last = 0, lastInput = 0;
                const pulse = type => {
                    const now = performance.now();
                    if (!vibrate || document.hidden || now - last < 45) return false;
                    last = now;
                    try { return vibrate(patterns[type] || patterns.tap) !== false; } catch (_) { return false; }
                };
                const tap = event => {
                    if (!event.isTrusted) return;
                    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
                    const el = target?.closest(targets);
                    if (!el || el.closest(':disabled, [aria-disabled="true"], [inert], .ui-bg-locked') || el.dataset.haptic === 'off') return;
                    const type = el.dataset.haptic || (el.matches('#btn-see-delayed, #btn-overall-data, .mech-btn, #calendar-btn, #close-calendar-view, #btn-back-congrats') ? 'action' : el.matches('.delayed-date, .today-delayed, .subject-node, .year-btn, #calendar-grid > div, [role="tab"]') ? 'select' : 'tap');
                    pulse(type);
                };
                window.triggerPremiumHaptic = pulse;
                const pointer = 'PointerEvent' in window;
                document.body.addEventListener(pointer ? 'pointerdown' : 'touchstart', event => {
                    if (event.isPrimary !== false && (typeof event.button !== 'number' || event.button === 0)) { lastInput = performance.now(); tap(event); }
                }, { capture: true, passive: true });
                document.body.addEventListener('click', event => {
                    if (event.detail === 0 || (!pointer && event.detail > 0 && performance.now() - lastInput >= 700)) tap(event);
                }, true);
            })();
});

        function drawWings() {
            const svg = document.getElementById('locked-svg');
            const container = document.getElementById('connection-area');
            const centralArrow = document.getElementById('central-arrow'); 
            const subjectOrbs = document.querySelectorAll('.subject-node');
            
            if (!svg || !container || !centralArrow || subjectOrbs.length === 0) return;

            // 13-Days Central Hub (Compact & Direct Metal Nozzle)
            if (!centralArrow.classList.contains('quantum-core-ready')) {
                centralArrow.classList.add('quantum-core-ready');
                // 🚨 FIX: Removed fixed height, so bounding box perfectly hugs the metal nozzle 🚨
                centralArrow.className = 'relative flex flex-col items-center justify-start z-10 w-full -mt-[1px]';
                centralArrow.innerHTML = `
                    <!-- Faceted Three-Port Junction Core; dimensions intentionally match the existing connector. -->
                    <div class="central-merge-hub relative w-[48px] h-[14px] flex items-center justify-evenly gap-1 z-10" aria-label="Pipe junction">
                        <span class="central-hub-port central-hub-port-cyan"></span>
                        <span class="central-hub-core"></span>
                        <span class="central-hub-port central-hub-port-magenta"></span>
                    </div>
                    
                    <!-- Tapered silver junction nozzle; original width and height are retained. -->
                    <div class="central-merge-nozzle w-[34px] h-[6px] z-20 relative mb-0"><span class="central-nozzle-seam" aria-hidden="true"></span></div>
                `;
            }

            const existingPipeGroups = new Map(Array.from(svg.children)
                .filter(group => group.hasAttribute('data-pipe-key'))
                .map(group => [group.getAttribute('data-pipe-key'), group]));
            const activePipeKeys = new Set();
            const todayEntries = (() => {
                if (typeof groupedByDate === 'undefined') return [];
                const sysDate = new Date();
                const mNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
                const todayGroup = Object.entries(groupedByDate).find(([dateKey]) => {
                    const [entryDay, entryMonth, entryYear] = String(dateKey).trim().split(/\s+/);
                    return Number(entryDay) === sysDate.getDate() &&
                        String(entryMonth || '').toLowerCase() === mNames[sysDate.getMonth()].toLowerCase() &&
                        Number(entryYear) === sysDate.getFullYear();
                });
                return Array.isArray(todayGroup?.[1]?.entries) ? todayGroup[1].entries : [];
            })();
            let anyTodayDelay = false;
            let anyTodayAbsence = false;
            
            // EXACT Target Coordinates calculation
            const containerRect = container.getBoundingClientRect();
            const arrowRect = centralArrow.getBoundingClientRect();
            const targetX = (arrowRect.left - containerRect.left) + (arrowRect.width / 2);
            // 🚨 EXACT FIX: Sets connection exactly at the bottom of the silver nozzle 🚨
            const targetY = (arrowRect.bottom - containerRect.top) - 2; 

            subjectOrbs.forEach(orb => {
                const wrapper = orb.parentElement;
                if (!wrapper) return;
                
                // Resolve the connector from the live rendered position. Never cache coordinates captured during card entrance animations.
                const tagCapsule = orb.querySelector('.tag-floating-capsule');
                const orbRect = orb.getBoundingClientRect();
                let startX = (orbRect.left - containerRect.left) + (orbRect.width / 2);
                let startY = orbRect.top - containerRect.top;

                if (tagCapsule) {
                    const tagNozzle = tagCapsule.querySelector('.tag-connection-nozzle');
                    const nozzleRect = tagNozzle ? tagNozzle.getBoundingClientRect() : null;
                    const tagOffset = Number.parseFloat(orb.dataset.pipeTagOffset || '32');

                    // Attach to the visible tag nozzle; fallback to the pill's top if its nozzle cannot be measured.
                    if (nozzleRect && nozzleRect.width > 0 && nozzleRect.height > 0) {
                        startX = (nozzleRect.left - containerRect.left) + (nozzleRect.width / 2);
                        startY = nozzleRect.bottom - containerRect.top;
                    } else {
                        startY -= tagOffset;
                    }
                }
                
                // Theme and pipe identity come from the subject itself. Reading the
                // visible text here could mistake a chapter tag (e.g. Biology) for a subject.
                const resolvedOrbSubject = window.resolveSubject(orb.dataset.subject || orb.getAttribute('aria-label')?.replace(/^Open\s+/, ''));
                const subjCheckName = resolvedOrbSubject.display || 'Subject';
                const orbTheme = typeof getSubjectColor === 'function' ? getSubjectColor(subjCheckName) : null;
                const subjColor = orbTheme?.solid || '#00f3ff';

                const pipeKey = resolvedOrbSubject.key || subjCheckName.toLowerCase();
                activePipeKeys.add(pipeKey);
                const matchingTodayDelays = todayEntries.filter(e =>
                    window.resolveSubject(e.subject).key === pipeKey && Number(e.days) > 0
                );
                const hasTodayDelay = matchingTodayDelays.length > 0;
                const hasTodayAbsence = matchingTodayDelays.some(e => {
                    const classHeld = String(e.classHeld || '').trim().toLowerCase();
                    return classHeld === '' || classHeld === 'off';
                });
                if (hasTodayDelay) anyTodayDelay = true;
                if (hasTodayAbsence) anyTodayAbsence = true;
                orb.classList.toggle('delay-alert', hasTodayDelay);

                // 🚀 NAYA FIX: Perfect Pipe Mechanism (Top locked, bottom fixed)
                const exitY = startY - 12; 
                const topCurve = 40; // Top sweep locked for 100% symmetrical alignment
                const bottomCurve = 55; // Bottom bend fixed
                
                const d = `M ${startX} ${startY+2} L ${startX} ${exitY} C ${startX} ${exitY - bottomCurve}, ${targetX} ${targetY + topCurve}, ${targetX} ${targetY}`;
                const positionSignature = [startX, startY, targetX, targetY].map(value => (Math.round(value * 2) / 2).toFixed(1)).join(',');
                const pipeSignature = [positionSignature, subjColor, hasTodayDelay].join('|');
                let g = existingPipeGroups.get(pipeKey);
                let insertBefore = null;
                if (g && g.getAttribute('data-pipe-signature') === pipeSignature) return;
                if (g) {
                    insertBefore = g.nextSibling;
                    g.remove();
                }
                g = document.createElementNS("http://www.w3.org/2000/svg", "g");
                g.setAttribute('data-pipe-key', pipeKey);
                g.setAttribute('data-pipe-signature', pipeSignature);
                
                if (hasTodayDelay) {
                    const delayOutline = document.createElementNS("http://www.w3.org/2000/svg", "path");
                    delayOutline.setAttribute('d', d);
                    delayOutline.setAttribute('stroke-width', '9.5');
                    delayOutline.classList.add('pipe-delay-outline');
                    g.appendChild(delayOutline);

                    const delayMask = document.createElementNS("http://www.w3.org/2000/svg", "path");
                    delayMask.setAttribute('d', d);
                    delayMask.setAttribute('stroke-width', '7.1');
                    delayMask.classList.add('pipe-delay-mask');
                    g.appendChild(delayMask);
                }

                // ==========================================
                // BASE HOLLOW TRANSPARENT PIPE (Exact 9.5px outer footprint)
                // ==========================================
                const pipeOuter = document.createElementNS("http://www.w3.org/2000/svg", "path");
                pipeOuter.setAttribute('d', d);
                pipeOuter.setAttribute('stroke', subjColor);
                pipeOuter.setAttribute('stroke-width', hasTodayDelay ? '7.1' : '9.5'); 
                pipeOuter.setAttribute('opacity', hasTodayDelay ? '0.34' : '0.30'); 
                pipeOuter.classList.add('base-glass-pipe');
                if (hasTodayDelay) pipeOuter.classList.add('is-delay-fill');
                g.appendChild(pipeOuter);
                
                // ==========================================
                // HARDWARE: "TAP WATER" NOZZLE JOINT (Locked & Visible)
                // ==========================================
                // Z-index jaisa effect laane ke liye hum group element bana rahe hain
                const nozzleGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
                
                const nozzleBase = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                nozzleBase.setAttribute('x', startX - 7);
                // NAYA FIX: startY fixed permanently - subject box (tag ke bina ya tag ke sath) ke top se exactly touch karega
                nozzleBase.setAttribute('y', startY - 4); 
                nozzleBase.setAttribute('width', 14);
                nozzleBase.setAttribute('height', 5);
                nozzleBase.setAttribute('rx', 2);
                nozzleBase.setAttribute('fill', '#0c0c12');
                nozzleBase.setAttribute('stroke', hasTodayDelay ? '#ef4444' : subjColor);
                nozzleBase.setAttribute('stroke-width', '1.5');
                nozzleGroup.appendChild(nozzleBase);

                const nozzleGlow = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                nozzleGlow.setAttribute('x', startX - 4.5);
                // Glow ko bhi correctly align kiya
                nozzleGlow.setAttribute('y', startY - 7.5); 
                nozzleGlow.setAttribute('width', 9);
                nozzleGlow.setAttribute('height', 3);
                nozzleGlow.setAttribute('rx', 1);
                nozzleGlow.setAttribute('fill', subjColor);
                nozzleGlow.setAttribute('opacity', '0.9');
                nozzleGroup.appendChild(nozzleGlow);

                // Pipe aur flow line ke upar nozzle ko place kar rahe hain
                g.appendChild(nozzleGroup);
                // Give every subject pipe a transparent tap target; keep the visible pipe unchanged.
                    const pipeTapTarget = document.createElementNS("http://www.w3.org/2000/svg", "path");
                    pipeTapTarget.setAttribute('d', d);
                    pipeTapTarget.setAttribute('fill', 'none');
                    pipeTapTarget.setAttribute('stroke', 'transparent');
                    pipeTapTarget.setAttribute('stroke-width', '24');
                    pipeTapTarget.setAttribute('pointer-events', 'stroke');
                    pipeTapTarget.setAttribute('role', 'button');
                    pipeTapTarget.setAttribute('tabindex', '0');
                    pipeTapTarget.setAttribute('aria-label', `Open ${subjCheckName}`);
                    pipeTapTarget.style.pointerEvents = 'stroke';
                    pipeTapTarget.addEventListener('click', event => {
                        event.preventDefault();
                        event.stopPropagation();
                        window.handleSubjectClick?.(subjCheckName);
                    });
                    pipeTapTarget.addEventListener('keydown', event => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        window.handleSubjectClick?.(subjCheckName);
                    });
                    g.appendChild(pipeTapTarget);
                svg.insertBefore(g, insertBefore && insertBefore.parentNode === svg ? insertBefore : null);
            });
            existingPipeGroups.forEach((group, key) => {
                if (!activePipeKeys.has(key)) group.remove();
            });
            const todaySummary = document.getElementById('today-delay-summary');
            if (todaySummary) {
                todaySummary.classList.toggle('delay-alert', anyTodayDelay);
                todaySummary.classList.toggle('absence-alert', anyTodayAbsence);
            }
            centralArrow.classList.toggle('delay-alert', anyTodayDelay);
        }

        // ==========================================
        // SMART EVENT LISTENERS (LANDSCAPE/SCROLL SYNC)
        // ==========================================
        window.addEventListener('resize', () => {
            requestAnimationFrame(drawWings);
        });
        window.addEventListener('orientationchange', () => setTimeout(() => {
            drawWings();
        }, 150));

        // Backup redraw path: repaint when a sheet tag is inserted or the tracker layout resizes.
        const pipeSubjectContainer = document.getElementById('subject-orbs-container');
        if (pipeSubjectContainer && !window._pipeLayoutObserver) {
            window._pipeLayoutObserver = new MutationObserver(() => {
                requestAnimationFrame(() => requestAnimationFrame(drawWings));
            });
            window._pipeLayoutObserver.observe(pipeSubjectContainer, { childList: true, subtree: true });
        }
        if (pipeSubjectContainer && !window._pipeTransitionSync) {
            window._pipeTransitionSync = true;
            pipeSubjectContainer.addEventListener('transitionend', (event) => {
                if (event.propertyName === 'transform') requestAnimationFrame(drawWings);
            });
        }
        if ('ResizeObserver' in window && !window._pipeResizeObserver) {
            let pipeResizeFrame = 0;
            window._pipeResizeObserver = new ResizeObserver(() => {
                if (pipeResizeFrame) return;
                pipeResizeFrame = requestAnimationFrame(() => {
                    pipeResizeFrame = 0;
                    drawWings();
                });
            });
            const pipeResizeTargets = [
                document.getElementById('connection-area'),
                document.getElementById('central-arrow'),
                ...document.querySelectorAll('.subject-node')
            ].filter(Boolean);
            pipeResizeTargets.forEach(el => window._pipeResizeObserver.observe(el));
        }
// ================= NAYA: ADVANCED BILINGUAL SMART LEGEND (7-Sec Flip) =================
        const legElements = [
            document.getElementById('leg-title-1'),
            document.getElementById('leg-title-2'),
            document.getElementById('leg-1'),
            document.getElementById('leg-2'),
            document.getElementById('leg-3'),
            document.getElementById('leg-4'),
            document.getElementById('leg-5'),
            document.getElementById('leg-6')
        ];
        
        let isHindi = false;

        const startSmartLegendTimer = () => {
            if (!window.SceneActivity) return;
            window.SceneActivity.setVisibleInterval(legElements[0], () => {
                if(legElements[0]) {
                    legElements.forEach(el => { if(el) el.classList.add('opacity-0'); });
                    
                    setTimeout(() => {
                        if(isHindi) {
                            // English Version
                            if(legElements[0]) legElements[0].innerText = "Date Colors:";
                            if(legElements[1]) legElements[1].innerText = "Subj Tags:";
                            if(legElements[2]) legElements[2].innerText = "Today's Date";
                            if(legElements[3]) legElements[3].innerText = "Past Delay";
                            if(legElements[4]) legElements[4].innerText = "Today's Delay";
                            if(legElements[5]) legElements[5].innerText = "Ch. Started";
                            if(legElements[6]) legElements[6].innerText = "Ch. Finished";
                            if(legElements[7]) legElements[7].innerText = "Ongoing Ch.";
                        } else {
                            // Easy Hinglish / Hindi Version
                            if(legElements[0]) legElements[0].innerText = "तारीख के रंग:";
                            if(legElements[1]) legElements[1].innerText = "विषय टैग:";
                            if(legElements[2]) legElements[2].innerText = "आज की तारीख";
                            if(legElements[3]) legElements[3].innerText = "पुराना Delay";
                            if(legElements[4]) legElements[4].innerText = "आज का Delay";
                            if(legElements[5]) legElements[5].innerText = "चैप्टर शुरू हुआ";
                            if(legElements[6]) legElements[6].innerText = "चैप्टर पूरा हुआ";
                            if(legElements[7]) legElements[7].innerText = "चैप्टर चल रहा है";
                        }
                        isHindi = !isHindi;
                        
                        legElements.forEach(el => { if(el) el.classList.remove('opacity-0'); });
                    }, 500); 
                }
            }, 7000);
        };
        if (window.SceneActivity) startSmartLegendTimer();
        else document.addEventListener('DOMContentLoaded', startSmartLegendTimer, { once: true });

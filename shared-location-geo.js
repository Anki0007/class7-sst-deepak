(() => {
    'use strict';
    if (window.SharedLocationGeo) return;

    const GEO_CACHE_KEY = 'tracker_geo_nearby_v1';
    const GEO_PERM_KEY = 'tracker_geo_perm_v1';
    const LOC_PIN_KEY = 'tracker_loc_pin_v1';
    const GEO_TTL_MS = 15 * 60 * 1000;

    function getLocMode() {
        try { return localStorage.getItem(LOC_PIN_KEY) || ''; } catch (_) { return ''; }
    }

    function setLocMode(mode) {
        try {
            if (mode) localStorage.setItem(LOC_PIN_KEY, String(mode));
            else localStorage.removeItem(LOC_PIN_KEY);
        } catch (_) {}
    }

    function readPermHint() {
        try { return localStorage.getItem(GEO_PERM_KEY) || ''; } catch (_) { return ''; }
    }

    function writePermHint(state) {
        try {
            if (state === 'granted' || state === 'denied') localStorage.setItem(GEO_PERM_KEY, state);
        } catch (_) {}
    }

    async function queryPermission() {
        try {
            if (navigator.permissions && typeof navigator.permissions.query === 'function') {
                const status = await navigator.permissions.query({ name: 'geolocation' });
                if (status && (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt')) {
                    if (status.state !== 'prompt') writePermHint(status.state);
                    else {
                        try { localStorage.removeItem(GEO_PERM_KEY); } catch (_) {}
                    }
                    return status.state;
                }
            }
        } catch (_) {}
        return readPermHint() || 'unknown';
    }

    function haversineKm(lat1, lon1, lat2, lon2) {
        const toRad = d => (d * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function readCachedNearby() {
        try {
            const raw = JSON.parse(localStorage.getItem(GEO_CACHE_KEY) || 'null');
            if (!raw || !Array.isArray(raw.items) || !raw.items.length) return null;
            const age = Date.now() - Number(raw.fetchedAt || 0);
            return {
                lat: Number(raw.lat),
                lon: Number(raw.lon),
                fetchedAt: Number(raw.fetchedAt || 0),
                fresh: age >= 0 && age < GEO_TTL_MS,
                items: raw.items
            };
        } catch (_) {
            return null;
        }
    }

    function saveCachedNearby(lat, lon, items) {
        try {
            localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({
                lat: Math.round(lat * 10000) / 10000,
                lon: Math.round(lon * 10000) / 10000,
                fetchedAt: Date.now(),
                items: items.slice(0, 8)
            }));
        } catch (_) {}
    }

    function formatItemRegion(item) {
        const region = [item.state, item.country].filter(Boolean).join(', ');
        if (item.postcode && region) return `${region} · Area ${item.postcode}`;
        if (item.postcode) return `Area ${item.postcode}`;
        return region;
    }

    function normalizePlaceItem(raw, refLat, refLon) {
        const lat = Number(raw.lat);
        const lon = Number(raw.lon);
        const name = String(raw.name || '').trim();
        if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        const dist = Number.isFinite(refLat) && Number.isFinite(refLon) ? haversineKm(refLat, refLon, lat, lon) : null;
        return {
            name: name.slice(0, 60),
            state: String(raw.state || '').trim().slice(0, 60),
            country: String(raw.country || '').trim().slice(0, 60),
            postcode: String(raw.postcode || '').trim().slice(0, 20),
            lat: Math.round(lat * 10000) / 10000,
            lon: Math.round(lon * 10000) / 10000,
            distKm: dist !== null ? Math.round(dist * 10) / 10 : null,
            isGps: true
        };
    }

    function extractPhotonFeature(feat, refLat, refLon, allowNonPlace) {
        const p = feat && feat.properties;
        const coords = feat && feat.geometry && feat.geometry.coordinates;
        if (!p || !Array.isArray(coords) || coords.length < 2) return null;
        const key = String(p.osm_key || '').toLowerCase();
        if (!allowNonPlace && key && key !== 'place' && key !== 'boundary') return null;
        if (allowNonPlace && key && !['place', 'boundary', 'highway', 'landuse'].includes(key)) {
            if (!p.locality && !p.district) return null;
        }
        const rawName = (key === 'place' || key === 'boundary' || key === 'highway')
            ? (p.name || p.locality || p.district || p.city || p.state || p.country || '')
            : (p.locality || p.district || p.city || '');
        if (!rawName) return null;
        const parentCity = p.city && p.city !== rawName ? p.city : (p.county && p.county !== rawName ? p.county : '');
        const stateJoin = [parentCity, p.state].filter(Boolean).join(', ');
        return normalizePlaceItem({
            name: rawName,
            state: stateJoin,
            country: p.country || '',
            postcode: p.postcode || '',
            lat: Number(coords[1]),
            lon: Number(coords[0])
        }, refLat, refLon);
    }

    async function fetchJsonWithTimeout(url, timeoutMs = 5500) {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
        try {
            const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
            if (!res.ok) return null;
            return await res.json();
        } catch (_) {
            return null;
        } finally {
            if (tid) clearTimeout(tid);
        }
    }

    async function reverseNearby(lat, lon) {
        if (!navigator.onLine) return [];
        const placeUrl = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&limit=24&lang=en&osm_tag=place`;
        const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;

        const [phPlace, bdc] = await Promise.all([
            fetchJsonWithTimeout(placeUrl, 5500),
            fetchJsonWithTimeout(bdcUrl, 5000)
        ]);

        const seen = new Set();
        const list = [];
        const pushUnique = item => {
            if (!item) return;
            const k = `${item.name.toLowerCase()}|${item.state.toLowerCase()}`;
            const altK = item.name.toLowerCase();
            if (seen.has(k)) return;
            if (list.some(x => x.name.toLowerCase() === altK && haversineKm(x.lat, x.lon, item.lat, item.lon) < 1.2)) return;
            seen.add(k);
            list.push(item);
        };

        const bdcPostcode = bdc && bdc.postcode ? String(bdc.postcode).trim() : '';
        const bdcCity = bdc && bdc.city ? String(bdc.city).trim() : '';
        const bdcState = bdc && bdc.principalSubdivision ? String(bdc.principalSubdivision).trim() : '';
        const bdcCountry = bdc && bdc.countryName ? String(bdc.countryName).trim() : '';
        const bdcLoc = bdc && bdc.locality ? String(bdc.locality).trim() : '';

        const placeFeatures = Array.isArray(phPlace && phPlace.features) ? phPlace.features : [];
        placeFeatures.forEach(feat => pushUnique(extractPhotonFeature(feat, lat, lon, false)));

        if (list.length < 4) {
            const broadUrl = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&limit=12&lang=en`;
            const phBroad = await fetchJsonWithTimeout(broadUrl, 4500);
            const broadFeatures = Array.isArray(phBroad && phBroad.features) ? phBroad.features : [];
            broadFeatures.forEach(feat => pushUnique(extractPhotonFeature(feat, lat, lon, true)));
        }

        if (bdcLoc || bdcCity) {
            const bName = bdcLoc || bdcCity;
            const bStateJoin = [bdcCity && bdcCity !== bName ? bdcCity : '', bdcState].filter(Boolean).join(', ');
            pushUnique(normalizePlaceItem({
                name: bName,
                state: bStateJoin,
                country: bdcCountry,
                postcode: bdcPostcode,
                lat,
                lon
            }, lat, lon));
        }

        if (bdcCity && bdcCity !== bdcLoc) {
            pushUnique(normalizePlaceItem({
                name: bdcCity,
                state: bdcState,
                country: bdcCountry,
                postcode: bdcPostcode,
                lat,
                lon
            }, lat, lon));
        }

        list.sort((a, b) => (a.distKm ?? 999) - (b.distKm ?? 999));

        if (!list.length) {
            pushUnique(normalizePlaceItem({
                name: bdcLoc || bdcCity || 'Current Location',
                state: bdcState,
                country: bdcCountry,
                postcode: bdcPostcode,
                lat,
                lon
            }, lat, lon));
        }

        if (list[0]) {
            list[0].isCurrentGps = true;
            if (!list[0].postcode && bdcPostcode) list[0].postcode = bdcPostcode;
            if (!list[0].country && bdcCountry) list[0].country = bdcCountry;
            if (!list[0].state && (bdcCity || bdcState)) {
                list[0].state = [bdcCity && bdcCity !== list[0].name ? bdcCity : '', bdcState].filter(Boolean).join(', ');
            }
        }

        return list.slice(0, 8);
    }

    let inFlightDetect = null;

    async function detectNearby(opts = {}) {
        const force = Boolean(opts.force);
        const allowPrompt = Boolean(opts.allowPrompt);
        if (!navigator.geolocation) return { status: 'unavailable', items: [] };

        const perm = await queryPermission();
        if (perm === 'denied' && !force) {
            return { status: 'denied', items: [] };
        }
        if (!allowPrompt && perm !== 'granted') {
            return { status: 'needs-prompt', items: [] };
        }

        const cached = readCachedNearby();
        if (!force && cached && cached.fresh && cached.items.length) {
            return { status: 'ok', items: cached.items, exact: cached.items[0] || null, fromCache: true };
        }

        if (inFlightDetect && !force) return inFlightDetect;

        inFlightDetect = (async () => {
            try {
                const pos = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        enableHighAccuracy: false,
                        timeout: 7000,
                        maximumAge: force ? 0 : 600000
                    });
                });
                writePermHint('granted');
                const lat = pos.coords.latitude;
                const lon = pos.coords.longitude;
                const again = readCachedNearby();
                if (!force && again && again.fresh && Number.isFinite(again.lat) && haversineKm(lat, lon, again.lat, again.lon) < 0.35) {
                    return { status: 'ok', items: again.items, exact: again.items[0] || null, fromCache: true };
                }
                const items = await reverseNearby(lat, lon);
                if (items.length) saveCachedNearby(lat, lon, items);
                return { status: 'ok', items, exact: items[0] || null, fromCache: false };
            } catch (err) {
                const code = err && typeof err.code === 'number' ? err.code : 0;
                if (code === 1) {
                    writePermHint('denied');
                    return { status: 'denied', items: [] };
                }
                const stale = readCachedNearby();
                return {
                    status: stale && stale.items.length ? 'ok' : 'error',
                    items: stale ? stale.items : [],
                    exact: stale && stale.items[0] ? stale.items[0] : null,
                    fromCache: Boolean(stale && stale.items.length)
                };
            } finally {
                inFlightDetect = null;
            }
        })();

        return inFlightDetect;
    }

    async function checkGrantedOnBoot(currentLoc, defaultLoc, onDetected) {
        if (!navigator.onLine || typeof onDetected !== 'function') return;
        const mode = getLocMode();
        if (mode === 'manual' || mode === 'reset') return;
        if (!mode && currentLoc && defaultLoc) {
            const isDefault = Math.abs(Number(currentLoc.lat) - Number(defaultLoc.lat)) < 0.002 &&
                Math.abs(Number(currentLoc.lon) - Number(defaultLoc.lon)) < 0.002;
            if (!isDefault) {
                setLocMode('manual');
                return;
            }
        }
        const perm = await queryPermission();
        if (perm !== 'granted') return;
        const res = await detectNearby({ force: false, allowPrompt: false });
        if (res && res.status === 'ok' && res.exact) {
            const modeNow = getLocMode();
            if (modeNow !== 'manual' && modeNow !== 'reset') {
                onDetected(res.exact);
            }
        }
    }

    window.SharedLocationGeo = {
        getLocMode,
        setLocMode,
        queryPermission,
        readCachedNearby,
        detectNearby,
        checkGrantedOnBoot,
        formatItemRegion
    };
})();

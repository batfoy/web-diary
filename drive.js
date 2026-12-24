// === ☁️ GOOGLE ДИСК: OAuth2 (PKCE) + шифрованный бэкап в appDataFolder ===
window.DriveBackup = (function () {
    'use strict';

    const CFG_KEY = 'ds_drive_v1';
    const FILE_NAME = 'daytone-backup.enc';
    const SCOPE = 'openid email https://www.googleapis.com/auth/drive.appdata';
    const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
    const TOKEN_URL = 'https://oauth2.googleapis.com/token';
    const API = 'https://www.googleapis.com/drive/v3';
    const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

    // ▼▼▼ ВСТАВЬ СЮДА CLIENT ID ИЗ GOOGLE CLOUD CONSOLE ▼▼▼
    const CLIENT_ID = '378449073874-ulvq810ustc26njje5ur25r6lgn5v74t.apps.googleusercontent.com';
    // ▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲
    const NATIVE_REDIRECT = 'app.daytone.diary:/oauth2redirect';
    

    const defaults = () => ({
        email: '', accessToken: '', refreshToken: '', expiresAt: 0, pass: '',
        auto: { enabled: false, everyDays: 1, time: '03:00' },
        lastSync: 0, lastAuto: 0
    });
    let cfg = load();
    function load() {
        try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); }
        catch (e) { return defaults(); }
    }
    function save() { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} }

    const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const signedIn = () => !!(cfg.refreshToken || (cfg.accessToken && cfg.expiresAt > Date.now() + 30000));
    const email = () => cfg.email || '';
    const lastSync = () => cfg.lastSync || 0;
    const getAuto = () => cfg.auto;

    // ---------- утилиты ----------
    const b64url = (buf) => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const makeVerifier = () => b64url(crypto.getRandomValues(new Uint8Array(48)));
    const makePass = () => b64url(crypto.getRandomValues(new Uint8Array(24)));
    async function challenge(v) {
        const dig = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
        return b64url(dig);
    }
    function emailFromIdToken(jwt) {
        try {
            const p = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
            return JSON.parse(atob(p)).email || '';
        } catch (e) { return ''; }
    }
    const CH = () => (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp) || null;

    async function formPost(url, params) {
        const body = new URLSearchParams(params).toString();
        const ch = CH();
        if (ch) {
            const r = await ch.request({ url, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body });
            if (r.status < 200 || r.status >= 300) throw new Error('token:' + r.status);
            return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
        }
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
        if (!r.ok) throw new Error('token:' + r.status);
        return r.json();
    }

    // ---------- токены ----------
    async function applyToken(t) {
        if (t.access_token) cfg.accessToken = t.access_token;
        if (t.refresh_token) cfg.refreshToken = t.refresh_token;
        cfg.expiresAt = Date.now() + (Number(t.expires_in || 3600) - 60) * 1000;
        if (t.id_token) cfg.email = emailFromIdToken(t.id_token) || cfg.email;
        save();
    }
    async function refresh() {
        if (!cfg.refreshToken) throw new Error('auth');
        const t = await formPost(TOKEN_URL, { client_id: CLIENT_ID, refresh_token: cfg.refreshToken, grant_type: 'refresh_token' });
        await applyToken(t);
    }
    async function ensureToken() {
        if (cfg.accessToken && cfg.expiresAt > Date.now() + 30000) return cfg.accessToken;
        await refresh();
        return cfg.accessToken;
    }

    // ---------- вход ----------
    async function signInNative() {
        const O = window.Capacitor.Plugins.OAuth2Client;
        const base = {
            authorizationBaseUrl: AUTH_URL, accessTokenEndpoint: TOKEN_URL,
            scope: SCOPE, pkceEnabled: true, responseType: 'code',
            additionalParameters: { prompt: 'consent', access_type: 'offline' }
        };
        const res = await O.authenticate(Object.assign({}, base, {
            android: Object.assign({ clientId: CLIENT_ID, redirectUrl: NATIVE_REDIRECT }, base),
            ios: Object.assign({ clientId: CLIENT_ID, redirectUrl: NATIVE_REDIRECT }, base),
            web: Object.assign({ appId: CLIENT_ID, redirectUrl: WEB_REDIRECT }, base)
        }));
        await applyToken(res);
    }


    async function signIn() {
        if (!isNative()) throw new Error('native-only');
        await signInNative();
        if (!cfg.email) await fetchEmail();
        return cfg.email;
    }

    function signOut() {
        cfg.accessToken = ''; cfg.refreshToken = ''; cfg.expiresAt = 0; cfg.email = '';
        cfg.auto.enabled = false;
        save();
    }

    // ---------- REST ----------
    async function apiFetch(url, tok, o) {
        o = o || {};
        const headers = Object.assign({ Authorization: 'Bearer ' + tok }, o.headers || {});
        const ch = CH();
        if (ch) {
            const req = { url, method: o.method || 'GET', headers };
            if (o.data !== undefined) req.data = o.data;
            const r = await ch.request(req);
            if (r.status === 401) throw new Error('401');
            if (r.status === 404) throw new Error('none');
            if (r.status < 200 || r.status >= 300) throw new Error('api:' + r.status);
            if (o.wantJson) return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
            return typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
        }
        const r = await fetch(url, { method: o.method || 'GET', headers, body: o.data });
        if (r.status === 401) throw new Error('401');
        if (r.status === 404) throw new Error('none');
        if (!r.ok) throw new Error('api:' + r.status);
        return o.wantJson ? r.json() : r.text();
    }
    async function api(url, o) {
        let tok = await ensureToken();
        try { return await apiFetch(url, tok, o); }
        catch (e) {
            if (String(e.message) !== '401') throw e;
            await refresh();
            return apiFetch(url, cfg.accessToken, o);
        }
    }
    async function fetchEmail() {
        try {
            const r = await api(API + '/about?fields=user(emailAddress)', { wantJson: true });
            if (r && r.user && r.user.emailAddress) { cfg.email = r.user.emailAddress; save(); }
        } catch (e) {}
    }
    async function findFile() {
        const q = encodeURIComponent("name = '" + FILE_NAME + "' and trashed = false");
        const r = await api(API + '/files?spaces=appDataFolder&q=' + q + '&fields=files(id,modifiedTime)', { wantJson: true });
        return (r.files || [])[0] || null;
    }

    // ---------- копии ----------
    async function upload(entries) {
        if (!cfg.pass) { cfg.pass = makePass(); save(); }
        const CC = window.CloudBackup;
        if (!CC || !CC.encrypt) throw new Error('crypto');
        const body = await CC.encrypt(entries, cfg.pass);
        const existing = await findFile();
        if (existing) {
            await api(UPLOAD + '/files/' + existing.id + '?uploadType=media', {
                method: 'PATCH', headers: { 'Content-Type': 'application/octet-stream' }, data: body
            });
        } else {
            const boundary = '-------daytone' + Date.now().toString(16);
            const multipart =
                '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
                JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] }) +
                '\r\n--' + boundary + '\r\nContent-Type: application/octet-stream\r\n\r\n' +
                body + '\r\n--' + boundary + '--';
            await api(UPLOAD + '/files?uploadType=multipart', {
                method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
                data: multipart, wantJson: true
            });
        }
        cfg.lastSync = Date.now();
        save();
        return entries.length;
    }

    async function restoreEntries() {
        const f = await findFile();
        if (!f) throw new Error('none');
        const text = await api(API + '/files/' + f.id + '?alt=media', {});
        const payload = await window.CloudBackup.decrypt(text, cfg.pass);
        return Array.isArray(payload.entries) ? payload.entries : [];
    }

    // ---------- авто-копирование ----------
    function setAuto(patch) {
        cfg.auto = Object.assign(cfg.auto, patch);
        if (cfg.auto.enabled && !cfg.lastAuto) cfg.lastAuto = Date.now();
        save();
    }
    function autoDue() {
        if (!cfg.auto.enabled || !signedIn() || !cfg.lastAuto) return false;
        const hm = String(cfg.auto.time || '03:00').split(':').map(Number);
        const next = new Date(cfg.lastAuto);
        next.setDate(next.getDate() + Math.max(1, Number(cfg.auto.everyDays) || 1));
        next.setHours(hm[0] || 0, hm[1] || 0, 0, 0);
        return Date.now() >= next.getTime();
    }
    async function maybeAuto(getEntries) {
        if (!autoDue()) return null;
        try {
            const n = await upload(getEntries() || []);
            cfg.lastAuto = Date.now();
            save();
            return n;
        } catch (e) { return null; }
    }

    return { isNative, signedIn, email, lastSync, getAuto, setAuto, signIn, signOut, upload, restoreEntries, maybeAuto };
})();
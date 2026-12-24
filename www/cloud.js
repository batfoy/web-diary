// === ☁️ ЗАШИФРОВАННЫЙ БЭКАП В WEBDAV (AES-256-GCM + PBKDF2) ===
window.CloudBackup = (function () {
    'use strict';
    const CFG_KEY = 'ds_cloud_v1';
    const FILE = 'daytone-backup.json';

    const config = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch { return {}; } };
    const save = (c) => { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch {} };
    const ready = () => { const c = config(); return !!(c.url && c.user && c.pass && c.key); };

    const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
    const unb64 = (s) => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));

    async function deriveKey(pass, salt) {
        const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey(
            { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
            base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
        );
    }
    async function pack(entries, pass) {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveKey(pass, salt);
        const data = new TextEncoder().encode(JSON.stringify({ app: 'daytone', version: 1, entries }));
        const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
        return JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
    }
    async function unpack(text, pass) {
        const o = JSON.parse(text);
        const key = await deriveKey(pass, unb64(o.salt));
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct));
        return JSON.parse(new TextDecoder().decode(pt));
    }

    function endpoint(c) { return c.url.replace(/\/+$/, '') + '/' + FILE; }
    function headers(c, extra) {
        return Object.assign({
            'Authorization': 'Basic ' + btoa(unescape(encodeURIComponent(c.user + ':' + c.pass))),
            'Content-Type': 'application/json'
        }, extra || {});
    }
    async function http(method, url, opts) {
        const CH = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
        if (CH) return CH.request(Object.assign({ method, url }, opts));
        const r = await fetch(url, {
            method,
            headers: opts.headers,
            body: opts.data !== undefined ? (typeof opts.data === 'string' ? opts.data : JSON.stringify(opts.data)) : undefined
        });
        return { status: r.status, data: await r.text() };
    }

    async function upload(entries) {
        const c = config();
        if (!ready()) throw new Error('fill');
        const body = await pack(entries, c.key);
        const res = await http('PUT', endpoint(c), { headers: headers(c), data: body });
        if (res.status === 401 || res.status === 403) throw new Error('auth');
        if (res.status < 200 || res.status >= 300) throw new Error('net');
        c.last = Date.now(); c.count = entries.length; save(c);
        return entries.length;
    }

    async function download() {
        const c = config();
        if (!ready()) throw new Error('fill');
        const res = await http('GET', endpoint(c), { headers: headers(c) });
        if (res.status === 404) throw new Error('none');
        if (res.status === 401 || res.status === 403) throw new Error('auth');
        if (res.status < 200 || res.status >= 300) throw new Error('net');
        const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
        let payload;
        try { payload = await unpack(text, c.key); } catch { throw new Error('key'); }
        return Array.isArray(payload.entries) ? payload.entries : [];
    }

    return { config, save, ready, upload, download, encrypt: pack, decrypt: unpack };
})();
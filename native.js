// === 📱 НАТИВНЫЙ МОСТ: биометрия + системные уведомления ===
window.NativeBridge = (function () {
    'use strict';
    const cap = window.Capacitor || null;
    const isNative = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
    const Bio = (cap && cap.Plugins && cap.Plugins.NativeBiometric) || null;
    const BIO_KEY = 'ds_biometric_v1';

    const enabled = () => localStorage.getItem(BIO_KEY) === '1';
    const setEnabled = v => { try { localStorage.setItem(BIO_KEY, v ? '1' : '0'); } catch {} };

    async function available() {
        if (!Bio) return false;
        try { const r = await Bio.isAvailable(); return !!(r && r.isAvailable); } catch { return false; }
    }

    async function verify(reason) {
        if (!Bio) return false;
        try {
            await Bio.verifyIdentity({
                reason: reason || 'Unlock',
                title: 'Daytone',
                subtitle: reason || '',
                description: '',
                useFallback: true,
                maxAttempts: 3
            });
            return true;
        } catch { return false; }
    }

    return { isNative, available, verify, enabled, setEnabled };
})();
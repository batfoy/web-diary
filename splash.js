// === ✨ ЗАСТАВКА: хронометраж, параллакс, тап-скип ===
(function () {
    'use strict';
    const el = document.getElementById('splash-screen');
    if (!el) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const MIN = reduce ? 500 : 1950;   // минимальный показ
    const CAP = reduce ? 1100 : 3200;  // жёсткий предел — не держим дольше
    const t0 = performance.now();

    let hidden = false, removed = false, ready = false;

    function remove() { if (removed) return; removed = true; el.remove(); }
    function hide() {
        if (hidden) return;
        hidden = true;
        el.classList.add('hidden');
        setTimeout(remove, 460);
    }
    function schedule() {
        setTimeout(hide, Math.max(0, MIN - (performance.now() - t0)));
    }
    function done() { if (ready) return; ready = true; schedule(); }

    window.Splash = { done, hide };
    document.addEventListener('app:ready', done, { once: true });
    setTimeout(hide, CAP);

    // тап в любом месте — пропустить
    el.addEventListener('pointerdown', () => { el.classList.add('is-skipped'); hide(); });

    // если приложение спрятало заставку само (ошибка хранилища) — убираем узел
    new MutationObserver(() => { if (el.classList.contains('hidden')) setTimeout(remove, 460); })
        .observe(el, { attributes: true, attributeFilter: ['class'] });

    if (reduce) return;

    // параллакс: карты смещаются с разной глубиной, вся стопка чуть наклоняется
    const svg = document.getElementById('splash-logo');
    if (!svg) return;
    let raf = 0, nx = 0, ny = 0;

    function apply() {
        raf = 0;
        svg.style.setProperty('--px', (nx * 15).toFixed(2) + 'px');
        svg.style.setProperty('--py', (ny * 11).toFixed(2) + 'px');
        svg.style.setProperty('--rx', (-ny * 3.2).toFixed(2) + 'deg');
        svg.style.setProperty('--ry', (nx * 4.2).toFixed(2) + 'deg');
    }
    function queue() { if (!raf) raf = requestAnimationFrame(apply); }

    el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
        ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
        queue();
    }, { passive: true });

    el.addEventListener('pointerleave', () => { nx = 0; ny = 0; queue(); }, { passive: true });
})();
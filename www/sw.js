// === 🚀 SERVICE WORKER: Офлайн-режим и кэширование ===
// Последнее обновление: 2026-11-08
// Стратегия: stale-while-revalidate (кэш + фоновое обновление)
// ВАЖНО: при каждом релизе меняй CACHE_VERSION!

const CACHE_VERSION = 'v3.44';
const CACHE_NAME = `my-web-diary-${CACHE_VERSION}`;

// === 📦 СПИСОК ФАЙЛОВ ДЛЯ ОФЛАЙН-КЭША ===
// ВАЖНО: добавляй сюда КАЖДЫЙ новый статический файл (лого, картинки, эмодзи).
const urlsToCache = [
    './index.html',
    './style.css',
    './script.js',
    './i18n.js',
    './db.js',
    './purify.min.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png',
    './icon.svg',              // ← иконка в шапке
    './logo-transparent.png',  // ← заставка
    './pages.png',             // ← заставка
    './bg-landscape.webp',
    './bg-perry.webp',
    // Эмодзи настроений (10 SVG)
    './emojis/1.svg','./emojis/2.svg','./emojis/3.svg','./emojis/4.svg','./emojis/5.svg',
    './emojis/6.svg','./emojis/7.svg','./emojis/8.svg','./emojis/9.svg','./emojis/10.svg',
        // Иконки достижений
    './icons/ach-newbie.svg',
    './icons/ach-apprentice.svg',
    './icons/ach-master.svg',
    './icons/ach-eternal.svg',
    './icons/ach-tireless.svg',
    './icons/ach-nights.svg',
    './icons/ach-multifaceted.svg',
    './icons/ach-rich.svg',
    './icons/ach-colorful.svg',
    './icons/ach-stability.svg',
    './icons/ach-iron.svg',
    './icons/ach-prodigal.svg',
    './icons/ach-fullSpectrum.svg',
    './icons/ach-kaleidoscope.svg',
    './icons/ach-deepWell.svg',
    './icons/ach-owl.svg',
    './icons/ach-nightGuard.svg',
    './icons/ach-earlyBird.svg',
    './icons/ach-sunStreak.svg',
    './icons/ach-chronicler.svg',
    './icons/ach-philosopher.svg',
    './icons/ach-tagMaster.svg',
    './icons/ach-archivist.svg',
    './icons/ach-legend.svg',
    './icons/ach-collector.svg',
    './fonts/DancingScript-Bold.woff2',
    './fonts/Pacifico-Regular.woff2',
    './fonts/GreatVibes-Regular.woff2',
    './fonts/Caveat-Bold.woff2',
];

// === INSTALL: кэшируем файлы при первой установке ===
// Используем Promise.allSettled — один 404 не сломает весь кэш (в отличие от addAll)
self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.allSettled(
                urlsToCache.map((url) =>
                    cache.add(url).catch((err) => console.warn('Не закэшировано:', url, err))
                )
            )
        )
    );
});

// === ACTIVATE: удаляем старые кэши, забираем контроль над вкладками ===
self.addEventListener('activate', (event) => {
    event.waitUntil(
        Promise.all([
            self.clients.claim(),
            caches.keys().then((cacheNames) => {
                return Promise.all(
                    cacheNames.map((cacheName) => {
                        if (cacheName !== CACHE_NAME) {
                            console.log('Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
        ])
    );
});

// === FETCH: стратегия stale-while-revalidate ===
self.addEventListener('fetch', (event) => {
      // === 🖼️ ИКОНКИ ТРИГГЕРОВ: отдельный кэш, не ломает установку SW ===
  const TRIGGER_CACHE = 'triggers-icons-v1';
  const tUrl = new URL(event.request.url);
  if (tUrl.origin === location.origin && tUrl.pathname.includes('/triggers/')) {
    // манифест — всегда свежий (чтобы новые иконки появлялись сразу)
    if (tUrl.pathname.endsWith('index.json')) {
      event.respondWith(
        fetch(event.request).then(res => {
          const copy = res.clone();
          caches.open(TRIGGER_CACHE).then(c => c.put(event.request, copy));
          return res;
        }).catch(() => caches.match(event.request))
      );
      return;
    }
    // svg — cache-first; 404 НЕ кэшируем, чтобы файл подхватился после добавления
    event.respondWith(
      caches.match(event.request).then(hit => hit || fetch(event.request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(TRIGGER_CACHE).then(c => c.put(event.request, copy));
        }
        return res;
      }))
    );
    return;
  }
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        (async () => {
            const cache = await caches.open(CACHE_NAME);
            const cached = await cache.match(event.request);

            const networkPromise = fetch(event.request)
                .then((response) => {
                    if (response.ok) {
                        cache.put(event.request, response.clone())
                            .catch((err) => console.warn('Cache put failed:', err));
                    }
                    return response;
                })
                .catch(() => null);

            if (cached) {
                event.waitUntil(networkPromise);
                return cached;
            }

            const networkResponse = await networkPromise;
            if (networkResponse) return networkResponse;

            // Офлайн: для навигации отдаём index.html, иначе — 504
            if (event.request.mode === 'navigate') {
                const fallback = await caches.match('./index.html');
                if (fallback) return fallback;
            }
            return new Response('Offline', { status: 504, statusText: 'Offline' });
        })()
    );
});

// === 🔔 КЛИК ПО УВЕДОМЛЕНИЮ: фокус или открытие приложения ===
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = (event.notification.data && event.notification.data.url) || './index.html';
    event.waitUntil((async () => {
        const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of list) {
            if ('focus' in client) {
                if ('navigate' in client) { try { await client.navigate(target); } catch (e) {} }
                return client.focus();
            }
        }
        if (self.clients.openWindow) return self.clients.openWindow(target);
    })());
});
# Daytone — дневник настроения. Контекст проекта для ИИ

## Продукт

Мобильное PWA + нативная сборка через Capacitor (Android готов, iOS в планах).
Дневник настроения: записи с богатой формой, триггеры, аналитика, достижения,
сторис, календарь, пиксельная сетка года, бэкапы. Интерфейс RU/EN.
Владелец — новичок в JS, правки получает готовыми патчами с точными якорями.

## Стек и файлы (корень D:\projects\web-diary)

- index.html — вся разметка: главная, сайдбар, таб-бар, ~20 модалок
- style.css — 4 темы через CSS-переменные, компоненты, анимации
- script.js — вся логика (~7000 строк), классический script, не модуль
- i18n.js — ключевая локализация, грузится ДО script.js
- db.js — IndexedDB: initDB, dbPut, dbGetAll, dbDelete, saveAllToIndexedDB, migrateFromLocalStorage
- cloud.js — AES-256-GCM шифрование бэкапов (используется и Drive-модулем)
- drive.js — Google Drive OAuth2 + appDataFolder (может отсутствовать)
- native.js — мост Capacitor: биометрия
- splash.js + инлайн-SVG заставка (стопка из 3 карт)
- purify.min.js — DOMPurify
- sw.js — Service Worker, CACHE_VERSION поднимается при каждом релизе
- manifest.json, icons/ach-_.svg, emojis/1..10.svg, triggers/_.svg + index.json
- tools/build-web.js, tools/build-trigger-icons.js
- capacitor.config.json, package.json, android/, ios/

## Модель данных Entry

{
id: String(timestamp), date: ISO(YYYY-MM-DDT12:00:00Z),
createdAt: Number, updatedAt: Number, editedAt: Number|null,
title: String, content: HTML(DOMPurify), mood: emoji из MOODS,
triggers: String[] вида "😌 спокойствие", tags: String[],
favorite: Boolean, wordCount: Number, background: id из BACKGROUNDS,
fontSize/lineHeight/fontFamily/fontWeight/fontStyle: String,
isQuickEntry: Boolean
}
MOODS: 10 уровней 😭😫☹️😕😐😏😊😄😍🥰 → score 1..10.
Цвета уровней: 1 #f44336, 2 #ff9800, 3 #0288d1, 4 #8bc34a, 5 #1b5e20.

## Хранилище

IndexedDB — записи. localStorage:
my_web_diary_theme_v1, my_web_diary_sort_mode_v1, my_web_diary_pin_v1 (SHA-256+соль),
my_web_diary_trigger_catalog_v1, ds_lang_v1, ds_notifications_v1, ds_triggers_v1,
ds_achievements_v1, ds_theme_changed_v1, ds_viewed_old_entry_v1,
ds_trigger_icon_library_v1, ds_cloud_v1, ds_drive_v1, ds_biometric_v1.

## i18n (ключевая, не пост-рендер)

window.I18N: t(key, vars), plural(n, base), fmtDate/fmtTime, triggerLabel(raw),
applyStatic(root), setLang(lang), lang, locale, languages.
Словари DICT.ru / DICT.en. Разметка: data-i18n (textContent!),
data-i18n-title, data-i18n-placeholder, data-i18n-aria, data-i18n-dph, data-i18n-html.
Событие app:langchange — открытые модалки перерисовываются слушателями.
ВАЖНО: data-i18n на элементе затирает вложенный SVG → ключ ставить на внутренний <span>.

## Триггеры

TRIGGER*GROUPS (6 групп) → каталог в localStorage, id вида b*<group>\_<i>.
Ключ триггера = `${icon} ${name}` — это идентичность в записях, менять нельзя.
SVG-слой: TRIGGER_ICON_DIR='triggers/', TRIGGER_SLUGS (ru-имя → слаг файла),
TRIGGER_TRANSLIT, triggerSlug(), splitTrigger(), isIconSlug(), triggerIconSlug(),
triggerIconHtml(icon,name,size), triggerChipInner(key,size), triggerChipsHtml(keys,size),
triggerIconImage(slug) — кэш Image для canvas, fitCanvasText().
triggers/index.json генерируется tools/build-trigger-icons.js — обязателен для прода.
TRIGGER_ICON_IGNORE исключает служебные файлы (index, close-circle, tod-\*).
Ошибка загрузки img → глобальный error-listener подставляет эмодзи из data-emoji.
Тёмные темы: --trigger-icon-filter: brightness(0) invert(.92); активный чип → invert(1).

## Достижения

ACHIEVEMENTS: {id, target, cur(stats), hidden}. computeAchievementStats() считает
все метрики; checkAchievements() пишет ds_achievements_v1 и шлёт тосты очередью
showAchievementToast({title,name}). Скрытые до разблокировки: иконка «?», имя
ach.hiddenName, прогресс «???», описание ach.hiddenLockedDesc.
Иконки: icons/ach-<id>.svg через getAchievementIconHtml().
ПРАВИЛО: checkAchievements вызывается только на явное действие (галочка сохранения,
быстрая запись, импорт, смена темы) — НЕ из автосейва и НЕ из initApp.

## Статистика

Обычная: renderStatsItems() + график. Глубокая: renderBestStreak, renderLastWeekMood,
renderDeepStats (топ триггеров + аккордеон), drawWeekdayChart, renderTimeOfDayChart.
График настроения: адаптивное окно getChartWindow(offset) — 7 дней от первой записи,
растёт до 30, дальше плавающее; chartTickStep: ≤7 шаг 1, ≤14 шаг 2, иначе шаг 3 с якорем 1
(подписи 2,5,8,11…). Сторис-график использует то же окно с offset=0.
Гистограмма: периоды «За всё время / За 30 дней / За 7 дней» (скользящие).

## Остальные экраны

Календарь + модалка записей дня (делегированный клик), инсайты месяца.
Сторис: 3 слайда (график, прошлая неделя, сравнение месяцев), свайпы, пауза.
Ностальгия: записи этого дня в прошлые годы.
Пиксельная сетка года: 31×12, инспектор дня, сводка.
Редактор: состояния state-new-empty/new-filled/view/edit; автосейв 500 мс;
просмотр НЕ сохраняет и не ставит editedAt; тулбар (шрифт, списки, таблицы, эмодзи,
фоны, шаблоны, триггеры); внизу блок entry-triggers-summary.
Список: пагинация PAGE_SIZE=40 через IntersectionObserver, scheduleRender коалесцирует
перерисовки в один кадр, getDayIndex() кэширует группировку.
Сортировка: режим created/updated + направление asc/desc; порядок групп берётся
из порядка вставки Map (не пересортировывать по date!).

## Настройки

Уведомления: ежедневное + недельный/месячный отчёт (Capacitor LocalNotifications,
веб-фолбэк setTimeout). Триггеры вкл/выкл. Язык. Безопасность: PIN + биометрия
(отключение PIN требует ввода текущего). Бэкап: Google Drive appDataFolder, AES-256.

## Capacitor

appId app.daytone.diary, webDir www, androidScheme https (иначе crypto.subtle не работает).
Плагины: @capacitor/local-notifications, capacitor-native-biometric, @byteowls/capacitor-oauth2.
minSdk 23. OAuth-клиент типа Android (пакет + SHA-1), редирект app.daytone.diary:/oauth2redirect.
Сборка: npm run web → npx cap sync android → npm run android.
SW регистрируется только если !Capacitor.isNativePlatform().

## Инварианты и грабли (нарушать нельзя)

1. document.getElementById('X').onclick при отсутствующем X роняет ВЕСЬ script.js.
   Все привязки — через bindClick(id, fn) или if (el).
2. data-i18n затирает вложенную разметку — только на текстовых узлах.
3. Canvas не умеет <img>: нужен triggerIconImage + перерисовка по onload.
4. Ключ триггера "emoji имя" — идентичность; переименование миграцией по всем записям.
5. Просмотр записи не должен писать в БД и ставить editedAt.
6. Достижения — только по явному сохранению.
7. Порядок групп списка = порядок вставки Map.
8. Каждый релиз: CACHE_VERSION +1, иначе SW отдаёт старый код.
9. Мёртвый код после return не выполняется — проверять порядок.
10. Дубли ключей в объектах-словарях молча перетирают друг друга.

## Как выдавать правки

Русский язык. Точные якоря «найди → замени», полные функции целиком, короткие
комментарии внутри кода. Никаких «примерно так» и чек-листов вместо кода.
В конце — шаги проверки и git-коммит. Новичок копирует блоки в VS Code руками.

## Известные пробелы

- Drive-бэкап и экран «Безопасность» могут быть не применены — проверять наличие
  DriveBackup / backup-modal / security-modal перед правками.
- В файле встречались разрывы синтаксиса: `(function initKey//` и `}boardInset() {`
  (IIFE клавиатуры разорван) — при странном поведении проверять первым делом.
- Дубли объявлений closeToolbarPanel, NAV_ICONS.stats.

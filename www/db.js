// === 🗄️ IndexedDB ОБЁРТКА ===
// Только работа с хранилищем. Никаких ссылок на глобальные переменные script.js.
// Все операции возвращают Promise и корректно обрабатывают abort/error транзакции.

const LS_KEY = 'my_web_diary_entries_v2'; // ключ для миграции v1 → IndexedDB
const DB_NAME = 'MyWebDiaryDB';
const DB_VERSION = 1;
const STORE_NAME = 'entries';

let db = null;

// === 🛡️ Проверка доступности IndexedDB (приватный режим Safari и т.п.) ===
function isIndexedDBAvailable() {
    try {
        return typeof indexedDB !== 'undefined' && indexedDB !== null;
    } catch {
        return false;
    }
}

// === ⚙️ Инициализация базы данных ===
// Возвращает Promise<IDBDatabase>. Повторные вызовы переиспользуют соединение.
function initDB() {
    if (db) return Promise.resolve(db);

    return new Promise((resolve, reject) => {
        if (!isIndexedDBAvailable()) {
            reject(new Error('IndexedDB is not available in this environment'));
            return;
        }

        let request;
        try {
            request = indexedDB.open(DB_NAME, DB_VERSION);
        } catch (err) {
            reject(err);
            return;
        }

        request.onerror = () => reject(request.error || new Error('IndexedDB open failed'));
        request.onsuccess = () => {
            db = request.result;

            // Если другое вкладка откроет новую версию БД — закрываем соединение
            db.onversionchange = () => {
                db.close();
                db = null;
            };

            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            const database = event.target.result;
            if (!database.objectStoreNames.contains(STORE_NAME)) {
                const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
                store.createIndex('date', 'date', { unique: false });
                store.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
        };
    });
}

// === 🔒 Внутренний хелпер: гарантирует, что db инициализирована ===
async function ensureDB() {
    if (!db) await initDB();
    return db;
}

// === 📦 Универсальный исполнитель транзакции ===
// Принимает (mode, callback(store) -> IDBRequest | void).
// Резолвится по transaction.oncomplete, реджектится по onerror/onabort.
function runTransaction(mode, executor) {
    return ensureDB().then(() => new Promise((resolve, reject) => {
        let transaction;
        try {
            transaction = db.transaction([STORE_NAME], mode);
        } catch (err) {
            reject(err);
            return;
        }

        const store = transaction.objectStore(STORE_NAME);
        let result;

        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => reject(transaction.error || new Error('Transaction error'));
        transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));

        try {
            const request = executor(store);
            if (request) request.onsuccess = () => { result = request.result; };
        } catch (err) {
            try { transaction.abort(); } catch {}
            reject(err);
        }
    }));
}

// === 📥 Получить все записи ===
function dbGetAll() {
    return runTransaction('readonly', (store) => store.getAll());
}

// === 💾 Сохранить или обновить запись ===
function dbPut(entry) {
    if (!entry || typeof entry !== 'object' || !entry.id) {
        return Promise.reject(new Error('dbPut: entry must be an object with id'));
    }
    return runTransaction('readwrite', (store) => store.put(entry));
}

// === 🗑️ Удалить запись по ID ===
function dbDelete(id) {
    return runTransaction('readwrite', (store) => store.delete(id));
}

// === 🧹 Очистить всё хранилище (используется только в dev/сбросе) ===
function dbClear() {
    return runTransaction('readwrite', (store) => store.clear());
}

// === 🔁 Миграция v1 (localStorage) → IndexedDB ===
// Возвращает true, если была реальная миграция (>=1 запись перенесена).
// Если данных нет или они битые — ключ всё равно чистим, чтобы не зацикливаться.
async function migrateFromLocalStorage() {
    let stored;
    try {
        stored = localStorage.getItem(LS_KEY);
    } catch {
        return false; // localStorage недоступен — мигрировать нечего
    }
    if (!stored) return false;

    let parsed;
    try {
        parsed = JSON.parse(stored);
    } catch (err) {
        console.error('migrateFromLocalStorage: bad JSON', err);
        try { localStorage.removeItem(LS_KEY); } catch {}
        return false;
    }

    if (!Array.isArray(parsed)) {
        try { localStorage.removeItem(LS_KEY); } catch {}
        return false;
    }

    await ensureDB();

    let migrated = 0;
    for (const entry of parsed) {
        if (!entry || typeof entry !== 'object' || !entry.id) {
            console.warn('Пропущена битая запись при миграции:', entry);
            continue;
        }
        if (!entry.date || isNaN(new Date(entry.date).getTime())) {
            console.warn('Пропущена запись с невалидной датой:', entry);
            continue;
        }
        try {
            await dbPut(entry);
            migrated++;
        } catch (e) {
            console.warn('Не удалось мигрировать запись:', entry.id, e);
        }
    }

    // Всегда чистим ключ, чтобы миграция не зациклилась (даже если 0 записей)
    try { localStorage.removeItem(LS_KEY); } catch {}
    if (migrated > 0) console.log(`Миграция завершена: ${migrated} из ${parsed.length} записей`);
    return migrated > 0;
}

// === 💾 Массовая перезапись хранилища ===
// ВАЖНО: больше не читает глобальную diaryEntries. Принимает массив явно.
// Удаляет из БД записи, которых нет в переданном массиве, и записывает актуальные.
async function saveAllToIndexedDB(entries) {
    if (!Array.isArray(entries)) {
        throw new Error('saveAllToIndexedDB: entries must be an array');
    }
    await ensureDB();

    const newKeys = new Set(entries.map(e => e && e.id).filter(Boolean));

    return new Promise((resolve, reject) => {
        let transaction;
        try {
            transaction = db.transaction([STORE_NAME], 'readwrite');
        } catch (err) {
            reject(err);
            return;
        }

        const store = transaction.objectStore(STORE_NAME);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error('Transaction error'));
        transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));

        const keysReq = store.getAllKeys();
        keysReq.onerror = () => reject(keysReq.error);

        keysReq.onsuccess = () => {
            try {
                const existingKeys = new Set(keysReq.result);
                // Удаляем только те, что исчезли из массива
                for (const key of existingKeys) {
                    if (!newKeys.has(key)) store.delete(key);
                }
                // Пишем/перезаписываем актуальные
                for (const entry of entries) {
                    if (entry && entry.id) store.put(entry);
                }
            } catch (err) {
                try { transaction.abort(); } catch {}
                reject(err);
            }
        };
    });
}
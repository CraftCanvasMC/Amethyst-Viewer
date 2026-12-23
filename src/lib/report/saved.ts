const KEY = "open";
const SEEN_KEY = "amethyst-viewer:last-seen";
const CLOSED_TTL = 15 * 60 * 1000;

export function touchReport() {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
}

function request<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open("amethyst-viewer", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("reports");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const db = open.result;
            const req = run(db.transaction("reports", mode).objectStore("reports"));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
            db.close();
        };
    });
}

export function saveReport(file: File) {
    touchReport();
    return request("readwrite", (store) => store.put(file, KEY));
}

export async function savedReport() {
    const seen = Number(localStorage.getItem(SEEN_KEY));
    if (!seen || Date.now() - seen > CLOSED_TTL) {
        await forgetReport();
        return undefined;
    }
    return request<File | undefined>("readonly", (store) => store.get(KEY));
}

export function forgetReport() {
    localStorage.removeItem(SEEN_KEY);
    return request("readwrite", (store) => store.delete(KEY));
}

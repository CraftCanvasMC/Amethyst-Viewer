const KEY = "open";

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
    return request("readwrite", (store) => store.put(file, KEY));
}

export function savedReport() {
    return request<File | undefined>("readonly", (store) => store.get(KEY));
}

export function forgetReport() {
    return request("readwrite", (store) => store.delete(KEY));
}

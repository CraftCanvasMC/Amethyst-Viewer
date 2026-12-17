const UNITS: [string, number][] = [
    ["d", 86_400],
    ["h", 3_600],
    ["m", 60],
    ["s", 1],
];

export function formatDuration(ms: number): string {
    let seconds = Math.max(0, Math.round(ms / 1000));
    if (seconds < 60) return `${seconds}s`;
    const parts: string[] = [];
    for (const [unit, size] of UNITS) {
        const amount = Math.floor(seconds / size);
        seconds %= size;
        if (parts.length === 0 && amount === 0) continue;
        if (amount > 0) parts.push(`${amount}${unit}`);
        if (parts.length === 2 || (parts.length === 1 && amount === 0)) break;
    }
    return parts.join(" ");
}

export function formatBytes(bytes: number): string {
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }
    return `${i === 0 ? value : value.toFixed(value < 10 ? 1 : 0)} ${units[i]}`;
}

export function formatNanos(ns: number): string {
    if (ns >= 1_000_000) return `${+(ns / 1_000_000).toFixed(2)} ms`;
    if (ns >= 1_000) return `${+(ns / 1_000).toFixed(2)} µs`;
    return `${ns} ns`;
}

export function formatDateTime(ms: number): string {
    return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

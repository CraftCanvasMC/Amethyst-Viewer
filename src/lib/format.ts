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

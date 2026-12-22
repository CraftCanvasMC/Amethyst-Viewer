const COOLEST = 0.001;

export function heatLevel(share: number) {
    return Math.min(1, Math.max(0, (Math.log10(Math.max(share, COOLEST)) - Math.log10(COOLEST)) / -Math.log10(COOLEST)));
}

export function heat(share: number, alpha = 1) {
    const t = heatLevel(share);
    const hue = 235 - t * 210;
    return `oklch(${0.8 - t * 0.06} ${0.11 + t * 0.08} ${hue} / ${alpha})`;
}

export const HEAT_GRADIENT = `linear-gradient(to right, ${[0, 0.25, 0.5, 0.75, 1].map((t) => heat(10 ** ((t - 1) * -Math.log10(COOLEST)))).join(", ")})`;

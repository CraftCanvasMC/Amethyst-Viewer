export function text(value: string): string | undefined {
    return value === "" ? undefined : value;
}

export function known(value: string): string | undefined {
    return value === "" || value === "unknown" ? undefined : value;
}

export function positive(value: bigint | number): number | undefined {
    const n = Number(value);
    return n > 0 ? n : undefined;
}

export function nonNegative(value: bigint | number): number | undefined {
    const n = Number(value);
    return n >= 0 ? n : undefined;
}

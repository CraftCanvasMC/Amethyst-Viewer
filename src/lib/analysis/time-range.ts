export interface TimeRange {
    from: number;
    to: number;
}

export function inRange(range: TimeRange | undefined, micros: number): boolean {
    return !range || (micros >= range.from && micros <= range.to);
}

export interface SectionParser<T> {
    readonly id: string;
    parse(data: Uint8Array): T;
}

export function defineSection<T>(id: string, parse: (data: Uint8Array) => T): SectionParser<T> {
    return { id, parse };
}

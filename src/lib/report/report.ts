import { readContainer } from "./container";
import type { SectionParser } from "./section";
import { type ParsedSections, sectionParsers } from "./sections";
import { decompressReport } from "./xz";

const parsers: Readonly<Record<string, SectionParser<unknown>>> = sectionParsers;

export interface ParsedReport {
    formatVersion: number;
    sections: ParsedSections;
    unknown: Map<string, Uint8Array>;
    warnings: string[];
}

export async function loadReport(file: Blob): Promise<ParsedReport> {
    return parseReport(await decompressReport(file));
}

export function parseReport(bytes: Uint8Array): ParsedReport {
    const container = readContainer(bytes);
    const sections: Record<string, unknown> = {};
    const unknown = new Map<string, Uint8Array>();
    const warnings: string[] = [];

    for (const [id, data] of container.sections) {
        const parser = Object.hasOwn(parsers, id) ? parsers[id] : undefined;
        if (!parser) {
            unknown.set(id, data);
            warnings.push(`Unknown section "${id}" (${data.length} bytes) was skipped.`);
            continue;
        }
        try {
            sections[id] = parser.parse(data);
        } catch (error) {
            warnings.push(`Section "${id}" couldn't be read: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    return {
        formatVersion: container.formatVersion,
        sections: sections as ParsedSections,
        unknown,
        warnings,
    };
}

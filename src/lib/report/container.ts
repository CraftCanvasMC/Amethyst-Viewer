import { fromBinary } from "@bufbuild/protobuf";

import { ReportSchema } from "@/gen/report_pb";

export const FORMAT_VERSION = 1;

export class UnsupportedFormatError extends Error {
    constructor(readonly formatVersion: number) {
        super(`This report is format version ${formatVersion}, the viewer only reads version ${FORMAT_VERSION} right now`);
        this.name = "UnsupportedFormatError";
    }
}

export interface Container {
    formatVersion: number;
    sections: Map<string, Uint8Array>;
}

export function readContainer(bytes: Uint8Array): Container {
    const report = fromBinary(ReportSchema, bytes);
    if (report.formatVersion !== FORMAT_VERSION) {
        throw new UnsupportedFormatError(report.formatVersion);
    }

    const chunks = new Map<string, Uint8Array[]>();
    for (const section of report.sections) {
        const list = chunks.get(section.id);
        if (list) list.push(section.data);
        else chunks.set(section.id, [section.data]);
    }

    const sections = new Map<string, Uint8Array>();
    for (const [id, list] of chunks) {
        sections.set(id, concat(list));
    }
    return { formatVersion: report.formatVersion, sections };
}

function concat(list: Uint8Array[]): Uint8Array {
    if (list.length === 1) return list[0];
    let length = 0;
    for (const chunk of list) length += chunk.length;
    const out = new Uint8Array(length);
    let offset = 0;
    for (const chunk of list) {
        out.set(chunk, offset);
        offset += chunk.length;
    }
    return out;
}

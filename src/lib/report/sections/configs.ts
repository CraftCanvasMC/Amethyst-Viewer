import { fromBinary } from "@bufbuild/protobuf";

import { ConfigsSchema } from "@/gen/configs_pb";

import { defineSection } from "../section";

export interface ConfigFile {
    path: string;
    json: string;
    value?: unknown;
}

export interface Configs {
    files: ConfigFile[];
}

export const configsSection = defineSection("configs", (data): Configs => {
    const raw = fromBinary(ConfigsSchema, data);
    const files = raw.files.map((file) => ({ path: file.path, json: file.json, value: parseJson(file.json) }));
    files.sort((a, b) => a.path.localeCompare(b.path));
    return { files };
});

function parseJson(json: string): unknown {
    try {
        return JSON.parse(json);
    } catch {
        return undefined;
    }
}

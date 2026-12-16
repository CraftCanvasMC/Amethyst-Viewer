import type { SectionParser } from "../section";
import { configsSection } from "./configs";
import { metadataSection } from "./metadata";
import { serverSection } from "./server";
import { systemSection } from "./system";

export const sectionParsers = {
    metadata: metadataSection,
    system: systemSection,
    server: serverSection,
    configs: configsSection,
} satisfies Record<string, SectionParser<unknown>>;

export type SectionId = keyof typeof sectionParsers;

export type ParsedSections = {
    [K in SectionId]?: ReturnType<(typeof sectionParsers)[K]["parse"]>;
};

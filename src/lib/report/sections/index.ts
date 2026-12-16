import type { SectionParser } from "../section";
import { metadataSection } from "./metadata";

export const sectionParsers = {
    metadata: metadataSection,
} satisfies Record<string, SectionParser<unknown>>;

export type SectionId = keyof typeof sectionParsers;

export type ParsedSections = {
    [K in SectionId]?: ReturnType<(typeof sectionParsers)[K]["parse"]>;
};

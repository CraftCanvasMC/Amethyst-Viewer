import type { SectionParser } from "../section";
import { configsSection } from "./configs";
import { gcSection } from "./gc";
import { metadataSection } from "./metadata";
import { networkSection } from "./network";
import { samplesSection } from "./samples";
import { serverSection } from "./server";
import { systemSection } from "./system";
import { timelineSection } from "./timeline";

export const sectionParsers = {
    metadata: metadataSection,
    system: systemSection,
    server: serverSection,
    configs: configsSection,
    gc: gcSection,
    network: networkSection,
    timeline: timelineSection,
    samples: samplesSection,
} satisfies Record<string, SectionParser<unknown>>;

export type SectionId = keyof typeof sectionParsers;

export type ParsedSections = {
    [K in SectionId]?: ReturnType<(typeof sectionParsers)[K]["parse"]>;
};

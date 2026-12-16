import type { SectionParser } from "../section";

export const sectionParsers = {} satisfies Record<
  string,
  SectionParser<unknown>
>;

export type SectionId = keyof typeof sectionParsers;

export type ParsedSections = {
  [K in SectionId]?: ReturnType<(typeof sectionParsers)[K]["parse"]>;
};

import { fromBinary } from "@bufbuild/protobuf";

import { Metadata_Mode, Metadata_StopReason, MetadataSchema, type FocusArea as RawFocusArea, type Settings as RawSettings } from "@/gen/metadata_pb";

import { defineSection } from "../section";

const DEFAULT_TICK_INTERVAL_NS = 50_000_000;

export type ProfileMode = "all" | "area" | "global-tick" | "unknown";

export type StopReason = "command" | "timeout" | "api" | "shutdown" | "recovered" | "unknown";

export interface FocusArea {
    world: string;
    minChunkX: number;
    minChunkZ: number;
    maxChunkX: number;
    maxChunkZ: number;
}

export interface SamplingSettings {
    wallIntervalNs: number;
    cpuIntervalNs: number;
    allocationIntervalBytes?: number;
    lockThresholdNs?: number;
    everything: boolean;
}

export interface Settings {
    sampling?: SamplingSettings;
    timeoutMs?: number;
    metricIntervalMs: number;
    partIntervalMs: number;
    maxAreaChunks?: number;
}

export interface Metadata {
    startEpochMillis: number;
    endEpochMillis: number;
    durationMicros: number;
    startNanoTime: number;
    platformName?: string;
    platformVersion?: string;
    minecraftVersion?: string;
    schedulerName?: string;
    profilerVersion?: string;
    asyncProfilerVersion?: string;
    mode: ProfileMode;
    focusChain: number[];
    focusArea?: FocusArea;
    settings: Settings;
    startedBy?: string;
    stopReason: StopReason;
    tickIntervalNs: number;
    cpuEngine?: string;
    warnings: string[];
    modules: string[];
    parts: number;
}

export const metadataSection = defineSection("metadata", (data): Metadata => {
    const raw = fromBinary(MetadataSchema, data);
    return {
        startEpochMillis: Number(raw.startEpochMillis),
        endEpochMillis: Number(raw.endEpochMillis),
        durationMicros: Number(raw.durationMicros),
        startNanoTime: Number(raw.startNanoTime),
        platformName: text(raw.platformName),
        platformVersion: text(raw.platformVersion),
        minecraftVersion: text(raw.minecraftVersion),
        schedulerName: text(raw.schedulerName),
        profilerVersion: text(raw.profilerVersion),
        asyncProfilerVersion: text(raw.asyncProfilerVersion),
        mode: mode(raw.mode),
        focusChain: raw.focusChain.map(Number),
        focusArea: raw.focusArea && focusArea(raw.focusArea),
        settings: settings(raw.settings),
        startedBy: text(raw.startedBy),
        stopReason: stopReason(raw.stopReason),
        tickIntervalNs: Number(raw.tickIntervalNs) || DEFAULT_TICK_INTERVAL_NS,
        cpuEngine: text(raw.cpuEngine),
        warnings: [...new Set(raw.warnings)],
        modules: [...new Set(raw.modules)],
        parts: raw.parts,
    };
});

function text(value: string): string | undefined {
    return value === "" ? undefined : value;
}

function positive(value: bigint | number): number | undefined {
    const n = Number(value);
    return n > 0 ? n : undefined;
}

function mode(value: Metadata_Mode): ProfileMode {
    switch (value) {
        case Metadata_Mode.ALL:
            return "all";
        case Metadata_Mode.AREA:
            return "area";
        case Metadata_Mode.GLOBAL_TICK:
            return "global-tick";
        default:
            return "unknown";
    }
}

function stopReason(value: Metadata_StopReason): StopReason {
    switch (value) {
        case Metadata_StopReason.COMMAND:
            return "command";
        case Metadata_StopReason.TIMEOUT:
            return "timeout";
        case Metadata_StopReason.API:
            return "api";
        case Metadata_StopReason.SHUTDOWN:
            return "shutdown";
        case Metadata_StopReason.RECOVERED:
            return "recovered";
        default:
            return "unknown";
    }
}

function focusArea(raw: RawFocusArea): FocusArea {
    return {
        world: raw.world,
        minChunkX: raw.minChunkX,
        minChunkZ: raw.minChunkZ,
        maxChunkX: raw.maxChunkX,
        maxChunkZ: raw.maxChunkZ,
    };
}

function settings(raw: RawSettings | undefined): Settings {
    const wallIntervalNs = Number(raw?.wallIntervalNs ?? 0);
    return {
        sampling:
            raw && wallIntervalNs > 0
                ? {
                      wallIntervalNs,
                      cpuIntervalNs: Number(raw.cpuIntervalNs),
                      allocationIntervalBytes: raw.allocationEnabled ? Number(raw.allocationInterval) : undefined,
                      lockThresholdNs: raw.lockEnabled ? Number(raw.lockThresholdNs) : undefined,
                      everything: raw.everything,
                  }
                : undefined,
        timeoutMs: positive(raw?.timeoutMs ?? 0),
        metricIntervalMs: Number(raw?.metricIntervalMs ?? 0),
        partIntervalMs: Number(raw?.partIntervalMs ?? 0),
        maxAreaChunks: positive(raw?.maxAreaChunks ?? 0),
    };
}

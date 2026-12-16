import { fromBinary } from "@bufbuild/protobuf";

import { Handle_Kind, RegionEvent_Type, TimelineSchema, type Handle as RawHandle, type RegionSections as RawRegionSections } from "@/gen/timeline_pb";

import { defineSection } from "../section";
import { text } from "./values";

export const GLOBAL_HANDLE = 0;

export type HandleKind = "global" | "region" | "unknown";

export type RegionEventType = "create" | "destroy" | "active" | "inactive" | "merge" | "split" | "unknown";

export interface World {
    key: string;
    name?: string;
}

export interface Ticks {
    count: number;
    startMicros: Float64Array;
    durationMicros: Float64Array;
    tasksMicros: Float64Array;
    tasksRuns: Float64Array;
}

export interface Handle {
    id: number;
    kind: HandleKind;
    world?: number;
    firstSeenMicros: number;
    lastSeenMicros: number;
    ticks: Ticks;
    leadingTasksMicros: number;
    leadingTasksRuns: number;
}

export interface RegionSections {
    handle: number;
    sectionX: Int32Array;
    sectionZ: Int32Array;
}

export interface RegionEvent {
    timeMicros: number;
    type: RegionEventType;
    world?: number;
    handle: number;
    related: number[];
    sections: RegionSections[];
}

export interface RegionSnapshot {
    timeMicros: number;
    world?: number;
    regions: RegionSections[];
}

export interface MetricRows {
    names: string[];
    count: number;
    timeMicros: Float64Array;
    handle: Float64Array;
    values: Float64Array[];
}

export interface Timeline {
    worlds: World[];
    sectionShift: number;
    handles: Handle[];
    handlesById: Map<number, Handle>;
    events: RegionEvent[];
    snapshots: RegionSnapshot[];
    metrics: MetricRows;
}

export const timelineSection = defineSection("timeline", (data): Timeline => {
    const raw = fromBinary(TimelineSchema, data);
    const worlds = raw.worlds.map((world): World => ({ key: world.key, name: text(world.name) }));
    const world = (index: number) => (index >= 0 && index < worlds.length ? index : undefined);

    const handles = mergeHandles(raw.handles, world);
    const events = raw.events
        .map((event): RegionEvent => ({
            timeMicros: Number(event.timeMicros),
            type: eventType(event.type),
            world: world(event.world),
            handle: Number(event.handle),
            related: event.related.map(Number),
            sections: event.sections.map(sections),
        }))
        .sort((a, b) => a.timeMicros - b.timeMicros);
    const snapshots = raw.snapshots.map((snapshot): RegionSnapshot => ({ timeMicros: Number(snapshot.timeMicros), world: world(snapshot.world), regions: snapshot.regions.map(sections) })).sort((a, b) => a.timeMicros - b.timeMicros);

    const rows = raw.metricRows.toSorted((a, b) => Number(a.timeMicros - b.timeMicros));
    const metrics: MetricRows = {
        names: raw.metricNames,
        count: rows.length,
        timeMicros: Float64Array.from(rows, (row) => Number(row.timeMicros)),
        handle: Float64Array.from(rows, (row) => Number(row.handle)),
        values: raw.metricNames.map((_, i) => Float64Array.from(rows, (row) => (i < row.values.length ? Number(row.values[i]) : 0))),
    };

    return {
        worlds,
        sectionShift: raw.sectionShift,
        handles,
        handlesById: new Map(handles.map((handle) => [handle.id, handle])),
        events,
        snapshots,
        metrics,
    };
});

function mergeHandles(entries: RawHandle[], world: (index: number) => number | undefined): Handle[] {
    const groups = new Map<number, RawHandle[]>();
    for (const entry of entries) {
        const id = Number(entry.id);
        const group = groups.get(id);
        if (group) group.push(entry);
        else groups.set(id, [entry]);
    }

    const handles: Handle[] = [];
    for (const [id, group] of groups) {
        let count = 0;
        for (const entry of group) count += entry.tickStartMicrosDelta.length;
        const ticks: Ticks = {
            count,
            startMicros: new Float64Array(count),
            durationMicros: new Float64Array(count),
            tasksMicros: new Float64Array(count),
            tasksRuns: new Float64Array(count),
        };

        let row = 0;
        let leadingTasksMicros = 0;
        let leadingTasksRuns = 0;
        for (const entry of group) {
            let start = 0;
            for (let i = 0; i < entry.tickStartMicrosDelta.length; i++, row++) {
                start += Number(entry.tickStartMicrosDelta[i]);
                ticks.startMicros[row] = start;
                ticks.durationMicros[row] = Number(entry.tickDurationMicros[i] ?? 0);
                ticks.tasksMicros[row] = Number(entry.tasksMicros[i] ?? 0);
                ticks.tasksRuns[row] = entry.tasksRuns[i] ?? 0;
            }
            leadingTasksMicros += Number(entry.leadingTasksMicros);
            leadingTasksRuns += entry.leadingTasksRuns;
        }

        handles.push({
            id,
            kind: handleKind(group[0].kind),
            world: world(group[0].world),
            firstSeenMicros: Math.min(...group.map((entry) => Number(entry.firstSeenMicros)), count > 0 ? ticks.startMicros[0] : Infinity),
            lastSeenMicros: Math.max(...group.map((entry) => Number(entry.lastSeenMicros)), count > 0 ? ticks.startMicros[count - 1] + ticks.durationMicros[count - 1] : -Infinity),
            ticks,
            leadingTasksMicros,
            leadingTasksRuns,
        });
    }
    return handles.sort((a, b) => a.id - b.id);
}

function sections(raw: RawRegionSections): RegionSections {
    const length = Math.min(raw.sectionX.length, raw.sectionZ.length);
    return {
        handle: Number(raw.handle),
        sectionX: Int32Array.from(raw.sectionX.slice(0, length)),
        sectionZ: Int32Array.from(raw.sectionZ.slice(0, length)),
    };
}

function handleKind(value: Handle_Kind): HandleKind {
    switch (value) {
        case Handle_Kind.GLOBAL:
            return "global";
        case Handle_Kind.REGION:
            return "region";
        default:
            return "unknown";
    }
}

function eventType(value: RegionEvent_Type): RegionEventType {
    switch (value) {
        case RegionEvent_Type.CREATE:
            return "create";
        case RegionEvent_Type.DESTROY:
            return "destroy";
        case RegionEvent_Type.ACTIVE:
            return "active";
        case RegionEvent_Type.INACTIVE:
            return "inactive";
        case RegionEvent_Type.MERGE:
            return "merge";
        case RegionEvent_Type.SPLIT:
            return "split";
        default:
            return "unknown";
    }
}

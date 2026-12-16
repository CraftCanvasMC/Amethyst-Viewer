import { fromBinary } from "@bufbuild/protobuf";

import { SystemInfoSchema, type SystemInfo_Cpu as RawCpu, type SystemInfo_Jvm as RawJvm, type SystemInfo_LogicalCpu as RawLogicalCpu, type SystemInfo_Memory as RawMemory, type SystemInfo_Os as RawOs } from "@/gen/system_pb";

import { defineSection } from "../section";
import { known, nonNegative, positive, text } from "./values";

export interface LogicalCpu {
    id: number;
    core?: number;
    socket?: number;
    l1d?: number;
    l1i?: number;
    l2?: number;
    l3?: number;
}

export interface Cpu {
    model?: string;
    logicalCores: number;
    physicalCores?: number;
    arch?: string;
    maxFrequencyMhz?: number;
    topology: LogicalCpu[];
}

export interface Memory {
    physicalTotal: number;
    physicalFree: number;
    swapTotal: number;
    swapFree: number;
}

export interface Os {
    name?: string;
    version?: string;
    arch?: string;
    distribution?: string;
    kernel?: string;
    loadAverage?: number;
}

export interface Jvm {
    vmName?: string;
    vmVendor?: string;
    vmVersion?: string;
    javaVersion?: string;
    runtimeVersion?: string;
    inputArguments: string[];
    startEpochMillis?: number;
    uptimeMs: number;
    garbageCollectors: string[];
    heapInit?: number;
    heapMax?: number;
    availableProcessors: number;
}

export interface Disk {
    path: string;
    total: number;
    usable: number;
}

export interface SystemInfo {
    cpu?: Cpu;
    memory?: Memory;
    os?: Os;
    jvm?: Jvm;
    disks: Disk[];
}

export const systemSection = defineSection("system", (data): SystemInfo => {
    const raw = fromBinary(SystemInfoSchema, data);
    return {
        cpu: raw.cpu && cpu(raw.cpu),
        memory: raw.memory && memory(raw.memory),
        os: raw.os && os(raw.os),
        jvm: raw.jvm && jvm(raw.jvm),
        disks: raw.disks.map((disk) => ({ path: disk.path, total: Number(disk.total), usable: Number(disk.usable) })),
    };
});

function cpu(raw: RawCpu): Cpu {
    return {
        model: known(raw.model),
        logicalCores: raw.logicalCores,
        physicalCores: positive(raw.physicalCores),
        arch: known(raw.arch),
        maxFrequencyMhz: positive(raw.maxFrequencyMhz),
        topology: raw.topology.map(logicalCpu),
    };
}

function logicalCpu(raw: RawLogicalCpu): LogicalCpu {
    return {
        id: raw.id,
        core: nonNegative(raw.core),
        socket: nonNegative(raw.socket),
        l1d: nonNegative(raw.l1d),
        l1i: nonNegative(raw.l1i),
        l2: nonNegative(raw.l2),
        l3: nonNegative(raw.l3),
    };
}

function memory(raw: RawMemory): Memory {
    return {
        physicalTotal: Number(raw.physicalTotal),
        physicalFree: Number(raw.physicalFree),
        swapTotal: Number(raw.swapTotal),
        swapFree: Number(raw.swapFree),
    };
}

function os(raw: RawOs): Os {
    return {
        name: known(raw.name),
        version: known(raw.version),
        arch: known(raw.arch),
        distribution: known(raw.distribution),
        kernel: known(raw.kernel),
        loadAverage: nonNegative(raw.loadAverage),
    };
}

function jvm(raw: RawJvm): Jvm {
    return {
        vmName: text(raw.vmName),
        vmVendor: text(raw.vmVendor),
        vmVersion: text(raw.vmVersion),
        javaVersion: known(raw.javaVersion),
        runtimeVersion: text(raw.runtimeVersion),
        inputArguments: raw.inputArguments,
        startEpochMillis: positive(raw.startEpochMillis),
        uptimeMs: Number(raw.uptimeMs),
        garbageCollectors: raw.garbageCollectors,
        heapInit: nonNegative(raw.heapInit),
        heapMax: nonNegative(raw.heapMax),
        availableProcessors: raw.availableProcessors,
    };
}

import { Phase, type Samples, type SampleSet } from "@/lib/report/sections/samples";
import { inRange, type TimeRange } from "./time-range";

export interface ThreadUse {
    index: number;
    name: string;
    game: boolean;
    cpu: number;
    ticks: number;
    tasks: number;
    allocated: number;
    blocked: number;
}

export interface ThreadPool {
    name: string;
    threads: ThreadUse[];
    cpu: number;
    allocated: number;
    blocked: number;
}

export function threadUse(samples: Samples, range?: TimeRange): ThreadUse[] {
    const threads = samples.threads.map(({ name, game }, index): ThreadUse => ({ index, name, game, cpu: 0, ticks: 0, tasks: 0, allocated: 0, blocked: 0 }));
    const each = (set: SampleSet, add: (thread: ThreadUse, value: number, phase: number) => void) => {
        for (let i = 0; i < set.count; i++) {
            const thread = threads[set.thread[i]];
            if (thread && inRange(range, set.timeMicros[i])) add(thread, set.value[i], set.phase[i]);
        }
    };
    each(samples.cpu, (thread, value) => (thread.cpu += value));
    each(samples.allocation, (thread, value) => (thread.allocated += value));
    each(samples.lock, (thread, value) => (thread.blocked += value));
    each(samples.wall, (thread, value, phase) => {
        if (phase === Phase.tick) thread.ticks += value;
        else if (phase === Phase.tasks) thread.tasks += value;
    });
    return threads.sort((a, b) => b.cpu - a.cpu);
}

export function poolName(thread: string): string {
    return thread.startsWith("[tid=") ? "Unnamed threads" : thread.replace(/[\s#-]*\d+$/, "");
}

export function threadPools(threads: ThreadUse[]): ThreadPool[] {
    const pools = new Map<string, ThreadPool>();
    for (const thread of threads) {
        const name = poolName(thread.name);
        const pool = pools.get(name) ?? { name, threads: [], cpu: 0, allocated: 0, blocked: 0 };
        pool.threads.push(thread);
        pool.cpu += thread.cpu;
        pool.allocated += thread.allocated;
        pool.blocked += thread.blocked;
        pools.set(name, pool);
    }
    return [...pools.values()].sort((a, b) => b.cpu - a.cpu);
}

<script lang="ts">
    import type { SampleKind } from "@/lib/analysis/call-tree";
    import { combinedStats, regionStats } from "@/lib/analysis/regions";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatClock } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import { type RegionSections, type Timeline } from "@/lib/report/sections/timeline";
    import CallTreeTab from "../call-tree/CallTreeTab.svelte";
    import Select from "../../ui/Select.svelte";
    import RangeNote from "../RangeNote.svelte";
    import TimelineCharts from "../TimelineCharts.svelte";
    import { timelinePoints } from "@/lib/analysis/timeline-points";

    interface Props {
        report: ParsedReport;
        timeline: Timeline;
        range?: TimeRange;
    }

    let { report, timeline, range = $bindable() }: Props = $props();

    interface Placed {
        handle: number;
        sections: RegionSections;
        centerX: number;
        centerZ: number;
        minX: number;
        minZ: number;
        maxX: number;
        maxZ: number;
    }

    let world = $state<number>();
    let searchX = $state("");
    let searchZ = $state("");
    let radius = $state("100");
    let spot = $state<{ x: number; z: number }>();
    let picked = $state<number>();
    let kind = $state<SampleKind>("wall");

    const tickMicros = $derived((report.sections.metadata?.tickIntervalNs ?? 50_000_000) / 1000);
    const durationMicros = $derived(report.sections.metadata?.durationMicros ?? 0);
    const stats = $derived(new Map(regionStats(timeline, tickMicros, range).map((region) => [region.handle, region])));
    const size = $derived(16 << timeline.sectionShift);
    const shift = $derived(timeline.sectionShift + 4);
    const samples = $derived(report.sections.samples);

    const worlds = $derived([...new Set(timeline.snapshots.map((snapshot) => snapshot.world).filter((world) => world !== undefined))]);
    const shownWorld = $derived(world !== undefined && worlds.includes(world) ? world : worlds[0]);
    const snapshots = $derived(timeline.snapshots.filter((snapshot) => snapshot.world === shownWorld));

    const latestPlaces = $derived.by(() => {
        const places: Placed[] = [];
        for (const snapshot of snapshots.toReversed()) for (const sections of snapshot.regions) if (!places.some((other) => other.handle === sections.handle)) places.push(place(sections));
        return places;
    });

    const target = $derived.by(() => {
        const point = spot ?? defaultSpot();
        if (!point) return undefined;
        const sectionX = Math.floor(point.x) >> shift;
        const sectionZ = Math.floor(point.z) >> shift;
        if (snapshots.some((snapshot) => snapshot.regions.some((sections) => owns(sections, sectionX, sectionZ)))) return { point, sectionX, sectionZ, closest: undefined };
        let best: { region: Placed; distance: number; sectionX: number; sectionZ: number } | undefined;
        for (const region of latestPlaces) {
            const { sectionX: xs, sectionZ: zs } = region.sections;
            for (let i = 0; i < xs.length; i++) {
                const distance = sectionDistance(xs[i], zs[i], point.x, point.z);
                if (!best || distance < best.distance) best = { region, distance, sectionX: xs[i], sectionZ: zs[i] };
            }
        }
        if (!best || best.distance > (Number(radius) || 0)) return { point, sectionX: undefined, sectionZ: undefined, closest: undefined };
        return { point, sectionX: best.sectionX, sectionZ: best.sectionZ, closest: best };
    });

    const owners = $derived.by(() => {
        if (target?.sectionX === undefined || target.sectionZ === undefined) return [];
        return snapshots.map((snapshot) => ({ time: snapshot.timeMicros, handle: snapshot.regions.find((sections) => owns(sections, target.sectionX, target.sectionZ))?.handle }));
    });

    const regionsHere = $derived.by(() => {
        const seen: { handle: number; from: number; to: number; snapshots: number }[] = [];
        for (const { time, handle } of owners) {
            if (handle === undefined) continue;
            const entry = seen.find((other) => other.handle === handle);
            if (entry) {
                entry.to = time;
                entry.snapshots++;
            } else seen.push({ handle, from: time, to: time, snapshots: 1 });
        }
        return seen.sort((a, b) => a.from - b.from);
    });

    const handlesHere = $derived(regionsHere.map((region) => region.handle));
    const selected = $derived(picked !== undefined && handlesHere.includes(picked) ? picked : undefined);
    const selectedPlace = $derived(latestPlaces.find((region) => region.handle === selected));
    const selectedStats = $derived(selected === undefined ? (handlesHere.length ? combinedStats(timeline, tickMicros, handlesHere, range) : undefined) : stats.get(selected));
    const metrics = $derived(timeline.metrics.names.map((name, index) => ({ name, index })).filter(({ index }) => (selectedStats?.peaks[index] ?? 0) > 0));

    const timelineData = $derived.by(() => {
        if (!regionsHere.length || durationMicros <= 0) return { points: [], segments: [] };
        const span = { from: 0, to: durationMicros };
        const step = Math.max(1_000_000, durationMicros / 300);
        const byHandle = new Map(regionsHere.map(({ handle }) => [handle, timelinePoints(timeline, span, step, handle)]));
        const first = byHandle.values().next().value!;
        let at = -1;
        const segments: { handle: number; from: number; to: number; last: number }[] = [];
        const points = first.map(({ time }, i) => {
            const blank = { time, ticks: 0, average: NaN, longest: NaN, metrics: { players: NaN, entities: NaN, chunks: NaN, regions: NaN }, events: { create: 0, merge: 0, split: 0, destroy: 0 } };
            while (at + 1 < owners.length && owners[at + 1].time < blank.time + step) at++;
            const handle = at >= 0 ? owners[at].handle : undefined;
            const life = handle === undefined ? undefined : timeline.handlesById.get(handle);
            if (handle === undefined || !life || life.lastSeenMicros < blank.time) return blank;
            const last = segments.at(-1);
            if (last?.handle === handle && last.last === i - 1) {
                last.to = time + step;
                last.last = i;
            } else segments.push({ handle, from: time, to: time + step, last: i });
            return byHandle.get(handle)![i];
        });
        return { points, segments };
    });

    function segmentLabel(handle: number) {
        const region = regionsHere.find((other) => other.handle === handle);
        return region ? `${formatClock(region.from)} - ${formatClock(region.to)}` : "";
    }

    function defaultSpot() {
        const slowest = latestPlaces.toSorted((a, b) => average(b.handle) - average(a.handle))[0];
        return slowest ? { x: slowest.centerX, z: slowest.centerZ } : undefined;
    }

    function sectionDistance(sectionX: number, sectionZ: number, x: number, z: number) {
        const left = sectionX * size;
        const top = sectionZ * size;
        return Math.hypot(Math.max(left - x, 0, x - (left + size)), Math.max(top - z, 0, z - (top + size)));
    }

    function place(sections: RegionSections): Placed {
        let sumX = 0;
        let sumZ = 0;
        let minX = Infinity;
        let minZ = Infinity;
        let maxX = -Infinity;
        let maxZ = -Infinity;
        for (let i = 0; i < sections.sectionX.length; i++) {
            const x = sections.sectionX[i] * size;
            const z = sections.sectionZ[i] * size;
            sumX += x + size / 2;
            sumZ += z + size / 2;
            minX = Math.min(minX, x);
            minZ = Math.min(minZ, z);
            maxX = Math.max(maxX, x + size - 1);
            maxZ = Math.max(maxZ, z + size - 1);
        }
        const count = Math.max(1, sections.sectionX.length);
        return { handle: sections.handle, sections, centerX: Math.round(sumX / count), centerZ: Math.round(sumZ / count), minX, minZ, maxX, maxZ };
    }

    function owns({ sectionX, sectionZ }: RegionSections, x: number, z: number) {
        for (let i = 0; i < sectionX.length; i++) if (sectionX[i] === x && sectionZ[i] === z) return true;
        return false;
    }

    function average(handle: number) {
        return stats.get(handle)?.average ?? 0;
    }

    function ms(micros: number) {
        return `${(micros / 1000).toFixed(1)} ms`;
    }

    function loadColor(micros: number) {
        const used = micros / tickMicros;
        return used > 1 ? "var(--color-magenta)" : used > 0.5 ? "var(--color-amber)" : "var(--color-mint)";
    }

    function tpsTone(tps: number) {
        const full = 1_000_000 / tickMicros;
        return tps >= full * 0.98 ? "text-mint" : tps >= full * 0.8 ? "text-amber" : "text-magenta";
    }

    function worldName(index: number | undefined) {
        return index === undefined ? "Unknown world" : (timeline.worlds[index]?.key ?? `World ${index}`);
    }

    function integer(value: string, negative = true) {
        const digits = value.replace(negative ? /[^\d-]/g : /\D/g, "").replace(/(?!^)-/g, "");
        return digits.slice(0, 9);
    }

    function search() {
        const x = Number(searchX);
        const z = Number(searchZ);
        if (searchX.trim() === "" || searchZ.trim() === "" || !Number.isFinite(x) || !Number.isFinite(z)) return;
        spot = { x, z };
        picked = undefined;
    }
</script>

<div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold tracking-tight text-text">Regions</h2>

    <RangeNote bind:range text="Everything here only counts" />

    <div class="grid gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside aria-label="Find a region" class="flex flex-col gap-4 self-start rounded-lg border border-line bg-panel p-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            {#if worlds.length}
                <Select label="World" onChange={() => ((spot = undefined), (picked = undefined))} options={worlds.map((index) => ({ value: index as number | undefined, label: worldName(index) }))} bind:value={() => shownWorld, (next) => (world = next)}>
                    {#snippet icon()}<span aria-hidden="true" class="icon-[mingcute--earth-2-fill] size-4 flex-none text-faint"></span>{/snippet}
                </Select>

                <form class="flex flex-col gap-2" onsubmit={(event) => (event.preventDefault(), search())}>
                    <span class="flex items-center gap-1.5 text-xs font-medium tracking-wider text-faint uppercase"><span aria-hidden="true" class="icon-[mingcute--map-pin-fill] size-3.5"></span>Block position</span>
                    <div class="flex gap-2">
                        <input aria-label="Block X" oninput={(event) => (searchX = event.currentTarget.value = integer(event.currentTarget.value))} value={searchX} class="h-9 w-full min-w-0 rounded-md border border-line bg-card px-3 font-mono text-[0.8125rem] text-text placeholder:text-faint transition-colors focus:border-violet focus:outline-none" inputmode="numeric" placeholder={String(target?.point.x ?? "X")} />
                        <input aria-label="Block Z" oninput={(event) => (searchZ = event.currentTarget.value = integer(event.currentTarget.value))} value={searchZ} class="h-9 w-full min-w-0 rounded-md border border-line bg-card px-3 font-mono text-[0.8125rem] text-text placeholder:text-faint transition-colors focus:border-violet focus:outline-none" inputmode="numeric" placeholder={String(target?.point.z ?? "Z")} />
                        <button aria-label="Show this position" class="flex size-9 flex-none cursor-pointer items-center justify-center rounded-md bg-violet text-ground transition-colors hover:bg-violet-hover" type="submit"><span aria-hidden="true" class="icon-[mingcute--search-2-fill] size-4"></span></button>
                    </div>
                    <label class="flex items-center gap-2 text-xs text-muted">
                        If nothing is there, look within
                        <input aria-label="Search radius in blocks" class="h-8 w-16 rounded-md border border-line bg-card px-2 text-center font-mono text-text transition-colors focus:border-violet focus:outline-none" inputmode="numeric" oninput={(event) => (radius = event.currentTarget.value = integer(event.currentTarget.value, false))} value={radius} />
                        blocks
                    </label>
                </form>

                {#if regionsHere.length > 1}
                    <div class="flex flex-col gap-0.5">
                        <p class="px-2 pb-1 text-xs text-faint">{regionsHere.length} regions held this spot over time</p>
                        {#each regionsHere as region (region.handle)}
                            <button aria-pressed={region.handle === selected} class="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors {region.handle === selected ? 'bg-tint-strong text-text' : 'text-muted hover:bg-card hover:text-text'}" onclick={() => (picked = region.handle === selected ? undefined : region.handle)} type="button">
                                <span aria-hidden="true" class="size-2 flex-none rounded-full" style:background={stats.has(region.handle) ? loadColor(average(region.handle)) : "var(--color-line-strong)"}></span>
                                <span class="font-mono text-[0.8125rem] text-text tabular-nums">{formatClock(region.from)} - {formatClock(region.to)}</span>
                                <span class="ml-auto text-xs whitespace-nowrap text-faint tabular-nums">{stats.has(region.handle) ? ms(average(region.handle)) : "no ticks"}</span>
                            </button>
                        {/each}
                    </div>
                {/if}
            {:else}
                <p class="text-[0.8125rem] text-muted">No region layouts were recorded</p>
            {/if}
        </aside>

        <div class="flex min-w-0 flex-col gap-5">
            <section aria-label="Selected region" class="rounded-lg border border-line bg-panel p-5">
                <h3 class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {#if target}
                        <span class="text-lg font-semibold tracking-tight">Blocks <span class="font-mono">[{target.point.x}, {target.point.z}]</span></span>
                        <span class="text-[0.8125rem] text-muted"
                            >{worldName(shownWorld)}{#if selectedPlace}
                                <span class="mx-1.5 text-faint">|</span>region spans <span class="font-mono text-text">[{selectedPlace.minX}, {selectedPlace.minZ}]</span> / <span class="font-mono text-text">[{selectedPlace.maxX}, {selectedPlace.maxZ}]</span><span class="mx-1.5 text-faint">|</span>{selectedPlace.sections.sectionX.length} sections<span class="mx-1.5 text-faint">|</span>held this spot <span class="font-mono text-text">[{segmentLabel(selectedPlace.handle)}]</span>{/if}</span
                        >
                    {:else}
                        <span class="text-lg font-semibold tracking-tight">Regions</span>
                    {/if}
                </h3>
                {#if target && target.sectionX === undefined}
                    <p class="mt-1 text-[0.8125rem] text-faint">No region was ever within {Number(radius) || 0} blocks of here</p>
                {:else if target?.closest}
                    <p class="mt-1 text-[0.8125rem] text-faint">No region was ever here, showing the closest one, {Math.round(target.closest.distance).toLocaleString()} blocks away</p>
                {/if}

                {#if selectedStats}
                    <dl class="mt-5 flex flex-wrap gap-2">
                        <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 rounded-md bg-card px-3.5 py-3">
                            <dt class="text-xs text-muted">TPS</dt>
                            <dd class="text-xl font-semibold tabular-nums {tpsTone(selectedStats.tps)}">{selectedStats.tps.toFixed(1)}</dd>
                        </div>
                        {#each [{ label: "Average tick", micros: selectedStats.average }, { label: "95th percentile", micros: selectedStats.p95 }, { label: "Longest tick", micros: selectedStats.longest }] as { label, micros } (label)}
                            <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 rounded-md bg-card px-3.5 py-3">
                                <dt class="text-xs text-muted">{label}</dt>
                                <dd class="text-xl font-semibold tabular-nums" style:color={loadColor(micros)}>{ms(micros)}</dd>
                            </div>
                        {/each}
                        <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 rounded-md bg-card px-3.5 py-3">
                            <dt class="text-xs text-muted">Ticks over {tickMicros / 1000} ms</dt>
                            <dd class="text-xl font-semibold tabular-nums {selectedStats.slow ? 'text-magenta' : 'text-text'}">{selectedStats.slow.toLocaleString()}</dd>
                        </div>
                        {#each metrics as metric (metric.name)}
                            <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 rounded-md bg-card px-3.5 py-3">
                                <dt class="text-xs text-muted">Peak {metric.name}</dt>
                                <dd class="text-xl font-semibold text-violet-light tabular-nums">{selectedStats.peaks[metric.index].toLocaleString()}</dd>
                            </div>
                        {/each}
                    </dl>
                {:else if selected !== undefined}
                    <p class="mt-4 text-muted">This region didn't tick in the chosen time.</p>
                {/if}
            </section>
        </div>
    </div>

    {#if timelineData.points.length}
        <section aria-label="Timeline at this position" class="rounded-lg border border-line bg-panel p-5">
            <p class="mb-2 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                <span>{selected === undefined ? "The regions at this spot over time, click a dot to focus one" : "Focused on one region, click its dot again to show them all"}</span>
                <span class="text-faint">Drag across the charts to pick a time range</span>
            </p>
            <TimelineCharts {durationMicros} focused={selected} onFocus={(handle) => (picked = handle)} onRange={(next) => (range = next)} points={timelineData.points} {range} {segmentLabel} segments={timelineData.segments} {tickMicros} />
        </section>
    {/if}

    {#if samples && handlesHere.length}
        <CallTreeTab bind:kind bind:range embedded region={selected} regions={selected === undefined ? handlesHere : undefined} {report} {samples} />
    {/if}
</div>

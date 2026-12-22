<script lang="ts">
    import type { SampleKind } from "@/lib/analysis/call-tree";
    import { regionStats } from "@/lib/analysis/regions";
    import { inRange, type TimeRange } from "@/lib/analysis/time-range";
    import { formatClock } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import { type RegionSections, type Timeline } from "@/lib/report/sections/timeline";
    import Globe from "@lucide/svelte/icons/globe";
    import MapPin from "@lucide/svelte/icons/map-pin";
    import Search from "@lucide/svelte/icons/search";
    import CallTreeTab from "../call-tree/CallTreeTab.svelte";
    import Select from "../../ui/Select.svelte";
    import RangeNote from "../RangeNote.svelte";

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

    let at = $state<number>();
    let world = $state<number>();
    let searchX = $state("");
    let searchZ = $state("");
    let picked = $state<number>();
    let kind = $state<SampleKind>("wall");

    const tickMicros = $derived((report.sections.metadata?.tickIntervalNs ?? 50_000_000) / 1000);
    const stats = $derived(new Map(regionStats(timeline, tickMicros, range).map((region) => [region.handle, region])));
    const size = $derived(16 << timeline.sectionShift);
    const samples = $derived(report.sections.samples);

    const times = $derived.by(() => {
        const all = [...new Set(timeline.snapshots.map((snapshot) => snapshot.timeMicros))].sort((a, b) => a - b);
        const inside = all.filter((time) => inRange(range, time));
        return inside.length ? inside : all;
    });
    const index = $derived(at !== undefined && at < times.length ? at : times.length - 1);
    const time = $derived(times[index]);

    const worlds = $derived([...new Set(timeline.snapshots.map((snapshot) => snapshot.world).filter((world) => world !== undefined))]);
    const shownWorld = $derived(world !== undefined && worlds.includes(world) ? world : worlds[0]);

    const snapshot = $derived.by(() => {
        const ofWorld = timeline.snapshots.filter((snapshot) => snapshot.world === shownWorld);
        return ofWorld.findLast((snapshot) => snapshot.timeMicros <= time) ?? ofWorld[0];
    });
    const placed = $derived((snapshot?.regions ?? []).map(place).sort((a, b) => average(b.handle) - average(a.handle)));

    const point = $derived(searchX.trim() !== "" && searchZ.trim() !== "" && Number.isFinite(Number(searchX)) && Number.isFinite(Number(searchZ)) ? { x: Number(searchX), z: Number(searchZ) } : undefined);
    const results = $derived.by(() => {
        if (!point) return [];
        const sectionX = Math.floor(point.x) >> (timeline.sectionShift + 4);
        const sectionZ = Math.floor(point.z) >> (timeline.sectionShift + 4);
        return placed
            .map((region) => ({ region, inside: owns(region.sections, sectionX, sectionZ), distance: distance(region, point.x, point.z) }))
            .sort((a, b) => Number(b.inside) - Number(a.inside) || a.distance - b.distance)
            .slice(0, 5);
    });

    const selected = $derived(picked ?? results[0]?.region.handle ?? placed[0]?.handle);
    const selectedPlace = $derived(placed.find((region) => region.handle === selected));
    const selectedStats = $derived(selected === undefined ? undefined : stats.get(selected));
    const selectedHandle = $derived(selected === undefined ? undefined : timeline.handlesById.get(selected));
    const metrics = $derived(timeline.metrics.names.map((name, index) => ({ name, index })).filter(({ index }) => (selectedStats?.peaks[index] ?? 0) > 0));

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

    function distance(region: Placed, x: number, z: number) {
        let best = Infinity;
        for (let i = 0; i < region.sections.sectionX.length; i++) {
            const left = region.sections.sectionX[i] * size;
            const top = region.sections.sectionZ[i] * size;
            const dx = Math.max(left - x, 0, x - (left + size));
            const dz = Math.max(top - z, 0, z - (top + size));
            best = Math.min(best, Math.hypot(dx, dz));
        }
        return best;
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

    function pick(handle: number) {
        picked = handle;
    }

    function search() {
        picked = undefined;
    }
</script>

{#snippet regionButton(region: Placed, note?: string)}
    <button class="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors {region.handle === selected ? 'bg-tint-strong text-text' : 'text-muted hover:bg-card hover:text-text'}" onclick={() => pick(region.handle)} title="Blocks {region.minX}, {region.minZ} to {region.maxX}, {region.maxZ} · {region.sections.sectionX.length} sections" type="button">
        <span aria-hidden="true" class="size-2 flex-none rounded-full" style:background={stats.has(region.handle) ? loadColor(average(region.handle)) : "var(--color-line-strong)"}></span>
        <span class="font-mono text-[0.8125rem] text-text tabular-nums">{region.centerX}, {region.centerZ}</span>
        <span class="ml-auto text-xs whitespace-nowrap text-faint tabular-nums">{note ?? (stats.has(region.handle) ? ms(average(region.handle)) : "no ticks")}</span>
    </button>
{/snippet}

<div class="flex flex-col gap-6">
    <h2 class="-mb-2 pl-1 text-2xl font-semibold tracking-tight">Regions</h2>

    <RangeNote bind:range text="Everything here only counts" />

    {#if times.length > 1}
        <label class="flex items-center gap-4 rounded-xl border border-line bg-panel/70 px-4 py-3 text-[0.8125rem] text-muted">
            <span class="whitespace-nowrap">Regions at</span>
            <input aria-label="Point in time" class="w-full cursor-pointer accent-violet" max={times.length - 1} min="0" oninput={(event) => (at = event.currentTarget.valueAsNumber)} type="range" value={index} />
            <span class="font-mono whitespace-nowrap text-text">{formatClock(time)}</span>
        </label>
    {/if}

    <div class="grid gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside aria-label="Find a region" class="flex flex-col gap-4 self-start rounded-2xl border border-line bg-panel/70 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {#if worlds.length}
                <Select label="World" onChange={() => (picked = undefined)} options={worlds.map((index) => ({ value: index as number | undefined, label: worldName(index) }))} bind:value={() => shownWorld, (next) => (world = next)}>
                    {#snippet icon()}<Globe class="size-4 flex-none text-faint" />{/snippet}
                </Select>

                <form class="flex flex-col gap-2" onsubmit={(event) => (event.preventDefault(), search())}>
                    <span class="flex items-center gap-1.5 text-xs tracking-wide text-faint uppercase"><MapPin class="size-3.5" />Block position</span>
                    <div class="flex gap-2">
                        <input aria-label="Block X" bind:value={searchX} class="h-9 w-full min-w-0 rounded-lg border border-line bg-card px-3 font-mono text-[0.8125rem] text-text placeholder:text-faint" inputmode="numeric" oninput={search} placeholder="X" />
                        <input aria-label="Block Z" bind:value={searchZ} class="h-9 w-full min-w-0 rounded-lg border border-line bg-card px-3 font-mono text-[0.8125rem] text-text placeholder:text-faint" inputmode="numeric" oninput={search} placeholder="Z" />
                        <button aria-label="Find regions near this position" class="flex size-9 flex-none cursor-pointer items-center justify-center rounded-lg border border-tint-line bg-tint text-violet-light hover:bg-tint-strong" type="submit"><Search class="size-4" /></button>
                    </div>
                </form>

                {#if point}
                    <div class="flex flex-col gap-0.5">
                        <p class="px-2.5 pb-1 text-xs text-faint">
                            {#if results[0]?.inside}Region at {point.x}, {point.z}, then the closest{:else if results.length}No region at {point.x}, {point.z}; the closest{:else}No regions in this world{/if}
                        </p>
                        {#each results as { region, inside, distance } (region.handle)}
                            {@render regionButton(region, inside ? "here" : `${Math.round(distance).toLocaleString()} blocks`)}
                        {/each}
                    </div>
                {/if}
            {/if}

            <div class="flex flex-col gap-0.5">
                <p class="flex justify-between px-2.5 pb-1 text-xs text-faint">
                    <span>{placed.length ? `${placed.length} ${placed.length === 1 ? "region" : "regions"} by center, slowest first` : "No regions at this time"}</span>
                </p>
                {#each placed as region (region.handle)}
                    {@render regionButton(region)}
                {/each}
            </div>
        </aside>

        <div class="flex min-w-0 flex-col gap-6">
            <section aria-label="Selected region" class="rounded-2xl border border-line bg-panel/70 p-6">
                <h3 class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {#if selectedPlace}
                        <span class="text-xl font-semibold">Region around <span class="font-mono">{selectedPlace.centerX}, {selectedPlace.centerZ}</span></span>
                        <span class="text-[0.8125rem] text-muted">{worldName(shownWorld)} · blocks <span class="font-mono text-text">{selectedPlace.minX}, {selectedPlace.minZ}</span> to <span class="font-mono text-text">{selectedPlace.maxX}, {selectedPlace.maxZ}</span> · {selectedPlace.sections.sectionX.length} sections</span>
                    {:else}
                        <span class="text-xl font-semibold">Region</span>
                        <span class="text-[0.8125rem] text-muted">Not around at {formatClock(time)}</span>
                    {/if}
                </h3>
                {#if selectedHandle}
                    <p class="mt-1 text-[0.8125rem] text-faint">Existed from {formatClock(selectedHandle.firstSeenMicros)} to {formatClock(selectedHandle.lastSeenMicros)}</p>
                {/if}

                {#if selectedStats}
                    <dl class="mt-5 flex flex-wrap gap-px overflow-hidden rounded-xl border border-line bg-line">
                        <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 bg-panel px-4 py-3">
                            <dt class="text-[0.8125rem] text-muted">TPS</dt>
                            <dd class="text-xl font-semibold tabular-nums {tpsTone(selectedStats.tps)}">{selectedStats.tps.toFixed(1)}</dd>
                        </div>
                        {#each [{ label: "Average tick", micros: selectedStats.average }, { label: "95th percentile", micros: selectedStats.p95 }, { label: "Longest tick", micros: selectedStats.longest }] as { label, micros } (label)}
                            <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 bg-panel px-4 py-3">
                                <dt class="text-[0.8125rem] text-muted">{label}</dt>
                                <dd class="text-xl font-semibold tabular-nums" style:color={loadColor(micros)}>{ms(micros)}</dd>
                            </div>
                        {/each}
                        <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 bg-panel px-4 py-3">
                            <dt class="text-[0.8125rem] text-muted">Ticks over {tickMicros / 1000} ms</dt>
                            <dd class="text-xl font-semibold tabular-nums {selectedStats.slow ? 'text-magenta' : 'text-text'}">{selectedStats.slow.toLocaleString()}</dd>
                        </div>
                        {#each metrics as metric (metric.name)}
                            <div class="flex min-w-36 flex-1 flex-col-reverse gap-1 bg-panel px-4 py-3">
                                <dt class="text-[0.8125rem] text-muted">Peak {metric.name}</dt>
                                <dd class="text-xl font-semibold text-violet-light tabular-nums">{selectedStats.peaks[metric.index].toLocaleString()}</dd>
                            </div>
                        {/each}
                    </dl>
                {:else}
                    <p class="mt-4 text-muted">This region didn't tick in the chosen time.</p>
                {/if}
            </section>
        </div>
    </div>

    {#if samples && selected !== undefined}
        <CallTreeTab bind:kind bind:range embedded region={selected} {report} {samples} />
    {/if}
</div>

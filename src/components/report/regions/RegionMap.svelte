<script lang="ts">
    import type { RegionStats } from "@/lib/analysis/regions";
    import { formatClock } from "@/lib/format";
    import type { RegionSections, RegionSnapshot, Timeline } from "@/lib/report/sections/timeline";
    import RegionName from "../RegionName.svelte";

    interface Props {
        timeline: Timeline;
        snapshots: RegionSnapshot[];
        stats: RegionStats[];
        tickMicros: number;
        selected: number;
        at?: number;
        onSelect: (handle: number) => void;
    }

    let { timeline, snapshots, stats, tickMicros, selected, at = $bindable(), onSelect }: Props = $props();

    let width = $state(0);
    let hover = $state<{ handle: number; x: number; y: number }>();

    const index = $derived.by(() => {
        if (at !== undefined && at < snapshots.length) return at;
        const last = snapshots.findLastIndex((snapshot) => snapshot.regions.some((region) => region.handle === selected));
        return last < 0 ? snapshots.length - 1 : last;
    });
    const snapshot = $derived(snapshots[index]);
    const shown = $derived(snapshot.regions.find((region) => region.handle === hover?.handle) ?? snapshot.regions.find((region) => region.handle === selected));
    const ticks = $derived(stats.find((region) => region.handle === hover?.handle));
    const bounds = $derived(box(snapshots.flatMap((snapshot) => snapshot.regions)));

    function box(regions: RegionSections[]) {
        const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
        for (const { sectionX, sectionZ } of regions) {
            for (let i = 0; i < sectionX.length; i++) {
                box.left = Math.min(box.left, sectionX[i]);
                box.top = Math.min(box.top, sectionZ[i]);
                box.right = Math.max(box.right, sectionX[i] + 1);
                box.bottom = Math.max(box.bottom, sectionZ[i] + 1);
            }
        }
        return box;
    }

    function outline({ sectionX, sectionZ }: RegionSections) {
        return Array.from(sectionX, (x, i) => `M${x + 0.04},${sectionZ[i] + 0.04}h.92v.92h-.92z`).join("");
    }

    function load(handle: number) {
        const average = stats.find((region) => region.handle === handle)?.average ?? 0;
        return 0.3 + 0.7 * Math.min(1, average / tickMicros);
    }

    function blocks(region: RegionSections) {
        const { left, top, right, bottom } = box([region]);
        const size = 16 << timeline.sectionShift;
        return `${left * size}, ${top * size} to ${right * size - 1}, ${bottom * size - 1}`;
    }

    function regionAt(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()?.inverse());
        const x = Math.floor(point.x);
        const z = Math.floor(point.y);
        return snapshot.regions.find((region) => region.sectionX.some((sectionX, i) => sectionX === x && region.sectionZ[i] === z))?.handle;
    }

    function onPointerMove(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const handle = regionAt(event);
        const { left, top } = event.currentTarget.getBoundingClientRect();
        hover = handle === undefined ? undefined : { handle, x: event.clientX - left, y: event.clientY - top };
    }

    function onPointerDown(event: PointerEvent & { currentTarget: SVGSVGElement }) {
        const handle = regionAt(event);
        if (handle === undefined) return;
        at = index;
        onSelect(handle);
    }

    function ms(micros: number) {
        return `${(micros / 1000).toFixed(1)} ms`;
    }
</script>

<h3 class="mb-4 flex flex-wrap justify-between gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
    {#if shown}
        <span><span class="text-text"><RegionName handle={shown.handle} {timeline} /></span> covers {shown.sectionX.length} sections, blocks <span class="font-mono text-text">{blocks(shown)}</span></span>
    {:else}
        <span>This region wasn't around at {formatClock(snapshot.timeMicros)}</span>
    {/if}
    <span class="text-faint">Brighter regions took longer to tick</span>
</h3>

<div bind:clientWidth={width} class="relative">
    <svg aria-label="Region map" class="h-80 w-full {hover ? 'cursor-pointer' : ''}" onpointerdown={onPointerDown} onpointerleave={() => (hover = undefined)} onpointermove={onPointerMove} role="img" viewBox="{bounds.left} {bounds.top} {bounds.right - bounds.left} {bounds.bottom - bounds.top}">
        {#each snapshot.regions as region (region.handle)}
            <path class={region.handle === selected ? "fill-magenta stroke-magenta" : "fill-violet stroke-violet"} d={outline(region)} opacity={region.handle === hover?.handle ? 1 : load(region.handle)} vector-effect="non-scaling-stroke" />
        {/each}
    </svg>

    {#if hover}
        <div class="pointer-events-none absolute rounded-lg border border-line-strong bg-card px-3 py-2 whitespace-nowrap" style="top: {hover.y}px; {hover.x < width / 2 ? `left: ${hover.x + 12}px` : `right: ${width - hover.x + 12}px`}">
            <p><RegionName handle={hover.handle} {timeline} /></p>
            {#if ticks}
                <p class="font-semibold text-text">{ms(ticks.average)} average tick</p>
                <p class="text-muted">{ms(ticks.longest)} at the longest</p>
            {:else}
                <p class="text-muted">Didn't tick</p>
            {/if}
        </div>
    {/if}
</div>

{#if snapshots.length > 1}
    <label class="mt-4 flex items-center gap-4 font-mono text-[0.8125rem] text-muted">
        <input aria-label="Time on the map" class="w-full cursor-pointer accent-violet" max={snapshots.length - 1} min="0" oninput={(event) => (at = event.currentTarget.valueAsNumber)} type="range" value={index} />
        {formatClock(snapshot.timeMicros)}
    </label>
{/if}

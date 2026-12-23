<script lang="ts">
    import { buildCallTree, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
    import { frameName, TREE_GUIDES, TREE_STEP } from "@/lib/analysis/frame-name";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { hotPath, SMALLEST_SHARE, treeRows } from "@/lib/analysis/tree-rows";
    import { heat } from "@/lib/heat";
    import type { Samples } from "@/lib/report/sections/samples";
    import ChevronRight from "@lucide/svelte/icons/chevron-right";

    interface Props {
        samples: Samples;
        kind: SampleKind;
        source: number;
        threads: number[];
        of: number;
        perTick?: boolean;
        hideNative?: boolean;
        ticks?: number;
        range?: TimeRange;
        format: (value: number) => string;
    }

    let { samples, kind, source, threads, of, perTick = false, hideNative = true, ticks = 1, range, format }: Props = $props();

    const limit = 500;

    const tree = $derived(buildCallTree(samples, { kind, source, threads, gameThreadsOnly: false, fromMicros: range?.from, toMicros: range?.to, hideNative }));
    let open = $derived(new Set(hotPath(tree, ROOT)));
    const rows = $derived(treeRows(tree, open));

    function toggle(node: number) {
        open = new Set(open.has(node) ? [...open].filter((other) => other !== node) : [...open, ...hotPath(tree, node)]);
    }

    function share(value: number) {
        return of > 0 ? value / of : 0;
    }

    function percent(value: number) {
        const part = share(value);
        return part >= SMALLEST_SHARE ? `${(part * 100).toFixed(1)}%` : "";
    }

    function amount(value: number) {
        if (!perTick) return percent(value);
        return share(value) >= SMALLEST_SHARE ? format(value / ticks) : "";
    }

    function leftSource(node: number) {
        const here = samples.frames.source[tree.frame[node]];
        if (here === source) return undefined;
        const owner = samples.sources[here];
        return owner?.kind === "internals" ? "Server" : owner?.name;
    }
</script>

{#if rows.length}
    <ul class="min-w-max font-mono text-[0.8125rem] whitespace-nowrap">
        {#each rows.slice(0, limit) as { node, depth, leaf } (node)}
            {@const { pkg, raw, type, method, lambda } = frameName(samples, tree.frame[node])}
            {@const part = share(tree.totals[node])}
            {@const other = leftSource(node)}
            {@const parentOther = tree.parent[node] === ROOT ? undefined : leftSource(tree.parent[node])}
            <li>
                <button aria-expanded={leaf ? undefined : open.has(node)} class="group flex w-full items-center gap-3 rounded-md px-2 text-left transition-colors hover:bg-tint-strong {leaf ? '' : 'cursor-pointer'}" onclick={() => !leaf && toggle(node)} title="{raw}&#10;{format(tree.totals[node])} total, {format(tree.selfs[node])} self" type="button">
                    <span class="{perTick ? 'w-20' : 'w-14'} py-0.5 text-right font-medium tabular-nums" style:color={heat(part)}>{amount(tree.totals[node])}</span>
                    <span class="w-18 flex-none text-right text-faint tabular-nums">{format(tree.totals[node])}</span>
                    <span class="flex items-center self-stretch">
                        {#if depth}
                            <span aria-hidden="true" class="flex-none self-stretch" style:background={TREE_GUIDES} style:background-position="{TREE_STEP / 2}rem 0" style:width="{depth * TREE_STEP}rem"></span>
                        {/if}
                        <ChevronRight class="mr-1 size-3.5 flex-none text-faint transition-transform group-hover:text-muted {leaf ? 'invisible' : open.has(node) ? 'rotate-90' : ''}" />
                        <span class="py-0.5">
                            <span class="text-faint/70">{pkg}</span>{#if type}<span class="text-text">{type}</span>{#if lambda !== "wrapper"}<span class="text-faint">.</span>{/if}{/if}{#if lambda === "wrapper"}<span class="mx-1 rounded-sm bg-magenta/15 px-1 font-sans text-xs text-magenta" title="Lambda: the generated class that runs it">λ</span>{/if}<span class="text-violet-light">{method}</span>{#if lambda === "body"}<span class="ml-1 rounded-sm bg-magenta/15 px-1 font-sans text-xs text-magenta" title="Lambda body inside this method">λ</span>{/if}
                        </span>
                        {#if other && other !== parentOther}
                            <span class="ml-2 rounded-full bg-orange/15 px-2 font-sans text-xs text-orange">{other}</span>
                        {/if}
                    </span>
                </button>
            </li>
        {/each}
    </ul>
    {#if rows.length > limit}
        <p class="mt-2 px-2 text-[0.8125rem] text-faint">Only the first {limit.toLocaleString()} of {rows.length.toLocaleString()} lines are shown, collapse some to see more</p>
    {/if}
{:else}
    <p class="px-2 text-[0.8125rem] text-faint">Every call here is under 0.1%</p>
{/if}

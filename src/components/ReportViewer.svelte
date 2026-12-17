<script lang="ts">
    // import { buildCallTree, frameLabel, ROOT, type SampleKind } from "@/lib/analysis/call-tree";
    import type { ParsedReport } from "@/lib/report/report";
    import SiteHeader from "./layout/SiteHeader.svelte";
    import ReportHeader from "./report/ReportHeader.svelte";
    import ReportTabs from "./report/ReportTabs.svelte";
    import InfoTab from "./report/info/InfoTab.svelte";
    import { tabs, type TabId } from "./report/tabs";
    import { formatDuration } from "@/lib/format";
    import Clock from "@lucide/svelte/icons/clock";
    import FileIcon from "@lucide/svelte/icons/file";

    interface Props {
        name: string;
        report: ParsedReport;
    }

    let { name, report }: Props = $props();

    let active = $state<TabId>("info");
    const hasData = $derived(report.sections[tabs.find((tab) => tab.id === active)!.needs] !== undefined);

    const durationMs = $derived((report.sections.metadata?.durationMicros ?? 0) / 1000);

    /*
    const dump = $derived(JSON.stringify(report, toPlain, 2).replace(/\[\s+(-?[\d.e+-]+(?:,\s+-?[\d.e+-]+)*)\s+\]/g, (_, list: string) => `[${list.replace(/,\s+/g, ", ")}]`));

    const trees = $derived(report.sections.samples ? (["wall", "cpu"] as SampleKind[]).map((kind) => treeText(kind)) : []);

    function treeText(kind: SampleKind): string {
        const samples = report.sections.samples!;
        const tree = buildCallTree(samples, { kind });
        const lines = [`${kind} call tree, every game thread: ${tree.samples} samples, ${(tree.total / 1e6).toFixed(0)} ms`];
        const walk = (node: number, depth: number) => {
            for (let j = tree.childStart[node]; j < tree.childStart[node + 1]; j++) {
                const child = tree.children[j];
                const share = tree.totals[child] / tree.total;
                if (share < 0.01 || lines.length > 500) return;
                const self = tree.selfs[child] / tree.total;
                lines.push(`${(share * 100).toFixed(1).padStart(5)}%  self ${(self * 100).toFixed(1).padStart(5)}%  ${(tree.totals[child] / 1e6).toFixed(0).padStart(7)} ms  ${"  ".repeat(depth)}${frameLabel(samples, tree.frame[child])}`);
                walk(child, depth + 1);
            }
        };
        walk(ROOT, 0);
        return lines.join("\n");
    }

    function toPlain(_key: string, value: unknown): unknown {
        if (value instanceof Uint8Array) return `${value.length} bytes`;
        if (ArrayBuffer.isView(value)) return Array.from(value as Float64Array);
        if (value instanceof Map) return Object.fromEntries(value);
        if (typeof value === "bigint") return value.toString();
        if (typeof value === "number" && !Number.isFinite(value)) return String(value);
        return value;
    }
    */
</script>

<svelte:head>
    <title>{name} · Amethyst Viewer</title>
</svelte:head>

<SiteHeader>
    <span aria-hidden="true" class="-mx-4 h-6 w-px flex-none bg-line-strong"></span>
    <div class="flex h-9 min-w-0 items-center gap-3 rounded-lg border border-tint-line bg-tint px-3">
        <FileIcon class="size-4 flex-none text-violet-light" />
        <span class="-ml-1 min-w-0 truncate font-mono text-text underline decoration-[0.5px] underline-offset-4">{name}</span>
        {#if durationMs > 0}
            <span aria-hidden="true" class="h-4 w-px flex-none bg-tint-line"></span>
            <span class="inline-flex flex-none items-center gap-2 whitespace-nowrap text-text">
                <Clock class="size-4 text-violet-light" />
                {formatDuration(durationMs)}
            </span>
        {/if}
    </div>
    {#snippet info()}
        <ReportHeader metadata={report.sections.metadata} />
    {/snippet}
</SiteHeader>

<main class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-6 sm:px-6 lg:px-8">
    <ReportTabs {active} onSelect={(id) => (active = id)} {tabs} />
    {#if !hasData}
        <p class="py-16 text-center text-muted">Nothing to display</p>
    {:else if active === "info"}
        <InfoTab {report} />
    {/if}
    <!--
    {#each trees as tree, i (i)}
        <pre class="mb-8 font-mono text-xs">{tree}</pre>
    {/each}
    <pre class="font-mono text-xs whitespace-pre-wrap">{dump}</pre>
    -->
</main>

<script lang="ts">
    import type { SampleKind } from "@/lib/analysis/call-tree";
    import { isModded } from "@/lib/analysis/source-shares";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import type { ParsedReport } from "@/lib/report/report";
    import SiteHeader from "./layout/SiteHeader.svelte";
    import ReportHeader from "./report/ReportHeader.svelte";
    import ReportTabs from "./report/ReportTabs.svelte";
    import InfoTab from "./report/info/InfoTab.svelte";
    import CallTreeTab from "./report/call-tree/CallTreeTab.svelte";
    import TimelineTab from "./report/timeline/TimelineTab.svelte";
    import RegionsTab from "./report/regions/RegionsTab.svelte";
    import MemoryTab from "./report/memory/MemoryTab.svelte";
    import NetworkTab from "./report/network/NetworkTab.svelte";
    import PluginsTab from "./report/plugins/PluginsTab.svelte";
    import ThreadsTab from "./report/threads/ThreadsTab.svelte";
    import ConfigsTab from "./report/configs/ConfigsTab.svelte";
    import DebugDump from "./report/debug/DebugDump.svelte";
    import { tabs, type TabId } from "./report/tabs";
    import { formatDuration } from "@/lib/format";
    import Clock from "@lucide/svelte/icons/clock";
    import FileIcon from "@lucide/svelte/icons/file";
    import X from "@lucide/svelte/icons/x";

    interface Props {
        name: string;
        report: ParsedReport;
        onClose: () => void;
    }

    let { name, report, onClose }: Props = $props();

    let active = $state<TabId>("info");
    let range = $state<TimeRange>();
    let region = $state<number>();
    let plugin = $state<number>();
    let kind = $state<SampleKind>("wall");
    let configFile = $state<string>();
    let configQuery = $state("");
    const showDebug = false;
    const hasData = $derived(report.sections[tabs.find((tab) => tab.id === active)!.needs] !== undefined);

    const modded = $derived(report.sections.samples !== undefined && isModded(report.sections.samples));
    const durationMs = $derived((report.sections.metadata?.durationMicros ?? 0) / 1000);

    function openPlugin(source: number) {
        plugin = source;
        region = undefined;
        active = "call-tree";
    }
</script>

<svelte:head>
    <title>{name} · Amethyst Viewer</title>
</svelte:head>

<SiteHeader onHome={onClose}>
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
    {#snippet end()}
        <button aria-label="Close the report" class="-ml-5 flex size-9 flex-none cursor-pointer items-center justify-center rounded-lg border border-tint-line bg-tint text-muted transition-colors hover:bg-tint-strong hover:text-text" onclick={onClose} title="Close" type="button">
            <X class="size-4.5" />
        </button>
    {/snippet}
</SiteHeader>

<main class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-6 sm:px-6 lg:px-8">
    <ReportTabs {active} {modded} onSelect={(id) => (active = id)} {tabs} />
    {#if !hasData}
        <p class="py-16 text-center text-muted">Nothing to display</p>
    {:else if active === "info"}
        <InfoTab {report} />
    {:else if active === "call-tree" && report.sections.samples}
        <CallTreeTab bind:kind bind:plugin bind:range bind:region {report} samples={report.sections.samples} />
    {:else if active === "timeline" && report.sections.timeline}
        <TimelineTab bind:range bind:region {report} timeline={report.sections.timeline} />
    {:else if active === "regions" && report.sections.timeline}
        <RegionsTab bind:range {report} timeline={report.sections.timeline} />
    {:else if active === "memory"}
        <MemoryTab bind:range {report} />
    {:else if active === "network" && report.sections.network}
        <NetworkTab bind:range network={report.sections.network} {report} />
    {:else if active === "plugins" && report.sections.samples}
        <PluginsTab bind:kind bind:range onOpen={openPlugin} samples={report.sections.samples} />
    {:else if active === "threads" && report.sections.samples}
        <ThreadsTab bind:range {report} samples={report.sections.samples} />
    {:else if active === "configs"}
        <ConfigsTab bind:picked={configFile} bind:query={configQuery} {report} />
    {/if}
    {#if showDebug && hasData}
        <DebugDump {report} tab={active} />
    {/if}
</main>

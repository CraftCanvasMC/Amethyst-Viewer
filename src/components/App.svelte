<script lang="ts">
    import type { ParsedReport } from "@/lib/report/report";

    import OpenReport from "./OpenReport.svelte";
    import ReportViewer from "./ReportViewer.svelte";

    let loaded = $state.raw<{ name: string; report: ParsedReport } | null>(null);
</script>

{#if loaded}
    <ReportViewer name={loaded.name} report={loaded.report} />
{:else}
    <OpenReport onLoaded={(name, report) => (loaded = { name, report })} />
{/if}

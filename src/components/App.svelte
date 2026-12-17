<script lang="ts">
    import { loadReport, type ParsedReport } from "@/lib/report/report";
    import { forgetReport, saveReport, savedReport } from "@/lib/report/saved";
    import { onMount } from "svelte";

    import OpenReport from "./OpenReport.svelte";
    import ReportViewer from "./ReportViewer.svelte";

    let loaded = $state.raw<{ name: string; report: ParsedReport } | null>(null);
    let restoring = $state(true);

    onMount(async () => {
        try {
            const file = await savedReport();
            if (file) loaded = { name: file.name, report: await loadReport(file) };
        } catch {
            forgetReport().catch(() => {});
        }
        restoring = false;
    });

    function open(file: File, report: ParsedReport) {
        loaded = { name: file.name, report };
        saveReport(file).catch(() => {});
    }

    function close() {
        loaded = null;
        forgetReport().catch(() => {});
    }
</script>

{#if loaded}
    <ReportViewer name={loaded.name} onClose={close} report={loaded.report} />
{:else if !restoring}
    <OpenReport onLoaded={open} />
{/if}

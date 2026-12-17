<script lang="ts">
    import type { TabId } from "@/components/report/tabs";
    import { debugDumps } from "@/lib/report/debug";
    import type { ParsedReport } from "@/lib/report/report";

    interface Props {
        report: ParsedReport;
        tab: TabId;
    }

    let { report, tab }: Props = $props();

    const dumps = $derived(debugDumps(report, tab));
</script>

{#each dumps as dump (dump.title)}
    <section class="flex flex-col gap-2">
        <h3 class="font-mono text-xs text-muted">{dump.title}</h3>
        <pre class="overflow-auto rounded-lg border border-line bg-panel/70 p-3 font-mono text-xs">{dump.text}</pre>
    </section>
{/each}

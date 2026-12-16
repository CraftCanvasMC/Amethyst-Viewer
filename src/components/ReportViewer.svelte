<script lang="ts">
    import type { ParsedReport } from "@/lib/report/report";

    interface Props {
        name: string;
        report: ParsedReport;
    }

    let { name }: Props = $props();
</script>

<svelte:head>
    <title>{name} · Amethyst Viewer</title>
</svelte:head>

<main class="p-8">
    <p>Loaded!</p>
</main>

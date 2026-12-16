<script lang="ts">
    import type { ParsedReport } from "@/lib/report/report";

    interface Props {
        name: string;
        report: ParsedReport;
    }

    let { name, report }: Props = $props();

    const dump = $derived(JSON.stringify(report, toPlain, 2).replace(/\[\s+(-?[\d.e+-]+(?:,\s+-?[\d.e+-]+)*)\s+\]/g, (_, list: string) => `[${list.replace(/,\s+/g, ", ")}]`));

    function toPlain(_key: string, value: unknown): unknown {
        if (value instanceof Uint8Array) return `${value.length} bytes`;
        if (ArrayBuffer.isView(value)) return Array.from(value as Float64Array);
        if (value instanceof Map) return Object.fromEntries(value);
        if (typeof value === "bigint") return value.toString();
        if (typeof value === "number" && !Number.isFinite(value)) return String(value);
        return value;
    }
</script>

<svelte:head>
    <title>{name} · Amethyst Viewer</title>
</svelte:head>

<main class="p-8">
    <pre class="font-mono text-xs whitespace-pre-wrap">{dump}</pre>
</main>

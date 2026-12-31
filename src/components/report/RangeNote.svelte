<script lang="ts">
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatClock } from "@/lib/format";

    interface Props {
        range?: TimeRange;
        text: string;
    }

    let { range = $bindable(), text }: Props = $props();

    const precise = $derived(!!range && range.to - range.from < 10_000_000);
</script>

{#if range}
    <div class="-mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-mint-bg px-4 py-2.5 text-[0.8125rem]">
        <p class="text-text">{text} <span class="font-mono font-medium text-mint tabular-nums">{formatClock(range.from, precise)} – {formatClock(range.to, precise)}</span> of the profile</p>
        <button class="cursor-pointer rounded-md bg-mint px-3 py-1 text-xs font-semibold text-ground transition-opacity hover:opacity-90" onclick={() => (range = undefined)} type="button">Whole profile</button>
    </div>
{/if}

<script lang="ts">
    import type { Metadata } from "@/lib/report/sections/metadata";
    import { sourceLabel } from "@/lib/report/started-by";
    import PlayerHead from "./PlayerHead.svelte";

    interface Props {
        metadata?: Metadata;
    }

    let { metadata }: Props = $props();

    const taken = $derived(metadata && metadata.startEpochMillis > 0 ? new Date(metadata.startEpochMillis).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : undefined);
</script>

<div class="hidden items-center gap-2 text-[0.8125rem] whitespace-nowrap text-muted md:flex">
    {#if taken}
        <span class="hidden h-8 items-center gap-1.5 rounded-md bg-card px-2.5 tabular-nums lg:inline-flex">
            <span aria-hidden="true" class="icon-[mingcute--calendar-2-fill] size-4 text-faint"></span>
            {taken}
        </span>
    {/if}
    {#if metadata?.startedBy}
        <span class="inline-flex h-8 items-center gap-2 rounded-md bg-card px-2.5 text-text">
            <PlayerHead size="calc(20px * 115 / 120)" startedBy={metadata.startedBy} />
            {sourceLabel(metadata.startedBy)}
        </span>
    {/if}
    <span aria-hidden="true" class="mx-1 h-4 w-px bg-line"></span>
</div>

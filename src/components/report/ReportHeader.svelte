<script lang="ts">
    import type { Metadata } from "@/lib/report/sections/metadata";
    import { sourceLabel } from "@/lib/report/started-by";
    import Calendar from "@lucide/svelte/icons/calendar";
    import PlayerHead from "./PlayerHead.svelte";

    interface Props {
        metadata?: Metadata;
    }

    let { metadata }: Props = $props();

    const taken = $derived(metadata && metadata.startEpochMillis > 0 ? new Date(metadata.startEpochMillis).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : undefined);
</script>

<div class="hidden items-center gap-4 whitespace-nowrap text-text md:flex">
    {#if taken}
        <span class="hidden items-center gap-2 lg:inline-flex">
            <Calendar class="size-4 text-violet-light" />
            {taken}
        </span>
    {/if}
    {#if metadata?.startedBy}
        <span class="inline-flex items-center gap-2">
            <PlayerHead size="calc(24px * 115 / 120)" startedBy={metadata.startedBy} />
            {sourceLabel(metadata.startedBy)}
        </span>
    {/if}
    <span aria-hidden="true" class="h-4 w-px bg-tint-line"></span>
</div>

<script lang="ts">
    import type { Metadata } from "@/lib/report/sections/metadata";
    import Calendar from "@lucide/svelte/icons/calendar";

    interface Props {
        metadata?: Metadata;
    }

    let { metadata }: Props = $props();

    const taken = $derived(metadata && metadata.startEpochMillis > 0 ? new Date(metadata.startEpochMillis).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : undefined);
    const player = $derived(metadata?.startedBy === "Server" ? "CONSOLE" : metadata?.startedBy);
    const source = $derived(player === "CONSOLE" ? "Console" : player);
</script>

<div class="hidden items-center gap-4 whitespace-nowrap text-text md:flex">
    {#if taken}
        <span class="hidden items-center gap-2 lg:inline-flex">
            <Calendar class="size-4 text-violet-light" />
            {taken}
        </span>
    {/if}
    {#if source}
        <span class="inline-flex items-center gap-2">
            <img alt="" class="block size-[calc(32px*115/120)] flex-none rounded-sm [image-rendering:pixelated]" height="32" src="https://mc-heads.net/avatar/{encodeURIComponent(player!)}/8{player === 'CONSOLE' ? '/nohelm' : ''}" width="32" />
            {source}
        </span>
    {/if}
    <span aria-hidden="true" class="h-4 w-px bg-tint-line"></span>
</div>

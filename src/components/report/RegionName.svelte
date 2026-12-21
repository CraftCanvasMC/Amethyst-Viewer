<script lang="ts">
    import { GLOBAL_HANDLE, type Timeline } from "@/lib/report/sections/timeline";

    interface Props {
        handle: number;
        timeline?: Timeline;
    }

    let { handle, timeline }: Props = $props();

    const world = $derived(timeline?.worlds[timeline.handlesById.get(handle)?.world ?? -1]);
</script>

{#if handle === GLOBAL_HANDLE}
    Global
{:else if handle < 0}
    <span class="text-muted">Not in a region</span>
{:else}
    <span class="font-console text-[0.9375rem]">{world?.key}</span> <span class="text-faint">#{handle}</span>
{/if}

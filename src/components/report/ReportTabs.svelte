<script lang="ts">
    import type { Tab, TabId } from "./tabs";

    interface Props {
        tabs: readonly Tab[];
        active: TabId;
        modded: boolean;
        onSelect: (id: TabId) => void;
    }

    let { tabs, active, modded, onSelect }: Props = $props();
</script>

<nav aria-label="Report" class="flex border-b border-line">
    {#each tabs as tab (tab.id)}
        <button aria-current={tab.id === active ? "page" : undefined} class="-mb-px flex h-11 flex-none cursor-pointer items-center gap-2 border-b-2 px-4 whitespace-nowrap transition-colors {tab.id === active ? 'border-magenta text-text' : 'border-transparent text-muted hover:text-text'}" onclick={() => onSelect(tab.id)} type="button">
            <tab.icon class="size-4 {tab.id === active ? 'text-magenta' : ''}" />
            {tab.id === "plugins" && modded ? "Mods" : tab.label}
        </button>
    {/each}
</nav>

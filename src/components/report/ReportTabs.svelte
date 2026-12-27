<script lang="ts">
    import Select from "../ui/Select.svelte";
    import type { Tab, TabId } from "./tabs";

    interface Props {
        tabs: readonly Tab[];
        active: TabId;
        modded: boolean;
        onSelect: (id: TabId) => void;
    }

    let { tabs, active, modded, onSelect }: Props = $props();

    const name = (tab: Tab) => (tab.id === "plugins" && modded ? "Mods" : tab.label);
    const current = $derived(tabs.find((tab) => tab.id === active));
</script>

<nav aria-label="Report" class="hidden items-center gap-1 rounded-lg border border-line bg-panel p-1 lg:flex">
    {#each tabs as tab (tab.id)}
        <button aria-current={tab.id === active ? "page" : undefined} class="flex h-9 flex-none cursor-pointer items-center gap-2 rounded-md px-3.5 text-sm font-medium whitespace-nowrap transition-colors {tab.id === active ? 'bg-violet text-ground' : 'text-muted hover:bg-card hover:text-text'}" onclick={() => onSelect(tab.id)} type="button">
            <span aria-hidden="true" class="{tab.icon} size-4 {tab.id === active ? 'text-ground' : 'text-faint'}"></span>
            {name(tab)}
        </button>
    {/each}
</nav>

<nav aria-label="Report" class="lg:hidden">
    <Select class="w-full" label="Report section" onChange={onSelect} options={tabs.map((tab) => ({ value: tab.id, label: name(tab) }))} value={active}>
        {#snippet icon()}
            {#if current}<span aria-hidden="true" class="{current.icon} size-4 flex-none text-violet-light"></span>{/if}
        {/snippet}
    </Select>
</nav>

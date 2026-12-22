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

<nav aria-label="Report" class="hidden border-b border-line lg:flex">
    {#each tabs as tab (tab.id)}
        <button aria-current={tab.id === active ? "page" : undefined} class="-mb-px flex h-11 flex-none cursor-pointer items-center gap-2 border-b-2 px-4 whitespace-nowrap transition-colors {tab.id === active ? 'border-magenta text-text' : 'border-transparent text-muted hover:text-text'}" onclick={() => onSelect(tab.id)} type="button">
            <tab.icon class="size-4 {tab.id === active ? 'text-magenta' : ''}" />
            {name(tab)}
        </button>
    {/each}
</nav>

<nav aria-label="Report" class="lg:hidden">
    <Select class="w-full" label="Report section" onChange={onSelect} options={tabs.map((tab) => ({ value: tab.id, label: name(tab) }))} value={active}>
        {#snippet icon()}
            {#if current}<current.icon class="size-4 flex-none text-magenta" />{/if}
        {/snippet}
    </Select>
</nav>

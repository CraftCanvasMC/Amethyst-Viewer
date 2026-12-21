<script lang="ts">
    import type { SampleKind } from "@/lib/analysis/call-tree";
    import { sourceMethods, sourceShares } from "@/lib/analysis/source-shares";
    import type { TimeRange } from "@/lib/analysis/time-range";
    import { formatBytes, formatNanos } from "@/lib/format";
    import type { Samples } from "@/lib/report/sections/samples";
    import RangeNote from "../RangeNote.svelte";
    import ClassShareList from "../memory/ClassShareList.svelte";

    interface Props {
        samples: Samples;
        range?: TimeRange;
    }

    let { samples, range = $bindable() }: Props = $props();

    const kinds: { id: SampleKind; label: string; of: string }[] = [
        { id: "wall", label: "Wall", of: "wall time" },
        { id: "cpu", label: "CPU", of: "cpu time" },
        { id: "allocation", label: "Allocations", of: "allocated memory" },
        { id: "lock", label: "Locks", of: "time blocked on locks" },
    ];

    let view = $state(kinds[0]);
    let picked = $state<number>();

    const shares = $derived(sourceShares(samples, samples[view.id], range));
    const plugins = $derived(
        samples.sources
            .map((source, index) => ({ ...source, index, value: shares.sources[index] }))
            .filter((source) => source.kind !== "internals" && (source.kind !== "library" || source.value > 0))
            .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    );
    const selected = $derived(plugins.find((plugin) => plugin.index === picked) ?? plugins[0]);
    const methods = $derived(selected && sourceMethods(samples, shares, selected.index));
    const spent = $derived(plugins.reduce((total, plugin) => total + plugin.value, 0));

    const stats = $derived([
        { value: String(plugins.filter((plugin) => plugin.kind !== "library").length), label: "plugins" },
        { value: percent(spent), label: `of the ${view.of} is from plugins` },
        { value: format(spent), label: `of ${format(shares.total)} sampled` },
    ]);

    function percent(value: number) {
        const share = shares.total > 0 ? value / shares.total : 0;
        return share > 0 && share < 0.001 ? "<0.1%" : `${(share * 100).toFixed(1)}%`;
    }

    function format(value: number) {
        return view.id === "allocation" ? formatBytes(value) : formatNanos(value);
    }
</script>

<div class="flex flex-col gap-8">
    <div class="-mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <h2 class="pl-1 text-2xl font-semibold tracking-tight">Plugins</h2>
        {#if plugins.length}
            <div aria-label="Samples to show" class="flex rounded-lg border border-line bg-card p-0.5 text-[0.8125rem]" role="group">
                {#each kinds.filter((kind) => samples[kind.id].enabled) as kind (kind.id)}
                    <button aria-pressed={kind.id === view.id} class="cursor-pointer rounded-md px-3 py-1 transition-colors {kind.id === view.id ? 'bg-tint-strong text-text' : 'text-muted hover:text-text'}" onclick={() => (view = kind)} type="button">{kind.label}</button>
                {/each}
            </div>
        {/if}
    </div>

    {#if selected}
        <dl class="flex flex-wrap gap-px overflow-hidden rounded-xl border border-line bg-line">
            {#each stats as stat (stat.label)}
                <div class="flex min-w-40 flex-1 flex-col-reverse gap-1 bg-panel px-4 py-3.5">
                    <dt class="text-muted">{stat.label}</dt>
                    <dd class="text-xl font-semibold tracking-tight text-violet-light">{stat.value}</dd>
                </div>
            {/each}
        </dl>

        <RangeNote bind:range text="Everything here only counts" />

        <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <section aria-label="Plugins" class="rounded-2xl border border-line bg-panel/70 p-6">
                <h3 class="mb-4 text-[0.8125rem] text-muted">Each plugin, with the server code it called</h3>
                <ul class="-mx-3 flex max-h-160 flex-col gap-1 overflow-y-auto">
                    {#each plugins as plugin (plugin.index)}
                        <li>
                            <button aria-pressed={plugin === selected} class="flex w-full cursor-pointer flex-col gap-1.5 rounded-lg px-3 py-2 text-left transition-colors {plugin === selected ? 'bg-tint' : 'hover:bg-card'}" onclick={() => (picked = plugin.index)} type="button">
                                <span class="flex w-full justify-between gap-x-4">
                                    <span class="min-w-0 truncate {plugin.value ? 'text-text' : 'text-faint'}">{plugin.name} <span class="text-[0.8125rem] text-faint">{plugin.version}{plugin.kind === "library" ? " library" : ""}</span></span>
                                    <span class="flex-none text-muted">{plugin.value ? `${percent(plugin.value)} · ${format(plugin.value)}` : "–"}</span>
                                </span>
                                <span class="block h-2 w-full overflow-hidden rounded-full bg-line">
                                    <span class="block h-full rounded-full bg-violet" style:width="{plugins[0].value ? (plugin.value / plugins[0].value) * 100 : 0}%"></span>
                                </span>
                            </button>
                        </li>
                    {/each}
                </ul>
            </section>

            <div class="flex min-w-0 flex-col gap-6">
                {#if selected.description || selected.authors.length}
                    <section aria-label="About {selected.name}" class="rounded-2xl border border-line bg-panel/70 p-6">
                        <h3 class="text-text">{selected.name} <span class="text-faint">{selected.version}</span></h3>
                        {#if selected.description}
                            <p class="mt-1 text-muted">{selected.description}</p>
                        {/if}
                        {#if selected.authors.length}
                            <p class="mt-1 text-[0.8125rem] text-faint">by {selected.authors.join(", ")}</p>
                        {/if}
                    </section>
                {/if}
                <ClassShareList bar="bg-magenta" empty="Nothing from {selected.name} was sampled" {format} shares={methods} title="Hottest methods in {selected.name}" />
            </div>
        </div>
    {:else}
        <p class="rounded-2xl border border-line bg-panel/70 p-6 text-muted">This report doesn't list any plugins</p>
    {/if}
</div>

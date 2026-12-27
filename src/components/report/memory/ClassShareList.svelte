<script lang="ts">
    import type { ClassShares } from "@/lib/analysis/class-shares";

    interface Props {
        title: string;
        shares?: ClassShares;
        empty: string;
        format: (value: number) => string;
        bar: string;
    }

    let { title, shares, empty, format, bar }: Props = $props();

    function split(name: string) {
        const nested = name.indexOf("$");
        const dot = Math.max(name.lastIndexOf(".", nested < 0 ? name.length : nested), name.indexOf(":"));
        return { pkg: name.slice(0, dot + 1), simple: name.slice(dot + 1) };
    }

    function percent(share: number) {
        return share >= 0.001 ? `${(share * 100).toFixed(1)}%` : "<0.1%";
    }
</script>

<section aria-label={title} class="rounded-lg border border-line bg-panel p-5">
    <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-xs font-medium tracking-wider text-faint uppercase">
        <span>{title}</span>
        {#if shares?.total}
            <span class="font-normal tracking-normal text-muted normal-case tabular-nums">{format(shares.total)} in total</span>
        {/if}
    </h3>
    {#if shares?.classes.length}
        <ul class="-mr-2 flex max-h-112 flex-col gap-3.5 overflow-y-auto pr-2">
            {#each shares.classes as entry (entry.name)}
                {@const name = split(entry.name)}
                <li class="flex flex-col gap-1.5">
                    <p class="flex justify-between gap-x-4">
                        <span class="flex min-w-0 font-mono text-[0.8125rem]" title={entry.name}>
                            <span class="truncate text-faint">{name.pkg}</span>
                            <span class="max-w-full flex-none truncate text-text">{name.simple}</span>
                        </span>
                        <span class="flex-none text-[0.8125rem] text-muted tabular-nums">{percent(entry.value / shares.total)} · {format(entry.value)}</span>
                    </p>
                    <div class="h-1.5 overflow-hidden rounded-xs bg-card">
                        <div class="h-full rounded-xs {bar}" style:width="{(entry.value / shares.classes[0].value) * 100}%"></div>
                    </div>
                </li>
            {/each}
        </ul>
    {:else}
        <p class="text-muted">{empty}</p>
    {/if}
</section>

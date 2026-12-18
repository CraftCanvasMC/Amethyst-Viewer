<script lang="ts">
    import type { ParsedReport } from "@/lib/report/report";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import ChevronRight from "@lucide/svelte/icons/chevron-right";
    import ChevronUp from "@lucide/svelte/icons/chevron-up";
    import Search from "@lucide/svelte/icons/search";
    import X from "@lucide/svelte/icons/x";
    import { tick } from "svelte";

    interface Props {
        report: ParsedReport;
        picked?: string;
        query?: string;
    }

    interface Line {
        path: string;
        key: string;
        value: unknown;
    }

    let { report, picked = $bindable(), query = $bindable("") }: Props = $props();

    let finding = $state(false);
    let find = $state("");
    let current = $state(0);
    let landed = $state<string>();
    let findInput = $state<HTMLInputElement>();

    const files = $derived(
        (report.sections.configs?.files ?? []).map((file) => {
            const slash = file.path.lastIndexOf("/");
            const lines = isSection(file.value) ? flatten(file.value) : [];
            return { ...file, dir: file.path.slice(0, slash + 1), name: file.path.slice(slash + 1), lines, settings: lines.filter((line) => !isSection(line.value)) };
        })
    );
    const file = $derived(files.find((file) => file.path === picked) ?? files[0]);

    const needle = $derived(query.trim().toLowerCase());
    const found = $derived(files.map((file) => (needle ? file.settings.filter((line) => has(line.path, needle) || has(show(line.value), needle)) : [])));
    const total = $derived(found.reduce((sum, lines) => sum + lines.length, 0));

    const findNeedle = $derived(finding ? find.trim().toLowerCase() : "");
    const hits = $derived(findNeedle && file ? file.lines.filter((line) => has(line.key, findNeedle) || (!isSection(line.value) && has(show(line.value), findNeedle))).map((line) => line.path) : []);
    const at = $derived(Math.min(current, hits.length - 1));
    const focused = $derived(hits[at] ?? landed);

    $effect(() => {
        const line = focused && document.getElementById(`setting-${focused}`);
        if (!line) return;
        let section = line.closest("details");
        while (section) {
            section.open = true;
            section = section.parentElement!.closest("details");
        }
        line.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    function open(path: string, setting?: string) {
        picked = path;
        query = "";
        current = 0;
        landed = setting;
        if (setting) finding = false;
    }

    async function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") finding = false;
        if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "f" || !file || needle) return;
        event.preventDefault();
        finding = true;
        landed = undefined;
        await tick();
        findInput?.focus();
        findInput?.select();
    }

    function step(by: number) {
        if (hits.length) current = (at + by + hits.length) % hits.length;
    }

    function flatten(section: Record<string, unknown>, prefix = ""): Line[] {
        return Object.entries(section).flatMap(([key, value]) => [{ path: prefix + key, key, value }, ...(isSection(value) ? flatten(value, `${prefix}${key}.`) : [])]);
    }

    function isSection(value: unknown): value is Record<string, unknown> {
        return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0;
    }

    function has(text: string, needle: string) {
        return text.toLowerCase().includes(needle);
    }

    function parts(text: string, needle: string) {
        return needle ? text.split(new RegExp(`(${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "i")) : [text];
    }

    function show(value: unknown): string {
        if (Array.isArray(value)) return `[${value.map(show).join(", ")}]`;
        if (value && typeof value === "object") return JSON.stringify(value);
        return value === "" ? '""' : String(value);
    }

    function tone(value: unknown) {
        const text = show(value);
        if (value === null || text === '""' || text === "[]" || text === "{}") return "text-faint";
        if (text === "true" || text === "false") return "text-orange";
        return isNaN(Number(text)) ? "text-text" : "text-sky";
    }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex flex-col gap-8">
    <h2 class="-mb-4 pl-1 text-2xl font-semibold tracking-tight">Server Configs</h2>

    {#if file}
        <div class="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <div class="flex flex-col gap-3">
                <label class="flex items-center gap-2.5 rounded-xl border border-line bg-panel/70 px-3 transition-colors focus-within:border-tint-line">
                    <Search class="size-4 flex-none text-faint" />
                    <input aria-label="Search all settings" bind:value={query} class="h-10 w-full bg-transparent placeholder:text-faint focus-visible:outline-none" placeholder="Search all settings" type="search" />
                </label>
                <nav aria-label="Config files" class="flex flex-col gap-1 rounded-2xl border border-line bg-panel/70 p-2 max-lg:max-h-80 max-lg:overflow-y-auto">
                    {#each files as entry, i (entry.path)}
                        {@const selected = !needle && entry === file}
                        {@const count = needle ? found[i].length : entry.settings.length}
                        <button aria-current={selected ? "true" : undefined} class="flex cursor-pointer items-start justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors {selected ? 'bg-tint' : 'hover:bg-card'} {needle && !count ? 'opacity-40' : ''}" onclick={() => open(entry.path)} type="button">
                            <span class="min-w-0">
                                <span class="block {selected ? 'text-violet-light' : 'text-text'}">{entry.name}</span>
                                {#if entry.dir}
                                    <span class="block font-mono text-xs text-faint">{@render folder(entry.dir)}</span>
                                {/if}
                            </span>
                            <span class="text-[0.8125rem] {needle && count ? 'text-violet-light' : 'text-faint'}">{count}</span>
                        </button>
                    {/each}
                </nav>
            </div>

            {#if needle}
                <section aria-label="Search results" class="rounded-2xl border border-line bg-panel/70 p-6">
                    <h3 class="mb-4 text-[0.8125rem] text-muted">{total} {total === 1 ? "setting matches" : "settings match"} “{query.trim()}”</h3>
                    <div class="flex flex-col gap-5 font-mono text-[0.8125rem]/relaxed">
                        {#each files as entry, i (entry.path)}
                            {#if found[i].length}
                                <div class="flex flex-col">
                                    <button class="mb-1 w-fit cursor-pointer text-left text-faint hover:text-text" onclick={() => open(entry.path)} type="button">{@render folder(entry.dir)}<span class="text-text">{entry.name}</span></button>
                                    {#each found[i] as line (line.path)}
                                        <button class="-mx-2 cursor-pointer rounded-md px-2 text-left transition-colors hover:bg-card" onclick={() => open(entry.path, line.path)} type="button">
                                            <span class="text-muted">{@render marked(line.path, needle)}:</span>
                                            <span class="wrap-anywhere {tone(line.value)}">{@render marked(show(line.value), needle)}</span>
                                        </button>
                                    {/each}
                                </div>
                            {/if}
                        {/each}
                    </div>
                </section>
            {:else}
                <section aria-label={file.path} class="rounded-2xl border border-line bg-panel/70 p-6">
                    {#if finding}
                        <div class="sticky top-22 z-10 h-0">
                            <div class="absolute -top-3 -right-3 flex items-center max-sm:-left-3 gap-0.5 rounded-lg border border-line-strong bg-card py-1 pr-1 pl-3 shadow-xl shadow-black/40 transition-colors focus-within:border-tint-line">
                                <input aria-label="Find in this file" bind:this={findInput} bind:value={find} class="w-40 min-w-0 grow bg-transparent font-mono text-[0.8125rem] placeholder:font-sans placeholder:text-faint focus-visible:outline-none" oninput={() => (current = 0)} onkeydown={(event) => event.key === "Enter" && step(event.shiftKey ? -1 : 1)} placeholder="Find in file" />
                                <span class="min-w-14 px-1 text-right text-[0.8125rem] whitespace-nowrap text-faint">{findNeedle ? (hits.length ? `${at + 1} of ${hits.length}` : "none") : ""}</span>
                                <button aria-label="Previous match" class="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-line hover:text-text" onclick={() => step(-1)} type="button"><ChevronUp class="size-4" /></button>
                                <button aria-label="Next match" class="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-line hover:text-text" onclick={() => step(1)} type="button"><ChevronDown class="size-4" /></button>
                                <button aria-label="Close find" class="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-line hover:text-text" onclick={() => (finding = false)} type="button"><X class="size-4" /></button>
                            </div>
                        </div>
                    {/if}
                    <h3 class="mb-4 flex flex-wrap justify-between gap-x-4 text-[0.8125rem] text-muted">
                        <span class="font-mono"><span class="text-faint">{@render folder(file.dir)}</span><span class="text-text">{file.name}</span></span>
                        <span>{file.settings.length} {file.settings.length === 1 ? "setting" : "settings"}</span>
                    </h3>
                    <div class="font-mono text-[0.8125rem]/relaxed">
                        {#if isSection(file.value)}
                            {#key file}
                                {@render tree(file.value, "")}
                            {/key}
                        {:else}
                            <pre class="break-all whitespace-pre-wrap">{file.json}</pre>
                        {/if}
                    </div>
                </section>
            {/if}
        </div>
    {:else}
        <p class="text-muted">No config files were packaged with this report</p>
    {/if}
</div>

{#snippet tree(section: Record<string, unknown>, prefix: string)}
    {#each Object.entries(section) as [key, value] (key)}
        {@const path = prefix + key}
        {#if isSection(value)}
            <details open>
                <summary class="flex w-fit cursor-pointer list-none items-center gap-1 rounded-sm text-text [&::-webkit-details-marker]:hidden {path === focused ? 'bg-tint' : ''}" id="setting-{path}">
                    <ChevronRight class="size-3.5 text-faint transition-transform [details[open]>summary>&]:rotate-90" />
                    <span>{@render marked(key, findNeedle)}</span>
                </summary>
                <div class="ml-1.5 border-l border-line pl-4">{@render tree(value, `${path}.`)}</div>
            </details>
        {:else}
            <p class="rounded-sm pl-4.5 {path === focused ? 'bg-tint' : ''}" id="setting-{path}"><span class="text-muted">{@render marked(key, findNeedle)}:</span> <span class="wrap-anywhere {tone(value)}">{@render marked(show(value), findNeedle)}</span></p>
        {/if}
    {/each}
{/snippet}

{#snippet marked(text: string, needle: string)}
    {#each parts(text, needle) as part, i (i)}{#if i % 2}<mark class="rounded-xs bg-violet/40 text-text">{part}</mark>{:else}{part}{/if}{/each}
{/snippet}

{#snippet folder(dir: string)}
    {#each dir.split(/(?<=\/)/) as part, i (i)}{part}<wbr />{/each}
{/snippet}

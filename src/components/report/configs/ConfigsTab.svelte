<script lang="ts">
    import type { ParsedReport } from "@/lib/report/report";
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

    const VERSION = "_version";

    let { report, picked = $bindable(), query = $bindable("") }: Props = $props();

    let finding = $state(false);
    let find = $state("");
    let current = $state(0);
    let landed = $state<string>();
    let findInput = $state<HTMLInputElement>();
    let body = $state<HTMLElement>();
    let copied = $state<string>();

    const files = $derived(
        (report.sections.configs?.files ?? []).map((file) => {
            const slash = file.path.lastIndexOf("/");
            const root = isSection(file.value) ? file.value : undefined;
            const content = root ? Object.fromEntries(Object.entries(root).filter(([key]) => key !== VERSION)) : undefined;
            const lines = content ? flatten(content) : [];
            const settings = lines.filter((line) => !isSection(line.value));
            return { ...file, dir: file.path.slice(0, slash + 1), name: file.path.slice(slash + 1), version: root?.[VERSION], content, lines, settings, empty: !!root && !settings.length };
        })
    );
    const groups = $derived(Object.entries(Object.groupBy(files, (file) => file.dir)).map(([dir, entries]) => ({ dir, entries: entries ?? [] })));
    const file = $derived(files.find((file) => file.path === picked) ?? files.find((file) => !file.empty) ?? files[0]);

    const needle = $derived(query.trim().toLowerCase());
    const found = $derived(new Map(files.map((file) => [file.path, needle ? file.settings.filter((line) => has(line.path, needle) || has(show(line.value), needle)) : []])));
    const total = $derived([...found.values()].reduce((sum, lines) => sum + lines.length, 0));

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

    async function startFind() {
        finding = true;
        landed = undefined;
        await tick();
        findInput?.focus();
        findInput?.select();
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") finding = false;
        if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "f" || !file || needle) return;
        event.preventDefault();
        startFind();
    }

    function step(by: number) {
        if (hits.length) current = (at + by + hits.length) % hits.length;
    }

    function expand(open: boolean) {
        for (const section of body?.querySelectorAll("details") ?? []) section.open = open;
    }

    async function copy(id: string, text: string) {
        await navigator.clipboard.writeText(text);
        copied = id;
        setTimeout(() => copied === id && (copied = undefined), 1500);
    }

    async function original(entry: { path: string; json: string; value?: unknown }) {
        const extension = entry.path.slice(entry.path.lastIndexOf(".") + 1).toLowerCase();
        if (entry.value === undefined) return entry.json;
        if (extension === "yml" || extension === "yaml") return (await import("yaml")).stringify(entry.value);
        if (extension === "properties" && isSection(entry.value))
            return `${Object.entries(entry.value)
                .map(([key, value]) => `${key}=${value}`)
                .join("\n")}\n`;
        return entry.json;
    }

    function flatten(section: Record<string, unknown>, prefix = ""): Line[] {
        return Object.entries(section).flatMap(([key, value]) => [{ path: prefix + key, key, value }, ...(isSection(value) ? flatten(value, `${prefix}${key}.`) : [])]);
    }

    function isSection(value: unknown): value is Record<string, unknown> {
        return !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length > 0;
    }

    function isLongList(value: unknown): value is unknown[] {
        return Array.isArray(value) && (value.length > 3 || value.some((item) => item && typeof item === "object"));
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
        if (text === "true") return "text-mint";
        if (text === "false") return "text-orange";
        return isNaN(Number(text)) ? "text-text" : "text-sky";
    }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold tracking-tight text-text">Configs</h2>

    {#if file}
        <div class="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <div class="flex flex-col gap-3 lg:sticky lg:top-20">
                <label class="flex items-center gap-2.5 rounded-md border border-line bg-panel px-3 transition-colors focus-within:border-violet">
                    <span aria-hidden="true" class="icon-[mingcute--search-2-fill] size-4 flex-none text-faint"></span>
                    <input aria-label="Search all settings" bind:value={query} class="h-9.5 w-full bg-transparent text-text placeholder:text-faint focus-visible:outline-none" placeholder="Search all settings" type="search" />
                </label>
                <nav aria-label="Config files" class="flex flex-col gap-3 rounded-lg border border-line bg-panel p-2 max-lg:max-h-80 max-lg:overflow-y-auto lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto">
                    {#each groups as group (group.dir)}
                        <div class="flex flex-col gap-0.5">
                            {#if group.dir}
                                <p class="flex items-center gap-1.5 px-2.5 pt-1 pb-0.5 font-mono text-xs text-faint"><span aria-hidden="true" class="icon-[mingcute--folder-fill] size-3.5 flex-none"></span><span class="min-w-0">{@render folder(group.dir)}</span></p>
                            {/if}
                            {#each group.entries as entry (entry.path)}
                                {@const selected = !needle && entry === file}
                                {@const count = needle ? (found.get(entry.path)?.length ?? 0) : entry.settings.length}
                                <button aria-current={selected ? "true" : undefined} class="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left transition-colors {selected ? 'bg-tint-strong font-medium' : 'hover:bg-card'} {(needle && !count) || (!needle && entry.empty) ? 'opacity-45' : ''}" onclick={() => open(entry.path)} type="button">
                                    <span class="min-w-0 truncate {selected ? 'text-violet-light' : 'text-text'}">{entry.name}</span>
                                    <span class="flex-none text-xs tabular-nums {needle && count ? 'text-violet-light' : 'text-faint'}">{!needle && entry.empty ? "empty" : count}</span>
                                </button>
                            {/each}
                        </div>
                    {/each}
                </nav>
            </div>

            {#if needle}
                <section aria-label="Search results" class="rounded-lg border border-line bg-panel p-5">
                    <h3 class="mb-4 text-[0.8125rem] text-muted">{total} {total === 1 ? "setting matches" : "settings match"} “{query.trim()}”</h3>
                    {#if total}
                        <div class="flex flex-col gap-5 font-mono text-[0.8125rem]/relaxed">
                            {#each files as entry (entry.path)}
                                {@const lines = found.get(entry.path) ?? []}
                                {#if lines.length}
                                    <div class="flex flex-col">
                                        <button class="mb-1 w-fit cursor-pointer text-left text-faint hover:text-text" onclick={() => open(entry.path)} type="button">{@render folder(entry.dir)}<span class="text-text">{entry.name}</span></button>
                                        {#each lines as line (line.path)}
                                            <button class="-mx-2 cursor-pointer rounded-sm px-2 text-left transition-colors hover:bg-card" onclick={() => open(entry.path, line.path)} type="button">
                                                <span class="text-muted">{@render marked(line.path, needle)}:</span>
                                                <span class="wrap-anywhere {tone(line.value)}">{@render marked(show(line.value), needle)}</span>
                                            </button>
                                        {/each}
                                    </div>
                                {/if}
                            {/each}
                        </div>
                    {:else}
                        <p class="text-muted">Try a shorter or different word</p>
                    {/if}
                </section>
            {:else}
                <section aria-label={file.path} class="rounded-lg border border-line bg-panel p-5">
                    {#if finding}
                        <div class="sticky top-20 z-10 h-0">
                            <div class="absolute -top-2 -right-2 flex items-center gap-0.5 rounded-md border border-line-strong bg-raised py-1 pr-1 pl-3 transition-colors focus-within:border-violet max-sm:-left-2">
                                <input aria-label="Find in this file" bind:this={findInput} bind:value={find} class="w-40 min-w-0 grow bg-transparent font-mono text-[0.8125rem] placeholder:font-sans placeholder:text-faint focus-visible:outline-none" oninput={() => (current = 0)} onkeydown={(event) => event.key === "Enter" && step(event.shiftKey ? -1 : 1)} placeholder="Find in file" />
                                <span class="min-w-14 px-1 text-right text-xs whitespace-nowrap text-faint tabular-nums">{findNeedle ? (hits.length ? `${at + 1} of ${hits.length}` : "none") : ""}</span>
                                <button aria-label="Previous match" class="flex size-7 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors hover:bg-card hover:text-text" onclick={() => step(-1)} type="button"><span aria-hidden="true" class="icon-[mingcute--up-fill] size-4"></span></button>
                                <button aria-label="Next match" class="flex size-7 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors hover:bg-card hover:text-text" onclick={() => step(1)} type="button"><span aria-hidden="true" class="icon-[mingcute--down-fill] size-4"></span></button>
                                <button aria-label="Close find" class="flex size-7 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors hover:bg-card hover:text-text" onclick={() => (finding = false)} type="button"><span aria-hidden="true" class="icon-[mingcute--close-fill] size-4"></span></button>
                            </div>
                        </div>
                    {/if}

                    <div class="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-line pb-4">
                        <h3 class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span class="font-mono text-[0.9375rem]"><span class="text-faint">{@render folder(file.dir)}</span><span class="font-semibold text-text">{file.name}</span></span>
                            <span class="text-xs text-muted tabular-nums">{file.settings.length} {file.settings.length === 1 ? "setting" : "settings"}</span>
                            {#if file.version !== undefined}
                                <span class="rounded-sm bg-tint px-2 py-0.5 font-mono text-xs text-violet-light">version {String(file.version)}</span>
                            {/if}
                        </h3>
                        {#if !file.empty}
                            <div class="flex items-center gap-1.5 text-xs font-medium">
                                {#if file.content}
                                    <button class="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-card px-2.5 text-muted transition-colors hover:bg-raised hover:text-text" onclick={() => expand(true)} title="Expand every section" type="button"><span aria-hidden="true" class="icon-[mingcute--chevrons-up-down-fill] size-4"></span>Expand</button>
                                    <button class="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-card px-2.5 text-muted transition-colors hover:bg-raised hover:text-text" onclick={() => expand(false)} title="Collapse every section" type="button"><span aria-hidden="true" class="icon-[mingcute--chevrons-down-up-fill] size-4"></span>Collapse</button>
                                    <button class="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-card px-2.5 text-muted transition-colors hover:bg-raised hover:text-text" onclick={startFind} title="Find in this file (Ctrl+F)" type="button"><span aria-hidden="true" class="icon-[mingcute--file-search-fill] size-4"></span>Find</button>
                                {/if}
                                <button class="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-card px-2.5 text-muted transition-colors hover:bg-raised hover:text-text" onclick={async () => copy(file.path, await original(file))} title="Copy the whole file" type="button">
                                    {#if copied === file.path}<span aria-hidden="true" class="icon-[mingcute--check-fill] size-4 text-mint"></span>Copied{:else}<span aria-hidden="true" class="icon-[mingcute--copy-2-fill] size-4"></span>Copy{/if}
                                </button>
                            </div>
                        {/if}
                    </div>

                    <div bind:this={body} class="font-mono text-[0.8125rem]/relaxed">
                        {#if file.empty}
                            <p class="font-sans text-muted">This file doesn't contain any settings</p>
                        {:else if file.content}
                            {#key file}
                                {@render tree(file.content, "")}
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
                    <span aria-hidden="true" class="icon-[mingcute--right-fill] size-4 text-faint transition-transform [details[open]>summary>&]:rotate-90"></span>
                    <span>{@render marked(key, findNeedle)}</span>
                </summary>
                <div class="ml-1.5 border-l border-line pl-4">{@render tree(value, `${path}.`)}</div>
            </details>
        {:else}
            <div class="group -mx-1 flex items-start gap-2 rounded-sm px-1 pl-5.5 hover:bg-card {path === focused ? 'bg-tint' : ''}" id="setting-{path}">
                <div class="min-w-0 flex-1">
                    <span class="text-muted">{@render marked(key, findNeedle)}:</span>
                    {#if isLongList(value)}
                        <ul class="border-l border-line pl-4">
                            {#each value as item, i (i)}
                                <li class="wrap-anywhere"><span class="text-faint">- </span><span class={tone(item)}>{@render marked(show(item), findNeedle)}</span></li>
                            {/each}
                        </ul>
                    {:else}
                        <span class="wrap-anywhere {tone(value)}">{@render marked(show(value), findNeedle)}</span>
                    {/if}
                </div>
                <button aria-label="Copy {path}" class="mt-0.5 flex-none cursor-pointer rounded-sm p-0.5 text-faint opacity-0 transition-opacity group-hover:opacity-100 hover:text-text focus-visible:opacity-100" onclick={() => copy(path, `${path}: ${show(value)}`)} title="Copy {path}" type="button">
                    {#if copied === path}<span aria-hidden="true" class="icon-[mingcute--check-fill] size-3.5 text-mint"></span>{:else}<span aria-hidden="true" class="icon-[mingcute--copy-2-fill] size-3.5"></span>{/if}
                </button>
            </div>
        {/if}
    {/each}
{/snippet}

{#snippet marked(text: string, needle: string)}
    {#each parts(text, needle) as part, i (i)}{#if i % 2}<mark class="rounded-xs bg-tint-strong px-0.5 text-violet-light">{part}</mark>{:else}{part}{/if}{/each}
{/snippet}

{#snippet folder(dir: string)}
    {#each dir.split(/(?<=\/)/) as part, i (i)}{part}<wbr />{/each}
{/snippet}

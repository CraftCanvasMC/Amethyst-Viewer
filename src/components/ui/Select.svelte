<script generics="T" lang="ts">
    import Check from "@lucide/svelte/icons/check";
    import ChevronDown from "@lucide/svelte/icons/chevron-down";
    import type { Snippet } from "svelte";

    interface Option {
        value: T;
        label: string;
    }

    interface Props {
        value: T;
        options: Option[];
        label: string;
        icon?: Snippet;
        class?: string;
        onChange?: (value: T) => void;
    }

    let { value = $bindable(), options, label, icon, class: className = "", onChange }: Props = $props();

    const id = $props.id();
    let open = $state(false);
    let active = $state(0);
    let root = $state<HTMLDivElement>();
    let list = $state<HTMLUListElement>();

    const current = $derived(options.find((option) => option.value === value));

    function show() {
        open = true;
        active = Math.max(
            0,
            options.findIndex((option) => option.value === value)
        );
        requestAnimationFrame(() => list?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" }));
    }

    function choose(index: number) {
        const option = options[index];
        if (!option) return;
        value = option.value;
        onChange?.(option.value);
        open = false;
    }

    function move(to: number) {
        active = Math.min(options.length - 1, Math.max(0, to));
        list?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
    }

    function onKeydown(event: KeyboardEvent) {
        if (!open) {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
                event.preventDefault();
                show();
            }
            return;
        }
        const keys: Record<string, () => void> = {
            ArrowDown: () => move(active + 1),
            ArrowUp: () => move(active - 1),
            Home: () => move(0),
            End: () => move(options.length - 1),
            Enter: () => choose(active),
            " ": () => choose(active),
            Escape: () => (open = false),
            Tab: () => (open = false),
        };
        const action = keys[event.key];
        if (!action) return;
        if (event.key !== "Tab") event.preventDefault();
        action();
    }
</script>

<svelte:window
    onpointerdown={(event) => {
        if (open && !root?.contains(event.target as Node)) open = false;
    }}
/>

<div bind:this={root} class="relative {className}">
    <button aria-activedescendant={open ? `${id}-${active}` : undefined} aria-controls="{id}-list" aria-expanded={open} aria-haspopup="listbox" aria-label={label} class="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 text-left text-text transition-colors {open ? 'border-tint-line' : 'border-line hover:border-line-strong'}" onclick={() => (open ? (open = false) : show())} onkeydown={onKeydown} role="combobox" type="button">
        {@render icon?.()}
        <span class="min-w-0 flex-1 truncate">{current?.label ?? ""}</span>
        <ChevronDown class="size-4 flex-none text-faint transition-transform {open ? 'rotate-180' : ''}" />
    </button>

    {#if open}
        <ul bind:this={list} aria-label={label} class="absolute top-full right-0 left-0 z-30 mt-1.5 flex max-h-72 min-w-max flex-col gap-0.5 overflow-y-auto rounded-lg border border-line-strong bg-card p-1.5 shadow-lg shadow-black/40" id="{id}-list" role="listbox">
            {#each options as option, index (index)}
                <li aria-selected={option.value === value} class="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 {index === active ? 'bg-tint-strong text-text' : 'text-muted'}" data-index={index} id="{id}-{index}" onclick={() => choose(index)} onkeydown={() => {}} onpointerenter={() => (active = index)} role="option">
                    <span class="min-w-0 flex-1 truncate {option.value === value ? 'text-violet-light' : ''}">{option.label}</span>
                    <Check class="size-3.5 flex-none text-violet-light {option.value === value ? '' : 'invisible'}" />
                </li>
            {/each}
        </ul>
    {/if}
</div>

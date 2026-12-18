<script lang="ts">
    import ExternalLink from "@lucide/svelte/icons/external-link";
    import Menu from "@lucide/svelte/icons/menu";
    import X from "@lucide/svelte/icons/x";
    import type { Snippet } from "svelte";
    import DiscordIcon from "../icons/DiscordIcon.svelte";
    import GithubIcon from "../icons/GithubIcon.svelte";
    import Wordmark from "../Wordmark.svelte";
    import { links } from "./links";

    interface Props {
        children?: Snippet;
        info?: Snippet;
        end?: Snippet;
        onHome?: () => void;
    }

    let { children, info, end, onHome }: Props = $props();

    let menuOpen = $state(false);

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") menuOpen = false;
    }

    function goHome(event: MouseEvent) {
        if (!onHome || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        onHome();
    }
</script>

<svelte:window onkeydown={onKeydown} />

<header class="sticky top-0 z-20 [zoom:calc(120/115)] border-b border-line/80 bg-ground/70 backdrop-blur-md">
    <div class="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 sm:px-6 lg:px-8">
        <a class="flex-none hover:opacity-90" href="/" onclick={goHome}>
            <Wordmark />
        </a>

        {#if children}
            {@render children()}
        {:else}
            <nav aria-label="Canvas" class="hidden items-center gap-6 md:flex">
                {#each links.nav as link (link.href)}
                    <a class="inline-flex items-center gap-1 leading-6 text-muted transition-colors hover:text-text" href={link.href} rel="noopener" target="_blank">
                        {link.label}
                        <ExternalLink class="size-3 opacity-60" />
                    </a>
                {/each}
            </nav>
        {/if}

        <div class="ml-auto flex flex-none items-center gap-4 {info ? 'h-9 rounded-lg border border-tint-line bg-tint px-3' : ''}">
            {@render info?.()}
            <a aria-label="Amethyst Viewer on GitHub" class="text-muted transition-colors hover:text-text" href={links.github} rel="noopener" target="_blank">
                <GithubIcon size={20} />
            </a>
            <a aria-label="CanvasMC Discord" class="text-muted transition-colors hover:text-text" href={links.discord} rel="noopener" target="_blank">
                <DiscordIcon size={20} />
            </a>
            {#if !children}
                <button aria-controls="site-menu" aria-expanded={menuOpen} aria-label={menuOpen ? "Close menu" : "Open menu"} class="-mr-1.5 flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-card hover:text-text md:hidden" onclick={() => (menuOpen = !menuOpen)} type="button">
                    {#if menuOpen}
                        <X class="size-5" />
                    {:else}
                        <Menu class="size-5" />
                    {/if}
                </button>
            {/if}
        </div>
        {@render end?.()}
    </div>

    {#if menuOpen && !children}
        <nav aria-label="Canvas" class="border-t border-line/80 px-4 py-2 sm:px-6 md:hidden" id="site-menu">
            {#each links.nav as link (link.href)}
                <a class="flex items-center justify-between rounded-lg px-2 py-3 text-base text-muted transition-colors hover:bg-card hover:text-text" href={link.href} onclick={() => (menuOpen = false)} rel="noopener" target="_blank">
                    {link.label}
                    <ExternalLink class="size-4 opacity-60" />
                </a>
            {/each}
        </nav>
    {/if}
</header>

<script lang="ts">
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

<header class="sticky top-0 z-20 [zoom:calc(120/115)] border-b border-line bg-panel">
    <div class="mx-auto flex h-14 max-w-7xl items-center gap-2.5 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <a class="flex-none transition-opacity hover:opacity-85" href="/" onclick={goHome}>
            <Wordmark />
        </a>

        {#if children}
            {@render children()}
        {:else}
            <nav aria-label="Canvas" class="hidden items-center gap-1 md:flex">
                {#each links.nav as link (link.href)}
                    <a class="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted transition-colors hover:bg-card hover:text-text" href={link.href} rel="noopener" target="_blank">
                        {link.label}
                        <span aria-hidden="true" class="icon-[mingcute--arrow-right-up-fill] size-3.5 text-faint"></span>
                    </a>
                {/each}
            </nav>
        {/if}

        <div class="ml-auto flex-none items-center gap-2 {children ? 'hidden sm:flex' : 'flex'}">
            {@render info?.()}
            <div class="flex items-center gap-1">
                <a aria-label="Amethyst Viewer on GitHub" class="flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-card hover:text-text" href={links.github} rel="noopener" target="_blank">
                    <GithubIcon size={22} />
                </a>
                <a aria-label="CanvasMC Discord" class="flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-card hover:text-text" href={links.discord} rel="noopener" target="_blank">
                    <DiscordIcon size={22} />
                </a>
            </div>
            {#if !children}
                <button aria-controls="site-menu" aria-expanded={menuOpen} aria-label={menuOpen ? "Close menu" : "Open menu"} class="flex size-8 cursor-pointer items-center justify-center rounded-md bg-card text-muted transition-colors hover:bg-raised hover:text-text md:hidden" onclick={() => (menuOpen = !menuOpen)} type="button">
                    {#if menuOpen}
                        <span aria-hidden="true" class="icon-[mingcute--close-fill] size-4.5"></span>
                    {:else}
                        <span aria-hidden="true" class="icon-[mingcute--menu-fill] size-4.5"></span>
                    {/if}
                </button>
            {/if}
        </div>
        {@render end?.()}
    </div>

    {#if menuOpen && !children}
        <nav aria-label="Canvas" class="border-t border-line bg-panel px-4 py-2 sm:px-6 md:hidden" id="site-menu">
            {#each links.nav as link (link.href)}
                <a class="flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-card hover:text-text" href={link.href} onclick={() => (menuOpen = false)} rel="noopener" target="_blank">
                    {link.label}
                    <span aria-hidden="true" class="icon-[mingcute--arrow-right-up-fill] size-4 text-faint"></span>
                </a>
            {/each}
        </nav>
    {/if}
</header>

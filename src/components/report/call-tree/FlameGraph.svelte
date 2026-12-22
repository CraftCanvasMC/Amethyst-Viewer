<script lang="ts">
    import { ROOT, type CallTree } from "@/lib/analysis/call-tree";

    interface Props {
        tree: CallTree;
        label: (node: number) => string;
        details: (node: number) => string[];
        color: (node: number) => string;
        matches?: Set<number>;
    }

    let { tree, label, details, color, matches }: Props = $props();

    const rowHeight = 20;
    const minWidth = 0.5;

    interface Frame {
        node: number;
        x: number;
        width: number;
        depth: number;
    }

    let width = $state(0);
    let canvas = $state<HTMLCanvasElement>();
    let zoom = $state(ROOT);
    let hover = $state<{ frame: Frame; x: number; y: number }>();

    $effect(() => {
        void tree;
        zoom = ROOT;
    });

    const path = $derived.by(() => {
        const nodes: number[] = [];
        for (let node = zoom; node !== ROOT && node >= 0; node = tree.parent[node]) nodes.unshift(node);
        return nodes;
    });

    const layout = $derived.by(() => {
        const frames: Frame[] = [];
        const rows: Frame[][] = [];
        if (width <= 0 || tree.totals[zoom] <= 0) return { frames, rows, depth: 0 };
        const scale = width / tree.totals[zoom];
        const stack: Frame[] = [{ node: zoom, x: 0, width, depth: 0 }];
        while (stack.length) {
            const frame = stack.pop()!;
            frames.push(frame);
            (rows[frame.depth] ??= []).push(frame);
            const children = Array.from(tree.children.subarray(tree.childStart[frame.node], tree.childStart[frame.node + 1])).sort((a, b) => tree.totals[b] - tree.totals[a]);
            let x = frame.x;
            for (const child of children) {
                const childWidth = tree.totals[child] * scale;
                if (childWidth >= minWidth) stack.push({ node: child, x, width: childWidth, depth: frame.depth + 1 });
                x += childWidth;
            }
        }
        return { frames, rows, depth: rows.length };
    });

    const height = $derived(Math.max(1, layout.depth) * rowHeight);

    $effect(() => {
        if (!canvas || width <= 0) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const context = canvas.getContext("2d");
        if (!context) return;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        context.font = "12px 'Geist Mono Variable', ui-monospace, monospace";
        context.textBaseline = "middle";
        const charWidth = context.measureText("M").width;
        const searching = !!matches?.size;
        for (const frame of layout.frames) {
            const y = frame.depth * rowHeight;
            context.globalAlpha = searching && !matches!.has(frame.node) ? 0.25 : 1;
            context.fillStyle = frame.node === ROOT ? "#3b2a5c" : color(frame.node);
            context.beginPath();
            context.roundRect(frame.x + 0.5, y + 1, Math.max(frame.width - 1, 0.5), rowHeight - 2, 3);
            context.fill();
            if (hover?.frame.node === frame.node) {
                context.strokeStyle = "#ededed";
                context.lineWidth = 1.5;
                context.stroke();
            }
            const room = Math.floor((frame.width - 8) / charWidth);
            if (room >= 3) {
                const text = frame.node === ROOT ? "All samples" : label(frame.node);
                context.fillStyle = frame.node === ROOT ? "#ededed" : "#0f0f0f";
                context.fillText(text.length > room ? `${text.slice(0, room - 1)}…` : text, frame.x + 4, y + rowHeight / 2 + 0.5);
            }
        }
        context.globalAlpha = 1;
    });

    function frameAt(event: PointerEvent) {
        const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        const frame = layout.rows[Math.floor(y / rowHeight)]?.find((candidate) => x >= candidate.x && x < candidate.x + candidate.width);
        return frame ? { frame, x, y } : undefined;
    }

    function place(x: number) {
        return x < width / 2 ? `left: ${x + 14}px` : `right: ${width - x + 14}px`;
    }
</script>

<div class="flex flex-col gap-3">
    <nav aria-label="Zoom" class="flex flex-wrap items-center gap-1 font-mono text-xs text-muted">
        <button class="cursor-pointer rounded-md px-2 py-1 transition-colors hover:bg-tint-strong hover:text-text {zoom === ROOT ? 'text-text' : ''}" onclick={() => (zoom = ROOT)} type="button">All samples</button>
        {#each path as node (node)}
            <span class="text-faint">›</span>
            <button class="max-w-72 cursor-pointer truncate rounded-md px-2 py-1 transition-colors hover:bg-tint-strong hover:text-text {node === zoom ? 'text-text' : ''}" onclick={() => (zoom = node)} type="button">{label(node)}</button>
        {/each}
        <span class="ml-auto font-sans text-faint">Click a frame to zoom in</span>
    </nav>

    <div bind:clientWidth={width} class="relative">
        <canvas
            bind:this={canvas}
            aria-label="Flame graph"
            class="block w-full {hover ? 'cursor-pointer' : ''}"
            onpointerdown={(event) => {
                const hit = frameAt(event);
                if (hit) zoom = hit.frame.node === zoom ? (tree.parent[zoom] >= 0 ? tree.parent[zoom] : ROOT) : hit.frame.node;
            }}
            onpointerleave={() => (hover = undefined)}
            onpointermove={(event) => (hover = frameAt(event))}
            style:height="{height}px"
        ></canvas>

        {#if hover && hover.frame.node !== ROOT}
            <div class="pointer-events-none absolute z-20 max-w-xl rounded-lg border border-line-strong bg-card px-3 py-2 text-[0.8125rem] shadow-lg shadow-black/40" style="top: {hover.y + 16}px; {place(hover.x)}">
                {#each details(hover.frame.node) as line, i (i)}
                    <p class={i === 0 ? "font-mono break-all text-text" : "text-muted"}>{line}</p>
                {/each}
            </div>
        {/if}
    </div>
</div>

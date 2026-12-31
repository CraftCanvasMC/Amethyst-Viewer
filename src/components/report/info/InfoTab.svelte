<script lang="ts">
    import { formatBytes, formatDuration, formatNanos } from "@/lib/format";
    import type { ParsedReport } from "@/lib/report/report";
    import type { ProfileMode } from "@/lib/report/sections/metadata";

    interface Props {
        report: ParsedReport;
    }

    let { report }: Props = $props();

    const metadata = $derived(report.sections.metadata);
    const system = $derived(report.sections.system);
    const warnings = $derived([...(metadata?.warnings ?? []), ...report.warnings]);

    const heapMax = $derived.by(() => {
        if (system?.jvm?.heapMax !== undefined) return system.jvm.heapMax;
        const samples = report.sections.server;
        const last = samples ? samples.heapMax[samples.count - 1] : NaN;
        return Number.isFinite(last) ? last : undefined;
    });

    const sampling = $derived(metadata?.settings.sampling);
    const settings = $derived([sampling && { value: formatNanos(sampling.wallIntervalNs), label: "between wall samples" }, sampling && { value: formatNanos(sampling.cpuIntervalNs), label: "between cpu samples" }, sampling?.allocationIntervalBytes ? { value: formatBytes(sampling.allocationIntervalBytes), label: "between allocation samples" } : undefined, sampling?.lockThresholdNs ? { value: formatNanos(sampling.lockThresholdNs), label: "lock threshold" } : undefined].filter((setting) => !!setting));

    const modeNames: Record<ProfileMode, string> = {
        all: "FULL-SERVER",
        area: "AREA",
        "global-tick": "GLOBAL-TICK",
        unknown: "UNKNOWN",
    };

    const profileRows = $derived.by(() => {
        if (!metadata) return [];
        const rows: { label: string; value: string; mono?: boolean; wide?: boolean; tone?: "sky" | "orange" | "mint"; corners?: [[number, number], [number, number]] }[] = [];
        if (metadata.platformName) rows.push({ label: "Server brand", value: metadata.platformName, tone: "sky" });
        const minecraft = metadata.minecraftVersion ?? metadata.platformVersion;
        if (minecraft) rows.push({ label: "Minecraft version", value: minecraft, tone: "orange" });
        rows.push({ label: "Mode", value: modeNames[metadata.mode], tone: "mint" });
        if (metadata.parts > 1) rows.push({ label: "Parts", value: String(metadata.parts) });
        const area = metadata.mode === "area" ? metadata.focusArea : undefined;
        if (area) {
            rows.push(
                { label: "World", value: area.world },
                {
                    label: "Blocks",
                    value: `${(area.maxChunkX - area.minChunkX + 1) * 16}×${(area.maxChunkZ - area.minChunkZ + 1) * 16}, from`,
                    corners: [
                        [area.minChunkX * 16, area.minChunkZ * 16],
                        [area.maxChunkX * 16 + 15, area.maxChunkZ * 16 + 15],
                    ],
                    wide: true,
                }
            );
        }
        return rows;
    });

    let copied = $state(false);
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;

    async function copyArgs(args: string[]) {
        await navigator.clipboard.writeText(args.join(" "));
        copied = true;
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => (copied = false), 1500);
    }

    function share(part: number, whole: number) {
        return `${Math.min(100, Math.max(0, (part / whole) * 100))}%`;
    }
</script>

<div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold tracking-tight text-text">System & Profiler Info</h2>
    {#if warnings.length}
        <div role="alert" class="flex items-start gap-3 rounded-lg bg-amber-bg px-4 py-3.5 text-sm text-amber">
            <span aria-hidden="true" class="icon-[mingcute--warning-fill] mt-0.5 size-4.5 flex-none"></span>
            <ul class="flex flex-col gap-1">
                {#each warnings as warning, i (i)}
                    <li>{warning}</li>
                {/each}
            </ul>
        </div>
    {/if}

    <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {#if system}
            <section aria-label="The machine" class="rounded-lg border border-line bg-panel p-5">
                <div class="flex flex-col gap-5">
                    {#if system.cpu}
                        <div class="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3.5">
                            <span aria-hidden="true" class="icon-[mingcute--chip-fill] size-8 text-sky"></span>
                            <div>
                                <p class="font-medium text-text">{system.cpu.model ?? "Unknown CPU"}</p>
                                <p class="text-[0.8125rem] text-muted">
                                    {[`${system.cpu.logicalCores} threads`, system.cpu.maxFrequencyMhz && `up to ${(system.cpu.maxFrequencyMhz / 1000).toFixed(2)} GHz`, system.cpu.arch].filter(Boolean).join(", ")}
                                </p>
                            </div>
                        </div>
                    {/if}

                    {#if system.memory}
                        <div class="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3.5">
                            <span aria-hidden="true" class="icon-[mingcute--memory-stick-fill] size-8 text-violet-light"></span>
                            <div class="flex flex-col gap-2">
                                <p class="flex flex-wrap justify-between gap-x-4">
                                    <span class="font-medium text-text">{heapMax !== undefined ? `${formatBytes(heapMax)} for the server` : "Memory"}</span>
                                    <span class="text-[0.8125rem] text-muted tabular-nums">{formatBytes(system.memory.physicalTotal)} on the machine</span>
                                </p>
                                {#if heapMax !== undefined && system.memory.physicalTotal > 0}
                                    <div class="h-1.5 overflow-hidden rounded-xs bg-card">
                                        <div class="h-full rounded-xs bg-violet" style:width={share(heapMax, system.memory.physicalTotal)}></div>
                                    </div>
                                {/if}
                            </div>
                        </div>
                    {/if}

                    {#each system.disks as disk, i (i)}
                        <div class="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3.5">
                            <span aria-hidden="true" class="icon-[mingcute--storage-fill] size-8 text-orange"></span>
                            <div class="flex min-w-0 flex-col gap-2">
                                <p class="flex flex-wrap justify-between gap-x-4">
                                    <span class="font-medium text-text tabular-nums">{formatBytes(disk.usable)} free</span>
                                    <span class="text-[0.8125rem] text-muted tabular-nums">of {formatBytes(disk.total)}</span>
                                </p>
                                <div class="h-1.5 overflow-hidden rounded-xs bg-card">
                                    <div class="h-full rounded-xs bg-orange" style:width={share(disk.total - disk.usable, disk.total)}></div>
                                </div>
                            </div>
                        </div>
                    {/each}

                    {#if system.os}
                        <div class="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3.5">
                            <span aria-hidden="true" class="icon-[mingcute--monitor-fill] size-8 text-mint"></span>
                            <div>
                                <p class="font-medium text-text">{system.os.distribution ?? system.os.name ?? "Unknown OS"}</p>
                                <p class="text-[0.8125rem] text-muted">{[system.os.kernel ?? system.os.version, system.os.arch].filter(Boolean).join(", ")}</p>
                            </div>
                        </div>
                    {/if}

                    {#if system.jvm}
                        <div class="grid grid-cols-[2.25rem_minmax(0,1fr)] items-start gap-x-3.5">
                            <span aria-hidden="true" class="icon-[mingcute--teacup-fill] mt-1 size-8 text-magenta"></span>
                            <div class="flex min-w-0 flex-col gap-3">
                                <div>
                                    <p class="font-medium text-text">Java {system.jvm.javaVersion ?? ""}</p>
                                    <p class="text-[0.8125rem] text-muted">{[system.jvm.vmVendor, system.jvm.vmName].filter(Boolean).join(", ")}</p>
                                    {#if system.jvm.garbageCollectors.length}
                                        <p class="text-[0.8125rem] text-muted">{system.jvm.garbageCollectors.join(", ")}</p>
                                    {/if}
                                </div>
                                {#if system.jvm.inputArguments.length}
                                    <div class="overflow-hidden rounded-md border border-line bg-ground">
                                        <div class="flex items-center justify-between border-b border-line bg-card py-1.5 pr-1.5 pl-3">
                                            <span class="flex items-center gap-2 font-mono text-xs text-muted">
                                                <span aria-hidden="true" class="icon-[mingcute--terminal-box-fill] size-4 text-faint"></span>
                                                JVM arguments
                                            </span>
                                            <button aria-label={copied ? "Copied" : "Copy the JVM arguments"} class="flex size-7 cursor-pointer items-center justify-center rounded-sm bg-raised text-muted transition-colors hover:text-text" onclick={() => copyArgs(system.jvm!.inputArguments)} title={copied ? "Copied" : "Copy"} type="button">
                                                {#if copied}
                                                    <span aria-hidden="true" class="icon-[mingcute--check-fill] size-4 text-mint"></span>
                                                {:else}
                                                    <span aria-hidden="true" class="icon-[mingcute--copy-2-fill] size-4"></span>
                                                {/if}
                                            </button>
                                        </div>
                                        <pre class="max-h-64 overflow-auto px-3 py-2.5 font-mono text-[0.8125rem]/relaxed whitespace-pre-wrap text-text">{#each system.jvm.inputArguments as arg, i (i)}{#if i}{/if}<span class="inline-block">{arg}</span>{/each}</pre>
                                    </div>
                                {/if}
                            </div>
                        </div>
                    {/if}
                </div>
            </section>
        {/if}

        {#if metadata}
            <div class="flex flex-col gap-5">
                <section aria-label="How it was recorded" class="rounded-lg border border-line bg-panel p-5">
                    {#if settings.length}
                        <dl class="grid grid-cols-2 gap-2">
                            {#each settings as setting (setting.label)}
                                <div class="flex flex-col-reverse gap-1 rounded-md bg-card px-3.5 py-3">
                                    <dt class="text-xs text-muted">{setting.label}</dt>
                                    <dd class="text-lg font-semibold tracking-tight text-violet-light tabular-nums">{setting.value}</dd>
                                </div>
                            {/each}
                        </dl>
                    {/if}
                    <div class="mt-5 flex flex-col gap-3.5">
                        {#if metadata.settings.timeoutMs}
                            <p class="text-[0.8125rem] text-muted">Set to stop after {formatDuration(metadata.settings.timeoutMs)}</p>
                        {/if}
                        {#if metadata.modules.length}
                            <ul aria-label="Recorded modules" class="flex flex-wrap gap-1.5">
                                {#each metadata.modules as module (module)}
                                    <li class="rounded-sm bg-tint px-2.5 py-0.5 font-mono text-xs font-medium text-violet-light">{module}</li>
                                {/each}
                            </ul>
                        {/if}
                        {#if metadata.profilerVersion || metadata.asyncProfilerVersion}
                            <p class="font-mono text-xs text-faint">
                                {[metadata.profilerVersion && `Amethyst ${metadata.profilerVersion}`, metadata.asyncProfilerVersion && `async-profiler ${metadata.asyncProfilerVersion}`].filter(Boolean).join(" · ")}
                            </p>
                        {/if}
                    </div>
                </section>
                <section aria-label="What was profiled" class="rounded-lg border border-line bg-panel px-5 py-4">
                    <dl class="grid grid-cols-2 gap-x-5 gap-y-4">
                        {#each profileRows as row (row.label)}
                            <div class="flex min-w-0 flex-col items-start gap-1.5 {row.wide ? 'col-span-2' : ''}">
                                <dt class="text-xs font-medium tracking-wider text-faint uppercase">{row.label}</dt>
                                {#if row.tone === "sky"}
                                    <dd class="rounded-sm bg-sky-bg px-2 py-0.5 text-[0.8125rem] font-medium text-sky">{row.value}</dd>
                                {:else if row.tone === "mint"}
                                    <dd class="rounded-sm bg-mint-bg px-2 py-0.5 font-mono text-xs font-medium tracking-wide text-mint">{row.value}</dd>
                                {:else if row.tone === "orange"}
                                    <dd class="rounded-sm bg-orange-bg px-2 py-0.5 font-mono text-xs font-medium text-orange">{row.value}</dd>
                                {:else}
                                    <dd class="max-w-full wrap-break-word text-text {row.mono ? 'font-mono text-[0.8125rem]' : ''} font-console text-[0.9375rem] {row.label === 'Mode' ? 'font-medium tracking-wide' : ''}">
                                        {row.value}
                                        {#if row.corners}
                                            <span class="font-mono text-[0.8125rem] text-violet-light">{@render corner(row.corners[0])}<span class="px-0.5 align-[-0.05em] text-[1.25em] font-bold text-text">/</span>{@render corner(row.corners[1])}</span>
                                        {/if}
                                    </dd>
                                {/if}
                            </div>
                        {/each}
                    </dl>
                </section>
            </div>
        {/if}
    </div>
</div>

{#snippet corner([x, z]: [number, number])}
    <span class="font-bold text-text">[</span>{x}, {z}<span class="font-bold text-text">]</span>
{/snippet}

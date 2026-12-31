import type { SectionId } from "@/lib/report/sections";

export const tabs = [
    { id: "info", label: "Info", icon: "icon-[mingcute--information-fill]", needs: "metadata" },
    { id: "call-tree", label: "Call tree", icon: "icon-[mingcute--sitemap-fill]", needs: "samples" },
    { id: "regions", label: "Regions", icon: "icon-[mingcute--map-pin-fill]", needs: "timeline" },
    { id: "memory", label: "Memory", icon: "icon-[mingcute--memory-stick-fill]", needs: "server" },
    { id: "network", label: "Network", icon: "icon-[mingcute--chart-network-fill]", needs: "network" },
    { id: "plugins", label: "Plugins", icon: "icon-[mingcute--plugin-2-fill]", needs: "samples" },
    { id: "threads", label: "Threads", icon: "icon-[mingcute--chip-fill]", needs: "samples" },
    { id: "configs", label: "Configs", icon: "icon-[mingcute--file-code-fill]", needs: "configs" },
] as const satisfies readonly { id: string; label: string; icon: string; needs: SectionId }[];

export type Tab = (typeof tabs)[number];
export type TabId = Tab["id"];

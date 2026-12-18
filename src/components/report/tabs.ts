import type { SectionId } from "@/lib/report/sections";
import ChartLine from "@lucide/svelte/icons/chart-line";
import Cpu from "@lucide/svelte/icons/cpu";
import FileCog from "@lucide/svelte/icons/file-cog";
import Info from "@lucide/svelte/icons/info";
import ListTree from "@lucide/svelte/icons/list-tree";
import MapPin from "@lucide/svelte/icons/map-pin";
import MemoryStick from "@lucide/svelte/icons/memory-stick";
import Network from "@lucide/svelte/icons/network";
import Puzzle from "@lucide/svelte/icons/puzzle";

export const tabs = [
    { id: "info", label: "Info", icon: Info, needs: "metadata" },
    { id: "call-tree", label: "Call tree", icon: ListTree, needs: "samples" },
    { id: "timeline", label: "Timeline", icon: ChartLine, needs: "timeline" },
    { id: "regions", label: "Regions", icon: MapPin, needs: "timeline" },
    { id: "memory", label: "Memory", icon: MemoryStick, needs: "server" },
    { id: "network", label: "Network", icon: Network, needs: "network" },
    { id: "plugins", label: "Plugins", icon: Puzzle, needs: "samples" },
    { id: "threads", label: "Threads", icon: Cpu, needs: "samples" },
    { id: "configs", label: "Configs", icon: FileCog, needs: "configs" },
] as const satisfies readonly { id: string; label: string; icon: unknown; needs: SectionId }[];

export type Tab = (typeof tabs)[number];
export type TabId = Tab["id"];

import type { Samples } from "@/lib/report/sections/samples";

export interface FrameName {
    pkg: string;
    raw: string;
    type: string;
    method: string;
    lambda?: "wrapper" | "body";
}

export function frameName(samples: Samples, frame: number): FrameName {
    const { frames, strings } = samples;
    const type = strings[frames.className[frame]] ?? "";
    const method = strings[frames.methodName[frame]] ?? "unknown";
    const nested = type.indexOf("$");
    const dot = type.includes(".so") ? -1 : type.lastIndexOf(".", nested < 0 ? type.length : nested);
    return { pkg: type.slice(0, dot + 1), raw: `${type}${type ? "." : ""}${method}`, ...readable(type ? type.slice(dot + 1) : "", method) };
}

function readable(type: string, method: string) {
    const wrapper = /\$\$Lambda(?:[$./].*)?$/.exec(type);
    const body = /^lambda\$(.+)\$\d+$/.exec(method);
    let enclosing = body ? (body[1].split("$").filter(Boolean).at(-1) ?? method) : method;
    if (body && enclosing === "new") enclosing = "<init>";
    if (body && enclosing === "static") enclosing = "<clinit>";
    return {
        type: (wrapper ? type.slice(0, wrapper.index) : type).replace(/\$(?=[A-Za-z_])/g, "."),
        method: enclosing,
        lambda: wrapper ? ("wrapper" as const) : body ? ("body" as const) : undefined,
    };
}

export const TREE_STEP = 0.875;

const guideColors = ["#9b5cff", "#6cb6ff", "#5ee0b0", "#f0b37a", "#ff9e5e", "#ec7cff"];

export const TREE_GUIDES = `repeating-linear-gradient(to right, ${guideColors.map((color, i) => `color-mix(in srgb, ${color} 45%, transparent) ${i * TREE_STEP}rem calc(${i * TREE_STEP}rem + 1px), transparent calc(${i * TREE_STEP}rem + 1px) ${(i + 1) * TREE_STEP}rem`).join(", ")})`;

import svelte from "@astrojs/svelte";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
    integrations: [svelte()],
    server: {
        port: 3001,
    },
    vite: {
        plugins: [tailwindcss()],
        resolve: {
            noExternal: ["@lucide/svelte"],
        },
        optimizeDeps: {
            include: ["xz-decompress"],
        },
    },
});

import typescriptEslint from "@typescript-eslint/eslint-plugin";
import typescriptParser from "@typescript-eslint/parser";
import eslintConfigPrettier from "eslint-config-prettier";
import eslintPluginAstro from "eslint-plugin-astro";
import eslintPluginSvelte from "eslint-plugin-svelte";
import svelteParser from "svelte-eslint-parser";

export default [
    {
        ignores: ["dist/**", "node_modules/**", ".astro/**", "src/gen/**", "bun.lock", "*.config.js", "*.config.mjs", "*.config.ts"],
    },
    {
        files: ["**/*.ts", "**/*.tsx"],
        languageOptions: {
            parser: typescriptParser,
            parserOptions: {
                ecmaVersion: "latest",
                sourceType: "module",
                project: "./tsconfig.json",
            },
        },
        plugins: {
            "@typescript-eslint": typescriptEslint,
        },
        rules: {
            "@typescript-eslint/no-unused-vars": [
                "warn",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                },
            ],
            "@typescript-eslint/no-explicit-any": "warn",
            "@typescript-eslint/explicit-module-boundary-types": "off",
            "@typescript-eslint/no-non-null-assertion": "warn",
        },
    },
    ...eslintPluginAstro.configs.recommended,
    {
        files: ["**/*.astro"],
        rules: {
            "astro/no-set-html-directive": "error",
            "astro/no-unused-css-selector": "warn",
        },
    },

    ...eslintPluginSvelte.configs["flat/recommended"],
    {
        files: ["**/*.svelte"],
        languageOptions: {
            parser: svelteParser,
            parserOptions: {
                parser: typescriptParser,
                extraFileExtensions: [".svelte"],
            },
        },
        rules: {
            "svelte/no-at-html-tags": "warn",
            "svelte/no-unused-svelte-ignore": "warn",
            "svelte/valid-compile": "error",
        },
    },

    {
        files: ["**/*.svelte.ts"],
        languageOptions: {
            parser: svelteParser,
            parserOptions: {
                parser: typescriptParser,
            },
        },
    },

    eslintConfigPrettier,
];

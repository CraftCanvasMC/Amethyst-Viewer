<script lang="ts">
    import { headName } from "@/lib/report/started-by";

    interface Props {
        startedBy: string;
        size: string;
    }

    let { startedBy, size }: Props = $props();

    const name = $derived(headName(startedBy));
</script>

<img alt="" class="inline-block flex-none rounded-sm align-middle [image-rendering:pixelated]" height="24" src="https://mc-heads.net/avatar/{encodeURIComponent(name)}/8{name === 'CONSOLE' ? '/nohelm' : ''}" style:height={size} style:width={size} width="24" />

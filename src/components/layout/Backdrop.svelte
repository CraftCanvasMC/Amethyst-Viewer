<div aria-hidden="true" class="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    <div class="blob top-[-20%] left-[-10%] size-[max(60vw,480px)] bg-violet/30"></div>
    <div class="blob top-[10%] right-[-15%] size-[max(50vw,400px)] bg-magenta/20 [animation-delay:-8s]"></div>
    <div class="blob bottom-[-25%] left-[25%] size-[max(55vw,440px)] bg-indigo/15 [animation-delay:-16s]"></div>
</div>

<style>
    .blob {
        position: absolute;
        border-radius: 9999px;
        filter: blur(120px);
        will-change: transform;
        animation: drift 28s ease-in-out infinite alternate;
    }

    @keyframes drift {
        from {
            transform: translate(0, 0) scale(1);
        }
        to {
            transform: translate(6vw, 4vh) scale(1.12);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .blob {
            animation: none;
        }
    }
</style>

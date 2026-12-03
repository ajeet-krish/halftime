import { useEffect, useRef } from "react";

/**
 * Light green cursor cloud that sits behind the frosted cards.
 *
 * Two heavily blurred gradient blobs chase the pointer with different lerp
 * factors, so the cloud stretches and trails like smoke instead of reading as
 * a hard circle. There is no border and no backdrop filter on the cloud itself
 * (a backdrop filter has a hard clip edge, which is the visible ring we are
 * removing). The "behind glass" look comes from the cards above it, which are
 * translucent with their own backdrop blur.
 *
 * The rAF loop sleeps once the blobs settle, so an idle page costs nothing.
 * Disabled for coarse pointers and prefers-reduced-motion.
 */
export function GlassCursor() {
    const leadRef = useRef<HTMLDivElement>(null);
    const trailRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const coarse = window.matchMedia?.("(pointer: coarse)").matches;
        const lead = leadRef.current;
        const trail = trailRef.current;
        if (reduced || coarse || lead === null || trail === null) return;

        const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        const a = { ...target };
        const b = { ...target };
        let rafId = 0;
        let visible = false;

        const place = (el: HTMLElement, x: number, y: number, vx: number, vy: number) => {
            // stretch along the direction of travel, capped so it stays a cloud
            const speed = Math.min(Math.hypot(vx, vy), 60);
            const angle = Math.atan2(vy, vx);
            const stretch = 1 + speed / 140;
            el.style.transform =
                `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) ` +
                `rotate(${angle}rad) scale(${stretch}, ${1 / Math.sqrt(stretch)})`;
        };

        const tick = () => {
            const avx = (target.x - a.x) * 0.2;
            const avy = (target.y - a.y) * 0.2;
            const bvx = (target.x - b.x) * 0.075;
            const bvy = (target.y - b.y) * 0.075;
            a.x += avx;
            a.y += avy;
            b.x += bvx;
            b.y += bvy;
            place(lead, a.x, a.y, avx, avy);
            place(trail, b.x, b.y, bvx, bvy);
            const settled = Math.abs(bvx) + Math.abs(bvy) < 0.05;
            rafId = settled ? 0 : window.requestAnimationFrame(tick);
        };

        const onMove = (e: PointerEvent) => {
            target.x = e.clientX;
            target.y = e.clientY;
            if (!visible) {
                visible = true;
                document.documentElement.setAttribute("data-cursor-active", "true");
            }
            if (rafId === 0) rafId = window.requestAnimationFrame(tick);
        };
        const onLeave = () => {
            visible = false;
            document.documentElement.removeAttribute("data-cursor-active");
        };

        window.addEventListener("pointermove", onMove, { passive: true });
        document.documentElement.addEventListener("pointerleave", onLeave);
        return () => {
            if (rafId !== 0) window.cancelAnimationFrame(rafId);
            window.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("pointerleave", onLeave);
            document.documentElement.removeAttribute("data-cursor-active");
        };
    }, []);

    return (
        <div className="cursor-cloud" aria-hidden="true">
            <div className="cursor-cloud-blob trail" ref={trailRef} />
            <div className="cursor-cloud-blob lead" ref={leadRef} />
        </div>
    );
}

export default GlassCursor;

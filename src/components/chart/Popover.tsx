"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A menu drawn over everything, beside its button (`side="right"`) or under it (`side="below"`); on a phone it comes
 * up from the bottom of the screen as a sheet. It goes inside the full-screen element when there is one, so it
 * still shows in full screen.
 */
export function Popover({ anchor, onClose, title, side = "right", width = 256, children }: {
  anchor: HTMLElement; onClose: () => void; title?: string; side?: "right" | "below"; width?: number; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; phone: boolean } | null>(null);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const phone = window.innerWidth < 640;
    const left = side === "right" ? r.right + 6 : Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const top = side === "right" ? Math.max(8, Math.min(r.top, window.innerHeight - 420)) : r.bottom + 6;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- placed once it is measured
    setPos({ left, top, phone });
  }, [anchor, side, width]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key); };
  }, [anchor, onClose]);
  if (!pos) return null;
  const box = pos.phone
    ? "fixed inset-x-0 bottom-0 max-h-[70dvh] rounded-t-2xl pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    : "fixed max-h-[70vh] rounded-xl";
  return createPortal(
    <>
      {pos.phone && <div aria-hidden className="fixed inset-0 z-[89] bg-black/40" />}
      <div ref={ref} role="menu" aria-label={title} className={`${box} z-[90] overflow-y-auto border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl`}
        style={pos.phone ? undefined : { left: pos.left, top: pos.top, width }}>
        {pos.phone && <div aria-hidden className="mx-auto mb-1 mt-0.5 h-1 w-10 rounded-full bg-zinc-700" />}
        {title && <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-zinc-500">{title}</p>}
        {children}
      </div>
    </>,
    document.fullscreenElement ?? document.body,
  );
}

/** A row in a menu: an icon or mark, a name, and whether it is the one picked. */
export const menuRow = (on: boolean) => `flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm ${on ? "bg-sky-500/15 text-sky-200" : "text-zinc-200 hover:bg-zinc-800"}`;

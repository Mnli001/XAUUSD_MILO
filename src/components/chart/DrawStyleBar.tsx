"use client";
import { useState } from "react";
import { DRAW_COLORS, type DrawColor, type Drawing } from "@/lib/chartDraw";
import { useViewer } from "../PrefsProvider";
import { COLOR, isTexty } from "./DrawingLayer";
import { Icon, iconPath, toolName } from "./DrawToolbar";

const PATHS = {
  clone: "M8 8h12v12H8zM4 16V4h12",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z",
  unlock: "M7 11V8a5 5 0 0 1 9.6-2M5 11h14v10H5z",
  trash: "M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
};

/** The bar over the chart for the selected drawing, as TradingView shows it: colour, width, line style, note, lock, copy, delete. */
export function DrawStyleBar({ d, onChange, onClone, onDelete, onEdit }: {
  d: Drawing; onChange: (patch: Partial<Drawing>) => void; onClone: () => void; onDelete: () => void; onEdit: () => void;
}) {
  const { t } = useViewer();
  const [menu, setMenu] = useState<"color" | "width" | "dash" | null>(null);
  const b = "flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-1.5 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50";
  const w = d.w ?? 2, dash = d.dash ?? 0;
  const line = (sw: number, da?: string) => <svg aria-hidden viewBox="0 0 24 8" className="h-2 w-6"><line x1="1" y1="4" x2="23" y2="4" stroke="currentColor" strokeWidth={sw} strokeDasharray={da} strokeLinecap="round" /></svg>;
  const dashes = [undefined, "5 3", "1 3"];
  const pop = "absolute left-0 top-9 z-30 flex gap-1 rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 shadow-xl";
  return (
    <div role="toolbar" aria-label={toolName(d.kind, t)} className="absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-900/95 p-1 shadow-xl backdrop-blur">
      <span className="hidden px-1.5 text-zinc-500 sm:block" title={toolName(d.kind, t)}><Icon d={iconPath(d.kind)} className="h-4 w-4" /></span>
      <div className="relative">
        <button type="button" className={b} onClick={() => setMenu(menu === "color" ? null : "color")} aria-label={t("Өнгө", "Colour")} aria-expanded={menu === "color"}>
          <span className="h-4 w-4 rounded-full border border-zinc-600" style={{ background: COLOR[d.color] }} />
        </button>
        {menu === "color" && (
          <div className={`${pop} grid grid-cols-5`}>
            {DRAW_COLORS.map((c: DrawColor) => <button key={c} type="button" aria-label={c} aria-pressed={d.color === c} onClick={() => { onChange({ color: c }); setMenu(null); }}
              className={`h-7 w-7 rounded-full ${d.color === c ? "ring-2 ring-zinc-100 ring-offset-2 ring-offset-zinc-900" : ""}`} style={{ background: COLOR[c] }} />)}
          </div>
        )}
      </div>
      <div className="relative">
        <button type="button" className={b} onClick={() => setMenu(menu === "width" ? null : "width")} aria-label={t("Зузаан", "Width")} aria-expanded={menu === "width"}>{line(w)}<span className="text-xs tabular-nums">{w}px</span></button>
        {menu === "width" && <div className={`${pop} flex-col`}>{([1, 2, 3, 4] as const).map((n) => <button key={n} type="button" className={`${b} ${w === n ? "bg-zinc-800" : ""}`} onClick={() => { onChange({ w: n }); setMenu(null); }}>{line(n)}<span className="text-xs">{n}px</span></button>)}</div>}
      </div>
      <div className="relative">
        <button type="button" className={b} onClick={() => setMenu(menu === "dash" ? null : "dash")} aria-label={t("Шугамын хэв", "Line style")} aria-expanded={menu === "dash"}>{line(2, dashes[dash])}</button>
        {menu === "dash" && <div className={`${pop} flex-col`}>{([0, 1, 2] as const).map((n) => <button key={n} type="button" className={`${b} ${dash === n ? "bg-zinc-800" : ""}`} onClick={() => { onChange({ dash: n }); setMenu(null); }}>{line(2, dashes[n])}</button>)}</div>}
      </div>
      {isTexty(d.kind) && <button type="button" className={b} onClick={onEdit} title={t("Текст засах", "Edit text")} aria-label={t("Текст засах", "Edit text")}><Icon d={PATHS.edit} className="h-4 w-4" /></button>}
      <button type="button" className={b} onClick={() => onChange({ lock: !d.lock })} aria-pressed={!!d.lock} title={d.lock ? t("Түгжээ тайлах", "Unlock") : t("Түгжих", "Lock")} aria-label={d.lock ? t("Түгжээ тайлах", "Unlock") : t("Түгжих", "Lock")}><Icon d={d.lock ? PATHS.lock : PATHS.unlock} className="h-4 w-4" /></button>
      <button type="button" className={b} onClick={onClone} title={t("Хуулбарлах", "Clone")} aria-label={t("Хуулбарлах", "Clone")}><Icon d={PATHS.clone} className="h-4 w-4" /></button>
      <button type="button" className={`${b} hover:text-red-300`} onClick={onDelete} title={t("Устгах (Delete)", "Delete (Delete)")} aria-label={t("Устгах", "Delete")}><Icon d={PATHS.trash} className="h-4 w-4" /></button>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActiveCard, Board, ClosedRow, MethodLine, TimelineItem } from "@/lib/signalsBoard";
import type { T } from "@/lib/i18n";
import { useQuote } from "@/lib/liveClient";
import { relativeText } from "@/lib/relativeTime";
import { useViewer } from "./PrefsProvider";
import { SidePill } from "./Timetable";
import { usePoll } from "./usePoll";

type Filter = "all" | "proven" | "paper";
const px = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedR = (r: number, d = 2) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(d)}R`;
const tone = (r: number) => (r > 0 ? "text-emerald-400" : r < 0 ? "text-red-400" : "text-zinc-300");
const REFRESH_MS = 60_000; // statuses change once per 15-minute bar; the price moves by itself (useQuote)

function TierBadge({ tier, t }: { tier: "proven" | "paper"; t: T }) {
  return tier === "proven"
    ? <span className="rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-emerald-300">{t("✅ Баталгаатай", "✅ Proven")}</span>
    : <span className="rounded-md bg-sky-500/12 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-sky-300">{t("🧪 Туршилтын", "🧪 Paper")}</span>;
}

function Section({ id, title, aside, children }: { id: string; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-lg font-semibold text-zinc-100">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="glass-inset px-4 py-3 text-sm text-zinc-500">{text}</p>;
}

const STATE: Record<TimelineItem["state"], (t: T) => [string, string]> = {
  waiting: (t) => [t("Хүлээж байна", "Waiting"), "bg-zinc-500/15 text-zinc-300"],
  watch: (t) => [t("Ажиглаж байна", "Watching"), "bg-amber-400/15 text-amber-300"],
  fired: (t) => [t("Дохио гарсан", "Signal fired"), "bg-emerald-500/15 text-emerald-300"],
  skipped: (t) => [t("Алгассан", "Skipped"), "bg-zinc-500/10 text-zinc-500"],
};

export function Timeline({ items, t, locked, closed = false }: { items: TimelineItem[]; t: T; locked: boolean; closed?: boolean }) {
  if (!items.length) return <Empty text={t("Энэ шүүлтүүрт арга алга.", "No method under this filter.")} />;
  return (
    <ol className="glass-inset divide-y divide-[var(--hairline)]">
      {items.map((it) => {
        const [word, cls] = STATE[it.state](t);
        return (
          <li key={it.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 sm:flex-nowrap ${it.mine ? "" : "opacity-55"}`}>
            <span className="w-[5.5rem] shrink-0 text-xs text-zinc-400 tabular-nums">{it.from}–{it.to}</span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium text-zinc-100">{it.name}</span>
                <TierBadge tier={it.tier} t={t} />
              </span>
              {/* closed market: every row would say "market closed · skipped", so show the plain schedule */}
              {!closed && <span className="block text-xs text-zinc-500">{it.note}{!it.mine && ` · ${t("танд ирэхгүй", "not sent to you")}`}</span>}
            </span>
            {!closed && <span className="flex shrink-0 items-center gap-1.5">
              {!locked && it.side && <SidePill side={it.side} />}
              {!locked && it.r !== null && <span className={`text-sm font-semibold tabular-nums ${tone(it.r)}`}>{signedR(it.r)}</span>}
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>{word}</span>
            </span>}
          </li>
        );
      })}
    </ol>
  );
}

const ROBOT: Record<ActiveCard["robot"], (t: T) => string> = {
  entered: (t) => t("🤖 Робот орсон", "🤖 Robot entered"),
  waiting: (t) => t("🤖 Робот орох гэж байна", "🤖 Robot about to enter"),
  missed: (t) => t("🤖 Робот ороогүй", "🤖 Robot did not enter"),
  off: (t) => t("🤖 Робот орохгүй", "🤖 Robot does not trade it"),
};

/** One live signal: levels, live P&L in R from the latest price, where price sits between stop and target, its age. */
export function SignalCard({ s, now }: { s: ActiveCard; now: number }) {
  const v = useViewer();
  const { t } = v;
  const q = useQuote();
  const dir = s.side === "BUY" ? 1 : -1, risk = Math.abs(s.entry - s.stop);
  const price = q?.price ?? null;
  const r = price === null || !(risk > 0) ? null : (dir * (price - s.entry)) / risk;
  // −1R (stop) … rr (target) mapped to 0 … 100%
  const pos = r === null ? null : Math.max(0, Math.min(100, ((r + 1) / (s.rr + 1)) * 100));
  const entryPos = (1 / (s.rr + 1)) * 100;
  const toStop = price === null ? null : Math.abs(price - s.stop), toTarget = price === null ? null : Math.abs(s.target - price);
  const stale = now > Date.parse(s.validTo);
  return (
    <article className="card space-y-3" aria-labelledby={`sig-${s.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5"><SidePill side={s.side} label={s.side === "BUY" ? t("Авах", "Buy") : t("Зарах", "Sell")} /><TierBadge tier={s.tier} t={t} /></div>
          <h3 id={`sig-${s.id}`} className="mt-1.5 text-sm font-semibold text-zinc-100">{s.name}</h3>
        </div>
        <div className="shrink-0 text-right">
          <p className={`num text-2xl leading-none ${r === null ? "text-zinc-400" : tone(r)}`} aria-live="off">{r === null ? "—" : signedR(r)}</p>
          <p className="mt-1 text-[11px] text-zinc-500">{t("одоогийн үнээр", "at the live price")}</p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-sm tabular-nums">
        <div className="glass-tile px-2.5 py-2"><dt className="text-[11px] text-zinc-500">{t("Орох", "Entry")}</dt><dd className="font-semibold text-amber-300">{px(s.entry)}</dd></div>
        <div className="glass-tile px-2.5 py-2"><dt className="text-[11px] text-zinc-500">Stop</dt><dd className="font-semibold text-red-400">{px(s.stop)}</dd></div>
        <div className="glass-tile px-2.5 py-2"><dt className="text-[11px] text-zinc-500">Target</dt><dd className="font-semibold text-emerald-400">{px(s.target)}</dd></div>
      </dl>
      <div>
        <div aria-hidden className="relative h-2 rounded-full bg-gradient-to-r from-red-500/35 via-zinc-500/25 to-emerald-500/35">
          <span className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-amber-300" style={{ left: `${entryPos}%` }} />
          {pos !== null && <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-950 bg-zinc-50 transition-[left] duration-500 motion-reduce:transition-none" style={{ left: `${pos}%` }} />}
        </div>
        <p className="mt-1.5 flex justify-between gap-2 text-[11px] text-zinc-500 tabular-nums">
          <span>{toStop === null ? "Stop" : t(`Stop хүртэл $${toStop.toFixed(2)}`, `$${toStop.toFixed(2)} to stop`)}</span>
          <span>{toTarget === null ? "Target" : t(`Target хүртэл $${toTarget.toFixed(2)}`, `$${toTarget.toFixed(2)} to target`)}</span>
        </p>
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
        <span>R:R 1:{s.rr.toFixed(1)}</span>
        <span>{t(`Хэмжээ ×${s.size}`, `Size ×${s.size}`)}</span>
        <span>{relativeText(Date.parse(s.at) - now, t)}</span>
        <span className={stale ? "text-zinc-500" : "text-amber-300"}>{stale ? t("Орох хугацаа дууссан: хөөхгүй", "Entry window over: don't chase") : t(`${v.time(new Date(s.validTo))} хүртэл орж болно`, `Enter until ${v.time(new Date(s.validTo))}`)}</span>
        <span className="text-zinc-300">{ROBOT[s.robot](t)}</span>
      </p>
    </article>
  );
}

export function ClosedList({ rows, t }: { rows: ClosedRow[]; t: T }) {
  const v = useViewer();
  if (!rows.length) return <Empty text={t("Сүүлийн 7 хоногт хаагдсан дохио алга.", "No signal closed in the last 7 days.")} />;
  const kind = (k: ClosedRow["kind"]) => (k === "WIN" ? t("Target", "Target") : k === "LOSS" ? t("Stop", "Stop") : t("Цагаар", "On time"));
  return (
    <ul className="glass-inset divide-y divide-[var(--hairline)]">
      {rows.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-3.5 py-2.5">
          <span className="w-[5.5rem] shrink-0 text-xs text-zinc-400 tabular-nums">{v.date(new Date(c.at)).slice(5)} {v.time(new Date(c.at))}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5"><SidePill side={c.side} /><span className="truncate text-sm text-zinc-100">{c.name}</span></span>
            <span className="block text-xs text-zinc-500">{kind(c.kind)} · {t("орсон", "entry")} {px(c.entry)}</span>
          </span>
          <span className={`shrink-0 text-sm font-semibold tabular-nums ${tone(c.r)}`}>{signedR(c.r)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The last trades' R as small columns: up green, down red, on a zero line. */
export function RSpark({ rs, label }: { rs: number[]; label: string }) {
  if (!rs.length) return <span className="text-xs text-zinc-600">—</span>;
  const W = 80, H = 22, max = Math.max(1, ...rs.map(Math.abs)), w = W / 20;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[22px] w-20" role="img" aria-label={label}>
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="var(--hairline)" strokeWidth="1" />
      {rs.map((r, i) => {
        const h = (Math.abs(r) / max) * (H / 2 - 1);
        return <rect key={i} x={i * w + 0.5} width={w - 1} y={r >= 0 ? H / 2 - h : H / 2} height={Math.max(1, h)} className={r >= 0 ? "fill-emerald-400" : "fill-red-400"} />;
      })}
    </svg>
  );
}

export function MethodTable({ rows, t }: { rows: MethodLine[]; t: T }) {
  return (
    <div className="table-card">
      <table className="w-full min-w-[820px]">
        <caption className="sr-only">{t("Арга барил бүрийн бодит үр дүн", "Each method's live record")}</caption>
        <thead>
          <tr>
            <th scope="col" className="th">{t("Арга", "Method")}</th>
            <th scope="col" className="th text-right">{t("Backtest R/арилжаа", "Backtest R/trade")}</th>
            <th scope="col" className="th text-right">{t("Арилжаа", "Trades")}</th>
            <th scope="col" className="th text-right">{t("Ашигтай", "Win")}</th>
            <th scope="col" className="th text-right">{t("Нийт", "Total")}</th>
            <th scope="col" className="th text-right">PF</th>
            <th scope="col" className="th">{t("Сүүлийн 20", "Last 20")}</th>
            <th scope="col" className="th">{t("Төлөв", "Status")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id} className="border-t" style={{ borderColor: "var(--hairline)" }}>
              <th scope="row" className="td min-w-[15rem] text-left font-medium text-zinc-100">
                {m.name}
                {m.robot && <span className="ml-1.5 text-xs font-normal text-zinc-500">🤖</span>}
              </th>
              <td className={`td text-right tabular-nums ${tone(m.bt.avgR)}`}>{signedR(m.bt.avgR, 2)} <span className="text-xs text-zinc-500">PF {m.bt.pf}</span></td>
              <td className="td text-right tabular-nums text-zinc-300">{m.trades}</td>
              <td className="td text-right tabular-nums text-zinc-300">{m.winPct === null ? "—" : `${m.winPct}%`}</td>
              <td className={`td text-right font-semibold tabular-nums ${tone(m.totalR)}`}>{m.trades ? signedR(m.totalR, 1) : "—"}</td>
              <td className="td text-right tabular-nums text-zinc-300">{m.pf ?? "—"}</td>
              <td className="td"><RSpark rs={m.last} label={t(`Сүүлийн ${m.last.length} арилжааны R`, `R of the last ${m.last.length} trades`)} /></td>
              <td className="td text-xs whitespace-nowrap text-zinc-300">{m.badge}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The Signals page's live part: the tier filter, today's timeline, active signals with live P&L, closed signals and the
 * methods' live table. The page re-reads itself every minute (statuses move with the 15-minute bars); the price on the
 * cards moves with the shared live quote. `locked`: no plan, so no levels or sides.
 */
export function SignalsBoard({ board, locked }: { board: Board; locked: boolean }) {
  const { t } = useViewer();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [now, setNow] = useState(() => Date.now());
  usePoll(() => setNow(Date.now()), 30_000);
  usePoll(() => router.refresh(), REFRESH_MS, true, false);
  const keep = <X extends { tier: "proven" | "paper" }>(xs: X[]) => (filter === "all" ? xs : xs.filter((x) => x.tier === filter));
  const { today } = board;
  const filters: [Filter, string][] = [["all", t("Бүгд", "All")], ["proven", t("✅ Баталгаатай", "✅ Proven")], ["paper", t("🧪 Туршилтын", "🧪 Paper")]];
  return (
    <div className="space-y-6 sm:space-y-7">
      <div role="group" aria-label={t("Дохионы төрөл", "Signal type")} className="glass-inset inline-flex gap-1 p-1">
        {filters.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
            className={`min-h-10 rounded-[14px] px-3.5 text-sm font-semibold transition-colors motion-reduce:transition-none ${filter === id ? "glass-tile-on text-amber-200" : "text-zinc-400 hover:text-zinc-100"}`}>{label}</button>
        ))}
      </div>

      <Section id="sig-today" title={t("Өнөөдөр", "Today")} aside={
        <p className="text-sm text-zinc-400 tabular-nums">{today.weekday
          ? t(`${today.count} дохио ирсэн · ~${today.expected.toFixed(1)} хүлээгдэж буй (өдөрт ${today.cap}-аас ихгүй)`, `${today.count} signals so far · ~${today.expected.toFixed(1)} expected (at most ${today.cap} a day)`)
          : t("Зах хаалттай: дараагийн дохио ажлын өдөр", "Market closed: the next signals come on a weekday")}</p>
      }>
        <Timeline items={keep(board.timeline)} t={t} locked={locked} closed={!today.weekday} />
      </Section>

      <Section id="sig-active" title={t("Идэвхтэй дохио", "Active signals")}>
        {locked ? <Empty text={t("Идэвхтэй дохионы түвшин багцтай гишүүдэд харагдана.", "Active signals' levels are for members with a plan.")} />
          : keep(board.active).length ? <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">{keep(board.active).map((s) => <SignalCard key={s.id} s={s} now={now} />)}</div>
          : <Empty text={t("Одоо идэвхтэй дохио алга. Шинэ дохио Telegram, утсанд ирнэ.", "No active signal right now. New ones come to Telegram and your phone.")} />}
      </Section>

      <Section id="sig-closed" title={t("Хаагдсан", "Closed")} aside={<Link href="/bot/history" className="text-sm font-semibold text-amber-300 hover:text-amber-200">{t("Бүх түүх", "Full history")}</Link>}>
        {locked ? <Empty text={t("Хаагдсан дохионы үр дүн багцтай гишүүдэд шууд харагдана.", "Closed signals' results show live to members with a plan.")} /> : <ClosedList rows={keep(board.closed)} t={t} />}
      </Section>

      <Section id="sig-methods" title={t("Арга барил бүрийн бодит үр дүн", "Each method's live record")} aside={<Link href="/strategies" className="text-sm font-semibold text-amber-300 hover:text-amber-200">{t("Арга барил сонгох", "Choose methods")}</Link>}>
        <MethodTable rows={keep(board.methods)} t={t} />
        <p className="text-xs text-zinc-500">{t("🤖: таны робот арилжаалдаг арга. R нь эрсдэлийн нэгж (stop хүртэлх зай). Статистик, санхүүгийн зөвлөгөө биш.", "🤖: a method your robot trades. R is the unit of risk (the distance to the stop). Statistics, not financial advice.")}</p>
      </Section>
    </div>
  );
}

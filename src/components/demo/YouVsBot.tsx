"use client";
import type { DemoOrderView } from "@/lib/demo/view";
import { signedUsd, toneOf } from "@/lib/format";
import { useViewer } from "../PrefsProvider";

function figures(rows: DemoOrderView[]) {
  const p = rows.map((r) => r.profit ?? 0);
  const wins = p.filter((x) => x > 0), losses = p.filter((x) => x < 0);
  const gross = wins.reduce((a, b) => a + b, 0), lost = -losses.reduce((a, b) => a + b, 0);
  return { n: p.length, win: p.length ? Math.round((wins.length / p.length) * 100) : 0, net: Math.round(p.reduce((a, b) => a + b, 0) * 100) / 100, pf: lost > 0 ? Math.round((gross / lost) * 100) / 100 : null };
}

/** You and the bot on the same account, side by side: what the comparison is for is learning where you differ. */
export function YouVsBot({ history }: { history: DemoOrderView[] }) {
  const { t } = useViewer();
  const me = figures(history.filter((h) => h.source === "MANUAL"));
  const bot = figures(history.filter((h) => h.source === "BOT"));
  const row = (label: string, a: string, b: string, ca = "", cb = "") => (
    <tr className="border-t border-zinc-800/70"><th scope="row" className="px-3 py-2 text-left text-xs font-medium text-zinc-500">{label}</th><td className={`px-3 py-2 text-right tabular-nums ${ca}`}>{a}</td><td className={`px-3 py-2 text-right tabular-nums ${cb}`}>{b}</td></tr>
  );
  return (
    <div className="px-4 pt-4">
      <table className="w-full max-w-lg border-collapse text-sm" aria-label={t("Та ба bot", "You and the bot")}>
        <thead><tr><th className="px-3 py-2" /><th className="px-3 py-2 text-right text-xs font-semibold text-zinc-300">{t("Та", "You")}</th><th className="px-3 py-2 text-right text-xs font-semibold text-zinc-300">Bot</th></tr></thead>
        <tbody>
          {row(t("Хаасан арилжаа", "Closed trades"), String(me.n), String(bot.n))}
          {row("Win rate", me.n ? `${me.win}%` : "—", bot.n ? `${bot.win}%` : "—")}
          {row(t("Цэвэр дүн", "Net"), signedUsd(me.net), signedUsd(bot.net), toneOf(me.net), toneOf(bot.net))}
          {row("Profit factor", me.pf === null ? "—" : me.pf.toFixed(2), bot.pf === null ? "—" : bot.pf.toFixed(2))}
        </tbody>
      </table>
      {me.n >= 5 && bot.n >= 5 && (
        <p className="mt-2 text-xs text-zinc-400">{bot.net > me.net
          ? t("Bot илүү гарч байна. Түүх дээрээс bot-ын орсон цаг, шалтгааныг өөрийнхтэйгээ харьцуулж үзээрэй.", "The bot is ahead. Compare its entry times and reasons with yours in the history.")
          : t("Та bot-оос илүү гарч байна. Ялгаатай нь юу байна, тэмдэглэлээсээ хараарай.", "You are ahead of the bot. Look in your notes for what you do differently.")}</p>
      )}
    </div>
  );
}

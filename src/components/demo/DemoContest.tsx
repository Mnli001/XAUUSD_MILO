import Link from "next/link";
import { CONTEST_MAX_DD, CONTEST_MIN_TRADES, monthOf, monthRange, type BoardRow } from "@/lib/demo/contest";
import { contestBoard, myEntry } from "@/lib/demo/contestDb";
import { accountNo } from "@/lib/demo/view";
import type { Viewer } from "@/lib/viewer";
import { ContestJoin } from "./ContestJoin";

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`;
const tone = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-red-400" : "text-zinc-200");
const MEDAL = ["🥇", "🥈", "🥉"];

/**
 * The monthly Demo contest: its rules, the member's own standing (or the form to join), this month's board and last
 * month's top three. Open to every registered member.
 */
export async function DemoContest({ user, accounts, now, v }: {
  user: { id: string; name: string }; accounts: { id: string; name: string; number: number }[]; now: Date; v: Viewer;
}) {
  const { t } = v;
  const month = monthOf(now);
  const { from, to } = monthRange(month);
  const last = monthOf(new Date(from - 1));
  const [entry, board, before] = await Promise.all([myEntry(user.id, now), contestBoard(month, now), contestBoard(last, new Date(from - 1))]);
  const name = (m: string) => { const [y, mo] = m.split("-").map(Number); return t(`${y} оны ${mo} сар`, `${EN_MONTHS[mo - 1]} ${y}`); };
  const daysLeft = Math.max(1, Math.ceil((to - now.getTime()) / 864e5));
  const mine = board.find((r) => r.userId === user.id) ?? null;
  const winners = before.filter((r) => r.place !== null && r.place <= 3);
  const statusText = (r: BoardRow) =>
    r.status === "few" ? t(`${r.trades}/${CONTEST_MIN_TRADES} арилжаа`, `${r.trades}/${CONTEST_MIN_TRADES} trades`)
      : r.status === "out" ? t("Хасагдсан", "Out")
      : r.status === "void" ? t("Хүчингүй", "Void") : "";

  return (
    <div className="space-y-4 sm:space-y-5">
      <section className="card" aria-labelledby="contest-h">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="contest-h" className="card-title">{t("Demo тэмцээн", "Demo contest")} · {name(month)}</h2>
          <span className="text-sm text-zinc-400 tabular-nums">{t(`${daysLeft} хоног үлдсэн · ${board.length} оролцогч`, `${daysLeft} days left · ${board.length} entered`)}</span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-zinc-300">
          {t("Demo дансаараа сар бүр өрсөлдөнө. Мөнгө эрсдэлгүй, дүрэм нь prop firm-ийн шалгалттай адил: их ашиг хийхээс гадна дансаа хамгаалж чадсан хүн түрүүлнэ.",
            "Compete with your demo account every month. No money at risk, and the rules are a prop firm challenge's: the winner makes a good return and protects the account while doing it.")}
        </p>
        <ul className="mt-3 grid gap-x-6 gap-y-2 text-sm leading-relaxed text-zinc-400 sm:grid-cols-2">
          <li><b className="text-zinc-200">{t("Оноо", "Score")}:</b> {t("арилжаа бүрийн ашгийг тухайн үеийн балансад харьцуулсан өгөөж (%), нийлүүлж тооцно. Мөнгө нэмж хийгээд давуу тал авахгүй.", "each trade's profit over the balance at the time, compounded, as a return (%). Adding money gives no edge.")}</li>
          <li><b className="text-zinc-200">{t("Тоологдох арилжаа", "What counts")}:</b> {t("тэмцээнд орсноос хойш, тухайн сард гараар нээж хаасан арилжаа. Bot-ын арилжаа тоологдохгүй.", "trades opened and closed by hand after joining, within the month. The bot's trades do not count.")}</li>
          <li><b className="text-zinc-200">{t("Байр эзлэх", "To be placed")}:</b> {t(`дор хаяж ${CONTEST_MIN_TRADES} арилжаа хаасан байх.`, `at least ${CONTEST_MIN_TRADES} closed trades.`)}</li>
          <li><b className="text-zinc-200">{t("Хасагдах", "Out")}:</b> {t(`хамгийн өндөр цэгээсээ ${CONTEST_MAX_DD}%-иас их унавал (drawdown) тухайн сардаа хасагдана.`, `a drawdown of more than ${CONTEST_MAX_DD}% from your best point puts you out for the month.`)}</li>
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-zinc-500">{t("Тэмцээн нь сургалтын зорилготой. Мөнгөн шагналгүй, demo-гийн үр дүн бодит арилжааны ашгийг батлахгүй.", "The contest is for practice. There is no cash prize, and a demo result does not promise real trading profits.")}</p>
      </section>

      <section className="card" aria-labelledby="mine-h">
        <h2 id="mine-h" className="card-title">{t("Миний оролцоо", "My entry")}</h2>
        {entry && mine ? (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              <div><dt className="text-xs text-zinc-500">{t("Байр", "Place")}</dt><dd className="text-xl font-semibold tabular-nums text-zinc-50">{mine.place !== null ? `${mine.place} / ${board.length}` : "—"}</dd></div>
              <div><dt className="text-xs text-zinc-500">{t("Өгөөж", "Return")}</dt><dd className={`text-xl font-semibold tabular-nums ${tone(mine.returnPct)}`}>{pct(mine.returnPct)}</dd></div>
              <div><dt className="text-xs text-zinc-500">{t("Арилжаа", "Trades")}</dt><dd className="text-xl font-semibold tabular-nums text-zinc-50">{mine.trades}<span className="text-sm font-normal text-zinc-500"> / {CONTEST_MIN_TRADES}+</span></dd></div>
              <div><dt className="text-xs text-zinc-500">Drawdown</dt><dd className={`text-xl font-semibold tabular-nums ${mine.maxDdPct > CONTEST_MAX_DD ? "text-red-400" : mine.maxDdPct > CONTEST_MAX_DD * 0.7 ? "text-amber-300" : "text-zinc-50"}`}>{mine.maxDdPct.toFixed(2)}%<span className="text-sm font-normal text-zinc-500"> / {CONTEST_MAX_DD}%</span></dd></div>
            </dl>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              {mine.status === "void" ? t("Оролцсон дансаа reset хийсэн эсвэл устгасан тул энэ сарын оролцоо хүчингүй болсон. Дараа сард дахин орж болно.", "The entered account was reset or deleted, so this month's entry is void. You can enter again next month.")
                : mine.status === "out" ? t(`Drawdown ${CONTEST_MAX_DD}%-иас хэтэрсэн тул энэ сард хасагдлаа. Дараа сард дахин орж болно. Сургалтын 6-р бүлэг (эрсдэлийн менежмент)-ийг давтаарай.`, `The drawdown passed ${CONTEST_MAX_DD}%, so you are out this month. You can enter again next month; chapter 6 of the course (risk management) is worth another read.`)
                : mine.status === "few" ? t(`Байр эзлэхэд ${CONTEST_MIN_TRADES - mine.trades} арилжаа дутуу байна.`, `${CONTEST_MIN_TRADES - mine.trades} more trades and you are placed.`)
                : t("Та жагсаалтад орсон байна. Дансаа хамгаалаарай.", "You are on the board. Protect the account.")}
            </p>
            {mine.status !== "void" && <Link href={entry.accountId ? `/demo?a=${entry.accountId}` : "/demo"} className="btn mt-3">{t("Арилжаа хийх", "Go and trade")}</Link>}
          </>
        ) : accounts.length ? (
          <div className="mt-3"><ContestJoin accounts={accounts.map((a) => ({ id: a.id, label: `${a.name} · ${accountNo(a.number)}` }))} suggest={user.name.trim().split(/\s+/)[0].slice(0, 20)} /></div>
        ) : (
          <>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">{t("Тэмцээнд орохын тулд эхлээд demo данс нээнэ үү.", "Open a demo account first, then enter it in the contest.")}</p>
            <Link href="/demo" className="btn mt-3">{t("Demo данс нээх", "Open a demo account")}</Link>
          </>
        )}
      </section>

      <section className="card px-0 sm:px-0" aria-labelledby="board-h">
        <h2 id="board-h" className="card-title px-4 sm:px-5">{t("Жагсаалт", "The board")}</h2>
        {board.length ? (
          <ol className="mt-3 divide-y" style={{ borderColor: "var(--hairline)" }}>
            {board.slice(0, 100).map((r, i) => {
              const me = r.userId === user.id;
              return (
                <li key={`${r.userId}-${i}`} className={`flex items-center gap-3 px-4 py-2.5 sm:px-5 ${me ? "bg-amber-400/10" : ""} ${r.status === "ranked" ? "" : "opacity-70"}`}>
                  <span className="w-9 shrink-0 text-center text-base font-bold tabular-nums text-zinc-300">{r.place !== null ? (MEDAL[r.place - 1] ?? r.place) : "—"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-zinc-100">{r.nick}{me && <span className="ml-2 text-xs font-medium text-amber-300">{t("та", "you")}</span>}</span>
                    <span className="block text-xs text-zinc-500 tabular-nums">
                      {r.status === "ranked"
                        ? t(`${r.trades} арилжаа · ${r.trades ? Math.round((r.wins / r.trades) * 100) : 0}% ашигтай · DD ${r.maxDdPct.toFixed(1)}%`, `${r.trades} trades · ${r.trades ? Math.round((r.wins / r.trades) * 100) : 0}% won · DD ${r.maxDdPct.toFixed(1)}%`)
                        : statusText(r)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-base font-semibold tabular-nums ${r.status === "void" ? "text-zinc-500" : tone(r.returnPct)}`}>{r.status === "void" ? "—" : pct(r.returnPct)}</span>
                </li>
              );
            })}
          </ol>
        ) : <p className="mt-2 px-4 text-sm text-zinc-400 sm:px-5">{t("Энэ сард хараахан хэн ч ороогүй байна. Эхний оролцогч болоорой.", "No one has entered this month yet. Be the first.")}</p>}
      </section>

      {winners.length > 0 && (
        <section className="card" aria-labelledby="winners-h">
          <h2 id="winners-h" className="card-title">{t("Өнгөрсөн сарын шилдгүүд", "Last month's top three")} · {name(last)}</h2>
          <ol className="mt-3 grid gap-2 sm:grid-cols-3">
            {winners.map((r) => (
              <li key={r.userId} className="glass-inset flex items-center gap-3 px-3.5 py-3">
                <span className="text-2xl" aria-hidden>{MEDAL[r.place! - 1]}</span>
                <span className="min-w-0"><span className="block truncate font-semibold text-zinc-100">{r.nick}</span><span className={`text-sm tabular-nums ${tone(r.returnPct)}`}>{pct(r.returnPct)}</span></span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

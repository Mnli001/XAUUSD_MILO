/**
 * The web bot's rules: how it takes one of the site's Setup signals on a demo account. They follow the MT5 robot's
 * Setup tool (mt5/XauBot.mq5 TakeOrder, SizeTrade, EntryBlockedWhy and its own loss limits) so what a member sees
 * here is what the robot would do on their broker:
 * - one entry per signal, only while the signal is under 30 minutes old (ORDER_MAX_AGE_SEC);
 * - not once price is past the stop, or has run more than 0.3 R past the entry toward the target (ORDER_SLIP_R);
 * - the setup's own stop and target prices, and its own closing time;
 * - size = risk % of the balance over the stop distance from the fill, times the setup's size factor (0.25–2), halved
 *   when the bot already holds a trade the same way; lots rounded down; below 0.01 it still takes the minimum lot
 *   unless that lot risks more than 5% of the balance (robot v3.95, MINLOT_MAX_RISK_PCT in lib/lot), then it skips;
 * - at most three of its own trades open (one per session rule);
 * - a daily loss stop (5% of the day's opening balance) and a drawdown stop (15% from the peak equity).
 * Pure: lib/demo/botDb.ts runs it.
 */
import { ORDER_MAX_AGE_SEC, ORDER_SLIP_R } from "../bot/live";
import { MINLOT_MAX_RISK_PCT } from "../lot";
import { CONTRACT, LOT_MAX, validateOrder, type Held, type Price, type Side } from "./engine";

import { BOT_DAILY_LOSS_PCT, BOT_DD_PCT, BOT_MAX_OPEN, BOT_SAME_DIR_MUL } from "./botRules";
export { BOT_DAILY_LOSS_PCT, BOT_DD_PCT, BOT_MAX_OPEN, BOT_RISK, BOT_SAME_DIR_MUL } from "./botRules";
/** The stop or target must be at least this far from the fill (a broker's minimum stop distance). */
const MIN_STOP = 0.05;

/** A Setup signal as the bot receives it (lib/setup/build AsianOrder). */
export type BotOrder = { id: number; rule: string; dir: 1 | -1; entry: number; sl: number; tp: number; ageSec: number; exitAt?: number; size: number };
export type BotSkip = "taken" | "old" | "pastStop" | "ran" | "close" | "exitPassed" | "full" | "small" | "margin";
export type BotEntry = { ok: { side: Side; lots: number; fill: number; sl: number; tp: number; exitAt: number | null } } | { skip: BotSkip; detail?: number };

const clampMul = (m: number) => (m > 0 ? Math.max(0.25, Math.min(2, m)) : 1);

export function botEntry(o: BotOrder, p: Price, ctx: { balance: number; leverage: number; riskPct: number; botOpen: { side: Side }[]; allOpen: Held[]; taken: boolean }, nowSec: number): BotEntry {
  if (ctx.taken) return { skip: "taken" };
  if (ctx.botOpen.length >= BOT_MAX_OPEN) return { skip: "full" };
  if (o.ageSec > ORDER_MAX_AGE_SEC) return { skip: "old" };
  const side: Side = o.dir > 0 ? "BUY" : "SELL";
  const risk = Math.abs(o.entry - o.sl);
  if (!(risk > 0)) return { skip: "close" };
  if (side === "BUY" ? p.bid <= o.sl : p.ask >= o.sl) return { skip: "pastStop" };
  const fill = side === "BUY" ? p.ask : p.bid;
  const ran = (o.dir * (fill - o.entry)) / risk;
  if (ran > ORDER_SLIP_R) return { skip: "ran", detail: Math.round(ran * 100) / 100 };
  const slD = side === "BUY" ? fill - o.sl : o.sl - fill;
  const tpD = side === "BUY" ? o.tp - fill : fill - o.tp;
  if (slD <= MIN_STOP || tpD <= MIN_STOP) return { skip: "close" };
  if (o.exitAt && nowSec >= o.exitAt) return { skip: "exitPassed" };
  const mul = clampMul(o.size) * (ctx.botOpen.some((x) => x.side === side) ? BOT_SAME_DIR_MUL : 1);
  const want = (ctx.balance * ctx.riskPct) / 100 * mul;
  let lots = Math.min(LOT_MAX, Math.floor((want / (slD * CONTRACT)) * 100 + 1e-9) / 100);
  if (lots < 0.01) {
    if (0.01 * slD * CONTRACT <= (MINLOT_MAX_RISK_PCT / 100) * ctx.balance + 1e-9) lots = 0.01;
    else return { skip: "small" };
  }
  const err = validateOrder({ side, type: "MARKET", lots, sl: o.sl, tp: o.tp }, p, { balance: ctx.balance, leverage: ctx.leverage, positions: ctx.allOpen });
  if (err === "margin") return { skip: "margin" };
  if (err) return { skip: "close" };
  return { ok: { side, lots, fill, sl: o.sl, tp: o.tp, exitAt: o.exitAt ?? null } };
}

/** The bot's own loss limits: the drawdown from its peak equity first (it then stops), then the day's loss. */
export function botGuard(x: { equity: number; peak: number; dayStartBalance: number; dayBotLoss: number }): "LOSS_DD" | "LOSS_DAY" | null {
  if (x.peak > 0 && x.equity <= x.peak * (1 - BOT_DD_PCT / 100)) return "LOSS_DD";
  if (x.dayStartBalance > 0 && x.dayBotLoss >= (x.dayStartBalance * BOT_DAILY_LOSS_PCT) / 100) return "LOSS_DAY";
  return null;
}

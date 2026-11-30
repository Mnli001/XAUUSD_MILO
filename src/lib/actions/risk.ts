"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "../auth";
import { getT } from "../prefs.server";
import { can } from "../tiers";
import { deleteRiskRule, saveRiskRule, type DailyBase, type PctOf, type ResetZone, type Unit } from "../risk";

export type RiskState = { ok?: string; error?: string };
const num = (v: FormDataEntryValue | null) => { const s = String(v ?? "").replace(",", ".").trim(); return s === "" ? null : Number(s); };

export async function saveRiskAction(_prev: RiskState, form: FormData): Promise<RiskState> {
  const user = await requireUser();
  const t = await getT();
  const login = String(form.get("login") ?? "");
  // Removing limits is open to everyone: a member who left Pro keeps the limits set before, and must be able to
  // take them off, or a breached overall limit would keep their robot off for good.
  if (login && form.get("remove") === "1") { await deleteRiskRule(user.id, login); revalidatePath("/bot"); return { ok: t("Хязгааруудыг арилгалаа.", "Limits removed.") }; }
  if (!can(user, "propFirm", new Date())) return { error: t("Prop firm горим Pro багцтай хэрэглэгчдэд.", "Prop firm mode comes with the Pro plan.") };
  if (!login) return { error: t("Эхлээд MT5-аа холбоно уу.", "Connect your MT5 first.") };
  const str = (k: string) => String(form.get(k) ?? "");
  const r = await saveRiskRule(user.id, login, {
    accountSize: num(form.get("accountSize")) ?? NaN,
    dailyLoss: num(form.get("dailyLoss")) ?? NaN,
    dailyUnit: str("dailyUnit") as Unit,
    dailyPctOf: str("dailyPctOf") as PctOf,
    dailyBase: str("dailyBase") as DailyBase,
    maxLoss: num(form.get("maxLoss")) ?? NaN,
    maxUnit: str("maxUnit") as Unit,
    profitTarget: num(form.get("profitTarget")),
    targetUnit: str("targetUnit") as Unit,
    countOpen: form.get("countOpen") === "on",
    blockAt: num(form.get("blockAt")) ?? NaN,
    closeAt: num(form.get("closeAt")) ?? NaN,
    resetHour: num(form.get("resetHour")) ?? NaN,
    resetZone: str("resetZone") as ResetZone,
    template: str("template") || null,
    closeOnBreach: form.get("closeOnBreach") === "on",
  }); // saveRiskRule checks every value and enum
  const errors = {
    accountSize: t("Эхний балансыг 0-ээс их тоогоор оруулна уу.", "Enter the initial balance as a number above 0."),
    dailyLoss: t("Өдрийн хязгаар 0–50% эсвэл эхний балансаас бага $ байна.", "The daily limit must be 0–50%, or dollars below the initial balance."),
    maxLoss: t("Нийт хязгаар 0–100% (эсвэл $) бөгөөд өдрийн хязгаараас бага биш байна.", "The overall limit must be 0–100% (or dollars) and not below the daily limit."),
    profitTarget: t("Ашгийн зорилт 0-ээс их байна.", "The profit target must be above 0."),
    buffer: t("Аюулгүйн зай 0–100% бөгөөд хаах түвшин нь зогсоох түвшнээс бага биш байна.", "The safety buffer must be 0–100%, with the close level not below the stop-new-trades level."),
    reset: t("Өдөр шинэчлэгдэх цагийг сонгоно уу.", "Choose when the day resets."),
  };
  if (r.error) return { error: errors[r.error] };
  revalidatePath("/bot");
  return { ok: t("Хадгаллаа. Дараагийн тайлангаас эхлэн мөрдөнө.", "Saved. It applies from the robot's next report.") };
}

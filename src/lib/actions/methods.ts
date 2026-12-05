"use server";
import "../i18n.server";
import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "../auth";
import { getT } from "../prefs.server";
import { saveMethods, savePaperMuted, setMethodStatus } from "../methods";

export type MethodsState = { error?: string; ok?: string };

/** A member's methods on /strategies: the ticked ones, at least one. */
export async function saveMethodsAction(_prev: MethodsState, form: FormData): Promise<MethodsState> {
  const user = await requireUser();
  const t = await getT();
  const r = await saveMethods(user.id, form.getAll("method").map(String));
  if (r.error === "empty") return { error: t("Дор хаяж нэг арга сонгоно уу", "Keep at least one method on") };
  if (r.error === "retired") return { error: t("Зогсоосон аргыг асааж болохгүй", "A stopped method cannot be turned on") };
  if (r.error) return { error: t("Хадгалж чадсангүй", "Could not save") };
  revalidatePath("/strategies");
  return { ok: t("Хадгаллаа", "Saved") };
}

/** 🧪 Paper signals off or on for this member (/strategies); the core and promoted methods still come. */
export async function savePaperAction(form: FormData) {
  const user = await requireUser();
  await savePaperMuted(user.id, form.get("muted") === "1");
  revalidatePath("/strategies");
  revalidatePath("/setup");
}

/** The admin's retire / restore button on /admin/strategies. */
export async function setMethodStatusAction(form: FormData) {
  const admin = await requireAdmin();
  await setMethodStatus(admin.id, String(form.get("id")), form.get("status") === "active" ? "active" : "retired", new Date());
  revalidatePath("/admin/strategies");
  revalidatePath("/strategies");
}

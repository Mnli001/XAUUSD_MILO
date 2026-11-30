"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "../auth";
import { getT } from "../prefs.server";
import { joinContest } from "../demo/contestDb";

export type ContestState = { ok?: string; error?: string };

/** Enters one of the member's demo accounts in this month's Demo contest. */
export async function joinContestAction(_prev: ContestState, form: FormData): Promise<ContestState> {
  const user = await requireUser();
  const t = await getT();
  const r = await joinContest(user.id, String(form.get("account") ?? ""), String(form.get("nick") ?? ""), new Date());
  if (r.error === "nick") return { error: t("Нэрээ 1–20 тэмдэгтээр оруулна уу.", "Enter a name of 1–20 characters.") };
  if (r.error === "account") return { error: t("Demo дансаа сонгоно уу.", "Choose your demo account.") };
  if (r.error === "joined") return { error: t("Та энэ сарын тэмцээнд аль хэдийн орсон байна.", "You are already in this month's contest.") };
  revalidatePath("/demo");
  return { ok: t("Тэмцээнд орлоо. Амжилт хүсье!", "You are in. Good luck!") };
}

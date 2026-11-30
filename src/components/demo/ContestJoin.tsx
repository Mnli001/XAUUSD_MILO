"use client";
import { useActionState } from "react";
import { joinContestAction, type ContestState } from "@/lib/actions/contest";
import { NICK_MAX } from "@/lib/demo/contest";
import { useT } from "../PrefsProvider";

/** The form that enters one demo account in this month's contest under a name of the member's choosing. */
export function ContestJoin({ accounts, suggest }: { accounts: { id: string; label: string }[]; suggest: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<ContestState, FormData>(joinContestAction, {});
  if (state.ok) return <p role="status" className="text-sm font-semibold text-emerald-400">{state.ok}</p>;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div>
        <label className="label" htmlFor="contest-nick">{t("Жагсаалтад харагдах нэр", "Name shown on the board")}</label>
        <input id="contest-nick" name="nick" className="input" maxLength={NICK_MAX} defaultValue={suggest} required />
      </div>
      <div>
        <label className="label" htmlFor="contest-account">{t("Оролцох demo данс", "Demo account to enter")}</label>
        <select id="contest-account" name="account" className="input" required>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </div>
      <button type="submit" className="btn min-h-11" disabled={pending}>{pending ? t("Түр хүлээнэ үү…", "One moment…") : t("Тэмцээнд орох", "Join the contest")}</button>
      {state.error && <p role="alert" className="text-sm text-red-400 sm:col-span-3">{state.error}</p>}
      <p className="text-xs leading-relaxed text-zinc-500 sm:col-span-3">{t("Сард нэг удаа, нэг дансаар орно. Орсны дараа дансаа reset хийх эсвэл устгавал тухайн сарын оролцоо хүчингүй болно.", "One entry a month, with one account. Resetting or deleting the account after joining voids the entry for the month.")}</p>
    </form>
  );
}

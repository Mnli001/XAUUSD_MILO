"use client";
import { useState, useSyncExternalStore } from "react";
import { useT } from "./PrefsProvider";
import { useInstall } from "./PushCard";
import { INSTALL_EVENT } from "./ServiceWorkerSetup";

export const DISMISS_KEY = "xau_install_dismissed";
const DISMISS_MS = 30 * 864e5;

const noSubscribe = () => () => {};
const isPhone = () => window.matchMedia("(max-width: 767px)").matches;
function dismissedRecently(): boolean {
  try { const at = Number(localStorage.getItem(DISMISS_KEY)); return at > 0 && Date.now() - at < DISMISS_MS; } catch { return false; }
}

/**
 * On a phone, a small note offering to put the site on the home screen as an app: one tap where the browser can
 * install (Android), the Share → Add to Home Screen steps on iPhone (where notifications need it). Closed, it stays
 * away for 30 days; it never shows on a computer or inside the installed app.
 */
export function InstallBanner() {
  const t = useT();
  const { prompt, installed, ios } = useInstall();
  const phone = useSyncExternalStore(noSubscribe, isPhone, () => false);
  const away = useSyncExternalStore(noSubscribe, dismissedRecently, () => true);
  const [closed, setClosed] = useState(false);
  if (!phone || installed || away || closed || (!prompt && !ios)) return null;
  const close = () => { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* shown again next time */ } setClosed(true); };
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice.catch(() => null);
    window.__xauInstall = null;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  };
  return (
    <section role="region" aria-label={t("Апп болгон суулгах", "Install as an app")} className="glass-banner mb-5 flex items-start gap-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-zinc-50">{t("XAU Analytics-ийг утсандаа апп болгох", "Put XAU Analytics on your phone as an app")}</p>
        {prompt ? (
          <p className="mt-1 text-zinc-300">{t("Нүүр дэлгэцнээс нэг товшилтоор нээгдэж, дохио, сэрэмжлүүлэг мэдэгдлээр ирнэ.", "It opens from your home screen in one tap, and signals and alerts arrive as notifications.")}</p>
        ) : (
          <p className="mt-1 text-zinc-300">{t("Safari-гийн доод талын Хуваалцах товч (дээш сумтай дөрвөлжин) → “Нүүр дэлгэцэнд нэмэх”. iPhone дээр мэдэгдэл авахад үүнийг хийх шаардлагатай.", "Safari's Share button (the square with an arrow) → “Add to Home Screen”. On iPhone this is needed for notifications.")}</p>
        )}
        {prompt && <button type="button" onClick={install} className="btn mt-3">{t("Апп болгон суулгах", "Install as an app")}</button>}
      </div>
      <button type="button" onClick={close} aria-label={t("Хаах", "Close")} className="-m-1 rounded-lg p-2 text-zinc-400 hover:text-zinc-100">✕</button>
    </section>
  );
}

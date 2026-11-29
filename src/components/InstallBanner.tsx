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
  const [guide, setGuide] = useState(false);
  const chrome = useSyncExternalStore(noSubscribe, () => /CriOS/.test(navigator.userAgent), () => false);
  if (!phone || installed || away || closed || (!prompt && !ios)) return null;
  const close = () => { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* shown again next time */ } setClosed(true); };
  const install = async () => {
    if (!prompt) { setGuide((g) => !g); return; } // iPhone: Apple lets only the person add it, from the Share menu
    await prompt.prompt();
    await prompt.userChoice.catch(() => null);
    window.__xauInstall = null;
    window.dispatchEvent(new Event(INSTALL_EVENT));
  };
  return (
    <section role="region" aria-label={t("Апп болгон суулгах", "Install as an app")} className="glass-banner mb-5 text-sm">
      <div className="flex items-center gap-2">
        <button type="button" onClick={install} aria-expanded={prompt ? undefined : guide} className="btn min-w-0 flex-1">{t("Апп болгон суулгах", "Install as an app")}</button>
        <button type="button" onClick={close} aria-label={t("Хаах", "Close")} className="-m-1 shrink-0 rounded-lg p-2 text-zinc-400 hover:text-zinc-100">✕</button>
      </div>
      {guide && (
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-zinc-300">
          <li>{chrome
            ? <>{t("Хаягийн мөрний баруун талын", "Tap")} <ShareIcon /> {t("товчийг дарна.", "on the right of the address bar.")}</>
            : <>{t("Safari-гийн доод талын", "Tap")} <ShareIcon /> {t("товчийг дарна.", "at the bottom of Safari.")}</>}</li>
          <li>{t("“Нүүр дэлгэцэнд нэмэх” → “Нэмэх”.", "“Add to Home Screen” → “Add”.")}</li>
        </ol>
      )}
    </section>
  );
}

/** The iPhone Share symbol (a square with an arrow out of it), so the step shows exactly what to look for. */
function ShareIcon() {
  return <svg aria-label="Share" role="img" viewBox="0 0 24 24" className="inline h-4 w-4 -translate-y-px text-sky-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M8 7l4-4 4 4M7 11H5v10h14V11h-2" /></svg>;
}

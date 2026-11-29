// @vitest-environment jsdom
import { act, render, screen, fireEvent } from "@testing-library/react";
import { vi } from "vitest";
vi.mock("@/components/PrefsProvider", async () => { const { mnT } = await import("@/lib/i18n"); return { useT: () => mnT }; });
vi.mock("@/lib/actions/push", () => ({ subscribePushAction: vi.fn(), testPushAction: vi.fn(), unsubscribePushAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
import { InstallBanner, DISMISS_KEY } from "@/components/InstallBanner";
import { INSTALL_EVENT } from "@/components/ServiceWorkerSetup";

const media = (phone: boolean, standalone = false) => vi.stubGlobal("matchMedia", (q: string) => ({
  matches: q.includes("standalone") ? standalone : phone, media: q, addEventListener: () => {}, removeEventListener: () => {},
}));
const ua = (s: string) => Object.defineProperty(navigator, "userAgent", { value: s, configurable: true });

beforeEach(() => { localStorage.clear(); window.__xauInstall = null; ua("Mozilla/5.0 (Linux; Android 14)"); });

test("on an Android phone that can install, it offers the app and asks the browser", async () => {
  media(true);
  const prompt = vi.fn(async () => {});
  render(<InstallBanner />);
  expect(screen.queryByRole("region")).toBeNull();
  await act(async () => { window.__xauInstall = Object.assign(new Event("x"), { prompt, userChoice: Promise.resolve({ outcome: "accepted" as const }) }); window.dispatchEvent(new Event(INSTALL_EVENT)); });
  fireEvent.click(screen.getByRole("button", { name: "Апп болгон суулгах" }));
  expect(prompt).toHaveBeenCalled();
});

test("on iPhone it explains the Share → Add to Home Screen steps", () => {
  media(true);
  ua("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
  render(<InstallBanner />);
  expect(screen.getByRole("region")).toHaveTextContent("Нүүр дэлгэцэнд нэмэх");
});

test("closing it keeps it away, and it never shows on a computer or inside the installed app", () => {
  media(true);
  ua("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
  const { unmount } = render(<InstallBanner />);
  fireEvent.click(screen.getByRole("button", { name: "Хаах" }));
  expect(screen.queryByRole("region")).toBeNull();
  expect(localStorage.getItem(DISMISS_KEY)).not.toBeNull();
  unmount();
  render(<InstallBanner />);
  expect(screen.queryByRole("region")).toBeNull();
  localStorage.clear();
  media(false);
  render(<InstallBanner />);
  expect(screen.queryByRole("region")).toBeNull();
  media(true, true);
  render(<InstallBanner />);
  expect(screen.queryByRole("region")).toBeNull();
});

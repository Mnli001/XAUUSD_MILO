// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { DemoBot, botStatusText } from "@/components/demo/DemoBot";
import type { DemoView } from "@/lib/demo/view";
import { MN_VIEWER } from "@/lib/viewer";

const view = (bot: Partial<DemoView["account"]["bot"]> = {}, history: DemoView["history"] = []): DemoView => ({
  account: { id: "acc", number: 104527, name: "Demo 1", leverage: 100, balance: 10_000, startBalance: 10_000, beginner: true, createdAt: 0, bot: { on: false, riskPct: 1, startedAt: null, guard: null, status: null, statusAt: null, ...bot } },
  state: { balance: 10_000, floating: 0, equity: 10_000, margin: 0, free: 10_000, level: null }, positions: [], pending: [], history, cash: [], missions: [], price: null,
});
const props = { price: { bid: 4000, ask: 4000.3 }, canOpenAnother: true, onDone: vi.fn(), onOpenedForBot: vi.fn() };

test("without a plan, it points to the plans instead of a start button", () => {
  render(<DemoBot view={view()} paid={false} {...props} />);
  expect(screen.getByRole("link", { name: "Багц үзэх" })).toHaveAttribute("href", "/plans");
  expect(screen.queryByRole("button", { name: "Bot-ыг энэ дансанд эхлүүлэх" })).toBeNull();
});

test("with a plan, it starts at the chosen risk", async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ view: view({ on: true }) })));
  vi.stubGlobal("fetch", fetchMock);
  render(<DemoBot view={view()} paid {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "2%" }));
  fireEvent.click(screen.getByRole("button", { name: "Bot-ыг энэ дансанд эхлүүлэх" }));
  await vi.waitFor(() => expect(props.onDone).toHaveBeenCalled());
  expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ account: "acc", action: "botStart", riskPct: 2 });
  vi.unstubAllGlobals();
});

test("an account with the member's own trades suggests a separate one for the bot", () => {
  const mine = { id: "h", side: "BUY" as const, type: "MARKET" as const, status: "CLOSED", lots: 0.1, price: null, openPrice: 4000, openedAt: 0, sl: null, tp: null, closePrice: 4001, closedAt: 1, closeReason: "MANUAL", profit: 10, note: null, createdAt: 0, source: "MANUAL" as const, rule: null, exitAt: null };
  render(<DemoBot view={view({}, [mine])} paid {...props} />);
  expect(screen.getByRole("button", { name: "Bot-д тусдаа данс нээж эхлүүлэх" })).toBeInTheDocument();
});

test("what it did, in words", () => {
  expect(botStatusText("ENTERED:BUY:ny-open-breakout", MN_VIEWER)).toBe("Нью-Йоркийн нээлтийн breakout: BUY орлоо.");
  expect(botStatusText("SKIP:ran:SELL:asian-breakout:0.42", MN_VIEWER)).toContain("0.42R");
  expect(botStatusText("LOSS_DAY", MN_VIEWER)).toContain("5%");
  expect(botStatusText(null, MN_VIEWER)).toContain("хүлээж");
});

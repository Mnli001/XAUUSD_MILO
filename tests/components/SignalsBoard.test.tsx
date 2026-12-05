// @vitest-environment jsdom
import { render, screen, fireEvent, within, cleanup } from "@testing-library/react";
import { vi } from "vitest";
vi.mock("@/components/PrefsProvider", async () => { const { MN_VIEWER } = await import("@/lib/viewer"); return { useViewer: () => MN_VIEWER }; });
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/liveClient", () => ({ useQuote: () => ({ price: 4012, bid: null, ask: null, at: 0, live: true, source: "mt5" }) }));
import { SignalsBoard } from "@/components/SignalsBoard";
import type { Board } from "@/lib/signalsBoard";

const at = new Date(Date.now() - 20 * 6e4).toISOString();
const board: Board = {
  today: { count: 2, expected: 4.4, cap: 6, weekday: true },
  timeline: [
    { id: "asian-breakout", name: "Азийн хүрээний breakout", tier: "proven", from: "15:00", to: "19:00", start: 7, state: "fired", note: "Идэвхтэй", side: "BUY", r: null, mine: true },
    { id: "pdhl-breakout-h4", name: "Өчигдрийн оргил/ёроолын breakout", tier: "paper", from: "16:00", to: "02:00", start: 8, state: "skipped", note: "Мэдээний улмаас алгассан", side: null, r: null, mine: true },
  ],
  active: [{ id: "s1", setupId: "pdhl-breakout-h4", name: "🧪 Өчигдрийн оргил/ёроолын breakout", tier: "paper", side: "BUY", entry: 4006, stop: 4000, target: 4018, rr: 2, size: 0.5, at, validTo: new Date(Date.now() + 10 * 6e4).toISOString(), robot: "off" }],
  closed: [{ id: "s0", name: "NY open", tier: "proven", side: "SELL", entry: 4020, kind: "WIN", r: 2, at }],
  methods: [
    { id: "core", name: "Үндсэн 3 setup", tier: "proven", status: "core", badge: "✅ Баталгаатай", trades: 10, winPct: 50, totalR: 3.2, pf: 1.6, last: [1, -1, 2], robot: true, bt: { avgR: 0.226, pf: 1.57, perDay: 0.2 } },
    { id: "pdhl-breakout-h4", name: "Өчигдрийн оргил/ёроолын breakout", tier: "paper", status: "paper", badge: "🧪 Туршилтын", trades: 0, winPct: null, totalR: 0, pf: null, last: [], robot: false, bt: { avgR: 0.049, pf: 1.11, perDay: 0.55 } },
  ],
  paperMuted: false,
};
afterEach(cleanup);

test("renders each section in order: today, active, closed, the methods' record", () => {
  render(<SignalsBoard board={board} locked={false} />);
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Өнөөдөр", "Идэвхтэй дохио", "Хаагдсан", "Арга барил бүрийн бодит үр дүн"]);
  expect(screen.getByText(/2 дохио ирсэн · ~4.4 хүлээгдэж буй/)).toBeInTheDocument();
  expect(screen.getByText("Мэдээний улмаас алгассан")).toBeInTheDocument();
  const card = screen.getByRole("article");
  expect(within(card).getByText("+1.00R")).toBeInTheDocument(); // (4012 − 4006) / 6 at the live price
  for (const text of ["R:R 1:2.0", "Хэмжээ ×0.5", "🤖 Робот орохгүй", "4,006.00", "4,000.00", "4,018.00"]) expect(within(card).getByText(text)).toBeInTheDocument();
  expect(screen.getByText("+2.00R")).toBeInTheDocument(); // the closed one
  expect(screen.getByRole("link", { name: "Арга барил сонгох" })).toHaveAttribute("href", "/strategies");
  expect(screen.getByRole("img", { name: /Сүүлийн 3 арилжааны R/ })).toBeInTheDocument();
});

test("the filter shows one tier at a time", () => {
  render(<SignalsBoard board={board} locked={false} />);
  fireEvent.click(screen.getByRole("button", { name: "✅ Баталгаатай" }));
  expect(screen.getByRole("button", { name: "✅ Баталгаатай" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.queryByText("Мэдээний улмаас алгассан")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "🧪 Туршилтын" }));
  expect(screen.getByRole("article")).toBeInTheDocument();
  expect(screen.queryByText("NY open")).toBeNull();
});

test("without a plan: no levels, a note instead", () => {
  render(<SignalsBoard board={{ ...board, active: [], closed: [] }} locked />);
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.getByText(/багцтай гишүүдэд харагдана/)).toBeInTheDocument();
});

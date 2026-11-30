// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { Masked, PlansCard } from "@/components/Paywall";
import { DirectionCardLocked, KeyLevelsLocked, hourCells } from "@/components/TodayCards";
import { ReasoningLocked } from "@/components/ReasoningPanel";
import { HourStrip } from "@/components/HourStrip";
import { lockedHourRows } from "@/lib/paywall";
import { mnT } from "@/lib/i18n";

test("the mask reads as ***** and tells a screen reader why", () => {
  render(<Masked t={mnT} />);
  expect(screen.getByText("*****")).toBeInTheDocument();
  expect(screen.getByText(/багц/)).toHaveClass("sr-only");
});

const now = new Date("2026-12-01T00:00:00Z");
const DAY = 864e5;
const fmt = (d: Date) => d.toISOString().slice(0, 10);

test("the plans card offers Signal, Robot and Pro a month each, each posting its own plan id", () => {
  const choose = vi.fn(async () => {});
  render(<PlansCard t={mnT} choose={choose} payOn contact={null} variant="full" now={now} fmt={fmt} />);
  for (const [name, price, plan] of [["Signal", "30,000₮", "SIGNAL"], ["Robot", "50,000₮", "ROBOT"], ["Pro", "90,000₮", "PRO"]]) {
    const card = screen.getByRole("heading", { name }).closest("li")!;
    expect(within(card).getByText(price)).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: /сонгох/i })).toBeEnabled();
    expect(card.querySelector('input[name="plan"]')).toHaveValue(plan);
  }
  expect(within(screen.getByRole("heading", { name: "Robot" }).closest("li")!).getByText(/MT5 робот/)).toBeInTheDocument();
  expect(screen.getByText(/Үнэгүй/)).toBeInTheDocument();
});

test("for a member it renews their own tier and says what the days left become on another", () => {
  render(<PlansCard t={mnT} choose={async () => {}} payOn contact={null} variant="full" now={now} fmt={fmt} current={{ tier: "SIGNAL", until: new Date(now.getTime() + 18 * DAY) }} />);
  const signal = screen.getByRole("heading", { name: "Signal" }).closest("li")!;
  expect(within(signal).getByRole("button", { name: /сунгах/i })).toBeInTheDocument();
  expect(signal).toHaveTextContent("2027-01-18"); // 18 left + 30
  const pro = screen.getByRole("heading", { name: "Pro" }).closest("li")!;
  expect(pro).toHaveTextContent(/18 хоног.*6 хоног/); // 18 × 30,000 / 90,000
  expect(pro).toHaveTextContent("2027-01-06");
});

test("with payments not set up yet, the plans still show but cannot be bought, and the admin contact is given", () => {
  render(<PlansCard t={mnT} choose={async () => {}} payOn={false} contact={{ text: "Telegram: @admin", url: null }} variant="full" now={now} fmt={fmt} />);
  for (const b of screen.getAllByRole("button", { name: /сонгох/i })) expect(b).toBeDisabled();
  expect(screen.getByText(/Онлайн төлбөр удахгүй/)).toBeInTheDocument();
  expect(screen.getByText("Telegram: @admin")).toBeInTheDocument();
});

test("anywhere but the Plans page the paywall is one slim strip that links to the plans", () => {
  render(<PlansCard t={mnT} choose={async () => {}} payOn contact={null} />);
  const strip = screen.getByTestId("plans-strip");
  expect(within(strip).getByRole("link", { name: "Багц сонгох" })).toHaveAttribute("href", "/plans");
  expect(strip).toHaveTextContent("Signal");
  expect(strip).toHaveTextContent("30,000₮");
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});

test("the strip names the tier a page needs, and the member's own tier", () => {
  render(<PlansCard t={mnT} choose={async () => {}} payOn contact={null} need="ROBOT" tier="SIGNAL" />);
  const strip = screen.getByTestId("plans-strip");
  expect(strip).toHaveTextContent("Robot");
  expect(strip).toHaveTextContent("50,000₮");
  expect(strip).toHaveTextContent(/Таны багц: Signal/);
});

test("the locked hour strip keeps every hour and its session but hides the odds and the move", () => {
  render(<HourStrip cells={hourCells(lockedHourRows(), 20, [])} locked />);
  expect(screen.getAllByTestId("hour")).toHaveLength(24);
  expect(screen.getAllByText("*****")).toHaveLength(1);
  expect(document.body.textContent).not.toMatch(/%|±\$|n=/);
  expect(screen.getByRole("link", { name: /Багц/ })).toHaveAttribute("href", "/plans");
});

test("locked rows carry no statistics at all", () => {
  for (const r of lockedHourRows()) expect([r.upPct, r.upPctCond, r.avgMove, r.n, r.nCond]).toEqual([null, null, null, 0, 0]);
});

test("the locked side card and levels card show only masks", () => {
  render(<><DirectionCardLocked /><KeyLevelsLocked /></>);
  expect(screen.getAllByText("*****").length).toBeGreaterThanOrEqual(8);
  const text = document.body.textContent ?? "";
  expect(text).not.toMatch(/\d[\d,]*\.\d{2}/); // no price
  expect(text).not.toMatch(/%/); // no percentage
  expect(text).not.toMatch(/[+−-]\d/); // no signed score
  expect(screen.getAllByRole("link", { name: /Багц/ })[0]).toHaveAttribute("href", "/plans");
});

test("the locked multi-strategy read never asks the server", () => {
  const f = vi.fn();
  vi.stubGlobal("fetch", f);
  render(<ReasoningLocked />);
  expect(screen.getAllByText("*****").length).toBeGreaterThanOrEqual(6);
  expect(f).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

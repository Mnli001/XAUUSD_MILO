// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("@/lib/actions/risk", () => ({ saveRiskAction: async () => ({}) }));
import { RiskCard } from "@/components/RiskCard";
import { DEFAULT_RULES, TEMPLATES } from "@/lib/risk";

const rule = { ...DEFAULT_RULES, accountSize: 10000, dailyLoss: 2, maxLoss: 6, profitTarget: 8, template: null };

test("two meters, the distance to the target, and a template fills every rule", () => {
  render(<RiskCard templates={TEMPLATES} view={{ login: "5001", rule, reading: { daily: { used: 124, limit: 200, pct: 62 }, max: { used: 180, limit: 600, pct: 30 }, target: { made: 300, goal: 800, pct: 38, left: 500 } }, breach: null }} />);
  expect(screen.getByRole("meter", { name: "Өдрийн хязгаар: 62% ашиглагдсан" })).toHaveAttribute("aria-valuenow", "62");
  expect(screen.getByRole("meter", { name: "Нийт хязгаар: 30%" })).toHaveAttribute("aria-valuenow", "30");
  expect(screen.getByRole("meter", { name: "Ашгийн зорилт хүртэл $500.00" })).toBeInTheDocument();
  expect(screen.getByText(/одоогийн дүрмийг шалгаад/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "The5ers High Stakes" }));
  expect(screen.getByLabelText("Өдрийн хязгаар")).toHaveValue(5);
  expect(screen.getByLabelText("Нийт хязгаар (эхний балансаас)")).toHaveValue(10);
  expect(screen.getByLabelText("Өдрийг юунаас хэмжих")).toHaveValue("HIGHER");
  expect(screen.getByLabelText("Өдрийн %-ийг юунаас")).toHaveValue("DAY");
  expect(screen.getByText(/2026-11-29-нд шалгасан/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "эх сурвалж" })).toHaveAttribute("href", "https://the5ers.com/high-stakes/");
  fireEvent.click(screen.getByRole("button", { name: "Funding Pips 2-Step" }));
  expect(screen.getByText(/баталгаажаагүй/)).toBeInTheDocument();
});

test("a stop is said plainly", () => {
  render(<RiskCard templates={TEMPLATES} view={{ login: "5001", rule: null, reading: null, breach: "RISK_MAX" }} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Нийт хязгаарт хүрсэн");
  expect(screen.queryByRole("button", { name: "Хязгаарыг арилгах" })).toBeNull();
});

test("prop mode with a robot older than protocol 17 says to get the new robot", () => {
  const { unmount } = render(<RiskCard templates={TEMPLATES} view={{ login: "5001", rule, reading: null, breach: null, oldRobot: true }} />);
  expect(screen.getByRole("status")).toHaveTextContent("шинэ XauBot.ex5");
  unmount();
  render(<RiskCard templates={TEMPLATES} view={{ login: "5001", rule, reading: null, breach: null }} />);
  expect(screen.queryByText(/шинэ XauBot.ex5/)).toBeNull();
});

// @vitest-environment jsdom
import { render, screen, fireEvent } from "@testing-library/react";
import { vi } from "vitest";
vi.mock("@/components/PrefsProvider", async () => { const { mnT } = await import("@/lib/i18n"); return { useT: () => mnT }; });
import { Onboarding } from "@/components/Onboarding";
import { onboardingSteps } from "@/lib/onboarding";

beforeEach(() => localStorage.clear());

test("lists the three steps, points at the next one, and keeps the bot for plan holders", () => {
  render(<Onboarding steps={onboardingSteps({ demoTraded: true, paid: false, botTried: false })} />);
  expect(screen.getByText("1/3 хийгдсэн")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Багцууд" })).toHaveAttribute("href", "/plans");
  expect(screen.queryByRole("link", { name: "Demo trade нээх" })).toBeNull(); // done
  expect(screen.getByText("Багцтай болсны дараа нээгдэнэ.")).toBeInTheDocument();
});

test("goes away when everything is done, or when hidden", () => {
  const { container } = render(<Onboarding steps={onboardingSteps({ demoTraded: true, paid: true, botTried: true })} />);
  expect(container).toBeEmptyDOMElement();
  render(<Onboarding steps={onboardingSteps({ demoTraded: false, paid: false, botTried: false })} />);
  fireEvent.click(screen.getByRole("button", { name: "Нуух" }));
  expect(screen.queryByText("Эхлэх 3 алхам")).toBeNull();
  expect(localStorage.getItem("xau_onboarding_hidden")).toBe("1");
});

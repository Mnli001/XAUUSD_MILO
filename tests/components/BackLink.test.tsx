// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { BackLink } from "@/components/learn/BackLink";

test("the way back out of the course is a full-size link with its destination in words", () => {
  render(<BackLink href="/learn" label="Бүх бүлэг" />);
  const a = screen.getByRole("link", { name: /Бүх бүлэг/ });
  expect(a).toHaveAttribute("href", "/learn");
  expect(a.className).toMatch(/min-h-11/);
});

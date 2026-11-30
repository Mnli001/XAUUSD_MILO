// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { vi } from "vitest";
import { Quiz } from "@/components/learn/Quiz";
import { PrefsProvider } from "@/components/PrefsProvider";
import { COURSE, checkQuiz, publicQuiz } from "@/lib/learn/course";

const lesson = COURSE[1].lessons[0];

test("the page holds no explanation until the answers are checked, then shows each one", async () => {
  const submit = vi.fn(async (_id: string, a: number[]) => checkQuiz(lesson, a));
  render(<PrefsProvider prefs={{ locale: "mn", theme: "dark", timeZone: "Asia/Ulaanbaatar" }}><Quiz lessonId={lesson.id} questions={publicQuiz(lesson)} submit={submit} next={null} passPct={80} best={null} /></PrefsProvider>);
  expect(document.body.textContent).not.toContain(lesson.quiz[0].why);
  for (const [qi, q] of lesson.quiz.entries()) {
    const group = screen.getByRole("group", { name: new RegExp(`^${qi + 1}\\.`) });
    fireEvent.click(within(group).getByLabelText(q.options[q.answer]));
  }
  fireEvent.click(screen.getByRole("button", { name: "Хариугаа шалгах" }));
  await waitFor(() => expect(document.body.textContent).toContain(lesson.quiz[0].why));
  expect(submit.mock.calls[0][1]).toEqual(lesson.quiz.map((q) => q.answer)); // the options' own indexes, whatever the shown order
  expect(screen.getByRole("status")).toHaveTextContent(`${lesson.quiz.length}/${lesson.quiz.length}`);
});

import { withRetry } from "@/lib/retry";

test("withRetry retries failures and returns the first success", async () => {
  let calls = 0;
  const seen: number[] = [];
  const r = await withRetry(async () => { if (++calls < 3) throw new Error("boom"); return "ok"; }, { attempts: 5, delayMs: 0, onRetry: (n) => seen.push(n) });
  expect(r).toBe("ok");
  expect(calls).toBe(3);
  expect(seen).toEqual([1, 2]);
});
test("withRetry gives up after the last attempt with the last error", async () => {
  let calls = 0;
  await expect(withRetry(async () => { calls++; throw new Error(`fail ${calls}`); }, { attempts: 3, delayMs: 0 })).rejects.toThrow("fail 3");
  expect(calls).toBe(3);
});

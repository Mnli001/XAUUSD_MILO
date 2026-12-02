import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { parseLocale } from "@/lib/prefs";
import { LIMITS, hit } from "@/lib/rateLimit";
import {
  MAX_MESSAGE_CHARS, MAX_OUTPUT_TOKENS, MAX_TURNS, METHOD_MODEL, SAVE_METHOD_TOOL, SYSTEM_PROMPT,
  buildMessages, interviewLocale, methodResultSchema, openInterview, saveTurn, userTurns, type MethodResult,
} from "@/lib/methodChat";

export const dynamic = "force-dynamic";
const MAX_BODY_BYTES = 4096;
/** The reply streams as plain text; one END mark then says how the turn ended: done (method saved), error or refusal.
 *  components/MethodChat reads the same mark. */
const END = "\u0004";

const bodySchema = z.object({ message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS) });
const json = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

/** One member message to the method interview; answers with the interviewer's reply, streamed. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return json("unauthorized", 401);
  if (!process.env.ANTHROPIC_API_KEY) return json("unavailable", 503);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return json("too large", 413);
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return json("too large", 413);
  let parsed;
  try { parsed = bodySchema.safeParse(JSON.parse(raw)); } catch { return json("bad", 400); }
  if (!parsed.success) return json("bad", 400);
  if (!(await hit("methodChat", user.id, LIMITS.methodChat))) return json("rate", 429);

  const locale = interviewLocale(parseLocale(user.locale));
  const interview = await openInterview(user.id, locale);
  const transcript = interview.transcript ?? [];
  if (userTurns(transcript) >= MAX_TURNS) {
    await saveTurn(interview.id, transcript, { close: true }); // ran out of turns without a save; the next message starts afresh
    return json("limit", 409);
  }
  const message = parsed.data.message;
  const lang = interview.locale === "en" ? "en" : "mn";

  const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  const stream = client.messages.stream({
    model: METHOD_MODEL,
    max_tokens: MAX_OUTPUT_TOKENS,
    output_config: { effort: "low" }, // a short interview question needs little thinking; keeps the 600-token turn for text
    // tools render before system, so this one breakpoint caches the tool schema and the prompt together
    tools: [SAVE_METHOD_TOOL],
    system: [{ type: "text", text: SYSTEM_PROMPT[lang], cache_control: { type: "ephemeral" } }],
    messages: buildMessages(transcript, message),
  });

  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      // the reader may have left; the turn is still finished and saved
      const send = (s: string) => { try { controller.enqueue(enc.encode(s)); } catch { /* closed by the client */ } };
      stream.on("text", send);
      let end = "";
      try {
        const msg = await stream.finalMessage();
        let reply = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
        let result: MethodResult | null = null;
        if (msg.stop_reason === "refusal") {
          end = "refusal";
        } else {
          const call = msg.content.find((b) => b.type === "tool_use" && b.name === "save_method");
          // a cut-off tool input can still parse; only a finished call is trusted, and only after validation
          if (call?.type === "tool_use" && msg.stop_reason !== "max_tokens") {
            const r = methodResultSchema.safeParse(call.input);
            if (r.success) { result = r.data; end = "done"; }
            else console.warn("[method-chat] save_method input rejected", r.error.issues.slice(0, 3).map((i) => i.path.join(".")));
          }
        }
        if (!reply) reply = "…"; // the API refuses an empty assistant turn when the history is replayed
        await saveTurn(interview.id, [...transcript, { role: "user", text: message }, { role: "assistant", text: reply }], { result });
      } catch (e) {
        console.error("[method-chat] turn failed", e instanceof Error ? e.message : e);
        end = "error"; // nothing saved: the member can send the same message again
      }
      if (end) send(END + end);
      try { controller.close(); } catch { /* already closed */ }
    },
  });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "x-content-type-options": "nosniff", "cache-control": "no-store" } });
}

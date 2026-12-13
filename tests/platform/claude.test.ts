import { beforeEach, expect, it, vi } from "vitest";
import { parseReportReply, REPORT_PROMPT, REPORT_SYSTEM } from "../../src/core/scoreReport";

// The real Anthropic SDK runs; only the network (Tauri's fetch) is stubbed.
const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit): Promise<Response> => new Response());
vi.mock("@tauri-apps/plugin-http", () => ({ fetch: (url: unknown, init?: RequestInit) => fetchMock(url, init) }));

const { callClaude } = await import("../../src/platform/claude");

const reply = (text: string) =>
  new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text }] }), {
    headers: { "content-type": "application/json" },
  });
const sent = () => JSON.parse(String(fetchMock.mock.calls[0][1]!.body));

beforeEach(() => vi.clearAllMocks());

it("sends a screenshot with the prompt and checks the reply", async () => {
  fetchMock.mockImplementation(async () => reply('{"categories":[{"number":1,"name":"A","pct":71,"questions":31}],"overall":null}'));
  const text = await callClaude("k", "claude-opus-5-5", REPORT_SYSTEM, REPORT_PROMPT, { image: { mediaType: "image/png", data: "QUJD" } });
  expect(sent().messages).toEqual([
    { role: "user", content: [{ type: "image", source: { type: "base64", media_type: "image/png", data: "QUJD" } }, { type: "text", text: REPORT_PROMPT }] },
  ]);
  expect(parseReportReply(text)).toEqual({ categories: [{ number: 1, name: "A", pct: 71, questions: 31 }] });
});

it("sends a prompt without a picture as plain text", async () => {
  fetchMock.mockImplementation(async () => reply("ok"));
  await callClaude("k", "claude-opus-5-5", "s", "p");
  expect(sent().messages).toEqual([{ role: "user", content: "p" }]);
});

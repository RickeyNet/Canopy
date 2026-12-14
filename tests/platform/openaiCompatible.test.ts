import { beforeEach, describe, expect, it, vi } from "vitest";
import { briefPrompt, COACH_SYSTEM } from "../../src/core/aiContext";
import { loadPack } from "../../src/core/packs";
import { parseTestReply } from "../../src/core/testSession";
import { parseReportReply, REPORT_PROMPT, REPORT_SYSTEM } from "../../src/core/scoreReport";

// The real `openai` SDK runs; only the network (Tauri's fetch) and the keychain are stubbed.
const fetchMock = vi.fn(async (_url: unknown, _init?: RequestInit): Promise<Response> => reply("ok"));
const invoke = vi.fn(async (_cmd: string, _args?: unknown): Promise<unknown> => "sk-saved-secret");
vi.mock("@tauri-apps/plugin-http", () => ({ fetch: (url: unknown, init?: RequestInit) => fetchMock(url, init) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args?: unknown) => invoke(cmd, args) }));

const { aiReady, CoachError, complete } = await import("../../src/platform/ai");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "retry-after-ms": "1" } });
const message = (...content: unknown[]) =>
  json({ id: "r", object: "response", status: "completed", output: [{ type: "reasoning", id: "x", summary: [] }, { type: "message", role: "assistant", content }] });
function reply(text: string) {
  return message({ type: "output_text", text, annotations: [] });
}
const failure = (p: Promise<string>) => p.then(() => { throw new Error("expected a failure"); }, (e) => e as InstanceType<typeof CoachError>);
const sent = () => {
  const [url, init] = fetchMock.mock.calls[0];
  return { url: String(url), auth: new Headers(init!.headers).get("authorization"), body: JSON.parse(String(init!.body)) };
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockImplementation(async () => reply("ok"));
  invoke.mockImplementation(async () => "sk-saved-secret");
});

const quiz = { questions: [{ subtopicId: "1.1", q: "Which?", choices: ["a", "b", "c", "d"], answer: 1, explanation: "Because b.", whyWrong: { 0: "not a", 2: "not c", 3: "not d" } }] };
const quizOk = (text: string) => {
  const r = parseTestReply(text, loadPack("scor-350-701"), { newId: () => "q1", rand: () => 0.999999 });
  return "questions" in r ? r.questions.map((q) => [q.q, q.choices, q.answer, q.whyWrong]) : r;
};
const parsedQuiz = [["Which?", ["a", "b", "c", "d"], 1, ["not a", "", "not c", "not d"]]];

describe.each([
  ["openai", "https://api.openai.com/v1/responses", "gpt-6.2-sol"],
  ["xai", "https://api.x.ai/v1/responses", "grok-4.7"],
] as const)("%s provider", (provider, url, defaultModel) => {
  const run = (model = "") => complete(COACH_SYSTEM, briefPrompt("CTX"), { provider, model });

  it("writes a coach brief with its own saved key, default model and vendor URL", async () => {
    fetchMock.mockImplementation(async () => reply("- study 1.1"));
    expect(await run()).toBe("- study 1.1");
    expect(invoke).toHaveBeenCalledWith("get_api_key", { provider });
    expect(sent()).toEqual({
      url,
      auth: "Bearer sk-saved-secret",
      body: { model: defaultModel, store: false, input: [{ role: "system", content: COACH_SYSTEM }, { role: "user", content: briefPrompt("CTX") }] },
    });
  });

  it("sends a screenshot with the prompt and checks the reply", async () => {
    fetchMock.mockImplementation(async () => reply('{"categories":[{"number":1,"name":"A","pct":71,"questions":31}],"overall":null}'));
    const text = await complete(REPORT_SYSTEM, REPORT_PROMPT, { provider, model: "", image: { mediaType: "image/png", data: "QUJD" } });
    expect(sent().body.input[1].content).toEqual([
      { type: "input_image", image_url: "data:image/png;base64,QUJD", detail: "high" },
      { type: "input_text", text: REPORT_PROMPT },
    ]);
    expect(parseReportReply(text)).toEqual({ categories: [{ number: 1, name: "A", pct: 71, questions: 31 }] });
    fetchMock.mockImplementation(async () => reply("Sorry, that looks like a cat."));
    expect(parseReportReply(await complete("s", "p", { provider, model: "" }))).toHaveProperty("error");
  });

  it("builds a quiz on a typed model id", async () => {
    fetchMock.mockImplementation(async () => reply("```json\n" + JSON.stringify(quiz) + "\n```"));
    expect(quizOk(await run("my-model"))).toEqual(parsedQuiz);
    expect(sent().body.model).toBe("my-model");
  });

  it("is ready only with a saved key", async () => {
    expect(await aiReady(provider)).toBe(true);
    invoke.mockImplementation(async () => null);
    expect(await aiReady(provider)).toBe(false);
    expect((await failure(run())).kind).toBe("no-key");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [401, { error: { message: "Incorrect API key provided: sk-sav***cret", code: "invalid_api_key" } }, "bad-key"],
    [400, { code: "Client specified an invalid argument", error: "Incorrect API key provided: sk***et." }, "bad-key"],
    [400, { error: { message: "The requested model does not exist.", code: "model_not_found" } }, "model-not-available"],
    [404, { error: "The model m does not exist" }, "model-not-available"],
    [403, { error: "no permission" }, "model-not-available"],
    [429, { error: { message: "Rate limit reached", type: "requests", code: "rate_limit_exceeded" } }, "rate-limited"],
    [429, { error: { message: "You exceeded your quota", type: "insufficient_quota", code: "insufficient_quota" } }, "usage-limit"],
    [429, { error: { message: "No credits", code: "credit_balance_exhausted" } }, "usage-limit"],
    [429, { error: { message: "Spend limit", code: "project_spend_limit_exceeded" } }, "usage-limit"],
    [400, { error: { message: "Unsupported parameter" } }, "failed"],
    [500, { error: { message: "boom" } }, "failed"],
  ])("maps HTTP %i %j to %s without repeating the vendor's text", async (status, body, kind) => {
    fetchMock.mockImplementation(async () => json(body, status));
    const e = await failure(run());
    expect(e).toBeInstanceOf(CoachError);
    expect(e.kind).toBe(kind);
    expect(e.message).not.toMatch(/sk|boom|Incorrect/);
  });

  it("reports no connection", async () => {
    fetchMock.mockImplementation(async () => { throw new TypeError("network down"); });
    expect((await failure(run())).kind).toBe("offline");
  });

  it("reports a refusal and an empty reply", async () => {
    fetchMock.mockImplementation(async () => message({ type: "refusal", refusal: "no" }));
    expect((await failure(run())).kind).toBe("refused");
    fetchMock.mockImplementation(async () => reply("  "));
    expect((await failure(run())).message).toBe("empty reply");
  });
});

it("reports a timeout", async () => {
  vi.useFakeTimers();
  try {
    fetchMock.mockImplementation((_url, init) => new Promise((_, reject) => {
      init!.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));
    const result = failure(complete("s", "p", { provider: "openai", model: "" }));
    await vi.advanceTimersByTimeAsync(300_000);
    expect((await result).kind).toBe("timeout");
  } finally {
    vi.useRealTimers();
  }
});

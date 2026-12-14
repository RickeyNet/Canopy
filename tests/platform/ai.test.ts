import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadPack } from "../../src/core/packs";
import { parseTestReply } from "../../src/core/testSession";
import { parseReportReply } from "../../src/core/scoreReport";

const invoke = vi.fn(async (_cmd: string, _args?: unknown): Promise<unknown> => null);
const callClaude = vi.fn(async (..._args: unknown[]) => "api reply");
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args?: unknown) => invoke(cmd, args) }));
vi.mock("../../src/platform/claude", () => ({ callClaude: (...args: unknown[]) => callClaude(...args) }));

const { aiReady, CoachError, complete } = await import("../../src/platform/ai");

beforeEach(() => {
  vi.clearAllMocks();
  invoke.mockImplementation(async () => null);
});

const quiz = { questions: [{ subtopicId: "1.1", q: "Which?", choices: ["a", "b", "c", "d"], answer: 1, explanation: "Because b.", whyWrong: { 0: "not a", 2: "not c", 3: "not d" } }] };
const quizOk = (text: string) => {
  const r = parseTestReply(text, loadPack("scor-350-701"), { newId: () => "q1", rand: () => 0.999999 });
  return "questions" in r ? r.questions.map((q) => [q.q, q.choices, q.answer, q.whyWrong]) : r;
};
const parsedQuiz = [["Which?", ["a", "b", "c", "d"], 1, ["not a", "", "not c", "not d"]]];
const PNG = { mediaType: "image/png", data: "QUJD" } as const;
const failure = (p: Promise<string>) => p.then(() => { throw new Error("expected a failure"); }, (e) => e as InstanceType<typeof CoachError>);

describe("Claude Code provider", () => {
  it("builds a quiz from the CLI's reply, sending prompt and system to the Rust command without reading any key", async () => {
    invoke.mockResolvedValueOnce("Here is your quiz:\n```json\n" + JSON.stringify(quiz) + "\n```\nGood luck!");
    const text = await complete("SYS", "PROMPT", { provider: "claude-code", model: "" });
    expect(quizOk(text)).toEqual(parsedQuiz);
    expect(invoke.mock.calls).toEqual([["claude_code_complete", { system: "SYS", prompt: "PROMPT", model: null }]]);
  });

  it("asks for a longer wait when the caller needs one (a practice test)", async () => {
    invoke.mockResolvedValueOnce("ok");
    await complete("SYS", "PROMPT", { provider: "claude-code", model: "", timeoutMs: 240_000 });
    expect(invoke.mock.calls.at(-1)).toEqual(["claude_code_complete", { system: "SYS", prompt: "PROMPT", model: null, timeoutSecs: 240 }]);
  });

  it("passes a chosen model on", async () => {
    invoke.mockResolvedValueOnce("ok");
    await complete("s", "p", { provider: "claude-code", model: "claude-haiku-5-5" });
    expect(invoke).toHaveBeenCalledWith("claude_code_complete", { system: "s", prompt: "p", model: "claude-haiku-5-5" });
  });

  it("sends a picture to the Rust command and gets the report back", async () => {
    invoke.mockResolvedValueOnce('{"categories":[{"number":1,"name":"A","pct":71,"questions":31}]}');
    const text = await complete("s", "p", { provider: "claude-code", model: "", image: PNG });
    expect(invoke).toHaveBeenCalledWith("claude_code_complete", { system: "s", prompt: "p", model: null, image: PNG });
    expect(parseReportReply(text)).toEqual({ categories: [{ number: 1, name: "A", pct: 71, questions: 31 }] });
  });

  it.each([
    ["not-installed", /isn't installed/],
    ["not-signed-in", /isn't signed in/],
    ["usage-limit", /usage limit/],
    ["timeout", /timed out/],
    ["model-not-available", /model/],
  ])("turns the native %s error into a CoachError", async (kind, message) => {
    invoke.mockRejectedValueOnce({ kind, detail: "" });
    const e = await failure(complete("s", "p", { provider: "claude-code", model: "" }));
    expect(e).toBeInstanceOf(CoachError);
    expect(e.kind).toBe(kind);
    expect(e.message).toMatch(message);
  });

  it("keeps the CLI's own words for other failures", async () => {
    invoke.mockRejectedValueOnce({ kind: "failed", detail: "API Error: 500" });
    expect((await failure(complete("s", "p", { provider: "claude-code", model: "" }))).message).toContain("API Error: 500");
  });

  it("needs no key to be ready", async () => {
    expect(await aiReady("claude-code")).toBe(true);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("Anthropic API-key provider", () => {
  it("calls the API with the saved Anthropic key, the chosen model and the caller's timeout", async () => {
    invoke.mockResolvedValueOnce("sk-saved");
    expect(await complete("s", "p", { provider: "anthropic", model: "claude-opus-5-5", timeoutMs: 60_000 })).toBe("api reply");
    expect(invoke).toHaveBeenCalledWith("get_api_key", { provider: "anthropic" });
    expect(callClaude).toHaveBeenCalledWith("sk-saved", "claude-opus-5-5", "s", "p", { timeoutMs: 60_000 });
  });

  it("hands a picture to the API", async () => {
    await complete("s", "p", { provider: "anthropic", model: "m", apiKey: "k", image: PNG });
    expect(callClaude).toHaveBeenCalledWith("k", "m", "s", "p", { timeoutMs: undefined, image: PNG });
  });

  it("tries a typed key without reading the saved one", async () => {
    await complete("s", "p", { provider: "anthropic", model: "m", apiKey: "sk-typed" });
    expect(invoke).not.toHaveBeenCalled();
    expect(callClaude).toHaveBeenCalledWith("sk-typed", "m", "s", "p", { timeoutMs: undefined });
  });

  it("says no key when none is saved", async () => {
    expect((await failure(complete("s", "p", { provider: "anthropic", model: "m" }))).kind).toBe("no-key");
    expect(callClaude).not.toHaveBeenCalled();
    expect(await aiReady("anthropic")).toBe(false);
  });
});

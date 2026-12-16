import { expect, it, vi } from "vitest";

const invoke = vi.fn().mockResolvedValue([]);
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
const { windowsMedia } = await import("../../src/platform/windowsMedia");

it("sends controls only to the chosen session and serializes timer changes even after a failure", async () => {
  let fail!: () => void;
  invoke.mockReturnValueOnce(new Promise((_, reject) => { fail = () => reject(new Error("Disconnected")); }));
  const pause = windowsMedia({ type: "control", player: 7, action: "pause" });
  const detach = windowsMedia({ type: "sync", player: null, until: null });
  const attach = windowsMedia({ type: "sync", player: 9, until: 1700000000000 });
  await Promise.resolve();
  expect(invoke).toHaveBeenCalledTimes(1);
  fail();
  await expect(pause).rejects.toThrow("Disconnected");
  await Promise.all([detach, attach]);
  expect(invoke.mock.calls).toEqual([
    ["windows_media", { request: { type: "control", player: 7, action: "pause" } }],
    ["windows_media", { request: { type: "sync", player: null, until: null } }],
    ["windows_media", { request: { type: "sync", player: 9, until: 1700000000000 } }],
  ]);
});

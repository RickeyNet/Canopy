import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn(async (_cmd: string, _args?: unknown) => undefined);
const granted = vi.fn(async () => false);
const request = vi.fn(async () => "granted");
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args?: unknown) => invoke(cmd, args) }));
vi.mock("@tauri-apps/plugin-notification", () => ({ isPermissionGranted: () => granted(), requestPermission: () => request() }));

const { ensureNotifyPermission, scheduleNotices } = await import("../../src/platform/notify");

beforeEach(() => vi.clearAllMocks());

describe("notify", () => {
  it("hands the planned notices to the native clock with their times in Unix ms", async () => {
    await scheduleNotices([{ id: "break-s1", at: "2026-12-11T10:25:00.000Z", title: "Break: 15 pushups", body: "Round 1 done." }]);
    expect(invoke).toHaveBeenCalledWith("schedule_notices", {
      notices: [{ id: "break-s1", atMs: Date.parse("2026-12-11T10:25:00.000Z"), title: "Break: 15 pushups", body: "Round 1 done." }],
    });
  });

  it("cancels by sending an empty plan", async () => {
    await scheduleNotices([]);
    expect(invoke).toHaveBeenCalledWith("schedule_notices", { notices: [] });
  });

  it("asks for permission only when it isn't granted yet", async () => {
    expect(await ensureNotifyPermission()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    granted.mockResolvedValueOnce(true);
    expect(await ensureNotifyPermission()).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    request.mockResolvedValueOnce("denied");
    expect(await ensureNotifyPermission()).toBe(false);
  });
});

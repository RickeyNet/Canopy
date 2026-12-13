import { describe, expect, it } from "vitest";
import {
  compareVersions,
  downloadPercent,
  isNewer,
  UPDATE_IDLE,
  updateBusy,
  updateReducer,
  updateStatusText,
  type UpdateEvent,
  type UpdateState,
} from "../../src/core/update";

const run = (events: UpdateEvent[], from: UpdateState = UPDATE_IDLE) => events.reduce(updateReducer, from);
const found = (version: string | null, currentVersion = "0.1.0"): UpdateEvent => ({ type: "checked", currentVersion, version });

describe("compareVersions", () => {
  it("orders major, minor and patch numerically", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("1.2.3", "1.2.10")).toBe(-1);
    expect(compareVersions("v2.0.0", "1.99.99")).toBe(1);
  });
  it("puts a pre-release before its release and orders pre-releases", () => {
    expect(compareVersions("1.0.0-beta", "1.0.0")).toBe(-1);
    expect(compareVersions("1.0.0", "1.0.0-test")).toBe(1);
    expect(compareVersions("1.0.0-alpha", "1.0.0-alpha.1")).toBe(-1);
    expect(compareVersions("1.0.0-beta.2", "1.0.0-beta.11")).toBe(-1);
    expect(compareVersions("1.0.0-1", "1.0.0-alpha")).toBe(-1);
    expect(compareVersions("1.0.0-rc.1", "1.0.0-beta.9")).toBe(1);
  });
  it("ignores build metadata and rejects what is not a version", () => {
    expect(compareVersions("1.0.0+abc", "1.0.0+def")).toBe(0);
    expect(compareVersions("latest", "1.0.0")).toBeNull();
    expect(isNewer("garbage", "0.1.0")).toBe(false);
    expect(isNewer("0.2.0", "0.1.0")).toBe(true);
    expect(isNewer("0.1.0", "0.1.0")).toBe(false);
  });
});

describe("updateReducer", () => {
  it("reports the latest version when nothing newer is offered", () => {
    expect(run([{ type: "check" }, found(null)])).toEqual({ kind: "current", version: "0.1.0" });
    // A server offering an older or equal version is no update either.
    expect(run([{ type: "check" }, found("0.0.9")])).toEqual({ kind: "current", version: "0.1.0" });
  });

  it("offers a newer version, downloads with progress, then waits for a restart", () => {
    let s = run([{ type: "check" }, { type: "checked", currentVersion: "0.1.0", version: "0.2.0", notes: "Fixes" }]);
    expect(s).toEqual({ kind: "available", version: "0.2.0", currentVersion: "0.1.0", notes: "Fixes", date: undefined });
    s = run([{ type: "download" }, { type: "started", total: 200 }, { type: "progress", bytes: 50 }], s);
    expect(downloadPercent(s)).toBe(25);
    expect(updateBusy(s)).toBe(true);
    expect(updateStatusText(s)).toBe("Downloading 0.2.0… 25%");
    s = run([{ type: "progress", bytes: 150 }], s);
    expect(downloadPercent(s)).toBe(100);
    s = run([{ type: "finished" }], s);
    expect(s).toEqual({ kind: "installing", version: "0.2.0" });
    s = run([{ type: "installed" }], s);
    expect(s).toEqual({ kind: "ready", version: "0.2.0" });
    expect(updateBusy(s)).toBe(false);
  });

  it("has no percentage when the size is unknown", () => {
    const s = run([{ type: "check" }, found("0.2.0"), { type: "download" }, { type: "started" }, { type: "progress", bytes: 10 }]);
    expect(downloadPercent(s)).toBeNull();
    expect(updateStatusText(s)).toBe("Downloading 0.2.0…");
  });

  it("records where a failure happened, and a new check starts over", () => {
    const checkFail = run([{ type: "check" }, { type: "failed", message: "offline" }]);
    expect(checkFail).toEqual({ kind: "error", during: "check", message: "offline" });
    const installFail = run([{ type: "check" }, found("0.2.0"), { type: "download" }, { type: "failed", message: "bad" }]);
    expect(installFail).toMatchObject({ kind: "error", during: "install" });
    expect(run([{ type: "check" }], installFail)).toEqual({ kind: "checking" });
  });

  it("ignores events that don't fit the current state", () => {
    const checking = run([{ type: "check" }]);
    expect(run([{ type: "check" }], checking)).toBe(checking);
    expect(run([{ type: "download" }])).toBe(UPDATE_IDLE);
    expect(run([found("0.2.0")])).toBe(UPDATE_IDLE);
    expect(run([{ type: "failed", message: "x" }])).toBe(UPDATE_IDLE);
    const downloading = run([{ type: "check" }, found("0.2.0"), { type: "download" }]);
    expect(run([{ type: "check" }], downloading)).toBe(downloading);
  });
});

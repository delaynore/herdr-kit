import { expect, test } from "bun:test";
import { updateState, offerState, progressSteps } from "../herdr/mods/kit/update-state.js";

test("an unchecked channel is distinct from a successful check", () => {
  expect(updateState({})).toBe("unchecked");
  expect(updateState({ checked: 1 })).toBe("current");
  expect(updateState({ checked: 1, available: { id: "v2" } })).toBe("available");
});

test("the queued build takes priority over later checks and hidden offers", () => {
  const available = { id: "v3" }, s = { available, later: 200 };
  expect(updateState(s, 100000)).toBe("later");
  expect(updateState(s, 200000)).toBe("available");
  expect(updateState({ ...s, skip: "v3" })).toBe("skipped");
  const queued = { ...s, pending: { id: "v2" } };
  expect(updateState(queued)).toBe("pending");
  expect(offerState(queued, 200000)).toBe("available");
  expect(updateState({ checked: 1, later: 500 }, 10)).toBe("current");
});

test("only the current stage moves and a completed download stays filled", () => {
  expect(progressSteps("check")).toEqual(["active"]);
  expect(progressSteps("install")).toEqual(["active", "waiting"]);
  expect(progressSteps("installing")).toEqual(["done", "active"]);
});

test("saving preferences never inserts an update progress bar", () => {
  expect(progressSteps("set")).toEqual([]);
  expect(progressSteps("check")).toEqual(["active"]);
});

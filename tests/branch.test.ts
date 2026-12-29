import { expect, test } from "bun:test";
import { refreshBranch } from "../herdr/mods/kit/branch.js";

test("an open chat follows a switch and detached HEAD without redrawing unchanged names", async () => {
  const page = { cwd: "shop", branch: "demo", nextBranchRead: 0 };
  let branch: string | null = "master", calls = 0, draws = 0;
  const engine = { async call() { calls++; return { branch }; } };
  const check = () => refreshBranch(page, engine, () => draws++);
  await check();
  expect(page.branch).toBe("master");
  await check();
  expect(calls).toBe(1);
  page.nextBranchRead = 0;
  await check();
  expect(draws).toBe(1);
  branch = null;
  page.nextBranchRead = 0;
  await check();
  expect(page.branch).toBeNull();
  expect(draws).toBe(2);
});

test("a reply from before reconnect cannot restore the old branch", async () => {
  const page = { cwd: "shop", branch: "demo" };
  const read = Promise.withResolvers();
  const old = refreshBranch(page, { call: () => read.promise }, () => {});
  await refreshBranch(page, { call: async () => ({ branch: "master" }) }, () => {}, true);
  read.resolve({ branch: "demo" });
  await old;
  expect(page.branch).toBe("master");
});

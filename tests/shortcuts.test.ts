import { expect, test } from "bun:test";
import { shortcuts } from "../herdr/mods/kit/shortcuts.js";

test("hiding even the last shortcut keeps the entire team available", () => {
  const team = [{ id: "shop" }, { id: "site" }];
  expect(shortcuts(team, undefined)).toEqual(team);
  expect(shortcuts(team, ["shop"])).toEqual([{ id: "site" }]);
  expect(shortcuts(team, ["shop", "site"])).toEqual([]);
  expect(team.length).toBe(2);
});

import { expect, test } from "bun:test";
import { formatTool } from "../herdr/mods/kit/tool-format.js";

test("one block keeps the command, path and timeout together", () => {
  const cmd = "cd C:\\shop\nnpm test";
  expect(formatTool(JSON.stringify({ command: cmd, timeout: 30000 }))).toBe("command:\n  cd C:\\shop\n  npm test\ntimeout: 30000");
  expect(formatTool(cmd, 30000)).toBe(cmd + "\ntimeout: 30000 ms");
});

test("nested results decode once and preserve literal escapes", () => {
  expect(formatTool(JSON.stringify({ files: ["C:\\new", "a\\nb"] }))).toBe("files:\n  - C:\\new\n  - a\\nb");
  for (const raw of ["echo \\n", "{broken", "{}", '{"id":9007199254740993}', "[]"]) expect(formatTool(raw)).toBe(raw);
});

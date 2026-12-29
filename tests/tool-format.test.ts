import { expect, test } from "bun:test";
import { formatTool } from "../herdr/mods/kit/tool-format.js";

test("one block keeps the command, path and timeout together", () => {
  const cmd = "cd C:\\shop\nnpm test";
  expect(formatTool(JSON.stringify({ command: cmd, timeout: 30000 }))).toBe("command:\n  cd C:\\shop\n  npm test\ntimeout: 30000");
  expect(formatTool(cmd, "timeout: 30000 ms")).toBe(cmd + "\ntimeout: 30000 ms");
});

test("nested results decode once and preserve literal escapes", () => {
  expect(formatTool(JSON.stringify({ files: ["C:\\new", "a\\nb"] }))).toBe("files:\n  - C:\\new\n  - a\\nb");
  expect(formatTool('{"id":9007199254740993,"v":0.123456789012345678,"flag":"false","flag":false}'))
    .toBe('id: 9007199254740993\nv: 0.123456789012345678\nflag: "false"\nflag: false');
  for (const raw of ["echo \\n", "{broken", "{}", "[]"]) expect(formatTool(raw)).toBe(raw);
});

import { expect, test } from "bun:test";
import { formatTool, powerShellScript } from "../herdr/mods/kit/tool-format.js";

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


test("Codex PowerShell wrapper decodes adjacent shell quotes only", () => {
  const exe = '"C:\\\\Tools\\\\pwsh.exe" -Command ';
  expect(powerShellScript(exe + "'$x = '\"'\"'shop'\"'\"'; Get-Item $x'")).toBe("$x = 'shop'; Get-Item $x");
  expect(powerShellScript(exe + '"Get-Item C:\\\\shop"')).toBe("Get-Item C:\\shop");
  for (const raw of ["echo C:\\shop", exe + "'incomplete", exe + "'cmd' extra"]) expect(powerShellScript(raw)).toBe(raw);
});

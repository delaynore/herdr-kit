// Validate first, then read the tokens in order. This preserves duplicate keys,
// exact numeric literals and the difference between strings and numbers.
export function formatTool(raw, timeout) {
  if (timeout != null) return raw + "\n" + timeout;
  if (raw.length > 100000 || !/^\s*[\[{]/.test(raw)) return raw;
  try {
    JSON.parse(raw);
    const tokens = raw.match(/"(?:\\.|[^"\\])*"|[{}\[\]]|[^\s,:[\]{}"]+/g);
    const lines = [];
    let at = 0;
    function render(depth, label) {
      if (depth > 16 || lines.length > 4000) throw Error("Large tool result");
      const pad = "  ".repeat(depth), prefix = pad + label;
      let text = tokens[at++];
      if (text === "{" || text === "[") {
        const object = text === "{", end = object ? "}" : "]";
        if (tokens[at] !== end) {
          if (label) lines.push(prefix);
          while (tokens[at] !== end) {
            const key = object ? tokens[at++] : "";
            render(depth + (label ? 1 : 0), object ? (/^"[\w.-]+"$/.test(key) ? key.slice(1, -1) : key) + ":" : "-");
          }
          at++;
          return;
        }
        text += tokens[at++];
      } else if (text.startsWith('"')) {
        const value = JSON.parse(text);
        if (!/^(?:\s*$|true$|false$|null$|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$|\{\}$|\[\]$)/.test(value)) text = value;
      }
      if (text.includes("\n")) lines.push(prefix, ...text.split("\n").map(line => pad + "  " + line));
      else lines.push(prefix + (label ? " " : "") + text);
    }
    render(0, "");
    return lines.join("\n");
  } catch { return raw; }
}

// Codex shows the executable and a shell-quoted script. Decode only a
// complete, single argument. Never interpret escapes inside PowerShell.
export function powerShellScript(raw) {
  const match = /^(?:"(?:[^"]*[\\/])?(?:pwsh|powershell)(?:\.exe)?"|(?:[^\s"]*[\\/])?(?:pwsh|powershell)(?:\.exe)?)\s+(?:-(?:NoLogo|NoProfile|NonInteractive)\s+)*-(?:Command|c)\s+(.+)$/is.exec(raw);
  if (!match) return raw;
  const arg = match[1];
  let script = "", quote = "";
  for (let i = 0; i < arg.length; i++) {
    const c = arg[i];
    if (c === quote) quote = "";
    else if (!quote && (c === "'" || c === '"')) quote = c;
    else if (quote !== "'" && c === "\\" && /["\\$`']/.test(arg[i + 1])) script += arg[++i];
    else if (!quote && /\s/.test(c)) return raw;
    else script += c;
  }
  return quote || !script ? raw : script;
}

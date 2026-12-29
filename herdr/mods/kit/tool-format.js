// Only decode complete JSON containers. Shell escapes in plain text are significant.
export function formatTool(raw, timeoutMs) {
  if (timeoutMs != null) return raw + "\ntimeout: " + timeoutMs + " ms";
  if (raw.length > 100000 || !/^\s*[\[{]/.test(raw)) return raw;
  try {
    const lines = [];
    function render(value, depth, label) {
      if (depth > 16 || lines.length > 4000) throw Error("Large tool result");
      const pad = "  ".repeat(depth), prefix = pad + label;
      if (value && typeof value === "object" && Object.keys(value).length) {
        if (label) lines.push(prefix);
        for (const [key, child] of Object.entries(value)) {
          render(child, depth + (label ? 1 : 0), Array.isArray(value) ? "-" : (/^[\w.-]+$/.test(key) ? key : JSON.stringify(key)) + ":");
        }
      } else {
        if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)) throw Error("Imprecise number");
        const text = typeof value === "string" && value ? value : JSON.stringify(value);
        if (text.includes("\n")) lines.push(prefix, ...text.split("\n").map(line => pad + "  " + line));
        else lines.push(prefix + (label ? " " : "") + text);
      }
    }
    render(JSON.parse(raw), 0, "");
    return lines.join("\n");
  } catch { return raw; }
}

import { expect, test } from "bun:test";
import { notice } from "../herdr/mods/kit/talk.js";

test("a transport warning keeps the HTTP status without a truncated error page", () => {
  const page = "<html>\n<head>\n<style global>body{display:flex}, url: wss://example.test, cf-ray: abc";
  expect(notice("Falling back from WebSockets to HTTPS transport. unexpected status 403 Forbidden: " + page))
    .toBe("WebSocket connection failed (HTTP 403 Forbidden). Switching to HTTPS.");
  expect(notice("Request failed: unexpected status 502 Bad Gateway: \r\n<!DOCTYPE html><html>"))
    .toBe("Request failed: unexpected status 502 Bad Gateway");
});

test("plain diagnostics and mentions of HTML are preserved", () => {
  for (const text of ["unexpected status 403 Forbidden: missing access", "Expected <html> here", "The MCP server shop didn't start"])
    expect(notice(text)).toBe(text);
});

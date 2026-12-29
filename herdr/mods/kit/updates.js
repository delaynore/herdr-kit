import { div } from "gpui-kit";
import { Input, InputState, h_flex, v_flex } from "gpui-base";
import { checking, exec, notify, shared, setShared } from "herdr";
import { BIN } from "./engine.js";
import { icon, iconButton, spinner, toggle } from "./ui.js";
import { still } from "./motion.js";
import { updateState, offerState, progressSteps } from "./update-state.js";
import { T } from "./lang.js";
import { openUpdates, dismiss } from "./store.js";

const short = id => (id || "").replace(/-([0-9a-f]{40})$/i, (_, sha) => " · " + sha.slice(0, 8));
function message(raw) {
  if (raw.includes("no published build")) return T("No build has been published for this channel yet.");
  if (raw.includes("agents busy")) return T("Agents are working. Choose When idle or try again later.");
  if (raw.includes('start "gh"')) return T("Install GitHub CLI and run gh auth login in the engine environment.");
  if (raw.includes("another update in progress")) return T("An update is already running. Try again shortly.");
  return raw;
}
const badge = "kit.update.available";
async function request(args) {
  const r = await exec(BIN, ["update", ...args], { timeout: 360000 });
  if (r.code !== 0) throw new Error(message(r.stderr.trim()) || T("Update failed"));
  const s = JSON.parse(r.stdout);
  const visible = offerState(s) === "available";
  if (shared(badge) !== visible) setShared(badge, visible);
  return s;
}

// One short-lived CLI process per tick. The engine serializes checks across windows.
export function watchUpdates(cx, delay = 12000) {
  cx.timer.after(delay, cx => cx.spawn(async cx => {
    try {
      const s = await request(["poll"]);
      if (s.scheduled) notify(s.scheduled.ok ? { title: T("Kit updated"), level: "success" }
        : { title: T("Update failed"), body: s.scheduled.error, level: "error" });
      if (s.alert) notify({ title: T("Herdr Kit update available"), body: short(s.available.tag) + " · " + T("Open the arrow beside Settings"), level: "info", timeout: 12000 });
    } catch { /* Offline: a manual check shows the diagnostic. */ }
    watchUpdates(cx, 900000);
  }));
}

export function updateButton(t) {
  return h_flex().id("kit-updates").h(24).px(6).rounded(6).items_center().cursor_pointer()
    .text_color(shared(badge) ? t.accent : t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
    .tooltip(T("Kit updates")).on_click(openUpdates).child(shared(badge) ? "↑ ●" : "↑");
}

const channels = () => [["release", T("Releases")], ["preview", T("Pre-releases")], ["main", "main"], ["custom", T("Custom")], ["off", T("Manual")]];
const stamp = time => {
  const d = new Date(time * 1000), pad = n => String(n).padStart(2, "0");
  return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear() + "  " + pad(d.getHours()) + ":" + pad(d.getMinutes());
};
const row = (...kids) => h_flex().w_full().flex_none().items_center().gap(8).children(kids.filter(Boolean));
const gap = () => div().flex_1();
const rule = t => div().h(1).flex_none().bg(t.border);
const muted = (t, text) => div().flex_none().text_size(12).text_color(t.muted).child(text);
const build = id => short(id).split("@").pop();

export class Updates {
  constructor(cx) {
    this.tab = "overview";
    this.repo = InputState.new({ placeholder: "owner/repo" });
    this.branch = InputState.new({ placeholder: "main" });
    if (!checking()) this.send(cx, "status");
  }
  send(cx, ...args) {
    if (this.busy) return;
    this.busy = args[0];
    if (this.busy === "set") {
      // Only a slow save needs feedback. A timer from a previous save must not label a later one.
      this.saving = args;
      cx.timer.after(400, cx => {
        if (this.saving !== args) return;
        this.slowSave = true;
        cx.notify();
      });
    }
    this.error = this.confirm = this.done = null;
    cx.notify();
    cx.spawn(async cx => {
      try {
        if (args[0] === "install") {
          await request(["download"]);
          this.busy = "installing";
          cx.notify();
        }
        this.s = await request(args);
        if (args[0] === "set" && args[1] === "channel") this.custom = this.s.channel === "custom";
        if (args[0] === "status") {
          this.repo.set_value(this.s.repo || "");
          this.branch.set_value(this.s.branch || "main");
          this.custom = this.s.channel === "custom";
        }
        if (["install", "rollback"].includes(args[0])) {
          this.done = args[0];
          this.tab = "overview";
          notify({ title: this.done === "rollback" ? T("Previous version restored") : T("Kit updated"), level: "success" });
        }
      } catch (e) { this.error = e.message || T("Update failed"); }
      this.busy = this.saving = null;
      this.slowSave = false;
      cx.notify();
    });
  }
  button(t, id, label, fn, style = "") {
    const primary = style === "primary", selected = style === "selected";
    return h_flex().id("upd-" + id).h(30).px(10).flex_none().items_center().rounded(7)
      .bg(primary ? t.accent : selected ? t.selected : style === "plain" ? t.popover : t.surface)
      .text_color(primary ? t.accent_foreground : selected ? t.accent : t.foreground)
      .when(!this.busy || this.saving, el => el.cursor_pointer().hover(x => primary ? x.opacity(0.86) : x.bg(t.hover)))
      .when(!this.busy, el => el.on_click((_, cx) => { fn(cx); cx.notify(); }))
      .when(Boolean(this.busy) && !this.saving && !selected, el => el.opacity(0.55)).child(label);
  }
  progress(t) {
    const stage = this.busy, steps = progressSteps(stage), two = steps.length === 2;
    if (!steps.length) return null;
    const text = { status: T("Reading update status…"), check: T("Checking for updates…"), install: T("Downloading package…"),
      installing: T("Verifying and installing…"), rollback: T("Restoring previous version…") }[stage] ?? T("Working…");
    const segment = (step, id) => div().flex_1().h(5).rounded(3).overflow_hidden().bg(step === "done" ? t.done : t.selected)
      .when(step === "active", el => el.child(div().id("upd-pulse-" + id).h(5).relative().rounded(3).bg(t.accent)
        .w(two ? 72 : 144).when(!still, el => el.loop("left", { from: 0, to: two ? 174 : 356, period: 1600 }))));
    return v_flex().flex_none().gap(10).child(row(!still && spinner(16), div().font_medium().child(text), gap(), two && muted(t, steps[0] === "done" ? "2 / 2" : "1 / 2")))
      .child(row(...steps.map(segment)));
  }
  render(t) {
    const tabs = [["overview", T("Overview")], ["settings", T("Settings")], ["history", T("History")]];
    const s = this.s;
    return v_flex().size_full().p(20).gap(14).rounded(12).bg(t.popover).text_color(t.foreground).text_size(13).children([
      row(div().font_semibold().text_size(16).child(T("Kit updates")), gap(), this.slowSave && muted(t, T("Saving settings…")), iconButton(t, "upd-close", "x", T("Close"), dismiss)),
      row(...tabs.map(([id, name]) => this.button(t, "tab-" + id, name, () => {
        if (this.tab !== id && s) this.confirm = this.error = null;
        this.tab = id;
      }, this.tab === id ? "selected" : "plain"))),
      rule(t),
      this.busy && this.progress(t),
      this.error && v_flex().id("upd-error").flex_none().max_h(64).overflow_y_scroll().text_color(t.blocked).child(div().flex_none().child(this.error)),
      !s && !this.busy && row(this.button(t, "retry", T("Try again"), cx => this.send(cx, "status"))),
      s && (this.tab === "settings" ? this.settings(t, s) : this.tab === "history" ? this.history(t, s) : this.overview(t, s)),
    ].filter(Boolean));
  }
  confirmation(t, target) {
    const op = this.confirm;
    const question = { install: T("Install this build now?"), queue: T("Install when agents finish?"), rollback: T("Restore the previous version?") }[op];
    return v_flex().gap(9).flex_none().child(div().font_medium().child(question))
      .child(row(target && div().flex_1().min_w(0).truncate().tooltip(target).child(short(target)), !target && gap(),
        this.button(t, "back", T("Cancel"), () => { this.confirm = null; }),
        this.button(t, "confirm", T("Confirm"), cx => this.send(cx, op, ...(target ? [target] : [])), "primary")));
  }
  overview(t, s) {
    const state = updateState(s), a = s.pending || s.available;
    const status = this.done === "install" ? T("Kit updated") : this.done === "rollback" ? T("Previous version restored") : {
      unchecked: T("Ready to check for updates"), current: T("Kit is up to date"), pending: T("Waiting for agents to finish"),
      available: T("Update available"), later: T("Reminder postponed"), skipped: T("Build skipped"),
    }[state];
    const channel = channels().find(([id]) => id === s.channel)?.[1];
    const check = cx => this.send(cx, "check");
    const ask = (id, label, style) => this.button(t, id, label, () => { this.error = null; this.confirm = id; }, style);
    return v_flex().flex_1().min_h(0).gap(14).children([
      !this.busy && (!this.error || a) && row(icon(a ? "download" : state === "unchecked" && !this.done ? "reload" : "check", 18).text_color(a ? t.accent : t.done),
        div().font_semibold().text_size(15).child(status), gap(), a && div().min_w(0).truncate().text_color(t.accent).tooltip(a.id).child(build(a.id)),
        a && !this.confirm && iconButton(t, "upd-check", "reload", T("Check now"), (_e, cx) => check(cx))),
      v_flex().flex_none().gap(10).p(13).rounded(9).bg(t.hover).children([
        row(muted(t, T("Installed version")), gap(), div().min_w(0).truncate().tooltip(s.installed).child(short(s.installed))),
        row(muted(t, T("Update channel")), gap(), div().truncate().child(s.channel === "custom" ? s.repo + " · " + s.branch : channel)),
        row(muted(t, T("Last checked")), gap(), div().child(s.checked ? stamp(s.checked) : "—")),
      ]),
      v_flex().id("upd-notes").flex_1().min_h(0).gap(6).overflow_y_scroll().children([
        s.pending && s.available && s.pending.id !== s.available.id && div().truncate().tooltip(s.available.id).child(T("Update available") + " · " + short(s.available.id)),
        state === "later" && muted(t, T("Remind me on") + "  " + stamp(s.later)),
        a && a.notes && div().font_medium().truncate().child(T("Release notes") + " · " + build(a.id)),
        a && a.notes && div().flex_none().text_color(t.muted).child(a.notes),
      ].filter(Boolean)),
      !this.busy && (this.confirm ? this.confirmation(t, a.id) : s.pending
        ? row(this.button(t, "cancel", T("Cancel scheduled update"), cx => this.send(cx, "cancel")))
        : a ? row(ask("install", T("Install update"), "primary"), ask("queue", T("When idle")), gap(),
          state !== "later" && state !== "skipped" && this.button(t, "later", T("In 24 hours"), cx => this.send(cx, "later"), "plain"),
          state !== "skipped" && this.button(t, "skip", T("Skip build"), cx => this.send(cx, "skip"), "plain"))
        : row(muted(t, s.channel === "off" ? T("Manual") : T("Check every") + " " + s.hours + T(" h")), gap(), this.button(t, "check", T("Check now"), check, "primary"))),
    ].filter(Boolean));
  }
  settings(t, s) {
    const set = (cx, key, value) => this.send(cx, "set", key, String(value));
    const choice = (id, label, active, fn) => this.button(t, id, label, fn, active ? "selected" : "");
    const option = (key, label) => row(div().child(label), gap(), toggle(t, "upd-" + key, s[key], label, this.busy ? null : cx => set(cx, key, !s[key])));
    return v_flex().id("upd-settings").flex_1().min_h(0).gap(13).overflow_y_scroll().children([
      div().font_medium().child(T("Update channel")),
      row(...channels().map(([key, label]) => choice(key, label, this.custom ? key === "custom" : s.channel === key, cx => {
        this.custom = key === "custom"; this.error = null;
        if (!this.custom && key !== s.channel) set(cx, "channel", key);
      }))),
      s.pending && div().text_color(t.blocked).child(T("Changing channels cancels the scheduled update.")),
      this.custom && row(Input.new(this.repo).h(28).flex_1(), Input.new(this.branch).h(28).w(116),
        this.button(t, "save", T("Trust source"), cx => this.send(cx, "set", "channel", "custom", this.repo.value().trim(), this.branch.value().trim()))),
      rule(t),
      s.channel !== "off" && row(div().child(T("Check every")), gap(), ...[1,6,12,24].map(h => choice("h" + h, String(h) + T(" h"), s.hours === h, cx => set(cx, "hours", h)))),
      s.channel === "off" && muted(t, T("Automatic checks are off")),
      option("notify", T("Show notifications")),
      option("prefetch", T("Download in background")),
    ].filter(Boolean));
  }
  history(t, s) {
    return v_flex().flex_1().min_h(0).gap(12).children([
      v_flex().id("upd-history").flex_1().min_h(0).gap(12).overflow_y_scroll().children(s.history?.length ? s.history.map(h =>
        row(icon(h.rollback ? "undo" : "download", 15).text_color(t.dim), div().flex_1().min_w(0).truncate().tooltip(h.id).child(short(h.id)),
          h.rollback && muted(t, T("Rolled back")), muted(t, stamp(h.at)))) : [muted(t, T("No updates installed yet"))]),
      s.backup && rule(t),
      s.backup && !this.busy && (this.confirm ? this.confirmation(t) : row(this.button(t, "rollback", T("Roll back"), () => { this.confirm = "rollback"; }))),
    ].filter(Boolean));
  }
}

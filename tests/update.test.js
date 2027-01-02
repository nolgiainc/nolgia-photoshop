// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 NOLGIA Inc
//
// core/update.js and its line in the panel: which version counts as newer,
// what the line says, when NOLGIA's list is read, and that nothing shows when
// it cannot be read.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PLUGIN_VERSION } = require("../core/constants.js");
const { Controller } = require("../core/controller.js");
const { NetworkError } = require("../core/api.js");
const { UpdateCheck, compareVersions, parseVersion, noticeFor, PRODUCT, EVERY, TRY_AGAIN, PANEL_GAP, MAX_NOTE } = require("../core/update.js");
const { createPanel } = require("../ui/panel.js");
const { REPO, TOKEN, startMock, call, fakeHost, until } = require("./support.js");

const catalog = (version = "0.3.0", row = {}) => ({
  apps: [
    { id: "final_cut", status: "coming_soon", plugin_version: "" },
    Object.assign({ id: "photoshop", status: "available", plugin_version: version, page_slug: "photoshop", release_note: "It is faster." }, row),
  ],
});
const notice = (answer, options = {}) => noticeFor(answer, Object.assign({ running: "0.2.0" }, options));

test("which version is newer", () => {
  for (const [newer, older] of [["0.3.1", "0.3.0"], ["0.10.0", "0.9.9"], ["1.0", "0.9.9"], ["0.4.0", "0.4.0-beta.1"], ["0.4.0-beta.10", "0.4.0-beta.9"], ["v0.3.1", "0.3.0"]]) {
    assert.equal(compareVersions(newer, older), 1, newer + " " + older);
    assert.equal(compareVersions(older, newer), -1, older + " " + newer);
  }
  assert.equal(compareVersions("0.3", "0.3.0"), 0);
  for (const text of ["", "latest", "0.3.x", "0..3", null, 3]) assert.equal(parseVersion(text), null, String(text));
});

test("what the line says, and when there is none", () => {
  assert.deepEqual(notice(catalog()), {
    version: "0.3.0",
    text: "Update " + PRODUCT + ": you have 0.2.0, and 0.3.0 is out.",
    note: "It is faster.",
    url: "https://nolgia.ai/plugins/photoshop",
  });
  assert.equal(notice(catalog("0.2.0")), null);
  assert.equal(notice(catalog("0.1.9")), null);
  assert.equal(notice(catalog("0.3.0", { status: "coming_soon" })), null);
  for (const answer of [null, [], "x", {}, { apps: {} }, { apps: [null, 3] }, { apps: [{ id: "photoshop" }] }, catalog(null), catalog(3), catalog("soon")]) {
    assert.equal(notice(answer), null, JSON.stringify(answer));
  }
  for (const slug of ["../login", "a/b", "https://evil.test", "", null, 5]) {
    assert.equal(notice(catalog("0.3.0", { page_slug: slug })).url, "https://nolgia.ai/plugins", String(slug));
  }
  assert.equal(notice(catalog("0.3.0", { release_note: "  One\n two " })).note, "One two");
  assert.equal(notice(catalog("0.3.0", { release_note: 7 })).note, "");
  assert.ok(notice(catalog("0.3.0", { release_note: "word ".repeat(100) })).note.length <= MAX_NOTE);
});

test("Not now hides that version and older ones, and nothing newer", () => {
  assert.equal(notice(catalog(), { dismissed: "0.3.0" }), null);
  assert.equal(notice(catalog(), { dismissed: "0.4.0" }), null);
  assert.equal(notice(catalog("0.3.1"), { dismissed: "0.3.0" }).version, "0.3.1");
  assert.ok(notice(catalog(), { dismissed: "what" }));
});

function checker(answers) {
  const c = { now: 1000, kept: "", opened: [], logs: [], bumps: 0, reads: 0, waits: [], timers: [] };
  c.check = new UpdateCheck({
    read: async () => {
      c.reads += 1;
      const answer = answers.shift();
      if (answer instanceof Error) throw answer;
      return answer;
    },
    dismissed: () => c.kept,
    dismiss: (v) => (c.kept = v),
    openUrl: (url) => c.opened.push(url),
    bump: () => (c.bumps += 1),
    log: (m) => c.logs.push(m),
    running: "0.2.0",
    clock: () => c.now,
    random: () => 0.5, // no jitter
    schedule: (fn, ms) => {
      c.waits.push(ms / 1000);
      c.timers.push(fn);
      return c.timers.length;
    },
    cancel: () => {},
  });
  return c;
}

test("the line, Update and Not now", async () => {
  const c = checker([catalog(), catalog(), catalog("0.3.1")]);
  await c.check.start();
  assert.equal(c.check.notice.version, "0.3.0");
  assert.deepEqual(c.logs, [PRODUCT + " 0.3.0 is out (this is 0.2.0)."]);
  c.check.open();
  assert.deepEqual(c.opened, ["https://nolgia.ai/plugins/photoshop"]);
  assert.ok(c.check.notice, "the line stays after Update");
  c.check.notNow();
  assert.equal(c.check.notice, null);
  assert.equal(c.kept, "0.3.0");
  c.check.open();
  assert.equal(c.opened.length, 1, "nothing left to press");
  await c.timers[0]();
  assert.equal(c.check.notice, null);
  await c.timers[1]();
  assert.equal(c.check.notice.version, "0.3.1");
});

test("read every 6 hours, sooner after a read that did not work, and when the panel opens", async () => {
  const c = checker([new NetworkError("offline"), catalog(), new Error("not JSON"), catalog("0.2.0")]);
  await c.check.start();
  assert.deepEqual([c.check.notice, c.logs, c.bumps, c.waits], [null, [], 0, [TRY_AGAIN]]);
  await c.timers[0]();
  assert.equal(c.waits[1], EVERY);
  await c.timers[1]();
  assert.equal(c.check.notice.version, "0.3.0", "a read that does not work keeps what was known");
  c.check.panelOpened();
  assert.equal(c.reads, 3, "read a moment ago");
  c.now += PANEL_GAP;
  c.check.panelOpened();
  await c.check.check();
  assert.equal(c.reads, 4);
  assert.equal(c.check.notice, null);
});

test("nothing before start, and an answer after stop changes nothing", async () => {
  const c = checker([catalog()]);
  c.now += 10 * PANEL_GAP;
  c.check.panelOpened();
  assert.equal(c.reads, 0);
  const reading = c.check.start();
  c.check.stop();
  await reading;
  assert.deepEqual([c.check.notice, c.bumps, c.waits], [null, 0, []]);
});

/** Just enough of a page for createPanel; ids as in index.html. */
function page() {
  const byId = {};
  const element = () => {
    const classes = new Set();
    const el = {
      children: [], listeners: {}, value: "", textContent: "", className: "",
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
      appendChild: (child) => el.children.push(child),
      removeChild: (child) => el.children.splice(el.children.indexOf(child), 1),
      addEventListener: (type, fn) => (el.listeners[type] = fn),
      focus() {},
      get firstChild() {
        return el.children[0];
      },
    };
    return el;
  };
  const doc = { body: element(), getElementById: (id) => (byId[id] = byId[id] || element()), createElement: element };
  return { doc, byId, shown: (id) => !byId[id].classList.contains("hidden"), click: (id) => byId[id].listeners.click() };
}

test("in the panel: from NOLGIA's list to the line, its page and Not now", async () => {
  const mock = await startMock();
  try {
    await call(mock, "POST", "/mock/desktop-apps", { plugin_version: "99.0.0", release_note: "New brushes." });
    const sent = [];
    const host = fakeHost({
      dev: { token: TOKEN, api_url: mock.baseUrl },
      fetch: (url, init) => {
        if (url.endsWith("/desktop-apps")) sent.push(init.headers);
        return fetch(url, init);
      },
    });
    const controller = new Controller(host);
    const p = page();
    const panel = createPanel(controller, p.doc);
    assert.equal(p.shown("update"), false);
    await controller.init();
    await until(() => controller.updates.notice, { what: "the line" });
    assert.equal(sent[0].Authorization, undefined, "the sign in is not sent");
    panel.render();
    assert.equal(p.shown("update"), true);
    assert.equal(p.byId["update-line"].textContent, "Update NOLGIA for Photoshop: you have " + PLUGIN_VERSION + ", and 99.0.0 is out.");
    assert.equal(p.byId["update-note"].textContent, "New brushes.");

    controller.login = { prompt: null };
    panel.render();
    assert.equal(p.shown("update"), false, "signing in comes first");
    controller.login = null;
    panel.render();
    p.click("btn-update");
    assert.deepEqual(host.opened, ["https://nolgia.ai/plugins/photoshop"]);
    p.click("btn-update-not-now");
    panel.render();
    assert.equal(p.shown("update"), false);
    assert.equal(host.savedSettings.update_dismissed, "99.0.0");
    await controller.shutdown();

    const again = new Controller(fakeHost({ dev: host.dev, savedSettings: host.savedSettings }));
    await again.init();
    await again.updates.check();
    assert.equal(again.updates.notice, null, "Not now is kept between sessions");
    await again.shutdown();
  } finally {
    await mock.stop();
  }
});

test("the developer file can switch the check off", async () => {
  const controller = new Controller(fakeHost({ dev: { api_url: "http://127.0.0.1:9", update_check: false } }));
  let reads = 0;
  controller.updates._do.read = async () => (reads += 1);
  await controller.init();
  controller.updates.panelOpened();
  assert.equal(reads, 0);
});

test("every part of the line is in the page", () => {
  const html = fs.readFileSync(path.join(REPO, "index.html"), "utf8");
  for (const id of ["update", "update-line", "update-note", "btn-update", "btn-update-not-now"]) assert.ok(html.includes('id="' + id + '"'), id);
});

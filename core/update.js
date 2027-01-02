// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 NOLGIA Inc
//
// The quiet line that says a newer NOLGIA for Photoshop is out.
//
// The published version is in NOLGIA's list of plugins (GET /desktop-apps,
// public, the list nolgia.ai/plugins shows): this app's row, with its
// plugin_version and one line on what changed (release_note). The list is
// read when Photoshop starts, when the panel opens (at most every few
// minutes) and about every 6 hours. Nothing is installed from here: Update
// opens the plugin's page on nolgia.ai, which has the download and the steps,
// and Not now hides the line until a newer version than that one is out.
// Offline, with no answer in time, or with anything unexpected in it there is
// no line and no message, and the plugin works as it did.
//
// The Adobe plugin's core/update.js and the Blender plugin's core/update.py
// do the same and say the same.
"use strict";

const { APP, PLUGIN_VERSION } = require("./constants.js");

const PRODUCT = "NOLGIA for Photoshop";
const SITE_PLUGINS_URL = "https://nolgia.ai/plugins";
const EVERY = 6 * 60 * 60; // seconds between reads while Photoshop runs
const JITTER = 10 * 60; // spreads the reads of many computers over 20 minutes
const TRY_AGAIN = 30 * 60; // after a read that did not work (often: not online yet)
const PANEL_GAP = 10 * 60; // opening the panel again sooner reads nothing new
const MAX_NOTE = 200;

const VERSION_RE = /^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** A version as numbers and a pre-release tag, or null when it is not one. */
function parseVersion(text) {
  if (typeof text !== "string") return null;
  const m = VERSION_RE.exec(text.trim());
  if (!m) return null;
  return { parts: m[1].split(".").map(Number), pre: m[2] ? m[2].split(".") : null };
}

/** -1, 0 or 1 as `a` is older than, the same as or newer than `b` ("0.3.1"
 *  against "0.3.0"; missing parts are 0, so "0.3" is "0.3.0"; a pre-release
 *  such as "0.4.0-beta.1" is older than "0.4.0"), or null when either is not a
 *  version. */
function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return null;
  for (let i = 0; i < Math.max(x.parts.length, y.parts.length); i++) {
    const d = (x.parts[i] || 0) - (y.parts[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  if (!x.pre && !y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) {
      if (Number(p) !== Number(q)) return Number(p) < Number(q) ? -1 : 1;
    } else if (pn !== qn) {
      return pn ? -1 : 1;
    } else if (p !== q) {
      return p < q ? -1 : 1;
    }
  }
  return 0;
}

/** The line to show for one answer of the list: {version, text, note, url},
 *  or null. `running` is this plugin's version, `dismissed` the version Not
 *  now was pressed for. */
function noticeFor(catalog, { app = APP, running = PLUGIN_VERSION, dismissed = "" } = {}) {
  const apps = catalog && Array.isArray(catalog.apps) ? catalog.apps : [];
  const row = apps.find((a) => a && a.id === app);
  if (!row || row.status !== "available" || compareVersions(row.plugin_version, running) !== 1) return null;
  const version = row.plugin_version.trim();
  // Not now covers that version and older ones. A setting that is not a
  // version hides nothing.
  if (parseVersion(dismissed) && compareVersions(version, dismissed) !== 1) return null;
  let note = typeof row.release_note === "string" ? row.release_note.replace(/\s+/g, " ").trim() : "";
  if (note.length > MAX_NOTE) note = note.slice(0, MAX_NOTE - 3).trimEnd() + "...";
  const slug = typeof row.page_slug === "string" && /^[a-z0-9-]{1,64}$/.test(row.page_slug) ? "/" + row.page_slug : "";
  return {
    version,
    text: "Update " + PRODUCT + ": you have " + running + ", and " + version + " is out.",
    note,
    url: SITE_PLUGINS_URL + slug,
  };
}

class UpdateCheck {
  /** `read()` resolves the list, `dismissed()` and `dismiss(version)` keep the
   *  Not now setting, `openUrl(url)` opens the page, `bump()` has the panel
   *  drawn again. */
  constructor({ read, dismissed, dismiss, openUrl, bump, log, running = PLUGIN_VERSION, clock = () => Date.now() / 1000, schedule = (fn, ms) => setTimeout(fn, ms), cancel = (t) => clearTimeout(t), random = Math.random }) {
    this._do = { read, dismissed, dismiss, openUrl, bump, log };
    this.running = running;
    this.notice = null;
    this._clock = clock;
    this._schedule = schedule;
    this._cancel = cancel;
    this._random = random;
    this._on = false;
    this._timer = null;
    this._reading = null;
    this._lastRead = 0;
  }

  /** Photoshop is up: read the list now. */
  start() {
    this._on = true;
    return this.check();
  }

  stop() {
    this._on = false;
    if (this._timer) this._cancel(this._timer);
    this._timer = null;
  }

  /** The panel opened: read again, unless the list was read a moment ago. */
  panelOpened() {
    if (this._on && this._clock() - this._lastRead >= PANEL_GAP) this.check();
  }

  /** One read of the list. Never rejects. A read that does not work keeps
   *  what was known, and the next one comes sooner. */
  check() {
    if (!this._reading) {
      this._lastRead = this._clock();
      this._reading = this._check().then(() => {
        this._reading = null;
      });
    }
    return this._reading;
  }

  async _check() {
    let wait = TRY_AGAIN;
    try {
      const catalog = await this._do.read();
      if (!this._on) return;
      wait = EVERY + (this._random() * 2 - 1) * JITTER;
      const notice = noticeFor(catalog, { running: this.running, dismissed: this._do.dismissed() });
      if (JSON.stringify(notice) !== JSON.stringify(this.notice)) {
        this.notice = notice;
        if (notice) this._do.log(PRODUCT + " " + notice.version + " is out (this is " + this.running + ").");
        this._do.bump();
      }
    } catch (err) {
      // offline or no answer: nothing to say
    }
    if (!this._on) return;
    if (this._timer) this._cancel(this._timer);
    this._timer = this._schedule(() => this.check(), Math.round(wait * 1000));
    if (this._timer && typeof this._timer.unref === "function") this._timer.unref(); // Node, in the tests
  }

  /** Update: the plugin's page on nolgia.ai, with the download and the steps.
   *  The line stays. */
  open() {
    return this.notice ? this._do.openUrl(this.notice.url) : null;
  }

  /** Not now: no line until a newer version than this one is out. */
  notNow() {
    if (!this.notice) return;
    const version = this.notice.version;
    this.notice = null;
    this._do.dismiss(version);
    this._do.bump();
  }
}

module.exports = { UpdateCheck, compareVersions, parseVersion, noticeFor, PRODUCT, EVERY, TRY_AGAIN, PANEL_GAP, MAX_NOTE };

// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 NOLGIA Inc
//
// The NOLGIA panel: shows the controller's state and turns clicks into
// controller calls. Plain DOM, so it works in UXP without a framework.
"use strict";

const { ActivityLog } = require("../core/commands.js");
const { AGENT_URL, WORKFLOWS } = require("../core/constants.js");
const { armButtons } = require("./arming.js");

const CHIP_TEXT = {
  off: "Off",
  connecting: "Connecting",
  connected: "Connected",
  retrying: "Retrying",
  signed_out: "Signed out",
  approval: "Needs you",
};

const MAX_CODE_CHARS = 20000;

/** What the chat suggests before the first message: things this plugin and
 *  NOLGIA's Photoshop workflows do. A click puts one in the box. */
const EXAMPLES = [
  "Make an abstract painting in a new document with my current brush and colors.",
  "Clean up this image: remove what does not belong, each fix on its own layer.",
  "Add a soft film grain layer to this photo and warm up its colors.",
];

const LINK_WHY = "Open this NOLGIA page in your browser.";

/** Activity rows shown until the person asks for all of them. */
const ACTIVITY_SHOWN = 5;

function pad(n) {
  return String(n).padStart(2, "0");
}

function clock(seconds) {
  const d = new Date(seconds * 1000);
  return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
}

/** classList.toggle with a force flag, spelled out for older UXP. */
function setClass(el, name, on) {
  if (!el) return;
  if (on) el.classList.add(name);
  else el.classList.remove(name);
}

function createPanel(controller, doc) {
  const $ = (id) => doc.getElementById(id);
  const show = (id, visible) => {
    const el = $(id);
    setClass(el, "hidden", !visible);
  };
  const on = (id, fn) => {
    const el = $(id);
    if (el) {
      el.addEventListener("click", () => {
        try {
          const out = fn();
          if (out && typeof out.catch === "function") out.catch((err) => controller.log("Panel action failed: " + err));
        } catch (err) {
          controller.log("Panel action failed: " + err);
        }
      });
    }
  };

  on("btn-sign-in", () => controller.signIn());
  on("btn-cancel-sign-in", () => controller.cancelSignIn());
  on("btn-open-page", () => controller.login && controller.login.prompt && controller.host.openUrl(controller.login.prompt.openUrl));
  on("btn-copy-code", () => controller.login && controller.login.prompt && controller.host.copyText(controller.login.prompt.userCode));
  on("btn-sign-out", () => controller.signOut());
  on("btn-pause", () => controller.togglePause());
  on("btn-update", () => controller.updates.open());
  on("btn-update-not-now", () => controller.updates.notNow());
  on("tg-connected", () => (controller.connected ? controller.disconnect() : controller.connect()));
  on("tg-allow-agent", () => controller.setSetting("allow_agent", !controller.settings.allow_agent));
  on("tg-ask", () => controller.setSetting("ask_before_run", !controller.settings.ask_before_run));
  // The card's Run code and Deny answer the request shown on the card (never
  // whatever is first in the queue at the time), and only a deliberate click
  // (ui/arming.js).
  const cardButtons = armButtons($("btn-approve"), $("btn-deny"), {
    answer: (id, ok) => (ok ? controller.approve(id) : controller.deny(id)),
    log: (m) => controller.log(m),
    label: () => $("btn-approve").textContent,
  });

  const openLink = (url) => {
    if (!/^https:\/\//.test(String(url || ""))) return;
    Promise.resolve(controller.host.openUrl(url, LINK_WHY)).catch((err) => controller.log("Could not open " + url + " (" + err + ")."));
  };
  const input = $("chat-input");
  // The panel follows new rows in the thread unless the person scrolled the
  // panel themselves: `panelAuto` is where the panel last put its scroll,
  // `followNext` asks to follow after the person sends.
  let panelAuto = null;
  let followNext = false;
  let activityAll = false;

  // The workflow the person picked from the empty chat, until it is sent or
  // the box is emptied: { slug, el }.
  let picked = null;

  function pickWorkflow(next) {
    if (picked) setClass(picked.el, "chosen", false);
    picked = next;
    if (picked) setClass(picked.el, "chosen", true);
  }

  function sendText(text, workflow) {
    followNext = true;
    return controller.chat.send(text, { workflow: workflow || null });
  }

  function sendFromBox() {
    if (!input || controller.chatBlocker() || controller.chat.busy) return;
    const text = String(input.value || "");
    if (!text.trim()) return;
    sendText(text, picked && picked.slug).then((sent) => {
      if (!sent) return;
      pickWorkflow(null);
      if (input.value === text) input.value = "";
    });
  }

  on("btn-send", sendFromBox);
  on("btn-stop", () => controller.chat.stop());
  on("btn-new-chat", () => controller.chat.newChat());
  on("btn-open-agent", () => openLink(AGENT_URL));
  on("chat-open-web", () => {
    const url = controller.chat.view().sessionUrl;
    if (url) openLink(url);
  });
  on("btn-chat-fix", () => controller.fixChatBlocker());
  on("btn-chat-notice", () => {
    const notice = controller.chat.view().notice;
    if (notice && notice.action) openLink(notice.action.url);
  });
  if (input) {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        try {
          event.preventDefault();
        } catch (err) {
          // a newline at the end is trimmed anyway
        }
        sendFromBox();
      }
    });
    input.addEventListener("focus", () => controller.chat.wake());
    input.addEventListener("input", () => {
      if (!String(input.value || "").trim()) pickWorkflow(null);
    });
  }

  function fillBox(text) {
    if (!input) return;
    input.value = text;
    try {
      input.focus();
    } catch (err) {
      // focus is a nicety
    }
  }

  const workflows = $("chat-workflows");
  if (workflows) {
    for (const flow of WORKFLOWS) {
      const el = doc.createElement("div");
      el.className = "workflow";
      const title = doc.createElement("div");
      title.className = "title";
      title.textContent = flow.title;
      el.appendChild(title);
      const help = doc.createElement("div");
      help.className = "help";
      help.textContent = flow.help;
      el.appendChild(help);
      // It fills the box and waits for Send, so nobody spends credits on one click.
      el.addEventListener("click", () => {
        fillBox(flow.prompt);
        pickWorkflow({ slug: flow.slug, el });
      });
      workflows.appendChild(el);
    }
  }

  const examples = $("chat-examples");
  if (examples) {
    for (const text of EXAMPLES) {
      const el = doc.createElement("div");
      el.className = "example";
      el.textContent = text;
      el.addEventListener("click", () => {
        fillBox(text);
        pickWorkflow(null);
      });
      examples.appendChild(el);
    }
  }

  /** One piece of a reply: text, bold text or a link. */
  function part(p) {
    const el = doc.createElement("span");
    el.textContent = p.text;
    if (p.bold) el.className = "bold";
    if (p.href) {
      el.className = "href";
      el.title = p.href;
      el.addEventListener("click", () => openLink(p.href));
    }
    return el;
  }

  function messageNode(row) {
    const box = doc.createElement("div");
    box.className = "msg " + (row.role === "user" ? "user" : "agent");
    const who = doc.createElement("div");
    who.className = "who";
    who.textContent = row.role === "user" ? (row.background ? "BACKGROUND WORK FINISHED" : "YOU") : "NOLGIA AGENT";
    box.appendChild(who);
    if (row.role === "user") {
      const text = doc.createElement("div");
      text.className = "text";
      text.textContent = row.text;
      box.appendChild(text);
      return box;
    }
    if (row.status === "pending") {
      const text = doc.createElement("div");
      text.className = "text";
      text.textContent = row.queued ? "Waiting for its turn..." : "Working...";
      box.appendChild(text);
      return box;
    }
    for (const block of row.blocks || []) {
      const el = doc.createElement("div");
      el.className = block.type === "li" ? "li" : "para";
      if (block.type === "li") el.appendChild(part({ text: "\u2022 " }));
      for (const p of block.parts) el.appendChild(part(p));
      box.appendChild(el);
    }
    if (row.failure) {
      const el = doc.createElement("div");
      el.className = "para failure";
      el.textContent = row.failure;
      box.appendChild(el);
    }

    if (row.question && row.question.options.length) {
      const options = doc.createElement("div");
      options.className = "options";
      for (const option of row.question.options) {
        const btn = doc.createElement("div");
        btn.className = "btn small";
        btn.textContent = option.label;
        btn.addEventListener("click", () => {
          if (!controller.chatBlocker() && !controller.chat.busy) sendText(option.label);
        });
        options.appendChild(btn);
      }
      box.appendChild(options);
    }
    if (row.credits !== null && row.status === "complete") {
      const meta = doc.createElement("div");
      meta.className = "meta";
      meta.textContent = row.credits + " credits";
      box.appendChild(meta);
    }
    return box;
  }

  let shownThread = null;
  function renderChat() {
    const signedIn = controller.signedIn && !controller.login;
    show("chat", signedIn);
    if (!signedIn) {
      shownThread = null;
      return;
    }
    const view = controller.chat.view();
    const blocker = controller.chatBlocker();
    show("chat-intro", view.loaded && view.empty);
    show("btn-new-chat", !view.empty);

    const signature = JSON.stringify([view.hidden, view.rows]);
    if (signature !== shownThread) {
      const thread = $("chat-thread");
      const body = doc.body;
      const before = body.scrollTop;
      const personScrolled = panelAuto !== null && Math.abs(before - panelAuto) > 4;
      const follow = followNext || !personScrolled || shownThread === null;
      followNext = false;
      while (thread.firstChild) thread.removeChild(thread.firstChild);
      if (view.hidden) {
        const more = doc.createElement("div");
        more.className = "link";
        more.textContent = "Earlier messages are on nolgia.ai";
        more.addEventListener("click", () => view.sessionUrl && openLink(view.sessionUrl));
        thread.appendChild(more);
      }
      for (const row of view.rows) thread.appendChild(messageNode(row));
      shownThread = signature;
      // After layout (Photoshop measures the new rows a moment later): a
      // finished reply is shown from its start; while one is on its way the
      // box and the working line stay in view. A person who scrolled the
      // panel stays where they are.
      const newest = view.rows[view.rows.length - 1];
      const fromStart = Boolean(newest && newest.role === "agent" && newest.status !== "pending");
      setTimeout(() => {
        try {
          if (!follow) {
            body.scrollTop = before;
            return;
          }
          const top = body.getBoundingClientRect().top;
          const last = thread.lastChild;
          if (fromStart && last) {
            body.scrollTop += last.getBoundingClientRect().top - top - 8;
          } else if (input) {
            const gap = input.getBoundingClientRect().bottom - (top + body.clientHeight) + 12;
            if (gap > 0) body.scrollTop += gap;
          }
          panelAuto = body.scrollTop;
        } catch (err) {
          // scrolling is a nicety
        }
      }, 60);
    }
    show("chat-thread", view.rows.length > 0);

    show("chat-working", Boolean(view.working));
    $("chat-working").textContent = view.working || "";

    const notice = view.notice;
    show("chat-notice", Boolean(notice));
    $("chat-notice-text").textContent = notice ? notice.text : "";
    show("btn-chat-notice", Boolean(notice && notice.action));
    $("btn-chat-notice").textContent = notice && notice.action ? notice.action.label : "";

    show("chat-blocker", Boolean(blocker));
    $("chat-blocker-text").textContent = blocker ? blocker.text : "";
    $("btn-chat-fix").textContent = blocker ? blocker.label : "";

    // One message is one turn: the box waits while the Agent works.
    const canSend = !blocker && !view.busy;
    setClass($("btn-send"), "disabled", !canSend);
    $("btn-send").textContent = controller.chat.sending ? "Sending..." : "Send";
    show("btn-stop", view.canStop);
    show("chat-open-web", Boolean(view.sessionUrl));
    $("chat-cost").textContent = view.costLine;
  }

  let shownCode = null;

  function render() {
    const state = controller.statusState();
    const dot = $("chip-dot");
    dot.className = "dot " + state;
    $("chip-text").textContent = CHIP_TEXT[state] || state;
    $("status").textContent = controller.statusLine();

    // A newer plugin is out. It waits while the person signs in or has a
    // request to answer: those come first.
    const update = controller.login || controller.executor.approvals.length ? null : controller.updates.notice;
    show("update", Boolean(update));
    $("update-line").textContent = update ? update.text : "";
    show("update-note", Boolean(update && update.note));
    $("update-note").textContent = update ? update.note : "";

    const login = controller.login;
    const signedIn = controller.signedIn;
    show("signin", !login && !signedIn);
    show("login", Boolean(login));
    if (login) $("login-code").textContent = login.prompt ? login.prompt.userCode : "....-....";
    show("btn-open-page", Boolean(login && login.prompt));
    show("btn-copy-code", Boolean(login && login.prompt));

    show("account", !login && signedIn);
    if (signedIn) {
      const email = controller.accountEmail();
      $("account-line").textContent = email
        ? "Signed in as " + email
        : controller.usingDevToken
          ? "Signed in with a developer token file"
          : "Signed in";
    }
    setClass($("tg-connected"), "on", controller.connected);
    setClass($("tg-allow-agent"), "on", Boolean(controller.settings.allow_agent));
    setClass($("tg-ask"), "on", Boolean(controller.settings.ask_before_run));

    const pending = controller.executor.approvals[0];
    show("approval", Boolean(pending));
    if (pending) {
      $("approval-title").textContent = pending.request.title;
      $("btn-approve").textContent = pending.request.approveLabel;
      if (cardButtons.shownId() !== pending.id) cardButtons.show(pending.id);
      if (shownCode !== pending.id) {
        const code = pending.request.code || pending.request.lines.join("\n");
        $("approval-code").textContent = code.length > MAX_CODE_CHARS ? code.slice(0, MAX_CODE_CHARS) + "\n..." : code;
        shownCode = pending.id;
      }
    } else {
      shownCode = null;
      if (cardButtons.shownId() !== null) cardButtons.hide();
    }

    show("btn-pause", signedIn);
    $("btn-pause").textContent = controller.connected ? "Pause" : "Resume";
    const list = $("activity-list");
    while (list.firstChild) list.removeChild(list.firstChild);
    const all = controller.activity.items();
    const items = activityAll ? all : all.slice(0, ACTIVITY_SHOWN);
    if (!items.length) {
      const empty = doc.createElement("div");
      empty.className = "empty";
      empty.textContent = "Nothing yet.";
      list.appendChild(empty);
    }
    for (const item of items) {
      const row = doc.createElement("div");
      row.className = "item";
      if (item.detail && item.status !== "succeeded") row.title = item.detail;
      const time = doc.createElement("div");
      time.className = "time";
      time.textContent = clock(item.time);
      const kind = doc.createElement("div");
      kind.className = "kind";
      kind.textContent = item.kind + (item.caller === "agent" ? "  (NOLGIA Agent)" : "");
      const status = doc.createElement("div");
      status.className = "state " + item.status;
      status.textContent = ActivityLog.STATUS_LABELS[item.status] || item.status;
      row.appendChild(time);
      row.appendChild(kind);
      row.appendChild(status);
      list.appendChild(row);
    }
    if (all.length > ACTIVITY_SHOWN) {
      const more = doc.createElement("div");
      more.className = "link act-more";
      more.textContent = activityAll ? "Show fewer" : "Show all " + all.length;
      more.addEventListener("click", () => {
        activityAll = !activityAll;
        schedule();
      });
      list.appendChild(more);
    }

    renderChat();

    const dev = controller.dev;
    $("dev-line").textContent = dev ? "Developer file in use: " + controller.apiUrl : "";
    show("dev-line", Boolean(dev));
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      try {
        render();
      } catch (err) {
        controller.log("Could not draw the panel: " + err);
      }
    }, 30);
  }

  controller.onChange(schedule);
  render();
  return { render, schedule };
}

module.exports = { createPanel, CHIP_TEXT, EXAMPLES };

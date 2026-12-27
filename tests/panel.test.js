// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 NOLGIA Inc
//
// The panel's workflow buttons: a click fills the box and waits for Send.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPanel, EXAMPLES } = require("../ui/panel.js");
const { WORKFLOWS } = require("../core/constants.js");
const { Controller } = require("../core/controller.js");
const { fakeHost } = require("./support.js");

function element(tag) {
  const classes = new Set();
  const el = {
    tag,
    children: [],
    listeners: {},
    value: "",
    textContent: "",
    className: "",
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    appendChild(child) {
      el.children.push(child);
      return child;
    },
    addEventListener(type, fn) {
      (el.listeners[type] = el.listeners[type] || []).push(fn);
    },
    get firstChild() {
      return el.children[0];
    },
    removeChild(child) {
      el.children.splice(el.children.indexOf(child), 1);
    },
    fire(type) {
      for (const fn of el.listeners[type] || []) fn({ type });
    },
    focus() {},
  };
  return el;
}

function setup() {
  const byId = {};
  const doc = { getElementById: (id) => (byId[id] = byId[id] || element("div")), createElement: element };
  const sent = [];
  const controller = new Controller(fakeHost());
  controller.chatBlocker = () => null;
  const chat = controller.chat;
  let answer = true;
  chat.send = (text, options) => {
    sent.push([text, options.workflow]);
    return Promise.resolve(answer);
  };
  chat.wake = () => {};
  createPanel(controller, doc);
  return { byId, refuse: () => (answer = false), sent, input: byId["chat-input"], flow: byId["chat-workflows"].children[0], example: byId["chat-examples"].children[0] };
}

const turn = () => new Promise((resolve) => setImmediate(resolve));

test("a workflow button fills the box, sends nothing by itself, and Send runs the workflow", async () => {
  const p = setup();
  assert.equal(p.flow.children[0].textContent, "Retouch a portrait");
  p.flow.fire("click");
  assert.equal(p.input.value, WORKFLOWS[0].prompt);
  assert.equal(p.flow.classList.contains("chosen"), true);
  assert.deepEqual(p.sent, [], "a click on the button spends nothing");
  p.byId["btn-send"].fire("click");
  await turn();
  assert.deepEqual(p.sent, [[WORKFLOWS[0].prompt, "photoshop-portrait-retouch"]]);
  assert.equal(p.input.value, "");
  assert.equal(p.flow.classList.contains("chosen"), false);
  p.input.value = "Make it warmer.";
  p.byId["btn-send"].fire("click");
  await turn();
  assert.deepEqual(p.sent[1], ["Make it warmer.", null], "the next message is a plain one");
});

test("a message that did not go out keeps its text and its workflow", async () => {
  const p = setup();
  p.refuse();
  p.flow.fire("click");
  p.byId["btn-send"].fire("click");
  await turn();
  assert.equal(p.input.value, WORKFLOWS[0].prompt);
  p.byId["btn-send"].fire("click");
  await turn();
  assert.deepEqual(p.sent.map((s) => s[1]), ["photoshop-portrait-retouch", "photoshop-portrait-retouch"]);
});

test("an example or an emptied box drops the workflow", async () => {
  const p = setup();
  p.flow.fire("click");
  p.example.fire("click");
  assert.equal(p.input.value, EXAMPLES[0]);
  p.byId["btn-send"].fire("click");
  await turn();
  p.flow.fire("click");
  p.input.value = "";
  p.input.fire("input");
  p.input.value = "Add a vignette.";
  p.byId["btn-send"].fire("click");
  await turn();
  assert.deepEqual(p.sent, [[EXAMPLES[0], null], ["Add a vignette.", null]]);
});

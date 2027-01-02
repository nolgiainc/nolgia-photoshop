// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 NOLGIA Inc
//
// Plain JavaScript parts of the NOLGIA plugin for Photoshop.
//
// Nothing in core/ touches Photoshop or UXP, so it runs (and is tested) with
// plain Node. The Photoshop side lives in ps/ and ui/.
"use strict";

module.exports = {
  PLUGIN_VERSION: "0.2.9",
  PLUGIN_ID: "com.nolgia.photoshop",
  APP: "photoshop",
  DEFAULT_API_URL: "https://api.nolgia.ai/v1",
  DEVICE_CLIENT_ID: "nolgia-photoshop",
  DEVICE_SCOPE: "bridge assets:read assets:write",
  // nolgia.ai pages the panel opens.
  AGENT_URL: "https://nolgia.ai/agent",
  BILLING_URL: "https://nolgia.ai/billing",
  MCP_URL: "https://nolgia.ai/mcp",
  // Published workflows the empty chat offers as a button. `slug` is the
  // entry in NOLGIA's catalog: a chat started from the button runs under it,
  // so the Agent follows its written steps. `prompt` is that entry's own
  // starter request (presets/photoshop/<file>.md; tests/repo.test.js holds
  // the two together).
  WORKFLOWS: [
    {
      slug: "photoshop-portrait-retouch",
      title: "Retouch a portrait",
      help: "Blemishes, stray hairs, redness and shine, each on its own layer. About 200 credits a portrait.",
      prompt: "Use NOLGIA to retouch the portrait I have open in Photoshop: remove the blemishes and stray hairs, calm the redness and shine, and brighten the eyes a little. Keep the moles, the pores and the shape of the face. Put every fix on its own layer.",
    },
  ],
  // The line under the chat box: NOLGIA Agent first, with what a turn
  // typically costs on the person's own model and the cap on a turn's own
  // work (GET /agent/models for the Agent's brain: typical_turn_credits and
  // turn_ceiling_credits), the flat minimum when the API publishes only that,
  // or the lowest rate when NOLGIA does not say; then the agents NOLGIA's MCP
  // page documents (nolgia.ai/mcp), as the owner lists them: Claude, Cursor,
  // Codex (the same words as the Blender and Resolve panels).
  COST_LINE: "NOLGIA Agent works right here, each turn from 10 credits. You can also use Claude, Cursor, Codex or another agent with NOLGIA connected.",
  COST_LINE_RATE: "NOLGIA Agent works right here, each turn from {credits} credits on your model. You can also use Claude, Cursor, Codex or another agent with NOLGIA connected.",
  COST_LINE_TYPICAL: "NOLGIA Agent works right here, about {typical} credits a turn on your model. You can also use Claude, Cursor, Codex or another agent with NOLGIA connected.",
  COST_LINE_TYPICAL_CAP: "NOLGIA Agent works right here, about {typical} credits a turn on your model, never more than {cap} for its own work. You can also use Claude, Cursor, Codex or another agent with NOLGIA connected.",
};

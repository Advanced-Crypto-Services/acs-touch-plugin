---
description: Link this computer to your ACS Touch
argument-hint: <address on the Touch> <pairing code>
allowed-tools: Bash(node *scripts/touch.mjs*)
disable-model-invocation: true
---

Link this computer to the owner's ACS Touch. The owner typed: `$ARGUMENTS`

The first value is the address (for example 192.168.1.50). The second is the pairing code (for example K7Q-42M).

If one is missing, tell the owner: "On the Touch, open Settings, Device, Agents. Then type /acs-touch:link with the
address and the pairing code from that page." Do not guess a value. Run nothing.

If both are there, run this once, with the two values in single quotes:

`node "${CLAUDE_PLUGIN_ROOT}/scripts/touch.mjs" link '<address>' '<pairing code>'`

Tell the owner what it printed, in one sentence. Do not try other codes.

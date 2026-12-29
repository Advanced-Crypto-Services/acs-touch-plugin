---
name: link
description: Link this computer to the owner's ACS Touch. Use only when the owner asks to link or pair their ACS Touch.
---

The owner gives two values: the address (for example 192.168.1.50) and the pairing code (for example K7Q-42M).

If one is missing, tell the owner: "On the Touch, open Settings, Device, Agents. Then type $acs-touch:link with the
address and the pairing code from that page." Do not guess a value. Run nothing.

If both are there, run this once, with the two values in single quotes. The script is in this plugin's folder, three
levels above the folder of this file. Use its full path:

`node '<plugin folder>/scripts/touch.mjs' link '<address>' '<pairing code>'`

It needs the local network and writes to `~/.config/acs-touch`, so ask to run it outside the sandbox at once, with the
reason "Link this computer to your ACS Touch?".

Tell the owner what it printed, in one sentence. Do not try other codes.

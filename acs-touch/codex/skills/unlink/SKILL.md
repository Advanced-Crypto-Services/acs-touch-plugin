---
name: unlink
description: Remove the link between this computer and the owner's ACS Touch. Use only when the owner asks for it.
---

Run this once. The script is in this plugin's folder, three levels above the folder of this file. Use its full path:

`node '<plugin folder>/scripts/touch.mjs' unlink`

It writes to `~/.config/acs-touch`, so ask to run it outside the sandbox at once, with the reason "Remove the link to
your ACS Touch?". Tell the owner what it printed, in one sentence.

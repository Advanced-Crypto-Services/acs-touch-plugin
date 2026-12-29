# ACS Touch plugin

See what Claude Code and Codex are doing on your ACS Touch. The Touch shows when an agent works, needs you, finishes or
fails.

## What you need

- An ACS Touch with version 2.0 or later
- Node.js 20 or later
- The computer and the Touch on one network

Claude Code on this computer works in the terminal, the desktop app and VS Code. Sessions in the cloud do not reach
your Touch.

## Set up

On the Touch, open Settings, Device, Agents, Computer. Scan the QR code with your phone and follow the steps.

You can also do it by hand:

| Claude Code | Codex |
|---|---|
| `claude plugin marketplace add Advanced-Crypto-Services/acs-touch-plugin` | `codex plugin marketplace add Advanced-Crypto-Services/acs-touch-plugin` |
| `claude plugin install acs-touch@acs --scope user` | `codex plugin add acs-touch@acs` |
| Type `/reload-plugins` in open sessions | Start Codex again. Check the hooks, then trust them |
| `/acs-touch:link <address> <pairing code>` | `$acs-touch:link <address> <pairing code>` |

The Touch shows the address and the pairing code. Link once for each computer, in either agent. Both then show on the
Touch, in every project.

## What it sends

The plugin sends one short message when an agent changes its state: the agent's name, the folder name, the state, and
the command, question or last message. It sends nothing else.

- Messages go straight to your Touch on your own network. Nothing goes to ACS or to the internet.
- Messages are encrypted. The key is made when you link, and it stays on your computer and your Touch. The pairing code
  itself is never sent.
- The plugin hides common passwords and keys in commands. It cannot know every one. Anyone who sees the Touch can read
  what it shows.
- The plugin cannot answer, stop or change what an agent does.

The link is saved in `~/.config/acs-touch`.

## Remove it

Type `/acs-touch:unlink` in Claude Code or `$acs-touch:unlink` in Codex. Then remove the plugin with
`claude plugin uninstall acs-touch@acs` or `codex plugin remove acs-touch@acs`.

## Help

https://marketplace.advancedcryptoservices.com/support/touch

## License

MIT, see `LICENSE`. It covers this plugin only, not the software of the Touch.

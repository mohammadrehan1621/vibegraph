# VibeGraph — Four-Host Operator Activation Guide

| Host | Installed Version | Executable / Entry | Login / Auth Command | Native Activation |
| :--- | :--- | :--- | :--- | :--- |
| **Google Antigravity** | Desktop Host | `plugin/plugin.json` | Signed in | Install `plugin/` in Antigravity Customizations & restart |
| **OpenAI Codex** | `codex-cli 0.174.0` | `codex.cmd` | `codex.cmd login` | Register `mcp-server/dist/index.js` & enable hook policy |
| **Cursor** | `3.33.23` | `Cursor.exe` | Sign in via Cursor UI | Copy `adapters/cursor/hooks.json` to `.cursor/hooks.json` |
| **OpenCode** | `1.18.35` | `opencode.cmd` | `opencode.cmd auth login` | Load plugin & MCP config in `opencode.json` |

## Rollback
Remove `.cursor/hooks.json`, `plugin/` registration, or `.vibegraph/contracts/` without touching source files.

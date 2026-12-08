# EDC Evolution

**An open source ECU map editor for Bosch EDC15/EDC16, with an optional Claude AI assistant.**

EDC Evolution is a fork of [ZedSuite](https://github.com/LeZed97/ZedSuite) by ZedPerf (GPL-3.0). It keeps everything ZedSuite does — automatic map detection on VAG Bosch EDC15/EDC16, table/2D/3D editing, hexdump, versions, compare, DTCs, checksum, WinOLS mappack export, `.ols`/`.xdf`/JSON definitions for other ECUs — and adds a Claude assistant inside the editor.

It is not affiliated with or endorsed by ZedPerf. See [NOTICE](NOTICE) and the upstream [ZedSuite README](docs/upstream/README.zedsuite.md) for the full feature description.

## 🤖 Claude assistant

Open a project, unlock the mappack, and click **Claude assistant** in the left panel. Describe what you want ("conservative Stage 1, stock turbo, no smoke", "which limiter caps power first?") and Claude:

1. sees the list of maps the detector found, with sizes, units and axes;
2. reads the maps it needs (axes and current values, including your unsaved edits);
3. proposes changes, map by map, with a reason for each.

You review every proposed cell (before → after, % change, axis values), pick the maps you want and click **Apply selected**. The changes land in the editor as ordinary unsaved edits — check them in the map windows, then save a version and fix the checksum as usual. You can also reply to Claude to revise the proposal.

Safeguards built into the app:

- **Nothing is written without you.** Proposals only become edits when you apply them, and only become a file when you save.
- **Per-cell change cap** (default ±30 %, Settings → Claude AI). Larger proposals are limited and flagged.
- **Storage range and resolution** are enforced: values are clamped to what the cell can hold and rounded to its real step.
- **Emissions equipment is off-limits.** Maps for EGR, DPF/FAP, SCR/AdBlue, catalyst, lambda/NOx and similar are read-only for the assistant; the app rejects any proposal that touches them.

AI proposals are a starting point, not a validated calibration. Log the car or use a dyno before road use.

### Connecting Claude

There are two ways, and you can use either.

**With a Claude Pro or Max subscription — Claude Code or the Claude desktop app.** EDC Evolution runs a small MCP server on your computer (127.0.0.1 only, protected by a token) that Anthropic's own apps can connect to:

1. In EDC Evolution, open **Settings → Claude AI** and tick **Allow Claude Code and the Claude app to connect**.
2. Copy the ready-made setup:
   - **Claude Code:** run the `claude mcp add …` command shown there, once.
   - **Claude desktop app:** Settings → Developer → Edit Config, merge in the JSON shown there, restart Claude. (It launches EDC Evolution with `--mcp`, a windowless bridge to the running app.)
3. Open a project in EDC Evolution, unlock its mappack, and ask Claude, e.g. *"Use EDC Evolution to review the torque limiter and propose a conservative Stage 1."*

Claude reads the maps through the tools `get_project`, `list_maps` and `get_map`, and sends its proposal with `propose_changes`. The proposal opens in EDC Evolution for review, with the same checks as the built-in assistant (change cap, storage range, emissions maps read-only). Keep EDC Evolution open while Claude works.

**With an Anthropic API key — the built-in assistant window.**

1. Create a key at [console.anthropic.com](https://console.anthropic.com/settings/keys). API usage is billed by Anthropic per token, separately from a Claude.ai Pro/Max subscription.
2. In EDC Evolution, open **Settings → Claude AI** (or the gear icon in the assistant window), paste the key, choose a model and click **Save and test**.

The key is stored only on your computer and is sent only to `api.anthropic.com` (by the app's native side, not the web view).

## Building

Same as upstream: Node 20+, Rust stable and the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/).

```bash
npm install
npm run app:dev     # development
npm run app:build   # installers
```

## License

GPL-3.0-only — see [LICENSE](LICENSE). Original code © ZedPerf and the ZedSuite contributors; changes © EDC Evolution contributors.

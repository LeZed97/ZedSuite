// Claude integration settings for EDC Evolution.
//
// The user's own Anthropic API key stays on this computer (localStorage of
// the app's webview). It is only ever sent to api.anthropic.com, by the Rust
// `claude_messages` command (or directly by fetch when running in a plain
// browser during development).

const KEY = "edcEvolutionClaude";
export const CLAUDE_SETTINGS_EVENT = "edc-evolution-claude-settings";

export const CLAUDE_MODELS = [
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (recommended)" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (most capable, slower)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (fastest, cheapest)" },
] as const;

export const DEFAULT_CLAUDE_MODEL = CLAUDE_MODELS[0].id;

export interface ClaudeSettings {
  apiKey: string;
  model: string;
  /** Largest change Claude may propose on one cell, in percent of its current value. */
  maxCellChangePct: number;
}

const DEFAULTS: ClaudeSettings = {
  apiKey: "",
  model: DEFAULT_CLAUDE_MODEL,
  maxCellChangePct: 30,
};

export function getClaudeSettings(): ClaudeSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<ClaudeSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      model: typeof parsed.model === "string" && parsed.model ? parsed.model : DEFAULTS.model,
      maxCellChangePct:
        typeof parsed.maxCellChangePct === "number" && parsed.maxCellChangePct > 0
          ? Math.min(parsed.maxCellChangePct, 100)
          : DEFAULTS.maxCellChangePct,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveClaudeSettings(next: ClaudeSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CLAUDE_SETTINGS_EVENT));
  } catch {
    // storage unavailable: nothing to do
  }
}

export function hasClaudeKey(): boolean {
  return getClaudeSettings().apiKey.trim().length > 0;
}

/** "sk-ant-…abcd" — enough to recognise the key without showing it. */
export function maskKey(key: string): string {
  const k = key.trim();
  if (k.length <= 12) return k ? "••••" : "";
  return `${k.slice(0, 7)}…${k.slice(-4)}`;
}

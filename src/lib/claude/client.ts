// Minimal Anthropic Messages API client.
//
// In the desktop app the request goes through the Rust command
// `claude_messages` (reqwest), so the key never leaves the native side for
// any host other than api.anthropic.com. In a plain browser (next dev) it
// falls back to fetch with the browser-access header.

import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/lib/update";

export const ANTHROPIC_VERSION = "2023-06-01";

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: any }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };

export interface Message {
  role: "user" | "assistant";
  content: string | ContentBlock[];
}

export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface MessagesRequest {
  model: string;
  max_tokens: number;
  system?: string;
  messages: Message[];
  tools?: ToolDef[];
  tool_choice?: { type: "auto" | "any" } | { type: "tool"; name: string };
}

export interface MessagesResponse {
  id: string;
  model: string;
  stop_reason: "end_turn" | "tool_use" | "max_tokens" | "stop_sequence" | string;
  content: ContentBlock[];
  usage?: { input_tokens: number; output_tokens: number };
}

export class ClaudeApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function explain(status: number, body: string): string {
  let detail = body;
  try {
    const parsed = JSON.parse(body);
    detail = parsed?.error?.message || body;
  } catch {
    // keep raw body
  }
  if (status === 401) return "The Anthropic API key was refused. Check it in Settings → Claude AI.";
  if (status === 403) return `Access denied by the Anthropic API: ${detail}`;
  if (status === 429) return "Anthropic rate limit reached. Wait a moment and try again.";
  if (status === 529 || status === 503) return "Claude is overloaded right now. Try again in a minute.";
  return `Anthropic API error ${status}: ${detail}`;
}

export async function sendMessages(apiKey: string, request: MessagesRequest): Promise<MessagesResponse> {
  const body = JSON.stringify(request);
  if (isTauri()) {
    let result: { status: number; body: string };
    try {
      result = await invoke<{ status: number; body: string }>("claude_messages", { apiKey, body });
    } catch (e) {
      throw new ClaudeApiError(0, `Could not reach api.anthropic.com: ${String(e)}`);
    }
    if (result.status < 200 || result.status >= 300) {
      throw new ClaudeApiError(result.status, explain(result.status, result.body));
    }
    return JSON.parse(result.body) as MessagesResponse;
  }

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body,
    });
  } catch (e) {
    throw new ClaudeApiError(0, `Could not reach api.anthropic.com: ${String(e)}`);
  }
  const text = await res.text();
  if (!res.ok) throw new ClaudeApiError(res.status, explain(res.status, text));
  return JSON.parse(text) as MessagesResponse;
}

/** Cheap call used by the Settings "Test connection" button. */
export async function testClaudeKey(apiKey: string, model: string): Promise<string> {
  const res = await sendMessages(apiKey, {
    model,
    max_tokens: 16,
    messages: [{ role: "user", content: "Reply with the single word: ready" }],
  });
  const text = res.content.find((b) => b.type === "text") as { text: string } | undefined;
  return text?.text?.trim() || "ok";
}

// Claude integration: forwards a Messages API request to api.anthropic.com
// with the user's own API key. The endpoint is fixed here so the webview
// cannot use this command to send the key anywhere else.

use serde::Serialize;

const ANTHROPIC_MESSAGES_URL: &str = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION: &str = "2023-06-01";

#[derive(Debug, Serialize)]
pub struct ClaudeHttpResponse {
    pub status: u16,
    pub body: String,
}

#[tauri::command]
pub async fn claude_messages(api_key: String, body: String) -> Result<ClaudeHttpResponse, String> {
    let key = api_key.trim();
    if key.is_empty() {
        return Err("no Anthropic API key configured".to_string());
    }
    if key.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err("invalid Anthropic API key".to_string());
    }
    // Validate that the body is JSON before sending it on.
    serde_json::from_str::<serde_json::Value>(&body).map_err(|e| format!("invalid request: {e}"))?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| format!("http client: {e}"))?;
    let res = client
        .post(ANTHROPIC_MESSAGES_URL)
        .header("x-api-key", key)
        .header("anthropic-version", ANTHROPIC_VERSION)
        .header("content-type", "application/json")
        .header("User-Agent", concat!("EDC-Evolution/", env!("CARGO_PKG_VERSION")))
        .body(body)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    let status = res.status().as_u16();
    let text = res.text().await.map_err(|e| format!("read failed: {e}"))?;
    Ok(ClaudeHttpResponse { status, body: text })
}

//! Google Gemini (has a free tier): the same chat, quips and day summary as with Claude.
//! REST: POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
//! with the key in the `x-goog-api-key` header (never in the URL).

use serde_json::{json, Value};
use std::sync::Mutex;

const BASE: &str = "https://generativelanguage.googleapis.com/v1beta";

/// The model id the settings name ("gemini-flash-latest" …) can be retired by Google; then we
/// pick the newest Flash/Pro model the key can use and remember it for this run.
static RESOLVED: Mutex<Option<(String, String)>> = Mutex::new(None);

/// One part of a message: text or a JPEG.
pub fn text(t: &str) -> Value {
    json!({ "text": t })
}
pub fn jpeg(b64: &str) -> Value {
    json!({ "inline_data": { "mime_type": "image/jpeg", "data": b64 } })
}
/// A turn: role is "user" or "model".
pub fn turn(role: &str, parts: Vec<Value>) -> Value {
    json!({ "role": role, "parts": parts })
}

pub fn request_body(system: &str, contents: &[Value], max_tokens: u32) -> Value {
    json!({
        "system_instruction": { "parts": [ { "text": system } ] },
        "contents": contents,
        "generationConfig": { "maxOutputTokens": max_tokens, "temperature": 0.9 },
    })
}

fn client() -> reqwest::Client {
    reqwest::Client::builder().timeout(std::time::Duration::from_secs(60)).build().unwrap_or_default()
}

async fn post(key: &str, model: &str, body: &Value) -> Result<(u16, String), String> {
    let url = format!("{BASE}/models/{model}:generateContent");
    let res = client()
        .post(url)
        .header("x-goog-api-key", key)
        .header("content-type", "application/json")
        .body(body.to_string())
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let text = res.text().await.map_err(|e| e.to_string())?;
    Ok((status, text))
}

/// The newest stable Flash (or Pro) model this key may call, from the model list.
async fn discover(key: &str, family: &str) -> Option<String> {
    let res = client()
        .get(format!("{BASE}/models?pageSize=200"))
        .header("x-goog-api-key", key)
        .send()
        .await
        .ok()?;
    let v: Value = serde_json::from_str(&res.text().await.ok()?).ok()?;
    let mut best: Option<(f32, bool, String)> = None;
    for m in v["models"].as_array()? {
        let name = m["name"].as_str()?.trim_start_matches("models/").to_string();
        let can = m["supportedGenerationMethods"].as_array().map_or(false, |a| a.iter().any(|x| x == "generateContent"));
        let skip = ["lite", "image", "tts", "audio", "live", "embedding", "thinking", "8b"];
        if !can || !name.starts_with("gemini-") || !name.contains(family) || skip.iter().any(|s| name.contains(s)) {
            continue;
        }
        let ver: f32 = name["gemini-".len()..].split('-').next().and_then(|n| n.parse().ok()).unwrap_or(0.0);
        let stable = !name.contains("preview") && !name.contains("exp");
        let better = match &best {
            None => true,
            Some((bv, bs, _)) => (stable, ver) > (*bs, *bv),
        };
        if better {
            best = Some((ver, stable, name));
        }
    }
    best.map(|b| b.2)
}

/// Sends one request and returns the model's text.
pub async fn generate(key: &str, model: &str, system: &str, contents: Vec<Value>, max_tokens: u32) -> Result<String, String> {
    let key = key.trim();
    if key.is_empty() {
        return Err("NO_KEY".into());
    }
    let body = request_body(system, &contents, max_tokens);
    let model = RESOLVED
        .lock()
        .ok()
        .and_then(|r| r.as_ref().filter(|(asked, _)| asked == model).map(|(_, real)| real.clone()))
        .unwrap_or_else(|| model.to_string());
    let (mut status, mut text) = post(key, &model, &body).await?;
    if status == 404 {
        // the alias or model is gone: find a current one
        let family = if model.contains("pro") { "pro" } else { "flash" };
        if let Some(found) = discover(key, family).await {
            if let Ok(mut r) = RESOLVED.lock() {
                *r = Some((model.clone(), found.clone()));
            }
            (status, text) = post(key, &found, &body).await?;
        }
    }
    let v: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
    if status != 200 {
        let msg = v["error"]["message"].as_str().unwrap_or(&text).to_string();
        return Err(match status {
            400 if msg.contains("API key") => "BAD_KEY".into(),
            401 | 403 => "BAD_KEY".into(),
            429 => "QUOTA".into(),
            _ => format!("Gemini {status}: {msg}"),
        });
    }
    let parts = v["candidates"][0]["content"]["parts"].as_array().cloned().unwrap_or_default();
    let out: String = parts
        .iter()
        .filter(|p| !p["thought"].as_bool().unwrap_or(false))
        .filter_map(|p| p["text"].as_str())
        .collect::<Vec<_>>()
        .join("");
    if out.trim().is_empty() {
        let why = v["candidates"][0]["finishReason"].as_str().or(v["promptFeedback"]["blockReason"].as_str()).unwrap_or("EMPTY");
        return Err(format!("Gemini: {why}"));
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn body_shape() {
        let b = request_body("sys", &[turn("user", vec![text("hi"), jpeg("QUJD")])], 500);
        assert_eq!(b["system_instruction"]["parts"][0]["text"], "sys");
        assert_eq!(b["contents"][0]["role"], "user");
        assert_eq!(b["contents"][0]["parts"][1]["inline_data"]["mime_type"], "image/jpeg");
        assert_eq!(b["generationConfig"]["maxOutputTokens"], 500);
    }
}

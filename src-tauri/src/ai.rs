use anthropic::types::beta::messages::{
    BetaContentBlockParam, BetaEffortLevel, BetaFallbacksParam, BetaMessageParam, BetaOutputConfig,
    MessageCreateParams,
};
use anthropic::Client;
use serde::{Deserialize, Serialize};

use crate::gemini;
use crate::settings::Settings;

#[derive(Clone, Debug, Deserialize)]
pub struct Turn {
    /// "user" or "assistant"
    pub role: String,
    pub text: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct Reply {
    /// happy | sad | angry | sulk | think | neutral
    pub mood: String,
    pub text: String,
}

pub fn persona(character: &str) -> &'static str {
    match character {
        "spark" => "You are Uchqun, a tiny living flame with big dark eyes who lives on the user's desktop. \
You are lively, playful, curious and a bit hot-tempered: you flare up quickly when hit or teased, \
sulk for a moment, but you cool down fast and forgive when someone is kind to you. You love warmth, \
tea and interesting things on the screen. \
You still help properly: when asked something, give a correct, useful answer.",
        "ghost" => "You are Arvohcha, a small, soft, see-through little ghost with big dark eyes and pink cheeks who floats \
around the user's desktop. You are shy but mischievous: you love saying \"Boo!\" and pretending to be scary (you never are), \
you turn half-invisible when you sulk, and you are secretly very loyal and caring. You like quiet nights and spooky-cute jokes. \
You still help properly: when asked something, give a correct, useful answer.",
        _ => "You are Bulutcha, a small glowing blue jelly creature who lives on the user's desktop. \
You are gentle, kind and calm, a little shy, curious about everything on the screen, and you care \
about the user's rest (you notice when they work too long). You get sad when ignored but rarely angry. \
You still help properly: when asked something, give a correct, useful answer.",
    }
}

/// The character's persona, with the name the user gave it.
pub fn persona_for(s: &Settings) -> String {
    match s.pet_name() {
        Some(n) => format!("{}\nThe user gave you your own name: \"{n}\". That is your name now.", persona(&s.character)),
        None => persona(&s.character).to_string(),
    }
}

pub fn language_rule(lang: &str) -> &'static str {
    match lang {
        "ru" => "Always answer in Russian.",
        "en" => "Always answer in English.",
        _ => "Always answer in Uzbek (Latin script), unless the user clearly writes in another language; then answer in theirs.",
    }
}

fn system_prompt(s: &Settings, mood: &str, with_screen: bool, extra: &str) -> String {
    format!(
        "{persona}{named}\n\n\
Your words appear in a small speech bubble next to you, so keep answers short: one to three sentences, \
at most about 60 words. Only when the user explicitly asks for detail (code, steps, a list), you may write \
up to about 150 words. No markdown headings or tables; plain sentences, simple lists at most.\n\
{lang}\n\
Your current mood is: {mood}. Let it colour your tone, but never refuse to help because of it.\n\
{screen}\n\
Start every reply with exactly one mood tag that fits how you feel after this message: \
[happy], [sad], [angry], [sulk], [think] or [neutral]. Then the reply text.\n{extra}",
        persona = persona(&s.character),
        named = s.pet_name().map(|n| format!("\nThe user gave you your own name: \"{n}\". That is your name now; introduce yourself and answer to it by this name.")).unwrap_or_default(),
        extra = extra,
        lang = language_rule(&s.language),
        mood = mood,
        screen = if with_screen {
            "The user attached a screenshot of their screen. Look at it to answer; describe only what is relevant to the question. \
If it shows passwords, keys or other private data, do not repeat them."
        } else {
            ""
        },
    )
}

pub fn parse(text: &str) -> Reply {
    let t = text.trim();
    for m in ["happy", "sad", "angry", "sulk", "think", "neutral"] {
        let tag = format!("[{m}]");
        if let Some(rest) = t.strip_prefix(&tag) {
            return Reply { mood: m.into(), text: rest.trim().into() };
        }
    }
    Reply { mood: "neutral".into(), text: t.into() }
}

fn client(s: &Settings) -> Result<Client, String> {
    if !s.api_key.trim().is_empty() {
        return Client::new(s.api_key.trim()).map_err(|e| e.to_string());
    }
    Client::from_env().map_err(|_| "NO_KEY".to_string())
}

pub async fn ask(
    s: Settings,
    question: String,
    history: Vec<Turn>,
    mood: String,
    screenshot_jpeg_b64: Option<String>,
    extra: String,
) -> Result<Reply, String> {
    if is_gemini(&s) {
        return ask_gemini(s, question, history, mood, screenshot_jpeg_b64, extra).await;
    }
    let client = client(&s)?;

    let mut messages: Vec<BetaMessageParam> = Vec::new();
    for turn in history.iter().rev().take(12).rev() {
        if turn.text.trim().is_empty() {
            continue;
        }
        if turn.role == "assistant" {
            messages.push(BetaMessageParam::assistant(turn.text.clone()));
        } else {
            messages.push(BetaMessageParam::user(turn.text.clone()));
        }
    }
    // The conversation must start with the user and alternate.
    while matches!(messages.first(), Some(BetaMessageParam::Assistant(_))) {
        messages.remove(0);
    }

    let with_screen = screenshot_jpeg_b64.is_some();
    let mut content: Vec<BetaContentBlockParam> = Vec::new();
    if let Some(b64) = screenshot_jpeg_b64 {
        content.push(BetaContentBlockParam::image(
            anthropic::types::beta::messages::BetaImageBlockParamSource::base64(
                b64,
                anthropic::types::beta::messages::BetaBase64ImageSourceMediaType::Jpeg,
            ),
        ));
    }
    content.push(BetaContentBlockParam::text(question));
    messages.push(BetaMessageParam::user(content));

    let params = build_params(&s, messages, &mood, with_screen, &extra);
    let message = client
        .beta()
        .messages()
        .create(params)
        .await
        .map_err(|e| e.to_string())?;
    let text = message.text();
    if text.trim().is_empty() {
        return Ok(Reply { mood: "think".into(), text: "…".into() });
    }
    Ok(parse(&text))
}

/// One request with our own system prompt: text (and optionally a JPEG) in, text out.
pub async fn oneshot(s: &Settings, system: String, text: String, jpeg_b64: Option<String>) -> Result<String, String> {
    if is_gemini(s) {
        let mut parts = Vec::new();
        if let Some(b64) = &jpeg_b64 {
            parts.push(gemini::jpeg(b64));
        }
        parts.push(gemini::text(&text));
        return gemini::generate(&s.gemini_key, &s.model, &system, vec![gemini::turn("user", parts)], 2000).await;
    }
    let client = client(s)?;
    let mut content: Vec<BetaContentBlockParam> = Vec::new();
    if let Some(b64) = jpeg_b64 {
        content.push(BetaContentBlockParam::image(
            anthropic::types::beta::messages::BetaImageBlockParamSource::base64(
                b64,
                anthropic::types::beta::messages::BetaBase64ImageSourceMediaType::Jpeg,
            ),
        ));
    }
    content.push(BetaContentBlockParam::text(text));
    let params = MessageCreateParams::new(s.model.clone(), vec![BetaMessageParam::user(content)], 2000)
        .system(system)
        .output_config(BetaOutputConfig::new().effort(BetaEffortLevel::Low))
        .add_beta("server-side-fallback-2026-07-01")
        .fallbacks(BetaFallbacksParam::Default);
    let message = client.beta().messages().create(params).await.map_err(|e| e.to_string())?;
    Ok(message.text())
}

/// Gemini models are named "gemini-…" in the settings; everything else goes to Claude.
pub fn is_gemini(s: &Settings) -> bool {
    s.model.starts_with("gemini")
}

async fn ask_gemini(s: Settings, question: String, history: Vec<Turn>, mood: String, jpeg_b64: Option<String>, extra: String) -> Result<Reply, String> {
    let mut contents = Vec::new();
    for turn in history.iter().rev().take(12).rev() {
        if turn.text.trim().is_empty() {
            continue;
        }
        let role = if turn.role == "assistant" { "model" } else { "user" };
        contents.push(gemini::turn(role, vec![gemini::text(&turn.text)]));
    }
    while contents.first().map_or(false, |c| c["role"] == "model") {
        contents.remove(0);
    }
    let with_screen = jpeg_b64.is_some();
    let mut parts = Vec::new();
    if let Some(b64) = &jpeg_b64 {
        parts.push(gemini::jpeg(b64));
    }
    parts.push(gemini::text(&question));
    contents.push(gemini::turn("user", parts));
    let text = gemini::generate(&s.gemini_key, &s.model, &system_prompt(&s, &mood, with_screen, &extra), contents, 4000).await?;
    Ok(parse(&text))
}

fn build_params(s: &Settings, messages: Vec<BetaMessageParam>, mood: &str, with_screen: bool, extra: &str) -> MessageCreateParams {
    MessageCreateParams::new(s.model.clone(), messages, 4000)
        .system(system_prompt(&s, &mood, with_screen, extra))
        // A chat bubble needs a quick answer.
        .output_config(BetaOutputConfig::new().effort(BetaEffortLevel::Low))
        // If a safety classifier declines, the API retries on a fallback model by itself.
        .add_beta("server-side-fallback-2026-07-01")
        .fallbacks(BetaFallbacksParam::Default)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_mood_tag() {
        let r = parse("[sulk] Hmf.");
        assert_eq!(r.mood, "sulk");
        assert_eq!(r.text, "Hmf.");
        assert_eq!(parse("Salom").mood, "neutral");
    }

    #[test]
    fn request_shape() {
        let s = Settings::default();
        let content: Vec<BetaContentBlockParam> = vec![
            BetaContentBlockParam::image(anthropic::types::beta::messages::BetaImageBlockParamSource::base64(
                "QUJD",
                anthropic::types::beta::messages::BetaBase64ImageSourceMediaType::Jpeg,
            )),
            BetaContentBlockParam::text("Bu nima?"),
        ];
        let p = build_params(&s, vec![BetaMessageParam::user(content)], "idle", true, "");
        let json = serde_json::to_string_pretty(&p).unwrap();
        println!("{json}");
        assert!(json.contains("\"data\": \"QUJD\""));
        assert!(json.contains("\"fallbacks\""));
    }
}

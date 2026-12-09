use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiRequestPayload {
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub system_prompt: String,
    pub history: Vec<ChatMessage>,
    pub user_message: String,
    pub screenshot_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiResponsePayload {
    pub reply: String,
}

pub fn normalize_endpoint(base_url: &str) -> String {
    let trimmed = base_url.trim().trim_end_matches('/');
    if trimmed.ends_with("/chat/completions") {
        trimmed.to_string()
    } else if trimmed.ends_with("/v1") {
        format!("{trimmed}/chat/completions")
    } else {
        format!("{trimmed}/chat/completions")
    }
}

pub async fn send_chat_completion(req: AiRequestPayload) -> Result<AiResponsePayload, String> {
    if req.base_url.trim().is_empty() {
        return Err("Chua cau hinh API Base URL. Bam nut [API] trong Mini CMD de cai dat.".into());
    }
    if req.model.trim().is_empty() {
        return Err("Chua nhap ten Model (vi du: gpt-4o-mini, deepseek-chat, gemini-2.0-flash...).".into());
    }

    let endpoint = normalize_endpoint(&req.base_url);
    let mut messages: Vec<Value> = Vec::new();
    messages.push(json!({
        "role": "system",
        "content": req.system_prompt
    }));

    // Keep recent history compact (last 6 messages)
    let start = req.history.len().saturating_sub(6);
    for msg in &req.history[start..] {
        messages.push(json!({
            "role": msg.role,
            "content": msg.content
        }));
    }

    if let Some(img_url) = req.screenshot_data_url {
        messages.push(json!({
            "role": "user",
            "content": [
                { "type": "text", "text": req.user_message },
                { "type": "image_url", "image_url": { "url": img_url } }
            ]
        }));
    } else {
        messages.push(json!({
            "role": "user",
            "content": req.user_message
        }));
    }

    let body = json!({
        "model": req.model.trim(),
        "messages": messages,
        "temperature": 0.6,
        "max_tokens": 600
    });

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|e| format!("Khong tao duoc HTTP client: {e}"))?;

    let mut builder = client
        .post(&endpoint)
        .header("Content-Type", "application/json");

    if !req.api_key.trim().is_empty() {
        builder = builder.header("Authorization", format!("Bearer {}", req.api_key.trim()));
    }

    let response = builder
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Loi ket noi API ({endpoint}): {e}"))?;

    let status = response.status();
    let text = response
        .text()
        .await
        .map_err(|e| format!("Khong doc duoc phan hoi API: {e}"))?;

    if !status.is_success() {
        let short: String = text.chars().take(240).collect();
        return Err(format!("API tra ve loi HTTP {}: {}", status.as_u16(), short));
    }

    let parsed: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Phan hoi API khong phai JSON hop le: {e}"))?;

    let content_val = &parsed["choices"][0]["message"]["content"];
    let reply = if let Some(s) = content_val.as_str() {
        s.to_string()
    } else if let Some(arr) = content_val.as_array() {
        arr.iter()
            .filter_map(|part| part["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n")
    } else {
        return Err("API khong tra ve noi dung choices[0].message.content.".into());
    };

    Ok(AiResponsePayload { reply })
}

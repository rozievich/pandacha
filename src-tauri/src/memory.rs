//! What the pet keeps between runs: the chat history, things the user asked it to remember,
//! and reminders ("remind me at 15:00 to call mum"). Stored only on this computer (memory.json).
//!
//! The AI asks for changes with tags in its reply ([remember: …], [forget: …],
//! [remind: YYYY-MM-DD HH:MM | …]). They are only honoured when the user's own message asked
//! for it, so text on a screenshot or in a window title cannot plant memories or reminders.

use chrono::{Local, NaiveDateTime, TimeZone};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

const MAX_TURNS: usize = 200;
const MAX_FACTS: usize = 100;
const MAX_REMINDERS: usize = 50;
const MAX_TEXT: usize = 200;
const MAX_TAGS: usize = 4;

#[derive(Clone, Serialize, Deserialize)]
pub struct Turn {
    pub role: String,
    pub text: String,
    /// unix ms
    pub at: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Fact {
    pub text: String,
    pub at: i64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Reminder {
    pub id: u64,
    /// unix ms
    pub at: i64,
    pub text: String,
}

#[derive(Default, Serialize, Deserialize)]
struct Data {
    turns: Vec<Turn>,
    facts: Vec<Fact>,
    reminders: Vec<Reminder>,
    next_id: u64,
}

pub struct Memory {
    data: Mutex<Data>,
    path: PathBuf,
}

pub fn now_ms() -> i64 {
    Local::now().timestamp_millis()
}

fn clip(s: &str) -> String {
    s.trim().chars().filter(|c| !c.is_control() || *c == '\n').take(MAX_TEXT).collect()
}

/// Did the user's own message ask to remember / remind / forget something?
pub fn asks_to_remember(user: &str) -> bool {
    let u = user.to_lowercase();
    [
        "esla", "yodda", "unut", "o'chir", "o‘chir", "remember", "remind", "forget", "note that", "напомн", "запомн",
        "забуд", "помни", "удали",
    ]
    .iter()
    .any(|k| u.contains(k))
}

/// Changes the AI asked for in its reply.
#[derive(Debug, PartialEq)]
pub enum Tag {
    Remember(String),
    Forget(String),
    Remind(i64, String),
}

/// Pulls the [remember: …] / [forget: …] / [remind: … | …] tags out of a reply; returns the
/// clean text and the tags (at most a few, each short).
pub fn take_tags(reply: &str) -> (String, Vec<Tag>) {
    let mut out = String::new();
    let mut tags = Vec::new();
    let mut rest = reply;
    while let Some(open) = rest.find('[') {
        let Some(close) = rest[open..].find(']').map(|c| open + c) else { break };
        let inner = &rest[open + 1..close];
        let (kind, body) = inner.split_once(':').map(|(k, b)| (k.trim().to_lowercase(), b.trim())).unwrap_or_default();
        let tag = match kind.as_str() {
            "remember" if !body.is_empty() => Some(Tag::Remember(clip(body))),
            "forget" if !body.is_empty() => Some(Tag::Forget(clip(body))),
            "remind" => body.split_once('|').and_then(|(when, what)| {
                let when = NaiveDateTime::parse_from_str(when.trim(), "%Y-%m-%d %H:%M").ok()?;
                let at = Local.from_local_datetime(&when).earliest()?.timestamp_millis();
                let what = clip(what);
                (!what.is_empty()).then_some(Tag::Remind(at, what))
            }),
            _ => None,
        };
        out.push_str(&rest[..open]);
        match tag {
            Some(t) => {
                if tags.len() < MAX_TAGS {
                    tags.push(t);
                }
            }
            None => out.push_str(&rest[open..=close]),
        }
        rest = &rest[close + 1..];
    }
    out.push_str(rest);
    let text = out.lines().map(str::trim_end).filter(|l| !l.trim().is_empty()).collect::<Vec<_>>().join("\n");
    (text.trim().to_string(), tags)
}

impl Memory {
    pub fn load(dir: PathBuf) -> Self {
        let path = dir.join("memory.json");
        let data = std::fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        Self { data: Mutex::new(data), path }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Data> {
        self.data.lock().unwrap_or_else(|p| p.into_inner())
    }

    fn save(&self, d: &Data) {
        if let Ok(json) = serde_json::to_vec(d) {
            let _ = std::fs::create_dir_all(self.path.parent().unwrap_or(&self.path));
            let tmp = self.path.with_extension("json.tmp");
            if std::fs::write(&tmp, json).is_ok() {
                let _ = std::fs::rename(&tmp, &self.path);
            }
        }
    }

    pub fn history(&self, n: usize) -> Vec<Turn> {
        let d = self.lock();
        d.turns.iter().rev().take(n).rev().cloned().collect()
    }

    pub fn add_exchange(&self, user: &str, reply: &str) {
        let mut d = self.lock();
        let at = now_ms();
        d.turns.push(Turn { role: "user".into(), text: user.chars().take(2000).collect(), at });
        d.turns.push(Turn { role: "assistant".into(), text: reply.chars().take(2000).collect(), at });
        let len = d.turns.len();
        if len > MAX_TURNS {
            d.turns.drain(0..len - MAX_TURNS);
        }
        self.save(&d);
    }

    /// Applies the AI's tags. Returns how many changed something.
    pub fn apply(&self, tags: Vec<Tag>) -> usize {
        let mut d = self.lock();
        let now = now_ms();
        let mut n = 0;
        for t in tags {
            match t {
                Tag::Remember(text) => {
                    if !d.facts.iter().any(|f| f.text.eq_ignore_ascii_case(&text)) {
                        d.facts.push(Fact { text, at: now });
                        n += 1;
                    }
                }
                Tag::Forget(text) => {
                    let k = text.to_lowercase();
                    let before = d.facts.len() + d.reminders.len();
                    d.facts.retain(|f| !f.text.to_lowercase().contains(&k) && !k.contains(&f.text.to_lowercase()));
                    d.reminders.retain(|r| !r.text.to_lowercase().contains(&k) && !k.contains(&r.text.to_lowercase()));
                    n += before - d.facts.len() - d.reminders.len();
                }
                Tag::Remind(at, text) => {
                    // only the future, at most a year ahead
                    if at > now - 60_000 && at < now + 366 * 24 * 3600 * 1000 && d.reminders.len() < MAX_REMINDERS {
                        d.next_id += 1;
                        let id = d.next_id;
                        d.reminders.push(Reminder { id, at, text });
                        n += 1;
                    }
                }
            }
        }
        let len = d.facts.len();
        if len > MAX_FACTS {
            d.facts.drain(0..len - MAX_FACTS);
        }
        d.reminders.sort_by_key(|r| r.at);
        if n > 0 {
            self.save(&d);
        }
        n
    }

    /// What goes into the AI's instructions: the facts and the upcoming reminders.
    pub fn context(&self) -> String {
        let d = self.lock();
        let mut s = String::new();
        if !d.facts.is_empty() {
            s.push_str("Things the user asked you to remember (oldest first):\n");
            for f in &d.facts {
                let day = Local.timestamp_millis_opt(f.at).single().map(|t| t.format("%Y-%m-%d").to_string()).unwrap_or_default();
                s.push_str(&format!("- ({day}) {}\n", f.text));
            }
        }
        if !d.reminders.is_empty() {
            s.push_str("Reminders you have set for the user:\n");
            for r in &d.reminders {
                let when = Local.timestamp_millis_opt(r.at).single().map(|t| t.format("%Y-%m-%d %H:%M").to_string()).unwrap_or_default();
                s.push_str(&format!("- {when}: {}\n", r.text));
            }
        }
        s
    }

    /// Reminders that are due now (removed from the list). `late` = it was due more than 2 minutes ago
    /// (the app was closed or the computer asleep); older than 12 hours they are dropped silently.
    pub fn due(&self) -> Vec<(Reminder, bool)> {
        let mut d = self.lock();
        let now = now_ms();
        let (due, keep): (Vec<_>, Vec<_>) = d.reminders.drain(..).partition(|r| r.at <= now);
        d.reminders = keep;
        if due.is_empty() {
            return vec![];
        }
        self.save(&d);
        due.into_iter().filter(|r| now - r.at < 12 * 3600 * 1000).map(|r| { let late = now - r.at > 120_000; (r, late) }).collect()
    }

    pub fn counts(&self) -> (usize, usize, usize) {
        let d = self.lock();
        (d.turns.len() / 2, d.facts.len(), d.reminders.len())
    }

    pub fn clear(&self) {
        let mut d = self.lock();
        *d = Data::default();
        self.save(&d);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tags_are_taken_out() {
        let (t, tags) = take_tags("[happy] Albatta!\n[remember: Mushugining ismi Momiq]\nYana nima?");
        assert_eq!(t, "[happy] Albatta!\nYana nima?");
        assert_eq!(tags, vec![Tag::Remember("Mushugining ismi Momiq".into())]);
        let (_, tags) = take_tags("Mayli [remind: 2099-01-02 15:30 | Onamga qo'ng'iroq qilish]");
        assert!(matches!(&tags[0], Tag::Remind(_, w) if w == "Onamga qo'ng'iroq qilish"));
        let (t, tags) = take_tags("Bu [link] emas [remind: kecha | x]");
        assert_eq!(t, "Bu [link] emas [remind: kecha | x]");
        assert!(tags.is_empty());
    }

    #[test]
    fn tag_count_and_length_are_limited() {
        let many = "[remember: a][remember: b][remember: c][remember: d][remember: e][remember: f]";
        assert_eq!(take_tags(many).1.len(), MAX_TAGS);
        let long = format!("[remember: {}]", "x".repeat(5000));
        assert!(matches!(&take_tags(&long).1[0], Tag::Remember(s) if s.chars().count() == MAX_TEXT));
    }

    #[test]
    fn only_when_the_user_asked() {
        assert!(asks_to_remember("Buni eslab qol: ertaga imtihon"));
        assert!(asks_to_remember("soat 3 da eslat"));
        assert!(asks_to_remember("Напомни мне позвонить"));
        assert!(!asks_to_remember("ekranimda nima bor?"));
    }

    #[test]
    fn remember_forget_remind_and_due() {
        let dir = std::env::temp_dir().join(format!("pandacha-mem-{}", std::process::id()));
        let m = Memory::load(dir.clone());
        m.clear();
        assert_eq!(m.apply(vec![Tag::Remember("Mushugim Momiq".into()), Tag::Remember("mushugim momiq".into())]), 1);
        assert_eq!(m.apply(vec![Tag::Remind(now_ms() - 30_000, "hozir".into()), Tag::Remind(now_ms() - 3_600_000 * 48, "eski".into())]), 1);
        assert!(m.context().contains("Momiq"));
        let due = m.due();
        assert_eq!(due.len(), 1);
        assert_eq!(due[0].0.text, "hozir");
        assert_eq!(m.apply(vec![Tag::Forget("momiq".into())]), 1);
        assert_eq!(m.counts().1, 0);
        // persisted
        m.add_exchange("salom", "salom!");
        let again = Memory::load(dir.clone());
        assert_eq!(again.history(10).len(), 2);
        let _ = std::fs::remove_dir_all(dir);
    }
}

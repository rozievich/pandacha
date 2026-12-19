//! Today's and tomorrow's events from a calendar's private iCal (.ics) address:
//! Google Calendar → Settings → "Secret address in iCal format"; Outlook → Publish calendar → ICS.
//! Handles one-off events, all-day events, and simple daily / weekly repeats.

use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveDateTime, TimeZone, Utc, Weekday};
use serde::Serialize;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Event {
    pub title: String,
    /// unix milliseconds
    pub start: i64,
    pub end: i64,
    pub all_day: bool,
}

pub async fn fetch(url: &str) -> Result<Vec<Event>, String> {
    let url = url.trim().replacen("webcal://", "https://", 1);
    // https only: the private iCal address is a secret
    if !url.starts_with("https://") {
        return Err("BAD_URL".into());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::limited(3))
        .build()
        .map_err(|e| e.to_string())?;
    let mut res = client.get(&url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    // at most 5 MB
    const MAX: usize = 5 * 1024 * 1024;
    if res.content_length().unwrap_or(0) as usize > MAX {
        return Err("TOO_BIG".into());
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() > MAX {
            return Err("TOO_BIG".into());
        }
    }
    let body = String::from_utf8_lossy(&bytes).into_owned();
    let today = Local::now().date_naive();
    Ok(events_between(&body, today, today + Duration::days(2)))
}

/// Events that start on or after `from` (local midnight) and before `to`.
pub fn events_between(ics: &str, from: NaiveDate, to: NaiveDate) -> Vec<Event> {
    // unfold continuation lines
    let mut lines: Vec<String> = Vec::new();
    for raw in ics.lines() {
        let raw = raw.trim_end_matches('\r');
        if (raw.starts_with(' ') || raw.starts_with('\t')) && !lines.is_empty() {
            lines.last_mut().unwrap().push_str(&raw[1..]);
        } else {
            lines.push(raw.to_string());
        }
    }
    let lo = local_ms(from.and_hms_opt(0, 0, 0).unwrap());
    let hi = local_ms(to.and_hms_opt(0, 0, 0).unwrap());
    let mut out = Vec::new();
    let mut ev: Option<Raw> = None;
    for l in &lines {
        if l == "BEGIN:VEVENT" {
            ev = Some(Raw::default());
            continue;
        }
        if l == "END:VEVENT" {
            if let Some(r) = ev.take() {
                expand(&r, lo, hi, &mut out);
            }
            continue;
        }
        let Some(r) = ev.as_mut() else { continue };
        let Some((key, value)) = l.split_once(':') else { continue };
        let name = key.split(';').next().unwrap_or("");
        match name {
            "SUMMARY" => r.title = unescape(value),
            "DTSTART" => r.start = parse_time(key, value),
            "DTEND" => r.end = parse_time(key, value),
            "RRULE" => r.rrule = value.to_string(),
            "STATUS" if value == "CANCELLED" => r.cancelled = true,
            _ => {}
        }
    }
    out.sort_by_key(|e| e.start);
    out
}

#[derive(Default)]
struct Raw {
    title: String,
    start: Option<(i64, bool)>,
    end: Option<(i64, bool)>,
    rrule: String,
    cancelled: bool,
}

fn expand(r: &Raw, lo: i64, hi: i64, out: &mut Vec<Event>) {
    let Some((start, all_day)) = r.start else { return };
    if r.cancelled {
        return;
    }
    let len = r.end.map(|e| e.0 - start).filter(|d| *d >= 0).unwrap_or(if all_day { 86_400_000 } else { 3_600_000 });
    let title = if r.title.is_empty() { "—".to_string() } else { r.title.clone() };
    let mut push = |s: i64| {
        if s >= lo && s < hi {
            out.push(Event { title: title.clone(), start: s, end: s + len, all_day });
        }
    };
    if r.rrule.is_empty() {
        push(start);
        return;
    }
    let rule: Vec<(&str, &str)> = r.rrule.split(';').filter_map(|p| p.split_once('=')).collect();
    let get = |k: &str| rule.iter().find(|(a, _)| *a == k).map(|(_, v)| *v);
    let step_days = match get("FREQ") {
        Some("DAILY") => 1,
        Some("WEEKLY") => 7,
        _ => {
            push(start);
            return;
        }
    } * get("INTERVAL").and_then(|v| v.parse::<i64>().ok()).unwrap_or(1).max(1);
    let until = get("UNTIL").and_then(|v| parse_time("UNTIL", v)).map(|t| t.0).unwrap_or(i64::MAX);
    let count = get("COUNT").and_then(|v| v.parse::<i64>().ok()).unwrap_or(i64::MAX);
    let by_day: Vec<Weekday> = get("BYDAY").map(|v| v.split(',').filter_map(weekday).collect()).unwrap_or_default();

    // walk day by day from the first start (in local time so DST does not shift the hour)
    let first = Local.timestamp_millis_opt(start).single().map(|d| d.naive_local());
    let Some(first) = first else { return };
    let day_ms = 86_400_000i64;
    let mut n = 0i64;
    let lo_day = ((lo - start) / day_ms - 8).max(0);
    let hi_day = (hi - start) / day_ms + 1;
    // an old daily repeat without COUNT: start near today instead of walking every day since then
    let first_d = if count == i64::MAX { lo_day } else { 0 };
    if hi_day - first_d > 20_000 {
        return;
    }
    for d in first_d..=hi_day {
        let at = first + Duration::days(d);
        let s = local_ms(at);
        let occurs = if step_days % 7 == 0 && !by_day.is_empty() {
            let week = d / 7;
            week % (step_days / 7) == 0 && by_day.contains(&at.weekday())
        } else {
            d % step_days == 0
        };
        if !occurs {
            continue;
        }
        n += 1;
        if n > count || s > until {
            break;
        }
        if d >= lo_day {
            push(s);
        }
    }
}

fn weekday(s: &str) -> Option<Weekday> {
    let s = s.trim_start_matches(|c: char| c == '-' || c == '+' || c.is_ascii_digit());
    Some(match s {
        "MO" => Weekday::Mon,
        "TU" => Weekday::Tue,
        "WE" => Weekday::Wed,
        "TH" => Weekday::Thu,
        "FR" => Weekday::Fri,
        "SA" => Weekday::Sat,
        "SU" => Weekday::Sun,
        _ => return None,
    })
}

fn local_ms(t: NaiveDateTime) -> i64 {
    Local.from_local_datetime(&t).earliest().map(|d| d.timestamp_millis()).unwrap_or(0)
}

/// (unix ms, all-day). Times with a TZID are read as local time (good enough for one's own calendar).
fn parse_time(key: &str, v: &str) -> Option<(i64, bool)> {
    let v = v.trim();
    if key.contains("VALUE=DATE") && !key.contains("DATE-TIME") || v.len() == 8 {
        let d = NaiveDate::parse_from_str(v, "%Y%m%d").ok()?;
        return Some((local_ms(d.and_hms_opt(0, 0, 0)?), true));
    }
    if let Some(z) = v.strip_suffix('Z') {
        let t = NaiveDateTime::parse_from_str(z, "%Y%m%dT%H%M%S").ok()?;
        let utc: DateTime<Utc> = Utc.from_utc_datetime(&t);
        return Some((utc.timestamp_millis(), false));
    }
    let t = NaiveDateTime::parse_from_str(v, "%Y%m%dT%H%M%S").ok()?;
    Some((local_ms(t), false))
}

fn unescape(s: &str) -> String {
    s.replace("\\n", " ").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_simple_allday_and_weekly() {
        let today = Local::now().date_naive();
        let d = |n: i64| (today + Duration::days(n)).format("%Y%m%d").to_string();
        let ics = format!(
            "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:{t}T150000\r\nDTEND:{t}T153000\r\nSUMMARY:Uchrashuv\\, jamoa\r\nEND:VEVENT\r\n\
BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:{tm}\r\nSUMMARY:Tug‘ilgan kun\r\nEND:VEVENT\r\n\
BEGIN:VEVENT\r\nDTSTART:{old}T090000\r\nDTEND:{old}T091500\r\nRRULE:FREQ=DAILY\r\nSUMMARY:Stand\r\n up\r\nEND:VEVENT\r\n\
BEGIN:VEVENT\r\nDTSTART:{old}T100000\r\nSUMMARY:Bekor\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
            t = d(0),
            tm = d(1),
            old = d(-30)
        );
        let ev = events_between(&ics, today, today + Duration::days(2));
        let titles: Vec<&str> = ev.iter().map(|e| e.title.as_str()).collect();
        assert_eq!(titles, vec!["Standup", "Uchrashuv, jamoa", "Tug‘ilgan kun", "Standup"], "{ev:?}");
        assert!(ev[2].all_day);
        assert_eq!(ev[1].end - ev[1].start, 30 * 60_000);
    }
}

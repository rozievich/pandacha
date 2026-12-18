//! Voice input: Windows' own speech recognizer (no extra download, nothing recorded to disk).
//! Other systems: not supported here (macOS has its own dictation key).

pub fn supported() -> bool {
    cfg!(windows)
}

#[cfg(windows)]
pub fn listen(lang: &str) -> Result<String, String> {
    use windows::core::HSTRING;
    use windows::Globalization::Language;
    use windows::Media::SpeechRecognition::{SpeechRecognitionResultStatus, SpeechRecognizer};
    use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

    unsafe {
        let _ = RoInitialize(RO_INIT_MULTITHREADED);
    }
    // Windows has no Uzbek recognizer; Russian is the closest that is usually installed.
    let tag = match lang {
        "en" => "en-US",
        _ => "ru-RU",
    };
    let rec = Language::CreateLanguage(&HSTRING::from(tag))
        .and_then(|l| SpeechRecognizer::Create(&l))
        .or_else(|_| SpeechRecognizer::new())
        .map_err(|e| format!("NO_RECOGNIZER: {e}"))?;
    let compiled = rec.CompileConstraintsAsync().and_then(|op| op.get()).map_err(err)?;
    if compiled.Status().map_err(err)? != SpeechRecognitionResultStatus::Success {
        return Err("SPEECH_PRIVACY".into());
    }
    let r = rec.RecognizeAsync().and_then(|op| op.get()).map_err(err)?;
    match r.Status().map_err(err)? {
        SpeechRecognitionResultStatus::Success => Ok(r.Text().map_err(err)?.to_string()),
        SpeechRecognitionResultStatus::MicrophoneUnavailable => Err("NO_MIC".into()),
        _ => Err("SPEECH_PRIVACY".into()),
    }
}

#[cfg(windows)]
fn err(e: windows::core::Error) -> String {
    // 0x80045509: "online speech recognition" is off in Windows privacy settings
    if e.code().0 as u32 == 0x8004_5509 {
        "SPEECH_PRIVACY".into()
    } else {
        e.to_string()
    }
}

#[cfg(not(windows))]
pub fn listen(_lang: &str) -> Result<String, String> {
    Err("UNSUPPORTED".into())
}

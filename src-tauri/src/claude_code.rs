//! The Claude subscription backend: one reply from the user's own `claude` CLI in print mode.
//! The prompt (and a picture, if any) goes in on stdin, never on a command line; no tools, no MCP, no saved session.

use std::ffi::OsString;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

const TIMEOUT: Duration = Duration::from_secs(120);
/// The longest wait a caller may ask for (a 20-question practice test takes a while to write).
const MAX_TIMEOUT: Duration = Duration::from_secs(600);

/// The caller's timeout in seconds, kept between the default and MAX_TIMEOUT; none or less means the default.
fn timeout_of(secs: Option<u64>) -> Duration {
    secs.map(Duration::from_secs).map_or(TIMEOUT, |t| t.clamp(TIMEOUT, MAX_TIMEOUT))
}

#[derive(Debug, PartialEq, serde::Serialize)]
pub struct Failure {
    /// Matches `AiErrorKind` in src/platform/aiError.ts.
    kind: &'static str,
    detail: String,
}

fn fail(kind: &'static str, detail: &str) -> Failure {
    let line = detail.trim().lines().next().unwrap_or("");
    Failure { kind, detail: line.chars().take(200).collect() }
}

/// A picture sent with the prompt, as `AiImage` in src/platform/aiImage.ts.
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Image {
    media_type: String,
    /// Base64.
    data: String,
}

/// What to run for `claude`: a program and the arguments that come before ours.
#[derive(Debug, PartialEq)]
struct Cli {
    program: PathBuf,
    lead: Vec<PathBuf>,
}

/// The file an npm `.cmd` shim starts, so it can be run without cmd.exe re-parsing our arguments.
fn shim_target(shim: &Path) -> Option<Cli> {
    let text = std::fs::read_to_string(shim).ok()?;
    let dir = shim.parent()?;
    // The shim's last line is `"%dp0%\node_modules\...\claude.exe" %*` (older npm: `%~dp0\...`, or a `.js` for node).
    let target = text.split('"').filter_map(|part| {
        let rel = part.strip_prefix("%dp0%").or_else(|| part.strip_prefix("%~dp0"))?;
        let path = rel.split(['\\', '/']).filter(|s| !s.is_empty()).fold(dir.to_path_buf(), |p, s| p.join(s));
        let ext = path.extension()?.to_str()?.to_ascii_lowercase();
        let wanted = matches!(ext.as_str(), "js" | "cjs" | "mjs")
            || (ext == "exe" && !path.file_stem()?.eq_ignore_ascii_case("node"));
        (wanted && path.is_file()).then_some((path, ext))
    });
    let (path, ext) = target.last()?;
    if ext == "exe" {
        return Some(Cli { program: path, lead: vec![] });
    }
    let node = dir.join("node.exe");
    Some(Cli { program: if node.is_file() { node } else { "node".into() }, lead: vec![path] })
}

/// The folders of `PATH`. An app opened from the Finder or a Linux launcher gets a short `PATH`,
/// so off Windows the usual install folders of the CLI (and of node) are searched after it.
fn search_dirs(path: Option<OsString>, home: Option<PathBuf>) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = path.map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    if !cfg!(windows) {
        if let Some(home) = home {
            dirs.extend([".local/bin", ".claude/local", ".npm-global/bin"].map(|d| home.join(d)));
        }
        dirs.extend(["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from));
    }
    dirs
}

/// The first `claude` in these folders. A shim that can't be read is run as it is.
fn find_in(dirs: impl Iterator<Item = PathBuf>) -> Option<Cli> {
    let names: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
    for dir in dirs.filter(|d| d.is_absolute()) {
        for name in names {
            let path = dir.join(name);
            if !path.is_file() {
                continue;
            }
            let shim = name.ends_with(".cmd").then(|| shim_target(&path)).flatten();
            return Some(shim.unwrap_or(Cli { program: path, lead: vec![] }));
        }
    }
    None
}

fn args(system: &str, model: Option<&str>, image: bool) -> Vec<String> {
    // --safe-mode keeps the user's CLAUDE.md, hooks, plugins and MCP servers out of the coach's reply.
    let mut a: Vec<String> = [
        "-p", "--output-format", "json", "--tools", "", "--strict-mcp-config", "--safe-mode",
        "--no-session-persistence", "--system-prompt", system,
    ]
    .map(String::from)
    .to_vec();
    // A picture can only go in as a message object, and that input format requires the matching output.
    if image {
        a[2] = "stream-json".to_string();
        a.extend(["--input-format", "stream-json", "--verbose"].map(String::from));
    }
    if let Some(m) = model.filter(|m| !m.is_empty()) {
        a.extend(["--model".to_string(), m.to_string()]);
    }
    a
}

/// What goes on stdin: the prompt as it is, or one user message holding the picture and the prompt.
fn input(prompt: String, image: Option<&Image>) -> String {
    let Some(image) = image else { return prompt };
    let message = serde_json::json!({
        "type": "user",
        "message": { "role": "user", "content": [
            { "type": "image", "source": { "type": "base64", "media_type": image.media_type, "data": image.data } },
            { "type": "text", "text": prompt },
        ] },
    });
    format!("{message}\n")
}

/// Sort the CLI's own error text into the kinds the app explains.
fn classify(message: &str) -> Failure {
    let m = message.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| m.contains(w));
    let kind = if has(&["/login", "not logged in", "authentication_error", "invalid api key", "oauth token"]) {
        "not-signed-in"
    } else if has(&["usage limit", "hit your limit", "session limit", "weekly limit", "rate limit", "rate_limit"]) {
        "usage-limit"
    } else if has(&["selected model", "model_not_found", "not_found_error"]) {
        "model-not-available"
    } else {
        "failed"
    };
    fail(kind, message)
}

/// Read the JSON result: one object, an array of messages ending in it (verbose on), or one message a line (stream-json).
fn parse_reply(stdout: &str, stderr: &str) -> Result<String, Failure> {
    let json: Option<serde_json::Value> = serde_json::from_str(stdout.trim()).ok().or_else(|| {
        let lines = stdout.lines().filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok());
        lines.filter(|m| m["type"] == "result").last()
    });
    let result = json.as_ref().and_then(|v| match v.as_array() {
        Some(list) => list.iter().rev().find(|m| m["type"] == "result"),
        None => Some(v),
    });
    let Some(result) = result.filter(|r| r["type"] == "result") else {
        let message = if stderr.trim().is_empty() { stdout } else { stderr };
        return Err(if message.trim().is_empty() { fail("failed", "no reply") } else { classify(message) });
    };
    let text = result["result"].as_str().unwrap_or("").trim();
    if result["is_error"] == true || result["subtype"] != "success" {
        let subtype = result["subtype"].as_str().unwrap_or("error");
        return Err(classify(if text.is_empty() { subtype } else { text }));
    }
    if text.is_empty() {
        return Err(fail("failed", "empty reply"));
    }
    Ok(text.to_string())
}

fn read_all(pipe: Option<impl Read + Send + 'static>) -> mpsc::Receiver<String> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(mut p) = pipe {
            let _ = p.read_to_end(&mut bytes);
        }
        let _ = tx.send(String::from_utf8_lossy(&bytes).into_owned());
    });
    rx
}

/// Run the command with `input` on stdin, killing it at the deadline. Returns (stdout, stderr).
fn run(mut command: Command, input: String, timeout: Duration) -> Result<(String, String), Failure> {
    command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = command.spawn().map_err(|e| {
        let kind = if e.kind() == std::io::ErrorKind::NotFound { "not-installed" } else { "failed" };
        fail(kind, &e.to_string())
    })?;
    let stdin = child.stdin.take();
    // On its own thread: a long prompt can fill the pipe before the CLI reads it.
    std::thread::spawn(move || {
        if let Some(mut s) = stdin {
            let _ = s.write_all(input.as_bytes());
        }
    });
    let (out, err) = (read_all(child.stdout.take()), read_all(child.stderr.take()));
    let deadline = Instant::now() + timeout;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(100)),
            other => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(match other {
                    Err(e) => fail("failed", &e.to_string()),
                    _ => fail("timeout", ""),
                });
            }
        }
    }
    // Bounded too: a grandchild could keep a pipe open after the CLI exits.
    let collect = |rx: mpsc::Receiver<String>| rx.recv_timeout(Duration::from_secs(5)).unwrap_or_default();
    Ok((collect(out), collect(err)))
}

fn complete(cli: Option<Cli>, system: &str, prompt: String, model: Option<&str>, image: Option<&Image>, timeout: Duration) -> Result<String, Failure> {
    let cli = cli.ok_or_else(|| fail("not-installed", ""))?;
    let dir = std::env::temp_dir().join("canopy-claude");
    std::fs::create_dir_all(&dir).map_err(|e| fail("failed", &e.to_string()))?;
    let mut command = Command::new(cli.program);
    command.args(cli.lead).args(args(system, model, image.is_some())).current_dir(dir);
    // An API key in the environment would be billed instead of using the subscription.
    command.env_remove("ANTHROPIC_API_KEY").env_remove("ANTHROPIC_AUTH_TOKEN");
    // An npm-installed `claude` looks up `node` on PATH, so the child needs the same folders.
    if !cfg!(windows) {
        if let Ok(path) = std::env::join_paths(search_dirs(std::env::var_os("PATH"), std::env::home_dir())) {
            command.env("PATH", path);
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: no console flash
    }
    let (stdout, stderr) = run(command, input(prompt, image), timeout)?;
    parse_reply(&stdout, &stderr)
}

#[tauri::command]
pub async fn claude_code_complete(
    system: String,
    prompt: String,
    model: Option<String>,
    image: Option<Image>,
    timeout_secs: Option<u64>,
) -> Result<String, Failure> {
    tauri::async_runtime::spawn_blocking(move || {
        let cli = find_in(search_dirs(std::env::var_os("PATH"), std::env::home_dir()).into_iter());
        complete(cli, &system, prompt, model.as_deref(), image.as_ref(), timeout_of(timeout_secs))
    })
    .await
    .map_err(|e| fail("failed", &e.to_string()))?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("canopy-test-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_wrong_path_is_not_installed() {
        let dir = scratch("none");
        assert_eq!(find_in([dir.clone()].into_iter()), None);
        assert_eq!(complete(None, "s", "p".into(), None, None, TIMEOUT).unwrap_err().kind, "not-installed");
        let gone = Cli { program: dir.join("claude.exe"), lead: vec![] };
        assert_eq!(complete(Some(gone), "s", "p".into(), None, None, TIMEOUT).unwrap_err().kind, "not-installed");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn searches_path_first_and_the_usual_folders_off_windows() {
        let first = std::env::temp_dir();
        let home = first.join("home");
        let path = std::env::join_paths([&first]).unwrap();
        let dirs = search_dirs(Some(path), Some(home.clone()));
        assert_eq!(dirs[0], first);
        assert_eq!(dirs.contains(&home.join(".local/bin")), !cfg!(windows));
    }

    #[cfg(windows)]
    #[test]
    fn an_npm_shim_resolves_to_what_it_starts() {
        let dir = scratch("shim");
        let bin = dir.join("node_modules").join("pkg");
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::write(bin.join("claude.exe"), "").unwrap();
        std::fs::write(bin.join("cli.js"), "").unwrap();
        let shim = dir.join("claude.cmd");

        std::fs::write(&shim, "@ECHO off\r\n\"%dp0%\\node_modules\\pkg\\claude.exe\"   %*\r\n").unwrap();
        assert_eq!(find_in([dir.clone()].into_iter()), Some(Cli { program: bin.join("claude.exe"), lead: vec![] }));

        std::fs::write(&shim, "IF EXIST \"%dp0%\\node.exe\" (\r\n)\r\n\"%_prog%\"  \"%dp0%\\node_modules\\pkg\\cli.js\" %*\r\n").unwrap();
        assert_eq!(find_in([dir.clone()].into_iter()), Some(Cli { program: "node".into(), lead: vec![bin.join("cli.js")] }));

        std::fs::write(&shim, "@echo something else\r\n").unwrap();
        assert_eq!(find_in([dir.clone()].into_iter()), Some(Cli { program: shim.clone(), lead: vec![] }));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn runs_print_mode_without_tools_or_bare() {
        let a = args("SYSTEM", Some("m"), false);
        let at = a.iter().position(|x| x == "--tools").unwrap();
        assert_eq!(a[at + 1], "");
        assert!(["-p", "--no-session-persistence", "--system-prompt", "--model"].iter().all(|f| a.iter().any(|x| x == f)));
        assert!(!a.iter().any(|x| x == "--bare"));
        assert!(!args("s", None, false).iter().any(|x| x == "--model"));
    }

    #[test]
    fn a_picture_goes_in_as_a_message_on_stdin() {
        let a = args("s", None, true);
        for (flag, value) in [("--input-format", "stream-json"), ("--output-format", "stream-json"), ("--tools", "")] {
            assert_eq!(a[a.iter().position(|x| x == flag).unwrap() + 1], value);
        }
        assert!(a.iter().any(|x| x == "--verbose"));
        assert!(!args("s", None, false).iter().any(|x| x == "--input-format"));

        assert_eq!(input("p".into(), None), "p");
        let image = Image { media_type: "image/png".into(), data: "QUJD".into() };
        let line = input("read it".into(), Some(&image));
        assert_eq!(line.lines().count(), 1);
        let sent: serde_json::Value = serde_json::from_str(&line).unwrap();
        assert_eq!(sent["message"]["content"][0]["source"]["data"], "QUJD");
        assert_eq!(sent["message"]["content"][0]["source"]["media_type"], "image/png");
        assert_eq!(sent["message"]["content"][1]["text"], "read it");

        let stream = "{\"type\":\"system\"}\n{\"type\":\"assistant\"}\n{\"type\":\"result\",\"subtype\":\"success\",\"is_error\":false,\"result\":\"hi\"}\n";
        assert_eq!(parse_reply(stream, "").unwrap(), "hi");
    }

    #[test]
    fn reads_the_result_and_types_the_errors() {
        let ok = r#"{"type":"result","subtype":"success","is_error":false,"result":" hi "}"#;
        assert_eq!(parse_reply(ok, "").unwrap(), "hi");
        assert_eq!(parse_reply(&format!("[{{\"type\":\"system\"}},{ok}]"), "").unwrap(), "hi");
        let err = |text: &str| {
            let json = serde_json::json!({ "type": "result", "subtype": "success", "is_error": true, "result": text });
            parse_reply(&json.to_string(), "").unwrap_err().kind
        };
        assert_eq!(err("Not logged in · Please run /login"), "not-signed-in");
        assert_eq!(err("Claude AI usage limit reached|1799999999"), "usage-limit");
        assert_eq!(err("You've hit your limit · resets 5pm"), "usage-limit");
        assert_eq!(err("There's an issue with the selected model (x)."), "model-not-available");
        assert_eq!(err("API Error: 500"), "failed");
        assert_eq!(parse_reply("", "boom").unwrap_err(), fail("failed", "boom"));
    }

    #[cfg(windows)]
    #[test]
    fn passes_stdin_through_and_stops_at_the_deadline() {
        let mut echo = Command::new("findstr");
        echo.arg("^");
        let (out, _) = run(echo, "from\r\nstdin\r\n".into(), TIMEOUT).unwrap();
        assert_eq!(out.split_whitespace().collect::<Vec<_>>(), ["from", "stdin"]);
        let mut slow = Command::new("ping");
        slow.args(["-n", "20", "127.0.0.1"]);
        assert_eq!(run(slow, String::new(), Duration::from_millis(300)).unwrap_err().kind, "timeout");
        assert_eq!(timeout_of(None), TIMEOUT);
        assert_eq!(timeout_of(Some(5)), TIMEOUT);
        assert_eq!(timeout_of(Some(240)), Duration::from_secs(240));
        assert_eq!(timeout_of(Some(99_999)), MAX_TIMEOUT);
    }
}

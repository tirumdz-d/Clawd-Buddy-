use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

const IGNORED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "dist",
    "build",
    ".next",
    "__pycache__",
    ".venv",
    "venv",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BashOutput {
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub timed_out: bool,
}

pub fn default_workspace_dir() -> String {
    if let Ok(cwd) = std::env::current_dir() {
        return cwd.display().to_string();
    }
    std::env::temp_dir().display().to_string()
}

pub fn resolve_path(cwd: &str, rel_or_abs: &str) -> PathBuf {
    let base = if cwd.trim().is_empty() {
        PathBuf::from(default_workspace_dir())
    } else {
        PathBuf::from(cwd.trim())
    };
    let sub = rel_or_abs.trim().trim_matches('"');
    if sub.is_empty() || sub == "." {
        return base;
    }
    let p = PathBuf::from(sub);
    if p.is_absolute() {
        p
    } else {
        base.join(p)
    }
}

pub fn set_cwd(current_cwd: &str, target: &str) -> Result<String, String> {
    let p = resolve_path(current_cwd, target);
    if !p.is_dir() {
        return Err(format!("Thu muc khong ton tai: {}", p.display()));
    }
    let canon = fs::canonicalize(&p).unwrap_or(p);
    // Strip Windows verbatim prefix `\\?\` for clean display
    let s = canon.display().to_string();
    Ok(s.strip_prefix(r"\\?\").unwrap_or(&s).to_string())
}

pub fn list_dir(cwd: &str, rel_path: &str) -> Result<String, String> {
    let target = resolve_path(cwd, rel_path);
    if !target.is_dir() {
        return Err(format!("Khong phai thu muc: {}", target.display()));
    }

    let entries = fs::read_dir(&target).map_err(|e| format!("Khong doc duoc thu muc: {e}"))?;
    let mut dirs: Vec<String> = Vec::new();
    let mut files: Vec<String> = Vec::new();

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if let Ok(meta) = entry.metadata() {
            if meta.is_dir() {
                dirs.push(format!("📁 {name}/"));
            } else {
                let sz = meta.len();
                let sz_str = if sz >= 1024 * 1024 {
                    format!("{:.1}MB", sz as f64 / (1024.0 * 1024.0))
                } else if sz >= 1024 {
                    format!("{:.1}KB", sz as f64 / 1024.0)
                } else {
                    format!("{sz}B")
                };
                files.push(format!("📄 {name} ({sz_str})"));
            }
        }
    }

    dirs.sort();
    files.sort();

    let mut out = Vec::new();
    out.extend(dirs);
    out.extend(files);
    if out.is_empty() {
        return Ok("(Thu muc rong)".into());
    }
    if out.len() > 80 {
        let extra = out.len() - 80;
        out.truncate(80);
        out.push(format!("... (+{extra} muc khac)"));
    }
    Ok(out.join("\n"))
}

pub fn read_file_numbered(
    cwd: &str,
    rel_path: &str,
    start_line: Option<usize>,
    max_lines: Option<usize>,
) -> Result<String, String> {
    let target = resolve_path(cwd, rel_path);
    if !target.is_file() {
        return Err(format!("Khong tim thay file: {}", target.display()));
    }
    let meta = fs::metadata(&target).map_err(|e| e.to_string())?;
    if meta.len() > 2 * 1024 * 1024 {
        return Err("File qua lon (>2MB), khong doc toan bo.".into());
    }
    let text = fs::read_to_string(&target)
        .map_err(|_| "Khong doc duoc file (co the la file nhi phan).".to_string())?;

    let start = start_line.unwrap_or(1).max(1);
    let limit = max_lines.unwrap_or(120).clamp(1, 300);

    let all_lines: Vec<&str> = text.lines().collect();
    let total = all_lines.len();
    let slice: Vec<String> = all_lines
        .iter()
        .enumerate()
        .skip(start - 1)
        .take(limit)
        .map(|(i, line)| format!("{:>4} | {}", i + 1, line))
        .collect();

    let mut result = slice.join("\n");
    if start - 1 + slice.len() < total {
        result.push_str(&format!(
            "\n... (Hien thi dong {}-{} / tong {} dong)",
            start,
            start - 1 + slice.len(),
            total
        ));
    }
    if result.len() > 14000 {
        result.truncate(14000);
        result.push_str("\n... [cat bot do dai]");
    }
    Ok(result)
}

fn grep_recursive(
    root: &Path,
    dir: &Path,
    needle_lower: &str,
    hits: &mut Vec<String>,
    max_hits: usize,
    depth: usize,
) {
    if depth > 6 || hits.len() >= max_hits {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        if hits.len() >= max_hits {
            return;
        }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if path.is_dir() {
            if IGNORED_DIRS.iter().any(|&ig| ig.eq_ignore_ascii_case(&name)) {
                continue;
            }
            grep_recursive(root, &path, needle_lower, hits, max_hits, depth + 1);
        } else if path.is_file() {
            let Ok(meta) = entry.metadata() else { continue };
            if meta.len() > 512 * 1024 {
                continue;
            }
            let Ok(content) = fs::read_to_string(&path) else { continue };
            let rel = path.strip_prefix(root).unwrap_or(&path).display().to_string();
            for (idx, line) in content.lines().enumerate() {
                if line.to_lowercase().contains(needle_lower) {
                    let trimmed: String = line.trim().chars().take(120).collect();
                    hits.push(format!("{rel}:{}: {trimmed}", idx + 1));
                    if hits.len() >= max_hits {
                        return;
                    }
                }
            }
        }
    }
}

pub fn grep_files(cwd: &str, pattern: &str, rel_path: &str) -> Result<String, String> {
    let needle = pattern.trim();
    if needle.is_empty() {
        return Err("Can nhap tu khoa de tim kiem.".into());
    }
    let root = resolve_path(cwd, rel_path);
    if !root.exists() {
        return Err(format!("Khong tim thay: {}", root.display()));
    }
    let mut hits = Vec::new();
    let needle_lower = needle.to_lowercase();

    if root.is_file() {
        let content = fs::read_to_string(&root).map_err(|e| e.to_string())?;
        for (idx, line) in content.lines().enumerate() {
            if line.to_lowercase().contains(&needle_lower) {
                hits.push(format!("{}: {}", idx + 1, line.trim()));
                if hits.len() >= 40 {
                    break;
                }
            }
        }
    } else {
        grep_recursive(&root, &root, &needle_lower, &mut hits, 40, 0);
    }

    if hits.is_empty() {
        Ok(format!("Khong tim thay ket qua nao cho \"{needle}\"."))
    } else {
        Ok(hits.join("\n"))
    }
}

pub fn edit_file_exact(
    cwd: &str,
    rel_path: &str,
    old_str: &str,
    new_str: &str,
) -> Result<String, String> {
    let target = resolve_path(cwd, rel_path);
    let content = fs::read_to_string(&target)
        .map_err(|e| format!("Khong mo duoc file {}: {e}", target.display()))?;

    let matches = content.matches(old_str).count();
    if matches == 0 {
        return Err("Khong tim thay doan old_str khop trong file.".into());
    }
    if matches > 1 {
        return Err(format!("Co {matches} vi tri khop old_str. Hay cung cap doan ngu canh cu the hon."));
    }

    let updated = content.replacen(old_str, new_str, 1);
    fs::write(&target, updated).map_err(|e| format!("Loi ghi file: {e}"))?;
    Ok(format!("Da sua thanh cong: {}", target.display()))
}

pub fn write_file_full(cwd: &str, rel_path: &str, content: &str) -> Result<String, String> {
    let target = resolve_path(cwd, rel_path);
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Khong tao duoc thu muc cha: {e}"))?;
    }
    fs::write(&target, content).map_err(|e| format!("Loi ghi file: {e}"))?;
    Ok(format!("Da luu file ({} bytes): {}", content.len(), target.display()))
}

pub fn run_bash_command(cwd: &str, command: &str) -> Result<BashOutput, String> {
    let cmd_str = command.trim();
    if cmd_str.is_empty() {
        return Err("Lenh trong.".into());
    }
    let workdir = resolve_path(cwd, "");

    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-NonInteractive", "-Command", cmd_str]);
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        c.creation_flags(CREATE_NO_WINDOW);
        c
    };

    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
        let mut c = Command::new("sh");
        c.args(["-c", cmd_str]);
        c
    };

    cmd.current_dir(&workdir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| format!("Khong chay duoc lenh: {e}"))?;
    let (tx, rx) = mpsc::channel();

    // Wait with 15-second hard timeout
    let deadline = Instant::now() + Duration::from_secs(15);
    let timed_out = loop {
        match child.try_wait() {
            Ok(Some(_)) => break false,
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    break true;
                }
                thread::sleep(Duration::from_millis(40));
            }
            Err(_) => break false,
        }
    };

    let output = child.wait_with_output().map_err(|e| e.to_string())?;
    let _ = tx.send(());
    let _ = rx.try_recv();

    let mut stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let mut stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if stdout.len() > 8000 {
        stdout.truncate(8000);
        stdout.push_str("\n... [cat bot stdout]");
    }
    if stderr.len() > 4000 {
        stderr.truncate(4000);
        stderr.push_str("\n... [cat bot stderr]");
    }

    Ok(BashOutput {
        exit_code: output.status.code().unwrap_or(-1),
        stdout,
        stderr,
        timed_out,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_edits_and_greps_temp_file() {
        let tmp = std::env::temp_dir().join("clawd_ws_test_v14");
        let _ = fs::create_dir_all(&tmp);
        let cwd = tmp.display().to_string();

        write_file_full(&cwd, "hello.txt", "line1\nhello clawd\nline3\n").unwrap();
        let read_out = read_file_numbered(&cwd, "hello.txt", Some(1), Some(10)).unwrap();
        assert!(read_out.contains("hello clawd"));

        edit_file_exact(&cwd, "hello.txt", "hello clawd", "hello claude code").unwrap();
        let grep_out = grep_files(&cwd, "claude code", "").unwrap();
        assert!(grep_out.contains("hello.txt:2"));

        let _ = fs::remove_dir_all(&tmp);
    }
}

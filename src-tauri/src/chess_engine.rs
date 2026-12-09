use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChessLine {
    pub rank: u32,
    pub best_move: String,
    pub from_sq: String,
    pub to_sq: String,
    pub score_cp: Option<i32>,
    pub mate_in: Option<i32>,
    pub score_display: String,
    pub depth: u32,
    pub pv: Vec<String>,
    pub style_tag: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChessAnalysisResult {
    pub fen: String,
    pub side_to_move: String,
    pub engine_path: String,
    pub best_move: String,
    pub lines: Vec<ChessLine>,
}

pub fn validate_fen(fen: &str) -> Result<String, String> {
    let trimmed = fen.trim();
    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    if parts.len() < 2 {
        return Err("FEN khong hop le (thieu luot di w/b).".into());
    }
    let rows: Vec<&str> = parts[0].split('/').collect();
    if rows.len() != 8 {
        return Err("FEN phai co dung 8 hang cach nhau bang dau '/'.".into());
    }
    for row in rows {
        let mut count = 0u32;
        for ch in row.chars() {
            if let Some(d) = ch.to_digit(10) {
                count += d;
            } else if "pnbrqkPNBRQK".contains(ch) {
                count += 1;
            } else {
                return Err(format!("Ky tu la '{ch}' trong chuoi FEN."));
            }
        }
        if count != 8 {
            return Err("Moi hang trong FEN phai co tong dung 8 o.".into());
        }
    }
    if parts[1] != "w" && parts[1] != "b" {
        return Err("Luot di trong FEN phai la 'w' (Trang) hoac 'b' (Den).".into());
    }
    Ok(trimmed.to_string())
}

pub fn detect_stockfish_binary(custom_path: &str) -> Option<PathBuf> {
    let trimmed = custom_path.trim().trim_matches('"');
    if !trimmed.is_empty() {
        let p = PathBuf::from(trimmed);
        if p.is_file() {
            return Some(p);
        }
    }

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("stockfish.exe"));
            candidates.push(dir.join("stockfish").join("stockfish.exe"));
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("stockfish.exe"));
        candidates.push(cwd.join("stockfish").join("stockfish.exe"));
    }

    for c in candidates {
        if c.is_file() {
            return Some(c);
        }
    }

    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let p = dir.join("stockfish.exe");
            if p.is_file() {
                return Some(p);
            }
            let p_unix = dir.join("stockfish");
            if p_unix.is_file() {
                return Some(p_unix);
            }
        }
    }
    None
}

pub fn parse_uci_info_line(line: &str) -> Option<ChessLine> {
    if !line.starts_with("info ") || !line.contains(" pv ") {
        return None;
    }
    let tokens: Vec<&str> = line.split_whitespace().collect();
    let mut depth: u32 = 0;
    let mut multipv: u32 = 1;
    let mut score_cp: Option<i32> = None;
    let mut mate_in: Option<i32> = None;
    let mut pv: Vec<String> = Vec::new();

    let mut i = 1;
    while i < tokens.len() {
        match tokens[i] {
            "depth" if i + 1 < tokens.len() => {
                depth = tokens[i + 1].parse().unwrap_or(0);
                i += 2;
            }
            "multipv" if i + 1 < tokens.len() => {
                multipv = tokens[i + 1].parse().unwrap_or(1);
                i += 2;
            }
            "score" if i + 2 < tokens.len() => {
                match tokens[i + 1] {
                    "cp" => score_cp = tokens[i + 2].parse().ok(),
                    "mate" => mate_in = tokens[i + 2].parse().ok(),
                    _ => {}
                }
                i += 3;
            }
            "pv" => {
                pv = tokens[i + 1..].iter().map(|s| (*s).to_string()).collect();
                break;
            }
            _ => i += 1,
        }
    }

    let first_move = pv.first()?.clone();
    if first_move.len() < 4 {
        return None;
    }

    let score_display = if let Some(m) = mate_in {
        if m > 0 { format!("Mate +{m}") } else { format!("Mate {m}") }
    } else if let Some(cp) = score_cp {
        format!("{:+.2}", (cp as f32) / 100.0)
    } else {
        "0.00".into()
    };

    Some(ChessLine {
        rank: multipv,
        from_sq: first_move[0..2].to_string(),
        to_sq: first_move[2..4].to_string(),
        best_move: first_move,
        score_cp,
        mate_in,
        score_display,
        depth,
        pv: pv.into_iter().take(6).collect(),
        style_tag: String::new(),
    })
}

fn tag_line_styles(lines: &mut [ChessLine]) {
    if lines.is_empty() {
        return;
    }
    let top_cp = lines[0].score_cp;
    for (idx, line) in lines.iter_mut().enumerate() {
        if idx == 0 {
            line.style_tag = if line.mate_in.is_some() {
                "Chieu het".into()
            } else {
                "Toi uu".into()
            };
        } else if let (Some(best), Some(cur)) = (top_cp, line.score_cp) {
            let diff = (best - cur).abs();
            if diff <= 30 {
                line.style_tag = "An toan / Chac chan".into();
            } else if diff <= 80 {
                line.style_tag = "Kha on".into();
            } else {
                line.style_tag = "Rui ro hon".into();
            }
        } else {
            line.style_tag = format!("Nhanh #{}", idx + 1);
        }
    }
}

pub fn analyze_fen_with_stockfish(
    fen: &str,
    stockfish_path: &str,
    depth: u32,
    multi_pv: u32,
) -> Result<ChessAnalysisResult, String> {
    let valid_fen = validate_fen(fen)?;
    let side_to_move = if valid_fen.split_whitespace().nth(1) == Some("b") {
        "Black".to_string()
    } else {
        "White".to_string()
    };

    let engine = detect_stockfish_binary(stockfish_path).ok_or_else(|| {
        "Khong tim thay stockfish.exe! Hay tai Stockfish (AVX2), dat canh app hoac dan duong dan chinh xac.".to_string()
    })?;

    let depth = depth.clamp(8, 18);
    let multi_pv = multi_pv.clamp(1, 3);

    let mut cmd = Command::new(&engine);
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Khong chay duoc Stockfish ({}): {e}", Path::new(&engine).display()))?;

    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "Khong mo duoc stdin cua Stockfish.".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Khong mo duoc stdout cua Stockfish.".to_string())?;

    // Cap movetime to 4500ms + depth so Stockfish NEVER freezes on complex positions
    let commands = format!(
        "uci\nsetoption name Threads value 2\nsetoption name Hash value 32\nsetoption name MultiPV value {multi_pv}\nisready\nposition fen {valid_fen}\ngo depth {depth} movetime 4500\n"
    );
    stdin
        .write_all(commands.as_bytes())
        .and_then(|_| stdin.flush())
        .map_err(|e| {
            let _ = child.kill();
            let _ = child.wait();
            format!("Loi gui lenh UCI toi Stockfish: {e}")
        })?;

    // Read stdout on a helper thread with a hard 8-second deadline so UI can NEVER hang
    let (tx, rx) = mpsc::channel::<String>();
    thread::spawn(move || {
        let reader = BufReader::new(stdout);
        for line_res in reader.lines() {
            match line_res {
                Ok(line) => {
                    let is_done = line.starts_with("bestmove ");
                    if tx.send(line).is_err() || is_done {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
    });

    let deadline = Instant::now() + Duration::from_secs(8);
    let mut best_lines: BTreeMap<u32, ChessLine> = BTreeMap::new();
    let mut best_move = String::new();

    while Instant::now() < deadline {
        let remaining = deadline.saturating_duration_since(Instant::now());
        match rx.recv_timeout(remaining.min(Duration::from_millis(250))) {
            Ok(line) => {
                if let Some(parsed) = parse_uci_info_line(&line) {
                    let replace = match best_lines.get(&parsed.rank) {
                        Some(prev) => parsed.depth >= prev.depth,
                        None => true,
                    };
                    if replace {
                        best_lines.insert(parsed.rank, parsed);
                    }
                } else if line.starts_with("bestmove ") {
                    if let Some(mv) = line.split_whitespace().nth(1) {
                        best_move = mv.to_string();
                    }
                    break;
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => continue,
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }

    // Always clean up the engine process immediately
    let _ = stdin.write_all(b"stop\nquit\n");
    let _ = stdin.flush();
    drop(stdin);
    let _ = child.kill();
    let _ = child.wait();

    let mut lines: Vec<ChessLine> = best_lines.into_values().collect();
    tag_line_styles(&mut lines);
    if best_move.is_empty() {
        best_move = lines.first().map(|l| l.best_move.clone()).unwrap_or_default();
    }

    if lines.is_empty() {
        return Err("Stockfish het thoi gian hoac khong co nuoc di hop le cho the co nay.".into());
    }

    Ok(ChessAnalysisResult {
        fen: valid_fen,
        side_to_move,
        engine_path: engine.display().to_string(),
        best_move,
        lines,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_standard_caro_kann_fen() {
        let fen = "rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";
        assert!(validate_fen(fen).is_ok());
        assert!(validate_fen("invalid_fen").is_err());
    }

    #[test]
    fn parses_multipv_uci_info_correctly() {
        let sample = "info depth 16 seldepth 22 multipv 2 score cp 35 nodes 120000 pv d2d4 d7d5 b1c3 g8f6";
        let parsed = parse_uci_info_line(sample).expect("should parse UCI info");
        assert_eq!(parsed.rank, 2);
        assert_eq!(parsed.best_move, "d2d4");
        assert_eq!(parsed.score_cp, Some(35));
    }
}

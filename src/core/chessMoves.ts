export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

interface BoardState {
  // 8x8: row 0 = rank 8 (top), row 7 = rank 1 (bottom); col 0 = file 'a', col 7 = file 'h'
  grid: (string | null)[][];
  turn: "w" | "b";
  castling: string;
  ep: string;
  halfmove: number;
  fullmove: number;
}

export function looksLikeFen(input: string): boolean {
  const parts = input.trim().split(/\s+/);
  if (parts.length < 2) return false;
  if (parts[0].split("/").length !== 8) return false;
  return parts[1] === "w" || parts[1] === "b";
}

function parseFen(fen: string): BoardState {
  const parts = fen.trim().split(/\s+/);
  const rows = parts[0].split("/");
  if (rows.length !== 8) throw new Error("FEN phai co dung 8 hang.");
  const grid: (string | null)[][] = [];
  for (const r of rows) {
    const row: (string | null)[] = [];
    for (const ch of r) {
      if (ch >= "1" && ch <= "8") {
        for (let i = 0; i < Number(ch); i++) row.push(null);
      } else {
        row.push(ch);
      }
    }
    if (row.length !== 8) throw new Error("Moi hang FEN phai co 8 o.");
    grid.push(row);
  }
  return {
    grid,
    turn: parts[1] === "b" ? "b" : "w",
    castling: parts[2] || "-",
    ep: parts[3] || "-",
    halfmove: Number(parts[4] || 0),
    fullmove: Number(parts[5] || 1),
  };
}

function serializeFen(st: BoardState): string {
  const rows = st.grid.map((row) => {
    let out = "";
    let empty = 0;
    for (const cell of row) {
      if (!cell) {
        empty++;
      } else {
        if (empty > 0) {
          out += String(empty);
          empty = 0;
        }
        out += cell;
      }
    }
    if (empty > 0) out += String(empty);
    return out;
  });
  return `${rows.join("/")} ${st.turn} ${st.castling || "-"} ${st.ep || "-"} ${st.halfmove} ${st.fullmove}`;
}

function isWhitePiece(p: string | null): boolean {
  return p !== null && p >= "A" && p <= "Z";
}

function isOwn(p: string | null, turn: "w" | "b"): boolean {
  if (!p) return false;
  return turn === "w" ? isWhitePiece(p) : !isWhitePiece(p);
}

function sqToCoords(sq: string): [number, number] | null {
  if (sq.length < 2) return null;
  const col = sq.charCodeAt(0) - 97;
  const rank = Number(sq[1]);
  if (col < 0 || col > 7 || rank < 1 || rank > 8) return null;
  return [8 - rank, col];
}

function coordsToSq(r: number, c: number): string {
  return String.fromCharCode(97 + c) + String(8 - r);
}

function pathClear(grid: (string | null)[][], r1: number, c1: number, r2: number, c2: number): boolean {
  const dr = Math.sign(r2 - r1);
  const dc = Math.sign(c2 - c1);
  let r = r1 + dr;
  let c = c1 + dc;
  while (r !== r2 || c !== c2) {
    if (grid[r][c] !== null) return false;
    r += dr;
    c += dc;
  }
  return true;
}

function canPieceReach(
  grid: (string | null)[][],
  pieceType: string,
  turn: "w" | "b",
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  isCapture: boolean,
  epSq: string
): boolean {
  const dr = r2 - r1;
  const dc = c2 - c1;
  const adr = Math.abs(dr);
  const adc = Math.abs(dc);

  switch (pieceType) {
    case "P": {
      const dir = turn === "w" ? -1 : 1;
      const startRow = turn === "w" ? 6 : 1;
      if (isCapture) {
        if (dr === dir && adc === 1) {
          const target = grid[r2][c2];
          if (target !== null && !isOwn(target, turn)) return true;
          if (coordsToSq(r2, c2) === epSq) return true;
        }
        return false;
      } else {
        if (dc !== 0) return false;
        if (dr === dir && grid[r2][c2] === null) return true;
        if (r1 === startRow && dr === 2 * dir && grid[r1 + dir][c1] === null && grid[r2][c2] === null) {
          return true;
        }
        return false;
      }
    }
    case "N":
      return (adr === 2 && adc === 1) || (adr === 1 && adc === 2);
    case "B":
      return adr === adc && adr > 0 && pathClear(grid, r1, c1, r2, c2);
    case "R":
      return (dr === 0 || dc === 0) && (adr + adc > 0) && pathClear(grid, r1, c1, r2, c2);
    case "Q":
      return (adr === adc || dr === 0 || dc === 0) && (adr + adc > 0) && pathClear(grid, r1, c1, r2, c2);
    case "K":
      return adr <= 1 && adc <= 1 && (adr + adc > 0);
    default:
      return false;
  }
}

function isSquareAttacked(grid: (string | null)[][], tr: number, tc: number, byColor: "w" | "b"): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (!isOwn(p, byColor)) continue;
      const t = p!.toUpperCase();
      if (t === "P") {
        const dir = byColor === "w" ? -1 : 1;
        if (tr - r === dir && Math.abs(tc - c) === 1) return true;
      } else if (canPieceReach(grid, t, byColor, r, c, tr, tc, true, "-")) {
        return true;
      }
    }
  }
  return false;
}

function leavesKingInCheck(st: BoardState, r1: number, c1: number, r2: number, c2: number, epCaptureRow?: number): boolean {
  const copy = st.grid.map((row) => row.slice());
  copy[r2][c2] = copy[r1][c1];
  copy[r1][c1] = null;
  if (epCaptureRow !== undefined) copy[epCaptureRow][c2] = null;

  const kingChar = st.turn === "w" ? "K" : "k";
  let kr = -1;
  let kc = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (copy[r][c] === kingChar) {
        kr = r;
        kc = c;
      }
    }
  }
  if (kr === -1) return false;
  return isSquareAttacked(copy, kr, kc, st.turn === "w" ? "b" : "w");
}

function stripCastlingRights(castling: string, remove: string[]): string {
  let out = castling;
  for (const ch of remove) out = out.replace(ch, "");
  return out || "-";
}

function applyMoveCoords(
  st: BoardState,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  promo?: string
): void {
  const piece = st.grid[r1][c1];
  if (!piece) throw new Error("Khong co quan co tai o xuat phat.");
  const type = piece.toUpperCase();
  const target = st.grid[r2][c2];

  let epCaptured = false;
  if (type === "P" && c1 !== c2 && target === null) {
    // En passant capture
    st.grid[r1][c2] = null;
    epCaptured = true;
  }

  st.grid[r2][c2] = promo
    ? st.turn === "w"
      ? promo.toUpperCase()
      : promo.toLowerCase()
    : piece;
  st.grid[r1][c1] = null;

  // Castling rook movement when UCI move e1g1/e1c1/e8g8/e8c8
  if (type === "K" && Math.abs(c2 - c1) === 2) {
    if (c2 === 6) {
      st.grid[r1][5] = st.grid[r1][7];
      st.grid[r1][7] = null;
    } else if (c2 === 2) {
      st.grid[r1][3] = st.grid[r1][0];
      st.grid[r1][0] = null;
    }
  }

  // Update castling rights
  if (type === "K") {
    st.castling = stripCastlingRights(st.castling, st.turn === "w" ? ["K", "Q"] : ["k", "q"]);
  }
  if ((r1 === 7 && c1 === 0) || (r2 === 7 && c2 === 0)) st.castling = stripCastlingRights(st.castling, ["Q"]);
  if ((r1 === 7 && c1 === 7) || (r2 === 7 && c2 === 7)) st.castling = stripCastlingRights(st.castling, ["K"]);
  if ((r1 === 0 && c1 === 0) || (r2 === 0 && c2 === 0)) st.castling = stripCastlingRights(st.castling, ["q"]);
  if ((r1 === 0 && c1 === 7) || (r2 === 0 && c2 === 7)) st.castling = stripCastlingRights(st.castling, ["k"]);

  // Update en passant square
  if (type === "P" && Math.abs(r2 - r1) === 2) {
    st.ep = coordsToSq((r1 + r2) / 2, c1);
  } else {
    st.ep = "-";
  }

  st.halfmove = type === "P" || target !== null || epCaptured ? 0 : st.halfmove + 1;
  if (st.turn === "b") st.fullmove++;
  st.turn = st.turn === "w" ? "b" : "w";
}

export function applySingleMove(fen: string, rawMove: string): string {
  const st = parseFen(fen);
  // Normalize figurines (♘♗♖♕♔ -> N B R Q K) & strip check/annotation marks
  let token = rawMove
    .trim()
    .replace(/[+#!?]+$/g, "")
    .replace(/♘|♞/g, "N")
    .replace(/♗|♝/g, "B")
    .replace(/♖|♜/g, "R")
    .replace(/♕|♛/g, "Q")
    .replace(/♔|♚/g, "K");

  if (!token) return fen;

  // Castling
  if (token === "O-O" || token === "0-0") {
    const row = st.turn === "w" ? 7 : 0;
    applyMoveCoords(st, row, 4, row, 6);
    return serializeFen(st);
  }
  if (token === "O-O-O" || token === "0-0-0") {
    const row = st.turn === "w" ? 7 : 0;
    applyMoveCoords(st, row, 4, row, 2);
    return serializeFen(st);
  }

  // UCI format: e2e4, g1f3, e7e8q
  const uciMatch = token.match(/^([a-h][1-8])([a-h][1-8])([qrbnQRBN])?$/);
  if (uciMatch) {
    const from = sqToCoords(uciMatch[1])!;
    const to = sqToCoords(uciMatch[2])!;
    applyMoveCoords(st, from[0], from[1], to[0], to[1], uciMatch[3]);
    return serializeFen(st);
  }

  // Standard Algebraic Notation (SAN): e.g. d4, Bf4, Nd7, exd5, Nbd7, R1e2, e8=Q
  let promo: string | undefined;
  const promoMatch = token.match(/=([QRBNqrbn])$/);
  if (promoMatch) {
    promo = promoMatch[1];
    token = token.slice(0, -2);
  }

  const destMatch = token.match(/([a-h][1-8])$/);
  if (!destMatch) throw new Error(`Khong hieu nuoc di "${rawMove}".`);
  const [r2, c2] = sqToCoords(destMatch[1])!;
  let prefix = token.slice(0, -2);
  const isCapture = prefix.includes("x") || st.grid[r2][c2] !== null;
  prefix = prefix.replace("x", "");

  let pieceType = "P";
  if (prefix.length > 0 && "NBRQK".includes(prefix[0])) {
    pieceType = prefix[0];
    prefix = prefix.slice(1);
  }

  let disambFile: number | null = null;
  let disambRank: number | null = null;
  for (const ch of prefix) {
    if (ch >= "a" && ch <= "h") disambFile = ch.charCodeAt(0) - 97;
    else if (ch >= "1" && ch <= "8") disambRank = 8 - Number(ch);
  }

  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = st.grid[r][c];
      if (!isOwn(p, st.turn) || p!.toUpperCase() !== pieceType) continue;
      if (disambFile !== null && c !== disambFile) continue;
      if (disambRank !== null && r !== disambRank) continue;
      if (!canPieceReach(st.grid, pieceType, st.turn, r, c, r2, c2, isCapture, st.ep)) continue;

      const epRow = pieceType === "P" && c !== c2 && st.grid[r2][c2] === null ? r : undefined;
      if (!leavesKingInCheck(st, r, c, r2, c2, epRow)) {
        candidates.push([r, c]);
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error(`Nuoc di "${rawMove}" khong hop le trong the co hien tai.`);
  }
  const [r1, c1] = candidates[0];
  applyMoveCoords(st, r1, c1, r2, c2, promo);
  return serializeFen(st);
}

/**
 * Parses either a raw FEN string OR a PGN / move list (e.g. "1. d4 d5 2. Bf4 f6 3. c3 Nd7 4. Nf3 Bg4 5. Nh4 b6")
 * and returns the resulting FEN + move count.
 */
export function resolveChessInputToFen(rawInput: string): { fen: string; movesApplied: number; source: "fen" | "pgn" } {
  const trimmed = rawInput.trim();
  if (!trimmed) return { fen: START_FEN, movesApplied: 0, source: "fen" };

  // Extract optional [FEN "..."] PGN header
  let startFen = START_FEN;
  const fenHeader = trimmed.match(/\[FEN\s+"([^"]+)"\]/i);
  if (fenHeader) startFen = fenHeader[1].trim();

  // Direct FEN string
  if (!fenHeader && looksLikeFen(trimmed)) {
    return { fen: serializeFen(parseFen(trimmed)), movesApplied: 0, source: "fen" };
  }

  // Strip PGN headers [...], comments {...}, variations (...), move numbers "1." / "1..."
  const cleaned = trimmed
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\d+\.+/g, " ")
    .replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, " ");

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  if (tokens.length === 0) {
    return { fen: startFen, movesApplied: 0, source: "fen" };
  }

  let currentFen = startFen;
  let count = 0;
  for (const tok of tokens) {
    currentFen = applySingleMove(currentFen, tok);
    count++;
  }
  return { fen: currentFen, movesApplied: count, source: "pgn" };
}

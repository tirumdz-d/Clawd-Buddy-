<div align="center">

# 🦀 Clawd — Desktop Pet 
## Language Notice |  Although this README is provided in both English and Vietnamese, the application itself (UI labels, speech bubbles, terminal messages, and AI prompts) is currently available in **Vietnamese only**.

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=flat-square&logo=windows)](https://github.com/)
[![Tauri](https://img.shields.io/badge/Tauri-2.0-FFC131?style=flat-square&logo=tauri&logoColor=black)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-Native%20Backend-DEA584?style=flat-square&logo=rust&logoColor=black)](https://www.rust-lang.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Canvas%202D-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Version](https://img.shields.io/badge/Version-v1.4.2-D97657?style=flat-square)](#)

[🇬🇧 English](#-english) • [🇻🇳 Tiếng Việt](#-tiếng-việt)

</div>

---

<a id="-english"></a>
## 🇬🇧 English

### ✨ Overview
**Clawd** is a lightweight, native Windows desktop pet built with **Tauri 2 (Rust + TypeScript)**. Designed to feel genuinely alive on your desktop without getting in the way of your workflow, Clawd sits on a true transparent, non-focus-stealing overlay, reacts to your music and open apps, plays mini-games, and doubles as a compact developer & study companion.

### 🚀 Key Features

- **🪟 Native Non-Blocking Desktop Overlay**
  - Fully transparent, borderless, always-on-top window (`WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW`) that never steals focus from games, browsers, or IDEs.
  - Dynamic hitbox click-through + quick **Click-Through Lock** in the System Tray.
  - Detects visible window top edges (`DWMWA_EXTENDED_FRAME_BOUNDS`) so Clawd can land, walk, and drop off application windows.
  - All floating panels (**Clawd Code**, **Chess Study**, **Tools**, **Settings**) are draggable, collapsible (`_`), and remember their positions.

- **🎨 122 Crisp Pixel-Art Frames & Wardrobe**
  - Nearest-neighbor scaled RGBA PNG sprite sheets (`clawd_sheet.png` + 23-frame `clawd_coding_sheet.png`) with zero anti-aliasing blur.
  - **7 Pixel Accessories:** Gold Crown, Sunglasses, Wizard Hat, Pink Bow, Straw Hat, Cyber Headphones, and Chess Grandmaster Crown.

- **🎵 Real-Time Windows Music Reactivity (WASAPI)**
  - Reads system audio peaks directly via **Windows Core Audio (`IAudioMeterInformation`)** — works with Spotify, YouTube Music, SoundCloud, Discord, and browsers even when minimized.
  - Automatically switches between **DJ Turntable, Electric Guitar, Bass-Drop Headbang, Chill Sway, Sing, and Dance** with beat-synced squash-and-stretch.

- **⚡ 2D Physics, Toys & Playful Interactions**
  - **Drag & Throw** with velocity history, gravity, bouncing, spin, and impact reactions.
  - **Play Tools:** Hammer (`BONK!`), Whip, Squish, Tickle, Petting, Poke, Flip, Flick, and Shake.
  - **Desktop Toys:** Red Laser Pointer chase (`Esc` to exit) and a Bouncy Pixel Ball Clawd kicks around.
  - **Autonomous Life:** 7 internal emotion stats, 5 personality presets (`Playful`, `Shy`, `Chaotic`, `Sleepy`, `Grumpy`), auto-laptop coding when using VS Code / IDEs, late-night nightcap, snacks (Cookie, Ramen, Boba, Coffee, Popcorn), 8-bit Web Audio SFX, and **Sleep Mode** with persistent wake-up timers.

- **💻 Clawd Code Terminal (Claude Code-style CLI)**
  - Double-click Clawd to open a retro CLI terminal with command history (`↑`/`↓`).
  - **Local Workspace Tools (Native Rust):** `/cwd`, `/ls`, `/read`, `/grep`, and `! <PowerShell>` (15s timeout).
  - **Optional 3rd-Party AI Support:** Works with any OpenAI-compatible `/v1/chat/completions` API (**UnoRouter, OpenRouter, OpenAI, DeepSeek, Ollama Local**). AI edits and shell commands require explicit **`Allow Once` / `Deny`** confirmation.
  - **Screen-to-Text Windows OCR (`/ocr`, `/see`):** Automatically extracts screen text with `[x%, y%]` coordinates, window layout, and dark/light zones via built-in **Windows WinRT OCR**, allowing even text-only AI models to understand your screen and draw arrows.

- **🖍️ On-Screen Annotation Layer**
  - Draw **Arrows, Boxes, Circles, and Freehand Pen** directly over your desktop (`Ctrl+Z` undo, `Esc` done).
  - Drawings stay pinned on screen and become 100% click-through once you finish.

- **♟️ Chess Study (Stockfish UCI)** *(for study & post-game analysis)*
  - Connects to local `stockfish.exe` via UCI (`MultiPV = 3`, capped movetime + 8s hard timeout).
  - Accepts **FEN** or **PGN / move lists** (e.g. `1. d4 d5 2. Bf4 f6`), includes a live mini 8×8 board preview, one-time 8×8 screen board calibration for exact arrows, and optional AI move explanation.

- **🎮 Mini-Games & Desktop Utilities**
  - **4 Mini-Games (`Esc` to exit):** Flappy Clawd, Clawd Basketball, Catch the Cursor, Coin Catcher.
  - **Tools Panel:** Digital Clock, Stopwatch, Pomodoro Focus Timer, Quick Notes, Mini Calculator, and Drag-and-Drop File Shelf.

### 📦 Download & Run (Prebuilt `.exe`)
1. Go to the **[Releases](../../releases)** page and download `clawd-desktop-pet.exe` (portable) or the NSIS/MSI installer.
2. *(Optional for Chess Study)* Download Stockfish (Windows **AVX2**) from [stockfishchess.org](https://stockfishchess.org/download/), rename it to `stockfish.exe`, and place it next to `clawd-desktop-pet.exe` (or set its path in Chess Study).
3. Run `clawd-desktop-pet.exe`. Right-click Clawd or check the System Tray to explore all features.

### 🛠️ Build from Source (Windows 10/11)
**Prerequisites:**
- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://rustup.rs/) using the **MSVC** toolchain (`stable-x86_64-pc-windows-msvc`)
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (*Desktop development with C++*)

# Ensure MSVC toolchain is active
rustup toolchain install stable-x86_64-pc-windows-msvc
rustup default stable-x86_64-pc-windows-msvc

# Run in development mode
npm install
npm run tauri dev

# Run Rust unit tests & build Windows .exe / .msi
cd src-tauri && cargo test && cd ..
npm run tauri build
(Or simply double-click run-dev.bat / build-windows.bat.)⌨️ Quick Controls & CLI CommandsActionShortcut / CommandOpen Context MenuRight-click ClawdOpen Clawd Code TerminalDouble-click ClawdDrag / Throw / PetLeft-click drag / gentle hover rub (Hand mode)Exit Mini-Game / Laser / DrawEscTerminal Commands/help, /cwd, /ls, /read, /grep, ! <cmd>, /ocr, /see, /chess, /draw, /music, /dj, /guitar, /laser, /ball, /hat, /bonk, /eat📁 Project StructurePlaintextclawd-pet/
├── src/
│   ├── main.ts                 # App loop (Adaptive FPS), input & dirty-checked hitbox sync
│   ├── styles.css              # Retro pixel-art UI styles
│   ├── assets/sprites/         # Crisp RGBA PNG sprite sheets (Clawd, Coding GIF, Hats, Tools)
│   └── core/                   # Animation FSM, Physics, Audio Synth, Clawd Code CLI, Chess, Toys
└── src-tauri/
    └── src/
        ├── lib.rs              # Tauri commands & background click-through thread
        ├── desktop_window.rs   # Win32 overlay focus policy, DWM window bounds, app detection
        ├── audio_meter.rs      # Windows WASAPI Core Audio peak/beat watcher
        ├── screen_capture.rs   # GDI capture + Windows WinRT OCR Screen-to-Text
        ├── workspace_tools.rs  # Native Read / List / Grep / Edit / Write / PowerShell
        ├── chess_engine.rs     # Stockfish UCI wrapper with hard timeout
        └── ai_client.rs        # OpenAI-compatible HTTP client

# 🇻🇳 Tiếng Việt
✨ Giới thiệu
Clawd là ứng dụng thú cưng ảo pixel art dành cho Windows 10/11, được xây dựng bằng Tauri 2 (Rust + TypeScript). Clawd sống trực tiếp trên nền Desktop trong suốt mà không chắn chuột hay cướp focus khi bạn làm việc, biết tự nhảy theo nhạc đang phát trên máy, tự mở laptop code cùng bạn, chơi mini-game và tích hợp sẵn terminal kiểu Claude Code cùng bộ phân tích cờ vua Stockfish.

🚀 Tính năng nổi bật
🪟 Desktop Overlay xuyên chuột & không cướp cửa sổ chính

Nền trong suốt hoàn toàn, không viền, luôn nổi trên cùng (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW), không bao giờ làm mất focus khỏi VS Code, trình duyệt hay game.

Tự động xuyên chuột 100% ngoài vùng thân Clawd và các bảng đang mở; có sẵn nút Khóa xuyên chuột (Click-Through Lock) trong System Tray.

Nhận diện mép trên các cửa sổ ứng dụng (DWMWA_EXTENDED_FRAME_BOUNDS) để Clawd đứng, đi bộ và nhảy qua lại.

Mọi bảng nổi (Clawd Code, Chess Study, Tools, Settings) đều kéo di chuyển được bằng thanh tiêu đề ::, thu gọn bằng nút _ và tự nhớ vị trí.

🎨 122 Frame Pixel Art sắc nét & Tủ phụ kiện

Render hoàn toàn bằng nearest-neighbor từ sprite sheet PNG trong suốt (clawd_sheet.png 99 frame + clawd_coding_sheet.png 23 frame mở laptop code), không bị mờ răng cưa.

7 phụ kiện pixel: Vương miện vàng, Kính râm, Mũ phù thủy, Nơ hồng, Mũ rơm, Tai nghe Cyber và Vương miện Đại kiện tướng Cờ vua.

🎵 Nhảy theo nhạc THẬT của Windows (WASAPI)

Đọc trực tiếp mức âm thanh đầu ra của Windows (IAudioMeterInformation) — hoạt động với Spotify, YouTube Music, SoundCloud, Discord, trình duyệt kể cả khi bạn thu nhỏ trình phát nhạc xuống nền.

Tự động đổi kiểu biểu diễn giữa DJ bàn xoay, Guitar điện, Headbang, Nhún chill, Hát mic, Nhảy múa và nhún thân khớp nhịp bass.

⚡ Vật lý 2D, Đồ chơi & Đời sống tự phát

Kéo & Ném có quán tính, trọng lực, bật nảy, xoay vòng và hiệu ứng nén-giãn khi va chạm.

Chế độ trêu chọc: Búa gõ đầu (BONK!), Quất roi, Bóp dẹt (Squish), Cù lét, Vuốt ve, Chọc, Lật, Hất và Lắc choáng.

Đồ chơi Desktop: Tia Laser đỏ cho Clawd rượt bắt (Esc để tắt) và Quả bóng pixel nảy để đá qua lại.

Tự sinh hoạt & Cảm xúc: 7 chỉ số cảm xúc, 5 tính cách (Playful, Shy, Chaotic, Sleepy, Grumpy), tự lấy laptop ra code khi mở VS Code/IDE, đội mũ ngủ khi thức khuya, ăn vặt (Bánh quy, Mì Ramen, Trà sữa, Cà phê, Bỏng ngô) kèm âm thanh 8-bit, và Chế độ ngủ (Sleep Mode) có hẹn giờ tự thức dậy.

💻 Clawd Code Terminal (phong cách Claude Code CLI)

Nhấn đúp chuột trái vào Clawd để mở terminal pixel có lịch sử lệnh (↑/↓).

Bộ công cụ làm việc với project cục bộ (Rust): /cwd, /ls, /read, /grep, và ! <lệnh PowerShell> (có timeout 15 giây).

Tùy chọn gắn API AI bên thứ 3: Hỗ trợ mọi API chuẩn OpenAI (/v1/chat/completions) như UnoRouter, OpenRouter, OpenAI, DeepSeek, Ollama cục bộ. Mọi thao tác sửa/ghi file và chạy lệnh shell do AI đề xuất đều hiện khung xin phép Allow Once / Deny.

Chuyển ảnh màn hình thành chữ bằng Windows OCR (/ocr, /see): Tự động trích xuất chữ trên màn hình kèm tọa độ [x%, y%], danh sách cửa sổ và vùng sáng/tối bằng Windows WinRT OCR tích hợp sẵn — giúp cả các model chỉ đọc chữ (text-only) vẫn hiểu được màn hình và vẽ mũi tên chỉ vị trí.

🖍️ Vẽ trực tiếp lên màn hình

Vẽ Mũi tên, Ô vuông, Hình tròn, Bút vẽ tự do phủ trực tiếp lên desktop (Ctrl+Z hoàn tác, Esc xong).

Sau khi bấm xong, nét vẽ vẫn được ghim lại và chuyển sang chế độ xuyên chuột.

♟️ Chess Study (Stockfish UCI) (dành cho luyện tập & phân tích sau ván đấu)

Gọi trực tiếp stockfish.exe qua giao thức UCI (MultiPV = 3, tự gắn nhãn nước Tối ưu / An toàn, có giới hạn thời gian 8 giây chống treo).

Hỗ trợ nhập FEN hoặc danh sách nước đi (PGN), xem bàn cờ mini 8×8 trực quan, căn khung 8×8 một lần để vẽ mũi tên chuẩn tâm ô và tùy chọn nhờ AI giải thích nước đi.

🎮 Mini-Games & Tiện ích Desktop

4 Mini-Game (Esc để thoát): Flappy Clawd, Clawd Basketball, Catch the Cursor, Coin Catcher.

Bảng Tools: Đồng hồ pixel, Bấm giờ (Stopwatch), Pomodoro, Ghi chú nhanh, Máy tính mini và Khay giữ file kéo-thả (File Shelf).

📦 Tải và chạy ngay (Bản .exe)
Vào mục [suspicious link removed] tải clawd-desktop-pet.exe (chạy thẳng không cần cài) hoặc bộ cài NSIS/MSI.

(Tùy chọn cho Chess Study) Tải Stockfish bản Windows AVX2 tại stockfishchess.org, đổi tên thành stockfish.exe rồi đặt cạnh clawd-desktop-pet.exe (hoặc dán đường dẫn trong bảng Chess Study).

Mở clawd-desktop-pet.exe. Nhấn chuột phải vào Clawd hoặc biểu tượng ở System Tray để sử dụng.

🛠️ Tự build từ Source Code (Windows 10/11)
Yêu cầu môi trường:

Node.js (v18+)

Rust dùng toolchain MSVC (stable-x86_64-pc-windows-msvc)

Visual Studio Build Tools (tích chọn Desktop development with C++)

# Chuyển Rust sang toolchain MSVC
rustup toolchain install stable-x86_64-pc-windows-msvc
rustup default stable-x86_64-pc-windows-msvc

# Chạy thử chế độ Dev
npm install
npm run tauri dev

# Chạy Unit Test Rust & đóng gói .exe / .msi
cd src-tauri && cargo test && cd ..
npm run tauri build
(Hoặc nhấn đúp trực tiếp run-dev.bat / build-windows.bat.)⌨️ Thao tác & Lệnh nhanhThao tácPhím / LệnhMở Menu tương tácNhấn chuột phải vào ClawdMở Clawd Code TerminalNhấn đúp chuột trái vào ClawdKéo / Ném / Vuốt veGiữ chuột trái kéo ném / rê chuột nhẹ qua người Clawd (Hand)Thoát Mini-Game / Laser / VẽEscLệnh trong Terminal/help, /cwd, /ls, /read, /grep, ! <lenh>, /ocr, /see, /chess, /draw, /music, /dj, /guitar, /laser, /ball, /hat, /bonk, /eat

# How to run?
## Double click at Run-dev.bat 

# Credits
Make by Google Neon & Me( Tirum ) , Chatgpt for idea

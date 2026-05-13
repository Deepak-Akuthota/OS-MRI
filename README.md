<div align="center">

```
██╗  ██╗███████╗██████╗ ███╗   ██╗███████╗██╗     ███████╗██╗ ██████╗ ██╗  ██╗████████╗
██║ ██╔╝██╔════╝██╔══██╗████╗  ██║██╔════╝██║     ██╔════╝██║██╔════╝ ██║  ██║╚══██╔══╝
█████╔╝ █████╗  ██████╔╝██╔██╗ ██║█████╗  ██║     ███████╗██║██║  ███╗███████║   ██║   
██╔═██╗ ██╔══╝  ██╔══██╗██║╚██╗██║██╔══╝  ██║     ╚════██║██║██║   ██║██╔══██║   ██║   
██║  ██╗███████╗██║  ██║██║ ╚████║███████╗███████╗███████║██║╚██████╔╝██║  ██║   ██║   
╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═══╝╚══════╝╚══════╝╚══════╝╚═╝ ╚═════╝ ╚═╝  ╚═╝   ╚═╝   
```

### **The OS MRI** — *See what your OS is really doing*

[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite)](https://vitejs.dev)
[![ReactFlow](https://img.shields.io/badge/React_Flow-11-FF0072?style=flat-square)](https://reactflow.dev)
[![Node.js](https://img.shields.io/badge/Node.js-Parser-339933?style=flat-square&logo=node.js)](https://nodejs.org)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

</div>

---

## What is KernelSight?

Every time you double-click an app, your OS silently executes **thousands of system calls** in milliseconds — negotiating memory, querying the registry, loading DLLs, and opening files. You never see any of it.

**KernelSight** makes the invisible visible. It takes a real kernel trace captured from [Sysinternals Process Monitor](https://learn.microsoft.com/en-us/sysinternals/downloads/procmon), parses it into a causal execution graph, and renders it as an interactive forensics dashboard — letting you step through every syscall like a music player, filter by subsystem, and drill into exactly what the OS was doing and why.

> *"Not just monitoring — forensics."*

---

## Demo

```
┌─────────────────────────────────────────────────────────────────┐
│  KernelSight  |  OS Profiler          [ All ] [File] [Reg] [Mem]│
├──────────┬──────────────────────────────────────┬───────────────┤
│ PROCESS  │                                      │ SYSCALL       │
│ TARGET   │     ┌─────────────────┐              │ INSPECTOR     │
│          │     │ EXECUTION START │              │               │
│ notepad  │     │   notepad.exe   │              │ REGISTRY      │
│ PID:8932 │     │   PID: 8932     │              │ RegOpenKey    │
│          │     └────────┬────────┘              │               │
│ SUBSYSTEM│              │                       │ TOTAL CALLS   │
│ BREAKDOWN│     ┌────────▼────────┐              │     847       │
│          │     │ REGISTRY  ×847  │◄── ACTIVE    │               │
│ File I/O │     │  RegOpenKey   ▼ │              │ SUCCESS  841  │
│   0      │     │  ████████░░  ▼  │              │ ERRORS     6  │
│ Registry │     │  SUCCESS        │              │               │
│  2000    │     └────────┬────────┘              │ SAMPLE TARGETS│
│ Memory   │              │                       │ HKCU          │
│   0      │     ┌────────▼────────┐              │ Personalize   │
│          │     │ REGISTRY  ×412  │              │ Advanced      │
│          │     │  RegQueryKey  ▼ │              │ Classes       │
│          │     └─────────────────┘              │               │
│          │                                      │               │
│          │  ⏮  ⏪  ▶  ⏩   ━━━━●━━━━  0.5x 1x 1.5x 2x        │
└──────────┴──────────────────────────────────────┴───────────────┘
```

---

## Features

| Feature | Description |
|---|---|
| 🔬 **Real Kernel Data** | Captured live from Sysinternals ProcMon — not simulated |
| 🌳 **Causal Tree** | Parser deduces causality from Thread IDs, not just chronology |
| 🎮 **Music Player Controls** | Step through syscalls with play/pause/scrub at 0.5x–2x speed |
| 🗂️ **Grouped Nodes** | Identical calls collapsed into single nodes with `×N` counts |
| 🔍 **Category Filters** | Isolate Registry / File I/O / Memory / Kernel Core subsystems |
| 📊 **Success/Error Bars** | Visual ratio of successful vs failed calls per operation type |
| 🔎 **Syscall Inspector** | Click any node to see total calls, error count, and sample targets |
| 📦 **Expand/Collapse** | Drill into any group to see the unique resources it accessed |
| 🗺️ **MiniMap** | Color-coded overview of the entire execution graph |
| ↔️ **Resizable Panels** | Drag to resize left/right sidebars |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    DATA PIPELINE                     │
│                                                      │
│  ProcMon CSV  ──►  parser.js  ──►  treeData.json    │
│  (raw trace)      (Node.js)       (causal tree)     │
└─────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────┐
│                   REACT FRONTEND                     │
│                                                      │
│  treeData.json                                       │
│       │                                              │
│       ▼                                              │
│  parseTreeData()  ──►  Group by operation type       │
│       │                Sort by frequency             │
│       ▼                                              │
│  KernelSightFlow  ──►  Filter  ──►  Expand state    │
│       │                                              │
│       ▼                                              │
│  getLayoutedElements()  (dagre auto-layout)          │
│       │                                              │
│       ▼                                              │
│  ReactFlow canvas  +  Playback engine                │
└─────────────────────────────────────────────────────┘
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- Sysinternals Process Monitor (to capture your own traces)

### 1. Install dependencies

```bash
# Root (parser)
npm install

# Frontend
cd frontend && npm install
```

### 2. Capture a trace (or use the included one)

1. Open **Process Monitor** (ProcMon)
2. Add a filter: `Process Name → contains → notepad` (or any process)
3. Launch your target process
4. Stop capture after a few seconds
5. Export: **File → Save → CSV**

### 3. Run the parser

```bash
node parser.js <your_trace.csv> <process_name> "<Display Name>"
```

**Examples:**

```bash
# Notepad
node parser.js trace.CSV notepad "notepad.exe"

# Ping
node parser.js pingfile.CSV ping "ping.exe"

# Windows Terminal
node parser.js trace2.CSV WindowsTerminal "Windows Terminal"
```

This generates `frontend/src/treeData.json` automatically.

### 4. Start the frontend

```bash
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

---

## Project Structure

```
kernelsight/
├── parser.js              # Node.js CSV → JSON tree parser
├── package.json           # Root dependencies (csv-parser)
├── pingfile.CSV           # Sample trace: ping.exe
├── pingfile1.CSV          # Sample trace: ping.exe (alt)
├── trace2.CSV             # Sample trace: Windows Terminal
└── frontend/
    ├── src/
    │   ├── App.jsx        # Main React application
    │   ├── treeData.json  # Generated execution tree (parser output)
    │   └── main.jsx       # Entry point
    ├── package.json       # Frontend dependencies
    └── vite.config.js     # Vite configuration
```

---

## How the Parser Works

The parser does more than just read CSV rows:

1. **Filters noise** — strips out DLL loads, system32 calls, and thread profiling events (removes ~6M background OS events)
2. **Folds duplicates** — consecutive identical calls are collapsed into one event with a `×N` multiplier
3. **Builds a tree** — every 5th event becomes a parent node; the 4 events following it become its children, approximating causal grouping
4. **Groups by type** — the frontend further groups all events by operation name, so `RegOpenKey` called 847 times becomes one node showing `×847`

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Visualization** | [React Flow](https://reactflow.dev) — node-based graph renderer |
| **Layout** | [Dagre](https://github.com/dagrejs/dagre) — hierarchical auto-layout |
| **Frontend** | React 19 + Vite 8 |
| **Parser** | Node.js + [csv-parser](https://www.npmjs.com/package/csv-parser) |
| **Data Source** | [Sysinternals Process Monitor](https://learn.microsoft.com/en-us/sysinternals/downloads/procmon) |

---

## OS Concepts Demonstrated

KernelSight is built to demonstrate real Operating Systems concepts:

- **System Calls** — every node is a real kernel/user-space boundary crossing
- **Registry Access** — how Windows apps query configuration at startup
- **File I/O** — kernel-mediated reads/writes with handle management
- **Memory Management** — virtual address space mapping and DLL loading
- **Process Execution** — the full lifecycle from launch to first render
- **Kernel vs User Space** — the privilege boundary every syscall crosses

---

<div align="center">

Built for OS coursework · Powered by real kernel data · Not a simulation

</div>

<div align="center">

# 🔐 5 Vaults: Blind Auction

![5 Vaults: Blind Auction Cover](assets/reddit.png)

**A daily social game-theory auction built natively on Reddit with Devvit Web.**  
*Allocate 1,000 Gold Coins across 5 psychological vaults every UTC day, read the live crowd temperature, outsmart the subreddit hivemind, and flex spoiler-free results in the comments.*

[![Platform](https://img.shields.io/badge/Platform-Reddit_Devvit_Web-FF4500?style=for-the-badge&logo=reddit&logoColor=white)](https://developers.reddit.com/)
[![Frontend](https://img.shields.io/badge/Frontend-React_19_%2B_Tailwind-38BDF8?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![Backend](https://img.shields.io/badge/Backend-Hono_%2B_Devvit_Redis-F59E0B?style=for-the-badge&logo=redis&logoColor=white)](https://hono.dev/)
[![Language](https://img.shields.io/badge/Language-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-BSD--3--Clause-10B981?style=for-the-badge)](LICENSE)

</div>

---

## 🧠 Game Concept & Crowd Psychology

Unlike traditional solo daily puzzles, **5 Vaults: Blind Auction** turns the **entire subreddit into your opponent**. Every day at `00:00 UTC`, a deterministic engine unlocks **5 Vaults (`A`–`E`)** chosen from 8 game-theory archetypes whose payouts depend directly on how other Redditors distribute their coins:

| Icon | Vault Archetype | Risk Tier | Winning Condition & Multiplier | Trap / Fallback Outcome |
| :---: | :--- | :--- | :--- | :--- |
| 🐺 | **The Lone Wolf** | `HIGH VOLATILITY` | **`3.0x`** if `< 15%` of total subreddit coins land inside | `0.5x` if overcrowded |
| 🐝 | **The Hivemind** | `TACTICAL` | **`2.1x`** if it finishes in the **Top 2** most-funded vaults | `0.7x` if outside Top 2 |
| 🎯 | **The Sweet Spot** | `TACTICAL` | **`2.8x`** if community coin share lands strictly between **`15%` and `25%`** | `0.6x` if too cold or overheated |
| 🐋 | **The Whale Trap** | `HIGH VOLATILITY` | **`2.6x`** if your bid is **`>= 300`** AND total pool share is **`<= 28%`** | `0.3x` collapse if whales flood in |
| 🐶 | **The Underdog** | `CHAOS` | **`3.8x`** if it receives the **lowest** total coins of all 5 vaults | `0.6x` otherwise |
| 🏦 | **The Swiss Vault** | `SAFE` | **`1.35x`** steady institutional yield regardless of crowd behavior | `1.35x` fixed return |
| ⚖️ | **The Equalizer** | `TACTICAL` | **`2.4x`** if the `#1` vault hoards **`> 32%`** of all subreddit coins | `0.8x` when pool stays balanced |
| 🔢 | **The Parity Lock** | `CHAOS` | **`2.5x`** if an **odd** number of players have bid on this vault | `0.5x` on even bidder count |

---

## 🔄 Daily Gameplay & Viral Comment Loop

```mermaid
flowchart LR
    A["📰 Reddit Feed Post<br/>(splash.tsx Inline Card)"] -->|"Tap Enter Arena"| B["💰 1,000 Coin Allocation<br/>(50-Coin Steps + Web Audio)"]
    B -->|"Read Crowd Heat<br/>❄️ COLD • ⚡ WARM • 🔥 CROWDED"| C["🔒 Atomic Vault Lock<br/>(One Bid per User / UTC Day)"]
    C -->|"Live Pool Evaluation"| D["📊 Subreddit Pool X-Ray<br/>(Live % Bars + Percentile + Persona)"]
    D -->|"One-Click Share"| E["💬 Spoiler-Free Comment Flex<br/>(🟩 🟥 ⬛ Grid + Streak)"]
    E -->|"Sparks Bluffing & Debate"| A

    style A fill:#1e293b,stroke:#f59e0b,stroke-width:2px,color:#f8fafc
    style B fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc
    style C fill:#1e293b,stroke:#f59e0b,stroke-width:2px,color:#fbbf24
    style D fill:#0f172a,stroke:#10b981,stroke-width:2px,color:#f8fafc
    style E fill:#1e293b,stroke:#f43f5e,stroke-width:2px,color:#f8fafc
```

---

## 🏗️ System Architecture & Atomic State Flow

```mermaid
flowchart TB
    subgraph Client["🖥️ Reddit WebView Client (React 19 + Tailwind CSS)"]
        direction LR
        Splash["🎴 splash.tsx<br/>Inline Feed Preview"]
        Arena["🎮 game.tsx<br/>Bidding Arena & X-Ray UI"]
        Audio["🔊 soundEngine.ts<br/>Procedural Web Audio Synth"]
        Arena <--> Audio
    end

    subgraph Shared["⚙️ Shared Deterministic Core (src/shared)"]
        Engine["🎲 vaultEngine.ts<br/>Mulberry32 UTC Seed + Payout Math"]
    end

    subgraph Server["⚡ Devvit Serverless Backend (Hono + Reddit API)"]
        direction LR
        StateAPI["📡 GET /api/state<br/>Live Pool & Heat Hints"]
        SubmitAPI["🛡️ POST /api/submit<br/>Validation & Atomic Lock"]
        CommentAPI["🗣️ POST /api/share-comment<br/>Spoiler-Free Thread Post"]
        ModMenu["🛠️ POST /internal/menu/post-create<br/>Daily Custom Post Creator"]
    end

    subgraph Storage["🗄️ Devvit Redis Persistence"]
        direction LR
        PoolHash[("📦 Hashes (hIncrBy)<br/>Per-Vault Coins & Bidders")]
        RankSet[("🏆 Sorted Sets (zAdd/zRank)<br/>Live Percentile Leaderboard")]
        UserLock[("🔐 User Keys & Streaks<br/>Anti-Cheat Daily Lock")]
    end

    Splash -->|"requestExpandedMode()"| Arena
    Arena -->|"Fetch State / Sync Pool"| StateAPI
    Arena -->|"Lock 1,000 Coins"| SubmitAPI
    Arena -->|"Post Flex Grid"| CommentAPI

    Arena -.->|"Client Preview"| Engine
    StateAPI <-->|"Verify & Evaluate"| Engine
    SubmitAPI <-->|"Authoritative Math"| Engine

    StateAPI <--> PoolHash
    StateAPI <--> RankSet
    SubmitAPI <--> PoolHash
    SubmitAPI <--> RankSet
    SubmitAPI <--> UserLock
    CommentAPI -->|"reddit.submitComment()"| RedditThread["🧵 Subreddit Comment Thread"]
    ModMenu -->|"reddit.submitCustomPost()"| RedditThread

    style Client fill:#0b1120,stroke:#38bdf8,stroke-width:2px,color:#e2e8f0
    style Shared fill:#172033,stroke:#fbbf24,stroke-width:2px,color:#fef3c7
    style Server fill:#0b1120,stroke:#f59e0b,stroke-width:2px,color:#e2e8f0
    style Storage fill:#111827,stroke:#10b981,stroke-width:2px,color:#d1fae5
    style RedditThread fill:#1e293b,stroke:#ff4500,stroke-width:2px,color:#ffffff
```

---

## ✨ Key Highlights

- **🎲 Zero-Maintenance Daily Engine:** Uses a deterministic Mulberry32 PRNG seeded by the UTC date (`YYYY-MM-DD`) so every 24 hours automatically generates a fresh, balanced 5-vault meta with a live countdown timer.
- **⚡ Atomic Concurrency with Devvit Redis:** Uses `hIncrBy` and `incrBy` counters for race-free pool aggregation alongside `zAdd` / `zRank` sorted sets for instant percentile rankings (`Beats X% of players`).
- **🔊 Zero-Dependency Web Audio Synthesizer:** Procedurally generates metallic coin ticks, vault-door latch thuds, and win/loss reveal chords directly via the browser Web Audio API—keeping asset load times minimal on mobile.
- **🎭 Dynamic Psychological Personas:** Evaluates each player's allocation style and crowd alignment to award titles such as *The Puppet Master*, *Cautious Banker*, *Apex Whale*, or *Liquidated Degenerate*.
- **🤐 Spoiler-Free Social Loop:** Converts each outcome into a compact emoji matrix (`🟩` won, `🟥` trapped, `⬛` skipped) that players can post directly to the Reddit comments with one tap.

---

## 📁 Project Structure

```text
five-vaults/
├── assets/
│   └── reddit.png                  # Project cover banner & 3:2 thumbnail artwork
├── src/
│   ├── client/
│   │   ├── audio/
│   │   │   └── soundEngine.ts      # Procedural Web Audio API sound effects
│   │   ├── game.html               # Expanded arena HTML entrypoint
│   │   ├── game.tsx                # Full auction arena, Pool X-Ray & comment share
│   │   ├── splash.html             # Inline feed card HTML entrypoint
│   │   ├── splash.tsx              # Inline Reddit feed entry card
│   │   └── index.css               # Custom Obsidian & Gold blueprint theme
│   ├── server/
│   │   ├── core/
│   │   │   └── post.ts             # Dynamic daily post creator
│   │   ├── routes/
│   │   │   ├── api.ts              # /api/state, /api/submit, /api/share-comment
│   │   │   ├── menu.ts             # Moderator "Post Today's 5 Vaults Auction" action
│   │   │   └── triggers.ts         # App install post initialization
│   │   └── index.ts                # Hono server entrypoint
│   └── shared/
│       ├── types/
│       │   └── game.ts             # Shared TypeScript data contracts
│       └── engine/
│           └── vaultEngine.ts      # Deterministic vault generator & payout evaluator
├── devvit.json                     # Devvit Web entrypoints, server & menu config
├── LICENSE                         # BSD 3-Clause License (Copyright 2025 Reddit Inc.)
└── package.json                    # Scripts and dependencies
```

---

## 🚀 Local Setup & Commands

### Prerequisites

- **Node.js `>= 24.0.0`**
- **Devvit CLI** authenticated via `npm run login` (or `npx devvit login`)

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Start live Reddit playtest server
npm run dev

# 3. Run TypeScript type-check & ESLint
npm run test:types && npm run lint

# 4. Build client + server bundles
npm run build

# 5. Upload private build to Devvit
npm run deploy
```

---

## 📄 License

This project is licensed under the **BSD 3-Clause License** (`Copyright (c) 2025 Reddit Inc.`) — see the [LICENSE](LICENSE) file for full details.

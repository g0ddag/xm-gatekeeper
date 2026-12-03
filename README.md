<div align="center">

# XM Gatekeeper

**Self-hosted verification and anti-spam guard for Ingress Telegram communities.**

[![Release](https://img.shields.io/badge/release-v0.1.0--alpha.5-0ea5e9?style=flat-square)](CHANGELOG.md)
[![Runtime](https://img.shields.io/badge/Bun-1.4.4-f472b6?style=flat-square&logo=bun&logoColor=white)](https://bun.sh)
[![Framework](https://img.shields.io/badge/grammY-1.48-3b82f6?style=flat-square&logo=telegram&logoColor=white)](https://grammy.dev)
[![Database](https://img.shields.io/badge/SQLite-WAL-003b57?style=flat-square&logo=sqlite&logoColor=white)](docs/architecture.md)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)

[Features](#features) · [Preview](#mini-app-preview) · [How It Works](#how-verification-works) · [Administration](#group-administration) · [Quick Start](#quick-start) · [Architecture](#architecture) · [Docs](#documentation)

</div>

---

XM Gatekeeper protects Ingress Telegram supergroups from automated spam and drive-by raiders by combining a **self-hosted Telegram Mini App check** (faction emblem verification + [Cap](https://capjs.js.org/) proof-of-work) with **pre-rendered Ingress picture challenges**, per-group keyword and name filtering, raid mode, and durable SQLite-backed delivery.

Newcomers remain muted until verified—or, for approval-gated groups, complete their check privately before admission.

> [!NOTE]
> **Alpha Software (`v0.1.0-alpha.5`)** — Evaluate XM Gatekeeper in a dedicated test bot and group before deploying to a live community. Interfaces and database schema may change prior to `1.0`.

---

## Features

- **Multi-Stage Verification** — Combines a Telegram Mini App faction check and self-hosted Cap proof-of-work browser challenge with a 6-panel (`A–F`) picture challenge supporting both item-label and item-function questions.
- **Zero External CAPTCHA or AI Dependencies** — Runs entirely self-hosted using pre-rendered offline board banks, SHA-256 asset manifest verification, and Telegram `file_id` caching.
- **Direct Joins & Private Join Requests** — Mutes self-joining members in-group until they pass two consecutive picture rounds, or screens join-request applicants privately with a single round after Cap verification.
- **Risk Control & Automated Moderation** — Per-group message keyword filtering (including edits and quoted text/polls) with 3-strike escalation (`1h mute → 24h mute → ban`) plus an instant, in-memory banned-name list (`/bannames`).
- **Raid Protection & Clean Group Chat** — One-command `/raid on` switches new arrivals to manual review; automatically removes join/leave service messages, expires group notices, and sends ban confirmations privately to administrators.
- **Trilingual Experience** — Full support for **English**, **简体中文**, and **繁體中文** (Hong Kong Ingress terminology), persisted per user across both verification flows and administrator controls.
- **Crash-Resilient Architecture** — Durable SQLite inbox/outbox queues, bounded outbox workers, session-bound opaque callback tokens, and startup recovery.

---

## Mini App Preview

<div align="center">
<table>
  <tr>
    <th align="center">Welcome · English</th>
    <th align="center">Faction Check · 繁體中文</th>
    <th align="center">Browser Check · 简体中文</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/home.png" width="240" alt="Welcome page with English selected"></td>
    <td align="center"><img src="docs/screenshots/faction.png" width="240" alt="Traditional Chinese faction check with emblem and text input"></td>
    <td align="center"><img src="docs/screenshots/cap.png" width="240" alt="Simplified Chinese browser verification with Cap widget"></td>
  </tr>
</table>
</div>

<sub>
Captured from the real Mini App renderer using synthetic Telegram sessions (<a href="docs/assisted-setup.md#reproducing-the-readme-screenshots">reproduction steps</a>). Traditional Chinese copy follows Hong Kong community conventions—addressing agents as <strong>探員</strong> and using <strong>玩家</strong> when describing gameplay (<a href="https://t.me/s/ENLHK">Enlightened Hong Kong</a> · <a href="https://hkresistance.com/?hl=zh">Hong Kong Resistance</a>).
</sub>

---

## How Verification Works

```mermaid
flowchart LR
    A["New Arrival"] --> B{"Entry Path"}
    B -->|"Added by Admin"| Z["Admitted Immediately"]
    B -->|"Direct Join"| C["Muted in Group"]
    B -->|"Join Request"| D["Private Chat Prompt"]
    C --> E["Mini App: Faction Emblem + Cap PoW (if enabled)"]
    D --> E
    E --> F["Picture Challenge (Panels A–F)"]
    F -->|"Direct Join: 2 in a row"| G["Unmuted in Group"]
    F -->|"Join Request: 1 correct"| H["Join Request Approved"]
    F -->|"Help Requested / Raid Mode"| I["Manual Admin Review (/review)"]
    F -->|"Timeout or Attempts Exhausted"| J["Removed / Request Declined"]
```

### Member Flow

1. **Launch Verification** — Tap **Verify** in the bot's message. Switch languages anytime between **English**, **简体中文**, and **繁體中文**.
2. **Faction & Browser Check** *(when Cap Mini App is enabled)* — Type the English faction name displayed beneath the randomly drawn emblem (**Resistance** or **Enlightened**), then complete the Cap browser check. The Mini App waits until the first picture board is ready before returning the user to Telegram.
3. **Picture Challenge** — Select the matching panel (**A–F**). Where the image bank supports it, the bot asks item-function questions rather than simple item names.

### Entry Paths

| Entry Path | Challenge Location | Passing Requirement |
| --- | --- | --- |
| **Direct group join** | In-group (while muted) | **2** consecutive correct picture answers |
| **Join request** *(Cap enabled)* | Private chat with bot | Cap check + **1** correct picture answer |
| **Added by group administrator** | None | Admitted immediately |

### Challenge Rules

- **Session isolation** — Callback tokens are opaque, expiring, and bound to the newcomer's account; other group members cannot answer on their behalf.
- **Attempts & retries** — A wrong answer consumes an attempt, and retrying resets progress to round one.
- **No penalty for language or skips** — Switching languages or skipping a question preserves the current deadline without spending an attempt.
- **Separate stage deadlines** — The Mini App / Cap stage and the picture stage each have independent deadlines.
- **Escalation & cleanup** — Applicants needing human assistance can tap the **Help** button to enter `/review`. Delivered checks that time out or exhaust attempts can trigger automatic removal or join-request rejection.

---

## Group Administration

### 1. Required Bot Permissions

Promote the bot to **Administrator** in your supergroup with these three permissions:

| Permission | Purpose |
| --- | --- |
| **Ban users** | Mute newcomers during verification, apply strike mutes, and ban/remove failed or flagged users |
| **Invite users via link** | Approve or decline Telegram join requests |
| **Delete messages** | Remove keyword-matched spam, expired notices, and join/departure service messages |

### 2. Onboarding & Language Setup

1. Open a private chat with the bot and send `/setup` (starting a private chat also allows you to receive moderation alerts and ban confirmations).
2. Select your supergroup, verify the permission checklist, and enable the guard.
3. Run `/language` in private chat to set your personal language for admin panels, moderation replies, alerts, and your own verification prompts. The group default language in `/settings` applies to users without a saved preference.
4. Test both a **direct join** and a **join request** using a secondary Telegram account before rolling out widely.

### 3. Command Reference

| Command | Scope | Description |
| --- | --- | --- |
| `/setup` | Private / Group | Guided onboarding, permission check, and guard activation |
| `/group` | Private | Switch the active managed group |
| `/status` | Private | Inspect guard health, pending counts, and active protection toggles |
| `/settings` | Private | Configure deadlines, attempt limits, group language, timezone, retention, and toggles |
| `/review` | Private | Approve, decline, or grant another attempt for manual review cases |
| `/raid on` · `/raid off` | Private | Route all new arrivals to manual review during a raid, or resume normal checks |
| `/keywords` | Private | Manage message risk-control keywords (interactive add/remove panel or inline list) |
| `/bannames` | Private | Manage banned-name keywords checked against first name, last name, and `@username` |
| `/ban` · `/mute` · `/unban` | Group / Private | Moderate a user by replying in-group, numeric ID, or known `@username` (e.g., `/mute 2h`) |
| `/audit` | Private | Inspect recent verification outcomes and moderation actions |
| `/language` | Private | Choose your personal UI and alert language |
| `/help` · `/whoami` | Private / Any | View command help or check your Telegram user ID and data centre |

> [!TIP]
> Moderation commands (`/ban`, `/mute`, `/unban`) re-verify the issuing administrator's current group permissions before taking effect. Default mute duration is `1h` when omitted.

### 4. Risk Control & Group Hygiene

- **Message Keyword Escalation (`/keywords`)** — Matches normal messages, edited messages, and quoted text (including cross-chat quotes and quoted polls). Matching messages are deleted automatically, and strikes accumulate over a 30-day window:
  - **Strike 1:** `1 hour` mute + temporary group warning
  - **Strike 2:** `24 hour` mute + temporary group warning
  - **Strike 3:** Permanent ban + private administrator alert
- **Instant Name Bans (`/bannames`)** — Checked in memory only (names are never stored in SQLite) against first name, last name, and `@username`. Administrators are exempt. Matches immediately decline join requests, ban newcomers before verification starts, or delete messages and ban senders—with no noisy group notice.
- **Clean Group Chat** — In enabled groups, the bot automatically deletes incoming join/departure service messages (including Telegram's removal notices), removes group review notices after 1 minute, omits spam display names from public warnings, and sends manual ban confirmations privately to the acting administrator.

---

## Quick Start

### Prerequisites

- **[Bun](https://bun.sh) `1.4.4`** (tested runtime)
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- **Single-process rule:** Run exactly **one** bot process per SQLite database (do not use PM2 cluster mode or share one SQLite file across hosts)

### 1. Install Dependencies & Build the Image Bank

```sh
git clone https://github.com/g0ddag/xm-gatekeeper.git
cd xm-gatekeeper

bun install --frozen-lockfile
bun run assets:build
bun run boards:build -- assets/board-bank 40
bun run assets:validate
```

> [!IMPORTANT]
> The repository bundles **geometric demo artwork** for development and integration testing—it does **not** provide strong bot protection. For a live Ingress community, supply properly licensed Ingress artwork and build a larger board bank (e.g. 300+ boards). See [assets/README.md](assets/README.md) for manifest schema, provenance, and rebuild instructions.

### 2. Configure Environment

Create a private `.env` file and directories for SQLite storage and temporary board files:

```sh
cp .env.example .env
chmod 600 .env
mkdir -p data tmp
```

Edit `.env` and set your `BOT_TOKEN` along with **absolute paths** for `DATABASE_PATH`, `ASSETS_DIR`, and `BOARD_TEMP_DIR`:

```dotenv
BOT_TOKEN=123456:replace_with_your_bot_token
DATABASE_PATH=/absolute/path/to/xm-gatekeeper/data/guard.sqlite
ASSETS_DIR=/absolute/path/to/xm-gatekeeper/assets
BOARD_TEMP_DIR=/absolute/path/to/xm-gatekeeper/tmp
```

### 3. Verify, Migrate & Start

```sh
bun run typecheck
bun test --timeout 60000
bun run migrate
bun start
```

This starts XM Gatekeeper in **long-polling mode** using two picture rounds—ideal for local testing and evaluation.

### Enabling HTTPS Webhook & Cap Mini App (Production)

To enable the **Faction + Cap Mini App** stage, configure a reverse proxy with HTTPS in front of the local Bun listener and uncomment all five webhook/Cap variables in `.env`:

```dotenv
WEBHOOK_URL=https://bot.example.com/tg/webhook
WEBHOOK_SECRET=<random-url-safe-secret-min-24-chars>
WEBHOOK_PORT=8788
CAP_PUBLIC_URL=https://bot.example.com/guard/verify
CAP_SECRET=<independent-random-url-safe-secret-min-32-chars>
```

Key requirements:
1. `WEBHOOK_URL` and `CAP_PUBLIC_URL` must share the same HTTPS origin and use distinct non-root paths.
2. `WEBHOOK_SECRET` and `CAP_SECRET` must be independent high-entropy values (e.g., `openssl rand -hex 32`).
3. Reverse-proxy `/tg/` and `/guard/` to `http://127.0.0.1:8788`, keeping the Bun listener loopback-only and bypassing CDN caching or interactive proxy bot challenges on these routes.
4. Enable the **Main Mini App** in [@BotFather](https://t.me/BotFather) pointing to `CAP_PUBLIC_URL`, then restart the bot so it refreshes `has_main_web_app`.

For full reverse-proxy rules, PM2 supervision, backups, and rollback procedures, see [docs/deployment.md](docs/deployment.md). Using an AI coding agent to provision your server? Copy the ready-made checklist in [docs/assisted-setup.md](docs/assisted-setup.md).

---

## Architecture

XM Gatekeeper is structured as a Bun workspace monorepo with strict domain boundaries so business logic can be tested without a live Telegram connection:

```text
xm-gatekeeper/
├── apps/
│   └── bot/             # Telegram routes, webhook/polling intake, Cap Mini App HTTP server,
│                        # verification engine, risk control, admin panels & outbox workers
├── packages/
│   ├── core/            # Config parsing, policy constants, clocks, CSPRNG & redacted logging
│   ├── database/        # Versioned SQLite migrations, transactional inbox/outbox & repositories
│   ├── assets/          # Reviewed image manifest loader, path safety & SHA-256 verification
│   ├── captcha/         # Question selection, Sharp preprocessing & 6-panel board composition
│   └── i18n/            # Complete English, Simplified Chinese & Traditional Chinese catalogues
├── scripts/             # DB migration, asset/board-bank builders, backup & screenshot helpers
├── ops/                 # Read-only preflight checks, PM2 runtime health check & release cutover
└── tests/               # End-to-end flow, queue atomicity, Cap, concurrency & risk-control suites
```

**Design highlights:**
- **Durable Inbox / Outbox** — Both webhook and polling updates persist to SQLite before processing. State transitions enqueue Telegram API side effects atomically in the same transaction, drained by bounded workers with retries and startup recovery.
- **Offline Board Banks** — Challenge grids are pre-rendered with `sharp` before deployment. At runtime, the bot picks boards from the validated bank, mints unique per-session callbacks, and reuses Telegram `file_id`s for identical image bytes.

Read [docs/architecture.md](docs/architecture.md) for full details on concurrency limits, delivery semantics, and extending the codebase.

---

## Documentation

| Document | Contents |
| --- | --- |
| [Deployment Guide](docs/deployment.md) | HTTPS reverse proxy, Cloudflare rules, PM2 supervision, backups & rollback |
| [Architecture Overview](docs/architecture.md) | Package boundaries, durable inbox/outbox design, concurrency & extension guide |
| [Challenge Assets](assets/README.md) | Board-bank workflow, custom Ingress artwork manifest schema & licensing rules |
| [Assisted Setup Prompt](docs/assisted-setup.md) | Copy-paste deployment prompt for coding agents & README screenshot reproduction |
| [Environment Reference](.env.example) | All configuration keys, queue limits, and webhook/Cap settings |
| [Changelog](CHANGELOG.md) | Release history and feature notes |
| [Security Policy](SECURITY.md) | Operational security guidance, data retention notes & vulnerability reporting |
| [Third-Party Notices](THIRD_PARTY_NOTICES.md) | Dependency licences and attributions |

---

## Security & Privacy

- Never commit `.env`, SQLite databases, backups, or production logs. Keep runtime files owned by a dedicated unprivileged account.
- SQLite stores verification state, Telegram user/group IDs, minimal username mappings for moderation, audit logs, and delivery metadata; banned-name checks are performed strictly in memory.
- Please report security vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

---

## License & Disclaimer

Source code and original geometric demo artwork are licensed under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party dependencies.

**XM Gatekeeper** is an unofficial community project and is not affiliated with, endorsed by, or sponsored by Niantic Spatial. *Ingress* and its associated artwork are trademarks and property of Niantic Spatial.

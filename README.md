# XM Gatekeeper

XM Gatekeeper verifies people joining an Ingress Telegram group. New members stay muted while they complete the check. Groups that require approval can verify applicants privately before admitting them.

| Welcome · English | Faction question · 繁體中文 | Browser check · 简体中文 |
| --- | --- | --- |
| <img src="docs/screenshots/home.png" width="245" alt="Welcome page with English selected"> | <img src="docs/screenshots/faction.png" width="245" alt="Traditional Chinese faction question with a faction emblem and a text entry field"> | <img src="docs/screenshots/cap.png" width="245" alt="Simplified Chinese browser verification with the Cap widget"> |

These mobile screenshots show the Mini App with synthetic Telegram sessions. The Traditional Chinese interface uses Hong Kong wording. It addresses agents as **探員** and uses **玩家** when describing gameplay. [Enlightened Hong Kong](https://t.me/s/ENLHK) · [Hong Kong Resistance](https://hkresistance.com/?hl=zh)

## Joining a group

1. Tap **Verify** in the bot’s message. The language selector offers **简体中文**, **繁體中文** and **English**.
2. Type the English name shown with the randomly drawn faction emblem (Resistance or Enlightened), then complete the browser check. The Mini App waits for the first picture to be ready before returning you to Telegram.
3. Choose the matching panel **A–F**. The bot uses item-function questions where the image bank supports them. The language buttons below the board let you switch languages without spending an attempt.

| How you arrive | Where you answer | When you can participate |
| --- | --- | --- |
| Join the group directly | In the group, while muted | After two consecutive correct picture answers |
| Submit a join request with Cap enabled | In private chat | After one correct picture answer and approval |
| Added by a group administrator | No challenge | On joining |

A wrong answer uses an attempt. A retry starts at round one. Skipping a question or changing languages preserves the current deadline. If you need a person to review your case, use the help button. Delivered checks that time out or exhaust all attempts can result in removal or a declined join request.

## Managing a group

Give the bot **Ban users** to mute and remove members, **Invite users via link** to process join requests, and **Delete messages** to remove spam and join or departure notices. Open a private chat with the bot and send `/setup`. Select your supergroup, review the permissions and enable the guard. Use a second account to check a direct join and a join request.

Use **`/language` in private chat** to select your personal language for administrator panels, moderation replies and alerts. The same preference applies to your own verification questions. The group message language in `/settings` supplies the default for people without a saved preference.

| Task | Command |
| --- | --- |
| Select a group or inspect its guard status | `/group`, `/status` |
| Change deadlines, attempts, group language or retention | `/settings` |
| Approve, decline or grant another attempt | `/review` |
| Send new applications to manual review during a raid | `/raid on`, then `/raid off` to resume |
| Maintain message keywords or banned-name keywords | `/keywords`, `/bannames` |
| Ban, temporarily mute or restore a member | `/ban`, `/mute`, `/unban` |
| Inspect recent verification and moderation actions | `/audit` |
| View help or check your own Telegram ID | `/help`, `/whoami` |

Moderation accepts a reply in the group, a numeric user ID or a previously observed username. For example, reply to a member with `/mute 2h`. The bot checks the administrator’s current permissions before applying the action.

### What appears in the group

Matching message keywords trigger deletion, including matches in edited or quoted text. The first two strikes trigger a one-hour and a 24-hour mute respectively, with a temporary group warning. The third strike triggers a ban. Name keywords can trigger an immediate ban. Automated bans notify administrators privately, and a manual ban sends its confirmation to the administrator who issued it. Administrators should start a private chat with the bot to receive alerts.

In enabled groups, the bot cleans up incoming join and departure notices, including Telegram’s service message after a removal. Spam names stay out of public moderation notices.

## Running the bot

The application uses Bun, grammY, SQLite and an offline picture bank. Run one process per database. Bun **1.4.4** is the tested runtime.

1. Install dependencies and prepare the image bank.

   ```sh
   bun install --frozen-lockfile
   bun run assets:build
   bun run boards:build -- assets/board-bank 40
   bun run assets:validate
   ```

2. Copy `.env.example` to `.env`, set its permissions to `600`, and create private data and temporary directories. Set `BOT_TOKEN`, `DATABASE_PATH`, `ASSETS_DIR` and `BOARD_TEMP_DIR`. Use absolute paths.
3. Check the build, initialise the database and start the bot.

   ```sh
   bun run typecheck
   bun test --timeout 60000
   bun run migrate
   bun start
   ```

The minimal setup uses long polling and two picture rounds. For the Mini App, configure a public HTTPS webhook, set `CAP_PUBLIC_URL` on the same origin, and give `CAP_SECRET` and `WEBHOOK_SECRET` independent values. Enable the Main Mini App in BotFather for direct launch from a group. The Cap and picture stages have separate deadlines.

The public repository includes geometric demo artwork. For a live group, provide licensed Ingress artwork and build a matching bank. [Challenge assets](assets/README.md)

## Operator references

- [Deployment, HTTPS, backups and rollback](docs/deployment.md)
- [Environment variables and limits](.env.example)
- [Verification architecture](docs/architecture.md)
- [Assisted installation prompt](docs/assisted-setup.md)
- [Release history](CHANGELOG.md) and [security reporting](SECURITY.md)

The code and original demo artwork use the [MIT licence](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for dependencies. XM Gatekeeper is an unofficial community project. Ingress and its associated artwork belong to Niantic Spatial.

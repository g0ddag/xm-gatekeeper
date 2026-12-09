import botPkg from '../../package.json' with { type: 'json' };
import { adminText } from '../admin-locale';
import type { Clock } from '@guard/core';
import type { GroupRow, Store } from '@guard/database';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { esc, userLink, type Button, type Tg } from '../telegram';
import type { Authority } from './authority';
import type { AdminPresentation } from './presentation';

const AUDIT_LABELS: Record<string, string> = {
  member_joined: 'joined',
  join_request: 'join request',
  challenge_passed: 'passed check',
  attempt_failed: 'wrong answer',
  request_approved: 'let in',
  request_declined: 'removed',
  request_manual_review: 'to review',
  request_expired: 'expired',
  request_superseded: 're-applied',
  request_external_resolution: 'left / other',
  review_approve: 'approved',
  automatic_decline: 'automatic removal',
  review_decline: 'declined',
  retry_granted: 'retry given',
  user_banned: 'banned',
  user_muted: 'muted',
  user_unbanned: 'unmuted/unban',
  raid_on: 'raid on',
  raid_off: 'raid off',
  guard_enabled: 'guard on',
  guard_paused: 'guard off',
  settings_changed: 'setting',
  group_enrolled: 'set up',
  owner_changed: 'owner changed',
  risk_deleted: '🛡 risk control deleted a message',
  risk_muted: '🛡 risk control muted',
  risk_banned: '🛡 risk control banned (3rd strike)',
  keyword_added: 'keyword added',
  keyword_removed: 'keyword removed',
  name_banned: '🚫 banned by name',
  name_keyword_added: 'name ban keyword added',
  name_keyword_removed: 'name ban keyword removed',
};
/** Events whose reason field is a risk-control keyword, shown to admins next to the event. */
const KEYWORD_EVENTS = new Set(['risk_deleted', 'risk_muted', 'risk_banned', 'keyword_added', 'keyword_removed', 'name_banned', 'name_keyword_added', 'name_keyword_removed']);
dayjs.extend(utc);
dayjs.extend(timezone);

/** "11-10 15:22" in the group's time zone. */
export function formatTime(ms: number, zone: string): string {
  return dayjs(ms).tz(zone).format('MM-DD HH:mm');
}

const REVIEW_REASONS: Record<string, string> = {
  attempts_exhausted: 'Failed the check twice',
  challenge_expired: 'Ran out of time',
  expired: 'Ran out of time',
  help_requested: 'Asked for help',
  raid_mode: 'Joined during raid mode',
  render_failed: 'The bot could not build the check',
  group_paused: 'The guard was paused mid-check',
  user_deleted_data: 'Deleted their data mid-check',
  bot_rights_missing: 'The bot lost its admin rights',
  approval_budget: 'Too many approvals at once',
};
function ago(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 1) return adminText("just now");
  if (min < 60) return adminText("{0} min ago", min);
  const h = Math.round(min / 60);
  return h < 48 ? adminText("{0} h ago", h) : adminText("{0} d ago", Math.round(h / 24));
}


/** Read-only reporting after Admin has established the caller's group scope. */
export class AdminReports {
  constructor(
    private readonly store: Pick<Store, 'listAudit' | 'settingsOf' | 'countByState' | 'reviewQueue' | 'countRiskKeywords' | 'countNameKeywords'>,
    private readonly tg: Pick<Tg, 'memberName'>,
    private readonly authority: Pick<Authority, 'botRights'>,
    private readonly ui: AdminPresentation,
    private readonly clock: Clock,
  ) {}

  private say: AdminPresentation['say'] = (...args) => this.ui.say(...args);
  private button: AdminPresentation['button'] = (...args) => this.ui.button(...args);
  private label: AdminPresentation['label'] = group => this.ui.label(group);

  /** Names are looked up from Telegram at the moment of display and are never stored. */
  private async lookupUsers(groupId: number, ids: Iterable<number>): Promise<Map<number, { name: string; username?: string }>> {
    const out = new Map<number, { name: string; username?: string }>();
    for (const id of new Set(ids)) {
      const who = await this.tg.memberName(groupId, id).catch(() => undefined);
      if (who) out.set(id, who);
    }
    return out;
  }

  /** Recent events, newest first: time, what happened, and the people involved as clickable names. */
  async audit(userId: number, chatId: number, group: GroupRow): Promise<void> {
    const rows = this.store.listAudit(group.chat_id, 20);
    const head = `📜 <b>${esc(this.label(group))}</b>`;
    if (rows.length === 0) {
      await this.say(chatId, adminText("{0}\nNo events yet.", head), undefined, true);
      return;
    }
    const people = await this.lookupUsers(
      group.chat_id,
      rows.flatMap((r) => [r.actor_user_id, r.subject_user_id]).filter((x): x is number => x !== null),
    );
    const name = (id: number) => userLink(id, people.get(id));
    const zone = this.store.settingsOf(group).timezone;
    const stamp = (ms: number) => formatTime(ms, zone);
    const lines = rows.map((r) => {
      const event = esc(adminText(AUDIT_LABELS[r.action] ?? r.action.replace(/_/g, ' '))) + (KEYWORD_EVENTS.has(r.action) ? ` “${esc(r.reason_code)}”` : '');
      const subject = r.subject_user_id ?? r.actor_user_id;
      const by = r.subject_user_id !== null && r.actor_user_id !== null && r.actor_user_id !== r.subject_user_id;
      return `<code>${stamp(r.created_at)}</code> ${event}${subject !== null ? ` · ${name(subject)}` : ''}${by ? adminText(" · by {0}", name(r.actor_user_id!)) : ''}${subject !== null ? adminText("\nUser ID: <code>{0}</code>", subject) : ''}${by ? adminText(" · Admin ID: <code>{0}</code>", r.actor_user_id!) : ''}`;
    });
    await this.say(chatId, [adminText("{0}: last {1} events", head, rows.length), `🕒 ${esc(zone)}`, '', ...lines].join('\n'), undefined, true);
  }

  /** One status card per group: indicators, request counts and shortcut buttons. */
  async statusCard(userId: number, group: GroupRow): Promise<{ text: string; rows: Button[][] }> {
    const gid = group.chat_id;
    const c = this.store.countByState(gid);
    const light = (ok: boolean) => (ok ? '🟢' : '🔴');
    let mute = adminText("⚪ unknown");
    let requests = adminText("⚪ unknown");
    let deletes = adminText("⚪ unknown");
    const settings = this.store.settingsOf(group);
    const keywordCount = this.store.countRiskKeywords(gid);
    const nameCount = this.store.countNameKeywords(gid);
    try {
      const r = await this.authority.botRights(gid);
      mute = r.restrict ? adminText("🟢 ready") : adminText("🔴 missing “Ban users” right");
      requests = r.invite ? adminText("🟢 ready") : adminText("⚪ not enabled");
      const needsDelete = settings.riskControl && keywordCount > 0;
      deletes = r.delete ? adminText("🟢 ready") : needsDelete ? adminText("🔴 missing “Delete messages” right") : adminText("⚪ not granted");
    } catch {
      // Telegram could not be reached; the card still shows what is stored.
    }
    const waiting = c.manual_review ?? 0;
    const paused = group.paused_reason ? ` (${esc(adminText(group.paused_reason))})` : '';
    // Telegram HTML: bold headings, no indentation.
    const text = [
      `<b>🛡 ${esc(this.label(group))}</b>`,
      '',
      adminText("{0} <b>Guard:</b> {1}", light(group.enabled === 1), group.enabled ? adminText('on') : adminText("off{0}", paused)),
      group.raid_mode ? adminText("🚨 <b>Raid mode:</b> ON: no automatic approvals") : adminText("⚪ <b>Raid mode:</b> off"),
      '',
      adminText("<b>Bot rights</b>"),
      adminText("Mute new joiners: {0}", mute),
      adminText("Join requests: {0}", requests),
      adminText("Delete risky messages: {0}", deletes),
      '',
      adminText("🛡 <b>Risk control:</b> {0} · {1} keyword{2} · {3} name ban{4}", settings.riskControl ? adminText('on') : adminText('off'), keywordCount, keywordCount === 1 ? '' : 's', nameCount, nameCount === 1 ? '' : 's'),
      '',
      adminText("<b>Members checked</b>"),
      adminText("⏳ In progress: <b>{0}</b>", (c.pending ?? 0) + (c.challenging ?? 0)),
      adminText("👀 Waiting for review: <b>{0}</b>", waiting),
      adminText("✅ Passed: <b>{0}</b>", c.approved ?? 0),
      adminText("🚫 Declined: <b>{0}</b>", c.declined ?? 0),
      adminText("↪️ Left or handled by others: <b>{0}</b>", c.external_resolution ?? 0),
      '',
      `<code>XM Gatekeeper v${esc(botPkg.version)}</code>`,
    ].join('\n');
    const go = (label: string, to: string) => this.button(userId, label, { op: 'st', chat: gid, to });
    const rows: Button[][] = [
      [go(adminText("👀 Review{0}", waiting ? ` (${waiting})` : ''), 'review'), go(adminText("⚙️ Settings"), 'settings')],
      [go(group.raid_mode ? adminText("✅ End raid mode") : adminText("🚨 Start raid mode"), 'raid'), go(adminText("📜 Audit log"), 'audit')],
      [go(adminText("🔄 Refresh"), 'refresh')],
    ];
    return { text, rows };
  }

  async review(userId: number, chatId: number, group: GroupRow): Promise<void> {
    const gid = group.chat_id;
    const queue = this.store.reviewQueue(gid, 10);
    const counts = this.store.countByState(gid);
    const name = `<b>${esc(this.label(group))}</b>`;
    if (queue.length === 0) {
      const busy = (counts.pending ?? 0) + (counts.challenging ?? 0);
      await this.say(chatId, adminText("✅ {0}\nNobody is waiting for review.{1}", name, busy ? adminText("\n⏳ Being checked right now: <b>{0}</b>", busy) : ''), undefined, true);
      return;
    }
    const total = counts.manual_review ?? queue.length;
    await this.say(
      chatId,
      adminText("👀 {0}\n<b>{1}</b> waiting for review{2}", name, total, total > queue.length ? adminText(": showing the oldest {0}", queue.length) : ''),
      undefined,
      true,
    );
    const now = this.clock.now();
    const people = await this.lookupUsers(gid, queue.map((r) => r.user_id));
    for (const r of queue) {
      const u = people.get(r.user_id);
      const member = r.kind === 'member';
      const lines = [
        `👤 <b>${userLink(r.user_id, u)}</b>`,
        adminText("{0}User ID: <code>{1}</code>", u?.username ? `@${esc(u.username)}\n` : '', r.user_id),
        '',
        `${member ? adminText("🔇 Joined, muted") : adminText("📨 Join request")} · ${ago(now - r.request_date)}`,
        `❓ ${esc(adminText(REVIEW_REASONS[r.reason_code ?? ''] ?? (r.reason_code ?? 'unknown').replace(/_/g, ' ')))}`,
      ];
      await this.say(
        chatId,
        lines.join('\n'),
        [
          [
            this.button(userId, member ? adminText("✅ Unmute") : adminText("✅ Approve"), { op: 'approve', chat: gid, req: r.id, user: r.user_id }),
            this.button(userId, member ? adminText("🚫 Remove") : adminText("🚫 Decline"), { op: 'decline', chat: gid, req: r.id, user: r.user_id }),
          ],
          [this.button(userId, adminText("🔁 Let them try again"), { op: 'retry', chat: gid, req: r.id, user: r.user_id })],
        ],
        true,
      );
    }
  }

}

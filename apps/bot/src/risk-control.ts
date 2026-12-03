import { adminText } from './admin-locale';
import { RISK_BAN_AT, RISK_STRIKES, errorCode, log, type Clock } from '@guard/core';
import type { Store } from '@guard/database';
import { t } from '@guard/i18n';
import type { Authority } from './admin/authority';
import { classify, type Tg } from './telegram';

/** How long the "removed by risk control" notice stays in the group before the bot deletes it. */
export const RISK_NOTICE_TTL_MS = 60_000;
const RIGHTS_ALERT_INTERVAL_MS = 3_600_000;
/** A join, its service message and a first post arrive together; act once per person in this window. */
const NAME_BAN_DEDUPE_MS = 10 * 60_000;

/** Where a name-ban hit came from: a join request, a member who just joined, or a group message. */
export type NameHit = { kind: 'request' } | { kind: 'member' } | { kind: 'message'; messageId: number };

type RiskStore = Pick<Store, 'getGroup' | 'settingsOf' | 'audit' | 'scheduleReviewNotice' | 'getState' | 'setState' | 'recordRiskStrike'>;

/**
 * Acts on a group message that intake matched against a risk-control keyword. The message is
 * always deleted. Then strikes escalate: strikes 1 and 2 warn and mute (1 h, then 24 h); strike 3
 * bans, which removes the person from the group. Each counted strike posts one notice naming the
 * sender that deletes itself after a minute. Group administrators are exempt. The message text
 * was never stored; only the keyword that matched is known here.
 */
export class RiskControl {
  /** chat:user → when the bot last banned them by name (in memory; a repeat ban after restart is harmless). */
  private readonly recentNameBans = new Map<string, number>();

  constructor(
    private readonly store: RiskStore,
    private readonly tg: Pick<Tg, 'deleteMessage' | 'sendGroupPrompt' | 'mute' | 'ban' | 'decline'>,
    private readonly authority: Pick<Authority, 'admins'>,
    private readonly clock: Clock,
    private readonly notifyAdmins: (chatId: number, text: string | (() => string)) => Promise<void>,
  ) {}

  async onHit(chatId: number, userId: number, messageId: number, keyword: string): Promise<void> {
    const group = this.store.getGroup(chatId);
    if (!group || !group.enabled) return;
    const settings = this.store.settingsOf(group);
    if (!settings.riskControl) return;
    // Admins are exempt. If Telegram cannot be asked right now, act anyway: spam removal wins.
    const admins = await this.authority.admins(chatId, false).catch(() => undefined);
    if (admins?.some((a) => a.userId === userId)) return;

    const now = this.clock.now();
    try {
      await this.tg.deleteMessage(chatId, messageId);
    } catch (e) {
      const err = classify(e);
      if (/message to delete not found/i.test(err.message)) return; // already gone
      if (err.kind === 'forbidden' || /can't be deleted|not enough rights/i.test(err.message)) {
        await this.alertMissingRight(chatId, settings.label || String(chatId), now);
        return;
      }
      log('warn', 'risk_delete_failed', { kind: err.kind, error: errorCode(e) });
      return;
    }
    this.store.audit(chatId, null, userId, 'risk_deleted', keyword, now);
    log('info', 'risk_deleted', { chat: chatId });

    // Messages sent in a burst before the first mute took effect count as one strike.
    const strike = this.store.recordRiskStrike(chatId, userId, now);
    if (!strike.counted) return;
    const label = settings.label || String(chatId);
    const locale = settings.helpLocale;
    let text: string;
    try {
      if (strike.count >= RISK_BAN_AT) {
        await this.tg.ban(chatId, userId);
        this.store.audit(chatId, null, userId, 'risk_banned', keyword, now);
        await this.notifyAdmins(chatId, () => adminText("🚫 {0}: banned user {1} after repeated keyword matches.", label, userId));
        return;
      } else {
        const step = RISK_STRIKES[Math.min(strike.count, RISK_STRIKES.length) - 1]!;
        await this.tg.mute(chatId, userId, Math.floor(now / 1000) + step.muteSec);
        this.store.audit(chatId, null, userId, 'risk_muted', `${keyword} · strike ${strike.count}`, now);
        text = t(locale, 'risk.warned', { strike: strike.count, duration: t(locale, strike.count === 1 ? 'risk.dur.1' : 'risk.dur.2') });
      }
    } catch (e) {
      const err = classify(e);
      log('warn', 'risk_escalation_failed', { kind: err.kind, error: errorCode(e) });
      if (err.kind === 'forbidden' || /not enough rights/i.test(err.message)) {
        await this.alertMissing(chatId, label, now, 'nobanright', () => adminText("⚠️ {0}: risk control deleted a message but could not mute or ban its sender. Give me the \"Ban users\" admin right.", label));
      }
      text = t(locale, 'risk.removed');
    }
    try {
      const notice = await this.tg.sendGroupPrompt(chatId, userId, text, { inline_keyboard: [] });
      this.store.scheduleReviewNotice(chatId, notice, now + RISK_NOTICE_TTL_MS);
    } catch (e) {
      log('warn', 'risk_notice_failed', { kind: classify(e).kind });
    }
  }

  /**
   * Someone whose name contains one of the group's name-ban keywords asked to join, joined or
   * posted. They are banned at once (no strikes, no group notice — a notice would repeat the
   * spam name). A join request is declined first; a message is deleted. Returns false when the
   * bot did not ban (risk control off, an administrator, or no "Ban users" right), so the caller
   * continues with the normal flow.
   */
  async onNameHit(chatId: number, userId: number, keyword: string, hit: NameHit): Promise<boolean> {
    const group = this.store.getGroup(chatId);
    if (!group || !group.enabled) return false;
    const settings = this.store.settingsOf(group);
    if (!settings.riskControl) return false;
    const admins = await this.authority.admins(chatId, false).catch(() => undefined);
    if (admins?.some((a) => a.userId === userId)) return false;

    const now = this.clock.now();
    const label = settings.label || String(chatId);
    const dedupeKey = `${chatId}:${userId}`;
    for (const [k, at] of this.recentNameBans) if (now - at >= NAME_BAN_DEDUPE_MS) this.recentNameBans.delete(k);
    const recent = this.recentNameBans.has(dedupeKey);
    if (!recent) {
      if (hit.kind === 'request') await this.tg.decline(chatId, userId).catch(() => undefined); // may already be handled
      try {
        await this.tg.ban(chatId, userId);
      } catch (e) {
        const err = classify(e);
        log('warn', 'name_ban_failed', { kind: err.kind, error: errorCode(e) });
        if (err.kind === 'forbidden' || /not enough rights/i.test(err.message)) {
          await this.alertMissing(chatId, label, now, 'nonamebanright', () => adminText("⚠️ {0}: someone whose name is on the /bannames list joined or posted, but I could not ban them. Give me the \"Ban users\" admin right.", label));
        }
        if (hit.kind === 'message') await this.tg.deleteMessage(chatId, hit.messageId).catch(() => undefined);
        return false;
      }
      this.recentNameBans.set(dedupeKey, now);
      this.store.audit(chatId, null, userId, 'name_banned', keyword, now);
      await this.notifyAdmins(chatId, () => adminText("🚫 {0}: banned user {1} for a name keyword match.", label, userId));
      log('info', 'name_banned', { chat: chatId, via: hit.kind });
    }
    if (hit.kind === 'message') await this.tg.deleteMessage(chatId, hit.messageId).catch(() => undefined);
    return true;
  }

  private alertMissingRight(chatId: number, label: string, now: number): Promise<void> {
    return this.alertMissing(chatId, label, now, 'nodelete',
      () => adminText("⚠️ {0}: a message matched a risk-control keyword but I could not delete it. Give me the \"Delete messages\" admin right, or turn risk control off in /keywords.", label));
  }

  /** One warning per problem per group per hour. */
  private async alertMissing(chatId: number, _label: string, now: number, kind: string, text: () => string): Promise<void> {
    const key = `${kind}:${chatId}`;
    if (now - Number(this.store.getState(key) ?? '0') < RIGHTS_ALERT_INTERVAL_MS) return;
    this.store.setState(key, String(now));
    await this.notifyAdmins(chatId, text);
  }
}

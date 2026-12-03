import { adminText, adminLocale } from '../admin-locale';
import { applySetting, languageLabel, type Clock, type GroupSettings, type Role } from '@guard/core';
import type { GroupRow, Store } from '@guard/database';
import type { Button, Tg } from '../telegram';
import { SETTING_MENU } from './settings-menu';
import { CONFIRM_TTL_MS, type AdminPresentation } from './presentation';

type SettingsStore = Pick<Store, 'settingsOf' | 'getGroup' | 'updateSettings' | 'countRiskKeywords' | 'countNameKeywords'>;

/** Editing/presentation only. Admin authenticates scope and consumes tokens before delegation. */
export class GroupSettingsEditor {
  constructor(
    private readonly store: SettingsStore,
    private readonly tg: Pick<Tg, 'editMessage'>,
    private readonly clock: Clock,
    private readonly ui: AdminPresentation,
  ) {}

  private say: AdminPresentation['say'] = (...args) => this.ui.say(...args);
  private button: AdminPresentation['button'] = (...args) => this.ui.button(...args);
  private label: AdminPresentation['label'] = group => this.ui.label(group);

  private settingError(error: string): string {
    const range = /^(\w+) must be an integer from (\d+) to (\d+)$/.exec(error);
    if (range) return adminText('{0} must be an integer from {1} to {2}', this.settingLabel(range[1]!), range[2], range[3]);
    if (error.startsWith('helpLocale must be one of ')) return adminText('helpLocale must be one of {0}', 'zh-TW, zh-CN, en');
    return adminText(error);
  }

  private settingLabel(key: string): string {
    return adminText(SETTING_MENU.find(item => item.key === key)?.label ?? key);
  }

  private settingValue(group: GroupRow, key: keyof GroupSettings): string {
    const v = this.store.settingsOf(group)[key];
    if (key === 'helpLocale') return languageLabel(String(v));
    return typeof v === 'boolean' ? (v ? adminText('on') : adminText('off')) : String(v);
  }
  /** Main settings panel: one button per setting showing its current value. */
  private settingsPanel(userId: number, group: GroupRow): { text: string; rows: Button[][] } {
    const gid = group.chat_id;
    const settings = this.store.settingsOf(group);
    const rows: Button[][] = SETTING_MENU.filter(m => m.key !== 'attemptWindowMin').map((m) => [
      this.button(userId, m.key === 'attempts'
        ? adminText("Picture attempt limit: {0} per {1} min", settings.attempts, settings.attemptWindowMin)
        : `${adminText(m.label)}: ${this.settingValue(group, m.key)}${adminText(m.unit)}`, { op: 'set', chat: gid, k: m.key }),
    ]);
    rows.push([this.button(userId, adminText("🛡 Risk-control keywords: {0}, {1}", settings.riskControl ? adminText('on') : adminText('off'), this.store.countRiskKeywords(gid)), { op: 'kw', chat: gid })]);
    rows.push([this.button(userId, adminText("🚫 Name ban list: {0}, {1}", settings.riskControl ? adminText('on') : adminText('off'), this.store.countNameKeywords(gid)), { op: 'nk', chat: gid })]);
    if (group.enabled) rows.push([this.button(userId, adminText("⏸ Pause guard"), { op: 'pause', chat: gid })]);
    const text = [
      adminText("Settings for {0}", this.label(group)),
      adminText("Guard: {0} · Raid mode: {1}", group.enabled ? adminText("ENABLED") : adminText("OFF{0}: enable via /setup", group.paused_reason ? ` (${adminText(group.paused_reason)})` : ''), group.raid_mode ? adminText('ON') : adminText('off')),
      '',
      adminText("Stage time limits: Cap and the picture stage have separate deadlines. Retrying does not restart the picture timer."),
      '',
      adminText("Picture attempt limit: {0} per {1} min for each person in this group, including rejoining. This is a rate limit, not extra time to verify.", settings.attempts, settings.attemptWindowMin),
      '',
      adminText("Tap a setting to change it."),
    ].join('\n');
    return { text, rows };
  }
  /** Sub-panel: the values offered for one setting. */
  private settingOptions(userId: number, group: GroupRow, key: string): { text: string; rows: Button[][] } {
    const gid = group.chat_id;
    const m = SETTING_MENU.find((x) => x.key === key);
    if (!m) return this.settingsPanel(userId, group);
    const current = this.settingValue(group, m.key);
    const buttons = m.options.map((o) => {
      const display = key === 'helpLocale' ? languageLabel(o) : adminText(o);
      return this.button(userId, `${display === current ? '✅ ' : ''}${display}${adminText(m.unit)}`, { op: 'setv', chat: gid, k: key, v: o });
    });
    const rows: Button[][] = [];
    const perRow = m.perRow ?? 3;
    for (let i = 0; i < buttons.length; i += perRow) rows.push(buttons.slice(i, i + perRow));
    if (key === 'attempts' || key === 'attemptWindowMin') {
      const settings = this.store.settingsOf(group);
      const other = key === 'attempts' ? 'attemptWindowMin' : 'attempts';
      const label = key === 'attempts' ? adminText("Counting period: {0} min", settings.attemptWindowMin) : adminText("Maximum picture attempts: {0}", settings.attempts);
      rows.push([this.button(userId, label, { op: 'set', chat: gid, k: other })]);
    }
    rows.push([this.button(userId, adminText("← Back"), { op: 'setm', chat: gid })]);
    const hint = key === 'attempts' || key === 'attemptWindowMin'
      ? adminText("\n\nCounts picture attempts by the same person in this group during the preceding period, including rejoining. It does not extend either stage deadline.")
      : key === 'timezone' ? adminText("\n\nAny other zone: /settings timezone Europe/Paris (IANA name).") : '';
    return { text: adminText("{0}\n{1}: {2}{3}\n\nChoose a new value:{4}", this.label(group), adminText(m.label), current, adminText(m.unit), hint), rows };
  }

  async settings(userId: number, chatId: number, s: { group: GroupRow; role: Role }, args: string): Promise<void> {
    const now = this.clock.now();
    const current = this.store.settingsOf(s.group);
    const [key, ...rest] = args.split(/\s+/).filter(Boolean);
    if (!key) {
      const panel = this.settingsPanel(userId, s.group);
      await this.say(chatId, panel.text, panel.rows);
      return;
    }
    if (key === 'pause') {
      await this.say(chatId, adminText("Pause the guard? New join requests will be ignored and stay in Telegram's pending list."), [
        [this.button(userId, adminText("Yes, pause"), { op: 'pause2', chat: s.group.chat_id }, CONFIRM_TTL_MS)],
      ]);
      return;
    }
    if (key === 'remove') {
      if (s.role !== 'owner') {
        await this.say(chatId, adminText("Only the group owner can remove the group."));
        return;
      }
      await this.say(chatId, adminText("Remove {0} from the bot and delete its stored requests, grants and settings?", this.label(s.group)), [
        [this.button(userId, adminText("Yes, remove"), { op: 'remove2', chat: s.group.chat_id }, CONFIRM_TTL_MS)],
      ]);
      return;
    }
    const change = applySetting(current, key, rest.join(' '));
    if (!change.ok) {
      await this.say(chatId, adminText("Not changed: {0}.", this.settingError(change.error)));
      return;
    }
    this.store.updateSettings(s.group.chat_id, change.settings, userId, key, now);
    await this.say(chatId, adminText("Updated {0}. New challenges use the new policy.", adminLocale.getStore()?.startsWith('zh') ? this.settingLabel(key) : key));
  }

  async onAction(userId: number, chatId: number, p: Record<string, string | number>, group: GroupRow, now: number, messageId?: number): Promise<string | undefined> {
    const groupId = group.chat_id;
    let toast: string | undefined;
    if (p.op === 'setv') {
      const change = applySetting(this.store.settingsOf(group), String(p.k), String(p.v));
      if (!change.ok) return adminText("Not changed: {0}.", this.settingError(change.error));
      this.store.updateSettings(groupId, change.settings, userId, String(p.k), now);
      group = this.store.getGroup(groupId)!;
      toast = adminText("Saved");
    }
    const panel = p.op === 'set' ? this.settingOptions(userId, group, String(p.k)) : this.settingsPanel(userId, group);
    // The panel is edited in place; if that is not possible it is sent as a new message.
    const edited =
      messageId !== undefined &&
      (await this.tg.editMessage(chatId, messageId, panel.text, { inline_keyboard: panel.rows }).then(() => true, () => false));
    if (!edited) await this.say(chatId, panel.text, panel.rows);
    return toast;
  }
}

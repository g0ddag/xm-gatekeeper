import { test, expect } from 'bun:test';
import { adminLocale, adminText } from '../apps/bot/src/admin-locale';
import { enrol, harness, GROUP, OWNER } from './helpers';

test('administrators receive status panels and alerts in their own languages', async () => {
  const h = harness();
  enrol(h);
  for (const [locale, label] of [['zh-TW','機械人權限'], ['zh-CN','机器人权限'], ['en','Bot rights']] as const) {
    h.store.setLocale(OWNER,locale,h.clock.now());
    await adminLocale.run(locale, () => h.admin.status(OWNER,OWNER));
    expect(h.tg.lastText(OWNER)).toContain(label);
  }
  const second = OWNER+1;
  h.store.syncAdmins(GROUP,[OWNER,second],h.clock.now());
  h.store.recordExplicitStart(OWNER,OWNER,h.clock.now());
  h.store.recordExplicitStart(second,second,h.clock.now());
  h.store.setLocale(second,'zh-CN',h.clock.now());
  await h.v.notifyAdmins(GROUP, () => adminText('🚫 Banned {0}.','Agent'));
  expect(h.tg.lastText(OWNER)).toBe('🚫 Banned Agent.');
  expect(h.tg.lastText(second)).toBe('🚫 已封禁 Agent。');
});

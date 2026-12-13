import { renderCapPage } from '../apps/bot/src/cap-page/page';
import { mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
const output = process.argv[2];
if (!output) throw Error('Provide an output directory');
mkdirSync(output, {recursive:true});
const html = renderCapPage('.').replace('<script src="https://telegram.org/js/telegram-web-app.js"></script>', '');
copyFileSync(join(dirname(import.meta.resolve('cap-widget').replace('file://','')), 'cap.min.js'), join(output,'widget.js'));
for (const emblem of ['emblem-0.png','emblem-1.png']) copyFileSync(join(import.meta.dir,'../apps/bot/src/cap',emblem), join(output,emblem));
// The faction check draws either emblem at random, so both draws are captured: neither faction is shown alone
for (const [name,locale] of [['home','en'],['faction','zh-TW'],['faction-enlightened','zh-TW'],['cap','zh-CN']] as const) {
  const draw = name==='faction-enlightened' ? 1 : 0;
  const faction = draw ? 'Enlightened' : 'Resistance';
  const fixture = `<script>
    localStorage.clear();
    window.Telegram={WebApp:{initData:${JSON.stringify(name==='home'?'':'start_param=cap_demo')},initDataUnsafe:{user:{language_code:${JSON.stringify(locale)}}},colorScheme:'dark',ready(){},onEvent(){},close(){}}};
    window.fetch=async(url,options)=>Response.json(url.endsWith('/session') ? {needsFactionAnswer:${name.startsWith('faction')} && (JSON.parse(options.body).factionName??'').trim().toLowerCase()!==${JSON.stringify(faction.toLowerCase())},emblem:'emblem-${draw}.png',displayName:${JSON.stringify(faction)},ticket:'demo'} : {});
  </script>`;
  await Bun.write(join(output,name+'.html'),html.replace('<script>',fixture+'<script>'));
}

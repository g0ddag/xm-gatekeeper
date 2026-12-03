/** Browser entry point. No imports/exports: compiled once to a classic inline script by controller.ts. */
function mountCapPage(base: string): void {
  interface TelegramApp {
    initData: string;
    colorScheme?: string;
    ready(): void;
    onEvent?(event: string, handler: () => void): void;
    openTelegramLink?(url: string): void;
    close(): void;
  }
  interface CapBrowser {
    Telegram?: { WebApp?: TelegramApp };
    CAP_SILENT?: boolean;
    CAP_CUSTOM_HASHWX_URL?: string;
    CAP_PAKO_URL?: string;
    CAP_CUSTOM_FETCH?: (url: string, options?: RequestInit) => Promise<Response>;
  }
  interface Session { locale?: string; needsFactionAnswer?: boolean; emblem?: string; displayName?: string; passed?: boolean; ticket?: string; returnUrl?: string }
  interface PictureStatus { state: 'waiting' | 'ready' | 'review' | 'finished' | 'removed'; returnUrl?: string }

  const browser = window as unknown as CapBrowser;
  const element = (id: string): HTMLElement => {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Missing page element: ${id}`);
    return node;
  };
  const status = element('status');
  const close = element('close');
  const app = browser.Telegram?.WebApp;
  app?.ready();
  const theme = () => {
    document.documentElement.dataset.theme = app?.colorScheme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  };
  theme();
  app?.onEvent?.('themeChanged', theme);

  const messages: Record<string, readonly [string, string]> = {
    "Language": ["語言", "语言"],
    "Welcome, Agent.": ["探員，歡迎加入！", "特工，欢迎你。"],
    "Your next link awaits.": ["準備好建立下一條連線了嗎？", "准备建立下一条连线。"],
    "COMMUNITY VERIFICATION": ["社群驗證", "社群验证"],
    "Welcome to XM Gatekeeper": ["歡迎使用 XM Gatekeeper", "欢迎使用 XM Gatekeeper"],
    "A quick verification for your Ingress community. Tap Verify in your group to begin. Already verified? You’re ready to connect.": ["請按群組訊息內的「開始驗證」。已通過驗證的探員可直接在群組發言。", "请点选群组中的验证按钮开始。已完成验证的特工可以直接参与群组。"],
    "Built for Ingress communities. Unofficial; not affiliated with Niantic Spatial.": ["這是 Ingress 社群的非官方工具，與 Niantic Spatial 無關。", "这是 Ingress 社群的非官方工具，与 Niantic Spatial 无关。"],
    "1 · Browser check": ["1 · 瀏覽器檢查", "1 · 浏览器检查"],
    "2 · Picture question": ["2 · 圖片驗證", "2 · 图片验证"],
    "Back to chat": ["返回對話", "返回对话"],
    "Verification steps": ["驗證步驟", "验证步骤"],
    "Verification status": ["驗證狀態", "验证状态"],
    "Preparing verification": ["正在準備驗證", "正在准备验证"],
    "XM Gatekeeper verification": ["XM Gatekeeper 入群驗證", "XM Gatekeeper 入群验证"],
    "MEMBERSHIP VERIFICATION": ["入群驗證", "入群验证"],
    "Verify your access, Agent.": ["探員，請完成入群驗證。", "特工，请完成入群验证。"],
    "Verifying your Telegram account…": ["正在核對你的 Telegram 帳戶…", "正在确认你的 Telegram 账号…"],
    "After the browser check, we’ll prepare your six-choice picture check. You’ll return to Telegram automatically when your question is ready.": ["完成瀏覽器檢查後，請在 Telegram 回答圖片題。題目準備好後，此頁會自動帶你返回對話。", "完成浏览器检查后，系统会准备六选一图片题。题目就绪后将自动返回 Telegram。"],
    "Need assistance? Return to your verification message and select “I need help”.": ["需要幫忙？請返回 Telegram，在驗證訊息下按「聯絡管理員」。", "需要协助？请返回验证消息，点选求助按钮。"],
    "Open this check using the Verify button in your group or the bot.": ["請在群組或與機械人的對話中按「開始驗證」。", "请点选群组或机器人对话中的验证按钮开始。"],
    "Verification is busy. Please return to Telegram and try again shortly.": ["系統繁忙，請返回 Telegram，稍後再試。", "目前验证繁忙，请返回 Telegram 并稍后再试。"],
    "This check expired or does not belong to your account. Return to the bot to continue.": ["這次驗證已過期，或是為其他帳戶而設。請返回 Telegram 重新開始驗證。", "此验证已逾时或不属于你的账号。请返回机器人对话继续。"],
    "Type the faction name shown below.": ["請照樣輸入以下陣營的英文名稱。", "请按下方示例输入阵营的英文名称。"],
    "Faction name": ["陣營名稱", "阵营名称"],
    "Submit answer": ["提交答案", "提交答案"],
    "Incorrect answer. Try again.": ["答錯了，請再試一次。", "答案有误，请再试一次。"],
    "Please reopen verification from Telegram.": ["請從 Telegram 重新開啟驗證。", "请从 Telegram 重新开启验证。"],
    "Browser check complete. Preparing your picture question…": ["瀏覽器檢查已完成，正在準備圖片題…", "浏览器检查已完成，正在准备图片题…"],
    "Your picture question is ready. Returning to Telegram…": ["圖片題已準備好，正在返回 Telegram…", "图片题已就绪，正在返回 Telegram…"],
    "Verification was not completed. Please join again to retry.": ["驗證未完成，請重新入群再試。", "验证未完成，请重新入群再试。"],
    "Your verification is complete.": ["你已完成驗證。", "你已完成验证。"],
    "Administrator assistance is required. Please return to Telegram for help.": ["請返回 Telegram 聯絡群組管理員。", "需要管理员协助，请返回 Telegram 求助。"],
    "Please return to the bot and reopen verification.": ["請返回與機械人的對話，再按驗證按鈕。", "请返回机器人对话并重新开启验证。"],
    "Preparing your question is taking longer than expected. You can return to Telegram; your question will appear as soon as it is ready.": ["準備題目需時。你可以先返回 Telegram，稍後便會收到圖片題。", "题目准备时间较长。你可以先返回 Telegram，题目就绪后便会出现。"],
    "Complete the browser check below to continue.": ["請按下方按鈕完成瀏覽器檢查。", "请完成下方的浏览器检查以继续。"],
    "Could not load the check. Please return to the bot and try again.": ["未能載入驗證頁面。請返回與機械人的對話再試。", "无法加载验证。请返回机器人对话再试。"],
    "Verification is busy. We’ll retry automatically…": ["系統繁忙，正在重試…", "目前验证繁忙，系统将自动重试…"],
    "Verify you are human": ["進行真人驗證", "验证你是真人"],
    "Verifying…": ["驗證中…", "验证中…"],
    "Verified": ["已通過驗證", "已通过验证"],
    "Verification failed. Try again.": ["驗證失敗，請重試。", "验证失败，请重试。"],
    "Enable WebAssembly for faster verification": ["啟用 WebAssembly 可加快驗證速度", "启用 WebAssembly 可加快验证速度"],
    "Troubleshoot": ["疑難排解", "故障排查"],
    "Verification blocked by this page": ["此頁的安全設定阻止了驗證", "此页面阻挡了验证"],
  };
  const picker = element('language') as HTMLSelectElement;
  const stored = () => { try { return localStorage.getItem('guard-language'); } catch { return null; } };
  const preferred = stored() ?? (app as {initDataUnsafe?: {user?: {language_code?: string}}})?.initDataUnsafe?.user?.language_code ?? globalThis.navigator?.language ?? 'en';
  let locale = /^zh/i.test(preferred) ? (/hant|tw|hk|mo/i.test(preferred) ? 'zh-TW' : 'zh-CN') : 'en';
  const translate = (key: string) => locale === 'en' ? key : messages[key]![locale === 'zh-CN' ? 1 : 0];
  const labels = new Map<string, string>();
  const label = (id: string, key: string) => {
    labels.set(id, key);
    element(id).textContent = translate(key);
  };
  let widget: HTMLElement | undefined;
  const widgetLabels: Record<string,string> = {
    'initial-state':'Verify you are human', 'verify-aria-label':'Verify you are human',
    'verifying-label':'Verifying…', 'verifying-aria-label':'Verifying…', 'solved-label':'Verified',
    'verified-aria-label':'Verified', 'error-label':'Verification failed. Try again.',
    'error-aria-label':'Verification failed. Try again.', 'required-label':'Verify you are human',
    'group-aria-label':'Verification status', 'wasm-disabled':'Enable WebAssembly for faster verification',
    'troubleshooting-label':'Troubleshoot', 'csp-error-label':'Verification blocked by this page',
  };
  const renderLanguage = () => {
    document.documentElement.lang = locale === 'zh-TW' ? 'zh-HK' : locale;
    picker.value = locale;
    for (const [id,key] of labels) label(id,key);
    for (const [id,key] of Object.entries({language:'Language', steps:'Verification steps', card:'Verification status', progress:'Preparing verification'})) element(id).setAttribute('aria-label',translate(key));
    if (document.documentElement.dataset.view === 'verify') document.title = translate('XM Gatekeeper verification');
    if (widget) for (const [attr,key] of Object.entries(widgetLabels)) widget.setAttribute('data-cap-i18n-'+attr,translate(key));
  };
  for (const [id,key] of Object.entries({eyebrow:'COMMUNITY VERIFICATION', 'home-heading':'Welcome, Agent.', tagline:'Your next link awaits.', status:'Welcome to XM Gatekeeper', guidance:'A quick verification for your Ingress community. Tap Verify in your group to begin. Already verified? You’re ready to connect.',help:'Built for Ingress communities. Unofficial; not affiliated with Niantic Spatial.', close:'Back to chat','step-browser':'1 · Browser check','step-picture':'2 · Picture question'})) label(id,key);
  let explicitlyChanged = false;
  let languageWrite = Promise.resolve();
  let syncLanguage: (() => void) | undefined;
  picker.onchange = () => {
    explicitlyChanged = true;
    locale = picker.value;
    try { localStorage.setItem('guard-language',locale); } catch {}
    renderLanguage();
    syncLanguage?.();
  };
  renderLanguage();
  const setState = (text: string, loading = false, error = false) => {
    label('status',text);
    element('progress').hidden = !loading;
    element('card').classList.toggle('error', error);
  };
  const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
  const request = async (url: string, options: RequestInit = {}): Promise<Response> => {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
      if (response.status !== 429 || attempt >= 11) return response;
      const body = await response.clone().json().catch(() => ({})) as { reason?: string };
      if (!['busy', 'upload_busy'].includes(body.reason ?? '')) return response;
      setState('Verification is busy. We’ll retry automatically…', true);
      await delay(Math.min(3000, 500 * 2 ** Math.min(attempt, 3)) + Math.random() * 500);
    }
  };

  const launchParam = new URLSearchParams(app?.initData ?? '').get('start_param') ?? '';
  const directLaunch = launchParam.startsWith('cap_');
  let returnUrl: string | undefined;
  const returnToTelegram = () => {
    try {
      if (!directLaunch && returnUrl && app?.openTelegramLink) app.openTelegramLink(returnUrl);
    } catch {}
    setTimeout(() => { try { app?.close(); } catch {} }, 150);
  };
  close.onclick = returnToTelegram;

  async function verify(): Promise<void> {
    try {
      const requestId = directLaunch ? launchParam.slice(4) : new URLSearchParams(location.search).get('request');
      if (!requestId) { close.hidden = !app?.initData; return; }
      document.title = translate('XM Gatekeeper verification');
      document.documentElement.dataset.view = 'verify';
      label('eyebrow', 'MEMBERSHIP VERIFICATION');
      element('steps').hidden = false;
      labels.delete('home-heading'); labels.delete('tagline');
      label('heading', 'Verify your access, Agent.');
      setState('Verifying your Telegram account…', true);
      label('guidance', 'After the browser check, we’ll prepare your six-choice picture check. You’ll return to Telegram automatically when your question is ready.');
      label('help', 'Need assistance? Return to your verification message and select “I need help”.');
      if (!app?.initData) throw new Error('Open this check using the Verify button in your group or the bot.');
      const identity = { initData: app.initData, requestId };
      syncLanguage = () => {
        const body = JSON.stringify({...identity, locale});
        languageWrite = languageWrite.then(async () => {
          await request(base + '/language', {method:'POST', headers:{'Content-Type':'application/json'}, body});
        }).catch(() => undefined);
      };
      const response = await request(base + '/session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...identity, locale, explicitLanguage: explicitlyChanged }),
      });
      if (response.status === 429) throw new Error('Verification is busy. Please return to Telegram and try again shortly.');
      if (!response.ok) throw new Error('This check expired or does not belong to your account. Return to the bot to continue.');
      let session = await response.json() as Session;
      if (!explicitlyChanged && session.locale) {
        locale = session.locale === 'zh-HK' ? 'zh-TW' : session.locale;
        renderLanguage();
      }
      while (session.needsFactionAnswer) {
        setState('Type the faction name shown below.');
        const emblem = session.emblem;
        const displayName = session.displayName;
        if (!emblem || !displayName) throw new Error('Please reopen verification from Telegram.');
        const factionName = await new Promise<string>(resolve => {
          const form = document.createElement('form');
          const image = document.createElement('img');
          image.src = base + '/' + emblem;
          image.alt = '';
          const name = document.createElement('strong');
          name.textContent = displayName;
          name.id = 'faction-example';
          const prompt = document.createElement('label');
          prompt.id = 'faction-prompt';
          prompt.htmlFor = 'faction-name';
          const input = document.createElement('input');
          input.id = prompt.htmlFor;
          input.setAttribute('aria-describedby', name.id);
          input.required = true;
          input.maxLength = 32;
          input.autocomplete = 'off';
          input.spellcheck = false;
          const button = document.createElement('button');
          button.id = 'faction-submit';
          form.append(image, name, prompt, input, button);
          element('check').replaceChildren(form);
          label(prompt.id, 'Faction name');
          label(button.id, 'Submit answer');
          form.onsubmit = event => {
            event.preventDefault();
            if (!input.value.trim()) { input.focus(); return; }
            labels.delete(prompt.id);
            labels.delete(button.id);
            form.remove();
            resolve(input.value);
          };
        });
        await languageWrite;
        const reply = await request(base + '/session', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...identity, locale, explicitLanguage: explicitlyChanged, factionName }) });
        if (!reply.ok) throw new Error('Please reopen verification from Telegram.');
        session = await reply.json() as Session;
        if (session.needsFactionAnswer) label('guidance', 'Incorrect answer. Try again.');
      }
      label('guidance','After the browser check, we’ll prepare your six-choice picture check. You’ll return to Telegram automatically when your question is ready.');
      returnUrl = session.returnUrl;
      let finishing = false;

      const done = async () => {
        if (finishing) return;
        finishing = true;
        element('check').replaceChildren();
        close.hidden = false;
        setState('Browser check complete. Preparing your picture question…', true);
        element('step-browser').classList.remove('active');
        element('step-browser').removeAttribute('aria-current');
        element('step-picture').classList.add('active');
        element('step-picture').setAttribute('aria-current', 'step');
        for (let attempt = 0; attempt < 240; attempt++) {
          try {
            const response = await fetch(base + '/status', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(identity), signal: AbortSignal.timeout(8000),
            });
            if (response.ok) {
              const result = await response.json() as PictureStatus;
              if (result.state === 'ready') {
                returnUrl = result.returnUrl;
                setState('Your picture question is ready. Returning to Telegram…');
                setTimeout(returnToTelegram, 600);
                return;
              }
              if (result.state !== 'waiting') {
                setState(result.state === 'removed' ? 'Verification was not completed. Please join again to retry.' : result.state === 'finished' ? 'Your verification is complete.' : 'Administrator assistance is required. Please return to Telegram for help.');
                return;
              }
            } else if (response.status === 403) {
              setState('Please return to the bot and reopen verification.', false, true);
              return;
            }
          } catch {}
          await delay(1000);
        }
        setState('Preparing your question is taking longer than expected. You can return to Telegram; your question will appear as soon as it is ready.');
      };
      if (session.passed) { void done(); return; }
      browser.CAP_SILENT = true;
      browser.CAP_CUSTOM_HASHWX_URL = base + '/hashwx.wasm';
      browser.CAP_PAKO_URL = base + '/pako.js';
      browser.CAP_CUSTOM_FETCH = async (url, options = {}) => {
        await languageWrite;
        const response = await request(url, { ...options, headers: { ...options.headers, Authorization: 'Bearer ' + session.ticket } });
        if (url.endsWith('/redeem') && response.ok) {
          const result = await response.clone().json() as { success?: boolean; returnUrl?: string };
          if (result.success) returnUrl = result.returnUrl;
        }
        return response;
      };
      const script = document.createElement('script');
      script.src = base + '/widget.js';
      await new Promise<void>((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = reject;
        document.head.append(script);
      });
      widget = document.createElement('cap-widget');
      renderLanguage();
      widget.setAttribute('data-cap-api-endpoint', base + '/api/');
      widget.addEventListener('solve', () => { void done(); });
      setState('Complete the browser check below to continue.');
      element('check').append(widget);
    } catch (error) {
      const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
      setState(Object.hasOwn(messages,message) ? message : 'Could not load the check. Please return to the bot and try again.', false, true);
      close.hidden = false;
    }
  }
  void verify();
}

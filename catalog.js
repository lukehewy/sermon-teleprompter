// 新增讲章在此数组登记一次。id 与同目录下的 .js 文件名（不含扩展名）一致。
// 日期未知时填空字符串。scripture 沿用目录提供的经文或主题标签。
globalThis.SERMON_CATALOG = [
  {
        id: 'hs-better', title: '如何让圣灵在我们里面更好地工作', date: '2026-12-26', series: '认识圣灵系列',
        pages: 82, scripture: '约翰福音14:26 · 加拉太书5:25', keywords: ['圣灵', '完结篇', '定稿']
  },
  {
    id: 'hs-final', title: '如何让圣灵在我们里面更多地工作？', date: '2026-12-25', series: '认识圣灵系列',
    pages: 72, scripture: '以弗所书5:18-21', keywords: ['圣灵充满', '彼此顺服', '完结篇']
  },
  {
    id: 'christmas2026', title: '等了一辈子的人', date: '2026-12-20', series: '圣诞主日',
    pages: 0, scripture: '路加福音2:25-38', keywords: ['西面', '亚拿']
  },
  {
    id: 'cor14', title: '哥林多前书第十四章', date: '2026-11-18', series: '小组查经',
    pages: 63, scripture: '哥林多前书14章', keywords: ['造就', '方言', '先知讲道']
  },
  {
    id: 'hs5', title: '认识圣灵（五）：圣灵的工作（续二）', date: '2026-11-01', series: '认识圣灵系列',
    pages: 63, scripture: '圣灵', keywords: ['圣灵']
  },
  {
    id: 'hs4', title: '认识圣灵（四）：圣灵的工作（续）', date: '2026-10-18', series: '认识圣灵系列',
    pages: 62, scripture: '圣灵', keywords: ['圣灵']
  },
  {
    id: 'shengling-work', title: '圣灵的工作', date: '2026-10-12', series: '讲章7',
    pages: 36, scripture: '圣灵', keywords: ['圣灵']
  },
  {
    id: 'judges10', title: '士师记第十课：亚比米勒', date: '', series: '生命树查经班',
    pages: 21, scripture: '士师记', keywords: ['亚比米勒']
  },
  {
    id: 'judges11', title: '士师记第十一课：小士师与以色列民的叛逆', date: '', series: '生命树查经班',
    pages: 22, scripture: '士师记', keywords: ['士师记']
  },
  {
    id: 'judges12', title: '士师记第十二课：大能勇士耶弗他', date: '', series: '生命树查经班',
    pages: 21, scripture: '士师记', keywords: ['耶弗他']
  }
];

// 目录和阅读页共用。sw.js 通过 importScripts 取得上面的清单，无需复制文件名。
const Library = (() => {
  const items = globalThis.SERMON_CATALOG;
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
  const byDate = (a, b) => b.date.localeCompare(a.date);
  const byName = (a, b) => a.localeCompare(b, 'zh-CN', { numeric: true });
  const orders = {
    date: byDate,
    title: (a, b) => byName(a.title, b.title),
    series: (a, b) => byName(a.series, b.series) || byDate(a, b)
  };

  function search(query = '', series = '', order = 'date') {
    const terms = query.trim().split(/\s+/).map(normalize);
    return items.filter(item => {
      if (series && item.series !== series) return false;
      const fields = [item.title, item.date, item.scripture, item.series, ...item.keywords].map(normalize);
      return terms.every(term => fields.some(field => field.includes(term)));
    }).sort(orders[order]);
  }

  const prefix = 'sermon-tp:';
  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function recent() {
    const ids = read('recent', []);
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids)].map(id => items.find(item => item.id === id)).filter(Boolean).slice(0, 3);
  }

  function save(id, state) {
    try {
      localStorage.setItem(prefix + 'read:' + id, JSON.stringify(state));
      const ids = [id, ...recent().map(item => item.id).filter(other => other !== id)];
      localStorage.setItem(prefix + 'recent', JSON.stringify(ids.slice(0, 3)));
      return true;
    } catch {
      return false;
    }
  }
  return { items, search, recent, save, progress: id => read('read:' + id, {}) };
})();

// 在两页复用相同的按压时长、状态提示和更新流程。仅由页面调用。
function setupControls() {
  const bar = document.getElementById('toast');
  const update = document.getElementById('update');
  const label = document.getElementById('updateLabel');
  const timers = new WeakMap();
  let hideTimer;
  let leaving = false;
  let pendingNotice = false;
  const versionNotice = '有新版，点『检查更新』';

  function toast(message, duration = 1900) {
    if (leaving) return;
    clearTimeout(hideTimer);
    // 续读等即时反馈可能与后台更新同时抵达。先确认操作，再补显更新提醒。
    if (!bar.hidden && bar.textContent === versionNotice && message !== versionNotice) {
      pendingNotice = !checking && !applying;
    }
    bar.textContent = message;
    bar.hidden = false;
    if (duration) hideTimer = setTimeout(() => {
      bar.hidden = true;
      if (pendingNotice) announce();
    }, duration);
  }

  function press(button) {
    if (!button) return;
    clearTimeout(timers.get(button));
    button.classList.add('pressed');
    timers.set(button, setTimeout(() => button.classList.remove('pressed'), 600));
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (leaving) {
      event.stopImmediatePropagation();
      event.preventDefault();
    } else if (button) press(button);
  }, true);

  function navigate(url, message, button) {
    if (leaving) return;
    toast(message, 0);
    leaving = true;
    button.setAttribute('aria-busy', 'true');
    setTimeout(() => location.assign(url), 580);
  }
  // 浏览器从往返缓存恢复时，解除上一次跳转的锁。
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    leaving = false;
    bar.hidden = true;
    document.querySelectorAll('button[aria-busy]').forEach(b => b.removeAttribute('aria-busy'));
    if (registration?.waiting || newController) announce();
  });

  const sw = location.protocol === 'file:' ? null : navigator.serviceWorker;
  const directory = Boolean(document.getElementById('list'));
  const reloadKey = 'sermon-tp:directory-reload:v36';
  let controlled = Boolean(sw?.controller), newController = false, reloading = false;
  let registration, checking = false, applying = false;
  let resetTimer, applyTimer;

  function announce() {
    if (checking || applying || leaving) return;
    clearTimeout(resetTimer);
    update.classList.add('available');
    label.textContent = '检查更新';
    pendingNotice = !bar.hidden && bar.textContent !== versionNotice;
    if (!pendingNotice) toast(versionNotice, 6000);
  }

  function watch(reg) {
    registration = reg;
    if (reg.waiting && reg.active) announce();
    function observe() {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && reg.active) announce();
      });
    }
    observe();
    reg.addEventListener('updatefound', observe);
    return reg;
  }

  let registering;
  function getRegistration() {
    // 首次离线注册失败时，允许下次联网重试。
    return registering ??= sw.register('./sw.js', { updateViaCache: 'none' }).then(watch).catch(error => {
      registering = null;
      throw error;
    });
  }
  async function checkInBackground() {
    if (!sw || checking || applying || leaving) return;
    try {
      const reg = await getRegistration();
      await reg.update();
    } catch {
      // 离线时继续使用已缓存的版本，回到前台或联网后再试。
    }
  }
  checkInBackground();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkInBackground();
  });
  window.addEventListener('online', checkInBackground);

  function finish(message, detail = message) {
    clearTimeout(applyTimer);
    applying = checking = false;
    update.removeAttribute('aria-busy');
    label.textContent = message;
    toast(detail, 3000);
    resetTimer = setTimeout(() => { label.textContent = '检查更新'; }, 2200);
  }

  function reloadOnce() {
    if (reloading || leaving) return;
    reloading = true;
    clearTimeout(applyTimer);
    location.reload();
  }
  sw?.addEventListener('controllerchange', () => {
    // 首次安装的 claim 不属于升级。正在阅读时只让用户手动应用新版。
    if (!controlled) {
      controlled = true;
      return;
    }
    newController = true;
    if (applying) return reloadOnce();
    if (checking || leaving || reloading) return;
    if (directory) {
      try {
        if (!sessionStorage.getItem(reloadKey)) {
          sessionStorage.setItem(reloadKey, '1');
          return reloadOnce();
        }
      } catch {
        // 无法记录防循环标志时保留手动更新。
      }
    }
    announce();
  });

  function installed(worker) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => done(false), 15000);
      function done(ok) {
        clearTimeout(timer);
        worker.removeEventListener('statechange', changed);
        if (ok) resolve();
        else reject(new Error('安装未完成'));
      }
      function changed() {
        if (worker.state !== 'installing') done(worker.state !== 'redundant');
      }
      worker.addEventListener('statechange', changed);
      changed();
    });
  }

  update.addEventListener('click', async () => {
    if (checking || applying) {
      toast(applying ? '正在更新…' : '检查中…');
      return;
    }
    clearTimeout(resetTimer);
    checking = true;
    pendingNotice = false;
    update.setAttribute('aria-busy', 'true');
    label.textContent = '检查中…';
    toast('检查中…', 0);
    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      if (!sw) {
        return finish('无法检查', '更新需要支持离线缓存的浏览器及 HTTPS 或 localhost');
      }
      if (newController) return reloadOnce();
      const reg = await getRegistration();
      if (!reg.waiting && !reg.installing) {
        if (!navigator.onLine) return finish('当前离线', '当前离线，联网后再检查更新');
        await reg.update();
      }
      if (reg.installing) await installed(reg.installing);
      // skipWaiting 可能在检查期间已完成接管，不一定再有 waiting。
      if (newController) return reloadOnce();
      const worker = reg.waiting;
      if (!worker) {
        update.classList.remove('available');
        return finish('已是最新');
      }
      applying = true;
      label.textContent = '正在更新…';
      toast('正在更新…', 0);
      await new Promise(resolve => setTimeout(resolve, 550));
      if (reloading || newController) return reloadOnce();
      applyTimer = setTimeout(() => finish('请重试', '更新尚未完成，请稍后重试'), 12000);
      worker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      if (newController) return reloadOnce();
      finish('检查失败', '检查更新失败，请确认网络后重试');
    }
  });
  return { toast, press, navigate, get leaving() { return leaving; } };
}

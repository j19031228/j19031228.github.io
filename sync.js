/* 进度云同步（Supabase）
   启用方式：在 index.html 里填好 window.BCZ_SYNC = { url, key }。
   存储模型：一张 kv 表，每行一个 localStorage key，按行做 last-write-wins 合并。
   这样即使两个设备各改不同的课，也不会互相覆盖。 */
(function () {
  const cfg = window.BCZ_SYNC || {};
  if (!cfg.url || !cfg.key) return;

  const TABLE = cfg.table || 'bcz_kv';
  const OWNER = cfg.owner || 'default';
  const HEAD = {
    apikey: cfg.key,
    Authorization: 'Bearer ' + cfg.key,
    'Content-Type': 'application/json'
  };
  const SKIP = new Set(['bcz.sync.lastPull', 'bcz.sync.device']);
  const SYNCED = (k) => { const s = String(k); return !SKIP.has(s) && !s.endsWith('.__t') && (s.startsWith('bcz.') || s.startsWith('ielts.')); };

  const device = (() => {
    let d = localStorage.getItem('bcz.sync.device');
    if (!d) { d = 'dev_' + Math.random().toString(36).slice(2, 10); localStorage.setItem('bcz.sync.device', d); }
    return d;
  })();

  const dirty = new Set();
  let timer = null, pulling = false;

  const url = (q) => cfg.url.replace(/\/$/, '') + '/rest/v1/' + TABLE + (q || '');

  async function pull() {
    pulling = true;
    try {
      const r = await fetch(url(`?owner=eq.${encodeURIComponent(OWNER)}&select=key,value,updated_at`), { headers: HEAD });
      if (!r.ok) throw new Error('pull ' + r.status);
      const rows = await r.json();
      let changed = 0;
      for (const row of rows) {
        if (SKIP.has(row.key)) continue;
        const localT = Number(localStorage.getItem(row.key + '.__t') || 0);
        const remoteT = new Date(row.updated_at).getTime();
        if (remoteT > localT) {
          const val = typeof row.value === 'string' ? row.value : JSON.stringify(row.value);
          localStorage.setItem(row.key, val);
          localStorage.setItem(row.key + '.__t', String(remoteT));
          changed++;
        }
      }
      if (changed) {
        document.dispatchEvent(new CustomEvent('bcz-sync-pulled', { detail: { changed } }));
        // 让各模块重新读一次数据
        if (window.StudyStore && window.StudyStore.reload) window.StudyStore.reload();
        // 外观设置（主题/主题色/字号）也跟着生效
        try { if (window.IELTS_SETTINGS) { window.IELTS_SETTINGS.applyTheme(); window.IELTS_SETTINGS.applyFontScale(); } } catch (e) {}
      }
    } catch (e) {
      console.warn('[sync] pull failed', e.message);
    } finally {
      pulling = false;
      localStorage.setItem('bcz.sync.lastPull', String(Date.now()));
    }
  }

  async function push() {
    if (!dirty.size) return;
    const keys = [...dirty];
    dirty.clear();
    const now = new Date().toISOString();
    const body = keys.map(k => ({
      owner: OWNER, key: k, value: localStorage.getItem(k), updated_at: now
    }));
    try {
      const r = await fetch(url('?on_conflict=owner,key'), {
        method: 'POST',
        headers: { ...HEAD, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw new Error('push ' + r.status);
      keys.forEach(k => localStorage.setItem(k + '.__t', String(Date.parse(now))));
    } catch (e) {
      console.warn('[sync] push failed', e.message);
      keys.forEach(k => dirty.add(k));   // 下轮重试
    }
  }

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { push(); }, 1200);
  };

  // 监听所有写入（各模块都走 localStorage.setItem）
  const rawSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    try {
      if (SYNCED(k)) {
        dirty.add(k);
        schedule();
      }
    } catch (e) { }
    return rawSet.apply(this, arguments);
  };

  // 启动：先拉远端，再定时对齐
  pull().then(() => {
    setInterval(pull, 20000);
    setInterval(() => { if (dirty.size) push(); }, 5000);
  });

  window.addEventListener('online', () => { pull(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  window.BCZ_SYNC_STATUS = { pull, push, device };
})();

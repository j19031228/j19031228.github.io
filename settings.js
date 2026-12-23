/* 雅思学习 · 设置（个性化） —— localStorage: ielts.settings */
(function () {
  const KEY = 'ielts.settings';
  const DEF = { theme: 'light', star3: 4, star2: 6, fontScale: 'normal', accent: 'indigo', iconStyle: 'rounded', iconColor: 'auto', recentMin: 1, recentSort: 'recent', recentCount: 4 };
  const ICON_COLORS = { indigo: '#7A7BDA', blue: '#4B7BD6', green: '#3F9A6B', amber: '#C5872B', rose: '#C6536B', teal: '#2E8E96' };
  function read() {
    try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch (e) { return Object.assign({}, DEF); }
  }
  function write(o) { localStorage.setItem(KEY, JSON.stringify(o)); }
  function resolvedTheme() {
    const t = read().theme;
    if (t === 'auto') return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return t === 'dark' ? 'dark' : 'light';
  }
  function applyTheme() {
    const accent = read().accent || 'indigo';
    document.documentElement.setAttribute('data-theme', resolvedTheme());
    document.documentElement.setAttribute('data-accent', accent);
    if (window.__setFavicon) window.__setFavicon();
  }
  function corpusSeconds(v) {
    try {
      const k = 'bcz.corpus.v1', d = JSON.parse(localStorage.getItem(k) || '{}');
      d.settings = d.settings || {};
      if (v == null) return Number(d.settings.seconds) || 10;
      d.settings.seconds = Math.max(3, Math.min(90, Number(v) || 10));
      localStorage.setItem(k, JSON.stringify(d));
      return d.settings.seconds;
    } catch (e) { return 10; }
  }
  function studyMode(v) {
    if (v == null) return localStorage.getItem('ielts.studyMode') === 'exam' ? 'exam' : 'practice';
    localStorage.setItem('ielts.studyMode', v === 'exam' ? 'exam' : 'practice');
  }

  window.IELTS_SETTINGS = {
    read, write, applyTheme, applyFontScale, corpusSeconds, studyMode,
    star3: () => read().star3, star2: () => read().star2
  };

  function iconColorHex(st) {
    const ic = (st && st.iconColor) || 'auto';
    if (ic !== 'auto') {
      if (ICON_COLORS[ic]) return ICON_COLORS[ic];
      if (/^#[0-9a-fA-F]{6}$/.test(ic)) return ic;
    }
    return ICON_COLORS[(st && st.accent) || 'indigo'] || ICON_COLORS.indigo;
  }
  function esc(x) { return String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function open() {
    close();
    const s = read();
    const ov = document.createElement('div');
    ov.id = 'settings-overlay'; ov.className = 'settings-overlay';
    ov.innerHTML = `
      <div class="settings-panel" role="dialog" aria-modal="true" aria-label="设置">
        <div class="settings-head"><h2>设置</h2><button type="button" class="settings-close" aria-label="关闭">×</button></div>
        <div class="settings-body">

          <section class="settings-sec">
            <h3>外观</h3>
            <div class="settings-row">
              <div><div class="settings-label">主题配色</div><div class="settings-hint">浅色 / 深色 / 跟随系统</div></div>
              <div class="settings-seg" data-key="theme">
                <button type="button" data-v="light">浅色</button><button type="button" data-v="dark">深色</button><button type="button" data-v="auto">跟随系统</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">主题色</div><div class="settings-hint">导航栏、按钮、选中态的主色</div></div>
              <div class="settings-seg" data-key="accent">
                <button type="button" data-v="indigo">靛紫</button><button type="button" data-v="blue">海蓝</button><button type="button" data-v="green">松绿</button><button type="button" data-v="amber">琥珀</button><button type="button" data-v="rose">玫红</button><button type="button" data-v="teal">青绿</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">网站图标款式</div><div class="settings-hint">浏览器标签页上「雅」字图标的形状</div></div>
              <div class="settings-seg" data-key="iconStyle">
                <button type="button" data-v="rounded">圆角方</button><button type="button" data-v="square">直角方</button><button type="button" data-v="circle">圆形</button><button type="button" data-v="outline">描边</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">网站图标颜色</div><div class="settings-hint">可单独选色，不必跟随主题色；右侧取色器可自定义任意色</div></div>
              <div class="settings-seg" data-key="iconColor">
                <button type="button" data-v="auto">跟随主题</button><button type="button" data-v="indigo">靛紫</button><button type="button" data-v="blue">海蓝</button><button type="button" data-v="green">松绿</button><button type="button" data-v="amber">琥珀</button><button type="button" data-v="rose">玫红</button><button type="button" data-v="teal">青绿</button>
              </div>
              <input type="color" class="settings-color" id="settings-iconcolor" aria-label="自定义图标颜色" value="${esc(iconColorHex(s))}">
            </div>
            <div class="settings-row">
              <div><div class="settings-label">阅读字号</div><div class="settings-hint">影响正文与阅读文章</div></div>
              <div class="settings-seg" data-key="fontScale">
                <button type="button" data-v="small">小</button><button type="button" data-v="normal">标准</button><button type="button" data-v="large">大</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">设置按钮位置</div><div class="settings-hint">按住按钮拖到任意位置；每台设备各自记住</div></div>
              <button type="button" class="settings-btn" id="settings-resetbtn">复位</button>
            </div>
          </section>

          <section class="settings-sec">
            <h3>听写</h3>
            <div class="settings-row">
              <div><div class="settings-label">3 星阈值（秒）</div><div class="settings-hint">答对且用时 ≤ 这个秒数，记 3 星</div></div>
              <input type="number" class="settings-num" data-key="star3" min="1" max="30" step="0.5" value="${esc(s.star3)}">
            </div>
            <div class="settings-row">
              <div><div class="settings-label">2 星阈值（秒）</div><div class="settings-hint">答对且用时 ≤ 这个秒数，记 2 星；再慢为 1 星；超时/答错/看答案为 0 星</div></div>
              <input type="number" class="settings-num" data-key="star2" min="1" max="60" step="0.5" value="${esc(s.star2)}">
            </div>
            <div class="settings-row">
              <div><div class="settings-label">每词限时（秒）</div><div class="settings-hint">到点后显示「超时」但仍可作答，只是本轮不计星；刷新后生效</div></div>
              <input type="number" class="settings-num" data-key="seconds" min="3" max="90" step="1" value="${esc(corpusSeconds())}">
            </div>
          </section>

          <section class="settings-sec">
            <h3>学习</h3>
            <div class="settings-row">
              <div><div class="settings-label">真题默认模式</div><div class="settings-hint">考试模式＝按机考规则（倒计时、不能暂停/看译文、整场交卷）；练习模式＝有辅助</div></div>
              <div class="settings-seg" data-key="studyMode">
                <button type="button" data-v="practice">练习</button><button type="button" data-v="exam">考试</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">听写自动播放</div><div class="settings-hint">进入听写页时自动读一遍单词</div></div>
              <div class="settings-seg" data-key="autoPlay">
                <button type="button" data-v="on">开</button><button type="button" data-v="off">关</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">最近学习·有效判定</div><div class="settings-hint">累计学习时长达到多少分钟才计入“最近学习”（0＝点开就算）</div></div>
              <input type="number" class="settings-num" data-key="recentMin" min="0" max="60" step="1" value="${esc(s.recentMin)}">
            </div>
            <div class="settings-row">
              <div><div class="settings-label">最近学习·排序</div><div class="settings-hint">按最近学习时间，或按累计学习时长（学得最多的排前面）</div></div>
              <div class="settings-seg" data-key="recentSort">
                <button type="button" data-v="recent">最近</button><button type="button" data-v="time">时长</button>
              </div>
            </div>
            <div class="settings-row">
              <div><div class="settings-label">最近学习·显示条数</div><div class="settings-hint">首页显示前 N 条</div></div>
              <input type="number" class="settings-num" data-key="recentCount" min="1" max="10" step="1" value="${esc(s.recentCount)}">
            </div>
          </section>

          <section class="settings-sec">
            <h3>数据</h3>
            <div class="settings-row">
              <div><div class="settings-label">清空本机学习记录</div><div class="settings-hint">清除答题、听写、进度等本机缓存（同步到云端的记录不会删）</div></div>
              <button type="button" class="settings-btn danger" id="settings-clear">清空</button>
            </div>
          </section>

        </div>
        <div class="settings-foot"><span>设置即时生效，保存在本机<span id="settings-ver" style="opacity:.7"></span></span><button type="button" class="settings-btn primary settings-done">完成</button></div>
      </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('settings-open');
    try { const sv = document.getElementById('settings-ver'); if (sv) sv.textContent = window.APP_VER ? ' · ' + window.APP_VER : ''; } catch (e) {}

    function refresh() {
      const cur = read();
      ov.querySelectorAll('.settings-seg').forEach(seg => {
        const key = seg.dataset.key;
        let val = key === 'studyMode' ? studyMode() : key === 'autoPlay' ? (cur.autoPlay === 'off' ? 'off' : 'on') : cur[key];
        seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(val)));
      });
      ov.querySelector('[data-key="star3"]').value = cur.star3;
      ov.querySelector('[data-key="star2"]').value = cur.star2;
      ov.querySelector('[data-key="seconds"]').value = corpusSeconds();
      ov.querySelector('[data-key="recentMin"]').value = cur.recentMin;
      ov.querySelector('[data-key="recentCount"]').value = cur.recentCount;
      const icEl = ov.querySelector('#settings-iconcolor'); if (icEl) icEl.value = iconColorHex(cur);
    }

    ov.addEventListener('click', e => {
      const segBtn = e.target.closest('.settings-seg button');
      if (segBtn) {
        const seg = segBtn.closest('.settings-seg'); const key = seg.dataset.key; const v = segBtn.dataset.v;
        const cur = read();
        if (key === 'studyMode') studyMode(v);
        else if (key === 'autoPlay') { cur.autoPlay = v; write(cur); }
        else if (key === 'theme') { cur.theme = v; write(cur); applyTheme(); }
        else if (key === 'fontScale') { cur.fontScale = v; write(cur); applyFontScale(); }
        else if (key === 'accent') { cur.accent = v; write(cur); applyTheme(); }
        else if (key === 'iconStyle') { cur.iconStyle = v; write(cur); if (window.__setFavicon) window.__setFavicon(); }
        else if (key === 'iconColor') { cur.iconColor = v; write(cur); if (window.__setFavicon) window.__setFavicon(); }
        else if (key === 'recentSort') { cur.recentSort = v; write(cur); }
        else if (key === 'recentMin') { cur.recentMin = v; write(cur); }
        else if (key === 'recentCount') { cur.recentCount = v; write(cur); }
        refresh();
        return;
      }
      if (e.target.closest('#settings-resetbtn')) {
        if (window.IELTS_SETTINGS.resetBtnPos) window.IELTS_SETTINGS.resetBtnPos();
        close(); return;
      }
      if (e.target.closest('.settings-close') || e.target.closest('.settings-done') || e.target === ov) { close(); return; }
      if (e.target.closest('#settings-clear')) {
        if (!confirm('确定清空本机学习记录？')) return;
        Object.keys(localStorage).forEach(k => {
          if (k.indexOf('bcz.') === 0 || k.indexOf('ielts.') === 0) localStorage.removeItem(k);
        });
        close(); location.reload();
      }
    });
    ov.addEventListener('change', e => {
      const cEl = e.target.closest('#settings-iconcolor');
      if (cEl) { const cur = read(); cur.iconColor = cEl.value; write(cur); if (window.__setFavicon) window.__setFavicon(); refresh(); return; }
      const inp = e.target.closest('.settings-num'); if (!inp) return;
      const key = inp.dataset.key;
      if (key === 'seconds') { corpusSeconds(inp.value); refresh(); return; }
      const cur = read();
      if (key === 'recentMin') { cur.recentMin = Math.max(0, Math.min(60, Number(inp.value) || 0)); write(cur); refresh(); return; }
      if (key === 'recentCount') { cur.recentCount = Math.max(1, Math.min(10, Number(inp.value) || 4)); write(cur); refresh(); return; }
      const v = Math.max(0.5, Number(inp.value) || (key === 'star3' ? 4 : 6));
      cur[key] = v;
      write(cur); refresh();
    });
    refresh();
  }

  function close() {
    const ov = document.getElementById('settings-overlay');
    if (ov) ov.remove();
    document.body.classList.remove('settings-open');
  }

  function applyFontScale() {
    const v = read().fontScale || 'normal';
    document.documentElement.setAttribute('data-font', v);
  }

  /* 设置按钮可拖动：位置按设备分别记忆（key 不以 bcz./ielts. 开头，不进云同步） */
  const POSKEY = 'ui.settingsBtnPos';
  function clampPos(x, y, b) {
    const w = b.offsetWidth || 46, h = b.offsetHeight || 46, pad = 6;
    const maxX = Math.max(pad, window.innerWidth - w - pad);
    const maxY = Math.max(pad, window.innerHeight - h - pad);
    return { x: Math.min(Math.max(pad, x), maxX), y: Math.min(Math.max(pad, y), maxY) };
  }
  function savedPos() {
    try {
      const p = JSON.parse(localStorage.getItem(POSKEY) || 'null');
      if (p && isFinite(p.x) && isFinite(p.y)) return p;
    } catch (e) {}
    return null;
  }
  function placeBtn(b, pos) {
    if (!pos) return;
    const p = clampPos(pos.x, pos.y, b);
    b.style.left = p.x + 'px'; b.style.top = p.y + 'px';
  }
  /* 未保存位置时的默认落点：手机端 = 右下角悬浮（与旧样式一致）；桌面端返回 null，交给原有顶栏布局 */
  function defaultPos(b) {
    if (window.innerWidth <= 600) {
      return { x: window.innerWidth - (b.offsetWidth || 46) - 14, y: window.innerHeight - (b.offsetHeight || 46) - 20 };
    }
    return null;
  }
  function resetBtnPos(b) {
    try { localStorage.removeItem(POSKEY); } catch (e) {}
    b.style.left = ''; b.style.top = '';
    const dp = defaultPos(b);
    if (dp) placeBtn(b, dp);
  }
  function makeDraggable(b) {
    let drag = null, moved = false;
    b.addEventListener('pointerdown', e => {
      if (e.button != null && e.button !== 0) return;
      const r = b.getBoundingClientRect();
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top };
      moved = false;
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
    });
    b.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!moved && Math.sqrt(dx * dx + dy * dy) < 6) return;
      moved = true;
      e.preventDefault();
      placeBtn(b, { x: drag.ox + dx, y: drag.oy + dy });
    }, { passive: false });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      if (moved) {
        b.dataset.dragged = '1';
        const r = b.getBoundingClientRect();
        try { localStorage.setItem(POSKEY, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch (err) {}
        setTimeout(() => { delete b.dataset.dragged; }, 80);
      }
    };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('click', e => {
      if (b.dataset.dragged) { e.preventDefault(); e.stopPropagation(); return; }
      open();
    }, true);
    window.addEventListener('resize', () => {
      const sp = savedPos();
      if (sp) { placeBtn(b, sp); return; }
      const dp = defaultPos(b);
      if (dp) placeBtn(b, dp); else { b.style.left = ''; b.style.top = ''; }
    });
  }

  function init() {
    applyTheme(); applyFontScale();
    const tr = document.querySelector('.topright');
    if (tr && !tr.querySelector('.settings-btn')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pill settings-btn dnd'; b.textContent = '设置';
      b.title = '可拖动';
      tr.appendChild(b);
      makeDraggable(b);
      placeBtn(b, savedPos() || defaultPos(b));
      window.IELTS_SETTINGS.resetBtnPos = () => resetBtnPos(b);
    }
    if (window.matchMedia) {
      try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (read().theme === 'auto') applyTheme(); }); } catch (e) {}
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

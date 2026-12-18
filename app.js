(function () {
  const MEDIA_ROOT = '/media/';
  const EXTS = ['mp4', 'mp3', 'm4a', 'wav', 'png', 'jpg', 'jpeg', 'gif', 'webp'];
  const STORE = 'bcz.quiz.v1';

  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const clean = s => (s || '').replace(/[\\/:*?"<>|]/g, '_');
  const stripTags = s => String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  // ---------- 本地成绩记录 ----------
  function loadStore() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } }
  function saveStore(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { } }
  function record(key, ok) {
    const s = loadStore();
    const r = s[key] || { ok: 0, bad: 0 };
    ok ? r.ok++ : r.bad++;
    s[key] = r; saveStore(s); return r;
  }
  function totals(prefix) {
    const s = loadStore(); let ok = 0, bad = 0;
    for (const k in s) if (k.startsWith(prefix)) { ok += s[k].ok; bad += s[k].bad; }
    return { ok, bad };
  }

  function localMedia(url) {
    if (window.BCZ_USE_CDN) {
      // 组合图切片是本地生成的，原站 CDN 上没有 → 走站内 /split/
      try {
        const u = new URL(url);
        const n = decodeURIComponent(u.pathname.split('/').pop());
        if (/_[pP]\d+\.(png|jpe?g|webp)$/i.test(n)) return '/split/' + encodeURIComponent(n);
      } catch (e) { }
      return url;
    }
    try {
      const u = new URL(url);
      const name = decodeURIComponent(u.pathname.split('/').pop());
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!EXTS.includes(ext)) return url;
      return MEDIA_ROOT + ext + '/' + encodeURIComponent(clean(name));
    } catch (e) { return url; }
  }
  const isUrl = v => typeof v === 'string' && /^https?:\/\//.test(v);

  function collect(attrs) {
    const out = { texts: [], media: [] }; const seen = new Set();
    (function walk(o, d) {
      if (d > 6 || o == null) return;
      if (typeof o === 'string') {
        if (isUrl(o)) { if (!seen.has(o)) { seen.add(o); out.media.push(o); } }
        else if (o.trim().length > 1 && !/^[\d.,%]+$/.test(o.trim())) { if (!seen.has(o)) { seen.add(o); out.texts.push(o); } }
        return;
      }
      if (Array.isArray(o)) { o.forEach(x => walk(x, d + 1)); return; }
      if (typeof o === 'object') {
        for (const k of ['content', 'text', 'sentence', 'prompt', 'title', 'question', 'answer', 'translation', 'en', 'cn'])
          if (typeof o[k] === 'string' && o[k].trim() && !seen.has(o[k])) { seen.add(o[k]); out.texts.push(o[k]); }
        for (const k in o) if (!['content', 'text', 'sentence', 'prompt', 'title', 'question', 'answer', 'translation', 'en', 'cn'].includes(k)) walk(o[k], d + 1);
      }
    })(attrs, 0);
    return out;
  }

  // ---------- 题目渲染与判分 ----------
  function blankify(html) {
    return String(html || '')
      .replace(/<span[^>]*data-w-e-type="spell"[^>]*>[^<]*<\/span>/gi, '[[BLANK]]')
      .replace(/\{\{\s*blank\s*\}\}/gi, '[[BLANK]]');
  }

  function renderQuiz(ex, onDone, onScore, onRetry) {
    const cn = ex.componentName || '';
    const a = ex.attrs || {};
    const box = el('div', 'qz');
    const stem = stripTags(a.stemText || a.title || '');
    if (stem) box.appendChild(el('div', 'qz-stem', stem));

    const options = (a.options || []).map(o => ({
      text: stripTags(o.text || ''), correct: o.correct === true,
      blankIndex: o.blankIndex, orderIndex: o.orderIndex
    }));

    if (cn === 'button' || (!options.length && !a.content)) {
      const b = el('button', 'btn primary', a.text || '继续');
      b.onclick = () => onDone(true, true);
      box.appendChild(b);
      box.appendChild(el('div', 'qz-note', '这一页是引导步骤，不计分'));
      return box;
    }

    const isMulti = cn === 'generalMultipleChoice';
    const isSpell = /Spell/.test(cn);
    const isOrder = cn === 'generalOrder';

    if (isSpell) {
      const slots = [];
      const content = el('div', 'qz-content');
      const raw = blankify(a.content);
      raw.split('[[BLANK]]').forEach((seg, i, arr) => {
        content.appendChild(document.createTextNode(stripTags(seg)));
        if (i < arr.length - 1) {
          const inp = el('input', 'qz-input'); inp.placeholder = '第' + (i + 1) + '空';
          inp.dataset.i = i + 1; slots.push(inp); content.appendChild(inp);
        }
      });
      box.appendChild(content);
      const bank = el('div', 'qz-bank');
      options.forEach(o => {
        const c = el('button', 'chip2', o.text);
        c.onclick = () => { const empty = slots.find(s => !s.value.trim()); if (empty) empty.value = o.text; };
        bank.appendChild(c);
      });
      box.appendChild(bank);

      const submit = el('button', 'btn primary', '提交');
      const res = el('div', 'qz-res');
      submit.onclick = () => {
        let allOk = true;
        options.forEach(o => {
          const slot = slots[(o.blankIndex || 0) - 1];
          if (!slot) return;
          const ok = norm(slot.value) === norm(o.text);
          slot.classList.add(ok ? 'ok' : 'bad');
          if (!ok) allOk = false;
        });
        finish(allOk, res, options, onDone, a, onScore, onRetry, slots.map(s => s.value));
        submit.remove();
      };
      box.appendChild(submit); box.appendChild(res);
      return box;
    }

    if (isOrder) {
      const picked = [];
      const list = el('div', 'qz-order');
      const pool = el('div', 'qz-bank');
      const render = () => {
        list.innerHTML = ''; pool.innerHTML = '';
        picked.forEach((o, i) => {
          const row = el('div', 'order-row', (i + 1) + '. ' + o.text);
          row.onclick = () => { picked.splice(i, 1); render(); };
          list.appendChild(row);
        });
        options.filter(o => !picked.includes(o)).forEach(o => {
          const b = el('button', 'chip2', o.text);
          b.onclick = () => { picked.push(o); render(); };
          pool.appendChild(b);
        });
      };
      render();
      box.appendChild(el('div', 'qz-hint', '按顺序点击；点已选项可撤回'));
      box.appendChild(list); box.appendChild(pool);
      const submit = el('button', 'btn primary', '提交');
      const res = el('div', 'qz-res');
      submit.onclick = () => {
        if (picked.length !== options.length) { res.textContent = '还有未选的'; return; }
        const ok = picked.every((o, i) => (o.orderIndex || 0) === i + 1);
        finish(ok, res, options, onDone, a, onScore, onRetry, picked.map(o => o.text));
        submit.remove();
      };
      box.appendChild(submit); box.appendChild(res);
      return box;
    }

    const pickedSet = new Set();
    const list = el('div', 'qz-options');
    const correctSet = new Set(options.filter(o => o.correct).map(o => o.text));

    options.forEach((o, i) => {
      const row = el('button', 'qz-opt');
      row.dataset.value = o.text;
      row.appendChild(el('span', 'tag', String.fromCharCode(65 + i)));
      row.appendChild(el('span', null, o.text.replace(/^[A-Za-z][.、]\s*/, '')));
      row.onclick = () => {
        if (isMulti) {
          if (pickedSet.has(o.text)) { pickedSet.delete(o.text); row.classList.remove('sel'); }
          else { pickedSet.add(o.text); row.classList.add('sel'); }
        } else {
          pickedSet.clear(); pickedSet.add(o.text);
          list.querySelectorAll('.qz-opt').forEach(x => x.classList.remove('sel'));
          row.classList.add('sel');
          judge();
        }
      };
      list.appendChild(row);
    });
    box.appendChild(list);

    const res = el('div', 'qz-res');
    let submit = null;
    function judge() {
      const ok = pickedSet.size === correctSet.size && [...pickedSet].every(t => correctSet.has(t));
      box.querySelectorAll('.qz-opt').forEach(row => {
        const t = row.dataset.value;
        if (correctSet.has(t)) row.classList.add('right');
        else if (pickedSet.has(t)) row.classList.add('wrong');
        row.disabled = true;
      });
      if (submit) submit.remove();
      finish(ok, res, options, onDone, a, onScore, onRetry, [...pickedSet]);
    }
    if (isMulti) { submit = el('button', 'btn primary', '提交答案'); submit.onclick = judge; box.appendChild(submit); }
    box.appendChild(res);
    return box;
  }

  function finish(ok, res, options, onDone, attrs, onScore, onRetry, answer) {
    res.innerHTML = '';
    if (onScore) { onScore(ok, answer); onScore = null; }
    res.appendChild(el('div', 'verdict ' + (ok ? 'ok' : 'bad'), ok ? '✓ 回答正确' : '✗ 回答错误'));
    if (!ok) {
      const right = options.filter(o => o.correct || o.blankIndex != null || o.orderIndex != null).map(o => o.text).join('； ');
      if (right) res.appendChild(el('div', 'qz-key', '正确答案：' + right));
    }
    const ana = stripTags((attrs.analysisTool && attrs.analysisTool.text) || attrs.analysis || '');
    if (ana) res.appendChild(el('div', 'qz-ana', ana));
    const actions = el('div', 'qz-actions');
    if (onRetry) {
      const retry = el('button', 'btn ghost qz-retry', '再做一次');
      retry.onclick = onRetry;
      actions.appendChild(retry);
    }
    const go = el('button', 'btn primary', '继续播放');
    go.onclick = () => onDone(ok, false);
    actions.appendChild(go);
    res.appendChild(actions);
  }

  // ---------- 视频播放器（断点暂停 + 右侧题目面板 + 未作答跳转拦截）----------
  function renderVideo(a, ctx) {
    const wrap = el('div', 'player');
    const stage = el('div', 'pstage');
    const vbox = el('div', 'pvideo');
    const video = el('video'); video.controls = false; video.preload = 'auto'; video.src = localMedia(a.videoSource);
    vbox.appendChild(video);
    const panel = el('aside', 'qpanel hidden');
    stage.appendChild(vbox); stage.appendChild(panel);
    wrap.appendChild(stage);

    const bps = (a.breakpoints || []).filter(b => b && typeof b.breakPoint === 'number')
      .sort((x, y) => x.breakPoint - y.breakPoint);
    const requiredExercises = bp => (bp.exercises || []).filter(ex => ex.componentName !== 'button');
    const hasQuestions = bp => requiredExercises(bp).length > 0;
    const withQ = bps.filter(hasQuestions).length;

    const ctl = el('div', 'pctl');
    const playBtn = el('button', 'pctl-btn', '▶'); playBtn.type = 'button'; playBtn.title = '播放 / 暂停';
    const timeEl = el('span', 'pctl-time', '0:00');
    const track = el('div', 'ptrack');
    const fill = el('i', 'pfill'); track.appendChild(fill);
    const marksBox = el('div', 'pmarks'); track.appendChild(marksBox);
    const durEl = el('span', 'pctl-time', '0:00');
    const muteBtn = el('button', 'pctl-btn', '🔊'); muteBtn.type = 'button'; muteBtn.title = '静音';
    const toggle = el('button', 'qpos-toggle');
    const fsBtn = el('button', 'pctl-btn', '⛶'); fsBtn.type = 'button'; fsBtn.title = '放大（保留题目）';
    ctl.append(playBtn, timeEl, track, durEl, muteBtn, toggle, fsBtn);
    wrap.appendChild(ctl);

    const info = el('div', 'pinfo');
    wrap.appendChild(info);
    const stat = el('div', 'pstat');
    wrap.appendChild(stat);

    let duration = 0;
    let overlayActive = false;
    let currentBreakpoint = null;
    let lastT = 0;
    let seekingGuard = false;
    let qpos = localStorage.getItem('bcz.qpos') === 'over' ? 'over' : 'side';
    let qAlpha = Math.min(100, Math.max(30, Number(localStorage.getItem('bcz.qalpha') || 90)));
    wrap.style.setProperty('--qp-alpha', (qAlpha / 100).toFixed(2));
    function applyPos() {
      wrap.classList.toggle('qpos-side', qpos === 'side');
      wrap.classList.toggle('qpos-over', qpos === 'over');
      toggle.textContent = qpos === 'side' ? '题目位置：右侧' : '题目位置：覆盖';
    }
    toggle.type = 'button';
    toggle.onclick = () => { qpos = qpos === 'side' ? 'over' : 'side'; localStorage.setItem('bcz.qpos', qpos); applyPos(); };
    applyPos();

    const isComplete = ex => window.CourseInteractions?.snapshot(ctx, ex).quiz?.currentSubmitted === true;
    const breakpointComplete = bp => requiredExercises(bp).every(isComplete);
    const remainingCount = () => bps.reduce((sum, bp) => sum + requiredExercises(bp).filter(ex => !isComplete(ex)).length, 0);
    const firstPending = () => bps.find(bp => hasQuestions(bp) && !breakpointComplete(bp));

    function updStat() {
      const t = totals(ctx.lessonId + ':');
      const rate = t.ok + t.bad ? Math.round(t.ok * 100 / (t.ok + t.bad)) : null;
      stat.textContent = `本节作答 对 ${t.ok} / 错 ${t.bad}` + (rate !== null ? ` · 正确率 ${rate}%` : '');
    }
    function updInfo(extra) {
      const remaining = remainingCount();
      info.textContent = `断点 ${bps.length} 个 · 含题目 ${withQ} 处 · 未提交 ${remaining} 题${duration ? ` · 时长 ${Math.round(duration / 60)} 分钟` : ''}${extra ? ` · ${extra}` : ''}`;
    }
    function paintMarks() {
      (wrap._marks || []).forEach(({ b, m }) => {
        m.classList.toggle('done', hasQuestions(b) && breakpointComplete(b));
      });
    }
    const fmt = sec => {
      sec = Math.max(0, Math.floor(sec || 0));
      return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    };
    playBtn.onclick = () => { if (video.paused) video.play().catch(() => { }); else video.pause(); };
    video.addEventListener('play', () => { playBtn.textContent = '⏸'; });
    video.addEventListener('pause', () => { playBtn.textContent = '▶'; });
    video.addEventListener('durationchange', () => { durEl.textContent = fmt(video.duration); });
    video.addEventListener('timeupdate', () => {
      timeEl.textContent = fmt(video.currentTime);
      if (video.duration) fill.style.width = (video.currentTime / video.duration * 100) + '%';
    });
    muteBtn.onclick = () => { video.muted = !video.muted; muteBtn.textContent = video.muted ? '🔇' : '🔊'; };
    const seekFromEvent = e => {
      const r = track.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      if (duration) requestSeek(ratio * duration);
    };
    track.addEventListener('pointerdown', e => {
      if (e.target.closest('.pmark')) return;
      track.setPointerCapture(e.pointerId); seekFromEvent(e);
      const move = ev => seekFromEvent(ev);
      const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); };
      track.addEventListener('pointermove', move); track.addEventListener('pointerup', up);
    });
    const enterBig = () => {
      wrap.classList.add('is-big');
      document.body.classList.add('cinema-lock');
      fsBtn.textContent = '⤡';
      fsBtn.title = '退出放大';
      if (wrap.requestFullscreen) {
        const pr = wrap.requestFullscreen();
        if (pr && pr.catch) pr.catch(() => { });
      }
    };
    const exitBig = () => {
      wrap.classList.remove('is-big');
      document.body.classList.remove('cinema-lock');
      fsBtn.textContent = '⛶';
      fsBtn.title = '放大（保留题目）';
      if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => { });
    };
    fsBtn.onclick = () => { if (wrap.classList.contains('is-big')) exitBig(); else enterBig(); };
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && wrap.classList.contains('is-big') && !wrap.dataset.cinema) {
        wrap.classList.remove('is-big');
        document.body.classList.remove('cinema-lock');
        fsBtn.textContent = '⛶';
      }
    });

    function safeSetTime(seconds) {
      seekingGuard = true; video.currentTime = Math.max(0, seconds);
      setTimeout(() => { seekingGuard = false; }, 120);
    }
    function reveal() {
      const bp = firstPending(); if (!bp) return;
      safeSetTime(Math.max(0, bp.breakPoint - 0.25));
      fire(bp); updInfo('请先完成当前题');
      wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    ctx.registerGuard?.({
      componentId: ctx.componentId,
      check: () => ({ ok: remainingCount() === 0, remaining: remainingCount() }),
      reveal
    });
    updStat(); updInfo();

    function drawMarks() {
      if (!(duration > 0) || (wrap._marks || []).length) return;
      wrap._marks = [];
      marksBox.innerHTML = '';
      bps.forEach(b => {
        const m = el('i', 'pmark' + (hasQuestions(b) ? ' hasq' : ''));
        m.style.left = Math.min(100, (b.breakPoint / duration) * 100) + '%';
        m.title = `${Math.round(b.breakPoint)}s ${hasQuestions(b) ? '题目（点击跳转）' : '讲解'}`;
        m.onclick = () => requestSeek(Math.max(0, b.breakPoint - 0.3));
        marksBox.appendChild(m); wrap._marks.push({ b, m });
      });
      paintMarks();
      updInfo();
    }
    ['loadedmetadata', 'durationchange', 'canplay'].forEach(ev =>
      video.addEventListener(ev, () => { duration = video.duration || 0; drawMarks(); }));

    function requestSeek(target) {
      const earlier = bps.find(bp => hasQuestions(bp) && !breakpointComplete(bp) && target > bp.breakPoint + 0.05);
      if (earlier) {
        video.pause(); safeSetTime(Math.max(0, earlier.breakPoint - 0.25)); fire(earlier);
        updInfo('不能越过未提交题目'); return;
      }
      safeSetTime(target);
    }
    function openPanel() {
      panel.classList.remove('hidden', 'collapsed');
      wrap.classList.add('qopen');
    }
    function closePanel() {
      panel.classList.add('hidden'); panel.innerHTML = '';
      wrap.classList.remove('qopen', 'qcollapsed');
    }
    function fire(bp) {
      if (hasQuestions(bp) && breakpointComplete(bp)) return;
      overlayActive = true; currentBreakpoint = bp;
      video.pause();
      panel.innerHTML = ''; openPanel();
      const card = el('div', 'qcard');
      const hdr = el('div', 'qhdr');
      hdr.appendChild(el('b', null, Math.round(bp.breakPoint) + 's'));
      hdr.appendChild(el('span', null, hasQuestions(bp) ? `视频已暂停 · 本断点 ${requiredExercises(bp).length} 题` : '视频已暂停 · 讲解'));
      const alphaWrap = el('label', 'qalpha-wrap');
      alphaWrap.appendChild(el('span', null, '透明'));
      const alpha = el('input', 'qalpha');
      alpha.type = 'range'; alpha.min = '30'; alpha.max = '100'; alpha.step = '2'; alpha.value = String(qAlpha);
      alpha.title = '调整题目框透明度（全局记忆）';
      alpha.oninput = () => {
        qAlpha = Number(alpha.value);
        wrap.style.setProperty('--qp-alpha', (qAlpha / 100).toFixed(2));
        localStorage.setItem('bcz.qalpha', String(qAlpha));
      };
      alpha.onclick = e => e.stopPropagation();
      alphaWrap.appendChild(alpha);
      hdr.appendChild(alphaWrap);
      const fold = el('button', 'qfold', '收起');
      fold.type = 'button';
      fold.onclick = (e) => {
        e.stopPropagation();
        panel.classList.add('collapsed');
        wrap.classList.add('qcollapsed');
        updInfo('题目已收起，点左侧“题目”条可展开');
      };
      hdr.appendChild(fold);
      card.appendChild(hdr);

      if (!hasQuestions(bp)) {
        if (bp.text) card.appendChild(el('div', 'qsub', stripTags(bp.text)));
        if (bp.textEng) card.appendChild(el('div', 'qsub2', stripTags(bp.textEng)));
        (bp.noticeTool || []).forEach(n => { if (n.text) card.appendChild(el('div', 'qnote', stripTags(n.text))); });
        const go = el('button', 'btn primary', '继续播放'); go.onclick = close;
        card.appendChild(go); panel.appendChild(card); return;
      }

      let i = 0;
      const holder = el('div'); card.appendChild(holder);
      const next = () => {
        if (i >= bp.exercises.length) { close(); return; }
        const ex = bp.exercises[i++];
        const showExercise = () => {
          holder.innerHTML = '';
          holder.appendChild(renderQuiz(ex, () => next(), (ok, answer) => {
            record(ctx.lessonId + ':' + ex.id, ok);
            window.CourseInteractions?.recordVideoResult(ctx, ex, ok, answer);
            updStat(); updInfo(); paintMarks();
          }, showExercise));
        };
        showExercise();
      };
      next(); panel.appendChild(card);
      panel.onclick = (e) => {
        if (!panel.classList.contains('collapsed')) return;
        if (e.target !== panel) return;
        panel.classList.remove('collapsed');
        wrap.classList.remove('qcollapsed');
        updInfo('请先完成当前题');
      };
    }
    function close() {
      if (currentBreakpoint && hasQuestions(currentBreakpoint) && !breakpointComplete(currentBreakpoint)) {
        updInfo('仍有题目未提交'); return;
      }
      closePanel();
      overlayActive = false; currentBreakpoint = null;
      lastT = video.currentTime; updInfo(); paintMarks(); video.play().catch(() => { });
    }

    video.addEventListener('play', () => { if (overlayActive) video.pause(); });
    video.addEventListener('seeking', () => {
      if (seekingGuard) return;
      const target = video.currentTime;
      if (overlayActive) { safeSetTime(lastT); video.pause(); return; }
      const pending = bps.find(bp => hasQuestions(bp) && !breakpointComplete(bp) && target > bp.breakPoint + 0.05);
      if (pending) {
        video.pause(); safeSetTime(Math.max(0, Math.min(lastT, pending.breakPoint - 0.25)));
        fire(pending); updInfo('不能越过未提交题目');
      }
    });
    video.addEventListener('timeupdate', () => {
      const t = video.currentTime;
      if (overlayActive || seekingGuard) return;
      for (const item of (wrap._marks || [])) {
        const bp = item.b.breakPoint;
        if (hasQuestions(item.b) && breakpointComplete(item.b)) { item.fired = true; continue; }
        if (!item.fired && lastT < bp && t >= bp - 0.05) { item.fired = true; lastT = t; fire(item.b); return; }
        if (t < bp - 1.0) item.fired = false;
      }
      lastT = t;
    });
    video.addEventListener('ended', () => { if (firstPending()) reveal(); });
    return wrap;
  }

  // ---------- 组件渲染（按 componentName 分派） ----------
  function rtHTML(html) {
    const d = document.createElement('div');
    d.className = 'rt';
    d.innerHTML = String(html || '')
      .replace(/<h3/gi, '<h3').replace(/&nbsp;/g, ' ');
    d.querySelectorAll('img[src]').forEach(im => {
      im.src = localMedia(im.getAttribute('src')); im.loading = 'lazy';
      window.ImageLightbox?.attach(im);
    });
    return d;
  }

  function audioEl(src, autoplay) {
    const a = el('audio');
    a.controls = true;
    a.preload = 'none';
    a.src = localMedia(src);
    if (autoplay) a.autoplay = false;
    return a;
  }

  function imgEl(src, cls) {
    const im = el('img', cls || 'media');
    im.loading = 'lazy';
    im.src = localMedia(src);
    im.onerror = () => { im.replaceWith(el('div', 'missing', '（图片未下载）')); };
    window.ImageLightbox?.attach(im);
    return im;
  }

  function choiceBlock(a) {
    const box = el('div', 'qbox');
    const stem = a.stem && (a.stem.text || a.stem.longText || a.stem);
    if (stem) box.appendChild(rtHTML(stem));
    const opts = a.options || [];
    const list = el('div', 'opts2');
    const picked = [];
    opts.forEach((o) => {
      const b = el('button', 'opt2');
      b.appendChild(el('span', 'k', (o.text || '').trim().slice(0, 1) || '·'));
      b.appendChild(el('span', 'v', stripTags((o.text || '').replace(/^[A-Za-z][.、]\s*/, ''))));
      b.onclick = () => {
        if (box.dataset.done) return;
        b.classList.toggle('sel');
        const i = picked.indexOf(o);
        if (i >= 0) picked.splice(i, 1); else picked.push(o);
      };
      list.appendChild(b);
    });
    box.appendChild(list);
    const act = el('div', 'qz-actions');
    const sub = el('button', 'btn', '查看答案');
    sub.onclick = () => {
      if (box.dataset.done) return;
      box.dataset.done = '1';
      [...list.children].forEach((b, i) => {
        const o = opts[i];
        if (o.correct) b.classList.add('right');
        else if (picked.includes(o)) b.classList.add('wrong');
      });
      const ok = picked.length && picked.every(o => o.correct) && picked.length === opts.filter(o => o.correct).length;
      act.appendChild(el('div', 'verdict ' + (ok ? 'ok' : 'bad'), ok ? '✓ 回答正确' : '✗ 回答错误'));
      if (a.analysis) {
        const ana = rtHTML(a.analysis);
        ana.className = 'rt ana';
        box.appendChild(ana);
      }
      sub.remove();
    };
    act.appendChild(sub);
    box.appendChild(act);
    return box;
  }

  function renderComponent(c, ctx) {
    const name = c.componentName || c.templateName || 'component';
    const a = c.attrs || {};

    if (a.videoSource) return renderVideo(a, ctx);
    if (window.CourseInteractions && window.CourseInteractions.canRender(c)) {
      return window.CourseInteractions.render(c, ctx, { rtHTML, audioEl, imgEl, stripTags, localMedia });
    }

    // 视频/音频/图片
    if (name === 'imageComponent' && (a.img || a.imageSource)) {
      return imgEl(a.img || (a.imageSource && a.imageSource.url));
    }
    if (name === 'audio' && (a.src || a.url)) {
      const b = el('div', 'bubble');
      if (a.stem) b.appendChild(rtHTML(a.stem));
      b.appendChild(audioEl(a.src || a.url, a.autoPlay));
      return b;
    }
    if (/video/i.test(name) && (a.videoSource || a.src)) {
      const v = el('video');
      v.controls = true; v.preload = 'metadata';
      v.src = localMedia(a.videoSource || a.src);
      return v;
    }

    // 富文本（含双语）
    if (name === 'translateRichText' || name === 'richText') {
      const b = el('div', 'bubble rt-wrap');
      const raw = a.richText || a.content || '';
      b.appendChild(rtHTML(raw));
      // 英中对照：中文译文默认收起，点“译”才显示
      if (/<u[^>]*>[^<]*[\u4e00-\u9fff]/.test(raw)) {
        b.classList.add('rt-translate');
        const tg = el('button', 'rt-translate-toggle', '译');
        tg.type = 'button';
        tg.title = '显示或隐藏中文译文';
        tg.onclick = () => { const shown = b.classList.toggle('show-translation'); tg.classList.toggle('on', shown); };
        b.appendChild(tg);
      }
      return b;
    }

    // 对话
    if (name === 'dialogueSentences') {
      const b = el('div', 'bubble');
      const w = el('div', 'who');
      if (a.avatar) w.appendChild(imgEl(a.avatar, 'avatar'));
      w.appendChild(document.createTextNode(a.nickname || '老师'));
      b.appendChild(w);
      b.appendChild(rtHTML(a.content || ''));
      return b;
    }

    // 范文（英+中+音频）
    if (name === 'sampleEssay') {
      const b = el('div', 'bubble essay');
      b.appendChild(el('div', 'who', '参考范文'));
      b.appendChild(rtHTML(a.essayText));
      if (a.essayTranslate) b.appendChild(el('div', 'cn', stripTags(a.essayTranslate)));
      const aud = (a.essayEnAudios || [])[0] || (a.essayUsAudios || [])[0];
      if (aud && aud.url) b.appendChild(audioEl(aud.url, false));
      return b;
    }

    // 口语题面 + 音频
    if (name === 'spokenAudio') {
      const b = el('div', 'bubble q');
      if (a.questionText) b.appendChild(rtHTML(a.questionText));
      if (a.questionAudio && a.questionAudio.url) b.appendChild(audioEl(a.questionAudio.url, false));
      return b;
    }

    // 选择题
    if (/Choice/i.test(name) && a.options && a.options.length) return choiceBlock(a);

    // 拼写
    if (name === 'spellWord') {
      const b = el('div', 'bubble');
      (a.noticeTool || []).forEach(t => { if (t.text) b.appendChild(rtHTML(t.text)); });
      if (a.wordAudio && a.wordAudio.url) b.appendChild(audioEl(a.wordAudio.url, false));
      const row = el('div', 'qz-actions');
      const inp = el('input', 'qz-input');
      inp.placeholder = '拼写单词';
      const btn = el('button', 'btn', '检查');
      btn.onclick = () => {
        const ok = String(inp.value).trim().toLowerCase() === String(a.rightAnswers || '').trim().toLowerCase();
        inp.classList.toggle('ok', ok); inp.classList.toggle('bad', !ok);
        btn.textContent = ok ? '✓ 正确' : '✗ 正确答案：' + a.rightAnswers;
      };
      row.appendChild(inp); row.appendChild(btn);
      b.appendChild(row);
      return b;
    }

    // 填空句
    if (name === 'sentenceNotDialogue' && a.content) {
      const b = el('div', 'bubble');
      b.appendChild(rtHTML(String(a.content).replace(/\{\{\s*blank\s*\}\}/g, '________')));
      if (a.options && a.options.length) {
        const chips = el('div', 'bank');
        a.options.forEach(o => chips.appendChild(el('span', 'chip2', o.text)));
        b.appendChild(chips);
      }
      return b;
    }

    // 连线配对
    if (name === 'paired') {
      const b = el('div', 'bubble');
      if (a.title) b.appendChild(el('div', 'who', stripTags(a.title)));
      const t = el('table', 'pairs');
      (a.left || []).forEach((l, i) => {
        const tr = el('tr');
        tr.appendChild(el('td', null, l.text));
        tr.appendChild(el('td', 'arrow', '—'));
        tr.appendChild(el('td', 'r', (a.right && a.right[i] && a.right[i].text) || ''));
        t.appendChild(tr);
      });
      b.appendChild(t);
      return b;
    }

    // 跟读
    if (name === 'ieltsRepeat') {
      const b = el('div', 'bubble');
      if (a.stemText) b.appendChild(rtHTML(a.stemText));
      if (a.audioSource && a.audioSource.url) b.appendChild(audioEl(a.audioSource.url, false));
      const controls = el('div', 'qz-actions');
      const start = el('button', 'btn', '开始录音');
      const stop = el('button', 'btn', '停止'); stop.disabled = true;
      const status = el('span', 'hint', `先听原音，再跟读录制（建议 ${a.recordDuration || 60} 秒内）`);
      let recorder = null;
      start.onclick = async () => {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { status.textContent = '当前浏览器不支持录音，可跟着原音朗读。'; return; }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const chunks = []; recorder = new MediaRecorder(stream);
          recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
          recorder.onstop = () => {
            stream.getTracks().forEach(t => t.stop());
            const playback = el('audio'); playback.controls = true;
            playback.src = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
            b.appendChild(playback);
            status.textContent = '录音完成，可回放与原音对照；不满意可再录一次。';
            start.disabled = false; stop.disabled = true;
          };
          recorder.start(); start.disabled = true; stop.disabled = false; status.textContent = '录音中…';
        } catch { status.textContent = '未获得麦克风权限，可跟着原音朗读。'; }
      };
      stop.onclick = () => { if (recorder && recorder.state === 'recording') recorder.stop(); };
      controls.appendChild(start); controls.appendChild(stop); controls.appendChild(status);
      b.appendChild(controls);
      b.appendChild(el('div', 'hint', '录音仅本次可回放，不做评分、不留存。'));
      return b;
    }

    // 提示卡片
    if (name === 'noticeTool' || name === 'notice') {
      const b = el('div', 'bubble');
      if (a.title) b.appendChild(el('div', 'who', stripTags(a.title)));
      if (a.text) b.appendChild(rtHTML(a.text));
      if (a.translateText) b.appendChild(el('div', 'cn', stripTags(a.translateText)));
      if (a.noticeAudio && a.noticeAudio.url) b.appendChild(audioEl(a.noticeAudio.url, false));
      return b;
    }

    // 题面提示
    if (name === 'promptQuote') {
      const b = el('div', 'bubble');
      (a.promptPonitList || []).forEach(p => (p.textList || []).forEach(t => b.appendChild(rtHTML(t))));
      return b;
    }

    // 思路整理
    if (name === 'storyProblem' || name === 'partOneStoryProblem' || name === 'storyBackground') {
      const b = el('div', 'bubble');
      if (a.title) b.appendChild(el('div', 'who', stripTags(a.title)));
      if (a.stem) b.appendChild(rtHTML(a.stem));
      (a.problems || []).forEach(p => {
        const row = el('div', 'prob');
        row.appendChild(el('div', 'pq', stripTags(p.problemText || p.problem || '')));
        if (p.placeholderText) row.appendChild(el('div', 'pa', stripTags(p.placeholderText)));
        b.appendChild(row);
      });
      (a.noticeTool || []).forEach(t => { if (t.text) b.appendChild(el('div', 'hint', stripTags(t.text))); });
      return b;
    }

    // 兜底：只显示可读文本，绝不打印 JSON
    const { texts, media } = collect(a);
    const b = el('div', 'bubble');
    b.appendChild(el('div', 'who', name));
    media.slice(0, 6).forEach(u => {
      const ext = u.split('?')[0].split('.').pop().toLowerCase();
      if (ext === 'mp4') { const v = el('video'); v.controls = true; v.src = localMedia(u); b.appendChild(v); }
      else if (/mp3|m4a|wav/.test(ext)) b.appendChild(audioEl(u, false));
      else b.appendChild(imgEl(u));
    });
    texts.slice(0, 12).forEach(t => b.appendChild(rtHTML(t)));
    return b;
  }

  function renderLesson(j) {
    const main = document.getElementById('main');
    main.innerHTML = '';
    const ctx = { lessonId: String(j.id) };
    const h = el('div', 'hdr');
    h.appendChild(el('h2', null, j.name || '未命名课目'));
    h.appendChild(el('div', 'sub2', `${j.attrs?.duration || ''} · 课程类型 ${j.attrs?.courseType || '-'} · ${(j.pages || []).length} 页`));
    main.appendChild(h);
    (j.pages || []).forEach((p, i) => {
      const sec = el('div', 'page');
      sec.appendChild(el('h3', null, `${String(i + 1).padStart(2, '0')} · ${p.name || '内容'}`));
      (p.data || []).forEach(c => sec.appendChild(renderComponent(c, ctx)));
      main.appendChild(sec);
    });
    main.scrollTo(0, 0);
  }

  // ================= 新外壳：视图与路由 =================
  const $ = s => document.querySelector(s);
  const mk = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  let DATA = null;
  let VIEW = { name: 'today', subj: 1, sec: 0, sku: '302', examSubj: 3, examFilter: '全部', openUnits: {} };

  function navTo(hash) { location.hash = hash; }

  /* ---------- 顶栏 ---------- */
  function bindTop() {
    document.querySelectorAll('.topnav a').forEach(a => {
      a.onclick = () => navTo('#/' + a.dataset.view);
    });
    const courseButton = document.querySelector('.pill');
    if (courseButton) courseButton.onclick = () => navTo('#/outline/302/1');
  }
  function markNav(view) {
    document.querySelectorAll('.topnav a').forEach(a =>
      a.classList.toggle('on', a.dataset.view === view));
  }

  /* ---------- 今日学习 ---------- */
  function viewToday() {
    markNav('today');
    const s = DATA.stats;
    const app = $('#app');
    app.innerHTML = '';

    const wrap = mk('div', 'wrap');
    const grid = mk('div', 'today-grid');
    const left = mk('div', 'col');
    const right = mk('div', 'col');

    // ---------- 左：日历 ----------
    const calCard = mk('div', 'card');
    const calHead = mk('div', 'h-row cal-head');
    const nav = mk('div', 'cal-nav');
    const prevB = mk('button', 'cal-arrow', '‹');
    const titleB = mk('button', 'cal-title', '');
    const nextB = mk('button', 'cal-arrow', '›');
    nav.appendChild(prevB); nav.appendChild(titleB); nav.appendChild(nextB);
    calHead.appendChild(nav);
    const todayB = mk('button', 'cal-today', '回今日');
    calHead.appendChild(todayB);
    calCard.appendChild(calHead);

    const sum = mk('div', 'cal-sum');
    calCard.appendChild(sum);

    const cal = mk('div', 'cal');
    calCard.appendChild(cal);

    const legend = mk('div', 'legend');
    legend.appendChild(mk('span', null, '● 有学习记录'));
    legend.appendChild(mk('span', null, '○ 今天'));
    legend.appendChild(mk('span', null, '· 待开始'));
    calCard.appendChild(legend);

    // 学习日：以每条记录的 updatedAt 为准
    function studyDays() {
      const out = {};
      let db = null;
      try { db = window.StudyStore ? window.StudyStore.get() : null; } catch (e) { db = null; }
      const lessons = (db && db.lessons) || {};
      Object.values(lessons).forEach(l => {
        if (!l) return;
        const ts = l.updatedAt || l.lastOpen || l.openedAt;
        const d = ts ? new Date(ts) : null;
        if (d && !isNaN(d)) out[d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()] = true;
      });
      return out;
    }

    const today = new Date();
    let calY = today.getFullYear(), calM = today.getMonth(), picked = today.getDate();

    function drawCal() {
      titleB.textContent = calY + ' 年 ' + (calM + 1) + ' 月';
      cal.innerHTML = '';
      ['一', '二', '三', '四', '五', '六', '日'].forEach(w => cal.appendChild(mk('div', 'w', w)));
      const days = studyDays();
      const firstDow = (new Date(calY, calM, 1).getDay() + 6) % 7; // 周一为一周开始
      const total = new Date(calY, calM + 1, 0).getDate();
      for (let i = 0; i < firstDow; i++) cal.appendChild(mk('div', 'd mute'));
      const isThisMonth = calY === today.getFullYear() && calM === today.getMonth();
      for (let d = 1; d <= total; d++) {
        const cell = mk('div', 'd', String(d));
        const key = calY + '-' + (calM + 1) + '-' + d;
        if (days[key]) cell.classList.add('dot');
        if (isThisMonth && d === today.getDate()) cell.classList.add('today');
        if (isThisMonth && d === picked) cell.classList.add('on');
        cell.onclick = () => { picked = d; drawCal(); };
        cal.appendChild(cell);
      }
      const done = Object.keys(days).filter(k => {
        const [y, m] = k.split('-').map(Number);
        return y === calY && m === calM + 1;
      }).length;
      sum.textContent = '本月学习 ' + done + ' 天 · 累积完课 ' + ((DATA.stats && DATA.stats.done) || 0) + ' 节';
    }

    prevB.onclick = () => { calM--; if (calM < 0) { calM = 11; calY--; } picked = 0; drawCal(); };
    nextB.onclick = () => { calM++; if (calM > 11) { calM = 0; calY++; } picked = 0; drawCal(); };
    titleB.onclick = () => { calY = today.getFullYear(); calM = today.getMonth(); picked = today.getDate(); drawCal(); };
    todayB.onclick = () => { calY = today.getFullYear(); calM = today.getMonth(); picked = today.getDate(); drawCal(); };
    drawCal();

    left.appendChild(calCard);

    // ---------- 左：继续学习（原站同款配图） ----------
    const hero = mk('div', 'hero-card');
    hero.appendChild(mk('div', 'bg'));
    const hi = mk('div', 'hi');
    hi.appendChild(mk('b', null, '继续上次学习'));
    const flatAll = [];
    DATA.course.subjects.forEach(sub => sub.sections.forEach(sec => sec.lessons.forEach(l => flatAll.push(l))));
    hi.appendChild(mk('div', 'n', (flatAll[0] && flatAll[0].name) || '雅思听力 · 填空题方法'));
    const heroBtn = mk('button', 'btn sm', '继续学习');
    heroBtn.onclick = () => navTo(flatAll[0] ? `#/lesson/302/${flatAll[0].id}` : '#/outline/302');
    hi.appendChild(heroBtn);
    hero.appendChild(hi);
    left.appendChild(hero);

    // ---------- 左：最近学习 ----------
    const recent = mk('div', 'card');
    const rh = mk('div', 'h-row');
    rh.appendChild(mk('h3', null, '最近学习'));
    rh.appendChild(mk('span', 'muted', '继续上次'));
    recent.appendChild(rh);
    const list = mk('div', 'recent');
    const flat = [];
    DATA.course.subjects.forEach(sub => sub.sections.forEach(sec => sec.lessons.forEach(l => flat.push(l))));
    flat.slice(0, 4).forEach((l, i) => {
      const r = mk('div', 'r');
      r.appendChild(mk('span', 'dot'));
      const col = mk('div', 'col2');
      col.appendChild(mk('div', 't', l.name));
      col.appendChild(mk('div', 'sub', (l.tag || '口语') + ' · ' + (l.dur || 10) + ' 分钟'));
      r.appendChild(col);
      r.appendChild(mk('span', 'go', '继续'));
      r.onclick = () => navTo(`#/lesson/302/${l.id}`);
      list.appendChild(r);
    });
    recent.appendChild(list);
    left.appendChild(recent);

    // ---------- 右：今日任务 ----------
    const task = mk('div', 'card taskcard');
    const th = mk('div', 'h-row');
    th.appendChild(mk('h3', null, '今日任务'));
    const pct = Math.round(s.done / s.total * 100);
    th.appendChild(mk('span', 'muted', `已完成 0 / 3`));
    task.appendChild(th);

    const items = [
      { ico: '🎧', name: '口语 Part 1 · Cars', meta: '10 分钟 · 6 页', id: flat[0] && flat[0].id },
      { ico: '📖', name: '阅读 · 判断题技巧', meta: '20 分钟 · 视频', id: null },
      { ico: '✍️', name: '写作 · 小作文地图题', meta: '25 分钟 · 模板', id: null },
    ];
    const tl = mk('div', 'tasks');
    items.forEach((it, i) => {
      const row = mk('div', 'task');
      row.appendChild(mk('div', 'ico', it.ico));
      const c = mk('div', 'col2');
      c.appendChild(mk('div', 'n', it.name));
      c.appendChild(mk('div', 'sub', it.meta));
      row.appendChild(c);
      const b = mk('button', 'btn sm ghost', '开始');
      b.onclick = () => it.id ? navTo(`#/lesson/302/${it.id}`) : navTo('#/outline/302');
      row.appendChild(b);
      tl.appendChild(row);
    });
    task.appendChild(tl);

    const prog = mk('div', 'prog');
    prog.appendChild(mk('div', 'muted', `全程进度 ${s.done} / ${s.total} 节 · ${pct}%`));
    const barWrap = mk('div', 'bar');
    const fill = mk('i'); fill.style.width = pct + '%';
    barWrap.appendChild(fill);
    prog.appendChild(barWrap);
    task.appendChild(prog);

    const go = mk('button', 'btn wide', '开始今日学习');
    go.onclick = () => navTo('#/outline/302');
    task.appendChild(go);
    right.appendChild(task);

    // ---------- 右：横幅 ----------
    const cta = mk('div', 'cta-banner');
    const cw = mk('div');
    cw.appendChild(mk('b', null, DATA.course.name));
    cw.appendChild(mk('div', 'muted', '5 个科目 · 341.5 小时 · 视频课 45 节 · 全部已离线'));
    cta.appendChild(cw);
    const b2 = mk('button', 'btn ghost', '查看课程大纲 →');
    b2.onclick = () => navTo('#/outline/302');
    cta.appendChild(b2);
    right.appendChild(cta);

    grid.appendChild(left); grid.appendChild(right);
    wrap.appendChild(grid);
    app.appendChild(wrap);
  }

  /* ---------- 课程大纲 ---------- */
  function subjTabs(subjects, cur, onPick) {
    const bar = mk('div', 'tabs');
    subjects.forEach((s, i) => {
      const t = mk('div', 'tab' + (i === cur ? ' on' : ''), s.name);
      t.onclick = () => onPick(i);
      bar.appendChild(t);
    });
    return bar;
  }

  function viewOutline() {
    markNav('outline');
    const c = DATA.course;
    const app = $('#app');
    app.innerHTML = '';
    app.appendChild(subjTabs(c.subjects, VIEW.subj, i => { VIEW.subj = i; VIEW.sec = 0; viewOutline(); }));

    const wrap = mk('div', 'wrap');
    const grid = mk('div', 'outline-grid');
    const subj = c.subjects[VIEW.subj] || c.subjects[0];

    const rail = mk('div', 'rail');
    subj.sections.forEach((sec, i) => {
      const s = mk('div', 's' + (i === VIEW.sec ? ' on' : ''), sec.name);
      s.onclick = () => { VIEW.sec = i; viewOutline(); };
      rail.appendChild(s);
    });
    grid.appendChild(rail);

    const main = mk('div', 'card');
    const sec = subj.sections[VIEW.sec] || subj.sections[0];
    const h = mk('div', 'h-row');
    h.appendChild(mk('h3', null, sec.name));
    const totalMin = sec.lessons.reduce((a, l) => a + (l.dur || 0), 0);
    h.appendChild(mk('span', 'muted', `${sec.lessons.length} 节 · ${totalMin} 分钟`));
    main.appendChild(h);

    const tl = mk('div', 'timeline');
    sec.lessons.forEach(l => {
      const row = mk('div', 'lesson' + (l.done ? ' done' : ''));
      row.appendChild(mk('span', 'ico', l.type === '1' ? '视频' : (l.tag || '课')));
      row.appendChild(mk('span', 'n', l.name));
      row.appendChild(mk('span', 'd', l.dur ? l.dur + ' 分钟' : ''));
      row.onclick = () => navTo(`#/lesson/302/${l.id}`);
      tl.appendChild(row);
    });
    main.appendChild(tl);
    grid.appendChild(main);
    wrap.appendChild(grid);
    app.appendChild(wrap);
  }

  /* ---------- 剑雅真题 ---------- */
  function viewExams() {
    markNav('exams');
    const e = DATA.exam;
    const app = $('#app');
    app.innerHTML = '';
    app.appendChild(subjTabs(e.subjects, VIEW.subj, i => { VIEW.subj = i; viewExams(); }));

    const wrap = mk('div', 'wrap');
    const card = mk('div', 'card');
    const filters = mk('div', 'filters');
    ['全部', '填空', '单选', '多选', '匹配', '地图'].forEach((f, i) => {
      const chip = mk('div', 'chip' + (i === 0 ? ' on' : ''), f);
      chip.onclick = () => {
        filters.querySelectorAll('.chip').forEach(x => x.classList.remove('on'));
        chip.classList.add('on');
        renderGroups(cur);
      };
      filters.appendChild(chip);
    });
    card.appendChild(filters);

    const holder = mk('div');
    card.appendChild(holder);
    const subj = e.subjects[VIEW.subj] || e.subjects[0];

    function renderGroups(filter) {
      holder.innerHTML = '';
      subj.groups.forEach(g => {
        let ls = g.lessons;
        if (filter && filter !== '全部') ls = ls.filter(l => (l.name || '').includes(filter));
        if (!ls.length) return;
        const grp = mk('div', 'exam-group');
        grp.appendChild(mk('div', 'gname', g.name));
        ls.forEach(l => {
          const row = mk('div', 'exam-row');
          row.appendChild(mk('span', 'n', l.name));
          row.appendChild(mk('span', 'tag ' + (l.done ? 'purple' : 'gray'), l.done ? '已完成' : '未开始'));
          row.appendChild(mk('span', 'st', l.dur ? l.dur + ' 分钟' : ''));
          row.onclick = () => navTo(`#/lesson/115/${l.id}`);
          grp.appendChild(row);
        });
        holder.appendChild(grp);
      });
      if (!holder.children.length) holder.appendChild(mk('div', 'muted', '该题型下暂无题目'));
    }
    renderGroups('全部');

    wrap.appendChild(card);
    app.appendChild(wrap);
  }

  /* ---------- 课目页 ---------- */
  async function viewLesson(sku, id, pageIndex) {
    markNav('');
    const app = $('#app');
    app.innerHTML = '';
    const page = mk('div', 'player-page');

    const top = mk('div', 'pp-top');
    const back = mk('button', 'back', '← 返回');
    back.onclick = () => history.back();
    top.appendChild(back);
    const ttl = mk('div', 'ttl', '加载中…');
    top.appendChild(ttl);
    page.appendChild(top);

    const body = mk('div', 'pp-body');
    page.appendChild(body);
    app.appendChild(page);

    const dir = sku === '115' ? 'lessons115' : 'lessons';
    let j;
    try {
      const r = await fetch(`data/${dir}/${id}.json`);
      if (!r.ok) throw 0;
      j = await r.json();
    } catch (e) {
      body.innerHTML = '<div class="muted">这节课的数据不在本地（可能未抓取）。</div>';
      return;
    }
    ttl.textContent = j.name || '课目 ' + id;

    // 答案词拼写练习 → 专用流程（词表 → 听音拼写 → 判分 → 自动下一个）
    if (window.WordDrill && window.WordDrill.isDrill(j)) {
      document.body.classList.add('course-mode');
      const locationInfo = DATA.outline?.lessonIndex?.[String(id)];
      const returnHash = locationInfo ? `#/outline/302/${locationInfo.subject}/${locationInfo.categoryId}` : '#/outline/302';
      window.WordDrill.render({ sku, id: String(id), data: j, app, returnHash });
      return;
    }

    if (window.StudyUI && window.StudyUI.canRender(sku, j)) {
      document.body.classList.add('study-mode');
      const initialPage = pageIndex !== undefined && Number.isInteger(Number(pageIndex)) ? Number(pageIndex) : undefined;
      window.StudyUI.render({ sku, id: String(id), data: j, app, initialPage });
      return;
    }
    if (window.CourseUI) {
      document.body.classList.add('course-mode');
      const initialPage = pageIndex !== undefined && Number.isInteger(Number(pageIndex)) ? Number(pageIndex) : undefined;
      const locationInfo = DATA.outline?.lessonIndex?.[String(id)];
      const returnHash = locationInfo ? `#/outline/302/${locationInfo.subject}/${locationInfo.categoryId}` : '#/outline/302';
      window.CourseUI.render({ sku, id: String(id), data: j, app, initialPage, renderComponent, returnHash });
      return;
    }

    const ctx = { lessonId: String(id) };
    const pages = j.pages || [];
    pages.forEach((p, i) => {
      const sec = mk('div', 'page-block');
      sec.appendChild(mk('h4', null, `${String(i + 1).padStart(2, '0')} · ${p.name || '内容'}`));
      (p.data || []).forEach(c => sec.appendChild(renderComponent(c, ctx)));
      body.appendChild(sec);
    });

    // 底部进度条
    const bar = mk('div', 'pp-bar');
    const wrapBar = mk('div', 'bar');
    const fill = mk('i'); fill.style.width = '0%';
    wrapBar.appendChild(fill);
    bar.appendChild(wrapBar);
    bar.appendChild(mk('span', 'cnt', `${pages.length} 页`));
    page.appendChild(bar);

    window.onscroll = () => {
      const h = document.body.scrollHeight - innerHeight;
      const p = h > 0 ? Math.min(100, Math.max(0, scrollY / h * 100)) : 0;
      fill.style.width = p.toFixed(1) + '%';
    };
  }

  /* ---------- 路由 ---------- */
  async function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const p = h.split('/');
    document.body.classList.remove('study-mode', 'course-mode', 'corpus-study-mode');
    document.querySelectorAll('.study-modal-backdrop,.selection-tools').forEach(x => x.remove());
    window.onscroll = null;
    if (window.StudyUI) window.StudyUI.deactivate();
    if (window.CourseUI) window.CourseUI.deactivate();
    if (window.CorpusUI) window.CorpusUI.deactivate();
    window.scrollTo(0, 0);
    const ctx = { DATA, VIEW, app: $('#app'), markNav, navTo, mk };
    if (p[0] === 'outline') {
      if (p[2] !== undefined) VIEW.subj = Number(p[2]) || 0;
      VIEW.outlineCategories ||= {};
      if (p[3] !== undefined) VIEW.outlineCategories[VIEW.subj] = Number(p[3]);
      window.SiteViews.outline(ctx);
    }
    else if (p[0] === 'exams') {
      if (p[1] !== undefined) VIEW.examSubj = Number(p[1]) || 0;
      window.SiteViews.exams(ctx);
    }
    else if (p[0] === 'records') window.SiteViews.records(ctx);
    else if (p[0] === 'corpus' && p[1] === 'learn') await window.CorpusUI.learn(ctx, p[2] || 'practice', p[3] || 'recommend');
    else if (p[0] === 'corpus' && p[1] === 'result') window.CorpusUI.result(ctx, p[2]);
    else if (p[0] === 'corpus' && p[1] === 'table') await window.CorpusUI.table(ctx, p[2]);
    else if (p[0] === 'corpus' && p[1] === 'cards') await window.CorpusUI.cards(ctx, p[2]);
    else if (p[0] === 'corpus') await window.CorpusUI.home(ctx);
    else if (p[0] === 'lesson') await viewLesson(p[1] || '302', p[2], p[3]);
    else window.SiteViews.today(ctx);
  }

  (async function init() {
    bindTop();
    const [courseData, outlineData] = await Promise.all([
      fetch('data/app.json').then(r => r.json()),
      fetch('data/course-outline.json').then(r => r.json())
    ]);
    DATA = courseData;
    DATA.outline = outlineData;
    window.addEventListener('hashchange', route);
    route();
  })();
})();

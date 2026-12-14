(() => {
  const KEY = 'bcz.study.v2';
  let active = null;
  let timer = null;
  let started = 0;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = n => [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(x => String(x).padStart(2, '0')).join(':');
  function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); return { lessons: d.lessons || {}, history: d.history || [] }; } catch { return { lessons: {}, history: [] }; } }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
  function state(db, sku, id) {
    const key = `${sku}:${id}`;
    db.lessons[key] ||= { sku, id, pageIndex: 0, elapsed: 0, answers: {}, highlights: {}, notes: {}, review: {}, submitted: {}, quiz: {}, subjective: {}, completed: false, updatedAt: Date.now() };
    const value = db.lessons[key]; value.submitted ||= {}; value.answers ||= {}; value.quiz ||= {}; value.subjective ||= {}; value.elapsed ||= 0;
    return value;
  }
  function touch() {
    if (!active) return;
    const fresh = load(); const key = `${active.sku}:${active.id}`; const latest = fresh.lessons[key];
    if (latest) ['answers', 'quiz', 'subjective', 'highlights', 'notes', 'review'].forEach(field => {
      if (latest[field] !== undefined) active.state[field] = latest[field];
    });
    active.state.updatedAt = Date.now(); fresh.lessons[key] = active.state; active.db = fresh; save(fresh);
  }
  function historyOpen() {
    if (!active) return;
    touch();
    const { db, sku, id, data, state: current } = active;
    const item = { sku, id, name: data.name, at: Date.now(), completed: !!current.completed };
    db.history = [item, ...db.history.filter(x => !(x.sku === sku && x.id === id))].slice(0, 100);
    current.updatedAt = Date.now(); save(db);
  }
  function saveElapsed() {
    if (!active || !started) return;
    active.state.elapsed += Math.floor((Date.now() - started) / 1000); started = Date.now(); touch();
  }
  function stopTimer() { if (timer) { saveElapsed(); clearInterval(timer); timer = null; } }
  function startTimer() {
    stopTimer(); if (!active) return; started = Date.now();
    timer = setInterval(() => {
      if (!active) return stopTimer();
      const total = active.state.elapsed + Math.floor((Date.now() - started) / 1000);
      const node = $('.course-timer span'); if (node) node.textContent = fmt(total);
      if (total % 5 === 0) { active.state.elapsed = total; started = Date.now(); touch(); }
    }, 1000);
  }
  function flush() { if (active) { saveElapsed(); touch(); } }
  function render({ sku, id, data, app, initialPage, renderComponent, returnHash }) {
    stopTimer();
    const db = load(); const current = state(db, sku, id);
    if (Number.isInteger(initialPage)) current.pageIndex = initialPage;
    current.pageIndex = Math.max(0, Math.min(current.pageIndex || 0, Math.max(0, data.pages.length - 1)));
    const sections = new Map((data.sections || []).map(section => [Number(section.id), section]));
    const chapters = data.pages.map((page, index) => {
      const section = sections.get(Number(page.sectionId));
      return { index, pageId: page.id, sectionId: page.sectionId, name: section?.name || page.name || `第 ${index + 1} 节`, pageName: page.name || '' };
    });
    const hasVideo = data.pages.some(page => (page.data || []).some(component => component.componentName === 'video'));
    active = { sku, id, data, app, db, state: current, renderComponent, returnHash: returnHash || '#/outline/302', chapters };
    app.innerHTML = '';
    const shell = make('div', `course-shell${hasVideo ? ' video-shell' : ''}${chapters.length > 1 ? ' has-chapters' : ''}`);
    shell.innerHTML = `
      <header class="course-head"><button class="course-brand" aria-label="返回课程大纲"><span>雅</span>雅思学习</button><div class="course-title"></div><div class="course-spacer"></div><button class="course-rail-toggle" title="收起 / 展开章节目录">目录 ⇥</button><div class="course-timer">◷ <span>00:00:00</span></div><button class="course-exit">⏻ 退出</button></header>
      <div class="course-workspace"><main class="course-main"><div class="course-page-label"></div><div class="course-components"></div></main><aside class="course-chapters"><div class="course-chapter-title"></div><div class="course-chapter-subtitle">章节目录</div><nav class="course-chapter-list" aria-label="课目章节"></nav></aside></div>
      <footer class="course-foot"><button class="course-prev">← 上一页</button><div class="course-progress"><div><i></i></div><span></span></div><button class="course-next">下一页 →</button></footer>
      <div class="course-gate-message" role="alert" aria-live="assertive" tabindex="-1" hidden></div>
      <div class="course-complete" role="dialog" aria-modal="true" hidden><div><h2>本节学习完成</h2><p>页码、学习用时和完成状态已保存。</p><div><button class="course-review">再复习一遍</button><button class="course-back">返回课程大纲</button></div></div></div>`;
    app.appendChild(shell);
    const back = () => { flush(); location.hash = active.returnHash; };
    $('.course-brand', shell).onclick = back;
    $('.course-exit', shell).onclick = back;
    $('.course-prev', shell).onclick = () => change(-1);
    $('.course-next', shell).onclick = () => change(1);
    $('.course-review', shell).onclick = () => { $('.course-complete', shell).hidden = true; current.pageIndex = 0; touch(); renderPage(); history.replaceState(null, '', `#/lesson/${sku}/${id}/0`); };
    $('.course-back', shell).onclick = back;
    const railBtn = $('.course-rail-toggle', shell);
    const railHidden = localStorage.getItem('bcz.rail') === '1';
    shell.classList.toggle('rail-hidden', railHidden);
    railBtn.textContent = railHidden ? '目录 ⇤' : '目录 ⇥';
    railBtn.onclick = () => {
      const on = shell.classList.toggle('rail-hidden');
      localStorage.setItem('bcz.rail', on ? '1' : '0');
      railBtn.textContent = on ? '目录 ⇤' : '目录 ⇥';
    };
    $('.course-chapter-title', shell).textContent = data.name || '课程学习';
    const chapterList = $('.course-chapter-list', shell);
    chapters.forEach(chapter => {
      const item = make('button', 'course-chapter');
      item.dataset.pageIndex = String(chapter.index);
      item.appendChild(make('i', 'course-chapter-state'));
      const text = make('span', 'course-chapter-name', chapter.name);
      if (chapter.pageName && chapter.pageName !== chapter.name && !/^页面\d+$/.test(chapter.pageName)) text.appendChild(make('small', '', chapter.pageName));
      item.appendChild(text);
      item.onclick = () => goToPage(chapter.index);
      chapterList.appendChild(item);
    });
    renderPage(); historyOpen(); startTimer();
  }
  function renderPage() {
    if (!active) return;
    clearGate();
    const { data, state: current, app, renderComponent, sku, id, chapters } = active;
    const page = data.pages[current.pageIndex];
    const chapter = chapters[current.pageIndex];
    $('.course-title', app).textContent = data.name || '课程学习';
    $('.course-page-label', app).textContent = `${chapter?.name || page.name || '学习内容'} · 第 ${current.pageIndex + 1}/${data.pages.length} 节`;
    const holder = $('.course-components', app); holder.innerHTML = '';
    active.pageGuards = [];
    (page.data || []).forEach(c => holder.appendChild(renderComponent(c, {
      lessonId: String(id), sku, pageId: page.id, componentId: String(c.id ?? c.componentName),
      registerGuard: guard => active?.pageGuards?.push(guard)
    })));
    if (!(page.data || []).length) holder.appendChild(make('p', 'course-empty', '本页为过渡页，点击“下一页”继续。'));
    $('.course-prev', app).disabled = current.pageIndex === 0;
    $('.course-next', app).textContent = current.pageIndex === data.pages.length - 1 ? '完成学习 ✓' : '下一节 →';
    const progress = Math.round((current.pageIndex + 1) / data.pages.length * 100);
    $('.course-progress i', app).style.width = `${progress}%`;
    $('.course-progress span', app).textContent = `${current.pageIndex + 1} / ${data.pages.length}`;
    $('.course-timer span', app).textContent = fmt(current.elapsed + (started ? Math.floor((Date.now() - started) / 1000) : 0));
    $$('.course-chapter', app).forEach((node, index) => {
      const selected = index === current.pageIndex;
      node.classList.toggle('active', selected);
      node.classList.toggle('done', !!current.submitted[String(data.pages[index].id)] || (current.completed && index <= current.pageIndex));
      if (selected) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    // 组件渲染后可能再次重绘，稍后再补一次
    setTimeout(() => { try { restoreCourseHighlights(); } catch (e) { } }, 350);
    try { restoreCourseHighlights(); } catch (e) { }
  }

  function toast(text) {
    document.querySelector('.cp-toast')?.remove();
    const t = make('div', 'cp-toast', text);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  // ---------- 划选高光 / 笔记（正课页面） ----------
  let pendingSel = null;

  function coursePageKey() { return String(active?.state?.pageIndex ?? 0); }
  function courseHighlights() {
    if (!active) return [];
    const st = active.state;
    st.highlights ||= {};
    st.highlights[coursePageKey()] ||= [];
    return st.highlights[coursePageKey()];
  }
  function courseNotes() {
    if (!active) return {};
    active.state.notes ||= {};
    return active.state.notes;
  }
  // 用 .course-components 的顶层子块作为"段落"单位（正课内容结构不固定，可能没有 <p>）
  function courseBlocks() {
    const holder = active ? $('.course-components', active.app) : null;
    return holder ? [...holder.children] : [];
  }
  function courseBlockOf(node) {
    const holder = active ? $('.course-components', active.app) : null;
    if (!holder) return null;
    let e = node.nodeType === 1 ? node : node.parentElement;
    while (e && e.parentElement !== holder) e = e.parentElement;
    return e && holder.contains(e) ? e : null;
  }
  function courseTextRange(p, start, end) {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let pos = 0, sn, so, en, eo, n;
    while ((n = walker.nextNode())) {
      const next = pos + n.textContent.length;
      if (!sn && start <= next) { sn = n; so = Math.max(0, start - pos); }
      if (end <= next) { en = n; eo = Math.max(0, end - pos); break; }
      pos = next;
    }
    if (!sn || !en) return null;
    const r = document.createRange(); r.setStart(sn, so); r.setEnd(en, eo); return r;
  }
  function courseApplyHighlight(h) {
    const p = courseBlocks()[h.pIndex];
    if (!p) return;
    const range = courseTextRange(p, h.start, h.end);
    if (!range || range.collapsed) return;
    const span = make('span', 'user-highlight');
    span.dataset.highlightId = h.id;
    span.title = courseNotes()[h.id] || h.note || '点击添加笔记';
    try {
      range.surroundContents(span);
    } catch (e1) {
      try {
        const frag = range.extractContents();
        span.appendChild(frag);
        range.insertNode(span);
      } catch (e2) {
        return;
      }
    }
    span.onclick = () => openNoteModal(h);
  }
  function restoreCourseHighlights() {
    if (!active) return;
    courseHighlights().slice().sort((a, b) => b.pIndex - a.pIndex || b.start - a.start).forEach(courseApplyHighlight);
  }
  function hideTools() { $$('.selection-tools').forEach(x => x.remove()); }
  function showTools(rect) {
    hideTools();
    const tools = make('div', 'selection-tools');
    const note = make('button', '', 'Notes');
    const hi = make('button', '', 'Highlight');
    note.onclick = () => { saveHighlight(true); };
    hi.onclick = () => { saveHighlight(false); };
    tools.append(note, hi);
    tools.style.visibility = 'hidden';
    document.body.appendChild(tools);
    // 优先浮在选区正上方并居中；上方不够才放下面
    const w = tools.offsetWidth || 150, h = tools.offsetHeight || 30;
    let left = rect.left + rect.width / 2 - w / 2;
    let top = rect.top - h - 8;
    if (top < 70) top = rect.bottom + 8;
    left = Math.max(8, Math.min(innerWidth - w - 8, left));
    tools.style.left = `${left}px`;
    tools.style.top = `${top}px`;
    tools.style.visibility = '';
  }
  function computeSelection() {
    if (!active) return null;
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed || !sel.toString().trim()) return null;
    const range = sel.getRangeAt(0);
    const holder = $('.course-components', active.app);
    if (!holder?.contains(range.startContainer) || !holder.contains(range.endContainer)) return null;
    const sp = courseBlockOf(range.startContainer), ep = courseBlockOf(range.endContainer);
    if (!sp || sp !== ep) return { error: '请在一个段落内划选文字' };
    const sr = range.cloneRange(); sr.selectNodeContents(sp); sr.setEnd(range.startContainer, range.startOffset);
    const er = range.cloneRange(); er.selectNodeContents(sp); er.setEnd(range.endContainer, range.endOffset);
    const paragraphs = courseBlocks();
    const h = {
      id: `h${Date.now()}`, pIndex: paragraphs.indexOf(sp),
      start: sr.toString().length, end: er.toString().length, text: sel.toString(), note: ''
    };
    return { h, rect: range.getBoundingClientRect() };
  }
  function captureCourseSelection() {
    hideTools();
    const res = computeSelection();
    if (!res) return;
    if (res.error) { toast(res.error); return; }
    pendingSel = res.h;
    showTools(res.rect);
  }
  function persistNow() {
    if (!active) return;
    const db = load();
    const key = `${active.sku}:${active.id}`;
    active.state.updatedAt = Date.now();
    db.lessons[key] = active.state;
    save(db); active.db = db;
  }
  function saveHighlight(openNotes) {
    const res = computeSelection();
    const h = (res && res.h) || pendingSel;
    if (!h) return;
    touch();                    // 先与磁盘对齐
    courseHighlights().push(h);
    persistNow();
    (window.__hlLog ||= []).push({ step: 'persist', ls: JSON.parse(localStorage.getItem('bcz.study.v2') || '{}').lessons?.[`${active.sku}:${active.id}`]?.highlights });               // 直接写回（touch 会用磁盘旧值覆盖内存改动）
    restoreCourseHighlights();
    const notes = courseNotes();
    if (openNotes) { openNoteModal(h); }
    else { toast('已高光'); }
    hideTools(); getSelection().removeAllRanges(); pendingSel = null;
  }
  function openNoteModal(h) {
    document.querySelector('.hl-modal')?.remove();
    const back = make('div', 'hl-modal');
    const panel = make('div', 'hl-panel');
    panel.appendChild(make('div', 'hl-quote', h.text));
    const area = make('textarea', 'hl-input');
    area.placeholder = '写下你的笔记…';
    area.value = courseNotes()[h.id] || h.note || '';
    panel.appendChild(area);
    const row = make('div', 'hl-actions');
    const save = make('button', 'btn', '保存');
    const del = make('button', 'btn ghost', '删除高光');
    const close = make('button', 'btn ghost', '关闭');
    row.append(save, del, close); panel.appendChild(row);
    back.appendChild(panel); document.body.appendChild(back);
    area.focus();
    save.onclick = () => {
      courseNotes()[h.id] = area.value; h.note = area.value; persistNow();
      const mark = document.querySelector(`[data-highlight-id="${h.id}"]`);
      if (mark) mark.title = area.value || '点击添加笔记';
      back.remove(); toast('笔记已保存');
    };
    del.onclick = () => {
      touch();
      const hs = courseHighlights(); const i = hs.findIndex(x => x.id === h.id);
      if (i >= 0) hs.splice(i, 1);
      delete courseNotes()[h.id]; persistNow();
      document.querySelectorAll(`[data-highlight-id="${h.id}"]`).forEach(sp => {
        const parent = sp.parentNode; while (sp.firstChild) parent.insertBefore(sp.firstChild, sp); sp.remove(); parent.normalize();
      });
      back.remove(); toast('已删除');
    };
    close.onclick = () => back.remove();
    back.onclick = e => { if (e.target === back) back.remove(); };
  }
  function setupCourseSelection() {
    document.addEventListener('mouseup', e => {
      if (!active || e.target.closest('.selection-tools,.hl-modal')) return;
      setTimeout(captureCourseSelection, 20);
    });
    document.addEventListener('mousedown', e => { if (!e.target.closest('.selection-tools')) hideTools(); });
  }
  setupCourseSelection();
  function pendingInPage(page) {
    if (!active || !window.CourseInteractions) return [];
    const pending = [];
    (page.data || []).forEach(component => {
      const ctx = { sku: active.sku, lessonId: String(active.id), pageId: String(page.id), componentId: String(component.id ?? component.componentName) };
      if (component.attrs?.videoSource) {
        (component.attrs.breakpoints || []).forEach(bp => (bp.exercises || []).filter(exercise => exercise.componentName !== 'button').forEach(exercise => {
          if (!window.CourseInteractions.isComplete(ctx, exercise)) pending.push({ kind: 'video', component, exercise });
        }));
      } else if (window.CourseInteractions.isRequired(component) && !window.CourseInteractions.isComplete(ctx, component)) {
        pending.push({ kind: 'component', component });
      }
    });
    return pending;
  }
  function showGate(message, target) {
    const node = $('.course-gate-message', active.app);
    if (node) { node.textContent = message; node.hidden = false; node.focus({ preventScroll: true }); }
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function clearGate() { const node = $('.course-gate-message', active?.app); if (node) node.hidden = true; }
  function canNavigate(targetIndex) {
    if (!active) return false;
    const currentIndex = active.state.pageIndex;
    if (targetIndex <= currentIndex) return true;
    const lastRequiredIndex = Math.min(active.data.pages.length - 1, targetIndex >= active.data.pages.length ? active.data.pages.length - 1 : targetIndex - 1);
    for (let index = currentIndex; index <= lastRequiredIndex; index++) {
      const pending = pendingInPage(active.data.pages[index]);
      if (!pending.length) continue;
      const first = pending[0];
      if (index === currentIndex && first.kind === 'video') {
        const guard = active.pageGuards?.find(x => x.componentId === String(first.component.id ?? first.component.componentName)) || active.pageGuards?.[0];
        guard?.reveal();
      } else if (index === currentIndex) {
        const id = String(first.component.id ?? first.component.componentName);
        const card = [...active.app.querySelectorAll('.ci-objective')].find(x => x.dataset.componentId === id);
        card?.classList.add('gate-attention');
        setTimeout(() => card?.classList.remove('gate-attention'), 1600);
        showGate(`本节还有 ${pending.length} 道必答题未提交。请先作答并点击“提交答案”，再进入下一节。`, card);
      } else {
        showGate(`第 ${index + 1} 节还有 ${pending.length} 道必答题未提交，不能跳过。可先进入该节完成作答。`);
      }
      if (index === currentIndex && first.kind === 'video') showGate(`本节还有 ${pending.length} 道视频题未提交。已完成断点定位，请作答后再继续。`);
      return false;
    }
    return true;
  }
  function goToPage(index) {
    if (!active || index === active.state.pageIndex) return;
    if (!canNavigate(index)) return;
    saveElapsed();
    active.state.pageIndex = Math.max(0, Math.min(active.data.pages.length - 1, index));
    active.state.completed = false;
    touch(); historyOpen();
    history.replaceState(null, '', `#/lesson/${active.sku}/${active.id}/${active.state.pageIndex}`);
    renderPage();
  }
  function change(delta) {
    if (!active) return;
    const { data, state: current, sku, id, app } = active;
    if (delta > 0 && !canNavigate(current.pageIndex + 1)) return;
    saveElapsed();
    const page = data.pages[current.pageIndex];
    current.submitted[String(page.id)] = true;
    if (delta > 0 && current.pageIndex === data.pages.length - 1) {
      current.completed = true; touch(); historyOpen(); stopTimer();
      $('.course-complete', app).hidden = false; $('.course-back', app).focus();
      return;
    }
    current.pageIndex = Math.max(0, Math.min(data.pages.length - 1, current.pageIndex + delta));
    current.completed = false; touch(); historyOpen();
    history.replaceState(null, '', `#/lesson/${sku}/${id}/${current.pageIndex}`);
    renderPage();
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  function deactivate() { stopTimer(); active = null; }
  window.CourseUI = { render, stopTimer, flush, deactivate };
})();

(() => {
  const STORE_KEY = 'bcz.study.v2';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const norm = v => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const fmtTime = n => [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(x => String(x).padStart(2, '0')).join(':');
  const strip = html => { const d = document.createElement('div'); d.innerHTML = String(html || ''); return d.textContent.trim(); };
  const htmlBlock = (value, cls) => { const d = make('div', cls || 'rt'); d.innerHTML = String(value || ''); return d; };
  let db = loadDB();
  let active = null;
  let timerId = null;
  let timerStarted = 0;
  let pendingSelection = null;

  function loadDB() {
    try { const d = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); return { lessons: d.lessons || {}, history: d.history || [] }; }
    catch { return { lessons: {}, history: [] }; }
  }
  function saveDB() { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  function lessonState(sku, id) {
    const key = `${sku}:${id}`;
    if (!db.lessons[key]) db.lessons[key] = { sku, id, pageIndex: 0, elapsed: 0, answers: {}, highlights: {}, notes: {}, review: {}, submitted: {}, completed: false, updatedAt: Date.now() };
    const s = db.lessons[key];
    s.answers ||= {}; s.highlights ||= {}; s.notes ||= {}; s.review ||= {}; s.submitted ||= {}; s.elapsed ||= 0; s.pageIndex ||= 0;
    return s;
  }
  function touch() { if (!active) return; active.state.updatedAt = Date.now(); saveDB(); }
  function recordOpen() {
    const { sku, id, data, state } = active;
    const prev = db.history.find(x => x.sku === sku && x.id === id) || {};
    let answered = 0;
    try {
      Object.values(state.answers || {}).forEach(p => { if (p && typeof p === 'object') Object.values(p).forEach(v => { if (Array.isArray(v) ? v.length : String(v == null ? '' : v).trim()) answered++; }); });
    } catch (e) {}
    const item = Object.assign({}, prev, {
      sku, id, name: examTitle(data), at: Date.now(), completed: !!state.completed,
      time: Math.max(prev.time || 0, state.elapsed || 0),
      answered: Math.max(prev.answered || 0, answered)
    });
    db.history = [item, ...db.history.filter(x => !(x.sku === sku && x.id === id))].slice(0, 100);
    saveDB();
  }
  function toast(text) {
    let t = $('.study-toast');
    if (!t) { t = make('div', 'study-toast'); document.body.appendChild(t); }
    t.textContent = text; t.classList.add('show'); clearTimeout(t._timer); t._timer = setTimeout(() => t.classList.remove('show'), 1800);
  }
  function isReading(sku) { return String(sku) === '115'; }
  function isExam() { return localStorage.getItem('ielts.studyMode') === 'exam'; }
  function examLimit() { return active && active.kind === 'reading' ? 3600 : active && active.kind === 'listening' ? 1800 : 0; }
  function canRender(sku, data) {
    return isReading(sku) && Array.isArray(data.pages) && data.pages.length > 0;
  }
  function stopTimer() {
    if (timerId) { saveElapsed(); clearInterval(timerId); timerId = null; }
  }
  function saveElapsed() {
    if (!active || !timerStarted) return;
    active.state.elapsed += Math.floor((Date.now() - timerStarted) / 1000);
    timerStarted = Date.now(); touch();
  }
  function startTimer() {
    stopTimer();
    if (!active) return;
    timerStarted = Date.now();
    timerId = setInterval(() => {
      if (!active) return stopTimer();
      const elapsed = active.state.elapsed + Math.floor((Date.now() - timerStarted) / 1000);
      const t = $('.study-timer span');
      const limit = isExam() ? examLimit() : 0;
      if (t) t.textContent = fmtTime(limit ? Math.max(0, limit - elapsed) : elapsed);
      if (limit && elapsed >= limit) { stopTimer(); if (!active.state.completed) gradeAll(); return; }
      if (elapsed % 5 === 0) { active.state.elapsed = elapsed; timerStarted = Date.now(); touch(); }
    }, 1000);
  }

  function render({ sku, id, data, app, initialPage }) {
    stopTimer();
    db = loadDB();
    const state = lessonState(sku, id);
    if (Number.isInteger(initialPage)) state.pageIndex = initialPage;
    state.pageIndex = Math.max(0, Math.min(state.pageIndex, Math.max(0, data.pages.length - 1)));
    active = { sku, id, data, app, state };
    app.innerHTML = '';
    const shell = make('div', 'study-shell');
    shell.innerHTML = `
      <header class="study-head">
        <div class="study-brand"><span class="study-brand-mark">雅</span>雅思学习</div>
        <div class="study-title"></div><div class="study-head-spacer"></div>
        <div class="study-timer" title="本次学习计时">◷ <span>00:00:00</span></div>
        <button class="study-icon-btn notes-button" title="高光与笔记" aria-label="高光与笔记">✎</button>
        <button class="study-icon-btn pause-button" title="暂停" aria-label="暂停">Ⅱ</button>
        <button class="study-icon-btn translate-button" title="显示或隐藏译文" aria-label="显示或隐藏译文">译</button>
        <button class="study-icon-btn exit-button" title="保存并退出" aria-label="保存并退出">⏻</button>
        <button class="study-submit">交卷</button>
      </header>
      <main class="study-main">
        <div class="study-instruction"><strong></strong><span></span></div>
        <div class="study-columns">
          <section class="study-panel study-article" aria-label="阅读文章"><div class="study-scroll reading-article"></div></section>
          <section class="study-panel study-question-panel" aria-label="阅读题目"><div class="study-scroll reading-questions"></div></section>
        </div>
      </main>
      <footer class="study-foot">
        <button class="review-btn"><i class="review-dot"></i>Review</button>
        <span class="study-passage-name"></span><nav class="question-nav" aria-label="题号导航"></nav>
        <div class="study-foot-spacer"></div><div class="passage-nav"><button class="prev-page" aria-label="上一篇">←</button><button class="next-page" aria-label="下一篇">→</button></div>
      </footer>
      <aside class="study-drawer" aria-label="高光与笔记"><div class="study-drawer-head"><h3>高光与笔记</h3><button class="study-icon-btn close-drawer" aria-label="关闭">×</button></div><div class="study-note-list"></div><button class="btn ghost export-progress">导出学习记录</button></aside>`;
    app.appendChild(shell);
    const modeBtn = make('button', 'study-mode-btn', isExam() ? '考试模式' : '练习模式');
    modeBtn.title = '切换 考试模式 / 练习模式';
    modeBtn.type = 'button';
    modeBtn.onclick = () => { localStorage.setItem('ielts.studyMode', isExam() ? 'practice' : 'exam'); render({ sku, id, data, app }); };
    $('.study-head', shell).insertBefore(modeBtn, $('.study-timer', shell));
    shell.classList.toggle('exam-mode', isExam());
    $('.study-title', shell).textContent = examTitle(data);
    $('.notes-button', shell).onclick = () => $('.study-drawer', shell).classList.add('open');
    $('.close-drawer', shell).onclick = () => $('.study-drawer', shell).classList.remove('open');
    $('.pause-button', shell).onclick = pauseDialog;
    $('.exit-button', shell).onclick = () => { saveElapsed(); touch(); location.hash = '#/exams'; };
    $('.translate-button', shell).onclick = () => { $('.study-article', shell).classList.toggle('show-translation'); };
    $('.study-submit', shell).onclick = confirmSubmit;
    $('.prev-page', shell).onclick = () => changePage(-1);
    $('.next-page', shell).onclick = () => changePage(1);
    $('.review-btn', shell).onclick = toggleReview;
    $('.export-progress', shell).onclick = exportProgress;
    document.removeEventListener('keydown', escapeHandler);
    document.addEventListener('keydown', escapeHandler);
    renderPage();
    recordOpen();
    startTimer();
  }
  function examTitle(data) {
    const section = (data.sections || []).find(s => /剑雅\d+/i.test(s.name || ''));
    const m = (section?.name || '').match(/剑雅\d+/i);
    return `${m ? m[0] : '剑雅真题'} ${data.name}`;
  }
  function pageKey() { return String(active.data.pages[active.state.pageIndex].id); }
  function pageHighlights() { return active.state.highlights[pageKey()] ||= []; }
  function pageAnswers() { return active.state.answers[pageKey()] ||= {}; }
  function isSubmitted() { return !!active.state.submitted[pageKey()]; }

  function renderPage() {
    if (!active) return;
    const { data, state, app } = active;
    const page = data.pages[state.pageIndex];
    const components = page.data || [];
    const articleComponent = components.find(c => c.componentName === 'translateRichText');
    const audioComponents = components.filter(c => c.componentName === 'audioSetDoubleTitle');
    const writingComponents = components.filter(c => c.componentName === 'ieltsParagraph');
    const speakingComponents = components.filter(c => /ielts(Two|Three)Step/.test(c.componentName));
    const kind = articleComponent ? 'reading' : audioComponents.length ? 'listening' : writingComponents.length ? 'writing' : speakingComponents.length ? 'speaking' : 'general';
    active.kind = kind;
    const article = $('.reading-article', app);
    const questions = $('.reading-questions', app);
    article.innerHTML = '';
    questions.innerHTML = '';
    $('.study-shell', app).classList.remove('reading-page', 'listening-page', 'writing-page', 'speaking-page', 'general-page');
    $('.study-shell', app).classList.add(`${kind}-page`);
    if (articleComponent) {
      article.innerHTML = articleComponent.attrs?.richText || '<p>本篇没有文章数据。</p>';
      components.filter(c => c !== articleComponent).forEach(c => questions.appendChild(renderQuestionComponent(c)));
    } else if (audioComponents.length) {
      audioComponents.forEach(c => article.appendChild(renderAudioSet(c)));
      components.filter(c => c.componentName !== 'audioSetDoubleTitle').forEach(c => questions.appendChild(renderQuestionComponent(c)));
    } else if (writingComponents.length) {
      writingComponents.forEach(c => { article.appendChild(renderWritingPrompt(c)); questions.appendChild(renderWritingEditor(c)); });
    } else if (speakingComponents.length) {
      speakingComponents.forEach(c => { article.appendChild(renderSpeakingPrompt(c)); questions.appendChild(renderSpeakingEditor(c)); });
    } else {
      questions.innerHTML = '';
      // 用本页首次出现的 "Questions N" 作为题号起点，避免编号从 1 乱起
      try {
        const raw = JSON.stringify(page.data || []).replace(/<[^>]+>/g, ' ');
        const m = raw.match(/Questions?\s*(\d+)/i);
        questionSeq = m ? Number(m[1]) - 1 : 0;
      } catch (e) { questionSeq = 0; }
      components.forEach(c => questions.appendChild(renderQuestionComponent(c)));
      if (!components.length) questions.innerHTML = '<p>本页为过渡页，点击底部箭头继续。</p>';
    }
    localizeMedia(article); localizeMedia(questions);
    article.classList.add('reading-article');
    $('.study-instruction strong', app).textContent = page.name || `Passage ${state.pageIndex + 1}`;
    $('.study-instruction span', app).textContent = page.attrs?.describe || 'Read the text and answer the questions.';
    $('.study-passage-name', app).textContent = page.name || `Passage ${state.pageIndex + 1}`;
    $('.prev-page', app).disabled = state.pageIndex === 0;
    $('.next-page', app).disabled = state.pageIndex === data.pages.length - 1;
    $('.study-shell', app).classList.toggle('submitted', isSubmitted());
    $('.study-submit', app).textContent = isSubmitted() ? '查看成绩' : '交卷';
    decorateFlags(questions);
    try {
      const wl = wordLimitOf((($('.study-instruction', app) || {}).innerText || '') + ' ' + (questions.innerText || ''));
      if (wl) $$('.reading-input', questions).forEach(i => { i.dataset.wlimit = wl; });
    } catch (e) {}
    restoreAnswers();
    if (isSubmitted()) applyGradeStyles();
    restoreHighlights();
    renderQuestionNav();
    renderNotes();
    updateReview();
    const elapsed = state.elapsed + (timerStarted ? Math.floor((Date.now() - timerStarted) / 1000) : 0);
    $('.study-timer span', app).textContent = fmtTime(elapsed);
    $('.study-article .study-scroll', app).scrollTop = 0;
    $('.study-question-panel .study-scroll', app).scrollTop = 0;
  }

  function renderAudioSet(c) {
    const a = c.attrs || {};
    const box = make('section', 'listening-audio');
    // 友好标题：不暴露原始文件名
    const m = String(a.audioName || '').match(/part\s*(\d)/i) || String(a.audioName || '').match(/p(\d)\./i);
    const secs = Number(a.duration) || 0;
    const mm = Math.floor(secs / 60), ss = Math.round(secs % 60);
    const title = m ? `听力录音 · Part ${m[1]}` : '听力录音';
    const time = secs ? `（${mm}:${String(ss).padStart(2, '0')}）` : '';
    const h3 = make('h3', '', title);
    if (time) h3.appendChild(make('span', 'audio-duration-hint', ' ' + time));
    box.appendChild(h3);
    const audio = localAudio(a.audioUrl); audio.preload = 'metadata'; box.appendChild(audio);
    if (isExam()) {
      audio.controls = false; audio.autoplay = true;
      const once = make('button', 'listen-once', '▶ 播放录音（只播一次）'); once.type = 'button';
      once.onclick = () => { if (once.disabled) return; once.disabled = true; once.textContent = '播放中…'; audio.play().catch(() => { once.disabled = false; once.textContent = '▶ 播放录音（只播一次）'; }); };
      audio.addEventListener('ended', () => {
        once.disabled = true; once.textContent = '录音已播放完毕';
        if (!isExam() || isSubmitted()) return;
        const next = active.state.pageIndex + 1;
        if (next < active.data.pages.length) {
          active.autoListen = true;
          changePage(1);
        }
      });
      box.appendChild(once);
      audio.addEventListener('play', () => { once.disabled = true; once.textContent = '播放中…'; });
    }
    const transcript = make('details', 'audio-transcript');
    transcript.open = isSubmitted();
    transcript.appendChild(make('summary', 'pre-submit-only', '听力原文与译文（交卷后显示，请先完成作答）'));
    transcript.appendChild(make('summary', 'post-submit-only', '听力原文与译文（点击句子可跳转播放）'));
    const lines = make('div', 'transcript-lines');
    (a.breakpoints || []).forEach(bp => {
      const row = make('button', 'transcript-line');
      row.type = 'button';
      row.appendChild(make('span', 'transcript-en', strip(bp.text)));
      row.appendChild(make('span', 'transcript-cn', strip(bp.textEng)));
      row.onclick = () => { audio.currentTime = Math.max(0, Number(bp.breakPoint) || 0); audio.play().catch(() => {}); };
      lines.appendChild(row);
    });
    transcript.appendChild(lines);
    box.appendChild(transcript);
    return box;
  }
  function renderWritingPrompt(c) {
    const a = c.attrs || {};
    const box = make('section', 'writing-prompt');
    box.appendChild(htmlBlock(a.stemText || a.content));
    return box;
  }
  function renderWritingEditor(c) {
    const box = make('section', 'writing-answer');
    box.appendChild(make('h3', '', '你的作答'));
    const area = make('textarea', 'writing-editor');
    area.placeholder = '在这里输入你的作文，内容会自动保存…';
    const answers = pageAnswers(); area.value = answers.response || '';
    const count = make('div', 'writing-count');
    const update = () => {
      const text = area.value.trim(); const n = text ? text.split(/\s+/).length : 0;
      const need = /WRITING\s*TASK\s*2/i.test(($('.study-article', active.app) || {}).innerText || '') ? 250 : 150;
      count.textContent = `${n} 词 · 建议至少 ${need} 词（不足会扣分）· 自动保存`;
      count.classList.toggle('low', n > 0 && n < need);
    };
    area.oninput = () => { answers.response = area.value; touch(); update(); };
    update(); box.append(area, count);
    box.appendChild(make('p', 'writing-note', '本地版保存作文与用时，不进行 AI 自动评分。'));
    return box;
  }
  function renderSpeakingPrompt(c) {
    const a = c.attrs || {};
    const box = make('section', 'speaking-prompt');
    box.appendChild(htmlBlock(a.title || '口语练习'));
    if (a.stemText) box.appendChild(htmlBlock(a.stemText));
    if (a.audioSource?.url) box.appendChild(localAudio(a.audioSource.url));
    return box;
  }
  function renderSpeakingEditor(c) {
    const a = c.attrs || {};
    const box = make('section', 'speaking-answer');
    box.appendChild(make('h3', '', '回答草稿与录音'));
    const area = make('textarea', 'speaking-draft');
    area.placeholder = '可记录回答提纲或逐字稿，自动保存…';
    const answers = pageAnswers(); area.value = answers.response || '';
    area.oninput = () => { answers.response = area.value; touch(); };
    box.appendChild(area);
    const controls = make('div', 'record-controls');
    const start = make('button', 'record-start', '开始录音');
    const stop = make('button', 'record-stop', '停止'); stop.disabled = true;
    const status = make('span', 'record-status', `建议回答 ${a.recordDuration || 60} 秒`);
    controls.append(start, stop, status); box.appendChild(controls);
    let recorder = null;
    start.onclick = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { status.textContent = '当前浏览器不支持录音，请使用回答草稿。'; return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = []; recorder = new MediaRecorder(stream);
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          const url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
          const playback = make('audio'); playback.controls = true; playback.src = url;
          box.appendChild(playback); status.textContent = '录音完成，可回放；草稿已保存。';
          start.disabled = false; stop.disabled = true;
        };
        recorder.start(); start.disabled = true; stop.disabled = false; status.textContent = '录音中…';
      } catch { status.textContent = '未获得麦克风权限，仍可使用回答草稿。'; }
    };
    stop.onclick = () => { if (recorder?.state === 'recording') recorder.stop(); };
    box.appendChild(make('p', 'writing-note', '录音仅供本次回放，不做 AI 口语评分；文字提纲会长期保存。'));
    return box;
  }
  function localizeMedia(root) {
    $$('img[src],source[src]', root).forEach(node => { if (/^https?:/.test(node.src)) node.src = mediaURL(node.src); });
    $$('img[src]', root).forEach(node => window.ImageLightbox?.attach(node));
  }

  function renderQuestionComponent(c) {
    const name = c.componentName || '';
    const a = c.attrs || {};
    if (name === 'richText') {
      const block = htmlBlock(a.content, 'reading-question rt');
      // 文本里出现 "Questions 11 and 12" 时，把它作为后续题号的基准
      const m = String(a.content || '').replace(/<[^>]+>/g, ' ').match(/Questions?\s*(\d+)/i);
      if (m) questionSeq = Number(m[1]) - 1;
      return block;
    }
    if (name === 'ieltsSentenceSpell') return renderSpell(c);
    if (/SingleChoice|MultipleChoice/.test(name)) return renderChoice(c);
    if (name === 'tablePaired') return renderTablePaired(c);
    if (name === 'dragPaired') return renderDragPaired(c);
    const fallback = make('div', 'reading-question rt');
    fallback.appendChild(htmlBlock(a.title || a.stem?.text || a.stem || a.content || ''));
    if (a.audioSource?.url) fallback.appendChild(localAudio(a.audioSource.url));
    return fallback;
  }
  function renderSpell(c) {
    const a = c.attrs;
    const box = make('section', 'reading-question spell-question');
    box.appendChild(htmlBlock(a.title));
    const content = htmlBlock(a.content);
    $$('[data-w-e-type="spell"]', content).forEach((span, i) => {
      const q = span.getAttribute('textWord') || span.getAttribute('data-w-e-value') || `${i + 1}.`;
      const num = q.replace(/\D/g, '') || String(i + 1);
      const input = make('input', 'reading-input');
      input.placeholder = q.endsWith('.') ? q : `${q}.`;
      input.dataset.q = num;
      input.dataset.answer = a.options?.find(o => Number(o.blankIndex) === i + 1)?.text || '';
      input.setAttribute('aria-label', `第 ${num} 题`);
      span.replaceWith(input);
    });
    box.appendChild(content);
    if (a.analysis) box.appendChild(htmlBlock(a.analysis, 'reading-analysis'));
    return box;
  }
  let questionSeq = 0;
  function questionNumber(a, fallback) {
    const text = strip(a.stem?.text || a.stem || a.title || '');
    // "Questions 11 and 12" / "Questions 11–12" / "Questions 11-12"
    const range = text.match(/Questions?\s*(\d+)\s*(?:and|&|–|—|-|to)\s*(\d+)/i);
    if (range) { questionSeq = Number(range[1]); return range[1]; }
    const single = text.match(/Questions?\s*(\d+)/i);
    if (single) { questionSeq = Number(single[1]); return single[1]; }
    const lead = text.match(/^\s*(\d+)\s*[.、]/);
    if (lead) { questionSeq = Number(lead[1]); return lead[1]; }
    if (fallback) return fallback;
    questionSeq = questionSeq ? questionSeq + 1 : 1;
    return String(questionSeq);
  }
  // blankIndex 基址不统一：部分数据为 0 基（含 [0]），部分为 1 基（如 [1]..[n]）。
  // 按组件检测：任一非空数组含 0 则整组件按 0 基，否则按 1 基；标量一律按 1 基。
  function blankBase(options) {
    return (options || []).some(o => Array.isArray(o.blankIndex) && o.blankIndex.includes(0)) ? 0 : 1;
  }
  function blankAnswer(options, i) {
    const base = blankBase(options);
    const hit = (options || []).find(o => {
      const bi = o.blankIndex;
      const arr = Array.isArray(bi) ? bi : (bi == null ? [] : [bi]);
      return arr.map(Number).filter(Number.isFinite).includes(i + base);
    });
    return hit ? (hit.text || '') : '';
  }
  function renderChoice(c) {
    const a = c.attrs;
    const box = make('section', 'reading-question choice-question');
    const num = questionNumber(a, '');
    if (num) box.dataset.q = num;
    // "Questions 11 and 12" 这类一个组件覆盖两题：把第二个题号也登记上
    {
      const t = strip(a.stem?.text || a.stem || a.title || '');
      const r = t.match(/Questions?\s*(\d+)\s*(?:and|&|–|—|-|to)\s*(\d+)/i);
      if (r) box.dataset.q2 = r[2];
    }
    box.appendChild(htmlBlock(a.stem?.text || a.stem || a.title));
    const list = make('div', 'reading-choice');
    const multi = /MultipleChoice/.test(c.componentName);
    const lm = strip(a.stem?.text || a.stem || a.title || '').match(/choose\s+(two|three|four|five)/i);
    const limit = lm ? ({ two: 2, three: 3, four: 4, five: 5 }[lm[1].toLowerCase()]) : 0;
    (a.options || []).forEach(o => {
      const b = make('button', 'reading-option', strip(o.text));
      b.dataset.q = num; b.dataset.value = strip(o.text); b.dataset.correct = o.correct ? '1' : '';
      b.onclick = () => {
        if (isSubmitted()) return;
        const answers = pageAnswers();
        if (multi) {
          const values = Array.isArray(answers[num]) ? answers[num] : [];
          if (values.includes(o.text)) answers[num] = values.filter(x => x !== o.text);
          else if (!limit || values.length < limit) answers[num] = [...values, o.text];
        } else answers[num] = o.text;
        touch(); updateChoiceStates(); renderQuestionNav();
      };
      list.appendChild(b);
    });
    box.appendChild(list);
    if (multi && limit) box.appendChild(make('div', 'multi-hint', `本题最多选 ${limit} 个`));
    if (a.analysis) box.appendChild(htmlBlock(a.analysis, 'reading-analysis'));
    return box;
  }
  function letterOf(text) {
    const m = String(text || '').trim().match(/^([A-Za-z])[.、)．]/);
    return m ? m[1].toUpperCase() : String(text || '').trim();
  }
  function optionBox(options) {
    const wrap = make('div', 'paired-options');
    (options || []).forEach(o => { if (o.text) wrap.appendChild(make('div', 'paired-option', strip(o.text))); });
    return wrap;
  }
  function attachMatchDrop(box) {
    const selects = $$('.reading-select', box);
    $$('.paired-option', box).forEach(chip => {
      const L = letterOf(chip.textContent);
      if (!L) return;
      chip.draggable = true; chip.dataset.letter = L;
      chip.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', L); e.dataTransfer.effectAllowed = 'copy'; });
      chip.addEventListener('click', () => {
        const t = $$('.match-drop-active', box)[0];
        if (!t) { toast('先点一下题目里的空格，再点选项'); return; }
        t.value = L; t.dispatchEvent(new Event('input', { bubbles: true })); t.classList.remove('match-drop-active');
      });
    });
    selects.forEach(sel => {
      sel.classList.add('match-drop');
      const activate = () => { $$('.match-drop-active', box).forEach(x => x.classList.remove('match-drop-active')); sel.classList.add('match-drop-active'); };
      sel.addEventListener('focus', activate);
      // 考试模式：真机考没有下拉选项，点空格只高亮，然后用拖拽/点选项填入
      sel.addEventListener('mousedown', e => { if (isExam() && !isSubmitted()) { e.preventDefault(); activate(); } });
      sel.addEventListener('dragover', e => { e.preventDefault(); sel.classList.add('drag-over'); });
      sel.addEventListener('dragleave', () => sel.classList.remove('drag-over'));
      sel.addEventListener('drop', e => { e.preventDefault(); sel.classList.remove('drag-over'); const L = e.dataTransfer.getData('text/plain'); if (L) { sel.value = L; sel.dispatchEvent(new Event('input', { bubbles: true })); } });
    });
  }
  function renderTablePaired(c) {
    const a = c.attrs;
    const box = make('section', 'reading-question paired-question');
    box.appendChild(htmlBlock(a.title));
    box.appendChild(optionBox(a.options));
    (a.blanks || []).forEach((row, i) => {
      const num = row.text.match(/^\s*(\d+)/)?.[1] || String(i + 1);
      const line = make('div', 'reading-question'); line.dataset.q = num;
      const select = make('select', 'reading-select'); select.dataset.q = num;
      select.dataset.answer = letterOf(blankAnswer(a.options, i));
      select.appendChild(new Option('—', ''));
      (a.options || []).filter(o => o.text).forEach(o => {
        const L = letterOf(o.text);
        select.appendChild(new Option(L, L));
      });
      line.appendChild(select); line.appendChild(document.createTextNode(row.text.replace(/^\s*\d+[.、]?\s*/, '')));
      box.appendChild(line);
    });
    attachMatchDrop(box);
    if (a.analysis) box.appendChild(htmlBlock(a.analysis, 'reading-analysis'));
    return box;
  }
  function renderDragPaired(c) {
    const a = c.attrs;
    const box = make('section', 'reading-question paired-question');
    box.appendChild(htmlBlock(a.stem));
    box.appendChild(optionBox(a.options));
    const content = htmlBlock(a.content);
    $$('[data-w-e-type="spell"]', content).forEach((span, i) => {
      const q = span.getAttribute('textWord') || `${i + 1}.`;
      const num = q.replace(/\D/g, '') || String(i + 1);
      const select = make('select', 'reading-select'); select.dataset.q = num;
      select.dataset.answer = letterOf(blankAnswer(a.options, i));
      select.appendChild(new Option(q, ''));
      (a.options || []).forEach(o => {
        if (!o.text) return;
        const L = letterOf(o.text);
        select.appendChild(new Option(L, L));
      });
      span.replaceWith(select);
    });
    box.appendChild(content);
    attachMatchDrop(box);
    if (a.analysis) box.appendChild(htmlBlock(a.analysis, 'reading-analysis'));
    return box;
  }
  function mediaURL(url) {
    if (window.BCZ_USE_CDN) return url;   // 托管模式直接用原站地址
    try {
      const name = decodeURIComponent(new URL(url).pathname.split('/').pop()).replace(/[\\/:*?"<>|]/g, '_');
      const ext = name.split('.').pop().toLowerCase();
      return `/media/${ext}/${encodeURIComponent(name)}`;
    } catch { return url; }
  }
  function localAudio(url) {
    const audio = make('audio'); audio.controls = true; audio.preload = 'none'; audio.src = mediaURL(url);
    return audio;
  }
  function restoreAnswers() {
    const answers = pageAnswers();
    $$('.reading-input,.reading-select', active.app).forEach(input => {
      input.value = answers[input.dataset.q] || '';
      input.oninput = () => { if (isSubmitted()) return; answers[input.dataset.q] = input.value; touch(); renderQuestionNav(); };
    });
    updateChoiceStates();
  }
  function updateChoiceStates() {
    const answers = pageAnswers();
    $$('.reading-option', active.app).forEach(b => {
      const v = answers[b.dataset.q];
      b.classList.toggle('selected', Array.isArray(v) ? v.includes(b.dataset.value) : v === b.dataset.value);
    });
  }
  function allQuestionNumbers() {
    const set = new Set();
    $$('[data-q],.reading-input,.reading-select', active.app).forEach(e => { if (/^\d+$/.test(e.dataset.q || '')) set.add(Number(e.dataset.q)); });
    $$('[data-q2]', active.app).forEach(e => { if (/^\d+$/.test(e.dataset.q2 || '')) set.add(Number(e.dataset.q2)); });
    // 题干里声明的题号范围（"Questions 11 and 12" / "Questions 17-20"）补齐缺号
    const text = ($('.study-questions', active.app) || active.app).innerText || '';
    const re = /Questions?\s*(\d+)\s*(?:(?:and|&|–|—|-|to)\s*(\d+))?/gi;
    let m;
    while ((m = re.exec(text))) {
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      if (a >= 1 && b >= a && b - a < 20) for (let n = a; n <= b; n++) set.add(n);
    }
    return [...set].sort((a, b) => a - b);
  }
  function renderQuestionNav() {
    const nav = $('.question-nav', active.app); if (!nav) return;
    nav.innerHTML = '';
    const answers = pageAnswers();
    allQuestionNumbers().forEach(num => {
      const b = make('button', '', String(num)); b.dataset.nav = num;
      const v = answers[num];
      if (Array.isArray(v) ? v.length : String(v ?? '').trim()) b.classList.add('answered');
      if ((active.state.review[pageKey()] || []).includes(num)) b.classList.add('review');
      b.onclick = () => {
        $$('.question-nav button', active.app).forEach(x => x.classList.remove('current')); b.classList.add('current');
        const target = $(`[data-q="${num}"]`, active.app) || $(`[data-q2="${num}"]`, active.app) || $(`.reading-input[data-q="${num}"]`, active.app);
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      nav.appendChild(b);
    });
  }
  function changePage(delta) {
    saveElapsed();
    active.state.pageIndex = Math.max(0, Math.min(active.data.pages.length - 1, active.state.pageIndex + delta));
    history.replaceState(null, '', `#/lesson/${active.sku}/${active.id}/${active.state.pageIndex}`);
    touch(); renderPage(); recordOpen();
  }
  function toggleReview() {
    const key = pageKey(); const current = active.state.review[key] || [];
    active.state.review[key] = current.length ? [] : allQuestionNumbers();
    touch(); updateReview(); renderQuestionNav();
  }
  function updateReview() {
    const btn = $('.review-btn', active.app); if (btn) btn.classList.toggle('on', !!(active.state.review[pageKey()] || []).length);
  }

  function confirmSubmit() {
    if (isExam()) {
      if (active.state.completed) return gradeAll();
      return modal('确认交卷', '考试模式：整场题目一起交卷，交卷后才显示答案与解析。', [
        ['继续作答', 'secondary'], ['确认交卷', 'primary', gradeAll]
      ]);
    }
    if (isSubmitted()) return showScore();
    const total = allQuestionNumbers().length;
    const answered = allQuestionNumbers().filter(q => { const v = pageAnswers()[q]; return Array.isArray(v) ? v.length : String(v ?? '').trim(); }).length;
    const message = total ? `本篇共 ${total} 题，已作答 ${answered} 题，未作答 ${total - answered} 题。交卷后会显示正确答案和解析。` : '本题为主观练习。确认保存当前内容并标记本篇完成吗？';
    modal('确认交卷', message, [
      ['继续作答', 'secondary'], ['确认交卷', 'primary', gradePage]
    ]);
  }
  function wordLimitOf(text) {
    const m = String(text || '').match(/NO\s+MORE\s+THAN\s+(ONE|TWO|THREE|FOUR)\s+WORDS?/i);
    if (m) return { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 }[m[1].toUpperCase()];
    if (/ONE\s+WORD\s+ONLY/i.test(text)) return 1;
    return 0;
  }
  function countWords(v) { const t = String(v || '').trim(); return t ? t.split(/\s+/).length : 0; }
  function overLimit(value, limit) { return Number(limit) > 0 && countWords(value) > Number(limit); }
  function matchesAnswer(value, expected) {
    return String(expected || '').split(/\s+\/\s+/).some(answer => norm(value) && norm(value) === norm(answer));
  }
  function applyGradeStyles() {
    $$('.reading-input,.reading-select', active.app).forEach(input => {
      const ok = matchesAnswer(input.value, input.dataset.answer) && !overLimit(input.value, input.dataset.wlimit);
      input.classList.toggle('correct', !!ok); input.classList.toggle('wrong', !ok); input.disabled = true;
    });
    $$('.reading-option', active.app).forEach(b => {
      const selected = b.classList.contains('selected');
      b.classList.toggle('correct', b.dataset.correct === '1');
      b.classList.toggle('wrong', selected && b.dataset.correct !== '1'); b.disabled = true;
    });
  }
  function gradePage() {
    applyGradeStyles();
    active.state.submitted[pageKey()] = true;
    active.state.completed = active.data.pages.every(p => active.state.submitted[String(p.id)]);
    saveElapsed(); touch(); recordOpen();
    $('.study-shell', active.app).classList.add('submitted');
    $$('.audio-transcript', active.app).forEach(d => { d.open = true; });
    $('.study-submit', active.app).textContent = '查看成绩';
    showScore();
  }
  function scorePage() {
    const answers = pageAnswers(); const nums = allQuestionNumbers(); let correct = 0;
    nums.forEach(q => {
      const inputs = $$('.reading-input,.reading-select', active.app).filter(x => x.dataset.q === String(q));
      const options = $$('.reading-option', active.app).filter(x => x.dataset.q === String(q));
      if (inputs.length) { if (inputs.every(x => matchesAnswer(answers[q], x.dataset.answer) && !overLimit(answers[q], x.dataset.wlimit))) correct++; }
      else if (options.length) {
        const expected = options.filter(x => x.dataset.correct === '1').map(x => x.dataset.value).sort();
        const actual = (Array.isArray(answers[q]) ? answers[q] : [answers[q]]).filter(Boolean).sort();
        if (expected.length === actual.length && expected.every((x, i) => x === actual[i])) correct++;
      }
    });
    return { correct, total: nums.length, wrong: nums.length - correct };
  }
  function gradeAll() {
    const st = active.state; const cur = st.pageIndex; let correct = 0, total = 0;
    for (let i = 0; i < active.data.pages.length; i++) {
      st.pageIndex = i; renderPage();
      if (!st.submitted[pageKey()]) { applyGradeStyles(); st.submitted[pageKey()] = true; }
      const s = scorePage(); correct += s.correct; total += s.total;
    }
    st.completed = true; st.pageIndex = cur; renderPage(); saveElapsed(); saveDB();
    const pct = total ? Math.round(correct / total * 100) : 0;
    modal('整场成绩', `<div class="study-score"><div><strong>${correct}</strong><span>答对</span></div><div><strong>${total - correct}</strong><span>答错／未答</span></div><div><strong>${pct}%</strong><span>正确率</span></div></div><p>整场已交卷，正确答案与解析已展开。</p>`, [['继续复盘', 'primary']], true);
  }
  function toggleFlag(num) {
    const key = pageKey(); const cur = active.state.review[key] || [];
    active.state.review[key] = cur.includes(num) ? cur.filter(x => x !== num) : [...cur, num];
    touch(); updateReview(); renderQuestionNav(); updateFlagButtons();
  }
  function updateFlagButtons() {
    const cur = active.state.review[pageKey()] || [];
    $$('.flag-btn', active.app).forEach(b => b.classList.toggle('on', cur.includes(Number(b.dataset.flag))));
  }
  function decorateFlags(scope) {
    allQuestionNumbers().forEach(n => {
      let host = scope.querySelector(`.reading-question[data-q="${n}"]`);
      if (!host) { const inner = scope.querySelector(`[data-q="${n}"]`); host = inner ? inner.closest('.reading-question') : null; }
      if (!host || host.querySelector('.flag-btn')) return;
      const btn = make('button', 'flag-btn', '⚑'); btn.type = 'button'; btn.dataset.flag = n; btn.title = '标记/取消标记本题';
      btn.onclick = e => { e.stopPropagation(); toggleFlag(n); };
      host.appendChild(btn);
    });
    updateFlagButtons();
  }
  function showScore() {
    const s = scorePage();
    if (!s.total) {
      modal('本篇已保存', '<p>你的主观练习内容、学习用时和完成状态已保存在本机。本地版不进行 AI 自动评分。</p>', [['继续学习', 'primary']], true);
      return;
    }
    const body = `<div class="study-score"><div><strong>${s.correct}</strong><span>答对</span></div><div><strong>${s.wrong}</strong><span>答错／未答</span></div><div><strong>${Math.round(s.correct / s.total * 100)}%</strong><span>正确率</span></div></div><p>正确答案和中文解析已展开。学习记录已保存在本机，刷新后仍可继续查看。</p>`;
    modal('本篇成绩', body, [['继续复盘', 'primary']], true);
  }
  function pauseDialog() {
    saveElapsed(); stopTimer();
    modal('学习已暂停', `本次已学习 ${fmtTime(active.state.elapsed)}。答案、高光和笔记已自动保存。`, [
      ['保存并退出', 'secondary', () => { location.hash = '#/exams'; }], ['继续学习', 'primary', startTimer]
    ]);
  }
  function modal(title, body, actions, rawHTML = false) {
    $('.study-modal-backdrop')?.remove();
    const back = make('div', 'study-modal-backdrop');
    const box = make('div', 'study-modal'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.appendChild(make('h2', '', title));
    if (rawHTML) box.insertAdjacentHTML('beforeend', body); else box.appendChild(make('p', '', body));
    const row = make('div', 'study-modal-actions');
    actions.forEach(([text, cls, fn]) => { const b = make('button', cls, text); b.onclick = () => { back.remove(); fn?.(); }; row.appendChild(b); });
    box.appendChild(row); back.appendChild(box); document.body.appendChild(back);
    back.onclick = e => { if (e.target === back) back.remove(); };
    $('.study-modal-actions button', back)?.focus();
  }
  function escapeHandler(e) {
    if (e.key === 'Escape') { $('.study-modal-backdrop')?.remove(); $('.study-drawer')?.classList.remove('open'); hideSelectionTools(); }
  }

  function setupSelection() {
    document.addEventListener('mouseup', e => {
      if (!active || e.target.closest('.selection-tools,.study-drawer')) return;
      setTimeout(captureSelection, 20);
    });
    document.addEventListener('mousedown', e => { if (!e.target.closest('.selection-tools')) hideSelectionTools(); });
  }
  const HL_SEL = '.reading-article p, .reading-article li, .reading-article td, .reading-article th, ' +
                 '.reading-questions p, .reading-questions li, .reading-questions td, .reading-questions th, ' +
                 '.reading-questions h3, .reading-questions h4, .study-questions p, .study-questions li, ' +
                 '.study-questions td, .study-questions th, .study-questions h3, .study-questions h4';
  function hlBlocks() { return active ? $$(HL_SEL, active.app) : []; }

  function captureSelection() {
    pendingSelection = null; hideSelectionTools();
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed || !sel.toString().trim()) return;
    const range = sel.getRangeAt(0);
    const shell = $('.study-shell', active.app);
    if (!shell || !shell.contains(range.startContainer) || !shell.contains(range.endContainer)) return;
    const paragraphOf = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('p,li,td,th,h3,h4');
    const startP = paragraphOf(range.startContainer), endP = paragraphOf(range.endContainer);
    const p = startP;
    if (!p || startP !== endP) { toast('请在同一段/同一格内划选文字'); return; }
    const startRange = range.cloneRange(); startRange.selectNodeContents(p); startRange.setEnd(range.startContainer, range.startOffset);
    const endRange = range.cloneRange(); endRange.selectNodeContents(p); endRange.setEnd(range.endContainer, range.endOffset);
    const paragraphs = hlBlocks();
    pendingSelection = { id: `h${Date.now()}`, pIndex: paragraphs.indexOf(p), start: startRange.toString().length, end: endRange.toString().length, text: sel.toString(), note: '' };
    const rect = range.getBoundingClientRect();
    showSelectionTools(rect);
  }
  function showSelectionTools(rect) {
    hideSelectionTools();
    const tools = make('div', 'selection-tools');
    const note = make('button', '', 'Notes'); const hi = make('button', '', 'Highlight');
    note.onclick = () => { addHighlight(true); };
    hi.onclick = () => { addHighlight(false); };
    tools.append(note, hi); document.body.appendChild(tools);
    tools.style.left = `${Math.max(10, Math.min(innerWidth - 190, rect.left))}px`;
    tools.style.top = `${Math.max(70, Math.min(innerHeight - 60, rect.bottom + 8))}px`;
  }
  function hideSelectionTools() { $$('.selection-tools').forEach(x => x.remove()); }
  function addHighlight(openNotes) {
    if (!pendingSelection) return;
    pageHighlights().push(pendingSelection);
    applyHighlight(pendingSelection); touch(); renderNotes(); hideSelectionTools(); getSelection().removeAllRanges();
    if (openNotes) $('.study-drawer')?.classList.add('open');
    pendingSelection = null; toast('高光已保存');
  }
  function textRange(p, start, end) {
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let pos = 0, startNode, startOffset, endNode, endOffset, n;
    while ((n = walker.nextNode())) {
      const next = pos + n.textContent.length;
      if (!startNode && start <= next) { startNode = n; startOffset = Math.max(0, start - pos); }
      if (end <= next) { endNode = n; endOffset = Math.max(0, end - pos); break; }
      pos = next;
    }
    if (!startNode || !endNode) return null;
    const r = document.createRange(); r.setStart(startNode, startOffset); r.setEnd(endNode, endOffset); return r;
  }
  function applyHighlight(h) {
    const p = hlBlocks()[h.pIndex]; if (!p) return;
    const range = textRange(p, h.start, h.end); if (!range || range.collapsed) return;
    const span = make('span', 'user-highlight'); span.dataset.highlightId = h.id; span.title = h.note || '点击打开笔记';
    try { range.surroundContents(span); }
    catch { const frag = range.extractContents(); span.appendChild(frag); range.insertNode(span); }
    span.onclick = () => { $('.study-drawer')?.classList.add('open'); $(`textarea[data-note-id="${h.id}"]`)?.focus(); };
  }
  function restoreHighlights() { pageHighlights().slice().sort((a, b) => b.pIndex - a.pIndex || b.start - a.start).forEach(applyHighlight); }
  function renderNotes() {
    const list = $('.study-note-list', active.app); if (!list) return;
    list.innerHTML = '';
    const highlights = pageHighlights();
    if (!highlights.length) { list.appendChild(make('div', 'study-empty', '划选文章文字，即可添加高光和笔记。')); return; }
    highlights.forEach(h => {
      const item = make('div', 'study-note'); item.appendChild(make('div', 'study-note-quote', h.text));
      const area = make('textarea'); area.dataset.noteId = h.id; area.placeholder = '写下你的笔记…'; area.value = active.state.notes[h.id] || h.note || '';
      area.oninput = () => { h.note = area.value; active.state.notes[h.id] = area.value; touch(); const mark = $(`[data-highlight-id="${h.id}"]`); if (mark) mark.title = area.value || '点击打开笔记'; };
      const del = make('button', 'study-note-delete', 'Delete'); del.onclick = () => deleteHighlight(h.id);
      item.append(area, del); list.appendChild(item);
    });
  }
  function deleteHighlight(id) {
    const hs = pageHighlights(); const i = hs.findIndex(h => h.id === id); if (i < 0) return;
    hs.splice(i, 1); delete active.state.notes[id];
    $$(`[data-highlight-id="${id}"]`).forEach(span => { const parent = span.parentNode; while (span.firstChild) parent.insertBefore(span.firstChild, span); span.remove(); parent.normalize(); });
    touch(); renderNotes(); toast('已删除高光和笔记');
  }
  function exportProgress() {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = make('a'); a.href = URL.createObjectURL(blob); a.download = `ielts-study-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function flushActive() {
    if (!active) return;
    saveElapsed();
    active.state.updatedAt = Date.now();
    saveDB();
  }
  function deactivate() { stopTimer(); active = null; pendingSelection = null; hideSelectionTools(); }
  window.addEventListener('pagehide', flushActive);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushActive(); });

  setupSelection();
  window.StudyUI = { render, canRender, isReading, stopTimer, flush: flushActive, deactivate };
  window.StudyStore = { get: () => db, reload: () => { db = loadDB(); return db; }, key: STORE_KEY };
})();

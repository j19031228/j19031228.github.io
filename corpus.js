(() => {
  const KEY = 'bcz.corpus.v1';
  const TOTAL = 2954;
  const SESSION_SIZE = 100;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const pad = n => String(n).padStart(2, '0');
  const dayKey = value => { const d = new Date(value); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const norm = value => String(value || '').trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  const fmtNumber = n => Number(n || 0).toLocaleString('zh-CN');
  const fmtDuration = ms => { const s = Math.max(0, Math.round((ms || 0) / 1000)); return `${Math.floor(s / 60)}分${s % 60}秒`; };
  let manifest = null;
  let loadPromise = null;
  let db = load();
  let runtime = null;
  let cardsCleanup = null;
  let homeState = { scope: 'recommend', search: '', shown: 100 };

  function load() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { words: value.words || {}, sessions: value.sessions || [], active: value.active || null, cardStates: value.cardStates || (value.cardState ? { [value.cardState.letter || 'all']: value.cardState } : {}), settings: { seconds: Number(value.settings?.seconds) || 10, listMode: value.settings?.listMode || 'both' } };
    } catch { return { words: {}, sessions: [], active: null, cardStates: {}, settings: { seconds: 10, listMode: 'both' } }; }
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(db)); }
  function reload() { db = load(); return db; }
  async function ensureData() {
    if (manifest) return manifest;
    if (!loadPromise) loadPromise = fetch('data/corpus/words.json').then(r => { if (!r.ok) throw new Error(`词库数据加载失败（${r.status}）`); return r.json(); }).then(data => { manifest = data; return data; }).catch(e => { loadPromise = null; throw e; });
    return loadPromise;
  }
  function wordById(id) { return manifest?.words.find(w => w.contentId === Number(id)); }
  function localWord(id) { return db.words[String(id)] || null; }
  function studied(w) { return !!w.original.status || (localWord(w.contentId)?.attempts || 0) > 0; }
  function starOf(w) { const local = localWord(w.contentId); return local && Number.isInteger(local.star) ? local.star : w.original.star; }
  function stats() {
    if (!manifest) return { learned: 1300, mastered: 544, sessions: db.sessions.length, attempts: 0, correct: 0, todayNew: 0, imported: 1301, total: TOTAL };
    const learned = manifest.words.filter(studied).length;
    const mastered = manifest.words.filter(w => studied(w) && starOf(w) === 3).length;
    const records = Object.values(db.words);
    const attempts = records.reduce((sum, x) => sum + (x.attempts || 0), 0);
    const correct = records.reduce((sum, x) => sum + (x.correct || 0), 0);
    const todayNew = manifest.words.filter(w => !w.original.status && localWord(w.contentId)?.lastDay === dayKey(new Date())).length;
    return { learned, mastered, sessions: db.sessions.length, attempts, correct, todayNew, imported: manifest.words.length, total: manifest.totalCount };
  }
  function button(cls, text, fn, label) {
    const b = mk('button', cls, text); b.type = 'button'; b.onclick = fn;
    if (label) b.setAttribute('aria-label', label);
    return b;
  }
  function icon(name) {
    const paths = {
      back: '<path d="M15 18l-6-6 6-6"/>',
      play: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12"/>',
      retry: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',
      check: '<path d="M5 12l4 4L19 6"/>',
      close: '<path d="M6 6l12 12M18 6L6 18"/>',
      book: '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v16H6.5A2.5 2.5 0 004 21.5v-16z"/><path d="M4 19a2 2 0 012-2h14"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
    };
    const span = mk('span', `corpus-icon corpus-icon-${name}`);
    span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.book}</svg>`;
    return span;
  }
  function stars(value) { return mk('span', `corpus-stars star-${value}`, '★'.repeat(value) + '☆'.repeat(3 - value)); }
  function meaning(w) { return w.meanings.map(x => `${x.property} ${x.text}`.trim()).join('；') || '暂无释义'; }
  function setTitle(text) { document.title = `${text} · 雅思学习`; }
  function setNav(ctx) { ctx.markNav('today'); ctx.app.innerHTML = ''; window.scrollTo(0, 0); }
  function audioFor(w, autoplay = false) {
    // 托管模式用原站 CDN（本地 media/corpus 没有上传）；本地模式用已下载的文件
    const src = window.BCZ_USE_CDN ? (w.audioUrl || w.audio) : (w.audio || w.audioUrl);
    const a = new Audio(src); a.preload = 'auto';
    a.onerror = () => { console.warn('[corpus] audio failed', src); };
    if (autoplay) { a.autoplay = true; a.play().catch(() => {}); }
    return a;
  }
  function progress(value, total, cls = '') {
    const track = mk('div', `corpus-track ${cls}`);
    const fill = mk('i'); fill.style.width = `${Math.min(100, Math.max(0, total ? value / total * 100 : 0))}%`;
    track.appendChild(fill); return track;
  }
  function errorView(ctx, error) {
    setNav(ctx); setTitle('我的听力语料库');
    const box = mk('section', 'corpus-error');
    box.appendChild(mk('h1', '', '词库暂时没有加载成功'));
    box.appendChild(mk('p', '', error.message || String(error)));
    box.appendChild(button('corpus-btn primary', '重新加载', () => home(ctx)));
    ctx.app.appendChild(box);
  }

  async function home(ctx) {
    deactivate(); reload(); setNav(ctx); setTitle('我的听力语料库');
    ctx.app.appendChild(mk('div', 'corpus-loading', '正在读取本地词库…'));
    try { await ensureData(); } catch (e) { return errorView(ctx, e); }
    setNav(ctx);
    const s = stats();
    const page = mk('div', 'corpus-home wrap');
    const nav = mk('div', 'corpus-navbar');
    nav.appendChild(button('corpus-icon-btn', '', () => ctx.navTo('#/today'), '返回今日学习')); nav.firstChild.appendChild(icon('back'));
    nav.appendChild(mk('strong', '', '我的听力语料库'));
    page.appendChild(nav);

    const overview = mk('section', 'corpus-overview');
    const heading = mk('div', 'corpus-heading');
    const title = mk('div'); title.appendChild(mk('span', 'corpus-kicker', 'IELTS LISTENING')); title.appendChild(mk('h1', '', '听力答案词'));
    title.appendChild(mk('p', '', `共 ${fmtNumber(manifest.totalCount)} 词 · 每轮 100 词 · 默认每词 ${db.settings.seconds} 秒`));
    heading.appendChild(title); heading.appendChild(icon('book')); overview.appendChild(heading);
    const metrics = mk('div', 'corpus-metrics');
    [['已听写', s.learned, manifest.totalCount], ['已掌握', s.mastered, manifest.totalCount]].forEach(([label, value, total]) => {
      const item = mk('div', 'corpus-metric');
      const row = mk('div', 'corpus-metric-row'); row.appendChild(mk('span', '', label));
      const count = mk('strong'); count.innerHTML = `${fmtNumber(value)} <small>/ ${fmtNumber(total)}</small>`; row.appendChild(count);
      item.append(row, progress(value, total)); metrics.appendChild(item);
    });
    overview.appendChild(metrics);
    const daily = mk('div', 'corpus-daily');
    daily.appendChild(mk('span', '', `今日新学 ${s.todayNew}/100`));
    daily.appendChild(mk('span', '', `本地可用 ${fmtNumber(s.imported)} 词 · 发音已离线保存`));
    overview.appendChild(daily);
    const actions = mk('div', 'corpus-actions');
    const active = db.active;
    actions.appendChild(button('corpus-btn primary', active ? `继续本轮 ${Math.min(active.index + 1, active.wordIds.length)}/${active.wordIds.length}` : '开始听写', () => active ? ctx.navTo(`#/corpus/learn/${active.mode}/${active.scope}`) : startNew(ctx, 'practice', 'recommend')));
    actions.appendChild(button('corpus-btn secondary', '开始复习', () => startNew(ctx, 'review', homeState.scope)));
    actions.appendChild(button('corpus-btn secondary', '字母刷词', () => ctx.navTo('#/corpus/table')));
    actions.appendChild(button('corpus-btn secondary', '单词卡', () => ctx.navTo('#/corpus/cards')));
    const setting = mk('label', 'corpus-setting', '每词限时');
    const select = mk('select'); select.setAttribute('aria-label', '每词限时秒数');
    [5, 10, 15, 20, 30, 60, 90].forEach(v => { const o = mk('option', '', `${v} 秒`); o.value = v; o.selected = v === db.settings.seconds; select.appendChild(o); });
    select.onchange = () => { db.settings.seconds = Math.max(3, Math.min(90, Number(select.value) || 10)); save(); home(ctx); };
    setting.appendChild(select); actions.appendChild(setting); overview.appendChild(actions); page.appendChild(overview);

    const study = mk('section', 'corpus-section');
    const sectionHead = mk('div', 'corpus-section-head'); sectionHead.appendChild(mk('h2', '', '词汇复习'));
    const searchWrap = mk('div', 'corpus-search-wrap');
    const search = mk('input', 'corpus-search'); search.type = 'search'; search.placeholder = ''; search.value = homeState.search; search.setAttribute('aria-label', '搜索词库');
    search.oninput = () => { homeState.search = search.value; homeState.shown = 100; renderWordList(); };
    const searchBtn = button('corpus-search-btn', '搜索', () => { homeState.shown = 100; renderWordList(); search.blur(); try { search.blur(); } catch (e) {} }, '搜索');
    searchWrap.append(search, searchBtn);
    const modeSeg = mk('div', 'corpus-mode-seg');
    [['both', '中英'], ['en', '英文'], ['cn', '中文']].forEach(([m, label]) => {
      const b = button(db.settings.listMode === m ? 'on' : '', label, () => {
        db.settings.listMode = m; save();
        $$('button', modeSeg).forEach(x => x.classList.remove('on')); b.classList.add('on'); renderWordList();
      });
      modeSeg.appendChild(b);
    });
    searchWrap.appendChild(modeSeg);
    sectionHead.appendChild(searchWrap); study.appendChild(sectionHead);
    const filters = mk('div', 'corpus-filters');
    [['recommend', '推荐复习'], ['star_0', '0 星'], ['star_1', '1 星'], ['star_2', '2 星'], ['star_3', '3 星'], ['all', '全部']].forEach(([scope, label]) => {
      const b = button(homeState.scope === scope ? 'on' : '', label, () => { homeState.scope = scope; homeState.shown = 100; $$('.corpus-filters button', study).forEach(x => x.classList.remove('on')); b.classList.add('on'); renderWordList(); });
      filters.appendChild(b);
    });
    study.appendChild(filters);
    const list = mk('div', 'corpus-word-list'); study.appendChild(list); page.appendChild(study);

    const advice = mk('details', 'corpus-advice');
    advice.appendChild(mk('summary', '', '学习建议与数据说明'));
    const adviceBody = mk('div', 'corpus-advice-body');
    adviceBody.appendChild(mk('p', '', '建议完成全部听写并持续复习，尽量让 95% 单词达到 3 星。答对且 4 秒内完成为 3 星，6 秒内为 2 星，其余答对为 1 星；答错、查看答案或超时会降低本轮熟练度。'));
    adviceBody.appendChild(mk('p', '', `已从原站同步 ${fmtNumber(manifest.originalLearnedCount)} 条学习记录，并补齐全量词表，本机共 ${fmtNumber(manifest.importedCount)} / ${fmtNumber(manifest.totalCount)} 词。每日 100 是学习计划，不是总词数。`));
    if (manifest.remainingCount) adviceBody.appendChild(mk('p', 'corpus-data-note', `尚有 ${fmtNumber(manifest.remainingCount)} 个原站未学词没有只读导出接口；为补全词表，已通过新学会话逐词采集，原站这些词会显示为已学（星标不变）。`));
    advice.appendChild(adviceBody); page.appendChild(advice);
    ctx.app.appendChild(page);

    function filteredWords() {
      const query = norm(homeState.search);
      return manifest.words.filter(w => {
        const local = localWord(w.contentId);
        if (homeState.scope === 'recommend' && !(studied(w) && starOf(w) < 3)) return false;
        if (/^star_[0-3]$/.test(homeState.scope) && !(studied(w) && starOf(w) === Number(homeState.scope.slice(-1)))) return false;
        if (query) { const t = norm(w.title); const cn = /[^\x00-\x7f]/.test(query); if (cn) { if (!norm(meaning(w)).includes(query)) return false; } else if (!t.startsWith(query)) return false; }
        return true;
      }).sort((a, b) => starOf(a) - starOf(b) || (localWord(a.contentId)?.lastAt || 0) - (localWord(b.contentId)?.lastAt || 0) || a.title.localeCompare(b.title));
    }
    function renderWordList() {
      const words = filteredWords(); list.innerHTML = '';
      if (!words.length) list.appendChild(mk('div', 'corpus-empty', homeState.search ? '没有匹配的单词。' : '这个分类暂时没有可复习的词。'));
      const mode = db.settings.listMode || 'both';
      words.slice(0, homeState.shown).forEach(w => {
        const row = mk('article', `corpus-word-row mode-${mode}`);
        const play = button('corpus-word-play', '', () => { $$('.corpus-word-play', list).forEach(x => x.classList.remove('playing')); play.classList.add('playing'); const a = audioFor(w, true); a.onended = () => play.classList.remove('playing'); }, `播放 ${w.title} 的发音`); play.appendChild(icon('play'));
        const text = mk('div', 'corpus-word-main');
        const titleRow = mk('div', 'corpus-word-title'); titleRow.appendChild(mk('strong', '', w.title)); titleRow.appendChild(mk('span', 'corpus-phonetic', w.phonetic)); text.appendChild(titleRow);
        const mean = mk('p', '', meaning(w)); text.appendChild(mean);
        if (mode === 'cn') { titleRow.style.display = 'none'; }
        else if (mode === 'en') { mean.style.display = 'none'; }
        if (w.memory) { const memory = mk('details', 'corpus-memory'); memory.appendChild(mk('summary', '', '助记')); memory.appendChild(mk('p', '', w.memory)); text.appendChild(memory); }
        const meta = mk('div', 'corpus-word-meta'); meta.appendChild(stars(starOf(w))); meta.appendChild(mk('span', '', studied(w) ? '已听写' : '待听写'));
        row.append(play, text, meta); list.appendChild(row);
      });
      if (words.length > homeState.shown) {
        const more = button('corpus-load-more', `加载更多（已显示 ${Math.min(homeState.shown, words.length)} / ${fmtNumber(words.length)}）`, () => { homeState.shown += 100; renderWordList(); });
        list.appendChild(more);
      } else if (words.length) list.appendChild(mk('div', 'corpus-list-count', `共 ${fmtNumber(words.length)} 词`));
    }
    renderWordList();
  }

  function chooseWords(mode, scope) {
    let words = [...manifest.words];
    if (mode === 'review') {
      words = words.filter(studied);
      if (/^star_[0-3]$/.test(scope)) words = words.filter(w => starOf(w) === Number(scope.slice(-1)));
      else if (scope === 'recommend') words = words.filter(w => starOf(w) < 3);
    } else {
      words = words.filter(w => !(localWord(w.contentId)?.attempts));
    }
    if (!words.length && mode !== 'review') words = manifest.words.filter(studied);
    if (!words.length && mode !== 'review') words = [...manifest.words];
    return words.sort((a, b) => {
      const la = localWord(a.contentId), lb = localWord(b.contentId);
      return starOf(a) - starOf(b) || (la?.lastAt || 0) - (lb?.lastAt || 0) || a.id - b.id;
    }).slice(0, SESSION_SIZE).map(w => w.contentId);
  }
  function createActive(mode, scope) {
    const ids = chooseWords(mode, scope);
    if (!ids.length) return null;
    const now = Date.now();
    db.active = { id: `local-${now}-${Math.random().toString(36).slice(2, 8)}`, mode, scope, wordIds: ids, index: 0, results: [], startedAt: now, questionStartedAt: now, itemWrong: false, seconds: db.settings.seconds };
    save(); return db.active;
  }
  function startNew(ctx, mode, scope) {
    if (!manifest) { ctx.navTo('#/corpus'); return; }
    if (db.active) {
      if (!window.confirm('开始新一轮会结束当前未完成的训练，是否继续？')) return;
      finishEarly();
    }
    if (!createActive(mode, scope)) { window.alert('这个分类暂时没有可练习的词。'); return; }
    ctx.navTo(`#/corpus/learn/${mode}/${scope}`);
  }
  function finishEarly() {
    if (!db.active) return;
    if (db.active.results.length) {
      db.sessions.unshift({ ...db.active, active: false, endedEarly: true, finishedAt: Date.now() });
      db.sessions = db.sessions.slice(0, 100);
    }
    db.active = null; save();
  }

  async function learn(ctx, mode = 'practice', scope = 'recommend') {
    deactivate(); reload(); setNav(ctx); document.body.classList.add('corpus-study-mode'); setTitle('听力语料听写');
    try { await ensureData(); } catch (e) { document.body.classList.remove('corpus-study-mode'); return errorView(ctx, e); }
    if (db.active && (db.active.mode !== mode || db.active.scope !== scope)) finishEarly();
    if (!db.active && !createActive(mode, scope)) { window.alert('这个分类暂时没有可练习的词。'); ctx.navTo('#/corpus'); return; }
    const session = db.active;
    if (session.index >= session.wordIds.length) { completeSession(ctx); return; }
    const w = wordById(session.wordIds[session.index]);
    if (!w) { session.index++; save(); return learn(ctx, mode, scope); }
    const existing = session.results[session.index];
    runtime = { ctx, session, word: w, answered: !!existing, revealed: !!existing?.revealed, audio: null, timer: null, start: session.questionStartedAt || Date.now() };
    if (!session.questionStartedAt) session.questionStartedAt = runtime.start;
    renderQuestion();
  }

  function renderQuestion() {
    const { ctx, session, word: w } = runtime;
    ctx.app.innerHTML = '';
    const shell = mk('div', 'corpus-learn');
    const head = mk('header', 'corpus-learn-head');
    const back = button('corpus-exit', '', () => { save(); ctx.navTo('#/corpus'); }, '保存并退出'); back.append(icon('back'), mk('span', '', '保存并退出'));
    head.appendChild(back); head.appendChild(mk('strong', '', session.mode === 'review' ? '听力语料复习' : '听力语料听写'));
    head.appendChild(mk('span', 'corpus-head-count', `${Math.min(session.index + 1, session.wordIds.length)} / ${session.wordIds.length}`)); shell.appendChild(head);
    shell.appendChild(progress(session.index, session.wordIds.length, 'corpus-session-progress'));
    const main = mk('main', 'corpus-question');
    const status = mk('div', 'corpus-question-status');
    status.appendChild(mk('span', '', `第 ${session.index + 1} 词`));
    const timer = mk('span', 'corpus-timer'); timer.append(icon('clock'), mk('span', '', `${session.seconds}s`)); status.appendChild(timer); main.appendChild(status);
    const play = button('corpus-play-large', '', replay, '播放或重听单词发音');
    play.append(icon('play'), mk('strong', '', '播放发音'), mk('span', '', '点击可重听')); main.appendChild(play);
    main.appendChild(mk('p', 'corpus-listen-hint', '仔细听发音，然后输入你听到的单词'));
    const form = mk('form', 'corpus-answer-form');
    const input = mk('input', 'corpus-answer-input'); input.type = 'text'; input.placeholder = '输入听到的单词'; input.autocomplete = 'off'; input.autocapitalize = 'none'; input.spellcheck = false; input.maxLength = 100; input.setAttribute('aria-label', '输入听到的单词');
    input.disabled = runtime.answered;
    form.appendChild(input);
    const error = mk('div', 'corpus-input-error'); error.setAttribute('role', 'status'); form.appendChild(error);
    const answerActions = mk('div', 'corpus-answer-actions');
    const submit = button('corpus-btn primary', '确定', () => submitAnswer(false), '提交拼写，快捷键 Enter'); submit.type = 'submit';
    answerActions.append(submit); form.appendChild(answerActions); main.appendChild(form);
    form.onsubmit = e => { e.preventDefault(); if (!runtime.answered) submitAnswer(false); };
    const feedback = mk('section', 'corpus-feedback'); feedback.hidden = !runtime.answered; main.appendChild(feedback);
    shell.appendChild(main);
    const foot = mk('footer', 'corpus-learn-foot');
    foot.appendChild(mk('span', '', 'Enter 提交'));
    const next = button('corpus-btn primary corpus-next', session.index === session.wordIds.length - 1 ? '查看结果' : '下一词', nextWord); next.hidden = !runtime.answered;
    foot.appendChild(next); shell.appendChild(foot); ctx.app.appendChild(shell);
    runtime.input = input; runtime.feedback = feedback; runtime.next = next; runtime.timerEl = timer.lastChild; runtime.playButton = play;
    runtime.audio = audioFor(w);
    runtime.audio.onerror = () => { error.textContent = '发音加载失败，请检查本地媒体文件。'; };
    play.appendChild(runtime.audio);
    if (runtime.answered) showFeedback(session.results[session.index]);
    else {
      const noAuto = window.IELTS_SETTINGS && window.IELTS_SETTINGS.read().autoPlay === 'off';
      if (noAuto) $('.corpus-listen-hint', main).textContent = '点击上方按钮播放发音，然后输入单词';
      else runtime.audio.play().catch(() => { $('.corpus-listen-hint', main).textContent = '点击上方按钮播放发音，然后输入单词'; });
      startTimer(); setTimeout(() => input.focus(), 80);
    }
    document.removeEventListener('keydown', keyHandler); document.addEventListener('keydown', keyHandler);
  }
  function replay() {
    if (!runtime?.audio) return;
    runtime.audio.currentTime = 0; runtime.audio.play().catch(() => {});
    runtime.playButton.classList.add('playing'); setTimeout(() => runtime?.playButton?.classList.remove('playing'), 450);
  }
  function startTimer() {
    clearInterval(runtime.timer);
    const update = () => {
      if (!runtime || runtime.answered) return;
      const left = Math.max(0, runtime.session.seconds - (Date.now() - runtime.start) / 1000);
      runtime.timerEl.textContent = `${Math.ceil(left)}s`;
      runtime.timerEl.parentElement.classList.toggle('urgent', left <= 3);
      if (left <= 0) {
        runtime.overtime = true;
        clearInterval(runtime.timer);
        runtime.timerEl.textContent = '超时';
        runtime.timerEl.parentElement.classList.remove('urgent');
        const hint = $('.corpus-listen-hint', runtime.ctx.app);
        if (hint) hint.textContent = '时间到，仍可继续作答（本轮 0 星）';
      }
    };
    update(); runtime.timer = setInterval(update, 200);
  }
  function keyHandler(e) {
    if (!runtime) return;
    if (e.ctrlKey && e.key === 'ArrowRight') { e.preventDefault(); if (!runtime.answered) revealAnswer(); }
    else if (e.key === 'Enter' && runtime.answered) { e.preventDefault(); nextWord(); }
  }
  function submitAnswer(fromTimeout) {
    if (!runtime || runtime.answered) return;
    const value = runtime.input.value;
    if (!fromTimeout && !value.trim()) { $('.corpus-input-error', runtime.ctx.app).textContent = '请先输入你听到的单词。'; runtime.input.focus(); return; }
    const accepted = [runtime.word.title, runtime.word.spellUs].filter(Boolean).map(norm);
    const correct = accepted.includes(norm(value));
    if (!correct && !fromTimeout) {
      runtime.session.itemWrong = true; save();
      runtime.input.classList.remove('wrong'); void runtime.input.offsetWidth; runtime.input.classList.add('wrong');
      $('.corpus-input-error', runtime.ctx.app).textContent = '拼写还不正确，直接改字母再提交。';
      runtime.input.disabled = false; runtime.input.focus(); replay(); return;
    }
    finalizeAnswer(correct, value, false);
  }
  function revealAnswer(timeout = false) {
    if (!runtime || runtime.answered) return;
    finalizeAnswer(false, runtime.input.value, true, timeout);
  }
  function finalizeAnswer(correct, answer, revealed, timeout = false) {
    const { session, word: w } = runtime;
    clearInterval(runtime.timer); runtime.answered = true; runtime.revealed = revealed;
    const elapsedMs = Math.max(0, Date.now() - runtime.start);
    const hadWrong = !!session.itemWrong;
    const overtime = !!runtime.overtime;
        const s3 = (window.IELTS_SETTINGS ? Number(window.IELTS_SETTINGS.star3()) : 4) * 1000;
    const s2 = (window.IELTS_SETTINGS ? Number(window.IELTS_SETTINGS.star2()) : 6) * 1000;
    const star = correct && !hadWrong && !revealed && !overtime ? (elapsedMs <= s3 ? 3 : elapsedMs <= s2 ? 2 : 1) : 0;
    const result = { contentId: w.contentId, title: w.title, correct, answer, revealed, timeout, overtime, hadWrong, elapsedMs, star, at: Date.now() };
    session.results[session.index] = result;
    const key = String(w.contentId); const old = db.words[key] || { attempts: 0, correct: 0, wrong: 0 };
    old.attempts = (old.attempts || 0) + 1;
    if (correct) old.correct = (old.correct || 0) + 1; else old.wrong = (old.wrong || 0) + 1;
    if (hadWrong && correct) old.wrong = (old.wrong || 0) + 1;
    old.star = star; old.lastOk = correct; old.lastAt = Date.now(); old.lastDay = dayKey(new Date()); old.lastAnswer = answer;
    db.words[key] = old; save();
    runtime.input.disabled = true; runtime.input.classList.remove('wrong'); runtime.next.hidden = false; runtime.feedback.hidden = false;
    $('.corpus-input-error', runtime.ctx.app).textContent = '';
    showFeedback(result); runtime.next.focus();
  }
  function showFeedback(result) {
    const { feedback, word: w } = runtime;
    feedback.innerHTML = ''; feedback.className = `corpus-feedback ${result.correct ? 'correct' : 'wrong'}`;
    const verdict = mk('div', 'corpus-verdict');
    verdict.append(icon(result.correct ? 'check' : 'close'));
    const text = mk('div'); text.appendChild(mk('strong', '', result.correct ? (result.overtime ? '超时答对' : '回答正确') : '正确答案'));
    text.appendChild(mk('span', '', `用时 ${(result.elapsedMs / 1000).toFixed(1)} 秒`)); verdict.appendChild(text); verdict.appendChild(stars(result.star)); feedback.appendChild(verdict);
    const answer = mk('div', 'corpus-answer-detail');
    const title = mk('div', 'corpus-answer-title'); title.appendChild(mk('h2', '', w.title)); title.appendChild(mk('span', '', w.phonetic)); answer.appendChild(title);
    answer.appendChild(mk('p', 'corpus-answer-meaning', meaning(w)));
    if (result.answer && norm(result.answer) !== norm(w.title)) answer.appendChild(mk('p', 'corpus-your-answer', `你的输入：${result.answer}`));
    if (w.memory) answer.appendChild(mk('p', 'corpus-answer-memory', w.memory));
    feedback.appendChild(answer);
  }
  function nextWord() {
    if (!runtime?.answered) return;
    const { ctx, session } = runtime;
    session.index++;
    session.itemWrong = false; session.questionStartedAt = Date.now(); save();
    if (session.index >= session.wordIds.length) completeSession(ctx);
    else learn(ctx, session.mode, session.scope);
  }
  function completeSession(ctx) {
    const session = db.active;
    if (!session) { ctx.navTo('#/corpus'); return; }
    session.finishedAt = Date.now(); session.endedEarly = false;
    db.sessions.unshift({ ...session }); db.sessions = db.sessions.slice(0, 100); db.active = null; save();
    ctx.navTo(`#/corpus/result/${session.id}`);
  }
  function result(ctx, id) {
    deactivate(); reload(); setNav(ctx); setTitle('本轮听写结果');
    const session = db.sessions.find(x => x.id === id) || db.sessions[0];
    if (!session) { ctx.navTo('#/corpus'); return; }
    const results = session.results.filter(Boolean);
    const correct = results.filter(x => x.correct).length;
    const counts = [0, 1, 2, 3].map(star => results.filter(x => x.star === star).length);
    const duration = (session.finishedAt || Date.now()) - session.startedAt;
    const page = mk('div', 'corpus-result wrap');
    const head = mk('section', 'corpus-result-hero');
    head.appendChild(mk('span', 'corpus-kicker', session.endedEarly ? '本轮已保存' : '本轮完成'));
    head.appendChild(mk('h1', '', `${correct} / ${results.length} 词正确`));
    head.appendChild(mk('p', '', `总用时 ${fmtDuration(duration)} · ${session.mode === 'review' ? '复习训练' : '听写训练'}`));
    const starRow = mk('div', 'corpus-result-stars');
    counts.forEach((count, star) => { const item = mk('div'); item.appendChild(stars(star)); item.appendChild(mk('strong', '', String(count))); item.appendChild(mk('span', '', `${star} 星`)); starRow.appendChild(item); });
    head.appendChild(starRow);
    const actions = mk('div', 'corpus-actions');
    actions.appendChild(button('corpus-btn primary', '再来一轮', () => startNew(ctx, session.mode, session.scope)));
    actions.appendChild(button('corpus-btn secondary', '返回词库', () => ctx.navTo('#/corpus'))); head.appendChild(actions); page.appendChild(head);
    const review = mk('section', 'corpus-section corpus-result-list'); review.appendChild(mk('h2', '', '词汇回顾'));
    results.forEach((r, index) => {
      const w = wordById(r.contentId); if (!w) return;
      const row = mk('article', 'corpus-review-row');
      const number = mk('span', 'corpus-review-index', String(index + 1).padStart(2, '0'));
      const text = mk('div'); const title = mk('div', 'corpus-word-title'); title.appendChild(mk('strong', '', w.title)); title.appendChild(mk('span', 'corpus-phonetic', w.phonetic)); text.appendChild(title); text.appendChild(mk('p', '', meaning(w)));
      const meta = mk('div', 'corpus-review-meta'); meta.appendChild(stars(r.star)); meta.appendChild(mk('span', r.correct ? 'correct' : 'wrong', r.correct ? '正确' : r.revealed ? '看答案' : '错误'));
      const play = button('corpus-word-play', '', () => audioFor(w, true), `播放 ${w.title}`); play.appendChild(icon('play'));
      row.append(number, text, meta, play); review.appendChild(row);
    });
    page.appendChild(review); ctx.app.appendChild(page);
  }
  function deactivate() {
    if (runtime?.timer) clearInterval(runtime.timer);
    if (runtime?.audio) { runtime.audio.pause(); runtime.audio.src = ''; }
    document.removeEventListener('keydown', keyHandler); runtime = null;
    document.body.classList.remove('corpus-study-mode');
    document.querySelectorAll('.cl-toast').forEach(x => x.remove());
    if (cardsCleanup) { try { cardsCleanup(); } catch (e) {} cardsCleanup = null; }
  }
  async function todaySummary() { await ensureData(); reload(); return stats(); }
  async function recordStats() { await ensureData(); reload(); return stats(); }


  // ================= 字母刷词（表格模式） =================
  async function table(ctx, letter) {
    deactivate(); reload(); setNav(ctx); setTitle('字母刷词');
    try { await ensureData(); } catch (e) { return errorView(ctx, e); }
    const L = String(letter || 'A').toUpperCase().replace(/[^A-Z]/g, '') || 'A';
    const page = mk('div', 'corpus-home wrap ct-page');
    const nav = mk('div', 'corpus-navbar');
    nav.appendChild(button('corpus-icon-btn', '', () => ctx.navTo('#/corpus'), '返回词库')); nav.firstChild.appendChild(icon('back'));
    nav.appendChild(mk('strong', '', '字母刷词'));
    page.appendChild(nav);

    const counts = {};
    manifest.words.forEach(w => { const c = String(w.title || '').trim().charAt(0).toUpperCase(); if (/[A-Z]/.test(c)) counts[c] = (counts[c] || 0) + 1; });
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const chips = mk('div', 'ct-letters');
    letters.forEach(c => {
      const b = button(`ct-letter${c === L ? ' on' : ''}`, `${c}${counts[c] ? ' ' + counts[c] : ''}`, () => ctx.navTo(`#/corpus/table/${c.toLowerCase()}`));
      if (!counts[c]) b.disabled = true;
      b.addEventListener('click', () => b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
      chips.appendChild(b);
    });
    page.appendChild(chips);

    const words = manifest.words.filter(w => norm(w.title).startsWith(L.toLowerCase())).sort((a, b) => norm(a.title).localeCompare(norm(b.title)));
    page.appendChild(mk('div', 'ct-count', `${L} 开头 · 共 ${words.length} 词`));
    const tip = mk('p', 'ct-tip', '点一行播放发音，直接键入字母；错了会闪红，对了变黑并停留');
    page.appendChild(tip);
    const rows = mk('div', 'ct-rows'); page.appendChild(rows);
    const raw = mk('input', 'ct-input'); raw.type = 'text'; raw.autocapitalize = 'none'; raw.autocomplete = 'off'; raw.spellcheck = false; raw.setAttribute('inputmode', 'latin'); raw.setAttribute('aria-label', '输入单词字母');
    page.appendChild(raw); ctx.app.appendChild(page);

    let cur = null;
    function renderRow(row, st) {
      const slots = row._slots; slots.innerHTML = '';
      const target = st.word.title.replace(/\s+/g, ' ');
      for (let i = 0; i < target.length; i++) {
        const c = st.prefix[i];
        const span = mk('span', c ? 'ct-char' : (target[i] === ' ' ? 'ct-char space' : 'ct-slot'));
        span.textContent = c ? target[i] : (target[i] === ' ' ? '' : '·');
        if (c && norm(c) !== norm(target[i])) span.classList.add('bad');
        slots.appendChild(span);
      }
    }
    function flash(row, ch) {
      const f = mk('span', 'ct-flash', ch); row._slots.appendChild(f);
      setTimeout(() => f.remove(), 520);
    }
    function finishRow(row, st) {
      st.done = true; row.classList.add('done');
      const old = db.words[String(st.word.contentId)] || { attempts: 0, correct: 0, wrong: 0 };
      old.attempts = (old.attempts || 0) + 1;
      if (!st.hadWrong) old.correct = (old.correct || 0) + 1; else old.wrong = (old.wrong || 0) + 1;
      old.star = Math.min(3, Number.isInteger(old.star) ? Math.max(old.star, st.hadWrong ? 1 : 3) : (st.hadWrong ? 1 : 3));
      old.lastOk = !st.hadWrong; old.lastAt = Date.now(); old.lastDay = dayKey(new Date());
      db.words[String(st.word.contentId)] = old; save();
      audioFor(st.word, true);
      const mark = mk('span', 'ct-done', '✓'); row.appendChild(mark);
    }
    words.forEach(w => {
      const row = mk('article', 'ct-row'); row.tabIndex = 0;
      const txt = mk('div', 'ct-main');
      txt.appendChild(mk('p', 'ct-meaning', meaning(w)));
      const slots = mk('div', 'ct-slots'); txt.appendChild(slots);
      row.appendChild(txt);
      const st = { word: w, prefix: '', hadWrong: false, done: false };
      row._slots = slots; renderRow(row, st);
      const activate = () => {
        if (cur && cur.row !== row) cur.row.classList.remove('on');
        cur = { row, st, el: row };
        $$('.ct-row', rows).forEach(r => r.classList.remove('on')); row.classList.add('on');
        raw.value = st.prefix; raw.focus();
        audioFor(w, true);
      };
      row.onclick = activate;
      row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); } };
      rows.appendChild(row);
    });
    raw.addEventListener('input', () => {
      if (!cur) { raw.value = ''; return; }
      const st = cur.st, target = st.word.title.replace(/\s+/g, ' '), v = raw.value;
      if (v.length < st.prefix.length) { st.prefix = v; renderRow(cur.row, st); return; }
      if (v.length > st.prefix.length) {
        const added = v.slice(st.prefix.length);
        let bad = -1;
        for (let i = 0; i < added.length; i++) { const exp = target[st.prefix.length + i] || ''; if (norm(added[i]) !== norm(exp)) { bad = i; break; } }
        if (bad === -1 && st.prefix.length + added.length <= target.length) {
          st.prefix = v; raw.value = v; renderRow(cur.row, st);
          if (norm(st.prefix) === norm(target) && !st.done) finishRow(cur.row, st);
        } else {
          st.hadWrong = true;
          flash(cur.row, added[Math.max(0, bad)]);
          raw.value = st.prefix;
          try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
        }
      }
    });
    raw.addEventListener('keydown', e => {
      if (!cur) return;
      if (e.key === 'Backspace' && raw.value.length >= cur.st.prefix.length) {
        e.preventDefault();
        cur.st.prefix = cur.st.prefix.slice(0, -1); raw.value = cur.st.prefix; renderRow(cur.row, cur.st);
      }
    });
    setTimeout(() => { const first = $('.ct-row', rows); if (first) first.classList.add('on'); }, 0);
  }


  // ================= 单词卡（看英文想中文 / 看中文想英文） =================
  async function cards(ctx, letter) {
    deactivate(); reload(); setNav(ctx); setTitle('单词卡');
    try { await ensureData(); } catch (e) { return errorView(ctx, e); }
    try { return await buildCardsPage(ctx, letter); } catch (e) { console.error('[cards] render failed', e); return errorView(ctx, e); }
  }
  async function buildCardsPage(ctx, letter) {
    const ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const RAW = String(letter || '').toLowerCase();
    // 分类多选（并集）：'all' 表示全部；否则是 字母 / 'other' 的任意组合。按设备记忆
    let sel;
    if (RAW === 'other') sel = new Set(['other']);
    else if (/^[a-z]$/.test(RAW)) sel = new Set([RAW.toUpperCase()]);
    else {
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem('ui.cardsSel') || 'null'); } catch (e) {}
      sel = new Set(Array.isArray(raw) ? raw.filter(t => t === 'all' || t === 'other' || /^[A-Z]$/.test(t)) : ['all']);
    }
    const isAllSel = () => sel.has('all') || sel.size === 0;   // 空集也按全部处理
    function selKey() { if (isAllSel()) return 'all'; return [...sel].sort().join('+'); }
    function scopeLabel() {
      if (isAllSel()) return '全部';
      const parts = ALL.filter(c => sel.has(c));
      if (sel.has('other')) parts.push('其他');
      return parts.join('+') || '全部';
    }
    const page = mk('div', 'corpus-home wrap card-page');
    const nav = mk('div', 'corpus-navbar');
    nav.appendChild(button('corpus-icon-btn', '', () => ctx.navTo('#/corpus'), '返回词库')); nav.firstChild.appendChild(icon('back'));
    nav.appendChild(mk('strong', '', '单词卡'));
    page.appendChild(nav); ctx.app.appendChild(page);

    // 视图（卡片 / 列表）与「只看熟练」开关按设备记忆，不进云同步
    let view = 'card';
    try { view = localStorage.getItem('ui.cardsView') === 'list' ? 'list' : 'card'; } catch (e) {}
    let profOnly = false;
    try { profOnly = localStorage.getItem('ui.cardsProfOnly') === '1'; } catch (e) {}
    let focusOnly = false;
    try { focusOnly = localStorage.getItem('ui.cardsFocusOnly') === '1'; } catch (e) {}
    // 列表左侧显示：word=只英文(默认) / both=英文+音标 / phonetic=只音标
    let phonMode = 'word';
    try { const v = localStorage.getItem('ui.cardsPhon'); if (v === 'word' || v === 'both' || v === 'phonetic') phonMode = v; } catch (e) {}
    // 多行显示开关（开=一行太挤时改两行；关=始终单行缩小）
    let wrapMode = false;
    try { wrapMode = localStorage.getItem('ui.cardsWrap') === '1'; } catch (e) {}
    const isProf = w => !!(db.words[String(w.contentId)] || {}).proficient;
    const isFocus = w => !!(db.words[String(w.contentId)] || {}).focus;
    const letterOf = w => { const ch = String(w.title || '').trim().charAt(0).toUpperCase(); return /[A-Z]/.test(ch) ? ch : '#'; };

    const chipEls = {}; const letterTotal = {};
    manifest.words.forEach(w => { const c = letterOf(w); letterTotal[c] = (letterTotal[c] || 0) + 1; });
    const chips = mk('div', 'ct-letters');
    const allBtn = button('ct-letter', '', () => toggleSel('all'));
    allBtn.title = '全部（可与其他字母并集；再点一次全部可取消）'; chips.appendChild(allBtn); chipEls.all = allBtn;
    ALL.forEach(c => {
      const b = button('ct-letter', '', () => toggleSel(c));
      if (!letterTotal[c]) b.disabled = true;
      b.addEventListener('click', () => b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
      chips.appendChild(b); chipEls[c] = b;
    });
    const otherBtn = button('ct-letter', '', () => toggleSel('other'));
    otherBtn.title = '非字母开头的单词（数字、符号等）';
    if (!letterTotal['#']) otherBtn.disabled = true;
    otherBtn.addEventListener('click', () => otherBtn.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
    chips.appendChild(otherBtn); chipEls.other = otherBtn;
    const stickyWrap = mk('div', 'cards-sticky');
    stickyWrap.appendChild(chips);
    page.appendChild(stickyWrap);
    function updateChips() {
      allBtn.classList.toggle('on', sel.has('all'));
      ALL.forEach(c => chipEls[c].classList.toggle('on', sel.has(c)));
      otherBtn.classList.toggle('on', sel.has('other'));
      const rem = {}; let total = 0;
      manifest.words.forEach(w => {
        const c = letterOf(w);
        if (!isProf(w) && !isFocus(w)) { total++; rem[c] = (rem[c] || 0) + 1; }
      });
      allBtn.textContent = `全部 ${total}`;
      ALL.forEach(c => { chipEls[c].textContent = `${c}${rem[c] ? ' ' + rem[c] : ''}`; });
      otherBtn.textContent = `其他${rem['#'] ? ' ' + rem['#'] : ''}`;
      profBtn.textContent = `✓ 熟练 ${pool.filter(isProf).length}`;
      profBtn.classList.toggle('on', profOnly);
      profBtn.style.display = view === 'list' ? '' : 'none';
      focusBtn.textContent = `★ 重点 ${pool.filter(isFocus).length}`;
      focusBtn.classList.toggle('on', focusOnly);
      focusBtn.style.display = view === 'list' ? '' : 'none';
    }

    // 分类多选（并集）切换：全部 = 并集意义上覆盖所有；取消到空集时自动回到全部
    function toggleSel(token) {
      if (token === 'all') {
        if (sel.has('all')) sel.delete('all'); else sel.add('all');   // 再点一次取消；空集仍按全部显示，便于接着单选字母
      } else {
        if (sel.has(token)) sel.delete(token); else sel.add(token);
      }
      try { localStorage.setItem('ui.cardsSel', JSON.stringify([...sel])); } catch (e) {}
      rebuildPool();
      render();
    }

    // 进度续接：每组（全部 / 各字母 / 组合）各记各的位置，按上次停的那个词(contentId)找回下标
    let pool = [];
    let CARD_KEY = 'all';
    let savedCard = null;
    let dir = 'en2cn'; // en2cn 看英文想中文 / cn2en 看中文想英文
    let idx = 0, revealed = false, known = 0, marked = false;
    let undoStack = [];
    function rebuildPool() {
      pool = manifest.words.filter(w => {
        if (isAllSel()) return true;
        const c = letterOf(w);
        return c === '#' ? sel.has('other') : sel.has(c);
      }).sort((a, b) => norm(a.title).localeCompare(norm(b.title)));
      CARD_KEY = selKey();
      savedCard = db.cardStates[CARD_KEY] || null;
      dir = savedCard?.dir === 'cn2en' ? 'cn2en' : 'en2cn';
      idx = 0;
      if (savedCard && savedCard.done) idx = pool.length;
      else if (savedCard && savedCard.id != null) { const i = pool.findIndex(w => w.contentId === Number(savedCard.id)); idx = i >= 0 ? i : 0; }
      revealed = false; known = Number(savedCard?.known) || 0; marked = false;
      undoStack = [];
    }
    const persistCard = () => {
      db.cardStates[CARD_KEY] = { letter: CARD_KEY, dir, id: idx < pool.length ? pool[idx].contentId : null, known, done: idx >= pool.length };
      save();
    };
    rebuildPool();
    function prevCard() {
      if (idx <= 0) return;
      idx--;
      const snap = undoStack.length ? undoStack[undoStack.length - 1] : null;
      if (snap && snap.idx === idx) {
        undoStack.pop();
        if (snap.prev) db.words[snap.key] = snap.prev; else delete db.words[snap.key];
        known = Math.max(0, known - snap.addKnown);
        save();
      }
      revealed = false; marked = false; persistCard(); render();
      try { audioFor(pool[idx], true); } catch (e) {}
    }

    const bar = mk('div', 'card-bar');
    const viewRow = mk('div', 'card-view-row');
    const viewSeg = mk('div', 'card-dir card-view-seg');
    viewRow.appendChild(viewSeg);
    const vBtns = {};
    [['card', '卡片'], ['list', '列表']].forEach(([v, label]) => {
      const b = button(v === view ? 'on' : '', label, () => {
        if (view === v) return;
        view = v;
        try { localStorage.setItem('ui.cardsView', v); } catch (e) {}
        render();
      });
      b.title = v === 'list' ? '一行一个的列表模式（可标记熟练）' : '翻卡模式';
      vBtns[v] = b; viewSeg.appendChild(b);
    });
    const seg = mk('div', 'card-dir');
    const dirBtns = {};
    [['en2cn', '英 → 中'], ['cn2en', '中 → 英']].forEach(([d, label]) => {
      const b = button(d === dir ? 'on' : '', label, () => { dir = d; revealed = false; marked = false; persistCard(); render(); });
      seg.appendChild(b); dirBtns[d] = b;
    });
    const focusBtn = button('card-focus', '', () => {
      focusOnly = !focusOnly;
      try { localStorage.setItem('ui.cardsFocusOnly', focusOnly ? '1' : '0'); } catch (e) {}
      render();
    });
    focusBtn.title = '只看已标记为重点加强的单词（可与字母筛选组合）';
    const profBtn = button('card-prof', '', () => {
      profOnly = !profOnly;
      try { localStorage.setItem('ui.cardsProfOnly', profOnly ? '1' : '0'); } catch (e) {}
      render();
    });
    profBtn.title = '只看已标记为熟练的单词（可与字母筛选组合）';
    /* ---- 音标显示三态按钮：只英文(默认) → 英文+音标 → 只音标 ---- */
    const PHON_TXT = { word: '只显示英文', both: '英文 + 音标', phonetic: '只显示音标' };
    const phonBtn = button('card-phon', '', () => setPhon(PHON_ORDER[(PHON_ORDER.indexOf(phonMode) + 1) % PHON_ORDER.length]));
    const PHON_ORDER = ['word', 'both', 'phonetic'];
    function syncPhonBtn() {
      phonBtn.classList.remove('s-word', 's-both', 's-phonetic');
      phonBtn.classList.add('s-' + phonMode);
      phonBtn.innerHTML = phonMode === 'both'
        ? '<span class="ph-a">A</span><span class="ph-b">ə</span>'
        : phonMode === 'phonetic' ? '<span class="ph-b">ə</span>' : '<span class="ph-a">A</span>';
      const label = PHON_TXT[phonMode] || '只显示英文';
      phonBtn.title = '音标显示：' + label + '（点击切换）';
      phonBtn.setAttribute('aria-label', '音标显示：' + label);
    }
    function applyPhon() {
      listWrap.dataset.phon = phonMode;
      $$('.cl-row', listWrap).forEach(fitRow);
    }
    function setPhon(m) {
      phonMode = m;
      try { localStorage.setItem('ui.cardsPhon', m); } catch (e) {}
      syncPhonBtn(); applyPhon();
    }
    /* ---- 遮罩（左=英文 / 右=中文）：全局优先，局部可单独覆盖 ---- */
    let maskG = { en: false, cn: false };
    try { const m = JSON.parse(localStorage.getItem('ui.cardsMask') || 'null'); if (m) maskG = { en: !!m.en, cn: !!m.cn }; } catch (e) {}
    let maskLocal = {};
    try { const m = JSON.parse(localStorage.getItem('ui.cardsMaskLocal') || 'null'); if (m && typeof m === 'object') maskLocal = m; } catch (e) {}
    const saveMaskLocal = () => { try { localStorage.setItem('ui.cardsMaskLocal', JSON.stringify(maskLocal)); } catch (e) {} };
    function isMasked(w, side) {
      const o = maskLocal[String(w.contentId)];
      if (o && typeof o[side] === 'boolean') return o[side];
      return !!maskG[side];
    }
    function applyMasks() {
      $$('.cl-row', listWrap).forEach(row => {
        const w = row.__w; if (!w) return;
        const en = row.querySelector('.cl-en'), cn = row.querySelector('.cl-cn');
        if (en) en.classList.toggle('masked', isMasked(w, 'en'));
        if (cn) cn.classList.toggle('masked', isMasked(w, 'cn'));
      });
    }
    function syncMaskCtl() {
      mEN.classList.toggle('on', !!maskG.en);
      mCN.classList.toggle('on', !!maskG.cn);
      mEN.title = maskG.en ? '已遮罩全部英文（点击恢复显示全部）' : '遮罩全部英文';
      mCN.title = maskG.cn ? '已遮罩全部中文（点击恢复显示全部）' : '遮罩全部中文';
      mEN.setAttribute('aria-pressed', maskG.en ? 'true' : 'false');
      mCN.setAttribute('aria-pressed', maskG.cn ? 'true' : 'false');
    }
    function setMaskGlobal(side, val) {
      maskG[side] = !!val;
      try { localStorage.setItem('ui.cardsMask', JSON.stringify(maskG)); } catch (e) {}
      // 全体操作优先：清掉这一侧所有局部覆盖
      Object.keys(maskLocal).forEach(id => {
        const o = maskLocal[id]; if (o && side in o) { delete o[side]; if (!Object.keys(o).length) delete maskLocal[id]; }
      });
      saveMaskLocal();
      syncMaskCtl();
      applyMasks();
    }
    function toggleMaskCell(w, side) {
      const id = String(w.contentId);
      const nv = !isMasked(w, side);
      if (nv === !!maskG[side]) {
        if (maskLocal[id]) { delete maskLocal[id][side]; if (!Object.keys(maskLocal[id]).length) delete maskLocal[id]; }
      } else {
        maskLocal[id] = maskLocal[id] || {};
        maskLocal[id][side] = nv;
      }
      saveMaskLocal();
      applyMasks();
    }
    const maskCtl = mk('div', 'card-maskctl');
    const mEN = button('cm-half cm-en', '', () => setMaskGlobal('en', !maskG.en));
    mEN.appendChild(mk('span', 'cm-ico', 'A'));
    const mCN = button('cm-half cm-cn', '', () => setMaskGlobal('cn', !maskG.cn));
    mCN.appendChild(mk('span', 'cm-ico', '中'));
    maskCtl.append(mEN, mCN);

    let pinned = false;
    try { pinned = localStorage.getItem('ui.cardsPin') === '1'; } catch (e) {}
    const PIN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
    const pinBtn = button('card-pin', '', () => {
      pinned = !pinned;
      try { localStorage.setItem('ui.cardsPin', pinned ? '1' : '0'); } catch (e) {}
      applyPin();
    });
    pinBtn.innerHTML = PIN_SVG;
    pinBtn.setAttribute('aria-label', '固定顶部栏');
    function applyPin() {
      stickyWrap.classList.toggle('pinned', pinned);
      pinBtn.classList.toggle('on', pinned);
      pinBtn.title = pinned ? '顶部栏已固定（点击取消）' : '固定顶部栏，下滑时字母和切换栏常驻';
      const tb = document.querySelector('.topbar');
      stickyWrap.style.top = pinned && tb ? Math.round(tb.getBoundingClientRect().height) + 'px' : '';
      pinBtn.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    }
    window.addEventListener('resize', applyPin);
    const prevCleanup = cardsCleanup;
    cardsCleanup = () => { if (prevCleanup) prevCleanup(); window.removeEventListener('resize', applyPin); };
    const wrapBtn = button('card-wrapbtn', '', () => {
      wrapMode = !wrapMode;
      try { localStorage.setItem('ui.cardsWrap', wrapMode ? '1' : '0'); } catch (e) {}
      listWrap.dataset.wrap = wrapMode ? '1' : '0';
      syncWrapBtn();
      $$('.cl-row', listWrap).forEach(fitRow);
    });
    wrapBtn.innerHTML = '<span class="wb"></span><span class="wb"></span>';
    function syncWrapBtn() {
      wrapBtn.classList.toggle('on', wrapMode);
      wrapBtn.title = wrapMode ? '多行显示：开（点一下恢复单行）' : '多行显示：关（一行放不下会自动缩小；开启后太挤时改两行）';
      wrapBtn.setAttribute('aria-label', wrapBtn.title);
      wrapBtn.setAttribute('aria-pressed', wrapMode ? 'true' : 'false');
    }
    const counter = mk('span', 'ct-count');
    bar.append(phonBtn, wrapBtn, maskCtl, pinBtn, focusBtn, profBtn, seg, counter); stickyWrap.appendChild(bar);
    page.insertBefore(viewRow, stickyWrap);
    applyPin();
    syncMaskCtl();
    syncPhonBtn();
    syncWrapBtn();

    const box = mk('div', 'card-box'); page.appendChild(box);
    const actions = mk('div', 'card-actions'); page.appendChild(actions);
    const listWrap = mk('div', 'cl-list'); listWrap.dataset.phon = phonMode; listWrap.dataset.wrap = wrapMode ? '1' : '0'; page.appendChild(listWrap);

    /* ---- 列表模式：熟练标记 ---- */
    let toastEl = null, toastTimer = null;
    function hideToast() { clearTimeout(toastTimer); if (toastEl) { toastEl.remove(); toastEl = null; } }
    function toast(text, undo) {
      hideToast();
      toastEl = mk('div', 'cl-toast');
      toastEl.appendChild(mk('span', '', text));
      if (undo) toastEl.appendChild(button('cl-undo', '撤销', () => { hideToast(); undo(); }));
      document.body.appendChild(toastEl);
      toastTimer = setTimeout(hideToast, 4000);
    }
    // 标记类别：'prof' 熟练 / 'focus' 重点加强 / null 未标记（互斥，存 db.words[id]，随云同步）
    function setTag(w, tag) {
      const key = String(w.contentId);
      const old = db.words[key] || { attempts: 0, correct: 0, wrong: 0 };
      if (tag === 'prof') { old.proficient = true; old.profAt = Date.now(); delete old.focus; delete old.focusAt; }
      else if (tag === 'focus') { old.focus = true; old.focusAt = Date.now(); delete old.proficient; delete old.profAt; }
      else { delete old.proficient; delete old.profAt; delete old.focus; delete old.focusAt; }
      db.words[key] = old; save();
    }
    const tagOf = w => isProf(w) ? 'prof' : isFocus(w) ? 'focus' : null;
    function filterSuffix() {
      if (focusOnly && profOnly) return ' · 已标记';
      if (focusOnly) return ' · 重点加强';
      if (profOnly) return ' · 熟练';
      return '';
    }
    function passesList(w) {
      if (focusOnly || profOnly) return (focusOnly && isFocus(w)) || (profOnly && isProf(w));
      return !isProf(w) && !isFocus(w);
    }
    const LIST_CHUNK = 60;
    let listItems = [], listShown = 0, listObserver = null, listSentinel = null, listGen = 0;
    function listOnScroll() {
      if (view !== 'list' || !listSentinel || listShown >= listItems.length) return;
      const r = listSentinel.getBoundingClientRect();
      if (r.top < window.innerHeight + 800) appendListChunk();
    }
    window.addEventListener('scroll', listOnScroll, { passive: true });
    let fitTimer = null;
    function onResizeFit() { clearTimeout(fitTimer); fitTimer = setTimeout(() => { $$('.cl-row', listWrap).forEach(fitRow); }, 120); }
    window.addEventListener('resize', onResizeFit);
    const prevCleanup2 = cardsCleanup;
    cardsCleanup = () => {
      if (prevCleanup2) prevCleanup2();
      if (listObserver) { listObserver.disconnect(); listObserver = null; }
      window.removeEventListener('scroll', listOnScroll);
      window.removeEventListener('resize', onResizeFit);
    };

    function removeRowAnimated(row, after) {
      if (row && !row.classList.contains('cl-out')) row.classList.add('cl-out');
      setTimeout(after, 280);
    }
    function afterRemove(row, w, gen) {
      removeRowAnimated(row, () => {
        if (gen !== listGen) return;
        row.remove();
        const at = listItems.indexOf(w);
        if (at >= 0) { listItems.splice(at, 1); if (at < listShown) listShown--; }
        const n = listItems.length;
        counter.textContent = `${scopeLabel()}${filterSuffix()} · ${n} 词`;
        if (!n) { render(); return; }
        if (listSentinel) listSentinel.textContent = listShown >= listItems.length ? `— 已全部显示 ${listItems.length} 词 —` : '';
      });
    }
    function markTag(w, row, gen, tag) {
      const prev = tagOf(w);
      setTag(w, tag); updateChips();
      const label = tag === 'focus' ? '重点加强' : '熟练';
      afterRemove(row, w, gen);
      toast(`「${w.title}」已加入${label}`, () => { setTag(w, prev); render(); });
    }
    function unmarkTag(w, row, gen, tag) {
      setTag(w, null); updateChips();
      const label = tag === 'focus' ? '重点加强' : '熟练';
      afterRemove(row, w, gen);
      toast(`「${w.title}」已移出${label}`, () => { setTag(w, tag); render(); });
    }

    /* 自适应：先试一行；一行要缩到 12px 以下才放得下时，若开了「多行显示」就改排两行 */
    const FIT_MAX = 17, FIT_PH_MAX = 14, FIT_MIN = 8.5, FIT_SINGLE_MIN = 12;
    const isOver1 = fit => fit.scrollWidth > fit.clientWidth + 0.5;
    const lineCount = fit => {
      const lh = parseFloat(getComputedStyle(fit).lineHeight) || (parseFloat(fit.style.fontSize) || 14) * 1.16;
      return fit.scrollHeight / lh;
    };
    function fitOne(fit, baseMax) {
      fit.classList.remove('two-line');
      let size = baseMax, guard = 0;
      fit.style.fontSize = size + 'px';
      while (isOver1(fit) && size > FIT_SINGLE_MIN && guard++ < 30) { size -= 0.5; fit.style.fontSize = size + 'px'; }
      if (!isOver1(fit)) return;
      if (!wrapMode) {
        while (isOver1(fit) && size > FIT_MIN && guard++ < 40) { size -= 0.5; fit.style.fontSize = size + 'px'; }
        return;
      }
      // 多行模式：先尽量排进两行（字号 17→13 试），实在不行用 12px 允许多行——绝不截断
      fit.classList.add('two-line');
      size = baseMax;
      fit.style.fontSize = size + 'px';
      while (size > 13) {
        if (lineCount(fit) <= 2.05) break;
        size -= 0.5; fit.style.fontSize = size + 'px';
      }
      if (lineCount(fit) > 2.05) fit.style.fontSize = '12px';
    }
    function fitSide(side) {
      side.querySelectorAll('.cl-fit').forEach(fit => {
        if (!fit.offsetParent) return;   // 当前模式下隐藏的那行不参与
        fitOne(fit, fit.classList.contains('cl-fit-ph') ? FIT_PH_MAX : FIT_MAX);
      });
    }
    function fitRow(row) { row.querySelectorAll('.cl-side').forEach(fitSide); }

    function buildRow(w, gen) {
      const row = mk('article', 'cl-row');
      row.__w = w;
      // 左：英文（按音标模式显示 词 / 音标 / 两者） 右：中文释义；点任一侧 = 单独切换该侧遮罩
      const en = mk('div', 'cl-side cl-en');
      const wFit = mk('div', 'cl-fit cl-fit-word');
      wFit.appendChild(mk('span', 'cl-word', w.title));
      const pFit = mk('div', 'cl-fit cl-fit-ph');
      pFit.appendChild(mk('span', 'cl-ph corpus-phonetic', w.phonetic || '—'));
      en.append(wFit, pFit);
      en.title = '点击遮罩/显示这个单词的英文';
      en.onclick = () => toggleMaskCell(w, 'en');
      const cn = mk('div', 'cl-side cl-cn');
      const cnFit = mk('div', 'cl-fit');
      cnFit.appendChild(mk('span', 'cl-meaning', meaning(w)));
      cn.appendChild(cnFit);
      cn.title = '点击遮罩/显示这个单词的中文';
      cn.onclick = () => toggleMaskCell(w, 'cn');
      if (isMasked(w, 'en')) en.classList.add('masked');
      if (isMasked(w, 'cn')) cn.classList.add('masked');
      row.append(en, cn);
      const play = button('corpus-word-play cl-play', '', () => {
        $$('.cl-play.playing', listWrap).forEach(x => x.classList.remove('playing'));
        play.classList.add('playing');
        const a = audioFor(w, true);
        a.onended = () => play.classList.remove('playing');
      }, `播放 ${w.title} 的发音`);
      play.appendChild(icon('play'));
      row.appendChild(play);
      // 左：重点加强（橙）；右：熟练（绿）。手机只显示符号，桌面带文字
      const tagBtn = (cls, ico, txt, isOn, onMark, onUnmark, tipOn, tipOff) => {
        const b = button('cl-act ' + cls + (isOn ? ' cl-unmark' : ''), '', isOn ? onUnmark : onMark, isOn ? tipOff : tipOn);
        b.innerHTML = `<span class="cl-ico">${isOn ? '×' : ico}</span><span class="cl-txt">${isOn ? '移出' : txt}</span>`;
        return b;
      };
      // 重点：符号/颜色恒定橙★，已标记时按钮填色（.on），再点一次取消
      const focusOn = isFocus(w);
      const focusEl = button('cl-act cl-focus' + (focusOn ? ' on' : ''), '', focusOn ? () => unmarkTag(w, row, gen, 'focus') : () => markTag(w, row, gen, 'focus'), focusOn ? `把 ${w.title} 移出重点加强` : `把 ${w.title} 标记为重点加强`);
      focusEl.innerHTML = '<span class="cl-ico">★</span><span class="cl-txt">重点</span>';
      row.insertBefore(focusEl, row.firstChild);   // 放到单词（英文栏）左侧
      // 熟练：符号/颜色恒定绿✓，已标记时按钮填色（.on），再点一次取消
      const profOn = isProf(w);
      const profEl = button('cl-act cl-prof' + (profOn ? ' on' : ''), '', profOn ? () => unmarkTag(w, row, gen, 'prof') : () => markTag(w, row, gen, 'prof'), profOn ? `把 ${w.title} 移出熟练` : `把 ${w.title} 标记为熟练`);
      profEl.innerHTML = '<span class="cl-ico">✓</span><span class="cl-txt">熟练</span>';
      row.appendChild(profEl);
      return row;
    }
    function appendListChunk() {
      if (!listSentinel) return;
      if (listShown >= listItems.length) {
        listSentinel.textContent = `— 已全部显示 ${listItems.length} 词 —`;
        if (listObserver) { listObserver.disconnect(); listObserver = null; }
        return;
      }
      const end = Math.min(listItems.length, listShown + LIST_CHUNK);
      const frag = document.createDocumentFragment();
      const newRows = [];
      for (let i = listShown; i < end; i++) { const r = buildRow(listItems[i], listGen); newRows.push(r); frag.appendChild(r); }
      listShown = end;
      listWrap.insertBefore(frag, listSentinel);
      newRows.forEach(fitRow);
      listSentinel.textContent = listShown >= listItems.length ? `— 已全部显示 ${listItems.length} 词 —` : '';
      if (listShown >= listItems.length && listObserver) { listObserver.disconnect(); listObserver = null; }
    }

    function renderList() {
      if (listObserver) { listObserver.disconnect(); listObserver = null; }
      listWrap.innerHTML = '';
      listSentinel = null; listShown = 0;
      listGen++;
      listItems = pool.filter(passesList);
      const scope = `${scopeLabel()}${filterSuffix()}`;
      counter.textContent = `${scope} · ${listItems.length} 词`;
      if (!listItems.length) {
        let msg;
        if (focusOnly && profOnly) msg = '还没有已标记的单词（在普通列表里点左侧 ★ 或右侧 ✓）。';
        else if (focusOnly) msg = '还没有标记为重点加强的单词（在普通列表里点左侧 ★）。';
        else if (profOnly) msg = '还没有标记为熟练的单词（在普通列表里点右侧 ✓）。';
        else if (pool.length) msg = '本组单词都已标记为熟练或重点加强。';
        else msg = '这个字母暂时没有单词。';
        listWrap.appendChild(mk('div', 'corpus-empty', msg));
        return;
      }
      listSentinel = mk('div', 'cl-more', '');
      listSentinel.onclick = appendListChunk;
      listWrap.appendChild(listSentinel);
      appendListChunk();
      if (listShown < listItems.length) {
        if ('IntersectionObserver' in window) {
          listObserver = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) appendListChunk();
          }, { rootMargin: '800px 0px' });
          listObserver.observe(listSentinel);
        } else {
          listSentinel.textContent = '点击加载更多';
        }
      }
    }

    function renderCard() {
      box.innerHTML = ''; actions.innerHTML = '';
      if (!pool.length) { box.appendChild(mk('div', 'corpus-empty', '这个字母暂时没有单词。')); counter.textContent = ''; return; }
      if (idx >= pool.length) {
        box.appendChild(mk('div', 'card-end', `本组完成：${pool.length} 词，不认识 ${pool.length - known} 个`));
        counter.textContent = `${pool.length} / ${pool.length}`;
        actions.appendChild(button('corpus-btn primary', '再来一组', () => { idx = 0; known = 0; revealed = false; marked = false; persistCard(); render(); }));
        actions.appendChild(button('corpus-btn secondary', '返回词库', () => ctx.navTo('#/corpus')));
        actions.insertBefore(button('corpus-btn secondary', '← 上一个', prevCard), actions.firstChild);
        return;
      }
      const w = pool[idx];
      counter.textContent = `${idx + 1} / ${pool.length}`;
      const card = mk('div', 'card-face');
      const front = dir === 'en2cn' ? w.title : meaning(w);
      const back = dir === 'en2cn' ? meaning(w) : `${w.title}`;
      const topEl = mk('div', 'card-top'); topEl.title = '点击播放发音';
      topEl.appendChild(mk('div', 'card-word', front));
      if (dir === 'en2cn') { const ph = mk('div', 'card-phonetic', w.phonetic || ''); topEl.appendChild(ph); }
      topEl.onclick = (e) => { e.stopPropagation(); audioFor(w, true); };
      card.appendChild(topEl);
      if (revealed) { card.appendChild(mk('div', 'card-answer', back)); }
      else card.appendChild(mk('div', 'card-hint', '点下方看答案'));
      box.appendChild(card);
      const speaker = button('corpus-word-play', '', () => audioFor(w, true), `播放 ${w.title} 的发音`); speaker.appendChild(icon('play'));
      box.appendChild(speaker);
      card.onclick = () => { revealed = !revealed; render(); if (revealed && dir === 'cn2en') audioFor(w, true); };

      const mark = (ok) => {
        if (marked) return;
        marked = true; known += ok ? 1 : 0;
        const key = String(w.contentId), old = db.words[key] || { attempts: 0, correct: 0, wrong: 0 };
        undoStack.push({ idx, key, prev: db.words[key] ? Object.assign({}, db.words[key]) : null, addKnown: ok ? 1 : 0 });
        old.attempts = (old.attempts || 0) + 1;
        if (ok) old.correct = (old.correct || 0) + 1; else old.wrong = (old.wrong || 0) + 1;
        const st = ok ? (revealed ? 2 : 3) : 1;
        old.star = Math.min(3, Math.max(Number.isInteger(old.star) ? old.star : 0, st));
        old.lastOk = ok; old.lastAt = Date.now(); old.lastDay = dayKey(new Date());
        db.words[key] = old; save();
        idx++; revealed = false; marked = false; persistCard(); render();
        if (idx < pool.length) { try { audioFor(pool[idx], true); } catch (e) {} }
      };
      if (!revealed) {
        actions.appendChild(button('corpus-btn danger', '不认识', () => { revealed = true; render(); }));
        actions.appendChild(button('corpus-btn primary', '认识', () => mark(true)));
      } else {
        actions.appendChild(button('corpus-btn secondary', '不认识', () => mark(false)));
        actions.appendChild(button('corpus-btn primary', '认识', () => mark(true)));
      }
      if (idx > 0) actions.insertBefore(button('corpus-btn secondary', '← 上一个', prevCard), actions.firstChild);
    }

    function render() {
      vBtns.card.classList.toggle('on', view === 'card');
      vBtns.list.classList.toggle('on', view === 'list');
      Object.keys(dirBtns).forEach(k => dirBtns[k].classList.toggle('on', k === dir));
      seg.style.display = view === 'card' ? '' : 'none';
      box.style.display = view === 'card' ? '' : 'none';
      actions.style.display = view === 'card' ? '' : 'none';
      listWrap.style.display = view === 'list' ? '' : 'none';
      maskCtl.style.display = view === 'list' ? '' : 'none';
      phonBtn.style.display = view === 'list' ? '' : 'none';
      updateChips();
      if (view === 'list') { renderList(); return; }
      renderCard();
    }
    render();
  }

  window.CorpusUI = { home, learn, result, table, cards, deactivate, todaySummary, recordStats, startNew, stats, reload, finishEarly };
})();

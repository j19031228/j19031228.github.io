(() => {
  const KEY = 'bcz.study.v2';
  const OBJECTIVE = new Set(['newConceptSingleChoice', 'newConceptMultipleChoice', 'markWord', 'spellWord', 'sentenceDialogue', 'sentenceNotDialogue', 'ieltsSentenceSpell', 'dragPaired', 'tablePaired', 'subTitle', 'paired', 'longHard']);
  const SUBJECTIVE = new Set(['partOneStoryProblem', 'storyProblem', 'ieltsParagraph', 'sentenceTraining']);
  const DISPLAY = new Set(['audioDialogue', 'imageList', 'promptEntryCom', 'modeSelection', 'associateContentLibTag', 'modelEssay', 'richTextAudio', 'countDown', 'audioSetDoubleTitle']);
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const clone = value => JSON.parse(JSON.stringify(value));
  const norm = value => String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const text = html => { const d = document.createElement('div'); d.innerHTML = String(html || ''); return d.textContent.trim(); };
  const cid = c => String(c.id ?? c.key ?? c.componentName);
  const pageId = (ctx, c) => String(ctx.pageId ?? c.pageId ?? 'course');
  const lessonKey = ctx => `${ctx.sku || 302}:${ctx.lessonId}`;

  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); return { lessons: d.lessons || {}, history: d.history || [] }; }
    catch { return { lessons: {}, history: [] }; }
  }
  function stateFor(db, ctx) {
    const key = lessonKey(ctx);
    db.lessons[key] ||= { sku: String(ctx.sku || 302), id: String(ctx.lessonId), pageIndex: 0, elapsed: 0, answers: {}, highlights: {}, notes: {}, review: {}, submitted: {}, quiz: {}, subjective: {}, completed: false, updatedAt: Date.now() };
    const s = db.lessons[key];
    s.answers ||= {}; s.quiz ||= {}; s.subjective ||= {}; s.submitted ||= {}; s.elapsed ||= 0;
    return s;
  }
  function snapshot(ctx, c) {
    const db = load(); const state = stateFor(db, ctx);
    const page = pageId(ctx, c); const id = cid(c);
    return { answer: state.answers[page]?.[id], quiz: state.quiz[id], subjective: state.subjective[id] };
  }
  function saveAnswer(ctx, c, value) {
    const db = load(); const state = stateFor(db, ctx); const page = pageId(ctx, c); const id = cid(c);
    state.answers[page] ||= {}; state.answers[page][id] = clone(value);
    state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(db));
  }
  function saveResult(ctx, c, value, ok) {
    const db = load(); const state = stateFor(db, ctx); const page = pageId(ctx, c); const id = cid(c);
    state.answers[page] ||= {}; state.answers[page][id] = clone(value);
    const q = state.quiz[id] || { attempts: 0, ok: 0, bad: 0, retryCount: 0 };
    q.attempts = (q.attempts || 0) + 1;
    if (ok) q.ok = (q.ok || 0) + 1; else q.bad = (q.bad || 0) + 1;
    q.lastOk = !!ok; q.currentSubmitted = true; q.lastAnswer = clone(value); q.updatedAt = Date.now();
    q.componentName = c.componentName; q.pageId = page; q.sku = String(ctx.sku || 302); q.lessonId = String(ctx.lessonId);
    state.quiz[id] = q; state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(db));
    return q;
  }
  function retryResult(ctx, c, empty) {
    const db = load(); const state = stateFor(db, ctx); const page = pageId(ctx, c); const id = cid(c);
    const q = state.quiz[id] || { attempts: 0, ok: 0, bad: 0, retryCount: 0 };
    q.currentSubmitted = false; q.retryCount = (q.retryCount || 0) + 1; q.updatedAt = Date.now(); state.quiz[id] = q;
    state.answers[page] ||= {}; state.answers[page][id] = clone(empty);
    state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(db));
  }
  function saveSubjective(ctx, c, value) {
    const db = load(); const state = stateFor(db, ctx); const page = pageId(ctx, c); const id = cid(c);
    state.answers[page] ||= {}; state.answers[page][id] = clone(value);
    state.subjective[id] = { value: clone(value), componentName: c.componentName, pageId: page, updatedAt: Date.now() };
    state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(db));
  }
  function resetSubjective(ctx, c, empty) {
    const db = load(); const state = stateFor(db, ctx); const page = pageId(ctx, c); const id = cid(c);
    state.answers[page] ||= {}; state.answers[page][id] = clone(empty); delete state.subjective[id];
    state.updatedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(db));
  }
  function recordVideoResult(ctx, c, ok, value) { return saveResult(ctx, c, value ?? [], !!ok); }

  function analysis(attrs) { return attrs.analysis || attrs.analysisTool?.text || ''; }
  function stemHTML(attrs) {
    const stem = attrs.stem;
    return attrs.stemText || attrs.title || (typeof stem === 'string' ? stem : stem?.text) || '';
  }
  function appendMedia(box, attrs, U) {
    const audio = attrs.audioSource?.url || attrs.audio?.url || attrs.audio?.src;
    const image = attrs.imageSource?.url || attrs.imageSource;
    if (audio) box.appendChild(U.audioEl(audio, false));
    if (image && typeof image === 'string') box.appendChild(U.imgEl(image));
  }
  function referenceDetails(parent, html, label = '参考答案与解析') {
    if (!html || !String(html).trim()) return;
    const details = make('details', 'ci-reference'); const summary = make('summary', '', label); details.appendChild(summary);
    const body = make('div', 'rt'); body.innerHTML = String(html); details.appendChild(body); parent.appendChild(details);
  }

  function objective(c, ctx, U, empty, build) {
    const attrs = c.attrs || {}; const saved = snapshot(ctx, c);
    let value = saved.answer === undefined ? clone(empty) : clone(saved.answer);
    let submitted = saved.quiz?.currentSubmitted === true || saved.subjective !== undefined;
    const box = make('section', 'ci-card ci-objective'); box.dataset.componentId = cid(c); box.dataset.componentName = c.componentName;
    const heading = stemHTML(attrs);
    if (heading) { const h = make('div', 'rt ci-stem'); h.innerHTML = heading; box.appendChild(h); }
    appendMedia(box, attrs, U);
    const body = make('div', 'ci-body'); const actions = make('div', 'ci-actions'); const feedback = make('div', 'ci-feedback');
    box.append(body, actions, feedback);
    const submit = make('button', 'btn ci-submit', '提交答案'); submit.type = 'button';
    const retry = make('button', 'btn ghost ci-retry', '再做一次'); retry.type = 'button';
    actions.append(submit, retry);
    const api = {
      get value() { return value; },
      get submitted() { return submitted; },
      setValue(next, persist = true) { value = clone(next); if (persist) saveAnswer(ctx, c, value); },
      isEmpty() { return Array.isArray(value) ? value.every(v => v === '' || v == null || (Array.isArray(v) && !v.length)) : value == null || value === ''; },
      grade: () => ({ ok: false }),
      unscored: false,
      applyGrade: () => {},
      lock() { body.querySelectorAll('input,select,button,textarea').forEach(x => { x.disabled = true; }); }
    };
    build(body, api);
    function showResult(outcome) {
      api.applyGrade(outcome); api.lock(); submit.hidden = true; retry.hidden = false;
      feedback.innerHTML = '';
      if (api.unscored) {
        feedback.appendChild(make('div', 'verdict ok', '✓ 选择已保存（本题不计对错）'));
      } else {
        const q = snapshot(ctx, c).quiz;
        feedback.appendChild(make('div', `verdict ${outcome.ok ? 'ok' : 'bad'}`, outcome.ok ? '✓ 回答正确' : '✗ 回答错误'));
        if (q) feedback.appendChild(make('div', 'ci-attempt', `第 ${q.attempts} 次作答 · 累计对 ${q.ok || 0} / 错 ${q.bad || 0}`));
        if (!outcome.ok && outcome.correctText) feedback.appendChild(make('div', 'ci-key', `正确答案：${outcome.correctText}`));
      }
      const ana = analysis(attrs);
      if (ana) { const a = make('div', 'rt ana ci-analysis'); a.innerHTML = ana; feedback.appendChild(a); }
    }
    submit.onclick = () => {
      if (api.isEmpty()) { feedback.innerHTML = '<div class="ci-warning">请先完成作答，再提交。</div>'; return; }
      const outcome = api.grade();
      if (api.unscored) saveSubjective(ctx, c, value); else saveResult(ctx, c, value, outcome.ok);
      submitted = true; showResult(outcome);
    };
    retry.onclick = () => {
      if (api.unscored) resetSubjective(ctx, c, empty); else retryResult(ctx, c, empty);
      const fresh = render(c, ctx, U); box.replaceWith(fresh); fresh.querySelector('input,select,button,textarea')?.focus();
    };
    if (api.unscored) { submit.textContent = '保存选择'; retry.textContent = '重新选择'; }
    retry.hidden = !submitted; submit.hidden = submitted;
    if (submitted) showResult(api.grade());
    return box;
  }

  function renderChoice(c, ctx, U) {
    const attrs = c.attrs || {}; const options = attrs.options || [];
    const correctCount = options.filter(o => o.correct).length;
    const multi = c.componentName === 'newConceptMultipleChoice' || correctCount > 1 || (c.componentName === 'markWord' && correctCount === 0);
    return objective(c, ctx, U, [], (body, api) => {
      const list = make('div', 'opts2 ci-choice-list');
      options.forEach((option, index) => {
        const row = make('button', 'opt2 ci-choice'); row.type = 'button'; row.dataset.optionIndex = index;
        row.appendChild(make('span', 'k', String.fromCharCode(65 + index)));
        row.appendChild(make('span', 'v', option.text || `选项 ${index + 1}`));
        if (api.value.includes(index)) row.classList.add('sel');
        row.onclick = () => {
          if (api.submitted) return;
          let next = [...api.value];
          if (multi) next = next.includes(index) ? next.filter(x => x !== index) : [...next, index];
          else next = [index];
          api.setValue(next);
          list.querySelectorAll('.ci-choice').forEach((x, i) => x.classList.toggle('sel', next.includes(i)));
        };
        list.appendChild(row);
      });
      body.appendChild(list);
      if (multi) body.appendChild(make('div', 'hint', '本题为多选，选完后点击“提交答案”。'));
      const correct = options.map((o, i) => o.correct ? i : -1).filter(i => i >= 0).sort((a, b) => a - b);
      api.unscored = correct.length === 0 && attrs.answerSwitch === false;
      api.isEmpty = () => !api.value.length;
      api.grade = () => {
        const picked = [...api.value].sort((a, b) => a - b);
        return { ok: picked.length === correct.length && picked.every((x, i) => x === correct[i]), correctText: correct.map(i => options[i].text).join('；') };
      };
      api.applyGrade = () => {
        list.querySelectorAll('.ci-choice').forEach((row, i) => {
          row.classList.toggle('right', correct.includes(i));
          row.classList.toggle('wrong', api.value.includes(i) && !correct.includes(i));
        });
      };
    });
  }

  function renderSpell(c, ctx, U) {
    const attrs = c.attrs || {};
    (attrs.noticeTool || []).forEach(() => {});
    return objective(c, ctx, U, '', (body, api) => {
      (attrs.noticeTool || []).forEach(n => { if (n.text) { const hint = make('div', 'rt ci-notice'); hint.innerHTML = n.text; body.appendChild(hint); } });
      if (attrs.wordAudio?.url) body.appendChild(U.audioEl(attrs.wordAudio.url, false));
      const input = make('input', 'qz-input ci-spell-input'); input.placeholder = '输入你听到的单词'; input.autocomplete = 'off'; input.spellcheck = false; input.value = api.value;
      input.oninput = () => api.setValue(input.value); body.appendChild(input);
      const accepted = (Array.isArray(attrs.rightAnswers) ? attrs.rightAnswers : String(attrs.rightAnswers || '').split(/[|；;]/)).map(norm).filter(Boolean);
      api.isEmpty = () => !norm(api.value);
      api.grade = () => ({ ok: accepted.includes(norm(api.value)), correctText: Array.isArray(attrs.rightAnswers) ? attrs.rightAnswers.join(' / ') : String(attrs.rightAnswers || '') });
      api.applyGrade = outcome => { input.classList.toggle('ok', outcome.ok); input.classList.toggle('bad', !outcome.ok); };
    });
  }

  function expectedByBlank(options, count) {
    const result = Array.from({ length: count }, () => []);
    const zeroBased = options.some(o => Array.isArray(o.blankIndex) && o.blankIndex.includes(0));
    options.forEach(o => {
      let indexes = Array.isArray(o.blankIndex) ? o.blankIndex : [o.blankIndex];
      indexes = indexes.map(Number).filter(Number.isFinite).map(i => Array.isArray(o.blankIndex) && zeroBased ? i : i - 1);
      indexes.forEach(i => { if (i >= 0 && i < count) result[i].push(o.text || ''); });
    });
    return result;
  }

  function renderBlanks(c, ctx, U) {
    const attrs = c.attrs || {};
    const provisional = document.createElement('div'); provisional.innerHTML = attrs.content || '';
    const count = provisional.querySelectorAll('[data-w-e-type="spell"]').length || (String(attrs.content || '').match(/\{\{\s*blank\s*\}\}/gi) || []).length;
    const useSelect = c.componentName === 'dragPaired' || c.componentName === 'subTitle';
    return objective(c, ctx, U, Array(count).fill(''), (body, api) => {
      const content = make('div', 'rt ci-blank-content'); content.innerHTML = attrs.content || '';
      const expected = expectedByBlank(attrs.options || [], count);
      const setBlank = (index, next) => { const values = Array.from({ length: count }, (_, i) => api.value[i] || ''); values[index] = next; api.setValue(values); };
      const field = index => {
        let input;
        if (useSelect) {
          input = make('select', 'reading-select ci-blank');
          const empty = make('option', '', '请选择'); empty.value = ''; input.appendChild(empty);
          (attrs.options || []).forEach(o => { const option = make('option', '', o.text || ''); option.value = o.text || ''; input.appendChild(option); });
        } else {
          input = make('input', 'qz-input ci-blank'); input.placeholder = `第 ${index + 1} 空`; input.autocomplete = 'off';
          input.onfocus = () => { content.querySelectorAll('.ci-blank').forEach(x => x.classList.remove('active')); input.classList.add('active'); };
        }
        input.dataset.blankIndex = index; input.value = api.value[index] || '';
        input.oninput = () => setBlank(index, input.value); input.onchange = () => setBlank(index, input.value);
        return input;
      };
      let index = 0;
      content.querySelectorAll('[data-w-e-type="spell"]').forEach(span => span.replaceWith(field(index++)));
      if (!index) {
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT); const nodes = [];
        while (walker.nextNode()) if (/\{\{\s*blank\s*\}\}/i.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
        nodes.forEach(node => {
          const frag = document.createDocumentFragment(); const parts = node.nodeValue.split(/\{\{\s*blank\s*\}\}/gi);
          parts.forEach((part, i) => { if (part) frag.appendChild(document.createTextNode(part)); if (i < parts.length - 1) frag.appendChild(field(index++)); });
          node.replaceWith(frag);
        });
      }
      body.appendChild(content);
      if (!useSelect && (attrs.options || []).length) {
        const bank = make('div', 'bank ci-word-bank');
        (attrs.options || []).forEach(o => {
          const chip = make('button', 'chip2', o.text || ''); chip.type = 'button';
          chip.onclick = () => {
            if (api.submitted) return;
            const active = content.querySelector('.ci-blank.active');
            const target = active || [...content.querySelectorAll('.ci-blank')].find(x => !x.value.trim());
            if (!target) return;
            target.value = o.text || ''; setBlank(Number(target.dataset.blankIndex), target.value); target.focus();
          };
          bank.appendChild(chip);
        });
        body.appendChild(bank);
        body.appendChild(make('div', 'hint', '可直接输入，也可以先点空位再点下方词语。'));
      }
      if (attrs.translate) body.appendChild(make('div', 'cn ci-translation', attrs.translate));
      api.isEmpty = () => api.value.some(v => !norm(v));
      api.grade = () => {
        const perBlank = expected.map((answers, i) => answers.length > 0 && answers.some(a => norm(a) === norm(api.value[i])));
        const right = expected.map((answers, i) => `${i + 1}. ${[...new Set(answers)].join(' / ') || '—'}`).join('；');
        return { ok: perBlank.every(Boolean), perBlank, correctText: right };
      };
      api.applyGrade = outcome => {
        content.querySelectorAll('.ci-blank').forEach((input, i) => {
          const ok = outcome.perBlank?.[i]; input.classList.toggle('ok', !!ok); input.classList.toggle('right', !!ok);
          input.classList.toggle('bad', !ok); input.classList.toggle('wrong', !ok);
          input.title = ok ? '回答正确' : `参考答案：${[...new Set(expected[i])].join(' / ')}`;
        });
      };
    });
  }

  function renderTablePaired(c, ctx, U) {
    const attrs = c.attrs || {}; const blanks = attrs.blanks || [];
    return objective(c, ctx, U, Array(blanks.length).fill(''), (body, api) => {
      const expected = expectedByBlank(attrs.options || [], blanks.length);
      const rows = make('div', 'ci-table-pairs');
      blanks.forEach((blank, i) => {
        const row = make('label', 'ci-table-row'); row.appendChild(make('span', '', blank.text || `第 ${i + 1} 空`));
        const select = make('select', 'reading-select ci-table-select'); select.dataset.blankIndex = i;
        const placeholder = make('option', '', '请选择'); placeholder.value = ''; select.appendChild(placeholder);
        (attrs.options || []).forEach(o => { const option = make('option', '', o.text || ''); option.value = o.text || ''; select.appendChild(option); });
        select.value = api.value[i] || '';
        select.onchange = () => { const next = [...api.value]; next[i] = select.value; api.setValue(next); };
        row.appendChild(select); rows.appendChild(row);
      });
      body.appendChild(rows);
      api.isEmpty = () => api.value.some(v => !norm(v));
      api.grade = () => {
        const perBlank = expected.map((answers, i) => answers.some(a => norm(a) === norm(api.value[i])));
        return { ok: perBlank.every(Boolean), perBlank, correctText: expected.map((a, i) => `${i + 1}. ${a.join(' / ')}`).join('；') };
      };
      api.applyGrade = outcome => rows.querySelectorAll('select').forEach((s, i) => { s.classList.toggle('correct', outcome.perBlank[i]); s.classList.toggle('wrong', !outcome.perBlank[i]); });
    });
  }

  function renderPaired(c, ctx, U) {
    const attrs = c.attrs || {};
    const left = (attrs.left || []).map(x => typeof x === 'string' ? { text: x } : x);
    const right = (attrs.right || []).map(x => typeof x === 'string' ? { text: x } : x);
    return objective(c, ctx, U, Array(left.length).fill(''), (body, api) => {
      const expected = left.map((_, i) => {
        const byMatch = right.find(r => Number(r.matchIndex) === i);
        const index = Array.isArray(attrs.match) ? Number(attrs.match[i]) : i;
        return (byMatch || right[index] || {}).text || '';
      });
      const list = make('div', 'ci-pair-list');
      left.forEach((item, i) => {
        const row = make('label', 'ci-pair-row'); row.appendChild(make('strong', '', item.text || `项目 ${i + 1}`));
        const select = make('select', 'reading-select');
        const placeholder = make('option', '', '选择匹配项'); placeholder.value = ''; select.appendChild(placeholder);
        right.forEach(r => { const option = make('option', '', r.text || ''); option.value = r.text || ''; select.appendChild(option); });
        select.value = api.value[i] || '';
        select.onchange = () => { const next = [...api.value]; next[i] = select.value; api.setValue(next); };
        row.appendChild(select); list.appendChild(row);
      });
      body.appendChild(list);
      api.isEmpty = () => api.value.some(v => !norm(v));
      api.grade = () => ({ ok: expected.every((answer, i) => norm(answer) === norm(api.value[i])), perBlank: expected.map((answer, i) => norm(answer) === norm(api.value[i])), correctText: expected.map((answer, i) => `${left[i].text} → ${answer}`).join('；') });
      api.applyGrade = outcome => list.querySelectorAll('select').forEach((s, i) => { s.classList.toggle('correct', outcome.perBlank[i]); s.classList.toggle('wrong', !outcome.perBlank[i]); });
    });
  }

  function renderLongHard(c, ctx, U) {
    const attrs = c.attrs || {}; const tokens = String(attrs.content || '').split(/(\s+)/).filter(x => x.trim());
    const correct = tokens.map((t, i) => /\{\{.*?\}\}/.test(t) ? i : -1).filter(i => i >= 0);
    return objective(c, ctx, U, [], (body, api) => {
      const sentence = make('div', 'ci-segment-sentence');
      tokens.forEach((token, i) => {
        const clean = token.replace(/\{\{|\}\}|\[\[|\]\]/g, '');
        const word = make('button', 'ci-word', clean); word.type = 'button'; word.dataset.tokenIndex = i;
        if (api.value.includes(i)) word.classList.add('sel');
        word.onclick = () => {
          const next = api.value.includes(i) ? api.value.filter(x => x !== i) : [...api.value, i]; api.setValue(next); word.classList.toggle('sel', next.includes(i));
        };
        sentence.appendChild(word); sentence.appendChild(document.createTextNode(' '));
      });
      body.appendChild(sentence);
      (attrs.noticeTool || []).slice(0, 1).forEach(n => referenceDetails(body, n.text, '切分提示'));
      api.isEmpty = () => !api.value.length;
      api.grade = () => ({ ok: api.value.length === correct.length && api.value.every(i => correct.includes(i)), correctText: correct.map(i => tokens[i].replace(/\{\{|\}\}/g, '')).join('、') });
      api.applyGrade = () => sentence.querySelectorAll('.ci-word').forEach((w, i) => { w.classList.toggle('right', correct.includes(i)); w.classList.toggle('wrong', api.value.includes(i) && !correct.includes(i)); });
    });
  }

  function wordCount(value) { const english = String(value || '').match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []; const chinese = String(value || '').replace(/[A-Za-z0-9\s.,，。！？!?；;：:'"“”‘’()（）-]/g, '').length; return english.length + chinese; }
  function subjectiveShell(c, ctx, U) {
    const attrs = c.attrs || {}; const saved = snapshot(ctx, c);
    const box = make('section', 'ci-card ci-subjective'); box.dataset.componentId = cid(c); box.dataset.componentName = c.componentName;
    const heading = stemHTML(attrs); if (heading) { const h = make('div', 'rt ci-stem'); h.innerHTML = heading; box.appendChild(h); }
    const status = make('div', 'ci-save-status', saved.subjective ? '已恢复本机草稿' : '输入内容会自动保存在本机');
    const save = value => { saveSubjective(ctx, c, value); status.textContent = `已自动保存 · ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`; };
    return { box, attrs, saved, status, save, U };
  }

  function renderProblems(c, ctx, U) {
    const shell = subjectiveShell(c, ctx, U); const { box, attrs, saved, status, save } = shell;
    const problems = attrs.problems || []; let value = saved.answer && typeof saved.answer === 'object' && !Array.isArray(saved.answer) ? clone(saved.answer) : {};
    problems.forEach((p, i) => {
      const key = String(p.topicId ?? i); const row = make('div', 'prob ci-problem');
      if (p.problemText) row.appendChild(make('div', 'pq', p.problemText));
      if (p.problem) row.appendChild(make('div', 'pa', p.problem));
      const area = make('textarea', 'ci-textarea ci-problem-input'); area.dataset.problemIndex = i; area.placeholder = p.placeholderText || '写下你的思路…'; area.value = value[key] || '';
      area.oninput = () => { value[key] = area.value; save(value); };
      row.appendChild(area); box.appendChild(row);
    });
    box.appendChild(status);
    (attrs.noticeTool || []).forEach(n => referenceDetails(box, n.text, '参考思路（展开查看）'));
    if (attrs.tips) box.appendChild(make('div', 'hint', attrs.tips));
    return box;
  }

  function renderParagraph(c, ctx, U) {
    const shell = subjectiveShell(c, ctx, U); const { box, attrs, saved, status, save } = shell;
    const area = make('textarea', 'writing-editor ci-writing'); area.placeholder = '在这里输入作文，草稿会自动保存。'; area.value = typeof saved.answer === 'string' ? saved.answer : '';
    const count = make('div', 'writing-count');
    const update = () => { count.textContent = `${wordCount(area.value)} 词 / 字`; };
    area.oninput = () => { save(area.value); update(); }; update();
    box.append(area, count, status, make('div', 'writing-note', '本地版保存作文与修改记录，不提供虚构的 AI 分数。'));
    referenceDetails(box, analysis(attrs), '题目解析');
    return box;
  }

  function renderSentenceTraining(c, ctx, U) {
    const shell = subjectiveShell(c, ctx, U); const { box, attrs, saved, status, save } = shell;
    if (attrs.translate) box.appendChild(make('div', 'ci-translate-prompt', attrs.translate));
    if (attrs.phraseOrsentenceList?.length) {
      const bank = make('div', 'bank');
      attrs.phraseOrsentenceList.forEach(p => { const chip = make('span', 'chip2', `${p.text} · ${p.translate}`); bank.appendChild(chip); }); box.appendChild(bank);
    }
    const area = make('textarea', 'ci-textarea ci-translation-input'); area.placeholder = '输入你的英文翻译…'; area.value = typeof saved.answer === 'string' ? saved.answer : '';
    area.oninput = () => save(area.value); box.append(area, status);
    (attrs.noticeTool || []).forEach((n, i) => referenceDetails(box, n.text, i === attrs.noticeTool.length - 1 ? '参考译文' : `表达提示 ${i + 1}`));
    return box;
  }

  function renderAudioDialogue(c, ctx, U) {
    const a = c.attrs || {}; const box = make('div', 'bubble ci-audio-dialogue');
    if (a.avatar) box.appendChild(U.imgEl(a.avatar, 'avatar'));
    if (a.nickname) box.appendChild(make('span', 'who', a.nickname));
    if (a.audio?.src || a.audio?.url) box.appendChild(U.audioEl(a.audio.src || a.audio.url, false));
    return box;
  }
  function renderImageList(c, ctx, U) {
    const box = make('div', 'ci-image-list'); (c.attrs?.imageList || []).forEach(image => { if (image.url) box.appendChild(U.imgEl(image.url)); }); return box;
  }
  function renderPrompt(c) { const box = make('div', 'bubble ci-topic'); box.appendChild(make('div', 'who', '口语话题')); box.appendChild(make('div', 'rt', c.attrs?.title || '')); return box; }
  function renderRichAudio(c, ctx, U) {
    const a = c.attrs || {}; const box = make('div', 'bubble rt-wrap'); const rich = U.rtHTML(a.richText || ''); box.appendChild(rich);
    if (a.audio?.url) box.appendChild(U.audioEl(a.audio.url, false)); return box;
  }
  function renderModelEssay(c, ctx, U) {
    const a = c.attrs || {}; const box = make('section', 'ci-card model-essay');
    if (a.stem) { const h = U.rtHTML(a.stem); box.appendChild(h); }
    const meta = make('div', 'ci-essay-meta', `参考分数 ${a.grade || '—'} · ${a.wordNumber || '—'} 词`); box.appendChild(meta);
    const essay = U.rtHTML(a.modelEssay || ''); essay.classList.add('ci-model-text'); box.appendChild(essay);
    const toggle = make('button', 'btn ghost ci-translation-toggle', '隐藏中文译文'); toggle.type = 'button';
    toggle.onclick = () => { const hidden = essay.classList.toggle('hide-translation'); toggle.textContent = hidden ? '显示中文译文' : '隐藏中文译文'; };
    box.appendChild(toggle); return box;
  }
  function renderCountdown(c) {
    const total = Math.max(1, Number(c.attrs?.time) || 60); let left = total; let timer = null;
    const box = make('div', 'ci-countdown'); const display = make('strong', '', `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    const start = make('button', 'btn', '开始计时'); const reset = make('button', 'btn ghost', '重置');
    const stop = () => { if (timer) clearInterval(timer); timer = null; start.textContent = left === total ? '开始计时' : '继续'; };
    start.onclick = () => {
      if (timer) return stop();
      start.textContent = '暂停';
      timer = setInterval(() => {
        if (!box.isConnected) return stop();
        left = Math.max(0, left - 1); display.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (!left) { stop(); start.textContent = '时间到'; display.classList.add('bad'); }
      }, 1000);
    };
    reset.onclick = () => { stop(); left = total; display.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; display.classList.remove('bad'); start.textContent = '开始计时'; };
    box.append(display, start, reset); return box;
  }
  function renderAudioSet(c, ctx, U) {
    const a = c.attrs || {}; const box = make('section', 'ci-card ci-audio-set');
    box.appendChild(make('h3', '', a.audioName || '听力原文'));
    if (a.audioUrl) box.appendChild(U.audioEl(a.audioUrl, false));
    const audio = box.querySelector('audio');
    const details = make('details', 'ci-transcript'); details.appendChild(make('summary', '', `原文与译文（${(a.breakpoints || []).length} 段，点击可跳转）`));
    (a.breakpoints || []).forEach(bp => {
      const row = make('button', 'transcript-line'); row.type = 'button';
      row.appendChild(make('span', 'transcript-en', text(bp.text))); row.appendChild(make('span', 'transcript-cn', text(bp.textEng)));
      row.onclick = () => { if (audio && Number.isFinite(bp.breakPoint)) { audio.currentTime = bp.breakPoint; audio.play().catch(() => {}); } };
      details.appendChild(row);
    });
    box.appendChild(details); return box;
  }

  function render(c, ctx, U) {
    const name = c.componentName;
    if (/Choice/i.test(name) || name === 'markWord') return renderChoice(c, ctx, U);
    if (name === 'spellWord') return renderSpell(c, ctx, U);
    if (['sentenceDialogue', 'sentenceNotDialogue', 'ieltsSentenceSpell', 'dragPaired', 'subTitle'].includes(name)) return renderBlanks(c, ctx, U);
    if (name === 'tablePaired') return renderTablePaired(c, ctx, U);
    if (name === 'paired') return renderPaired(c, ctx, U);
    if (name === 'longHard') return renderLongHard(c, ctx, U);
    if (name === 'partOneStoryProblem' || name === 'storyProblem') return renderProblems(c, ctx, U);
    if (name === 'ieltsParagraph') return renderParagraph(c, ctx, U);
    if (name === 'sentenceTraining') return renderSentenceTraining(c, ctx, U);
    if (name === 'audioDialogue') return renderAudioDialogue(c, ctx, U);
    if (name === 'imageList') return renderImageList(c, ctx, U);
    if (name === 'promptEntryCom') return renderPrompt(c);
    if (name === 'richTextAudio') return renderRichAudio(c, ctx, U);
    if (name === 'modelEssay') return renderModelEssay(c, ctx, U);
    if (name === 'countDown') return renderCountdown(c);
    if (name === 'audioSetDoubleTitle') return renderAudioSet(c, ctx, U);
    return make('span', 'ci-metadata');
  }
  function canRender(c) { const name = c.componentName || ''; return OBJECTIVE.has(name) || SUBJECTIVE.has(name) || DISPLAY.has(name) || /Choice/i.test(name); }
  function isRequired(c) { return OBJECTIVE.has(c?.componentName || '') || /Choice/i.test(c?.componentName || ''); }
  function isComplete(ctx, c) {
    const saved = snapshot(ctx, c);
    return saved.quiz?.currentSubmitted === true || saved.subjective !== undefined;
  }
  window.CourseInteractions = { canRender, render, recordVideoResult, snapshot, isRequired, isComplete };
})();

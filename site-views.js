(() => {
  const DAY = 86400000;
  const store = () => window.StudyStore?.reload() || { lessons: {}, history: [] };
  const pad = n => String(n).padStart(2, '0');
  const dayKey = value => { const d = new Date(value); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const fromDay = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
  const minutes = seconds => Math.max(0, Math.round((seconds || 0) / 60));
  const fmtDate = value => { const d = new Date(value); return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const lessonKey = (sku, id) => `${sku}:${id}`;
  const lessonState = (db, sku, id) => db.lessons[lessonKey(String(sku), String(id))];
  const examTagNames = {
    0: { 1: '填空', 2: '填词-原词', 3: '填词-选项', 4: '单选', 5: '判断', 6: '多选', 7: '匹配', 8: '名词配对', 9: '句子配对', 10: '小标题', 11: '地图', 12: '段落配对' },
    1: { 1: '填空', 2: '填词-原词', 3: '填词-选项', 4: '单选', 5: '判断', 6: '多选', 7: '匹配', 8: '名词配对', 9: '句子配对', 10: '小标题', 11: '地图', 12: '段落配对' },
    3: { 1: '填空', 2: '填词-原词', 4: '单选', 6: '多选', 7: '匹配', 8: '名词配对', 11: '地图' }
  };
  const examFilterOrder = ['填词-原词', '填词-选项', '填空', '单选', '判断', '多选', '名词配对', '句子配对', '匹配', '小标题', '地图', '段落配对'];
  const subjectOrder = [1, 3, 4, 0, 2];
  const examOrder = [3, 0, 4, 2, 1];

  function make(ctx, tag, cls, text) { return ctx.mk(tag, cls, text); }
  function button(ctx, cls, text, fn, label) {
    const b = make(ctx, 'button', cls, text);
    b.type = 'button'; b.onclick = fn;
    if (label) b.setAttribute('aria-label', label);
    return b;
  }
  function clear(ctx, nav) {
    ctx.app.innerHTML = '';
    if (window.SiteViews) ctx.markNav(nav);
    document.title = `${({ today: '今日学习', outline: '课程大纲', exams: '剑雅真题', records: '学习记录' })[nav]} · 雅思学习`;
  }
  function download(name, value) {
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function learningDays(db) {
    const days = new Set(db.history.map(x => dayKey(x.at)));
    Object.values(db.lessons).forEach(x => { if (x.updatedAt) days.add(dayKey(x.updatedAt)); });
    try {
      const corpus = JSON.parse(localStorage.getItem('bcz.corpus.v1') || '{}');
      (corpus.sessions || []).forEach(x => { if (x.finishedAt) days.add(dayKey(x.finishedAt)); });
      if (corpus.active?.startedAt) days.add(dayKey(corpus.active.startedAt));
    } catch { }
    return days;
  }
  function streak(days) {
    let cursor = new Date(); cursor.setHours(12, 0, 0, 0);
    if (!days.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - DAY);
    let count = 0;
    while (days.has(dayKey(cursor))) { count++; cursor = new Date(cursor.getTime() - DAY); }
    return count;
  }
  function recentCfg() {
    const st = (window.IELTS_SETTINGS && window.IELTS_SETTINGS.read()) || {};
    return {
      minSec: Math.max(0, Number(st.recentMin == null ? 1 : st.recentMin)) * 60,
      sort: st.recentSort === 'time' ? 'time' : 'recent',
      count: Math.min(10, Math.max(1, Number(st.recentCount) || 4))
    };
  }
  function recentItems(db, opts) {
    const all = opts && opts.all;
    const cfg = recentCfg();
    let arr = [...db.history];
    if (!all) arr = arr.filter(x => x.completed || (x.time || 0) >= cfg.minSec);
    arr.sort(cfg.sort === 'time'
      ? (a, b) => (b.time || 0) - (a.time || 0) || b.at - a.at
      : (a, b) => b.at - a.at);
    return arr;
  }

  function today(ctx) {
    clear(ctx, 'today');
    const db = store();
    const now = new Date();
    const currentMonth = ctx.VIEW.calendarMonth || `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
    const selected = ctx.VIEW.selectedDay || dayKey(now);
    const [year, month] = currentMonth.split('-').map(Number);
    const days = learningDays(db);
    const recent = recentItems(db);
    const completed = Object.values(db.lessons).filter(x => x.completed).length;
    const totalSeconds = Object.values(db.lessons).reduce((sum, x) => sum + (x.elapsed || 0), 0);
    const wrap = make(ctx, 'div', 'wrap original-wrap');
    const grid = make(ctx, 'div', 'today-original');
    const left = make(ctx, 'div', 'today-left');

    const calendar = make(ctx, 'section', 'home-card calendar-card');
    const calHead = make(ctx, 'div', 'calendar-head');
    const calTitle = make(ctx, 'div', 'cal-title-row');
    calTitle.appendChild(make(ctx, 'h2', '', `${year}年${month}月`));
    calHead.appendChild(calTitle);
    const setMonth = (y, m) => { ctx.VIEW.calendarMonth = `${y}-${pad(m)}`; today(ctx); };
    const calActions = make(ctx, 'div', 'calendar-actions');
    calActions.appendChild(button(ctx, 'cal-yr', '«', () => setMonth(year - 1, month), '上一年'));
    calActions.appendChild(button(ctx, '', '‹', () => setMonth(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1), '上个月'));
    calActions.appendChild(button(ctx, '', '›', () => setMonth(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1), '下个月'));
    calActions.appendChild(button(ctx, 'cal-yr', '»', () => setMonth(year + 1, month), '下一年'));
    calActions.appendChild(button(ctx, 'cal-back', '回今日', () => { ctx.VIEW.calendarMonth = null; ctx.VIEW.selectedDay = null; today(ctx); }, '回到今天'));
    calTitle.appendChild(calActions);
    const sub = make(ctx, 'p', 'cal-sub', `累计完成 ${completed} 节 · 学习 ${minutes(totalSeconds)} 分钟`);
    calHead.appendChild(sub);
    calendar.appendChild(calHead);
    const cal = make(ctx, 'div', 'home-calendar');
    ['一', '二', '三', '四', '五', '六', '日'].forEach(x => cal.appendChild(make(ctx, 'span', 'weekday', x)));
    const first = new Date(year, month - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(year, month, 0).getDate();
    const previousCount = new Date(year, month - 1, 0).getDate();
    for (let i = 0; i < 42; i++) {
      const number = i - offset + 1;
      const date = new Date(year, month - 1, number);
      const key = dayKey(date);
      const outside = number < 1 || number > count;
      const cls = ['calendar-day', outside ? 'outside' : '', key === dayKey(now) ? 'today' : '', key === selected ? 'selected' : '', days.has(key) ? 'learned' : ''].filter(Boolean).join(' ');
      const text = number < 1 ? previousCount + number : number > count ? number - count : number;
      cal.appendChild(button(ctx, cls, String(text), () => { ctx.VIEW.selectedDay = key; today(ctx); }, `${key}${days.has(key) ? '，有学习记录' : ''}`));
    }
    calendar.appendChild(cal);
    const legend = make(ctx, 'div', 'calendar-legend');
    legend.innerHTML = '<span><i class="legend-dot learned"></i>有学习记录</span><span><i class="legend-dot today"></i>今天</span><span>连续学习 ' + streak(days) + ' 天</span>';
    calendar.appendChild(legend);
    left.appendChild(calendar);

    const corpus = button(ctx, 'home-card corpus-card', '', () => ctx.navTo('#/corpus'));
    const corpusIcon = make(ctx, 'span', 'corpus-card-badge', 'IELTS');
    const corpusText = make(ctx, 'span', 'corpus-text');
    corpusText.appendChild(make(ctx, 'strong', '', '我的听力语料库'));
    const corpusProgress = make(ctx, 'span', '', '2,954 词 · 正在读取学习进度');
    corpusText.appendChild(corpusProgress);
    corpus.append(corpusIcon, corpusText, make(ctx, 'span', 'corpus-arrow', '›'));
    left.appendChild(corpus);
    window.CorpusUI?.todaySummary().then(s => { if (document.contains(corpusProgress)) corpusProgress.textContent = `已听写 ${s.learned.toLocaleString('zh-CN')}/${s.total.toLocaleString('zh-CN')} · 今日新学 ${s.todayNew}/100`; }).catch(() => { corpusProgress.textContent = '2,954 词 · 独立听写与复习'; });

    const recentCard = make(ctx, 'section', 'home-card recent-card');
    recentCard.appendChild(make(ctx, 'h2', '', '最近学习'));
    if (!recent.length) recentCard.appendChild(make(ctx, 'p', 'home-empty-small', '还没有学习记录，从右侧“开始学习”进入课程。'));
    recent.slice(0, recentCfg().count).forEach(item => {
      const state = lessonState(db, item.sku, item.id);
      const row = button(ctx, 'recent-row', '', () => ctx.navTo(`#/lesson/${item.sku}/${item.id}`));
      row.appendChild(make(ctx, 'i', 'recent-dot'));
      const text = make(ctx, 'span', 'recent-text');
      text.appendChild(make(ctx, 'strong', '', item.name));
      text.appendChild(make(ctx, 'span', '', `${fmtDate(item.at)} · ${state?.completed ? '已完成' : state ? '学习中' : '未开始'}`));
      row.append(text, make(ctx, 'span', 'recent-go', '继续'));
      recentCard.appendChild(row);
    });
    left.appendChild(recentCard);

    const right = make(ctx, 'section', 'today-main');
    right.appendChild(make(ctx, 'h1', '', dayKey(now) === selected ? '今天' : `${fromDay(selected).getMonth() + 1}月${fromDay(selected).getDate()}日`));
    const dayItems = recent.filter(x => dayKey(x.at) === selected);
    const dayCard = make(ctx, 'div', 'day-card');
    const empty = make(ctx, 'div', 'day-empty');
    empty.appendChild(make(ctx, 'div', 'coffee-illustration'));
    empty.appendChild(make(ctx, 'p', '', dayItems.length ? `这一天学习了 ${dayItems.length} 节课程` : '该日无课程安排，休息一下吧～'));
    dayCard.appendChild(empty);
    if (dayItems.length) {
      const sessions = make(ctx, 'div', 'day-sessions');
      dayItems.slice(0, 3).forEach(item => {
        const b = button(ctx, 'day-session', '', () => ctx.navTo(`#/lesson/${item.sku}/${item.id}`));
        b.appendChild(make(ctx, 'span', '', item.name));
        b.appendChild(make(ctx, 'strong', '', '继续学习 →'));
        sessions.appendChild(b);
      });
      dayCard.appendChild(sessions);
    }
    const QUOTES = [
      ['“Hew out of the mountain of despair a stone of hope.”', '从绝望之岭，劈出希望之石。', '— Martin Luther King, Jr.'],
      ['“Genius is one percent inspiration and ninety-nine percent perspiration.”', '天才是百分之一的灵感，加百分之九十九的汗水。', '— Thomas Edison'],
      ['“A journey of a thousand miles begins with a single step.”', '千里之行，始于足下。', '— Lao Tzu'],
      ['“Well done is better than well said.”', '说得好，不如做得好。', '— Benjamin Franklin']
    ];
    let qi = 0; try { qi = (Number(localStorage.getItem('ielts.quote')) || 0) % QUOTES.length; } catch (e) {}
    const quote = make(ctx, 'blockquote', 'daily-quote');
    const qp = make(ctx, 'p', '', QUOTES[qi][0]);
    const qs = make(ctx, 'span', '', QUOTES[qi][1]);
    const qc = make(ctx, 'cite', '', QUOTES[qi][2]);
    const qbtn = make(ctx, 'button', 'quote-next', '换一句');
    qbtn.type = 'button';
    qbtn.onclick = (e) => { e.stopPropagation(); qi = (qi + 1) % QUOTES.length; try { localStorage.setItem('ielts.quote', String(qi)); } catch (e) {} qp.textContent = QUOTES[qi][0]; qs.textContent = QUOTES[qi][1]; qc.textContent = QUOTES[qi][2]; };
    quote.append(qp, qs, qc, qbtn);
    dayCard.appendChild(quote);
    right.appendChild(dayCard);
    const start = button(ctx, 'btn primary-start', recent.length ? '继续上次学习' : '开始学习', () => {
      if (recent.length) ctx.navTo(`#/lesson/${recent[0].sku}/${recent[0].id}`);
      else ctx.navTo('#/outline/302/1');
    });
    right.appendChild(start);
    grid.append(left, right); wrap.appendChild(grid); ctx.app.appendChild(wrap);
  }

  function lessonRows(ctx, db, unit) {
    const list = make(ctx, 'div', 'unit-lessons');
    unit.lessons.forEach(lesson => {
      const state = lessonState(db, 302, lesson.id);
      const row = button(ctx, 'unit-lesson', '', () => ctx.navTo(`#/lesson/302/${lesson.id}`));
      row.dataset.lessonId = String(lesson.id);
      row.appendChild(make(ctx, 'i', `lesson-state ${state?.completed || lesson.done ? 'complete' : state ? 'started' : ''}`));
      row.appendChild(make(ctx, 'span', 'lesson-name', lesson.name));
      const status = state?.completed || lesson.done ? '已完成' : state ? '学习中' : '';
      const duration = lesson.dur ? `${lesson.dur} 分钟` : `${lesson.pages || 1} 页`;
      row.appendChild(make(ctx, 'span', 'lesson-meta', `${lesson.tag ? lesson.tag + ' · ' : ''}${duration}${status ? ' · ' + status : ''}`));
      row.appendChild(make(ctx, 'span', 'lesson-arrow', '›'));
      list.appendChild(row);
    });
    return list;
  }

  function bindUnitToggle(ctx, key, head, list, chevron, defaultOpen = false) {
    ctx.VIEW.openUnits ||= {};
    if (ctx.VIEW.openUnits[key] === undefined) ctx.VIEW.openUnits[key] = defaultOpen;
    const apply = () => {
      const open = !!ctx.VIEW.openUnits[key];
      list.hidden = !open;
      head.setAttribute('aria-expanded', String(open));
      chevron.textContent = open ? '⌃' : '⌄';
    };
    head.onclick = () => { ctx.VIEW.openUnits[key] = !ctx.VIEW.openUnits[key]; apply(); };
    apply();
  }

  function nextLesson(db, lessons) {
    return lessons.find(lesson => !(lessonState(db, 302, lesson.id)?.completed || lesson.done)) || lessons[0];
  }

  function outline(ctx) {
    clear(ctx, 'outline');
    const db = store();
    const subjects = ctx.DATA.course.subjects;
    if (!subjects[ctx.VIEW.subj]) ctx.VIEW.subj = 1;
    const ordered = subjectOrder.filter(i => subjects[i]);
    const tabs = make(ctx, 'nav', 'subject-tabs');
    ordered.forEach(index => {
      const b = button(ctx, index === ctx.VIEW.subj ? 'on' : '', subjects[index].name, () => {
        ctx.VIEW.subj = index;
        const category = ctx.VIEW.outlineCategories?.[index];
        ctx.navTo(`#/outline/302/${index}${category ? '/' + category : ''}`);
      });
      tabs.appendChild(b);
    });
    ctx.app.appendChild(tabs);

    const subj = ctx.DATA.outline?.subjects?.[ctx.VIEW.subj];
    if (!subj) {
      ctx.app.appendChild(make(ctx, 'p', 'records-empty', '课程大纲数据未加载，请刷新重试。'));
      return;
    }
    const categories = subj.categories;
    ctx.VIEW.outlineCategories ||= {};
    let category = categories.find(item => item.id === ctx.VIEW.outlineCategories[ctx.VIEW.subj]) || categories[0];
    ctx.VIEW.outlineCategories[ctx.VIEW.subj] = category.id;
    const selectCategory = id => {
      ctx.VIEW.outlineCategories[ctx.VIEW.subj] = id;
      ctx.navTo(`#/outline/302/${ctx.VIEW.subj}/${id}`);
    };
    const allLessons = categories.flatMap(c => c.stages.flatMap(s => s.units.flatMap(u => u.lessons)));
    const categoryLessons = category.stages.flatMap(s => s.units.flatMap(u => u.lessons));
    const done = categoryLessons.filter(l => lessonState(db, 302, l.id)?.completed || l.done).length;

    const wrap = make(ctx, 'div', 'wrap original-wrap outline-original');
    const rail = make(ctx, 'aside', 'outline-rail');
    categories.forEach(item => {
      const active = item.id === category.id;
      const categoryButton = button(ctx, `outline-rail-category ${active ? 'on' : ''}`, item.name, () => selectCategory(item.id));
      categoryButton.dataset.categoryId = String(item.id);
      rail.appendChild(categoryButton);
      item.stages.forEach((stage, index) => {
        const link = button(ctx, `outline-rail-link ${active ? 'current-category' : 'other-category'}`, stage.name, () => {
          if (!active) {
            ctx.VIEW.pendingOutlineStage = stage.id;
            selectCategory(item.id);
            return;
          }
          document.getElementById(`outline-stage-${stage.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          rail.querySelectorAll('.outline-rail-link').forEach(x => x.classList.remove('on'));
          link.classList.add('on');
        });
        link.dataset.stageId = String(stage.id);
        link.dataset.categoryId = String(item.id);
        if (active && index === 0) link.classList.add('on');
        rail.appendChild(link);
      });
    });

    const main = make(ctx, 'div', 'outline-content');
    const summary = make(ctx, 'section', 'outline-summary');
    const summaryText = make(ctx, 'div');
    summaryText.appendChild(make(ctx, 'h1', '', `${subj.name} · ${category.name}`));
    summaryText.appendChild(make(ctx, 'p', '', `${categoryLessons.length} 节课程 · ${category.stages.length} 个${category.kind === '1' ? '学习阶段' : '训练分类'} · 全科目共 ${allLessons.length} 节`));
    summary.appendChild(summaryText);
    summary.appendChild(make(ctx, 'strong', '', `本板块已完成 ${done}/${categoryLessons.length}`));
    main.appendChild(summary);

    category.stages.forEach((stage, stageIndex) => {
      const lessonCount = stage.units.reduce((sum, unit) => sum + unit.lessons.length, 0);
      if (category.kind === '1' || category.kind === '3') {
        const card = make(ctx, 'section', 'stage-card');
        card.id = `outline-stage-${stage.id}`;
        card.dataset.stageId = String(stage.id);
        const head = make(ctx, 'div', 'stage-head');
        const title = make(ctx, 'div', 'stage-title');
        title.appendChild(make(ctx, 'span', 'stage-badge', `第${stageIndex + 1}阶段`));
        title.appendChild(make(ctx, 'h2', '', stage.name));
        head.appendChild(title);
        head.appendChild(make(ctx, 'span', 'stage-count', `共 ${stage.units.length} 个单元 · ${lessonCount} 节`));
        card.appendChild(head);
        if (stage.description) card.appendChild(make(ctx, 'p', 'stage-description', stage.description));
        stage.units.forEach((unit, unitIndex) => {
          const unitCard = make(ctx, 'div', 'unit-card');
          unitCard.dataset.unitId = String(unit.id);
          const unitDone = unit.lessons.filter(l => lessonState(db, 302, l.id)?.completed || l.done).length;
          const unitHead = button(ctx, 'unit-head', '');
          const unitTitle = make(ctx, 'span', 'unit-title');
          unitTitle.appendChild(make(ctx, 'i', `unit-status ${unitDone === unit.lessons.length ? 'complete' : unitDone ? 'partial' : ''}`));
          const name = make(ctx, 'span');
          name.appendChild(make(ctx, 'strong', '', unit.name));
          name.appendChild(make(ctx, 'small', '', `${unitDone}/${unit.lessons.length} 节已完成${unit.lessons.some(l => l.isUnitTest) ? ' · 含单元测验' : ''}`));
          unitTitle.appendChild(name);
          const chevron = make(ctx, 'span', 'unit-chevron');
          unitHead.append(unitTitle, chevron);
          const list = lessonRows(ctx, db, unit);
          bindUnitToggle(ctx, `unit:${unit.id}`, unitHead, list, chevron, stageIndex === 0 && unitIndex === 0);
          unitCard.append(unitHead, list);
          card.appendChild(unitCard);
        });
        main.appendChild(card);
      } else {
        const section = make(ctx, 'section', 'training-stage');
        section.id = `outline-stage-${stage.id}`;
        section.dataset.stageId = String(stage.id);
        const heading = make(ctx, 'div', 'training-heading');
        heading.appendChild(make(ctx, 'h2', '', stage.name));
        heading.appendChild(make(ctx, 'span', '', `${stage.units.length} 个课包 · ${lessonCount} 节`));
        section.appendChild(heading);
        const grid = make(ctx, 'div', 'training-grid');
        stage.units.forEach(unit => {
          const unitDone = unit.lessons.filter(l => lessonState(db, 302, l.id)?.completed || l.done).length;
          const card = make(ctx, 'article', 'training-card');
          card.dataset.unitId = String(unit.id);
          const target = nextLesson(db, unit.lessons);
          const cover = button(ctx, 'training-cover', '', () => ctx.navTo(`#/lesson/302/${target.id}`), `学习${unit.name}`);
          const coverSrc = (window.BCZ_COVERS && window.BCZ_COVERS[unit.name]) || unit.image;
          if (coverSrc) {
            const img = make(ctx, 'img');
            img.src = coverSrc; img.alt = unit.name; img.loading = 'lazy';
            img.onerror = () => { img.remove(); cover.classList.add('no-image'); };
            cover.appendChild(img);
          } else cover.classList.add('no-image');
          cover.appendChild(make(ctx, 'strong', '', unit.name));
          card.appendChild(cover);
          const body = make(ctx, 'div', 'training-body');
          if (unit.description) body.appendChild(make(ctx, 'p', 'training-description', unit.description));
          body.appendChild(make(ctx, 'div', 'training-progress', `${unitDone}/${unit.lessons.length} 节已完成`));
          const actions = make(ctx, 'div', 'training-actions');
          actions.appendChild(button(ctx, 'training-start', unitDone ? '继续学习' : '开始学习', () => ctx.navTo(`#/lesson/302/${target.id}`)));
          const chevron = make(ctx, 'span', 'unit-chevron');
          const toggle = button(ctx, 'training-toggle', '课目 ');
          toggle.appendChild(chevron);
          const list = lessonRows(ctx, db, unit);
          bindUnitToggle(ctx, `unit:${unit.id}`, toggle, list, chevron, false);
          actions.appendChild(toggle);
          body.appendChild(actions);
          card.append(body, list);
          grid.appendChild(card);
        });
        section.appendChild(grid);
        main.appendChild(section);
      }
    });
    wrap.append(rail, main);
    ctx.app.appendChild(wrap);
    if (ctx.VIEW.pendingOutlineStage) {
      const stageId = ctx.VIEW.pendingOutlineStage;
      ctx.VIEW.pendingOutlineStage = null;
      requestAnimationFrame(() => {
        document.getElementById(`outline-stage-${stageId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        rail.querySelectorAll('.outline-rail-link').forEach(x => x.classList.toggle('on', Number(x.dataset.stageId) === Number(stageId)));
      });
    }
  }

  function partName(name) {
    return String(name || '').replace(/^页面\s*(\d)/i, 'Part $1').replace(/^Part\s*(\d)/i, 'Part $1').replace(/^Task\s*(\d)/i, 'Task $1').replace(/^P(\d)\b/i, 'Part $1');
  }
  function labels(subjectIndex, part) {
    const names = examTagNames[subjectIndex] || {};
    const values = [...new Set((part.tags || []).map(t => names[t]).filter(Boolean))];
    return values.length ? values.join(' ') : '';
  }
  function availableExamFilters(subjectIndex, subject) {
    const names = examTagNames[subjectIndex] || {};
    const present = new Set();
    subject.groups.forEach(group => group.lessons.forEach(lesson => (lesson.parts || []).forEach(part => {
      if (!/过度页|过渡页/.test(part.name)) (part.tags || []).forEach(tag => { if (names[tag]) present.add(names[tag]); });
    })));
    return ['全部', ...examFilterOrder.filter(name => present.has(name))];
  }

  function exams(ctx) {
    clear(ctx, 'exams');
    const db = store();
    const exam = ctx.DATA.exam;
    if (ctx.VIEW.examSubj === undefined || !exam.subjects[ctx.VIEW.examSubj]) ctx.VIEW.examSubj = 3;
    const subj = exam.subjects[ctx.VIEW.examSubj];
    const tagNames = examTagNames[ctx.VIEW.examSubj] || {};
    const filterOptions = availableExamFilters(ctx.VIEW.examSubj, subj);
    ctx.VIEW.examFilters ||= {};
    let filter = ctx.VIEW.examFilters[ctx.VIEW.examSubj] || '全部';
    if (!filterOptions.includes(filter)) filter = '全部';
    ctx.VIEW.examFilters[ctx.VIEW.examSubj] = filter;
    const banner = make(ctx, 'section', 'cambridge-banner');
    const bannerInner = make(ctx, 'div', 'cambridge-inner');
    // 建筑简图已移除（画不好，改纯排版）
    const title = make(ctx, 'div', 'cambridge-title');
    title.appendChild(make(ctx, 'h1', '', 'IELTS Cambridge'));
    // 横幅只保留英文标题（中文副标题出戏，已移除）
    bannerInner.appendChild(title); banner.appendChild(bannerInner); ctx.app.appendChild(banner);
    const wrap = make(ctx, 'div', 'wrap original-wrap exams-original');
    const rail = make(ctx, 'aside', 'exam-rail');
    rail.appendChild(make(ctx, 'div', 'exam-rail-title', '真题练习'));
    examOrder.filter(i => i !== 1 && exam.subjects[i]).forEach(index => {
      rail.appendChild(button(ctx, index === ctx.VIEW.examSubj ? 'on' : '', exam.subjects[index].name, () => { ctx.navTo(`#/exams/${index}`); }));
    });
    rail.appendChild(make(ctx, 'div', 'exam-mock-title', '全真模考'));
    if (exam.subjects[1]) rail.appendChild(button(ctx, 1 === ctx.VIEW.examSubj ? 'on mock-link' : 'mock-link', '进入模考', () => { ctx.navTo('#/exams/1'); }));
    const content = make(ctx, 'div', 'exam-content');
    if (![1, 2, 4].includes(Number(ctx.VIEW.examSubj))) {
      const filters = make(ctx, 'div', 'exam-filters');
      filters.appendChild(make(ctx, 'strong', '', '题型：'));
      filterOptions.forEach(name => filters.appendChild(button(ctx, name === filter ? 'on' : '', name, () => {
        ctx.VIEW.examFilters[ctx.VIEW.examSubj] = name;
        exams(ctx);
      })));
      content.appendChild(filters);
    }
    let visibleParts = 0;
    subj.groups.forEach(group => {
      const tests = [];
      group.lessons.forEach(lesson => {
        const parts = (lesson.parts || []).map((part, index) => ({ ...part, index })).filter(part => !/过度页|过渡页/.test(part.name));
        const matched = filter === '全部' ? parts : parts.filter(part => (part.tags || []).some(tag => tagNames[tag] === filter));
        if (matched.length) tests.push({ lesson, parts: matched });
      });
      if (!tests.length) return;
      const details = make(ctx, 'details', 'exam-book'); details.open = true;
      const summary = make(ctx, 'summary');
      summary.appendChild(make(ctx, 'span', 'book-radio'));
      summary.appendChild(make(ctx, 'strong', '', group.name));
      summary.appendChild(make(ctx, 'span', 'book-chevron', '⌃'));
      details.appendChild(summary);
      const cards = make(ctx, 'div', 'test-grid');
      tests.forEach(({ lesson, parts }) => {
        visibleParts += parts.length;
        const card = make(ctx, 'article', 'test-card');
        card.appendChild(make(ctx, 'h2', 'test-title', lesson.displayName || lesson.name));
        parts.forEach(part => {
          const state = lessonState(db, 115, lesson.id);
          const row = button(ctx, 'test-part', '', () => ctx.navTo(`#/lesson/115/${lesson.id}/${part.index}`));
          const text = make(ctx, 'span', 'part-text');
          const tagText = labels(ctx.VIEW.examSubj, part);
          text.appendChild(make(ctx, 'strong', '', `${partName(part.name)}${tagText ? ' ' + tagText : ''}`));
          text.appendChild(make(ctx, 'small', '', state?.completed ? '已完成' : state ? '学习中' : '未开始'));
          row.append(text, make(ctx, 'i', `part-state ${state?.completed ? 'complete' : state ? 'started' : ''}`));
          card.appendChild(row);
        });
        cards.appendChild(card);
      });
      details.appendChild(cards); content.appendChild(details);
    });
    if (!visibleParts) content.appendChild(make(ctx, 'div', 'exam-empty', `“${filter}”题型下暂无可显示的分篇。`));
    wrap.append(rail, content); ctx.app.appendChild(wrap);
  }

  function records(ctx) {
    clear(ctx, 'records');
    const db = store();
    const recent = recentItems(db, { all: true });
    const states = Object.values(db.lessons);
    const quizItems = states.flatMap(x => Object.values(x.quiz || {}));
    const attempts = quizItems.reduce((sum, q) => sum + (q.attempts || 0), 0);
    const correctAttempts = quizItems.reduce((sum, q) => sum + (q.ok || 0), 0);
    const wrongAttempts = quizItems.reduce((sum, q) => sum + (q.bad || 0), 0);
    const latest = quizItems.filter(q => typeof q.lastOk === 'boolean');
    const latestRate = latest.length ? Math.round(latest.filter(q => q.lastOk).length / latest.length * 100) + '%' : '—';
    const wrap = make(ctx, 'div', 'wrap original-wrap records-page');
    const head = make(ctx, 'div', 'records-head');
    const title = make(ctx, 'div');
    title.appendChild(make(ctx, 'h1', '', '学习记录'));
    title.appendChild(make(ctx, 'p', '', '答案、高光、笔记、课程页码与学习计时均保存在当前浏览器。'));
    head.appendChild(title);
    head.appendChild(button(ctx, 'btn', '导出学习记录', () => {
      let corpus = {}; try { corpus = JSON.parse(localStorage.getItem('bcz.corpus.v1') || '{}'); } catch { }
      download(`ielts-study-${dayKey(new Date())}.json`, { ...db, corpus });
    }));
    wrap.appendChild(head);
    const stats = make(ctx, 'div', 'record-stats');
    [['已学习课目', states.length], ['已完成', states.filter(x => x.completed).length], ['累计分钟', minutes(states.reduce((s, x) => s + (x.elapsed || 0), 0))], ['高光与笔记', states.reduce((s, x) => s + Object.values(x.highlights || {}).flat().length, 0)], ['题目作答次数', attempts], ['答对 / 答错', `${correctAttempts} / ${wrongAttempts}`], ['各题最近正确率', latestRate]].forEach(([name, value]) => {
      const card = make(ctx, 'div', 'record-stat'); card.appendChild(make(ctx, 'strong', '', String(value))); card.appendChild(make(ctx, 'span', '', name)); stats.appendChild(card);
    });
    wrap.appendChild(stats);
    const corpusRecord = make(ctx, 'section', 'corpus-record-summary');
    corpusRecord.appendChild(make(ctx, 'p', 'muted', '正在汇总听力语料库记录…'));
    wrap.appendChild(corpusRecord);
    window.CorpusUI?.recordStats().then(s => {
      corpusRecord.innerHTML = '';
      const head = make(ctx, 'div', 'corpus-record-head');
      const title = make(ctx, 'div'); title.appendChild(make(ctx, 'h2', '', '我的听力语料库'));
      title.appendChild(make(ctx, 'p', '', `本地已保存 ${s.imported.toLocaleString('zh-CN')} 个词条及发音，共 ${s.total.toLocaleString('zh-CN')} 词。`));
      head.appendChild(title); head.appendChild(button(ctx, 'btn ghost', '进入词库', () => ctx.navTo('#/corpus'))); corpusRecord.appendChild(head);
      const grid = make(ctx, 'div', 'record-stats corpus-record-stats');
      [['已听写', s.learned], ['已掌握（3 星）', s.mastered], ['完成训练轮次', s.sessions], ['本地作答正确率', s.attempts ? Math.round(s.correct / s.attempts * 100) + '%' : '—']].forEach(([name, value]) => {
        const card = make(ctx, 'div', 'record-stat'); card.appendChild(make(ctx, 'strong', '', String(value))); card.appendChild(make(ctx, 'span', '', name)); grid.appendChild(card);
      });
      corpusRecord.appendChild(grid);
    }).catch(() => { corpusRecord.textContent = '听力语料库数据暂时无法读取。'; });
    const list = make(ctx, 'section', 'records-list');
    const listHead = make(ctx, 'div', 'record-row record-header');
    ['课程', '最近学习', '用时', '状态', '操作'].forEach(x => listHead.appendChild(make(ctx, 'span', '', x)));
    list.appendChild(listHead);
    if (!recent.length) list.appendChild(make(ctx, 'div', 'records-empty', '暂无学习记录。进入课程大纲或剑雅真题开始学习。'));
    recent.forEach(item => {
      const state = lessonState(db, item.sku, item.id) || {};
      const row = make(ctx, 'div', 'record-row');
      row.appendChild(make(ctx, 'strong', '', item.name));
      row.appendChild(make(ctx, 'span', '', fmtDate(item.at)));
      row.appendChild(make(ctx, 'span', '', `${minutes(state.elapsed)} 分钟`));
      row.appendChild(make(ctx, 'span', state.completed ? 'status-complete' : 'status-learning', state.completed ? '已完成' : '学习中'));
      row.appendChild(button(ctx, 'record-open', '继续', () => ctx.navTo(`#/lesson/${item.sku}/${item.id}`)));
      list.appendChild(row);
    });
    wrap.appendChild(list); ctx.app.appendChild(wrap);
  }

  window.SiteViews = { today, outline, exams, records };
})();

  // ================= 新外壳：视图与路由 =================
  const $ = s => document.querySelector(s);
  const mk = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  let DATA = null;
  let VIEW = { name: 'today', subj: 0, sec: 0, sku: '302' };

  function navTo(hash) { location.hash = hash; }

  /* ---------- 顶栏 ---------- */
  function bindTop() {
    document.querySelectorAll('.topnav a').forEach(a => {
      a.onclick = () => navTo('#/' + a.dataset.view);
    });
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

    // 左：日历
    const calCard = mk('div', 'card');
    const head = mk('div', 'h-row');
    head.appendChild(mk('h3', null, '2026 年 12 月'));
    const hb = mk('div', 'muted', '连续学习 3 天');
    head.appendChild(hb);
    calCard.appendChild(head);
    const cal = mk('div', 'cal');
    ['日', '一', '二', '三', '四', '五', '六'].forEach(w => cal.appendChild(mk('div', 'w', w)));
    const first = new Date(2026, 11, 1).getDay();
    const days = 31;
    for (let i = 0; i < first; i++) cal.appendChild(mk('div', 'd mute'));
    for (let d = 1; d <= days; d++) {
      const cell = mk('div', 'd', String(d));
      if (d === 12) cell.classList.add('on');
      else if ([3, 5, 6, 8, 9, 10, 11].includes(d)) cell.classList.add('dot');
      cal.appendChild(cell);
    }
    calCard.appendChild(cal);
    grid.appendChild(calCard);

    // 左：最近学习
    const recent = mk('div', 'card');
    const rh = mk('div', 'h-row');
    rh.appendChild(mk('h3', null, '最近学习'));
    rh.appendChild(mk('span', 'muted', '继续上次'));
    recent.appendChild(rh);
    const list = mk('div', 'recent');
    const flat = [];
    DATA.course.subjects.forEach(sub => sub.sections.forEach(sec => sec.lessons.forEach(l => flat.push(l))));
    flat.slice(0, 5).forEach(l => {
      const r = mk('div', 'r');
      r.appendChild(mk('span', 'dot'));
      r.appendChild(mk('span', 't', l.name));
      r.appendChild(mk('span', 'muted', l.dur ? l.dur + ' 分钟' : ''));
      r.onclick = () => navTo(`#/lesson/302/${l.id}`);
      list.appendChild(r);
    });
    recent.appendChild(list);
    grid.appendChild(recent);

    // 右：今日任务
    const hero = mk('div', 'card task-hero');
    hero.appendChild(mk('div', 'big', '🎧'));
    hero.appendChild(mk('h2', null, '今天也要加油呀'));
    const pct = Math.round(s.done / s.total * 100);
    hero.appendChild(mk('div', 'muted', `${s.total} 节课目 · 已完成 ${s.done} 节 · 共 ${Math.round(s.minutes / 60)} 小时`));
    const barWrap = mk('div', 'bar');
    barWrap.style.cssText = 'width:320px;margin:14px 0 6px';
    const fill = mk('i');
    fill.style.width = pct + '%';
    barWrap.appendChild(fill);
    hero.appendChild(barWrap);
    const go = mk('button', 'btn', '开始今日学习');
    go.onclick = () => navTo('#/outline/302');
    hero.appendChild(go);
    grid.appendChild(hero);

    wrap.appendChild(grid);

    // 底部横幅
    const cta = mk('div', 'cta-banner');
    const cw = mk('div');
    cw.appendChild(mk('b', null, DATA.course.name));
    cw.appendChild(mk('div', 'muted', `${DATA.course.subjects.length} 个科目 · 341.5 小时 · 视频课 45 节 · 全部已离线`));
    cta.appendChild(cw);
    const b2 = mk('button', 'btn ghost', '查看课程大纲 →');
    b2.onclick = () => navTo('#/outline/302');
    cta.appendChild(b2);
    wrap.appendChild(cta);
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
  async function viewLesson(sku, id) {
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
    window.scrollTo(0, 0);
    if (p[0] === 'outline') { VIEW.subj = 0; VIEW.sec = 0; viewOutline(); }
    else if (p[0] === 'exams') { VIEW.subj = 0; viewExams(); }
    else if (p[0] === 'lesson') await viewLesson(p[1] || '302', p[2]);
    else viewToday();
  }

  (async function init() {
    bindTop();
    DATA = await (await fetch('data/app.json')).json();
    window.addEventListener('hashchange', route);
    route();
  })();
})();

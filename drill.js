/* 答案词拼写练习：词表 → 听音拼写 → 判分 → 自动进入下一个
   适配 Kimi 版架构（window.WordDrill），自带媒体解析，不依赖外部 U。 */
(function () {
  const EXTS = ['mp4', 'mp3', 'm4a', 'wav', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'MP3'];

  function media(url) {
    if (!url) return url;
    if (window.BCZ_USE_CDN) return url;
    try {
      const u = new URL(url);
      const name = decodeURIComponent(u.pathname.split('/').pop());
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!EXTS.map(e => e.toLowerCase()).includes(ext)) return url;
      return '/media/' + ext + '/' + encodeURIComponent(name.replace(/[\\/:*?"<>|]/g, '_'));
    } catch (e) { return url; }
  }

  const mk = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const strip = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();

  function collectWords(data) {
    const out = [];
    (data.pages || []).forEach(p => {
      (p.data || []).forEach(c => {
        if (c.componentName !== 'spellWord') return;
        const a = c.attrs || {};
        const nt = a.noticeTool || [];
        out.push({
          answer: String(a.rightAnswers || '').trim(),
          audio: (a.wordAudio && a.wordAudio.url) || '',
          auto: !!(a.wordAudio && a.wordAudio.autoPlay),
          example: strip((nt[0] && nt[0].text) || ''),
          hint: strip((nt[1] && nt[1].text) || ''),
          phonetic: strip((a.analysisTool && a.analysisTool.text) || '').replace(/\n/g, ' · '),
          rules: (a.regularList || []).filter(r => r && r.noticeText)
        });
      });
    });
    return out;
  }

  function isDrill(data) {
    const words = collectWords(data);
    const pages = (data.pages || []).length;
    return words.length >= 8 && words.length >= pages * 0.6;
  }

  let ac = null;
  function beep(bad) {
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      ac = ac || new C();
      const t = ac.currentTime;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      if (bad) { o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(180, t + 0.2); }
      else { o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(990, t + 0.1); }
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (bad ? 0.26 : 0.16));
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + (bad ? 0.28 : 0.18));
    } catch (e) { }
  }

  function render({ data, app, returnHash }) {
    const words = collectWords(data);
    let cur = 0, wrong = 0;
    const t0 = Date.now();

    app.innerHTML = '';
    const shell = mk('div', 'wd-shell');
    const head = mk('div', 'wd-head');
    const back = mk('button', 'wd-back', '← 返回');
    back.onclick = () => { location.hash = returnHash || '#/outline/302'; };
    head.appendChild(back);
    head.appendChild(mk('div', 'wd-title', data.name || '答案词拼写练习'));
    head.appendChild(mk('div', 'wd-pad'));
    shell.appendChild(head);
    const body = mk('div', 'wd-body');
    shell.appendChild(body);
    app.appendChild(shell);

    const view = mk('div', 'wd-view');
    body.appendChild(view);

    // 复用同一个 <audio>：第一次由点击手势解锁，之后程序自动播放才不会被拦
    let sharedAudio = null, audioUnlocked = false;
    function ensureAudio() {
      if (!sharedAudio) {
        sharedAudio = document.createElement('audio');
        sharedAudio.preload = 'auto';
        sharedAudio.setAttribute('playsinline', '');
        sharedAudio.style.display = 'none';
        document.body.appendChild(sharedAudio);
      }
      return sharedAudio;
    }

    function play(w, spk) {
      if (!w.audio) return;
      const a = ensureAudio();
      try {
        a.pause();
        a.src = media(w.audio);
        a.currentTime = 0;
      } catch (e) { }
      const p = a.play();
      if (p && p.then) {
        p.then(() => { audioUnlocked = true; }).catch(err => {
          // 被自动播放策略拦住 → 提示用户点喇叭
          if (spk) {
            spk.classList.add('nudge');
            const hint = spk.parentElement && spk.parentElement.querySelector('.wd-listen');
            if (hint) hint.textContent = '点这里播放 →';
          }
        });
      }
      if (spk) {
        spk.classList.add('playing');
        const off = () => spk.classList.remove('playing');
        a.addEventListener('ended', off, { once: true });
        setTimeout(off, 5000);
      }
    }

    function listScreen() {
      view.innerHTML = '';
      const hd = mk('div', 'wd-hero');
      hd.appendChild(mk('div', 'kicker', '答案词拼写练习'));
      hd.appendChild(mk('h2', '', data.name || '拼写练习'));
      hd.appendChild(mk('div', 'sub', `共 ${words.length} 个单词 / 词组 · 每个都要完全拼对才会进入下一个`));
      view.appendChild(hd);

      const go = mk('button', 'wd-btn wide', '开始拼写 →');
      go.onclick = () => card(0);
      view.appendChild(go);

      const grid = mk('div', 'wd-list');
      words.forEach((w, i) => {
        const row = mk('div', 'wd-row');
        row.appendChild(mk('span', 'wd-num', String(i + 1)));
        const c = mk('div', 'wd-wc');
        c.appendChild(mk('div', 'wd-w', w.answer));
        c.appendChild(mk('div', 'wd-ph', w.phonetic));
        row.appendChild(c);
        const sp = mk('button', 'wd-spk sm', '🔊');
        sp.onclick = e => { e.stopPropagation(); play(w, sp); };
        row.appendChild(sp);
        row.onclick = () => card(i);
        grid.appendChild(row);
      });
      view.appendChild(grid);
    }

    function card(i) {
      cur = i;
      if (cur >= words.length) return done();
      const w = words[cur];
      view.innerHTML = '';

      const bar = mk('div', 'wd-bar');
      const track = mk('div', 'wd-track');
      const fill = mk('i'); fill.style.width = (cur / words.length * 100) + '%';
      track.appendChild(fill); bar.appendChild(track);
      bar.appendChild(mk('span', 'wd-cnt', `${cur + 1} / ${words.length}`));
      view.appendChild(bar);

      const box = mk('div', 'wd-card');
      const spk = mk('button', 'wd-spk', '🔊');
      spk.onclick = () => play(w, spk);
      box.appendChild(spk);
      box.appendChild(mk('div', 'wd-listen', '点击喇叭再听一遍'));
      const hintline = mk('div', 'wd-hint', '听音拼写 · 按 Enter 提交');
      box.appendChild(hintline);

      const inp = mk('input', 'wd-input');
      inp.placeholder = '输入你听到的单词';
      inp.autocomplete = 'off'; inp.spellcheck = false;
      box.appendChild(inp);

      const act = mk('div', 'wd-act');
      const submit = mk('button', 'wd-btn', '提交');
      const tip = mk('button', 'wd-btn ghost', '提示');
      act.appendChild(submit); act.appendChild(tip);
      box.appendChild(act);

      const fb = mk('div', 'wd-fb');
      box.appendChild(fb);
      view.appendChild(box);

      let tries = 0, revealed = false;
      tip.onclick = () => {
        if (revealed) return;
        revealed = true;
        if (w.hint) hintline.textContent = w.hint;
        fb.innerHTML = '';
        if (w.example) fb.appendChild(mk('div', 'wd-hintbox', w.example.replace(/_{3,}/g, '______')));
        fb.appendChild(mk('div', 'wd-muted', '首字母：' + (w.answer[0] || '') + ' · 共 ' + w.answer.replace(/\s/g, '').length + ' 个字母'));
      };

      function judge() {
        const v = inp.value.trim();
        if (!v) { inp.focus(); return; }
        if (v.toLowerCase() === w.answer.toLowerCase()) {
          beep(false);
          inp.classList.remove('bad'); inp.classList.add('ok');
          fb.innerHTML = '';
          fb.appendChild(mk('div', 'wd-verdict ok', '✓ ' + w.answer));
          if (w.phonetic) fb.appendChild(mk('div', 'wd-ph2', w.phonetic));
          if (w.example) {
            const ex = mk('div', 'wd-ex');
            ex.innerHTML = w.example.replace(/_{3,}/g, '<u>' + w.answer + '</u>');
            fb.appendChild(ex);
          }
          act.style.visibility = 'hidden';
          setTimeout(() => card(cur + 1), 850);
        } else {
          beep(true);
          wrong++;
          inp.classList.remove('ok'); inp.classList.add('bad', 'shake');
          setTimeout(() => inp.classList.remove('shake'), 400);
          const hit = w.rules.find(r => {
            try { return r.regular && new RegExp(r.regular, 'i').test(v); } catch (e) { return false; }
          });
          fb.innerHTML = '';
          fb.appendChild(mk('div', 'wd-badbox', strip((hit && hit.noticeText) || (tries === 0 ? '再听一遍，注意拼写细节～' : '还差一点，再听一遍。'))));
          if (tries >= 1 && w.example) fb.appendChild(mk('div', 'wd-ex', w.example.replace(/_{3,}/g, '______')));
          if (tries >= 1) fb.appendChild(mk('div', 'wd-muted', '首字母：' + (w.answer[0] || '') + ' · 共 ' + w.answer.replace(/\s/g, '').length + ' 个字母'));
          if (tries >= 3) {
            const sa = mk('button', 'wd-btn ghost sm', '看答案（记为错）');
            sa.onclick = () => {
              fb.appendChild(mk('div', 'wd-verdict bad', '答案：' + w.answer));
              act.style.visibility = 'hidden';
              setTimeout(() => card(cur + 1), 1200);
            };
            fb.appendChild(sa);
          }
          tries++;
          inp.value = '';
          inp.focus();
        }
      }

      submit.onclick = judge;
      inp.onkeydown = e => {
        if (e.key === 'Enter') { e.preventDefault(); judge(); }
        if (e.key === 'Tab') { e.preventDefault(); play(w, spk); }
      };
      // 同步播放在点击手势内执行（放进 setTimeout 会被浏览器的自动播放策略拦掉）
      inp.focus();
      if (w.auto) play(w, spk);
    }

    function done() {
      view.innerHTML = '';
      const box = mk('div', 'wd-done');
      box.appendChild(mk('div', 'big', '🎉'));
      box.appendChild(mk('h2', '', '全部完成'));
      box.appendChild(mk('div', 'wd-muted', `${words.length} 个单词 · 一次拼对 ${words.length - wrong} 个 · 重试 ${wrong} 次 · 用时 ${Math.max(1, Math.round((Date.now() - t0) / 60000))} 分`));
      const again = mk('button', 'wd-btn', '再来一遍');
      again.onclick = listScreen;
      box.appendChild(again);
      view.appendChild(box);
    }

    listScreen();
    document.title = (data.name || '拼写练习') + ' · 雅思学习';
  }

  window.WordDrill = { isDrill, render };
})();

/* 全局倍速控制：所有音频/视频都有一排可见的倍速按钮 */
(function () {
  var RATES = [0.75, 1, 1.25, 1.5, 2];
  var KEY = 'bcz.rate';
  var cur = parseFloat(localStorage.getItem(KEY) || '1') || 1;

  function label(r) { return (r === 1 ? '1.0' : String(r)) + '×'; }

  function build(media) {
    var box = document.createElement('div');
    box.className = 'speed-ctl';
    RATES.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label(r);
      if (Math.abs(r - cur) < 0.001) b.className = 'on';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        cur = r; localStorage.setItem(KEY, String(r));
        document.querySelectorAll('audio,video').forEach(function (m) { m.playbackRate = r; });
        document.querySelectorAll('.speed-ctl button').forEach(function (x) {
          x.classList.toggle('on', x.textContent === label(r));
        });
      });
      box.appendChild(b);
    });
    return box;
  }

  function attach(media) {
    if (media.dataset.spd) return;
    // 听写（语料）页面的单词发音不需要倍速控件
    if (document.body.classList.contains('corpus-study-mode') || media.closest('.corpus-play-large')) {
      media.dataset.spd = 'skip';
      return;
    }
    media.dataset.spd = '1';
    media.playbackRate = cur;
    media.addEventListener('loadedmetadata', function () { media.playbackRate = cur; });
    var host = media.closest('.player') || media.parentElement;
    if (!host) return;
    var box = build(media);
    if (host === media.parentElement) host.insertBefore(box, media.nextSibling);
    else host.appendChild(box);
  }

  function scan() {
    document.querySelectorAll('audio,video').forEach(attach);
  }

  document.addEventListener('DOMContentLoaded', scan);
  setTimeout(scan, 800);
  new MutationObserver(function () { scan(); }).observe(document.documentElement, { childList: true, subtree: true });
})();

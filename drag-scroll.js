/* 桌面端：鼠标按住横向拖动可滚动的横向列表（字母分类条、题目导航等）
   触屏保持原有原生滑动，不干预；拖动后抑制误触发 click */
(function () {
  var dragging = null, suppressClick = false;

  function scrollable(node) {
    while (node && node.nodeType === 1) {
      var cs = getComputedStyle(node);
      var ox = cs.overflowX;
      if ((ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 2) return node;
      node = node.parentElement;
    }
    return null;
  }

  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (e.button !== 0) return;
    var el = scrollable(e.target);
    if (!el) return;
    dragging = { el: el, x: e.clientX, left: el.scrollLeft, moved: false };
  }, true);

  document.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - dragging.x;
    if (!dragging.moved && Math.abs(dx) < 5) return;
    dragging.moved = true;
    dragging.el.scrollLeft = dragging.left - dx;
    dragging.el.classList.add('dragging');
    document.body.classList.add('dragging-scroll');
    if (e.cancelable) e.preventDefault();
  }, true);

  function end() {
    if (!dragging) return;
    var wasMoved = dragging.moved;
    dragging.el.classList.remove('dragging');
    document.body.classList.remove('dragging-scroll');
    dragging = null;
    if (wasMoved) {
      suppressClick = true;
      setTimeout(function () { suppressClick = false; }, 0);
    }
  }
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);

  document.addEventListener('click', function (e) {
    if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); }
  }, true);

  document.addEventListener('dragstart', function (e) {
    if (scrollable(e.target)) e.preventDefault();
  }, true);
})();

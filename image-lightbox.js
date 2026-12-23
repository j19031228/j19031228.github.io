(() => {
  let overlay = null;
  let image = null;
  let stage = null;
  let scaleLabel = null;
  let counter = null;
  let prevBtn = null;
  let nextBtn = null;
  let previousFocus = null;
  let previousOverflow = '';
  let scale = 1;
  let fit = 1;
  let gallery = [];
  let galleryIndex = 0;

  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  function build() {
    if (overlay) return;
    overlay = make('div', 'image-lightbox');
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '课程图片放大查看');
    const head = make('div', 'image-lightbox-head');
    const title = make('strong', '', '课程图片');
    const controls = make('div', 'image-lightbox-controls');
    prevBtn = make('button', '', '‹'); prevBtn.setAttribute('aria-label', '上一张');
    counter = make('span', 'image-lightbox-counter', '');
    nextBtn = make('button', '', '›'); nextBtn.setAttribute('aria-label', '下一张');
    const out = make('button', '', '−'); out.setAttribute('aria-label', '缩小');
    scaleLabel = make('span', 'image-lightbox-scale', '100%');
    const up = make('button', '', '+'); up.setAttribute('aria-label', '放大');
    const reset = make('button', '', '适应屏幕');
    const close = make('button', 'image-lightbox-close', '×'); close.setAttribute('aria-label', '关闭图片');
    controls.append(prevBtn, counter, nextBtn, out, scaleLabel, up, reset, close); head.append(title, controls);
    stage = make('div', 'image-lightbox-stage');
    image = make('img', 'image-lightbox-image'); image.alt = ''; image.draggable = false;
    stage.appendChild(image);
    const hint = make('div', 'image-lightbox-hint', '滚轮缩放 · 按住拖动平移 · ← → 切换图片 · 0 适应屏幕 · Esc 关闭');
    overlay.append(head, stage, hint); document.body.appendChild(overlay);
    prevBtn.onclick = () => showImage(galleryIndex - 1);
    nextBtn.onclick = () => showImage(galleryIndex + 1);
    out.onclick = () => zoom(scale / 1.25);
    up.onclick = () => zoom(scale * 1.25);
    reset.onclick = () => zoom(1);
    close.onclick = closeImage;
    overlay.onclick = event => { if (event.target === overlay) closeImage(); };
    stage.addEventListener('wheel', event => {
      event.preventDefault(); zoom(scale * (event.deltaY < 0 ? 1.12 : 1 / 1.12));
    }, { passive: false });
    // 拖动平移：放大后可拖动查看任意局部
    let drag = null;
    stage.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop, moved: false };
      stage.setPointerCapture(event.pointerId);
      stage.classList.add('dragging');
    });
    stage.addEventListener('pointermove', event => {
      if (!drag) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      stage.scrollLeft = drag.left - dx;
      stage.scrollTop = drag.top - dy;
    });
    const endDrag = event => {
      if (!drag) return;
      const dx = (event.clientX || 0) - drag.x, dy = (event.clientY || 0) - drag.y;
      const wasMoved = drag.moved;
      drag = null; stage.classList.remove('dragging');
      try { stage.releasePointerCapture(event.pointerId); } catch { /* noop */ }
      // 未放大时左右滑动可切换上一张/下一张（触屏与鼠标拖动都生效）
      if (wasMoved && scale <= 1.01 && gallery.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        showImage(galleryIndex + (dx < 0 ? 1 : -1));
      }
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
  }
  function sizeImage() {
    if (!image?.naturalWidth) return;
    image.style.width = `${Math.max(1, Math.round(image.naturalWidth * fit * scale))}px`;
    scaleLabel.textContent = `${Math.round(scale * 100)}%`;
  }
  function zoom(next) {
    scale = Math.max(0.5, Math.min(5, next)); sizeImage();
  }
  function collectGallery(source) {
    const scope = source.closest('.ci-card, .bubble, .page-block, .page, .study-panel, #app') || document;
    gallery = [...scope.querySelectorAll('img.zoomable-image')].filter(img => img.isConnected);
    galleryIndex = Math.max(0, gallery.indexOf(source));
  }
  function updateGalleryUI() {
    const multi = gallery.length > 1;
    prevBtn.hidden = !multi; nextBtn.hidden = !multi; counter.hidden = !multi;
    if (multi) counter.textContent = `${galleryIndex + 1} / ${gallery.length}`;
  }
  function showImage(index) {
    if (!gallery.length) return;
    galleryIndex = (index + gallery.length) % gallery.length;
    loadSource(gallery[galleryIndex]);
    updateGalleryUI();
  }
  function loadSource(source) {
    scale = 1; scaleLabel.textContent = '100%';
    image.alt = source.alt || '课程图片';
    image.onload = () => {
      fit = Math.min(1, (innerWidth * 0.9 - 36) / image.naturalWidth, (innerHeight * 0.76 - 36) / image.naturalHeight);
      sizeImage();
    };
    image.src = source.currentSrc || source.src;
    if (image.complete && image.naturalWidth) image.onload();
  }
  function openImage(source) {
    build(); previousFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    collectGallery(source);
    loadSource(source);
    updateGalleryUI();
    stage.scrollLeft = 0; stage.scrollTop = 0;
    overlay.hidden = false;
    overlay.querySelector('.image-lightbox-close').focus();
  }
  function closeImage() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true; document.body.style.overflow = previousOverflow;
    image.src = ''; gallery = []; galleryIndex = 0;
    previousFocus?.focus?.();
  }
  function attach(node) {
    if (!node || node.dataset.lightboxReady || node.classList.contains('avatar')) return;
    node.dataset.lightboxReady = '1';
    node.classList.add('zoomable-image');
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.setAttribute('aria-label', `${node.alt || '课程图片'}，点击放大查看`);
    node.addEventListener('click', () => openImage(node));
    node.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openImage(node); }
    });
  }
  document.addEventListener('keydown', event => {
    if (!overlay || overlay.hidden) return;
    if (event.key === 'Escape') closeImage();
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(scale * 1.25); }
    else if (event.key === '-') { event.preventDefault(); zoom(scale / 1.25); }
    else if (event.key === '0') { event.preventDefault(); zoom(1); }
    else if (event.key === 'ArrowLeft' && gallery.length > 1) { event.preventDefault(); showImage(galleryIndex - 1); }
    else if (event.key === 'ArrowRight' && gallery.length > 1) { event.preventDefault(); showImage(galleryIndex + 1); }
    else if (event.key === 'Tab') {
      const buttons = [...overlay.querySelectorAll('button')].filter(b => !b.hidden);
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('resize', () => {
    if (overlay && !overlay.hidden && image?.naturalWidth) {
      fit = Math.min(1, (innerWidth * 0.9 - 36) / image.naturalWidth, (innerHeight * 0.76 - 36) / image.naturalHeight); sizeImage();
    }
  });
  window.ImageLightbox = { attach, open: openImage, close: closeImage };
})();

/**
 * Reusable pointer-based hold-and-drag reorder helpers for vertical lists
 * (Settings -> Verse Study Tabs, Tafsir Stack) and horizontal strips (Verse Sheet tabs).
 * Works cleanly on touch (iOS Safari) and mouse, in both LTR and RTL.
 */

export function attachVerticalDragReorder(container, {
  itemSelector = '.reorder-item',
  handleSelector = '.drag-handle',
  holdMs = 200,
  onReorder,
}) {
  if (!container) return () => {};

  let active = false;
  let holdTimer = null;
  let draggingEl = null;
  let dragPointerId = null;
  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let dragOffsetY = 0;
  let suppressClick = false;
  let itemRects = [];
  let startIndex = -1;
  let currentIndex = -1;

  const getItems = () => Array.from(container.querySelectorAll(itemSelector));

  const clearHold = () => {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  };

  const cleanupStyles = () => {
    container.classList.remove('is-reordering');
    for (const el of getItems()) {
      el.classList.remove('is-dragging');
      el.style.transform = '';
      el.style.transition = '';
      el.style.zIndex = '';
    }
  };

  const startDrag = (el, clientY, pointerId) => {
    const items = getItems();
    startIndex = items.indexOf(el);
    if (startIndex < 0 || items.length < 2) return;

    active = true;
    draggingEl = el;
    dragPointerId = pointerId;
    currentIndex = startIndex;
    lastY = clientY;
    itemRects = items.map((item) => item.getBoundingClientRect());
    dragOffsetY = 0;

    if (navigator.vibrate) {
      try { navigator.vibrate(10); } catch {}
    }

    container.classList.add('is-reordering');
    el.classList.add('is-dragging');
    el.style.zIndex = '20';
    el.style.transition = 'none';
    items.forEach((item) => {
      if (item !== el) {
        item.style.transition = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)';
      }
    });
    if (el.setPointerCapture && pointerId !== null) {
      try { el.setPointerCapture(pointerId); } catch {}
    }
  };

  const updateDrag = (clientY) => {
    if (!active || !draggingEl) return;
    lastY = clientY;
    dragOffsetY = clientY - startY;
    draggingEl.style.transform = `translateY(${dragOffsetY}px) scale(1.015)`;

    const items = getItems();
    const dragHeight = itemRects[startIndex].height;
    const dragMid = itemRects[startIndex].top + dragHeight / 2 + dragOffsetY;

    let nextIndex = startIndex;
    for (let i = 0; i < itemRects.length; i++) {
      if (i === startIndex) continue;
      const mid = itemRects[i].top + itemRects[i].height / 2;
      if (i > startIndex && dragMid > mid) nextIndex = Math.max(nextIndex, i);
      if (i < startIndex && dragMid < mid) nextIndex = Math.min(nextIndex, i);
    }

    currentIndex = nextIndex;
    const shift = dragHeight + 7; // row height + flex gap

    for (let i = 0; i < items.length; i++) {
      if (i === startIndex) continue;
      let y = 0;
      if (startIndex < currentIndex && i > startIndex && i <= currentIndex) {
        y = -shift;
      } else if (startIndex > currentIndex && i >= currentIndex && i < startIndex) {
        y = shift;
      }
      items[i].style.transform = y ? `translateY(${y}px)` : '';
    }
  };

  const endDrag = () => {
    clearHold();
    if (!active) return;

    const from = startIndex;
    const to = currentIndex;
    const items = getItems();
    const el = draggingEl;
    const pid = dragPointerId;

    active = false;
    draggingEl = null;
    dragPointerId = null;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 120);

    if (el && el.releasePointerCapture && pid !== null) {
      try { el.releasePointerCapture(pid); } catch {}
    }

    cleanupStyles();

    if (from !== to && to >= 0 && to < items.length) {
      const order = items.map((item) => item.dataset.dragId);
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      onReorder(order, from, to);
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('button:not(' + handleSelector + '), input, label.switch-wrap')) return;
    const item = e.target.closest(itemSelector);
    if (!item || !container.contains(item)) return;

    startX = e.clientX;
    startY = e.clientY;
    const pid = e.pointerId;
    const onHandle = Boolean(e.target.closest(handleSelector));

    clearHold();
    if (onHandle) {
      e.preventDefault();
      startDrag(item, e.clientY, pid);
    } else {
      holdTimer = setTimeout(() => {
        startDrag(item, startY, pid);
      }, holdMs);
    }
  };

  const onPointerMove = (e) => {
    if (active) {
      e.preventDefault();
      updateDrag(e.clientY);
      return;
    }
    if (holdTimer) {
      if (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8) {
        clearHold();
      }
    }
  };

  const onPointerUp = () => endDrag();
  const onPointerCancel = () => endDrag();
  const onClickCapture = (e) => {
    if (suppressClick) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  container.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  container.addEventListener('click', onClickCapture, true);

  return () => {
    clearHold();
    cleanupStyles();
    container.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    container.removeEventListener('click', onClickCapture, true);
  };
}

/**
 * Horizontal hold-and-drag reorder helper for the Verse Sheet tab strip.
 * Works naturally in both LTR and RTL tab flows.
 */
export function attachHorizontalDragReorder(container, {
  itemSelector = '.sheet-tab',
  holdMs = 300,
  onReorder,
}) {
  if (!container) return () => {};

  let active = false;
  let holdTimer = null;
  let draggingEl = null;
  let dragPointerId = null;
  let startX = 0;
  let startY = 0;
  let itemRects = [];
  let startIndex = -1;
  let currentIndex = -1;
  let suppressClick = false;
  let rtlMode = false;

  const getItems = () => Array.from(container.querySelectorAll(itemSelector));

  const clearHold = () => {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  };

  const cleanupStyles = () => {
    container.classList.remove('is-reordering');
    for (const el of getItems()) {
      el.classList.remove('is-dragging');
      el.style.transform = '';
      el.style.transition = '';
      el.style.zIndex = '';
    }
  };

  const startDrag = (el, pointerId) => {
    const items = getItems();
    startIndex = items.indexOf(el);
    if (startIndex < 0 || items.length < 2) return;

    active = true;
    draggingEl = el;
    dragPointerId = pointerId;
    currentIndex = startIndex;
    rtlMode = getComputedStyle(container).direction === 'rtl';
    itemRects = items.map((item) => item.getBoundingClientRect());

    if (navigator.vibrate) {
      try { navigator.vibrate(12); } catch {}
    }

    container.classList.add('is-reordering');
    el.classList.add('is-dragging');
    el.style.zIndex = '10';
    el.style.transition = 'none';
    items.forEach((item) => {
      if (item !== el) {
        item.style.transition = 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)';
      }
    });
    if (el.setPointerCapture && pointerId !== null) {
      try { el.setPointerCapture(pointerId); } catch {}
    }
  };

  const updateDrag = (clientX) => {
    if (!active || !draggingEl) return;
    const dx = clientX - startX;
    draggingEl.style.transform = `translateX(${dx}px) scale(1.06)`;

    const items = getItems();
    const dragRect = itemRects[startIndex];
    const dragCenter = dragRect.left + dragRect.width / 2 + dx;

    let nextIndex = startIndex;
    for (let i = 0; i < itemRects.length; i++) {
      if (i === startIndex) continue;
      const center = itemRects[i].left + itemRects[i].width / 2;
      if (!rtlMode) {
        if (i > startIndex && dragCenter > center) nextIndex = Math.max(nextIndex, i);
        if (i < startIndex && dragCenter < center) nextIndex = Math.min(nextIndex, i);
      } else {
        // In RTL, higher indices sit to the LEFT (smaller X)
        if (i > startIndex && dragCenter < center) nextIndex = Math.max(nextIndex, i);
        if (i < startIndex && dragCenter > center) nextIndex = Math.min(nextIndex, i);
      }
    }

    currentIndex = nextIndex;
    const shiftMag = dragRect.width + 4; // tab width + gap

    for (let i = 0; i < items.length; i++) {
      if (i === startIndex) continue;
      let shiftX = 0;
      if (startIndex < currentIndex && i > startIndex && i <= currentIndex) {
        shiftX = rtlMode ? shiftMag : -shiftMag;
      } else if (startIndex > currentIndex && i >= currentIndex && i < startIndex) {
        shiftX = rtlMode ? -shiftMag : shiftMag;
      }
      items[i].style.transform = shiftX ? `translateX(${shiftX}px)` : '';
    }
  };

  const endDrag = () => {
    clearHold();
    if (!active) return;

    const from = startIndex;
    const to = currentIndex;
    const items = getItems();
    const el = draggingEl;
    const pid = dragPointerId;

    active = false;
    draggingEl = null;
    dragPointerId = null;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 160);

    if (el && el.releasePointerCapture && pid !== null) {
      try { el.releasePointerCapture(pid); } catch {}
    }

    cleanupStyles();

    if (from !== to && to >= 0 && to < items.length) {
      const order = items.map((item) => item.dataset.tabId);
      const [moved] = order.splice(from, 1);
      order.splice(to, 0, moved);
      onReorder(order, from, to);
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const item = e.target.closest(itemSelector);
    if (!item || !container.contains(item)) return;

    startX = e.clientX;
    startY = e.clientY;
    const pid = e.pointerId;

    clearHold();
    holdTimer = setTimeout(() => {
      startDrag(item, pid);
    }, holdMs);
  };

  const onPointerMove = (e) => {
    if (active) {
      e.preventDefault();
      updateDrag(e.clientX);
      return;
    }
    if (holdTimer) {
      if (Math.abs(e.clientX - startX) > 7 || Math.abs(e.clientY - startY) > 7) {
        clearHold();
      }
    }
  };

  const onPointerUp = () => endDrag();
  const onPointerCancel = () => endDrag();
  const onClickCapture = (e) => {
    if (suppressClick) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  container.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);
  container.addEventListener('click', onClickCapture, true);

  return () => {
    clearHold();
    cleanupStyles();
    container.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    container.removeEventListener('click', onClickCapture, true);
  };
}

/**
 * A bottom sheet opens part-way. Dragging up, or scrolling its text, raises it (`is-raised`).
 * Dragging down closes it: from its header at any time, or from its text once that is at the
 * top. Same distances as Study Mode (handlePullStart in sheet.js).
 */
export function attachSheetDrag(overlay, onClose) {
  const card = overlay.querySelector('.modal-card');
  const body = overlay.querySelector('.modal-body');
  let stop = null;

  // The reader stays still, including under the finger that opened the sheet
  document.addEventListener(
    'touchmove',
    (e) => {
      if (!overlay.classList.contains('open') || !e.cancelable) return;
      if (body.contains(e.target) && body.scrollHeight > body.clientHeight + 1) return;
      e.preventDefault();
    },
    { passive: false }
  );

  // Scrolled without a finger, such as with a mouse or a screen reader
  body.addEventListener('scroll', () => {
    if (body.scrollTop > 0) overlay.classList.add('is-raised');
  });

  card.addEventListener('touchstart', (e) => {
    stop?.(false);
    if (e.touches.length !== 1) return;
    const target = e.target; // followed on this element, so the drag survives new content
    const fromHeader = !body.contains(target);
    const { clientX: startX, clientY: startY } = e.touches[0];
    let hasScrolled = !fromHeader && body.scrollTop > 0;
    let isVertical = false;
    let pulling = false;
    let raising = false;
    const startHeight = card.offsetHeight;
    let pullFrom = startY;
    let distance = 0;
    let speed = 0; // px per ms, downwards
    let lastY = startY;
    let lastTime = e.timeStamp;

    const move = (ev) => {
      if (ev.touches.length !== 1) return stop(false);
      const { clientX: x, clientY: y } = ev.touches[0];
      if (!isVertical) {
        if (x === startX && y === startY) return;
        if (Math.abs(y - startY) <= Math.abs(x - startX) || !window.getSelection().isCollapsed) return stop(false);
        isVertical = true;
        const hasMore = body.scrollHeight > body.clientHeight + 1;
        raising = y < startY && hasMore && !overlay.classList.contains('is-raised');
        if (raising) overlay.classList.add('is-pulled');
      }
      if (raising) {
        if (ev.cancelable) ev.preventDefault();
        const elapsed = ev.timeStamp - lastTime;
        if (elapsed > 0) speed = (y - lastY) / elapsed;
        lastY = y;
        lastTime = ev.timeStamp;
        distance = Math.max(0, startY - y);
        card.style.maxHeight = `min(86dvh, ${startHeight + distance}px)`;
        return;
      }
      if (!pulling) {
        if ((!fromHeader && body.scrollTop > 0) || y <= lastY) {
          hasScrolled ||= !fromHeader;
          lastY = y;
          lastTime = ev.timeStamp;
          return;
        }
        pulling = true;
        pullFrom = lastY;
        overlay.classList.add('is-pulled');
      }
      if (ev.cancelable) ev.preventDefault();
      const elapsed = ev.timeStamp - lastTime;
      if (elapsed > 0) speed = (y - lastY) / elapsed;
      lastY = y;
      lastTime = ev.timeStamp;
      distance = Math.max(0, y - pullFrom);
      card.style.transform = `translateY(${distance}px)`;
      if (!distance && !fromHeader) {
        pulling = false;
        hasScrolled = true;
        overlay.classList.remove('is-pulled');
        card.style.transform = '';
      }
    };
    const end = (ev) => {
      const isHeld = ev.timeStamp - lastTime > 100;
      if (raising) {
        if (ev.cancelable) ev.preventDefault();
        const isMovingDown = !isHeld && speed > 0.2;
        if (distance > 30 && !isMovingDown) overlay.classList.add('is-raised');
        stop(false);
        return;
      }
      const isFlick = !hasScrolled && !isHeld && speed > 0.5 && distance > 30;
      const isMovingBack = !isHeld && speed < -0.2;
      if (pulling && ev.cancelable) ev.preventDefault(); // letting go over a button does not press it
      stop(isFlick || (distance > (hasScrolled ? 180 : 130) && !isMovingBack));
    };
    const cancel = () => stop(false);

    stop = (shouldClose) => {
      stop = null;
      target.removeEventListener('touchmove', move);
      target.removeEventListener('touchend', end);
      target.removeEventListener('touchcancel', cancel);
      if (!pulling && !raising) return;
      overlay.classList.remove('is-pulled');
      card.style.transform = '';
      card.style.maxHeight = '';
      if (shouldClose) onClose();
    };
    target.addEventListener('touchmove', move, { passive: false });
    target.addEventListener('touchend', end);
    target.addEventListener('touchcancel', cancel);
  }, { passive: true });
}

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
 * A bottom sheet opens part-way, or at its full height if it is a `page-sheet` (Navigate,
 * Settings and the like, and the full-screen Search). From part-way, dragging up raises it (`is-raised`), and the same movement
 * carries on into scrolling its text. Scrolling it in any other way raises it too.
 * Dragging down closes it: from its header at any time, or from its text once that is at the
 * top. Same distances as Study Mode (handlePullStart in sheet.js).
 */
export function attachSheetDrag(overlay, onClose) {
  const card = overlay.querySelector('.modal-card');
  const body = overlay.querySelector('.modal-body');
  let stop = null;
  let endGlide = null;

  /** Search fills the screen: the space for the status bar goes, and its corners round, with the finger. */
  const shape = (distance, spareTop) => {
    card.style.setProperty('--pull-trim', `${Math.min(spareTop, distance)}px`);
    card.style.setProperty('--pull-radius', `${Math.min(24, distance)}px`);
  };

  /** Leaves the sheet at its full height, or lets it settle back to part-way. */
  const settle = (isRaised) => {
    overlay.classList.toggle('is-raised', isRaised);
    overlay.classList.remove('is-pulled');
    card.style.maxHeight = '';
  };

  /** Keeps moving after a flick, slowing down like the phone's own scrolling. */
  const glide = (follow, from, startSpeed) => {
    let distance = from;
    let speed = startSpeed; // px per ms, upwards
    let last = performance.now();
    let frame = 0;
    endGlide = () => {
      endGlide = null;
      cancelAnimationFrame(frame);
      settle(true);
    };
    const step = () => {
      const now = performance.now();
      const elapsed = Math.min(64, now - last);
      last = now;
      distance += speed * elapsed;
      speed *= 0.998 ** elapsed;
      follow(distance);
      const isAtEnd = body.scrollTop > 0 && body.scrollTop >= body.scrollHeight - body.clientHeight - 1;
      if (speed < 0.02 || isAtEnd || !overlay.classList.contains('open')) endGlide?.();
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  // Scrolled without a finger, such as with a mouse or a screen reader
  body.addEventListener('scroll', () => {
    if (body.scrollTop > 0) overlay.classList.add('is-raised');
  });

  card.addEventListener('touchstart', (e) => {
    stop?.(false);
    endGlide?.();
    // These are dragged themselves
    if (e.touches.length !== 1 || e.target.closest('.drag-handle, input[type="range"], textarea')) return;
    const target = e.target; // followed on this element, so the drag survives new content
    const fromHeader = !body.contains(target);
    const { clientX: startX, clientY: startY } = e.touches[0];
    let hasScrolled = !fromHeader && body.scrollTop > 0;
    let isVertical = false;
    let pulling = false;
    let raising = false;
    const startHeight = card.offsetHeight;
    const spareTop = Math.max(0, parseFloat(getComputedStyle(card).paddingTop) - 8);
    let pullFrom = startY;
    let distance = 0;
    let speed = 0; // px per ms, downwards
    let lastY = startY;
    let lastTime = e.timeStamp;

    // The sheet grows with the finger; what is left once it is at full height scrolls the text
    const follow = (up) => {
      card.style.maxHeight = `min(86dvh, ${startHeight + up}px)`;
      const rest = startHeight + up - card.offsetHeight;
      if (!fromHeader) body.scrollTop = rest > 1 ? rest : 0; // heights are rounded to a pixel
    };

    const move = (ev) => {
      if (ev.touches.length !== 1) return stop(false);
      const { clientX: x, clientY: y } = ev.touches[0];
      if (!isVertical) {
        if (x === startX && y === startY) return;
        if (Math.abs(y - startY) <= Math.abs(x - startX) || !window.getSelection().isCollapsed) return stop(false);
        isVertical = true;
        const hasMore = body.scrollHeight > body.clientHeight + 1;
        raising = y < startY && hasMore && !overlay.matches('.is-raised, .page-sheet');
        if (raising) overlay.classList.add('is-pulled');
      }
      if (raising) {
        if (ev.cancelable) ev.preventDefault();
        const elapsed = ev.timeStamp - lastTime;
        if (elapsed > 0) speed = speed * 0.3 + ((y - lastY) / elapsed) * 0.7;
        lastY = y;
        lastTime = ev.timeStamp;
        distance = Math.max(0, startY - y);
        follow(distance);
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
        if (card.contains(document.activeElement)) document.activeElement.blur(); // puts the keyboard away
        overlay.classList.add('is-pulled');
      }
      if (ev.cancelable) ev.preventDefault();
      const elapsed = ev.timeStamp - lastTime;
      if (elapsed > 0) speed = (y - lastY) / elapsed;
      lastY = y;
      lastTime = ev.timeStamp;
      distance = Math.max(0, y - pullFrom);
      card.style.transform = `translateY(${distance}px)`;
      shape(distance, spareTop);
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
        const isRaised = body.scrollTop > 0 || (distance > 30 && !isMovingDown);
        const upSpeed = isHeld ? 0 : -speed;
        // Far enough to reach full height and go on: a glide covers about 500 times its speed
        const isGlide = !fromHeader && upSpeed > 0.2 && startHeight + distance + upSpeed * 500 > window.innerHeight * 0.86;
        stop(false);
        if (isRaised && isGlide) {
          overlay.classList.add('is-pulled');
          follow(distance);
          glide(follow, distance, upSpeed);
        } else {
          settle(isRaised);
        }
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
      // Closing keeps the shape until it is out of view
      if (shouldClose) onClose();
      else shape(0, 0);
    };
    target.addEventListener('touchmove', move, { passive: false });
    target.addEventListener('touchend', end);
    target.addEventListener('touchcancel', cancel);
  }, { passive: true });
}

/**
 * Swiping in from the side where pages begin (left, or right in Arabic) goes back, as in iOS apps.
 * `getPage` gives the page that follows the finger, or nothing when there is no page to go back from.
 */
export function attachEdgeSwipeBack(card, getPage, onBack) {
  const EDGE = 44; // px; wide enough to start clear of the phone's own gesture at the screen's edge
  let stop = null;

  card.addEventListener('touchstart', (e) => {
    stop?.();
    const page = getPage();
    if (!page || e.touches.length !== 1 || e.target.closest('.drag-handle, input[type="range"], textarea')) return;
    const { clientX: startX, clientY: startY } = e.touches[0];
    const direction = document.documentElement.dir === 'rtl' ? -1 : 1;
    const box = card.getBoundingClientRect();
    if ((direction === 1 ? startX - box.left : box.right - startX) > EDGE) return;

    const target = e.target;
    let swiping = false;
    let distance = 0;
    let speed = 0; // px per ms, towards going back
    let lastTime = e.timeStamp;

    const slide = (to, then) => {
      const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const from = { transform: page.style.transform, opacity: page.style.opacity };
      page.style.transform = '';
      page.style.opacity = '';
      const end = { transform: `translateX(${to * direction}px)`, opacity: to ? 0 : 1 };
      page.animate([from, end], { duration: isStill ? 0 : 160, easing: 'ease-out' }).finished.then(then, then);
    };
    const move = (ev) => {
      if (ev.touches.length !== 1) return cancel();
      const { clientX: x, clientY: y } = ev.touches[0];
      const across = (x - startX) * direction;
      if (!swiping) {
        if (x === startX && y === startY) return;
        if (across <= Math.abs(y - startY)) return stop();
        swiping = true;
      }
      if (ev.cancelable) ev.preventDefault();
      const elapsed = ev.timeStamp - lastTime;
      if (elapsed > 0) speed = (Math.max(0, across) - distance) / elapsed;
      lastTime = ev.timeStamp;
      distance = Math.max(0, across);
      page.style.transform = `translateX(${distance * direction}px)`;
      page.style.opacity = String(1 - Math.min(0.5, distance / box.width));
    };
    const end = (ev) => {
      const isHeld = ev.timeStamp - lastTime > 100;
      const isBack = swiping && ((!isHeld && speed > 0.4 && distance > 24) || (distance > box.width * 0.3 && (isHeld || speed > -0.2)));
      if (swiping && ev.cancelable) ev.preventDefault(); // letting go over a button does not press it
      stop();
      if (isBack) slide(box.width, () => page === getPage() && onBack());
      else if (swiping) slide(0);
    };
    const cancel = () => {
      stop();
      if (swiping) slide(0);
    };

    stop = () => {
      stop = null;
      target.removeEventListener('touchmove', move);
      target.removeEventListener('touchend', end);
      target.removeEventListener('touchcancel', cancel);
    };
    target.addEventListener('touchmove', move, { passive: false });
    target.addEventListener('touchend', end);
    target.addEventListener('touchcancel', cancel);
  }, { passive: true });
}

// Tajweed colors on letters. Most browsers join Arabic letters across differently colored elements.
// Older Safari does not: a letter in an element of its own comes apart from its word. There, a word
// stays in one piece and the colors are painted on it with CSS highlights, or left out without them.
const CLASSES = ['tj-silent', 'tj-ghunnah', 'tj-qalqalah', 'tj-madd-normal', 'tj-madd-obligatory', 'tj-madd-necessary'];
const canHighlight = typeof Highlight === 'function' && Boolean(CSS.highlights);
let joins = true;

/** False when colors would break words apart and cannot be painted another way. */
export const canColorLetters = () => joins || canHighlight;

/** Has to run once a Quran font has loaded, before text is drawn. */
export function checkJoining(fontClass) {
  const probe = document.createElement('div');
  probe.className = fontClass;
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:100px';
  probe.innerHTML = '<span>\u062D\u064A\u0645</span><br><span>\u062D<span>\u064A</span>\u0645</span>';
  document.body.append(probe);
  const [whole, , split] = probe.children;
  joins = Math.abs(whole.getBoundingClientRect().width - split.getBoundingClientRect().width) < 2;
  probe.remove();
  if (!joins && canHighlight) startPainting();
}

/** A word from its parts: { text, color }, where `color` is a class name or empty. */
export function lettersHtml(parts) {
  if (joins) return parts.map(({ text, color }) => (color ? `<span class="${color}">${text}</span>` : text)).join('');
  const text = parts.map((part) => part.text).join('');
  if (!canHighlight || !parts.some(({ color }) => color)) return text;
  let at = 0;
  const colors = parts.map((part) => {
    const start = at;
    at += part.text.length;
    return part.color && `${part.color} ${start} ${at}`;
  });
  return `<span data-letter-colors="${colors.filter(Boolean).join()}">${text}</span>`;
}

/** The same for a word written with its color elements, such as the Tajweed Guide's examples. */
export const coloredLettersHtml = (html) =>
  lettersHtml([...html.matchAll(/<span class="([^"]+)">([^<]*)<\/span>|[^<]+/g)].map(([all, color, text]) => ({ text: text ?? all, color })));

let isPainting = false;
const painted = new Map(); // element -> [class name, range]

function startPainting() {
  if (isPainting) return;
  isPainting = true;
  for (const name of CLASSES) CSS.highlights.set(name, new Highlight());
  document.addEventListener('selectstart', (e) => {
    const el = e.target.nodeType === Node.TEXT_NODE ? e.target.parentElement : e.target;
    if (el?.closest?.('[data-letter-colors], .ayah-span')) e.preventDefault();
  });
  const each = (nodes, paint) => {
    for (const node of nodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.dataset.letterColors) paint(node);
      node.querySelectorAll('[data-letter-colors]').forEach(paint);
    }
  };
  const add = (el) => {
    if (painted.has(el) || !el.isConnected) return;
    painted.set(el, el.dataset.letterColors.split(',').map((item) => {
      const [name, start, end] = item.split(' ');
      const range = new StaticRange({ startContainer: el.firstChild, startOffset: Number(start), endContainer: el.firstChild, endOffset: Number(end) });
      CSS.highlights.get(name).add(range);
      return [name, range];
    }));
  };
  const remove = (el) => {
    if (el.isConnected) return;
    painted.get(el)?.forEach(([name, range]) => CSS.highlights.get(name).delete(range));
    painted.delete(el);
  };
  new MutationObserver((changes) => {
    for (const { removedNodes, addedNodes } of changes) {
      each(removedNodes, remove);
      each(addedNodes, add);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

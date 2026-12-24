/**
 * Paints a block of the page onto a canvas, so it can lie on the ground of an island as a
 * texture. The block itself stays in the page, unseen, for clicks, the keyboard and screen
 * readers. Only what the panels use is supported: words, icons, and boxes with stepped corners.
 */
export function paint(node, canvas, k) {
  const w = node.offsetWidth;
  const h = node.offsetHeight;
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const c = canvas.getContext('2d');
  c.setTransform(k, 0, 0, k, 0, 0);
  c.textBaseline = 'alphabetic';
  // measure it untilted
  const tilt = node.style.transform;
  node.style.transform = 'none';
  const o = node.getBoundingClientRect();
  walk(node);
  node.style.transform = tilt;
  return canvas;

  function walk(el) {
    if (el.matches('.sr, .part:not(.is-on)')) return;
    const s = getComputedStyle(el);
    if (s.display === 'none') return;
    const r = el.getBoundingClientRect();
    const x = r.left - o.left;
    const y = r.top - o.top;
    if (el.tagName === 'svg') {
      c.save();
      c.translate(x, y);
      c.scale(r.width / 256, r.height / 256);
      c.fillStyle = s.fill;
      for (const p of el.querySelectorAll('path')) c.fill(new Path2D(p.getAttribute('d')));
      c.restore();
      return;
    }
    if (!/, 0\)$|transparent/.test(s.backgroundColor)) {
      const step = parseFloat(s.getPropertyValue('--step')) * parseFloat(s.fontSize) || 0;
      const low = parseFloat(s.borderBottomWidth) || 0;
      const lit = el.matches(':focus-visible');
      if (lit) box(x - step, y - step, r.width + step * 2, r.height + step * 2, step, '#fff');
      if (low) box(x, y, r.width, r.height, step, s.borderBottomColor);
      box(x, y, r.width, r.height - low, step, s.backgroundColor);
    }
    for (const n of el.childNodes) {
      if (n.nodeType === 1) walk(n);
      else if (n.nodeType === 3) words(n, s);
    }
  }
  function box(x, y, bw, bh, p, color) {
    c.fillStyle = color;
    c.fillRect(x + p, y, bw - p * 2, bh);
    if (p) c.fillRect(x, y + p, bw, bh - p * 2);
  }
  // word by word, where the browser put them
  function words(n, s) {
    c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    c.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
    c.fillStyle = s.color;
    const up = c.measureText('x').fontBoundingBoxAscent;
    const at = document.createRange();
    for (const m of n.data.matchAll(/\S+/g)) {
      at.setStart(n, m.index);
      at.setEnd(n, m.index + m[0].length);
      const lines = at.getClientRects();
      const r = lines[0];
      if (!r) continue;
      if (lines.length < 2) {
        c.fillText(m[0], r.left - o.left, r.top - o.top + up);
        continue;
      }
      // a long address broken over two lines
      for (let i = 0; i < m[0].length; i++) {
        at.setStart(n, m.index + i);
        at.setEnd(n, m.index + i + 1);
        const q = at.getBoundingClientRect();
        c.fillText(m[0][i], q.left - o.left, q.top - o.top + up);
      }
    }
  }
}

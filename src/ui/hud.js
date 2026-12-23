import { ISLANDS, SITE, SKILLS } from '../content.js';
import { icon } from './icons.js';
import { resumeHTML } from './resume.js';

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** All flat text and controls. Panels are pinned to their island and slide with it. */
export class Hud {
  constructor(ctx, go) {
    this.ctx = ctx;
    this.go = go;
    this.isles = [];
    this.cur = -1;
    this.main = document.getElementById('isles');
    this.bar = document.getElementById('bar');
    this.tip = document.getElementById('tip');
    this.live = document.getElementById('live');
    this.buildTop();
    ISLANDS.forEach((d, i) => this.buildIsle(d, i));
    this.buildBar();
    this.buildResume();

    // every button gets the same small sounds
    document.addEventListener('pointerover', (e) => {
      const b = e.target.closest?.('button, a, .chip');
      if (b && b !== this.over) {
        this.over = b;
        if (e.pointerType !== 'touch') ctx.audio.hover(+b.dataset.note || 0);
      } else if (!b) this.over = null;
    });
    document.addEventListener('click', (e) => e.target.closest?.('button, a') && ctx.audio.click());
  }

  buildTop() {
    const b = document.getElementById('sound');
    const paint = () => {
      const on = this.ctx.audio.on;
      b.innerHTML = on ? icon.soundOn : icon.soundOff;
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? 'Sound on' : 'Sound off';
    };
    b.addEventListener('click', () => {
      this.ctx.audio.toggle();
      paint();
    });
    paint();
    this.plate = document.getElementById('plate');
    this.plate.addEventListener('click', (e) => {
      e.preventDefault();
      this.go(0);
    });
  }

  buildIsle(d, i) {
    const s = el('section', `isle isle--${d.id}${this.ctx.stage.portrait ? '' : ' is-wait'}`);
    s.id = d.id;
    s.setAttribute('aria-labelledby', `${d.id}-h`);
    // the 3D lettering is a picture as far as assistive tech is concerned, so repeat it here
    const h = el(i ? 'h2' : 'h1', 'sr', esc(i ? d.title.join(' ') : `${SITE.name}, ${SITE.role.join(' ')}`));
    h.id = `${d.id}-h`;
    s.append(h);
    const isle = { d, s, i, items: [], part: 0, tabs: [], bodies: [], shown: false };
    this.isles.push(isle);

    if (d.id === 'home') this.homePanel(isle);
    else if (d.skills) this.skillPanel(isle);
    else if (d.contact) this.contactPanel(isle);
    else if (d.id === 'experience') this.cardSet(isle);
    else this.tabPanel(isle);
    this.main.append(s);
  }

  add(isle, node, key) {
    node.classList.add('pin');
    node.dataset.ui = '';
    isle.s.append(node);
    isle.items.push({ node, key });
    return node;
  }

  homePanel(isle) {
    const { d } = isle;
    const p = el('div', 'panel pix', `<h2 class="${this.ctx.stage.portrait ? 'panel__h' : 'sr'}">${esc(d.heading)}</h2><p>${esc(d.body)}</p>`);
    const b = el('button', 'btn btn--main pix', `${icon.file}<span>View resume</span>`);
    b.type = 'button';
    b.addEventListener('click', () => this.openResume());
    p.append(b);
    this.add(isle, p, 'panel');
    // keyboard route to the picture boards
    const k = el('div', 'boards', `<button type="button" class="btn btn--sq pix" aria-label="Previous photo">${icon.left}</button><p class="boards__cap" aria-live="polite"></p><button type="button" class="btn btn--sq pix" aria-label="Next photo">${icon.right}</button>`);
    this.boards = k;
    const [l, r] = k.querySelectorAll('button');
    l.addEventListener('click', () => this.carousel?.turn(-1));
    r.addEventListener('click', () => this.carousel?.turn(1));
    this.add(isle, k, 'boards');
  }

  linkCarousel(c) {
    this.carousel = c;
    const cap = this.boards.querySelector('.boards__cap');
    const show = (it) => (cap.textContent = it.caption);
    c.onTurn = show;
    show(c.items[c.i]);
  }

  tabPanel(isle) {
    const { d } = isle;
    const p = el('div', 'panel pix');
    p.append(el('p', 'panel__h', esc(d.heading)), el('p', 'panel__meta', esc(d.meta)));
    const tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', d.nav);
    const stack = el('div', 'stack');
    d.parts.forEach((q, k) => {
      const t = el('button', 'chip', esc(q.tab));
      t.type = 'button';
      t.id = `${d.id}-t${k}`;
      t.dataset.note = k;
      t.setAttribute('role', 'tab');
      t.setAttribute('aria-controls', `${d.id}-p${k}`);
      t.addEventListener('click', () => this.select(isle.i, k, true));
      t.addEventListener('pointerenter', () => this.ctx.onChip?.(isle.i, k, true));
      t.addEventListener('pointerleave', () => this.ctx.onChip?.(isle.i, k, false));
      t.addEventListener('keydown', (e) => {
        const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!n) return;
        e.preventDefault();
        const j = (k + n + d.parts.length) % d.parts.length;
        this.select(isle.i, j, true);
        isle.tabs[j].focus();
      });
      const b = el('div', 'part', `${q.stat ? `<p class="stat"><strong>${esc(q.stat)}</strong> ${esc(q.unit)}</p>` : ''}<p>${esc(q.body)}</p>`);
      b.id = `${d.id}-p${k}`;
      b.setAttribute('role', 'tabpanel');
      b.setAttribute('aria-labelledby', t.id);
      tabs.append(t);
      stack.append(b);
      isle.tabs.push(t);
      isle.bodies.push(b);
    });
    p.append(tabs, stack);
    this.add(isle, p, 'panel');
    this.select(isle.i, 0);
  }

  /** Three short cards, each floating by its own raft. */
  cardSet(isle) {
    const { d } = isle;
    d.parts.forEach((q, k) => {
      const c = el('div', 'panel panel--card pix', `<h3 class="panel__h">${esc(q.tab)}</h3><p>${esc(q.body)}</p>`);
      if (q.go) {
        const to = ISLANDS.findIndex((x) => x.id === q.go);
        const b = el('button', 'btn pix', '<span>See the drone work</span>');
        b.type = 'button';
        b.addEventListener('click', () => this.go(to));
        c.append(b);
      }
      c.addEventListener('pointerenter', () => this.ctx.onChip?.(isle.i, k, true));
      c.addEventListener('pointerleave', () => this.ctx.onChip?.(isle.i, k, false));
      this.add(isle, c, `card${k}`);
    });
  }

  /** On wide screens each crop row gets its own label; on phones it becomes one list. */
  skillPanel(isle) {
    if (this.ctx.stage.portrait) {
      const p = el('div', 'panel pix panel--skills');
      SKILLS.forEach((g) => {
        const s = el('div', 'sk', `<h3>${esc(g.label)}</h3>`);
        const ul = el('ul');
        g.items.forEach((it) => ul.append(el('li', '', `<span>${esc(it.name)}</span><span class="pips" role="img" aria-label="${it.level} of 10">${'<i></i>'.repeat(it.level)}</span>`)));
        s.append(ul);
        p.append(s);
      });
      this.add(isle, p, 'panel');
      return;
    }
    SKILLS.forEach((g, a) => {
      const h = el('h3', 'tag tag--head', esc(g.label));
      this.add(isle, h, `g${a}`);
      g.items.forEach((it, b) => {
        const t = el('p', 'tag', `${esc(it.name)}<span class="sr">, ${it.level} of 10</span>`);
        this.add(isle, t, `g${a}r${b}`);
      });
    });
  }

  contactPanel(isle) {
    const { d } = isle;
    const p = el('div', 'panel pix panel--contact', `<p class="panel__h">${esc(d.body)}</p>`);
    const row = (href, ic, label, sub, note) => {
      const a = el(href ? 'a' : 'button', `row pix${note === 0 ? ' row--main' : ''}`, `${ic}<span><strong>${label}</strong><small>${esc(sub)}</small></span>`);
      if (href) a.href = href;
      else a.type = 'button';
      a.dataset.note = note;
      a.addEventListener('pointerenter', () => this.ctx.onChip?.(isle.i, note, true));
      a.addEventListener('pointerleave', () => this.ctx.onChip?.(isle.i, note, false));
      p.append(a);
      return a;
    };
    row(`mailto:${SITE.email}`, icon.mail, 'Email me', SITE.email, 0);
    const g = row(SITE.github, icon.github, 'GitHub', SITE.github.replace('https://', ''), 1);
    g.target = '_blank';
    g.rel = 'noopener';
    row('', icon.file, 'View resume', 'Opens here, ready to print', 2).addEventListener('click', () => this.openResume());
    this.add(isle, p, 'panel');
  }

  buildBar() {
    this.slots = ISLANDS.map((d, i) => {
      const a = el('a', 'slot', `<span class="slot__pic" style="--i: ${i}"></span><span class="slot__name">${esc(d.nav)}</span>`);
      a.href = `#${d.id}`;
      a.dataset.note = i;
      a.setAttribute('aria-label', d.nav);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        this.go(i);
      });
      this.bar.append(a);
      return a;
    });
  }
  collect(i) {
    this.slots[i].classList.add('is-met');
    this.live.textContent = `${ISLANDS[i].creature} is following you.`;
  }

  select(i, k, fromUi = false) {
    const isle = this.isles[i];
    if (!isle?.tabs.length || (isle.part === k && isle.bodies[k].classList.contains('is-on'))) {
      if (fromUi) this.ctx.onPart?.(i, k);
      return;
    }
    isle.part = k;
    isle.tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(j === k));
      t.tabIndex = j === k ? 0 : -1;
      isle.bodies[j].classList.toggle('is-on', j === k);
    });
    if (fromUi) this.ctx.onPart?.(i, k);
  }

  setCurrent(i) {
    if (i === this.cur) return;
    this.cur = i;
    this.slots.forEach((s, j) => {
      s.classList.toggle('is-on', j === i);
      if (j === i) s.setAttribute('aria-current', 'true');
      else s.removeAttribute('aria-current');
    });
    this.plate.classList.toggle('is-in', i > 0);
    document.documentElement.dataset.isle = ISLANDS[i].id;
  }

  // ---- resume ----------------------------------------------------------------------

  buildResume() {
    const d = (this.dialog = document.getElementById('resume'));
    d.setAttribute('aria-label', 'Resume');
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
    d.addEventListener('close', () => {
      this.ctx.scroll.start();
      this.ctx.audio.paper(0.4);
    });
  }
  writeResume() {
    if (this.dialog.firstChild) return;
    this.dialog.innerHTML = `<div class="cv pix"><div class="cv__bar">
        <a class="btn btn--main pix" href="./resume.html?print" target="_blank" rel="noopener">${icon.print}<span>Print or save</span></a>
        <button class="btn btn--sq pix" type="button" aria-label="Close resume" data-close>${icon.close}</button>
      </div><div class="cv__page" tabindex="0" data-lenis-prevent>${resumeHTML({ h: 2 })}</div></div>`;
  }
  openResume() {
    if (SITE.resumeFile) {
      window.open(SITE.resumeFile, '_blank', 'noopener');
      return;
    }
    this.writeResume();
    this.ctx.scroll.stop();
    this.ctx.audio.paper();
    this.dialog.showModal();
    this.dialog.querySelector('.cv__page').scrollTop = 0;
  }

  // ---- per frame ---------------------------------------------------------------------

  /** Work out where the pinned elements of some islands sit relative to them. */
  layout(world, which) {
    const { stage } = this.ctx;
    const k = stage.ppu;
    const all = [];
    // first change widths, then measure everything, then place it: the page is laid out once
    for (const i of which) {
      const { def, built } = world.islands[i];
      // on wide screens an island's text waits until the island is there
      if (!built && !stage.portrait) continue;
      this.isles[i].s.classList.remove('is-wait');
      for (const it of this.isles[i].items) {
        const a = def.pins?.[it.key];
        it.node.classList.toggle('is-off', !stage.portrait && !a);
        if (stage.portrait || !a) continue;
        it.node.style.setProperty('--w', a.w ? `${(a.w * k).toFixed(1)}px` : '');
        it.node.dataset.at = a.at || 'tl';
        all.push({ it, a, f: def.focus });
      }
    }
    if (!all.length) return;
    const floor = this.bar.offsetTop;
    for (const o of all) {
      o.w = o.it.node.offsetWidth;
      o.h = o.it.node.offsetHeight;
    }
    for (const { it, a, f, w, h } of all) {
      const x = (a.x * stage.right.x + a.z * stage.right.z) * k;
      const y = -(a.x * stage.upv.x + (a.y || 0) * stage.upv.y + a.z * stage.upv.z) * k;
      // a panel never slides under the island bar, whatever the window size
      const rest = stage.height / 2 + (f[0] * stage.upv.x + f[1] * stage.upv.z) * k;
      const over = a.at ? 0 : Math.max(0, rest + y + h + 20 - floor);
      it.node.style.top = `${(y - over).toFixed(1)}px`;
      const side = stage.width / 2 - (f[0] * stage.right.x + f[1] * stage.right.z) * k + x + w + 14 - stage.width;
      it.node.style.left = `${(x - (a.at ? 0 : Math.max(0, side))).toFixed(1)}px`;
    }
  }

  update(world) {
    const { stage } = this.ctx;
    this.isles.forEach((isle, i) => {
      const isl = world.islands[i];
      if (!isl) return;
      const show = isl.near && isl.ready();
      if (show !== isle.shown) {
        isle.shown = show;
        isle.s.classList.toggle('is-in', show);
      }
      if (!isl.near) return;
      const p = stage.project(isl.group.position, _p);
      // on phones it is docked under the island, full width
      const to = stage.portrait ? `translate3d(0, ${(p.y + isl.dock * stage.ppu).toFixed(1)}px, 0)` : `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      if (to !== isle.to) isle.s.style.transform = isle.to = to;
    });
    if (this.tipOn) {
      const { x, y } = this.ctx.pointer;
      this.tip.style.transform = `translate3d(${Math.min(x, stage.width - 90).toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
    }
  }

  /** Height of an island's docked text on phones, in pixels. */
  dockHeight(i) {
    return this.isles[i].items.reduce((h, it) => h + it.node.offsetHeight + 22, 0);
  }

  label(text) {
    this.tipOn = !!text;
    this.tip.classList.toggle('is-in', !!text);
    if (text) this.tip.firstElementChild.textContent = text;
  }
}
const _p = { x: 0, y: 0 };
export { SKILLS };

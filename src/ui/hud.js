import { ISLANDS, SITE, SKILLS } from '../content.js';
import { icon } from './icons.js';
import { paint } from './paint.js';
import { resumeHTML } from './resume.js';

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * All text and controls. On wide screens a panel lies on the ground of its island: the page
 * holds the real thing, unseen and tilted to match, and a painted copy is drawn in the scene.
 * On small screens the panels stand upright instead.
 */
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
    const show = () => {
      const on = this.ctx.audio.on;
      b.innerHTML = on ? icon.soundOn : icon.soundOff;
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? 'Sound on' : 'Sound off';
    };
    b.addEventListener('click', () => {
      this.ctx.audio.toggle();
      show();
    });
    show();
    this.motionButton();
    this.plate = document.getElementById('plate');
    this.plate.addEventListener('click', (e) => {
      e.preventDefault();
      this.go(0);
    });
  }

  /** Shown to visitors whose system asks for less motion, so they can still choose the full version. */
  motionButton() {
    const b = document.getElementById('motion');
    const show = () => {
      const text = this.ctx.reduced ? 'More motion' : 'Less motion';
      b.innerHTML = `${this.ctx.reduced ? icon.play : icon.pause}<span>${text}</span>`;
      b.title = text; // small screens only show the icon
      b.setAttribute('aria-label', text);
    };
    b.hidden = !this.ctx.reduced && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    b.addEventListener('click', () => {
      this.ctx.setMotion(this.ctx.reduced);
      show();
    });
    show();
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
    else if (d.rafts) this.raftPanel(isle);
    else this.tabPanel(isle);
    this.main.append(s);
  }

  add(isle, node, key) {
    node.classList.add('pin');
    node.dataset.ui = '';
    isle.s.append(node);
    const it = { node, key, board: null };
    isle.items.push(it);
    // anything that changes how it looks means painting it again
    for (const e of ['pointerover', 'pointerout', 'pointerdown', 'pointerup', 'focusin', 'focusout']) node.addEventListener(e, () => (it.stale = true));
    node.addEventListener('focusin', () => this.reveal(isle, it));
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

  /** One project at a time. The rafts in the scene are the list, the buttons go round it. */
  raftPanel(isle) {
    const { d } = isle;
    const p = el('div', 'panel pix panel--rafts');
    const head = el('div', 'panel__top');
    head.setAttribute('aria-live', 'polite');
    isle.head = el('h3', 'panel__h');
    isle.meta = el('p', 'panel__meta');
    head.append(isle.head);
    const stack = el('div', 'stack');
    for (const q of d.parts) {
      const b = el('div', 'part', `${q.stat ? `<p class="stat"><strong>${esc(q.stat)}</strong> ${esc(q.unit)}</p>` : ''}<p>${esc(q.body)}</p>`);
      stack.append(b);
      isle.bodies.push(b);
    }
    const row = el('div', 'turn');
    const turn = (by) => this.select(isle.i, (isle.part + by + d.parts.length) % d.parts.length, true);
    for (const [by, ic, text] of [[-1, icon.left, 'Previous project'], [1, icon.right, 'Next project']]) {
      const b = el('button', 'btn btn--sq pix', ic);
      b.type = 'button';
      b.setAttribute('aria-label', text);
      b.addEventListener('click', () => turn(by));
      row.append(b);
    }
    isle.link = el('a', 'btn btn--main pix', '<span></span>');
    isle.link.target = '_blank';
    isle.link.rel = 'noopener';
    row.append(isle.link);
    p.append(head, isle.meta, stack, row);
    p.addEventListener('keydown', (e) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      turn(by);
    });
    this.add(isle, p, 'panel');
    this.select(isle.i, 0);
  }

  /** One card per stop along the way. */
  cardSet(isle) {
    const { d } = isle;
    d.parts.forEach((q, k) => {
      const c = el('div', 'panel panel--card pix', `<h3 class="panel__h">${esc(q.tab)}</h3><p class="panel__meta">${esc(q.fact)}</p><p>${esc(q.body)}</p>`);
      if (q.go) {
        const to = ISLANDS.findIndex((x) => x.id === q.go);
        const b = el('button', 'btn pix', '<span>See the drone</span>');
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
      const t = el('div', 'tags', `<h3>${esc(g.label)}</h3>${g.items.map((it) => `<p>${esc(it.name)}<span class="sr">, ${it.level} of 10</span></p>`).join('')}`);
      this.add(isle, t, `g${a}`);
    });
  }

  contactPanel(isle) {
    const { d } = isle;
    const { portrait } = this.ctx.stage;
    const p = el('div', 'panel pix panel--contact', `<p class="panel__h">${esc(d.body)}</p>`);
    const row = (href, ic, label, sub, note) => {
      const a = el(href ? 'a' : 'button', `row pix${note === 0 ? ' row--main' : ''}`, `${ic}<span><strong>${label}</strong><small>${esc(sub)}</small></span>`);
      if (href) a.href = href;
      else a.type = 'button';
      a.dataset.note = note;
      a.addEventListener('pointerenter', () => this.ctx.onChip?.(isle.i, note, true));
      a.addEventListener('pointerleave', () => this.ctx.onChip?.(isle.i, note, false));
      if (portrait) p.append(a);
      else this.add(isle, a, `row${note}`);
      return a;
    };
    row(`mailto:${SITE.email}`, icon.mail, 'Email me', SITE.email, 0);
    const g = row(SITE.github, icon.github, 'GitHub', SITE.github.replace('https://', ''), 1);
    g.target = '_blank';
    g.rel = 'noopener';
    row('', icon.file, 'View resume', 'Opens here, ready to print', 2).addEventListener('click', () => this.openResume());
    if (portrait) this.add(isle, p, 'panel');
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
  collect(i, quiet) {
    this.slots[i].classList.add('is-met');
    if (ISLANDS[i].contact) this.live.textContent = 'All the creatures gather around a campfire.';
    else if (!quiet) this.live.textContent = `${ISLANDS[i].creature} is following you.`;
  }

  select(i, k, fromUi = false) {
    const isle = this.isles[i];
    if (!isle?.bodies.length || (isle.part === k && isle.bodies[k].classList.contains('is-on'))) {
      if (fromUi) this.ctx.onPart?.(i, k);
      return;
    }
    isle.part = k;
    isle.tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(j === k));
      t.tabIndex = j === k ? 0 : -1;
    });
    isle.bodies.forEach((b, j) => b.classList.toggle('is-on', j === k));
    if (isle.head) {
      const { tab, meta, link } = isle.d.parts[k];
      isle.head.textContent = tab;
      isle.meta.textContent = meta;
      isle.link.hidden = !link;
      if (link) {
        isle.link.href = link.href;
        isle.link.firstChild.textContent = link.text;
      }
    }
    isle.items[0].stale = true;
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
    const { right: r, upv: u, flat } = stage;
    const all = [];
    // first change widths, then measure everything, then place it: the page is laid out once
    for (const i of which) {
      const { def, built } = world.islands[i];
      // on wide screens an island's text waits until the island is there
      if (!built && !stage.portrait) continue;
      this.isles[i].s.classList.remove('is-wait');
      for (const it of this.isles[i].items) {
        const a = def.pins?.[it.key];
        const { node } = it;
        node.classList.toggle('is-off', !stage.portrait && !a);
        if (stage.portrait || !a) continue;
        node.style.setProperty('--w', a.w ? `${(a.w * k).toFixed(1)}px` : '');
        const lies = flat && !!a.d;
        node.classList.toggle('is-flat', lies);
        it.board = world.islands[i].boards[it.key] ?? null;
        if (it.board) it.board.painted &&= lies;
        it.stale = lies;
        node.style.transform = '';
        if (!lies && !a.bare) {
          all.push({ it, a, f: def.end && a.z * 2 > def.focus[1] + def.end[1] ? def.end : def.focus });
          continue;
        }
        // tilt it the way the camera sees the ground
        node.style.setProperty('--h', `${(a.d * k).toFixed(1)}px`);
        node.style.setProperty('--f', a.fs);
        node.style.setProperty('--row', `${((a.row ?? 0) * k).toFixed(2)}px`);
        const y = it.board ? it.board.top : a.y || 0;
        const tx = (a.x * r.x + a.z * r.z) * k;
        const ty = -(a.x * u.x + y * u.y + a.z * u.z) * k;
        node.style.left = node.style.top = '0';
        node.style.transform = `matrix(${[r.x, -u.x, r.z, -u.z, tx, ty].map((v) => v.toFixed(4))})`;
      }
    }
    if (!all.length) return;
    // the bar lies along the bottom, or stands on the right on a phone held sideways
    const { bar } = this;
    const upright = bar.offsetHeight > bar.offsetWidth;
    const floor = upright ? stage.height + 4 : bar.offsetTop;
    const edge = upright ? bar.offsetLeft : stage.width;
    for (const o of all) {
      o.w = o.it.node.offsetWidth;
      o.h = o.it.node.offsetHeight;
    }
    for (const o of all) {
      const { it, a, f, w, h } = o;
      const x = (a.x * stage.right.x + a.z * stage.right.z) * k;
      const y = -(a.x * stage.upv.x + (a.y || 0) * stage.upv.y + a.z * stage.upv.z) * k;
      // a panel never slides under the island bar, whatever the window size
      const rest = stage.height / 2 + (f[0] * stage.upv.x + f[1] * stage.upv.z) * k;
      const over = Math.max(0, rest + y + h + 20 - floor);
      o.y = y - over;
      const side = stage.width / 2 - (f[0] * stage.right.x + f[1] * stage.right.z) * k + x + w + 14 - edge;
      o.x = x - Math.max(0, side);
    }
    // from the bottom up, each one makes room for those below it
    all.sort((a, b) => b.y + b.h - a.y - a.h);
    all.forEach((o, i) => {
      for (const q of all.slice(0, i)) if (q.f === o.f && o.x < q.x + q.w && q.x < o.x + o.w) o.y = Math.min(o.y, q.y - o.h - 16);
      o.it.node.style.top = `${o.y.toFixed(1)}px`;
      o.it.node.style.left = `${o.x.toFixed(1)}px`;
    });
  }

  /** Bring something on a long island into view when the keyboard reaches it. */
  reveal(isle, it) {
    const { world, scroll } = this.ctx;
    const { def } = world.islands[isle.i];
    const a = def.pins?.[it.key];
    if (!def.end || !a?.d || !it.node.querySelector(':focus-visible')) return;
    const f = (a.z + a.d / 2 - def.focus[1]) / (def.end[1] - def.focus[1]);
    scroll.to(scroll.first[isle.i] + Math.min(1, Math.max(0, f)));
  }

  /** Paint one panel again if it has changed. */
  repaint(isle) {
    const it = isle.items.find((o) => o.stale && o.board);
    if (!it) return;
    it.stale = false;
    const { node, board } = it;
    const k = Math.min(1600 / node.offsetWidth, Math.max(1.3, this.ctx.stage.maxDpr * 1.4));
    board.picture.image = paint(node, (it.canvas ??= document.createElement('canvas')), k);
    board.painted = true;
  }

  update(world) {
    const { stage } = this.ctx;
    this.isles.forEach((isle, i) => {
      const isl = world.islands[i];
      if (!isl) return;
      // upright panels belong to the island in front only; flat ones and docked ones stay with theirs
      const show = isl.near && isl.ready() && (stage.flat || stage.portrait || i === this.cur);
      if (show !== isle.shown) {
        isle.shown = show;
        isle.s.classList.toggle('is-in', show);
      }
      if (!isl.near) return;
      if (stage.flat && isl.built) this.repaint(isle);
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

  /** Name what is under the pointer. Asked every frame, since the photos turn while pointed at. */
  label(text) {
    if (text === this.said) return;
    this.said = text;
    this.tipOn = !!text;
    this.tip.classList.toggle('is-in', !!text);
    if (text) this.tip.firstElementChild.textContent = text;
  }
}
const _p = { x: 0, y: 0 };
export { SKILLS };

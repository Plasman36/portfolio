import { SITE, STATIONS } from '../content.js';
import { clamp, ease } from '../core/utils.js';
import iconSoundOn from '@phosphor-icons/core/assets/bold/speaker-high-bold.svg?raw';
import iconSoundOff from '@phosphor-icons/core/assets/bold/speaker-slash-bold.svg?raw';
import iconCopy from '@phosphor-icons/core/assets/bold/copy-bold.svg?raw';
import iconCheck from '@phosphor-icons/core/assets/bold/check-bold.svg?raw';
import iconMail from '@phosphor-icons/core/assets/bold/envelope-simple-bold.svg?raw';
import iconArrow from '@phosphor-icons/core/assets/bold/arrow-up-right-bold.svg?raw';

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Wrap each word so titles can rise out of a clipping mask, one word after another. */
function splitWords(text) {
  return text
    .split(' ')
    .map((w, i) => `<span class="w" style="--w:${i}"><span>${esc(w)}</span></span>`)
    .join(' ');
}

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#/+=';

/** True when the visitor (or their system) asked for calm motion. */
const calm = () => document.documentElement.classList.contains('is-reduced');

/** Decode-style reveal for monospaced labels (fixed width, so nothing reflows). */
function scramble(node, text, duration = 700) {
  const start = performance.now();
  cancelAnimationFrame(node._raf);
  if (calm()) {
    node.textContent = text;
    return;
  }
  const step = (now) => {
    const k = clamp((now - start) / duration);
    const solved = Math.floor(k * text.length);
    let out = text.slice(0, solved);
    for (let i = solved; i < text.length; i++) {
      const ch = text[i];
      out += ch === ' ' || ch === ',' ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    node.textContent = out;
    if (k < 1) node._raf = requestAnimationFrame(step);
  };
  node._raf = requestAnimationFrame(step);
}

function statMarkup(s) {
  return `<div class="stat"><span class="stat__value" data-value="${s.value}" data-prefix="${esc(s.prefix || '')}" data-suffix="${esc(s.suffix || '')}">${esc(s.prefix || '')}${s.value}${s.suffix ? `<small>${esc(s.suffix.trim())}</small>` : ''}</span><span class="stat__label">${esc(s.label)}</span></div>`;
}

function groupsMarkup(groups) {
  return `<div class="groups">${groups
    .map(
      (g) =>
        `<div class="group"><p class="group__label">${esc(g.label)}</p><ul class="group__items">${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`
    )
    .join('')}</div>`;
}

export class Hud {
  constructor({ onNav, onSound, onTick }) {
    this.root = document.getElementById('hud');
    this.rail = document.getElementById('rail');
    this.telemetry = document.getElementById('telemetry');
    this.soundBtn = document.getElementById('sound-toggle');
    this.onNav = onNav;
    this.onSound = onSound;
    this.onTick = onTick || (() => {});
    this.beats = [];
    this.enabled = false;
    this.activeStation = -1;
    this.build();
  }

  build() {
    const contactIndex = STATIONS.length - 1;
    STATIONS.forEach((station, k) => {
      station.beats.forEach((b) => {
        const node = el('section', `beat beat--${b.kind}${b.small ? ' beat--small' : ''}`);
        node.dataset.pos = b.pos;
        if (b.kind === 'contact') node.id = 'contact';
        let i = 0;
        const push = (child) => {
          child.style.setProperty('--i', i++);
          node.appendChild(child);
          return child;
        };

        if (b.kind === 'hero') {
          // The 3D letters are the visible headline; this one is for assistive tech and search.
          node.appendChild(el('h1', 'sr-only', esc(b.title)));
          push(el('p', 'beat__body', esc(b.body)));
          const actions = push(el('div', 'beat__actions'));
          const cta = el('a', 'btn btn--primary', `Get in touch`);
          cta.href = '#contact';
          cta.addEventListener('click', (e) => {
            e.preventDefault();
            this.onNav(contactIndex);
          });
          actions.appendChild(cta);
        } else if (b.kind === 'contact') {
          const h = push(el('h2', 'beat__title', splitWords(b.title)));
          h.setAttribute('aria-label', b.title);
          push(el('p', 'beat__body', esc(b.body)));
          const actions = push(el('div', 'beat__actions'));
          const mail = el('a', 'btn btn--primary', `${iconMail}<span>${esc(SITE.email)}</span>`);
          mail.href = `mailto:${SITE.email}`;
          const copy = el('button', 'btn', `${iconCopy}<span>Copy address</span>`);
          copy.type = 'button';
          copy.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(SITE.email);
              copy.innerHTML = `${iconCheck}<span>Copied</span>`;
              this.onTick('confirm');
              setTimeout(() => (copy.innerHTML = `${iconCopy}<span>Copy address</span>`), 1800);
            } catch {
              location.href = `mailto:${SITE.email}`;
            }
          });
          actions.append(mail, copy);
          if (SITE.phone) push(el('p', 'beat__body', esc(SITE.phone)));
          push(el('p', 'beat__foot', `${SITE.year} ${esc(SITE.name)}. Every model, motion and sound here is generated in code.`));
        } else {
          if (b.stats) push(el('div', 'beat__stats', b.stats.map(statMarkup).join('')));
          if (b.title) {
            const h = push(el('h2', 'beat__title', splitWords(b.title)));
            h.setAttribute('aria-label', b.title);
          }
          if (b.meta) {
            const m = push(el('p', 'beat__meta', esc(b.meta)));
            m.dataset.text = b.meta;
          }
          if (b.body) push(el('p', 'beat__body', esc(b.body)));
          if (b.groups) push(el('div', '', groupsMarkup(b.groups)));
          if (b.hint) push(el('p', 'beat__hint', esc(b.hint)));
        }

        this.root.appendChild(node);
        this.beats.push({ node, k, at: b.at, on: false, kind: b.kind });
      });

      // rail item
      const item = el('button', 'rail__item', esc(station.nav));
      item.type = 'button';
      item.style.setProperty('--len', station.len);
      item.addEventListener('click', () => this.onNav(k));
      item.addEventListener('pointerenter', () => this.onTick('tick'));
      this.rail.appendChild(item);
    });
    this.railItems = [...this.rail.children];

    this.soundBtn.addEventListener('click', () => this.onSound());
    document.getElementById('contact-link').addEventListener('click', (e) => {
      e.preventDefault();
      this.onNav(contactIndex);
    });
    document.getElementById('mark').addEventListener('click', (e) => {
      e.preventDefault();
      this.onNav(0);
    });
    for (const b of document.querySelectorAll('.btn, .top__link, .icon-btn')) {
      b.addEventListener('pointerenter', () => this.onTick('tick'));
    }
    this.setSound(false);
  }

  setSound(on) {
    this.soundBtn.innerHTML = on ? iconSoundOn : iconSoundOff;
    this.soundBtn.setAttribute('aria-pressed', String(on));
    this.soundBtn.setAttribute('aria-label', on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
  }

  countUp(node) {
    const target = Number(node.dataset.value);
    const prefix = node.dataset.prefix || '';
    const suffix = (node.dataset.suffix || '').trim();
    const start = performance.now();
    cancelAnimationFrame(node._raf);
    const still = calm();
    const step = (now) => {
      const k = still ? 1 : clamp((now - start) / 1300);
      const v = Math.round(target * ease.outExpo(k));
      node.innerHTML = `${esc(prefix)}${v}${suffix ? `<small>${esc(suffix)}</small>` : ''}`;
      if (k < 1) node._raf = requestAnimationFrame(step);
    };
    node._raf = requestAnimationFrame(step);
  }

  /** u: line position. Called every frame; only touches the DOM when something changes. */
  update(u, speed) {
    const n = STATIONS.length;
    for (const b of this.beats) {
      const t = u - b.k;
      const on = this.enabled && t >= b.at[0] && t < b.at[1];
      if (on === b.on) continue;
      b.on = on;
      b.node.classList.toggle('is-on', on);
      if (on) {
        this.onTick('reveal');
        for (const v of b.node.querySelectorAll('.stat__value')) this.countUp(v);
        const meta = b.node.querySelector('.beat__meta');
        if (meta) scramble(meta, meta.dataset.text);
      }
    }

    const k = clamp(Math.floor(u), 0, n - 1);
    for (let i = 0; i < n; i++) {
      const fill = clamp(u - i);
      const item = this.railItems[i];
      if (item._fill !== fill) {
        item._fill = fill;
        item.style.setProperty('--fill', fill.toFixed(4));
      }
    }
    if (k !== this.activeStation) {
      this.activeStation = k;
      this.railItems.forEach((item, i) => {
        item.classList.toggle('is-active', i === k);
        if (i === k) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
      });
    }

    const text = speed.toFixed(2);
    if (text !== this._speedText) {
      this._speedText = text;
      this.telemetry.innerHTML = `Line speed <b>${text}</b> m/s`;
    }
  }
}

/** Static, readable version of everything: the fallback and the fast path for busy readers. */
export function renderPlain({ canRun3d = true } = {}) {
  document.documentElement.classList.add('is-plain');
  document.documentElement.classList.remove('is-booting', 'is-locked');
  const root = document.getElementById('hud');
  root.style.position = 'static';
  root.style.pointerEvents = 'auto';
  root.replaceChildren(); // a failed 3D boot may have left its overlays behind
  const wrap = el('div', 'plain');
  const hero = STATIONS[0].beats[0];
  wrap.appendChild(el('h1', 'plain__name', esc(SITE.name)));
  wrap.appendChild(el('p', 'plain__lead', esc(hero.body)));
  const actions = el('div', 'plain__actions');
  const mail = el('a', 'btn btn--primary', `${iconMail}<span>${esc(SITE.email)}</span>`);
  mail.href = `mailto:${SITE.email}`;
  const back = el('a', 'btn', `<span>View the 3D line</span>${iconArrow}`);
  back.href = location.pathname;
  actions.append(mail);
  if (canRun3d) actions.append(back);
  wrap.appendChild(actions);

  STATIONS.slice(1, -1).forEach((station) => {
    const sec = el('section');
    station.beats.forEach((b, i) => {
      if (b.title) sec.appendChild(el(i === 0 ? 'h2' : 'h3', '', esc(b.title)));
      if (b.meta) sec.appendChild(el('p', 'beat__meta', esc(b.meta)));
      if (b.stats) {
        sec.appendChild(
          el(
            'ul',
            'facts',
            b.stats.map((s) => `<li>${esc(s.prefix || '')}${s.value}${esc(s.suffix || '')}<small>${esc(s.label)}</small></li>`).join('')
          )
        );
      }
      if (b.body) sec.appendChild(el('p', '', esc(b.body)));
      if (b.groups) sec.appendChild(el('div', '', groupsMarkup(b.groups)));
    });
    wrap.appendChild(sec);
  });

  const last = STATIONS[STATIONS.length - 1].beats[0];
  const contact = el('section');
  contact.id = 'contact';
  contact.appendChild(el('h2', '', esc(last.title)));
  contact.appendChild(el('p', '', esc(last.body)));
  const link = el('a', 'plain__mail', esc(SITE.email));
  link.href = `mailto:${SITE.email}`;
  const line = el('p');
  line.appendChild(link);
  contact.appendChild(line);
  if (SITE.phone) contact.appendChild(el('p', '', esc(SITE.phone)));
  wrap.appendChild(contact);
  root.appendChild(wrap);
}

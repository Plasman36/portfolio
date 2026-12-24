import { ISLANDS, SITE, SKILLS } from '../content.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const by = (id) => ISLANDS.find((i) => i.id === id);

/** The resume, written from the same text as the islands so the two never disagree. */
export function resumeHTML({ h = 1 } = {}) {
  const H = (n, t) => `<h${n + h - 1}>${esc(t)}</h${n + h - 1}>`;
  const entry = (id, title) => {
    const e = by(id);
    return `<article class="cv__item">
      ${H(3, title)}
      <p class="cv__meta">${esc(e.meta)}</p>
      <ul>${e.parts.map((p) => `<li><strong>${esc(p.tab)}.</strong> ${esc(p.body)}</li>`).join('')}</ul>
    </article>`;
  };
  return `
    <header class="cv__head">
      ${H(1, SITE.name)}
      <p>${esc(SITE.role.join(' '))}, ${esc(SITE.school)}</p>
      <p class="cv__links"><a href="mailto:${esc(SITE.email)}">${esc(SITE.email)}</a> <a href="${esc(SITE.github)}">${esc(SITE.github.replace('https://', ''))}</a></p>
    </header>
    <section>${H(2, 'Education')}
      <article class="cv__item">${H(3, SITE.school)}
      <p class="cv__meta">${esc(SITE.dates)}</p>
      <p>${esc(SITE.degree)}. ${esc(SITE.gpa)}.</p></article>
    </section>
    <section>${H(2, 'Experience')}
      ${entry('ascension', 'Drone Ammunition Lead')}
      ${entry('disc', 'DISC Alloys')}
      ${by('experience').parts.filter((p) => !p.go).map((p) => `<article class="cv__item">${H(3, p.tab)}<p class="cv__meta">${esc(p.fact)}</p><p>${esc(p.body)}</p></article>`).join('')}
    </section>
    <section>${H(2, 'Projects')}
      ${entry('hand', '22-DOF robotic hand')}
      ${entry('duck', 'Duck Game AI')}
      ${by('projects').parts.map((p) => `<article class="cv__item">${H(3, p.tab)}<p class="cv__meta">${esc(p.meta)}</p><p>${esc(p.body)}${p.stat ? ` ${esc(p.stat)} ${esc(p.unit)}.` : ''}${p.link ? ` <a href="${esc(p.link.href)}" target="_blank" rel="noopener">${esc(p.link.text)}</a>` : ''}</p></article>`).join('')}
    </section>
    <section>${H(2, 'Skills')}
      <dl class="cv__skills">${SKILLS.map((g) => `<div><dt>${esc(g.label)}</dt><dd>${g.items.map((i) => esc(i.name)).join(', ')}</dd></div>`).join('')}</dl>
    </section>`;
}

import { iconPaths, type IconName } from './icons';
import { LAYOUTS, BACKGROUNDS, ACCENTS, isSafeLink, isSafeSrc } from './section-shared';

type Block = Record<string, any>;

export interface SectionData {
  title: string;
  description?: string;
  layout: string;
  columns?: number;
  align?: string;
  imageSide?: string;
  background?: string;
  accent?: string;
  blocks?: Block[];
}

// Everything that reaches the page goes through esc(), safeHref(), or safeSrc().
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const pick = (v: unknown, allowed: readonly string[], fallback: string) =>
  allowed.includes(String(v)) ? String(v) : fallback;
const safeHref = (u: unknown) => (typeof u === 'string' && isSafeLink(u) ? u : '');
const safeSrc = (u: unknown) => (typeof u === 'string' && isSafeSrc(u) ? u : '');
const linkAttrs = (u: string) =>
  `href="${esc(u)}"${/^https?:/i.test(u) ? ' target="_blank" rel="noopener noreferrer"' : ''}`;

function paragraphs(t: unknown) {
  return String(t ?? '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function icon(name: unknown) {
  const key = String(name ?? '');
  if (!Object.hasOwn(iconPaths, key)) return '';
  return `<span class="sx-ico"><svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[key as IconName]}</svg></span>`;
}

function content(b: Block): string {
  switch (b.type) {
    case 'heading': {
      const tag = b.level === 'h4' ? 'h4' : 'h3';
      return b.text ? `<${tag} class="sx-heading">${esc(b.text)}</${tag}>` : '';
    }
    case 'text':
      return paragraphs(b.text);
    case 'image': {
      const s = safeSrc(b.src);
      return s
        ? `<figure class="sx-fig reveal"><img src="${esc(s)}" alt="${esc(b.alt)}" loading="lazy">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>`
        : '';
    }
    case 'button': {
      const u = safeHref(b.url);
      return u && b.label
        ? `<a class="btn ${b.style === 'ghost' ? 'btn-ghost' : 'btn-primary'}" ${linkAttrs(u)}>${esc(b.label)}</a>`
        : '';
    }
    default:
      return '';
  }
}

function card(b: Block) {
  const img = safeSrc(b.image);
  const u = safeHref(b.link);
  return `<article class="card sx-card reveal">${img ? `<img src="${esc(img)}" alt="${esc(b.title)}" loading="lazy">` : ''}${icon(b.icon)}<h3>${esc(b.title)}</h3>${b.subtitle ? `<p class="sx-sub">${esc(b.subtitle)}</p>` : ''}${b.description ? `<p>${esc(b.description)}</p>` : ''}${u ? `<a class="sx-link" ${linkAttrs(u)}>${esc(b.linkLabel || 'Learn more')}</a>` : ''}</article>`;
}

function tool(b: Block) {
  const logo = safeSrc(b.logo);
  const first = esc(String(b.name ?? '?').slice(0, 1).toUpperCase());
  return `<div class="card sx-tool reveal">${logo ? `<img class="sx-logo" src="${esc(logo)}" alt="" loading="lazy">` : `<span class="sx-initial" aria-hidden="true">${first}</span>`}<h3>${esc(b.name)}</h3>${b.category ? `<span class="tag tag-sky">${esc(b.category)}</span>` : ''}${b.description ? `<p>${esc(b.description)}</p>` : ''}${b.level ? `<span class="tag">${esc(b.level)}</span>` : ''}</div>`;
}

const stat = (b: Block) =>
  `<div class="card sx-stat reveal">${icon(b.icon)}<div class="sx-stat-value">${esc(b.value)}</div><p>${esc(b.label)}</p></div>`;

const event = (b: Block) =>
  `<li class="reveal"><span class="dot" aria-hidden="true"></span><div class="card"><div class="meta">${b.subtitle ? `<span class="tag tag-pink">${esc(b.subtitle)}</span>` : '<span></span>'}${b.date ? `<span>${esc(b.date)}</span>` : ''}</div><h3>${esc(b.title)}</h3>${b.description ? `<p>${esc(b.description)}</p>` : ''}</div></li>`;

export function renderSection(s: SectionData, id?: string): string {
  const blocks = Array.isArray(s.blocks) ? s.blocks : [];
  const layout = pick(s.layout, LAYOUTS, 'text');
  const cols = Math.min(4, Math.max(2, Math.round(Number(s.columns)) || 3));
  const only = (t: string) => blocks.filter((b) => b.type === t);
  const intro = blocks.filter((b) => ['heading', 'text', 'button'].includes(b.type)).map(content).join('');
  const introHtml = intro ? `<div class="sx-intro sx-stack">${intro}</div>` : '';

  let body = '';
  switch (layout) {
    case 'text-image': {
      const side = pick(s.imageSide, ['left', 'right'], 'right');
      body = `<div class="sx-two${side === 'left' ? ' img-left' : ''}"><div class="sx-stack">${intro}</div><div class="sx-media sx-stack">${only('image').map(content).join('')}</div></div>`;
      break;
    }
    case 'card-grid':
      body = `${introHtml}<div class="sx-grid" style="--cols:${cols}">${only('card').map(card).join('')}</div>`;
      break;
    case 'logo-grid':
      body = `${introHtml}<div class="sx-grid" style="--cols:${cols}">${only('tool').map(tool).join('')}</div>`;
      break;
    case 'timeline':
      body = `${introHtml}<ol class="timeline">${only('event').map(event).join('')}</ol>`;
      break;
    case 'gallery':
      body = `${introHtml}<div class="sx-grid sx-gallery" style="--cols:${cols}">${only('image').map(content).join('')}</div>`;
      break;
    case 'stats':
      body = `${introHtml}<div class="sx-stats">${only('stat').map(stat).join('')}</div>`;
      break;
    default:
      body = `<div class="sx-stack">${blocks.filter((b) => ['heading', 'text', 'image', 'button'].includes(b.type)).map(content).join('')}</div>`;
  }

  const bg = pick(s.background, BACKGROUNDS, 'default');
  const accent = pick(s.accent, ACCENTS, 'primary');
  const align = pick(s.align, ['left', 'center'], 'left');
  return `<section class="sx sx-bg-${bg} sx-accent-${accent} sx-align-${align}"${id ? ` id="${esc(id)}"` : ''}><div class="container"><header class="sx-head reveal"><h2>${esc(s.title)}</h2>${s.description ? `<p>${esc(s.description)}</p>` : ''}</header>${body}</div></section>`;
}
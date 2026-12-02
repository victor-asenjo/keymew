import { shade, type Coat } from './coats';
import type { ArtStyleId } from './styles';

const NS = 'http://www.w3.org/2000/svg';

const EAR_L = 'M19 47 C14 30 17 12 24 4 C27 1 31 2 34 5 L50 22 Z';
const EAR_R = 'M101 47 C106 30 103 12 96 4 C93 1 89 2 86 5 L70 22 Z';
const HEAD = 'M60 16 C88 16 108 33 108 59 C108 86 86 102 60 102 C34 102 12 86 12 59 C12 33 32 16 60 16 Z';

function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/**
 * A small static portrait of a coat: the Minimalist cat's face and flat shapes.
 * Pale coats get a contrast edge; Soft and Sticker use their own outlines.
 */
export function coatSwatch(coat: Coat, style: ArtStyleId | string = '3d'): SVGSVGElement {
  const id = `sw${Math.random().toString(36).slice(2, 8)}`;
  const p = coat.pattern;
  const ink = lum(coat.base) < 0.35 ? '#f3ece2' : shade(coat.base, -0.5);
  const parts: string[] = [];
  const face = (fill: string) =>
    `<path d="${EAR_L}" fill="${fill}"/><path d="${EAR_R}" fill="${fill}"/><path d="${HEAD}" fill="${fill}"/>`;

  // Everything inside the head is clipped to it.
  const inner: string[] = [];
  if (p === 'tabby' || p === 'spotted' || coat.stripes) {
    if (p === 'spotted') {
      inner.push(`<g fill="${coat.mark}"><circle cx="50" cy="30" r="3.6"/><circle cx="70" cy="30" r="3.6"/><circle cx="60" cy="24" r="3.4"/><circle cx="24" cy="66" r="3"/><circle cx="96" cy="66" r="3"/></g>`);
    } else {
      inner.push(`<g fill="${coat.mark}"><ellipse cx="51" cy="30" rx="3" ry="6.5" transform="rotate(-12 51 30)"/><ellipse cx="60" cy="27" rx="3" ry="7"/><ellipse cx="69" cy="30" rx="3" ry="6.5" transform="rotate(12 69 30)"/></g>`);
      inner.push(`<g stroke="${coat.mark}" stroke-width="3" stroke-linecap="round" fill="none"><path d="M13 58 L24 60 M14 66 L24 66"/><path d="M107 58 L96 60 M106 66 L96 66"/></g>`);
    }
  }
  if (p === 'calico' || p === 'tortie') {
    inner.push(`<path d="M12 20 C30 18 46 30 48 46 C40 50 24 48 8 44 Z" fill="${coat.mark}"/>`);
    inner.push(`<path d="M112 26 C96 22 78 30 74 44 C86 50 100 48 112 46 Z" fill="${coat.mark2}"/>`);
  }
  if (p === 'tuxedo' || p === 'bicolor' || p === 'calico') {
    inner.push(`<path d="M60 44 C52 60 40 70 34 104 L86 104 C80 70 68 60 60 44 Z" fill="${coat.white}"/>`);
  }
  if (p === 'point') {
    inner.push(`<ellipse cx="60" cy="80" rx="24" ry="20" fill="${coat.mark}"/>`);
  }
  parts.push(`<defs><clipPath id="${id}"><path d="${HEAD}"/></clipPath></defs>`);
  parts.push(face(coat.base));
  if (p === 'point') parts.push(`<path d="${EAR_L}" fill="${coat.mark}"/><path d="${EAR_R}" fill="${coat.mark}"/>`);
  if (p === 'calico' || p === 'tortie') parts.push(`<path d="${EAR_L}" fill="${coat.mark}"/>`);
  parts.push(`<path d="M25 13 C24 22 25 30 28 37 L41 24 Z" fill="#f2b9b0" opacity="0.9"/><path d="M95 13 C96 22 95 30 92 37 L79 24 Z" fill="#f2b9b0" opacity="0.9"/>`);
  parts.push(`<g clip-path="url(#${id})">${inner.join('')}</g>`);
  parts.push(`<ellipse cx="41" cy="58" rx="12" ry="10.5" fill="${coat.eye}"/><ellipse cx="79" cy="58" rx="12" ry="10.5" fill="${coat.eye2}"/>`);
  parts.push(`<ellipse cx="42" cy="59" rx="4.6" ry="8" fill="#151515"/><ellipse cx="80" cy="59" rx="4.6" ry="8" fill="#151515"/>`);
  parts.push(`<circle cx="39" cy="54" r="2" fill="#fff" opacity="0.85"/><circle cx="77" cy="54" r="2" fill="#fff" opacity="0.85"/>`);
  parts.push(`<path d="M56 74 L64 74 L60 79 Z" fill="${coat.nose}"/>`);
  parts.push(`<path d="M60 79 Q56 84 51 82 M60 79 Q64 84 69 82" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`);
  parts.push(`<g stroke="#fff8ec" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.9"><path d="M24 74 Q14 72 5 74 M24 79 Q14 80 6 84"/><path d="M96 74 Q106 72 115 74 M96 79 Q106 80 114 84"/></g>`);

  let edge = '';
  if (style === 'soft') {
    edge = `<g fill="none" stroke="${shade(coat.base, -0.45)}" stroke-width="5" stroke-linejoin="round">${face('none')}</g>`;
  } else if (style === 'sticker') {
    edge = `<g fill="#fff" stroke="#fff" stroke-width="12" stroke-linejoin="round">${face('#fff')}</g>`;
  } else if (lum(coat.base) > 0.72) {
    edge = `<g fill="none" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round">${face('none')}</g>`;
  }

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-6 -6 132 116');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = edge + parts.join('');
  return svg;
}

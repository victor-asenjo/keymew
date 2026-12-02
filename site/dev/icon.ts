// Dev-only: renders the app icon (squircle + head) and the bare mark (head only)
// so they can be screenshotted into PNGs. Also prints the mark's SVG markup.
import { COATS, coatSwatch } from '@keymew/cat';

const NS = 'http://www.w3.org/2000/svg';
const coat = COATS.find((c) => c.id === 'orange-tabby')!;

function iconSvg(): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1024 1024');
  svg.setAttribute('width', '1024');
  svg.setAttribute('height', '1024');
  svg.innerHTML = `
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#cfe8f8"/>
        <stop offset="1" stop-color="#8ec0e6"/>
      </linearGradient>
      <radialGradient id="sh" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#1b2a44" stop-opacity="0.28"/>
        <stop offset="1" stop-color="#1b2a44" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="100" y="100" width="824" height="824" rx="190" fill="url(#bg)"/>
    <rect x="100" y="700" width="824" height="224" rx="0" fill="#ff7a59" opacity="0" />
    <ellipse cx="512" cy="826" rx="300" ry="40" fill="url(#sh)"/>
  `;
  const head = coatSwatch(coat);
  head.setAttribute('x', '142');
  head.setAttribute('y', '170');
  head.setAttribute('width', '740');
  head.setAttribute('height', '650');
  svg.appendChild(head);
  return svg;
}

document.getElementById('icon')!.appendChild(iconSvg());
const mark = coatSwatch(coat);
mark.setAttribute('width', '512');
mark.setAttribute('height', '512');
document.getElementById('mark')!.appendChild(mark);
(window as unknown as { markSvg: string }).markSvg = mark.outerHTML;

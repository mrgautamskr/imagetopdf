/* Tool registry: identity, hue, copy, accepts — shared by router,
   home cards, header nav and every tool page. */

import { ACCEPT_ATTR, isSupportedFile } from './pdfGenerator';

const Ic = ({ children, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

export const ToolIcons = {
  image: (s) => <Ic size={s}><rect x="3" y="3" width="13" height="13" rx="2" /><circle cx="7.5" cy="7.5" r="1.5" /><path d="m16 12-3.5-3.5L5 16" /><path d="M14 21h5a2 2 0 0 0 2-2v-5" /><path d="M18 17v4M16 19h4" /></Ic>,
  merge: (s) => <Ic size={s}><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M16 3h3a2 2 0 0 1 2 2v3" /><path d="M12 3v7" /><path d="m9 7 3 3 3-3" /><rect x="5" y="13" width="14" height="8" rx="2" /><path d="M9 17h6" /></Ic>,
  photo: (s) => <Ic size={s}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6" /><circle cx="10" cy="13" r="1.6" /><path d="m20 17-3-3-6 6" /></Ic>,
  slides: (s) => <Ic size={s}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4M8 20h8" /><path d="M7 9h6M7 12h4" /></Ic>,
  deck: (s) => <Ic size={s}><rect x="3" y="3" width="18" height="12" rx="2" /><path d="M7 7h10M7 10h6" /><path d="M12 15v3" /><path d="m9 21 3-3 3 3" /></Ic>
};

export const TOOLS = {
  'image-to-pdf': {
    id: 'image-to-pdf', path: '/image-to-pdf', kind: 'images', multi: true,
    name: 'Image → PDF', short: 'IMG→PDF', hex: '#00d5ff', icon: ToolIcons.image,
    tag: 'Bind pictures into one document',
    desc: 'Drop unlimited JPG, PNG, WEBP, GIF, BMP, AVIF or SVG files. Arrange, rotate and print them into a single polished PDF.',
    chips: ['JPG', 'PNG', 'WEBP', '+5 MORE'], accept: ACCEPT_ATTR,
    panelTitle: 'PRINT SETTINGS'
  },
  'merge-pdf': {
    id: 'merge-pdf', path: '/merge-pdf', kind: 'pdf', multi: true,
    name: 'Merge PDF', short: 'MERGE', hex: '#ff3d8e', icon: ToolIcons.merge,
    tag: 'Combine many PDFs into one',
    desc: 'Stack documents in any order, pick exact page ranges from each, and bind everything into one clean PDF.',
    chips: ['PAGE RANGES', 'REORDER', 'PAGE NUMBERS'], accept: '.pdf,application/pdf',
    panelTitle: 'BIND SETTINGS'
  },
  'pdf-to-images': {
    id: 'pdf-to-images', path: '/pdf-to-images', kind: 'pdf', multi: false,
    name: 'PDF → Images', short: 'PDF→IMG', hex: '#ffc42e', icon: ToolIcons.photo,
    tag: 'Every page as a crisp picture',
    desc: 'Render PDF pages to PNG or JPEG at web, sharp or print resolution. Download one image or the whole set as a ZIP.',
    chips: ['PNG', 'JPEG', 'ZIP EXPORT'], accept: '.pdf,application/pdf',
    panelTitle: 'RENDER SETTINGS'
  },
  'pdf-to-pptx': {
    id: 'pdf-to-pptx', path: '/pdf-to-pptx', kind: 'pdf', multi: false,
    name: 'PDF → PPTX', short: 'PDF→PPT', hex: '#ff9b3d', icon: ToolIcons.slides,
    tag: 'Pages become presentation slides',
    desc: 'Each PDF page becomes one full-slide image in a real .pptx deck — pixel-perfect looks, ready to present.',
    chips: ['16:9 OR MATCH', 'REAL .PPTX'], accept: '.pdf,application/pdf',
    panelTitle: 'DECK SETTINGS'
  },
  'pptx-to-pdf': {
    id: 'pptx-to-pdf', path: '/pptx-to-pdf', kind: 'pptx', multi: false,
    name: 'PPTX → PDF', short: 'PPT→PDF', hex: '#b48bff', icon: ToolIcons.deck,
    tag: 'Presentations, pressed to paper',
    desc: 'Slides are rebuilt from the file itself — text, pictures, shapes, tables and backgrounds — then bound into a PDF.',
    chips: ['SMART RENDER', 'SLIDE RANGES'], accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    panelTitle: 'PRESS SETTINGS'
  }
};

export const TOOL_LIST = Object.values(TOOLS);

export function classifyFiles(files) {
  for (const f of files) {
    if (isSupportedFile(f)) return 'image-to-pdf';
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return 'merge-pdf';
    if (/\.pptx$/i.test(f.name)) return 'pptx-to-pdf';
  }
  return null;
}
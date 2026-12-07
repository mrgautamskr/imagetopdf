# DocPress Studio

Five private, in-browser document tools built with React + Vite.
No server, no uploads — every conversion runs on your own machine and downloads straight back to you.

| Tool | Route | What it does | Engine |
| --- | --- | --- | --- |
| Image → PDF | `#/image-to-pdf` | Unlimited JPG / PNG / WEBP / GIF / BMP / AVIF / SVG into one PDF. Drag-reorder, rotate, bulk select, page sizes, margins, live paper preview. | jsPDF |
| Merge PDF | `#/merge-pdf` | Combine PDFs in any order with per-file page ranges (`1-3,5`) and optional page numbers. | pdf-lib |
| PDF → Images | `#/pdf-to-images` | Render pages to PNG / JPEG at web, sharp or print resolution. Single downloads or one ZIP. | pdf.js + JSZip |
| PDF → PPTX | `#/pdf-to-pptx` | Each PDF page becomes a full-slide image in a real `.pptx` deck (match page shape or 16:9). | pdf.js + PptxGenJS |
| PPTX → PDF | `#/pptx-to-pdf` | Slides rebuilt from the OpenXML package — text, pictures, shapes, tables and backgrounds. | JSZip + jsPDF |

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
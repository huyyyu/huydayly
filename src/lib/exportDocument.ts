import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import type { DigitizedPage, DocumentFontFamily } from '../types';
import { cropAndEnhanceFiguresFromScan } from './cropEnhanceFigure';
import { renderPhysicsMarkdownToHtml, sanitizeEditedHtml } from './renderPhysicsMarkdown';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 2500);
}

async function waitForImagesInContainer(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      });
    })
  );
}

/**
 * Normalizes HTML tables inside the offscreen PDF sheet so html2canvas-pro renders
 * crisp 1px borders, #f6f2e8 header fills, and proper column widths (e.g. Đ / S tables)
 * identically to the live browser preview.
 * (html2canvas drops borders and collapses empty cells when border-collapse: collapse is used.)
 */
function normalizeTablesForPdfCanvas(sheet: HTMLElement): void {
  const tables = Array.from(sheet.querySelectorAll('table'));
  for (const table of tables) {
    table.style.width = '100%';
    table.style.borderCollapse = 'separate';
    table.style.borderSpacing = '0';
    table.style.borderTop = '1px solid #000000';
    table.style.borderLeft = '1px solid #000000';
    table.style.margin = '12px 0';
    table.style.backgroundColor = '#ffffff';

    const rows = Array.from(table.querySelectorAll('tr'));
    // Detect narrow/checkbox columns like "Đ", "S", "STT" from header row
    const headerCells = rows[0] ? Array.from(rows[0].querySelectorAll('th, td')) : [];
    const narrowColIndices = new Set<number>();
    headerCells.forEach((cell, idx) => {
      const txt = (cell.textContent || '').trim();
      if (txt.length > 0 && txt.length <= 4) {
        narrowColIndices.add(idx);
      }
    });

    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll('th, td')) as HTMLElement[];
      cells.forEach((cell, colIdx) => {
        const isHeader = cell.tagName.toLowerCase() === 'th';
        cell.style.borderTop = '0';
        cell.style.borderLeft = '0';
        cell.style.borderRight = '1px solid #000000';
        cell.style.borderBottom = '1px solid #000000';
        cell.style.padding = '7px 10px';
        cell.style.verticalAlign = 'middle';
        cell.style.boxSizing = 'border-box';
        cell.style.color = '#000000';

        if (isHeader) {
          cell.style.backgroundColor = '#f6f2e8';
          cell.style.fontWeight = '700';
        } else {
          cell.style.backgroundColor = '#ffffff';
        }

        const isNarrowCol = narrowColIndices.has(colIdx);
        const rawText = (cell.textContent || '').trim();
        if (isNarrowCol) {
          cell.style.width = '54px';
          cell.style.minWidth = '54px';
          cell.style.textAlign = 'center';
        } else {
          cell.style.textAlign = 'left';
        }

        // Prevent html2canvas from collapsing empty cells (like blank Đ/S answer boxes)
        if (!rawText && cell.children.length === 0) {
          cell.innerHTML = '&nbsp;';
        }
      });
    }
  }
}

/**
 * Finds the best horizontal cut line (in canvas pixels) at or just above `targetY`
 * on a pure-white row between text lines / paragraphs / table rows so no text line
 * or formula is ever sliced in half across a PDF page break.
 */
function findCleanWhitespaceCutY(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  startY: number,
  idealEndY: number,
  canvasHeight: number
): number {
  if (idealEndY >= canvasHeight) {
    return canvasHeight;
  }

  // Search upward up to 24% of page height for a clean whitespace band
  const maxSearchUp = Math.min(Math.floor((idealEndY - startY) * 0.28), idealEndY - startY - 40);
  if (maxSearchUp <= 0) {
    return idealEndY;
  }

  const scanTop = Math.max(startY + 20, idealEndY - maxSearchUp);
  const scanHeight = idealEndY - scanTop;
  const imgData = ctx.getImageData(0, scanTop, canvasWidth, scanHeight).data;

  // Sample every 2nd pixel across width for speed
  const isRowWhite = (localY: number): boolean => {
    const rowOffset = localY * canvasWidth * 4;
    for (let x = 0; x < canvasWidth; x += 2) {
      const idx = rowOffset + x * 4;
      if (imgData[idx] < 246 || imgData[idx + 1] < 246 || imgData[idx + 2] < 246) {
        return false;
      }
    }
    return true;
  };

  // Prefer a band of at least 4 consecutive white rows (clear gap between lines/blocks)
  let consecutiveWhite = 0;
  for (let localY = scanHeight - 1; localY >= 0; localY--) {
    if (isRowWhite(localY)) {
      consecutiveWhite++;
      if (consecutiveWhite >= 4) {
        return scanTop + localY + 2;
      }
    } else {
      consecutiveWhite = 0;
    }
  }

  // Fallback: accept even a single clean white row
  for (let localY = scanHeight - 1; localY >= 0; localY--) {
    if (isRowWhite(localY)) {
      return scanTop + localY;
    }
  }

  return idealEndY;
}

/**
 * Generates and directly downloads a real A4 .pdf file using html2canvas-pro + jsPDF
 * that visually matches the live preview (including crisp table borders, header fills,
 * KaTeX formulas, cropped figures, and clean line-aware page breaks).
 */
export async function exportPagesToPdfFile(
  pages: DigitizedPage[],
  sourceFileName: string,
  fontFamily: DocumentFontFamily
): Promise<void> {
  const readyPages = pages.filter(
    (p) => (p.editedHtml && p.editedHtml.trim().length > 0) || p.markdown.trim().length > 0
  );
  if (readyPages.length === 0) {
    throw new Error('Chưa có trang nào được số hóa để xuất file PDF.');
  }

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const fontClass =
    fontFamily === 'arial'
      ? 'font-arial'
      : fontFamily === 'be-vietnam'
      ? 'font-be-vietnam'
      : 'font-times';

  // Offscreen A4-width staging host matching the exact preview container width (794px)
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.backgroundColor = '#ffffff';
  host.style.color = '#000000';
  host.style.zIndex = '-1';
  document.body.appendChild(host);

  try {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const marginX = 14;
    const marginY = 14;
    const contentWidthMm = pageWidthMm - marginX * 2;
    const contentHeightMm = pageHeightMm - marginY * 2;
    let isFirstPdfSheet = true;

    for (const page of readyPages) {
      let renderedHtml = '';
      if (page.editedHtml && page.editedHtml.trim().length > 0) {
        renderedHtml = sanitizeEditedHtml(page.editedHtml);
      } else {
        const figureImages = page.originalDataUrl
          ? await cropAndEnhanceFiguresFromScan(page.originalDataUrl, page.markdown)
          : {};

        renderedHtml = renderPhysicsMarkdownToHtml(page.markdown, {
          pageScope: `pdf_p${page.pageNumber}`,
          katexOutput: 'html',
          figureImages,
        });
      }

      const sheet = document.createElement('div');
      sheet.className = `physics-paper ${fontClass}`;
      sheet.style.width = '794px';
      sheet.style.padding = '16px 24px';
      sheet.style.backgroundColor = '#ffffff';
      sheet.style.color = '#000000';
      sheet.style.boxSizing = 'border-box';
      sheet.innerHTML = renderedHtml;

      // Remove screen-reader-only .katex-mathml nodes so html2canvas renders crisp KaTeX HTML only
      sheet.querySelectorAll('.katex-mathml').forEach((node) => node.remove());

      // Fix table borders & empty column widths so html2canvas matches live preview 100%
      normalizeTablesForPdfCanvas(sheet);

      host.innerHTML = '';
      host.appendChild(sheet);
      await waitForImagesInContainer(sheet);

      const canvas = await html2canvas(sheet, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        windowWidth: 794,
      });

      const sourceCtx = canvas.getContext('2d', { willReadFrequently: true });
      const pxPerMm = canvas.width / contentWidthMm;
      const maxSliceHeightPx = Math.floor(contentHeightMm * pxPerMm);
      let offsetY = 0;

      while (offsetY < canvas.height) {
        if (!isFirstPdfSheet) {
          pdf.addPage('a4', 'portrait');
        }
        isFirstPdfSheet = false;

        const idealEndY = Math.min(canvas.height, offsetY + maxSliceHeightPx);
        const cutY =
          sourceCtx && idealEndY < canvas.height
            ? findCleanWhitespaceCutY(sourceCtx, canvas.width, offsetY, idealEndY, canvas.height)
            : idealEndY;

        const currentSliceHeightPx = Math.max(1, cutY - offsetY);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = currentSliceHeightPx;
        const sctx = sliceCanvas.getContext('2d');
        if (sctx) {
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          sctx.drawImage(
            canvas,
            0,
            offsetY,
            canvas.width,
            currentSliceHeightPx,
            0,
            0,
            canvas.width,
            currentSliceHeightPx
          );
          const sliceImgData = sliceCanvas.toDataURL('image/jpeg', 0.94);
          const sliceHeightMm = currentSliceHeightPx / pxPerMm;
          pdf.addImage(sliceImgData, 'JPEG', marginX, marginY, contentWidthMm, sliceHeightMm);
        }
        sliceCanvas.width = 0;
        sliceCanvas.height = 0;
        offsetY = cutY;
      }

      canvas.width = 0;
      canvas.height = 0;
    }

    const baseName = sourceFileName.replace(/\.[^.]+$/, '') || 'tai_lieu_vat_ly';
    const pdfBlob = pdf.output('blob');
    triggerBlobDownload(pdfBlob, `${baseName}_so_hoa.pdf`);
  } finally {
    document.body.removeChild(host);
  }
}

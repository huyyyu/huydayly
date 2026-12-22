import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import type { DigitizedPage, DocumentFontFamily } from '../types';
import { cropAndEnhanceFiguresFromScan } from './cropEnhanceFigure';
import { renderPhysicsMarkdownToHtml } from './renderPhysicsMarkdown';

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
 * Generates and directly downloads a real A4 .pdf file using html2canvas-pro + jsPDF.
 */
export async function exportPagesToPdfFile(
  pages: DigitizedPage[],
  sourceFileName: string,
  fontFamily: DocumentFontFamily
): Promise<void> {
  const readyPages = pages.filter((p) => p.markdown.trim().length > 0);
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

  // Create an offscreen A4-width staging host with pure #FFFFFF background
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
      const figureImages = page.originalDataUrl
        ? await cropAndEnhanceFiguresFromScan(page.originalDataUrl, page.markdown)
        : {};

      const renderedHtml = renderPhysicsMarkdownToHtml(page.markdown, {
        pageScope: `pdf_p${page.pageNumber}`,
        katexOutput: 'html',
        figureImages,
      });

      const sheet = document.createElement('div');
      sheet.className = `physics-paper ${fontClass}`;
      sheet.style.width = '794px';
      sheet.style.padding = '20px 28px';
      sheet.style.backgroundColor = '#ffffff';
      sheet.style.color = '#000000';
      sheet.style.boxSizing = 'border-box';
      sheet.innerHTML = renderedHtml;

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

      // Slice tall pages cleanly across A4 sheets without squishing or clipping
      const pxPerMm = canvas.width / contentWidthMm;
      const sliceHeightPx = Math.floor(contentHeightMm * pxPerMm);
      let offsetY = 0;

      while (offsetY < canvas.height) {
        if (!isFirstPdfSheet) {
          pdf.addPage('a4', 'portrait');
        }
        isFirstPdfSheet = false;

        const currentSliceHeightPx = Math.min(sliceHeightPx, canvas.height - offsetY);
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
        offsetY += currentSliceHeightPx;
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

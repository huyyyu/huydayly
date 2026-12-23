import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { LoadedDocument } from '../types';
import { MAX_FILE_SIZE_BYTES } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface PdfSession {
  docInfo: LoadedDocument;
  pdfProxy: PDFDocumentProxy | null;
  destroy: () => Promise<void>;
}

const MAX_RENDER_DIMENSION = 2100;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.readAsDataURL(file);
  });
}

async function normalizeImageDataUrl(
  dataUrl: string,
  sourceMime: string
): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const scale = Math.min(1, MAX_RENDER_DIMENSION / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Trình duyệt không hỗ trợ xử lý Canvas.'));
        return;
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outMime: 'image/jpeg' | 'image/png' | 'image/webp' =
        sourceMime === 'image/png' && targetW * targetH < 2_500_000 ? 'image/png' : 'image/jpeg';
      const normalized = canvas.toDataURL(outMime, 0.92);

      canvas.width = 0;
      canvas.height = 0;
      resolve({ dataUrl: normalized, mimeType: outMime });
    };
    img.onerror = () => reject(new Error('Tệp hình ảnh bị hỏng hoặc không hợp lệ.'));
    img.src = dataUrl;
  });
}

export async function loadDocumentFile(file: File): Promise<PdfSession> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `Dung lượng tệp (${formatFileSize(file.size)}) vượt quá giới hạn tối đa 100 MB.`
    );
  }

  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.webp');

  if (!isPdf && !isImage) {
    throw new Error('Chỉ hỗ trợ định dạng PDF hoặc hình ảnh PNG, JPG, WEBP.');
  }

  const objectUrl = URL.createObjectURL(file);

  if (isPdf) {
    try {
      const loadingTask = pdfjsLib.getDocument({
        url: objectUrl,
        disableAutoFetch: true,
        disableStream: false,
      });
      const pdfProxy = await loadingTask.promise;
      const docInfo: LoadedDocument = {
        kind: 'pdf',
        fileName: file.name,
        fileSize: file.size,
        totalPages: pdfProxy.numPages,
        objectUrl,
      };

      return {
        docInfo,
        pdfProxy,
        destroy: async () => {
          try {
            await loadingTask.destroy();
          } catch {
            // ignore cleanup errors
          }
          URL.revokeObjectURL(objectUrl);
        },
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      throw new Error(`Không thể mở tệp PDF (tệp có thể bị hỏng hoặc có mật khẩu): ${msg}`);
    }
  }

  // Single image upload
  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const { dataUrl, mimeType } = await normalizeImageDataUrl(rawDataUrl, file.type);
    const docInfo: LoadedDocument = {
      kind: 'image',
      fileName: file.name,
      fileSize: file.size,
      totalPages: 1,
      objectUrl,
      imageDataUrl: dataUrl,
      imageMimeType: mimeType,
    };

    return {
      docInfo,
      pdfProxy: null,
      destroy: async () => {
        URL.revokeObjectURL(objectUrl);
      },
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function renderSessionPage(
  session: PdfSession,
  pageNumber: number
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  if (session.docInfo.kind === 'image') {
    const dataUrl = session.docInfo.imageDataUrl || '';
    const mimeType = session.docInfo.imageMimeType || 'image/jpeg';
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    return { dataUrl, base64, mimeType };
  }

  if (!session.pdfProxy) {
    throw new Error('Phiên đọc PDF không khả dụng.');
  }

  const page = await session.pdfProxy.getPage(pageNumber);
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    const maxSide = Math.max(baseViewport.width, baseViewport.height);
    // Crisp ~1650px render for local figure cropping & preview while staying fast & memory-light
    const desiredScale = Math.min(2.0, Math.max(1.3, 1650 / maxSide));
    const cappedScale = Math.min(desiredScale, MAX_RENDER_DIMENSION / maxSide);
    const viewport = page.getViewport({ scale: cappedScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      throw new Error('Không thể khởi tạo Canvas để cắt trang PDF.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const mimeType: 'image/jpeg' = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, 0.88);

    // Downscale AI upload copy to max ~1320px @ 0.78 JPEG (~60% smaller payload -> faster Gemini Vision latency)
    const aiMaxDim = 1320;
    let base64: string;
    if (Math.max(canvas.width, canvas.height) > aiMaxDim) {
      const ratio = aiMaxDim / Math.max(canvas.width, canvas.height);
      const aiCanvas = document.createElement('canvas');
      aiCanvas.width = Math.round(canvas.width * ratio);
      aiCanvas.height = Math.round(canvas.height * ratio);
      const aiCtx = aiCanvas.getContext('2d', { alpha: false });
      if (aiCtx) {
        aiCtx.fillStyle = '#FFFFFF';
        aiCtx.fillRect(0, 0, aiCanvas.width, aiCanvas.height);
        aiCtx.imageSmoothingEnabled = true;
        aiCtx.imageSmoothingQuality = 'high';
        aiCtx.drawImage(canvas, 0, 0, aiCanvas.width, aiCanvas.height);
        const aiUrl = aiCanvas.toDataURL(mimeType, 0.78);
        base64 = aiUrl.split(',')[1] || '';
      } else {
        base64 = dataUrl.split(',')[1] || '';
      }
      aiCanvas.width = 0;
      aiCanvas.height = 0;
    } else {
      const aiUrl = canvas.toDataURL(mimeType, 0.8);
      base64 = aiUrl.split(',')[1] || '';
    }

    // Release canvas backing memory immediately (critical for 100MB multi-page PDFs)
    canvas.width = 0;
    canvas.height = 0;

    return { dataUrl, base64, mimeType };
  } finally {
    page.cleanup();
  }
}

import type { PdfSession } from './pdfProcessor';

export interface LocalOcrResult {
  markdown: string;
  source: 'pdf-text' | 'tesseract';
}

interface TextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  hasEOL?: boolean;
}

/**
 * Formats extracted Vietnamese Physics lines into clean Markdown paragraphs
 * with bold question headers (**Câu X.**) and choices (**A.**, **B.**, **C.**, **D.**).
 */
function formatPhysicsPlainTextToMarkdown(rawText: string): string {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return '';

  const formatted: string[] = [];
  for (let line of lines) {
    // Bold question headings like "Câu 15." or "Bài 3:"
    line = line.replace(
      /^(Câu\s+\d+[.:]|Bài\s+\d+[.:]|Ví dụ\s+\d+[.:]|Phần\s+[IVX\d]+[.:])/i,
      '**$1**'
    );
    // Bold multiple-choice prefixes at line start or inline after spaces
    line = line.replace(/(^|\s)([ABCD]\.)(?=\s)/g, '$1**$2**');
    formatted.push(line);
  }

  return formatted.join('\n\n');
}

/**
 * Attempts to read the embedded text layer of a PDF page locally via pdf.js (instant, 0 API calls).
 * Returns null if the page is a scanned image with no usable embedded text.
 */
export async function extractEmbeddedPdfPageText(
  session: PdfSession | null,
  pageNumber: number
): Promise<string | null> {
  if (!session || session.docInfo.kind !== 'pdf' || !session.pdfProxy) {
    return null;
  }

  const page = await session.pdfProxy.getPage(pageNumber);
  try {
    const content = await page.getTextContent();
    const rawItems = content.items as TextItemLike[];

    const positioned: Array<{ text: string; x: number; y: number; w: number }> = [];
    for (const item of rawItems) {
      const text = typeof item.str === 'string' ? item.str : '';
      if (!text.trim()) continue;
      const tr = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      const x = Number(tr[4]) || 0;
      const y = Number(tr[5]) || 0;
      const w = Number(item.width) || 0;
      positioned.push({ text, x, y, w });
    }

    const totalChars = positioned.reduce((acc, it) => acc + it.text.replace(/\s+/g, '').length, 0);
    if (totalChars < 35) {
      return null;
    }

    // Group items into visual lines (PDF y increases upward, so sort descending by y)
    positioned.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 4.5) return b.y - a.y;
      return a.x - b.x;
    });

    const rows: Array<{ y: number; items: typeof positioned }> = [];
    for (const item of positioned) {
      const currentRow = rows[rows.length - 1];
      if (!currentRow || Math.abs(currentRow.y - item.y) > 4.5) {
        rows.push({ y: item.y, items: [item] });
      } else {
        currentRow.items.push(item);
      }
    }

    const lines: string[] = [];
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      let lineStr = '';
      for (let i = 0; i < row.items.length; i++) {
        const cur = row.items[i];
        if (i > 0) {
          const prev = row.items[i - 1];
          const gap = cur.x - (prev.x + prev.w);
          if (gap > 2.5 && !lineStr.endsWith(' ') && !cur.text.startsWith(' ')) {
            lineStr += ' ';
          }
        }
        lineStr += cur.text;
      }
      const trimmed = lineStr.trim();
      if (trimmed) lines.push(trimmed);
    }

    const md = formatPhysicsPlainTextToMarkdown(lines.join('\n'));
    return md.trim().length >= 30 ? md : null;
  } finally {
    page.cleanup();
  }
}

type TesseractWorkerLike = {
  recognize: (image: string) => Promise<{ data?: { text?: string } }>;
  terminate: () => Promise<unknown>;
};

let cachedOcrWorker: TesseractWorkerLike | null = null;
let cachedOcrWorkerPromise: Promise<TesseractWorkerLike> | null = null;

async function getBrowserOcrWorker(
  onProgress?: (pct: number, statusText: string) => void
): Promise<TesseractWorkerLike> {
  if (cachedOcrWorker) return cachedOcrWorker;
  if (cachedOcrWorkerPromise) return cachedOcrWorkerPromise;

  cachedOcrWorkerPromise = (async () => {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('vie+eng', 1, {
      logger: (m: { status?: string; progress?: number }) => {
        if (!onProgress) return;
        const pct = typeof m.progress === 'number' ? Math.round(m.progress * 100) : 0;
        const statusText = m.status || 'Đang nhận dạng...';
        onProgress(pct, statusText);
      },
    });
    cachedOcrWorker = worker as unknown as TesseractWorkerLike;
    return cachedOcrWorker;
  })().catch((err) => {
    cachedOcrWorkerPromise = null;
    cachedOcrWorker = null;
    throw err;
  });

  return cachedOcrWorkerPromise;
}

/**
 * Runs 100% browser-local OCR (no Google API calls, never blocked by copyright/recitation):
 * 1) Tries fast embedded PDF text extraction first
 * 2) Falls back to local Tesseract.js (Vietnamese + English) OCR on the page image
 */
export async function runLocalPageTextExtraction(
  session: PdfSession | null,
  pageNumber: number,
  imageDataUrl: string,
  onProgress?: (statusLabel: string) => void
): Promise<LocalOcrResult> {
  onProgress?.(`Đang kiểm tra lớp chữ sẵn trong PDF trang ${pageNumber}...`);
  const embedded = await extractEmbeddedPdfPageText(session, pageNumber);
  if (embedded) {
    return { markdown: embedded, source: 'pdf-text' };
  }

  onProgress?.(`Đang chạy OCR tiếng Việt ngoại tuyến trên trình duyệt cho trang ${pageNumber}...`);
  const worker = await getBrowserOcrWorker((pct, status) => {
    if (status.includes('recognizing')) {
      onProgress?.(`Đang nhận dạng chữ ngoại tuyến trang ${pageNumber} (${pct}%)...`);
    } else if (status.includes('loading')) {
      onProgress?.(`Đang tải gói ngôn ngữ OCR tiếng Việt lần đầu (${pct}%)...`);
    }
  });

  const result = await worker.recognize(imageDataUrl);
  const rawText = result?.data?.text || '';
  const markdown = formatPhysicsPlainTextToMarkdown(rawText);

  if (!markdown.trim()) {
    throw new Error('OCR ngoại tuyến không nhận diện được chữ rõ ràng từ ảnh trang này.');
  }

  return { markdown, source: 'tesseract' };
}

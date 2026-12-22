export interface FigureBoxSpec {
  rawTag: string;
  key: string;
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  caption: string;
}

const FIGURE_TAG_REGEX =
  /\[\[FIGURE:\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*\|\s*([^\]]*))?\]\]/gi;

const imageCache = new Map<string, Promise<HTMLImageElement>>();
const cropResultCache = new Map<string, string>();

export function extractFigureSpecs(markdown: string): FigureBoxSpec[] {
  if (!markdown) return [];
  const specs: FigureBoxSpec[] = [];
  const regex = new RegExp(FIGURE_TAG_REGEX.source, 'gi');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(markdown)) !== null) {
    const ymin = Math.max(0, Math.min(1000, Number(match[1])));
    const xmin = Math.max(0, Math.min(1000, Number(match[2])));
    const ymax = Math.max(0, Math.min(1000, Number(match[3])));
    const xmax = Math.max(0, Math.min(1000, Number(match[4])));
    const caption = (match[5] || '').trim();

    if (ymax > ymin + 5 && xmax > xmin + 5) {
      const key = `${Math.round(ymin)}_${Math.round(xmin)}_${Math.round(ymax)}_${Math.round(xmax)}`;
      specs.push({
        rawTag: match[0],
        key,
        ymin,
        xmin,
        ymax,
        xmax,
        caption,
      });
    }
  }
  return specs;
}

function loadImageCached(dataUrl: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(dataUrl);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(dataUrl);
      reject(new Error('Không thể tải ảnh gốc để cắt hình vẽ.'));
    };
    img.src = dataUrl;
  });

  // Limit image cache to 20 pages so memory stays bounded on large PDFs
  if (imageCache.size > 20) {
    const firstKey = imageCache.keys().next().value;
    if (firstKey) imageCache.delete(firstKey);
  }
  imageCache.set(dataUrl, promise);
  return promise;
}

/**
 * Enhances a cropped scan canvas:
 * 1) Auto-whitens gray/yellowish paper background & faint watermarks to pure #FFFFFF
 * 2) Deepens faded photocopy ink & dashed gridlines while keeping chromatic curve hues
 * 3) Applies a clean 3x3 unsharp-mask pass for crisp axis labels and curves
 */
function enhanceScannedFigureImageData(imageData: ImageData): ImageData {
  const { width, height, data } = imageData;
  const totalPixels = width * height;

  // Build luminance histogram to estimate local paper background level
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    const luma = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    hist[luma]++;
  }

  let acc = 0;
  let p88 = 235;
  const target88 = Math.floor(totalPixels * 0.88);
  for (let l = 0; l < 256; l++) {
    acc += hist[l];
    if (acc >= target88) {
      p88 = l;
      break;
    }
  }

  const whitePoint = Math.max(182, Math.min(244, p88 - 10));
  const blackPoint = 28;
  const denom = Math.max(1, whitePoint - blackPoint);

  // Pass 1: Background whitening & ink contrast curve
  const stretched = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = (r * 77 + g * 150 + b * 29) >> 8;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;

    // Neutral bright background pixels snap cleanly to pure white #FFFFFF
    if (luma >= whitePoint && chroma < 32) {
      stretched[i] = 255;
      stretched[i + 1] = 255;
      stretched[i + 2] = 255;
      stretched[i + 3] = 255;
      continue;
    }

    // Stretch contrast cleanly & apply slight gamma darkening to strengthen thin dashed gridlines
    const mapChannel = (c: number) => {
      const norm = Math.max(0, Math.min(1, (c - blackPoint) / denom));
      // Gamma 1.18 deepens mid-gray scan lines cleanly without crushing brights
      const curved = Math.pow(norm, 1.18);
      return Math.round(curved * 255);
    };

    stretched[i] = mapChannel(r);
    stretched[i + 1] = mapChannel(g);
    stretched[i + 2] = mapChannel(b);
    stretched[i + 3] = 255;
  }

  // Pass 2: Subtle 3x3 unsharp mask sharpening for razor-sharp graph labels & curves
  const out = new Uint8ClampedArray(stretched.length);
  const amount = 0.45;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out[idx] = stretched[idx];
        out[idx + 1] = stretched[idx + 1];
        out[idx + 2] = stretched[idx + 2];
        out[idx + 3] = 255;
        continue;
      }

      const up = ((y - 1) * width + x) * 4;
      const dn = ((y + 1) * width + x) * 4;
      const lt = (y * width + (x - 1)) * 4;
      const rt = (y * width + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const center = stretched[idx + c];
        const avgNeighbors =
          (stretched[up + c] + stretched[dn + c] + stretched[lt + c] + stretched[rt + c]) * 0.25;
        const sharpened = center + amount * (center - avgNeighbors);
        out[idx + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : Math.round(sharpened);
      }
      out[idx + 3] = 255;
    }
  }

  return new ImageData(out, width, height);
}

/**
 * Crops and enhances all [[FIGURE: ymin, xmin, ymax, xmax | caption]] tags in a page's Markdown
 * from the original scanned page image. Returns a map of spec.key -> crisp PNG data URL.
 */
export async function cropAndEnhanceFiguresFromScan(
  originalDataUrl: string,
  markdown: string
): Promise<Record<string, string>> {
  const specs = extractFigureSpecs(markdown);
  if (!originalDataUrl || specs.length === 0) {
    return {};
  }

  const results: Record<string, string> = {};
  const missingSpecs: FigureBoxSpec[] = [];

  for (const spec of specs) {
    const cacheKey = `${originalDataUrl.slice(0, 80)}_${originalDataUrl.length}_${spec.key}`;
    const cached = cropResultCache.get(cacheKey);
    if (cached) {
      results[spec.key] = cached;
    } else {
      missingSpecs.push(spec);
    }
  }

  if (missingSpecs.length === 0) {
    return results;
  }

  const img = await loadImageCached(originalDataUrl);
  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;

  for (const spec of missingSpecs) {
    const isFullPage =
      spec.ymin <= 2 && spec.xmin <= 2 && spec.ymax >= 998 && spec.xmax >= 998;
    // Gentle 1.2% padding around AI bounding box so axis labels like t (ms) never clip
    const padY = isFullPage ? 0 : 12;
    const padX = isFullPage ? 0 : 12;
    const y0 = Math.max(0, Math.floor(((spec.ymin - padY) / 1000) * imgH));
    const x0 = Math.max(0, Math.floor(((spec.xmin - padX) / 1000) * imgW));
    const y1 = Math.min(imgH, Math.ceil(((spec.ymax + padY) / 1000) * imgH));
    const x1 = Math.min(imgW, Math.ceil(((spec.xmax + padX) / 1000) * imgW));

    const cropW = Math.max(12, x1 - x0);
    const cropH = Math.max(12, y1 - y0);

    // Upscale modest-size crops cleanly up to ~1.6x for crisp PDF rendering; keep full pages at 1x
    const scale = isFullPage ? 1 : cropW < 620 ? Math.min(1.6, 760 / cropW) : 1;
    const targetW = Math.round(cropW * scale);
    const targetH = Math.round(cropH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x0, y0, cropW, cropH, 0, 0, targetW, targetH);

    const rawPixels = ctx.getImageData(0, 0, targetW, targetH);
    const enhanced = enhanceScannedFigureImageData(rawPixels);
    ctx.putImageData(enhanced, 0, 0);

    const pngUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;

    const cacheKey = `${originalDataUrl.slice(0, 80)}_${originalDataUrl.length}_${spec.key}`;
    if (cropResultCache.size > 120) {
      const oldest = cropResultCache.keys().next().value;
      if (oldest) cropResultCache.delete(oldest);
    }
    cropResultCache.set(cacheKey, pngUrl);
    results[spec.key] = pngUrl;
  }

  return results;
}

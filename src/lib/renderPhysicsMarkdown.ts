import katex from 'katex';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const SVG_ALLOWED_TAGS = [
  'svg',
  'g',
  'defs',
  'marker',
  'path',
  'line',
  'rect',
  'circle',
  'ellipse',
  'polygon',
  'polyline',
  'text',
  'tspan',
  'title',
  'desc',
  'clipPath',
  'linearGradient',
  'radialGradient',
  'stop',
];

const SVG_ALLOWED_ATTR = [
  'xmlns',
  'viewBox',
  'width',
  'height',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'opacity',
  'd',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'dx',
  'dy',
  'points',
  'transform',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'alignment-baseline',
  'letter-spacing',
  'id',
  'refX',
  'refY',
  'markerWidth',
  'markerHeight',
  'markerUnits',
  'orient',
  'marker-start',
  'marker-mid',
  'marker-end',
  'clip-path',
  'offset',
  'stop-color',
  'stop-opacity',
  'preserveAspectRatio',
];

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Sanitizes an inline SVG string and namespaces internal id references
 * (such as <marker id="arrow"> and marker-end="url(#arrow)") so multiple
 * diagrams across multiple pages never collide in the same document DOM.
 */
export function sanitizeAndScopeSvg(rawSvg: string, scopePrefix: string): string {
  const clean = DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true },
    ALLOWED_TAGS: SVG_ALLOWED_TAGS,
    ALLOWED_ATTR: SVG_ALLOWED_ATTR,
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'image', 'use'],
  });

  if (!clean || !clean.includes('<svg')) {
    return '';
  }

  const foundIds = new Set<string>();
  const idRegex = /\bid="([A-Za-z_][\w-]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = idRegex.exec(clean)) !== null) {
    foundIds.add(match[1]);
  }

  let scoped = clean;
  foundIds.forEach((origId) => {
    const newId = `${scopePrefix}_${origId}`;
    const escaped = origId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    scoped = scoped
      .replace(new RegExp(`\\bid="${escaped}"`, 'g'), `id="${newId}"`)
      .replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${newId})`);
  });

  return scoped;
}

interface RenderOptions {
  pageScope?: string;
  katexOutput?: 'htmlAndMathml' | 'mathml' | 'html';
  figureImages?: Record<string, string>;
}

function renderMathFragment(
  expr: string,
  displayMode: boolean,
  katexOutput: 'htmlAndMathml' | 'mathml' | 'html'
): string {
  const trimmed = expr.trim();
  const rendered = katex.renderToString(trimmed, {
    displayMode,
    throwOnError: false,
    strict: false,
    trust: false,
    output: katexOutput,
  });
  return `<span class="physdoc-math-atom" data-latex="${escapeAttr(trimmed)}" data-display="${displayMode ? '1' : '0'}">${rendered}</span>`;
}

/**
 * Converts a LaTeX expression into clean readable Unicode text (e.g. \omega -> ω, \varphi -> φ)
 * so non-technical users can convert a formula to plain keyboard-editable text in 1 click.
 */
export function latexToReadableUnicode(expr: string): string {
  let out = expr.trim();
  out = out.replace(/\\text\{([^}]*)\}/g, '$1');
  out = out.replace(/\\mathrm\{([^}]*)\}/g, '$1');
  out = out.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)');
  out = out.replace(/\\sqrt\{([^}]*)\}/g, '√($1)');
  out = out.replace(/\\left|\\right/g, '');
  const replacements: Array<[RegExp, string]> = [
    [/\\omega\b/g, 'ω'],
    [/\\Omega\b/g, 'Ω'],
    [/\\varphi\b/g, 'φ'],
    [/\\phi\b/g, 'φ'],
    [/\\pi\b/g, 'π'],
    [/\\Delta\b/g, 'Δ'],
    [/\\delta\b/g, 'δ'],
    [/\\lambda\b/g, 'λ'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\mu\b/g, 'μ'],
    [/\\theta\b/g, 'θ'],
    [/\\rho\b/g, 'ρ'],
    [/\\sigma\b/g, 'σ'],
    [/\\pm\b/g, '±'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\leq?\b/g, '≤'],
    [/\\geq?\b/g, '≥'],
    [/\\neq?\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\infty\b/g, '∞'],
    [/\\circ\b/g, '°'],
    [/\\to\b|\\rightarrow\b/g, '→'],
    [/\\cos\b/g, 'cos'],
    [/\\sin\b/g, 'sin'],
    [/\\tan\b/g, 'tan'],
    [/\\cot\b/g, 'cot'],
    [/\\log\b/g, 'log'],
    [/\\ln\b/g, 'ln'],
    [/\\,/g, ' '],
    [/\\;/g, ' '],
    [/\\!/g, ''],
  ];
  for (const [re, rep] of replacements) {
    out = out.replace(re, rep);
  }
  out = out.replace(/\\vec\{([^}]*)\}/g, '$1⃗');
  out = out.replace(/[{}]/g, '');
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Sanitizes visually edited HTML before storing or rendering into PDF so no scripts,
 * event handlers, or contenteditable editor chrome leak into the saved document.
 */
export function sanitizeEditedHtml(rawHtml: string): string {
  const clean = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    ADD_ATTR: ['data-latex', 'data-display', 'style', 'class', 'aria-hidden'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button'],
    FORBID_ATTR: ['contenteditable', 'spellcheck', 'onerror', 'onload', 'onclick'],
  });
  return clean;
}

const FIGURE_TAG_REGEX =
  /\[\[FIGURE:\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*\|\s*([^\]]*))?\]\]/gi;

/**
 * Renders Markdown + LaTeX ($...$, $$...$$, \(...\), \[...\]) + cropped [[FIGURE: ...]]
 * + inline <svg> into sanitized HTML safe for browser display or PDF export.
 */
export function renderPhysicsMarkdownToHtml(
  markdown: string,
  options: RenderOptions = {}
): string {
  const { pageScope = 'p1', katexOutput = 'htmlAndMathml', figureImages = {} } = options;
  if (!markdown || !markdown.trim()) {
    return '';
  }

  let working = markdown;
  const svgBlocks: string[] = [];
  const figureBlocks: string[] = [];
  const mathBlocks: string[] = [];

  // 1. Extract [[FIGURE: ymin, xmin, ymax, xmax | caption]] tags before Markdown/KaTeX
  working = working.replace(
    FIGURE_TAG_REGEX,
    (_full, y0: string, x0: string, y1: string, x1: string, cap?: string) => {
      const idx = figureBlocks.length;
      const ymin = Math.max(0, Math.min(1000, Number(y0)));
      const xmin = Math.max(0, Math.min(1000, Number(x0)));
      const ymax = Math.max(0, Math.min(1000, Number(y1)));
      const xmax = Math.max(0, Math.min(1000, Number(x1)));
      const key = `${Math.round(ymin)}_${Math.round(xmin)}_${Math.round(ymax)}_${Math.round(xmax)}`;
      const caption = (cap || '').trim();
      const pngDataUrl = figureImages[key];

      if (pngDataUrl && pngDataUrl.startsWith('data:image/png;base64,')) {
        const alt = escapeAttr(caption || 'Hình minh họa Vật lý');
        const isFullPageRestore = ymax - ymin >= 850 && xmax - xmin >= 850;
        if (isFullPageRestore) {
          figureBlocks.push(
            `<figure class="physics-diagram-wrap flex-col" style="margin:0;padding:0;">` +
              `<img src="${pngDataUrl}" alt="${alt}" style="width:100%;max-width:100%;height:auto;display:block;margin:0 auto;background:#FFFFFF;" />` +
              `</figure>`
          );
        } else {
          figureBlocks.push(
            `<figure class="physics-diagram-wrap flex-col">` +
              `<img src="${pngDataUrl}" alt="${alt}" style="max-width:100%;max-height:360px;width:auto;height:auto;display:block;margin:0 auto;background:#FFFFFF;" />` +
              `</figure>`
          );
        }
      } else {
        const label = escapeAttr(caption || 'Đang cắt và làm nét hình vẽ từ bản gốc...');
        figureBlocks.push(
          `<div class="physics-diagram-wrap text-xs text-slate-500 border border-dashed border-slate-300 rounded px-4 py-3">${label}</div>`
        );
      }

      return `\n\n<div data-physdoc-fig="${idx}"></div>\n\n`;
    }
  );

  // 2. Extract <svg>...</svg> blocks so Marked and KaTeX never touch them
  working = working.replace(/<svg\b[\s\S]*?<\/svg>/gi, (svgMatch) => {
    const idx = svgBlocks.length;
    const sanitizedSvg = sanitizeAndScopeSvg(svgMatch, `${pageScope}_svg${idx}`);
    svgBlocks.push(sanitizedSvg);
    return `\n\n<div data-physdoc-svg="${idx}"></div>\n\n`;
  });

  // 3. Extract Display Math: $$...$$ and \[...\]
  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_full, expr: string) => {
    const idx = mathBlocks.length;
    mathBlocks.push(renderMathFragment(expr, true, katexOutput));
    return `\n\n<div data-physdoc-math="${idx}"></div>\n\n`;
  });

  working = working.replace(/\\\[([\s\S]+?)\\\]/g, (_full, expr: string) => {
    const idx = mathBlocks.length;
    mathBlocks.push(renderMathFragment(expr, true, katexOutput));
    return `\n\n<div data-physdoc-math="${idx}"></div>\n\n`;
  });

  // 4. Extract Inline Math: \(...\) and $...$
  working = working.replace(/\\\(([\s\S]+?)\\\)/g, (_full, expr: string) => {
    const idx = mathBlocks.length;
    mathBlocks.push(renderMathFragment(expr, false, katexOutput));
    return `<span data-physdoc-math="${idx}"></span>`;
  });

  working = working.replace(
    /(?<!\\)\$(?!\$)((?:\\.|[^$\\])+?)(?<!\\)\$/g,
    (_full, expr: string) => {
      const trimmed = expr.trim();
      if (!trimmed) return _full;
      const idx = mathBlocks.length;
      mathBlocks.push(renderMathFragment(trimmed, false, katexOutput));
      return `<span data-physdoc-math="${idx}"></span>`;
    }
  );

  // 5. Parse Markdown to HTML
  const rawHtml = marked.parse(working, {
    gfm: true,
    breaks: true,
    async: false,
  }) as string;

  // 6. Strictly sanitize Markdown HTML before injecting trusted KaTeX/SVG/Cropped-PNG fragments
  let safeHtml = DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ['data-physdoc-svg', 'data-physdoc-math', 'data-physdoc-fig'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'style', 'form', 'input'],
  });

  // 7. Restore KaTeX math blocks
  safeHtml = safeHtml.replace(
    /<(div|span) data-physdoc-math="(\d+)"><\/\1>/g,
    (_m, _tag, idxStr: string) => {
      const idx = Number(idxStr);
      return mathBlocks[idx] ?? '';
    }
  );

  // 8. Restore cropped enhanced figure PNG blocks
  safeHtml = safeHtml.replace(
    /<div data-physdoc-fig="(\d+)"><\/div>/g,
    (_m, idxStr: string) => {
      const idx = Number(idxStr);
      return figureBlocks[idx] ?? '';
    }
  );

  // 9. Restore sanitized SVG diagram blocks
  safeHtml = safeHtml.replace(
    /<div data-physdoc-svg="(\d+)"><\/div>/g,
    (_m, idxStr: string) => {
      const idx = Number(idxStr);
      const svg = svgBlocks[idx];
      if (!svg) return '';
      return `<div class="physics-diagram-wrap">${svg}</div>`;
    }
  );

  return safeHtml;
}

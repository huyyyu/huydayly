import React, { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import {
  Bold,
  Italic,
  Underline,
  Superscript,
  Subscript,
  AlignLeft,
  AlignCenter,
  AlignJustify,
  RotateCcw,
  Trash2,
  Type,
  Check,
  X,
} from 'lucide-react';
import type { DocumentFontFamily } from '../types';
import { cropAndEnhanceFiguresFromScan } from '../lib/cropEnhanceFigure';
import {
  latexToReadableUnicode,
  renderPhysicsMarkdownToHtml,
  sanitizeEditedHtml,
} from '../lib/renderPhysicsMarkdown';

export const QUICK_PHYSICS_SYMBOLS = [
  'ω',
  'φ',
  'π',
  'Δ',
  'λ',
  'α',
  'β',
  'μ',
  'Ω',
  '±',
  '×',
  '·',
  '≤',
  '≥',
  '≈',
  '√',
  '°',
  '→',
];

/** Executes standard Word-like inline formatting on the active contentEditable selection */
export function execWordFormatCommand(command: string, value?: string): void {
  try {
    document.execCommand(command, false, value);
  } catch {
    // ignore browser command errors
  }
}

/** Inserts plain Unicode symbol or text at the current cursor position in a contentEditable */
export function insertTextAtCursor(text: string): void {
  try {
    if (!document.execCommand('insertText', false, text)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const node = document.createTextNode(text);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
  } catch {
    // ignore
  }
}

interface VisualWordPageEditorProps {
  markdown: string;
  editedHtml?: string;
  originalDataUrl?: string;
  pageNumber: number;
  fontFamily: DocumentFontFamily;
  showToolbar?: boolean;
  onChangeHtml: (nextSanitizedHtml: string) => void;
  onResetToAi?: () => void;
  onSwitchToRawCode?: () => void;
}

export const VisualWordPageEditor: React.FC<VisualWordPageEditorProps> = ({
  markdown,
  editedHtml,
  originalDataUrl = '',
  pageNumber,
  fontFamily,
  showToolbar = true,
  onChangeHtml,
  onResetToAi,
  onSwitchToRawCode,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef<boolean>(false);
  const lastSavedHtmlRef = useRef<string>('');
  const [isPreparing, setIsPreparing] = useState<boolean>(false);

  // Active clicked KaTeX formula editing popover (for easy visual edits without raw LaTeX knowledge)
  const activeMathElRef = useRef<HTMLElement | null>(null);
  const [mathDraft, setMathDraft] = useState<{ latex: string; display: boolean } | null>(null);

  const fontClass =
    fontFamily === 'arial'
      ? 'font-arial'
      : fontFamily === 'be-vietnam'
      ? 'font-be-vietnam'
      : 'font-times';

  // Decorate atomic KaTeX spans and figures inside the live contentEditable DOM
  const prepareEditableDom = (container: HTMLElement) => {
    container.querySelectorAll('.physdoc-math-atom').forEach((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.setAttribute('contenteditable', 'false');
      htmlEl.setAttribute('title', 'Nhấp để chỉnh nhanh công thức hoặc chuyển sang chữ thường');
      htmlEl.classList.add('physdoc-math-editable');
    });
    container.querySelectorAll('figure.physics-diagram-wrap').forEach((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.setAttribute('contenteditable', 'false');
    });
  };

  const emitCleanedHtml = () => {
    const container = editorRef.current;
    if (!container) return;
    const clone = container.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.physdoc-math-editable').forEach((el) => {
      el.classList.remove('physdoc-math-editable');
      el.removeAttribute('contenteditable');
      el.removeAttribute('title');
    });
    clone.querySelectorAll('[contenteditable]').forEach((el) => {
      el.removeAttribute('contenteditable');
    });
    const clean = sanitizeEditedHtml(clone.innerHTML);
    lastSavedHtmlRef.current = clean;
    onChangeHtml(clean);
  };

  // Load initial visual HTML into contentEditable (either existing editedHtml or freshly rendered markdown)
  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      const container = editorRef.current;
      if (!container) return;

      // Avoid clobbering cursor when the parent echoes back our own editedHtml update
      if (initializedRef.current && editedHtml && editedHtml === lastSavedHtmlRef.current) {
        return;
      }

      if (editedHtml && editedHtml.trim().length > 0) {
        const safe = sanitizeEditedHtml(editedHtml);
        container.innerHTML = safe;
        prepareEditableDom(container);
        lastSavedHtmlRef.current = safe;
        initializedRef.current = true;
        return;
      }

      setIsPreparing(true);
      try {
        const figureImages =
          originalDataUrl && markdown.includes('[[FIGURE:')
            ? await cropAndEnhanceFiguresFromScan(originalDataUrl, markdown)
            : {};
        if (cancelled || !editorRef.current) return;

        const html = renderPhysicsMarkdownToHtml(markdown, {
          pageScope: `p${pageNumber}_wysiwyg`,
          katexOutput: 'htmlAndMathml',
          figureImages,
        });
        editorRef.current.innerHTML = html;
        prepareEditableDom(editorRef.current);
        lastSavedHtmlRef.current = sanitizeEditedHtml(html);
        initializedRef.current = true;
      } finally {
        if (!cancelled) setIsPreparing(false);
      }
    };

    void loadInitial();

    return () => {
      cancelled = true;
    };
  }, [pageNumber, markdown, editedHtml, originalDataUrl]);

  // Reset initialized flag when pageNumber changes
  useEffect(() => {
    initializedRef.current = false;
    activeMathElRef.current = null;
    setMathDraft(null);
  }, [pageNumber]);

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const mathAtom = target?.closest('.physdoc-math-atom') as HTMLElement | null;
    if (mathAtom) {
      e.preventDefault();
      activeMathElRef.current = mathAtom;
      const latex = mathAtom.getAttribute('data-latex') || mathAtom.textContent || '';
      const display = mathAtom.getAttribute('data-display') === '1';
      setMathDraft({ latex, display });
    } else if (mathDraft) {
      activeMathElRef.current = null;
      setMathDraft(null);
    }
  };

  const applyMathDraft = () => {
    const el = activeMathElRef.current;
    if (!el || !mathDraft) return;
    const trimmed = mathDraft.latex.trim();
    if (!trimmed) {
      el.remove();
    } else {
      el.setAttribute('data-latex', trimmed);
      el.innerHTML = katex.renderToString(trimmed, {
        displayMode: mathDraft.display,
        throwOnError: false,
        strict: false,
        trust: false,
        output: 'htmlAndMathml',
      });
    }
    activeMathElRef.current = null;
    setMathDraft(null);
    emitCleanedHtml();
  };

  const convertFormulaToPlainText = () => {
    const el = activeMathElRef.current;
    if (!el || !mathDraft) return;
    const readable = latexToReadableUnicode(mathDraft.latex);
    const textNode = document.createTextNode(readable);
    el.replaceWith(textNode);
    activeMathElRef.current = null;
    setMathDraft(null);
    emitCleanedHtml();
  };

  const deleteActiveFormula = () => {
    const el = activeMathElRef.current;
    if (!el) return;
    el.remove();
    activeMathElRef.current = null;
    setMathDraft(null);
    emitCleanedHtml();
  };

  const liveMathPreviewHtml = mathDraft
    ? katex.renderToString(mathDraft.latex.trim() || '\\text{ }', {
        displayMode: false,
        throwOnError: false,
        strict: false,
        trust: false,
        output: 'html',
      })
    : '';

  return (
    <div className="space-y-2.5">
      {showToolbar && (
        <div className="bg-[#FAF8F2] border border-[#CFC4AD] rounded px-3 py-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                title="In đậm (Ctrl+B)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('bold');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="In nghiêng (Ctrl+I)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('italic');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Gạch chân (Ctrl+U)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('underline');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <span className="h-4 w-px bg-[#D6CCB8] mx-1" aria-hidden="true" />

              <button
                type="button"
                title="Số mũ (x²)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('superscript');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <Superscript className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Chỉ số dưới (x₂)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('subscript');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <Subscript className="w-3.5 h-3.5" />
              </button>

              <span className="h-4 w-px bg-[#D6CCB8] mx-1" aria-hidden="true" />

              <button
                type="button"
                title="Căn trái"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('justifyLeft');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Căn giữa"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('justifyCenter');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Căn đều hai bên"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execWordFormatCommand('justifyFull');
                  emitCleanedHtml();
                }}
                className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onResetToAi && editedHtml && (
                <button
                  type="button"
                  onClick={() => {
                    initializedRef.current = false;
                    lastSavedHtmlRef.current = '';
                    onResetToAi();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#5A5043] bg-white border border-[#CFC4AD] hover:bg-[#EAE3D1] rounded"
                >
                  <RotateCcw className="w-3 h-3" />
                  Khôi phục bản AI
                </button>
              )}
              {onSwitchToRawCode && (
                <button
                  type="button"
                  onClick={onSwitchToRawCode}
                  className="text-xs text-[#6B5F4F] hover:text-[#231F1B] hover:underline"
                >
                  Sửa mã nâng cao
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-[#E6DEC9]">
            <span className="text-[11px] font-medium text-[#6B5F4F] mr-1">Chèn nhanh:</span>
            {QUICK_PHYSICS_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertTextAtCursor(sym);
                  emitCleanedHtml();
                }}
                className="min-w-[24px] h-6 px-1.5 text-xs font-medium text-[#231F1B] bg-white border border-[#D6CCB8] hover:bg-[#EFEAD8] hover:border-[#7B1E23] rounded transition-colors"
              >
                {sym}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#6B5F4F]">
            Nhấp trực tiếp vào bất kỳ dòng chữ hoặc ô bảng nào bên dưới để gõ sửa như Word. Nhấp vào công thức để sửa nhanh hoặc đổi sang chữ thường.
          </p>
        </div>
      )}

      {/* Friendly inline formula helper when user clicks on a rendered KaTeX formula */}
      {mathDraft && (
        <div className="bg-[#FFFDF7] border-2 border-[#7B1E23]/40 rounded p-3 shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#7B1E23]">
              <span>Chỉnh nhanh công thức</span>
              <span className="px-2.5 py-1 bg-white border border-[#D6CCB8] rounded text-sm text-black">
                <span dangerouslySetInnerHTML={{ __html: liveMathPreviewHtml }} />
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                activeMathElRef.current = null;
                setMathDraft(null);
              }}
              className="p-1 text-[#6B5F4F] hover:text-[#231F1B] rounded"
              aria-label="Đóng khung sửa công thức"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={mathDraft.latex}
              onChange={(e) => setMathDraft({ ...mathDraft, latex: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyMathDraft();
                } else if (e.key === 'Escape') {
                  activeMathElRef.current = null;
                  setMathDraft(null);
                }
              }}
              className="flex-1 min-w-[200px] px-2.5 py-1.5 text-sm bg-white border border-[#C6BA9F] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#7B1E23]/30"
              placeholder="Sửa số liệu hoặc ký hiệu công thức..."
            />
            <button
              type="button"
              onClick={applyMathDraft}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#2C5545] hover:bg-[#224437] rounded"
            >
              <Check className="w-3.5 h-3.5" />
              Cập nhật
            </button>
            <button
              type="button"
              onClick={convertFormulaToPlainText}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#7B1E23] bg-[#F5EAEB] border border-[#D8B4B7] hover:bg-[#EED9DB] rounded"
              title="Biến công thức thành chữ thường (ω, φ, π...) để gõ sửa trực tiếp bằng bàn phím"
            >
              <Type className="w-3.5 h-3.5" />
              Đổi sang chữ thường để gõ tự do
            </button>
            <button
              type="button"
              onClick={deleteActiveFormula}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#5A5043] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#FAEDED] hover:text-[#8B1E24] rounded"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa
            </button>
          </div>
        </div>
      )}

      {/* Direct Word-like editable paper surface */}
      <div className="relative">
        {isPreparing && (
          <div className="py-8 text-center text-xs text-[#6B5F4F]">
            Đang chuẩn bị trang chỉnh sửa trực quan...
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          spellCheck={false}
          onInput={emitCleanedHtml}
          onBlur={emitCleanedHtml}
          onClick={handleEditorClick}
          className={`physics-paper ${fontClass} min-h-[160px] outline-none ring-2 ring-[#2C5545]/25 focus:ring-[#2C5545]/60 rounded px-4 sm:px-6 py-4 bg-white transition-shadow`}
        />
      </div>
    </div>
  );
};

import React from 'react';
import {
  X,
  FileDown,
  Loader2,
  Bold,
  Italic,
  Underline,
  Superscript,
  Subscript,
  AlignLeft,
  AlignCenter,
  AlignJustify,
} from 'lucide-react';
import type { DigitizedPage, DocumentFontFamily } from '../types';
import {
  VisualWordPageEditor,
  QUICK_PHYSICS_SYMBOLS,
  execWordFormatCommand,
  insertTextAtCursor,
} from './VisualWordPageEditor';

interface PdfPreExportStudioModalProps {
  isOpen: boolean;
  pages: DigitizedPage[];
  fontFamily: DocumentFontFamily;
  isExportingPdf: boolean;
  onClose: () => void;
  onChangePageHtml: (pageNumber: number, nextHtml: string) => void;
  onResetPageHtml: (pageNumber: number) => void;
  onRemovePage: (pageNumber: number) => void;
  onExportPdf: () => void;
}

export const PdfPreExportStudioModal: React.FC<PdfPreExportStudioModalProps> = ({
  isOpen,
  pages,
  fontFamily,
  isExportingPdf,
  onClose,
  onChangePageHtml,
  onResetPageHtml,
  onRemovePage,
  onExportPdf,
}) => {
  if (!isOpen) return null;

  const readyPages = pages.filter(
    (p) => (p.editedHtml && p.editedHtml.trim().length > 0) || p.markdown.trim().length > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#E8E2D2]"
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa tài liệu PDF trước khi xuất"
    >
      {/* Top Sticky Word-Style Ribbon Header */}
      <header className="shrink-0 bg-[#F3EEE1] border-b-2 border-[#D6CCB8] shadow-sm">
        <div className="max-w-[1200px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#7B1E23] leading-tight">
              Chỉnh sửa PDF trực tiếp trước khi xuất (như Word)
            </h2>
            <p className="text-xs text-[#5A5043]">
              Nhấp thẳng vào bất kỳ chữ hay ô bảng nào để gõ sửa · Rê chuột lên góc phải trang để bấm{' '}
              <strong className="font-semibold text-[#231F1B]">×</strong> xóa trang thừa · Còn{' '}
              <strong className="font-mono tabular-nums text-[#231F1B]">{readyPages.length}</strong>{' '}
              trang
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isExportingPdf || readyPages.length === 0}
              onClick={onExportPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#8B1E24] hover:bg-[#70161B] disabled:opacity-45 rounded transition-colors whitespace-nowrap"
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              {isExportingPdf ? 'Đang tạo PDF...' : 'Tải file PDF ngay'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs sm:text-sm font-medium text-[#2E2720] bg-[#FAF8F2] border border-[#C9BEA6] hover:bg-[#EAE3D1] rounded transition-colors"
            >
              <X className="w-4 h-4" />
              Đóng
            </button>
          </div>
        </div>

        {/* Shared Formatting + Physics Symbols Toolbar */}
        <div className="bg-[#FAF8F2] border-t border-[#E0D7C5]">
          <div className="max-w-[1200px] mx-auto px-4 py-1.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              title="In đậm (Ctrl+B)"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormatCommand('bold');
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
              }}
              className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <span className="h-4 w-px bg-[#D6CCB8] mx-0.5" aria-hidden="true" />
            <button
              type="button"
              title="Số mũ (x²)"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormatCommand('superscript');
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
              }}
              className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
            >
              <Subscript className="w-3.5 h-3.5" />
            </button>
            <span className="h-4 w-px bg-[#D6CCB8] mx-0.5" aria-hidden="true" />
            <button
              type="button"
              title="Căn trái"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormatCommand('justifyLeft');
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
              }}
              className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Căn đều"
              onMouseDown={(e) => {
                e.preventDefault();
                execWordFormatCommand('justifyFull');
              }}
              className="p-1.5 rounded border border-transparent hover:border-[#CFC4AD] hover:bg-white text-[#2E2720]"
            >
              <AlignJustify className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-[#D6CCB8] mx-1" aria-hidden="true" />
            <span className="text-[11px] font-medium text-[#6B5F4F]">Ký hiệu:</span>
            {QUICK_PHYSICS_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertTextAtCursor(sym);
                }}
                className="min-w-[24px] h-6 px-1.5 text-xs font-medium text-[#231F1B] bg-white border border-[#D6CCB8] hover:bg-[#EFEAD8] hover:border-[#7B1E23] rounded transition-colors"
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Scrollable A4 Sheets Workspace */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        {readyPages.length === 0 ? (
          <div className="max-w-[794px] mx-auto bg-white border border-[#D6CCB8] rounded p-12 text-center text-sm text-[#5A5043]">
            Không còn trang nào trong tài liệu. Hãy đóng cửa sổ này để số hóa thêm trang mới.
          </div>
        ) : (
          <div className="max-w-[820px] mx-auto space-y-6">
            {readyPages.map((page, idx) => (
              <div
                key={`pdf-studio-${page.pageNumber}`}
                className="relative group bg-white border border-[#CFC4AD] shadow-md rounded-sm px-6 sm:px-10 py-8"
              >
                {/* Subtle page indicator at top-left */}
                <div className="mb-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8C8273] select-none">
                  <span>
                    Trang PDF #{idx + 1} (từ trang gốc {page.pageNumber})
                  </span>
                  {page.editedHtml && (
                    <button
                      type="button"
                      onClick={() => onResetPageHtml(page.pageNumber)}
                      className="text-[11px] font-sans text-[#6B5F4F] hover:text-[#7B1E23] hover:underline"
                    >
                      Khôi phục bản AI
                    </button>
                  )}
                </div>

                {/* Hover gray "X" remove button at top-right corner */}
                <button
                  type="button"
                  onClick={() => onRemovePage(page.pageNumber)}
                  title="Xóa trang này khỏi tài liệu PDF"
                  aria-label={`Xóa trang ${page.pageNumber} khỏi tài liệu`}
                  className="absolute top-2.5 right-2.5 w-7 h-7 flex items-center justify-center rounded-full text-[#8C8273] hover:text-[#7B1E23] hover:bg-[#F3ECE1] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                >
                  <X className="w-4 h-4" />
                </button>

                <VisualWordPageEditor
                  markdown={page.markdown}
                  editedHtml={page.editedHtml}
                  originalDataUrl={page.originalDataUrl}
                  pageNumber={page.pageNumber}
                  fontFamily={fontFamily}
                  showToolbar={false}
                  onChangeHtml={(nextHtml) => onChangePageHtml(page.pageNumber, nextHtml)}
                  onResetToAi={() => onResetPageHtml(page.pageNumber)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

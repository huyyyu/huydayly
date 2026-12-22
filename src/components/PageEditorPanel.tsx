import React, { useRef, useState } from 'react';
import { RotateCcw, Copy, Check } from 'lucide-react';

interface PageEditorPanelProps {
  value: string;
  originalAiValue: string;
  onChange: (nextValue: string) => void;
}

const LATEX_SNIPPETS: Array<{ label: string; snippet: string; title: string }> = [
  { label: 'B', snippet: '**văn bản đậm**', title: 'Chữ đậm' },
  { label: 'I', snippet: '*văn bản nghiêng*', title: 'Chữ nghiêng' },
  { label: 'Phân số', snippet: '$\\frac{a}{b}$', title: 'Chèn phân số LaTeX' },
  { label: 'Vectơ', snippet: '$\\vec{F}$', title: 'Chèn ký hiệu vectơ' },
  { label: 'Căn bậc 2', snippet: '$\\sqrt{x}$', title: 'Chèn căn bậc hai' },
  { label: 'Lũy thừa', snippet: '$10^{-6}$', title: 'Chèn số mũ' },
  { label: 'Độ (°)', snippet: '$30^\\circ$', title: 'Chèn ký hiệu độ' },
  { label: 'Ω', snippet: '$\\Omega$', title: 'Chèn đơn vị Ôm' },
  { label: 'Δ', snippet: '$\\Delta$', title: 'Chèn ký hiệu Delta' },
  { label: 'π', snippet: '$\\pi$', title: 'Chèn ký hiệu Pi' },
  { label: 'ω', snippet: '$\\omega$', title: 'Chèn tần số góc Omega' },
  { label: 'LaTeX khối', snippet: '\n$$\nx = A\\cos(\\omega t + \\varphi)\n$$\n', title: 'Chèn công thức căn giữa' },
];

export const PageEditorPanel: React.FC<PageEditorPanelProps> = ({
  value,
  originalAiValue,
  onChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [copied, setCopied] = useState(false);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial in restricted iframe
    }
  };

  const isModified = value !== originalAiValue && originalAiValue.length > 0;

  return (
    <div className="flex flex-col border border-[#CFC4AD] rounded bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#F4F0E5] border-b border-[#D6CCB8]">
        <div className="flex flex-wrap items-center gap-1">
          {LATEX_SNIPPETS.map((item) => (
            <button
              key={item.label}
              type="button"
              title={item.title}
              onClick={() => insertSnippet(item.snippet)}
              className={`px-2 py-1 text-xs font-medium text-[#2E2720] bg-white border border-[#CFC4AD] rounded hover:border-[#7B1E23] hover:text-[#7B1E23] transition-colors whitespace-nowrap ${
                item.label === 'B' ? 'font-bold' : item.label === 'I' ? 'italic' : ''
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isModified && (
            <button
              type="button"
              onClick={() => onChange(originalAiValue)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#4A4136] hover:text-[#231F1B] hover:bg-[#E7DFCD] rounded transition-colors whitespace-nowrap"
              title="Khôi phục nguyên bản từ AI"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Khôi phục AI
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#4A4136] hover:text-[#231F1B] hover:bg-[#E7DFCD] rounded transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#2C5545]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Đã chép' : 'Sao chép mã'}
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        rows={13}
        placeholder="Chỉnh sửa trực tiếp nội dung Markdown, công thức LaTeX ($...$) hoặc mã hình vẽ SVG tại đây..."
        className="code-editor w-full p-4 text-[13px] leading-relaxed text-[#231F1B] bg-white resize-y focus:outline-none min-h-[240px]"
      />
    </div>
  );
};

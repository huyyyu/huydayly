import React, { useRef, useState } from 'react';
import { Upload, FileText, Loader2 } from 'lucide-react';

interface UploadDropzoneProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  isLoadingFile: boolean;
  errorMessage: string | null;
}

export const UploadDropzone: React.FC<UploadDropzoneProps> = ({
  onFileSelected,
  onLoadSample,
  isLoadingFile,
  errorMessage,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    e.target.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="bg-[#FAF8F2] border border-[#D6CCB8] rounded-md overflow-hidden">
        <div className="px-6 py-3 bg-[#EFEAD8] border-b border-[#D6CCB8] flex items-center justify-between gap-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#7B1E23]">
            Tiếp nhận &amp; Phục hồi Tài liệu Vật lý
          </h2>
          <span className="text-xs text-[#5E5346] font-mono tabular-nums">
            Hỗ trợ tối đa 100 MB · Xử lý từng trang cục bộ
          </span>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-5">
            <h1 className="text-2xl font-bold tracking-tight text-[#231F1B] leading-snug [text-wrap:balance]">
              Số hóa bản scan giáo khoa &amp; đề thi Vật lý sang chuẩn in ấn
            </h1>
            <p className="text-sm text-[#4F463B] leading-relaxed">
              Tự động lọc sạch chữ chìm, vết ố và viền đen bản photocopy; giữ nguyên 100% nội dung gốc, chuẩn hóa công thức Vật lý bằng LaTeX và dựng lại sơ đồ mạch điện, đồ thị bằng đồ họa vector SVG nền trắng.
            </p>

            <dl className="pt-4 border-t border-[#DDD4C1] space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#6B5F4F]">Định dạng đầu vào</dt>
                <dd className="font-semibold text-[#231F1B]">PDF, PNG, JPG, WEBP</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#6B5F4F]">Dung lượng cho phép</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#231F1B]">Tối đa 100 MB</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#6B5F4F]">Công thức &amp; Sơ đồ</dt>
                <dd className="font-semibold text-[#231F1B]">LaTeX (KaTeX) · Vector SVG</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[#6B5F4F]">Xuất bản tài liệu</dt>
                <dd className="font-semibold text-[#231F1B]">Tệp PDF chuẩn A4</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !isLoadingFile && inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isLoadingFile) {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className={`relative flex flex-col items-center justify-center text-center px-8 py-12 rounded border-2 border-dashed transition-colors cursor-pointer bg-white ${
                isDragging
                  ? 'border-[#2C5545] bg-[#EEF4F1]'
                  : 'border-[#C6BA9F] hover:border-[#7B1E23] hover:bg-[#FCFBF8]'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="w-12 h-12 rounded bg-[#F2EDE0] border border-[#D6CCB8] flex items-center justify-center mb-4 text-[#7B1E23]">
                {isLoadingFile ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>

              <p className="text-base font-bold text-[#231F1B]">
                {isLoadingFile
                  ? 'Đang đọc cấu trúc tài liệu...'
                  : 'Kéo thả tệp PDF hoặc hình ảnh scan vào khung này'}
              </p>
              <p className="mt-1.5 text-sm text-[#6B5F4F]">
                hoặc nhấn để chọn từ máy tính · dung lượng tối đa{' '}
                <span className="font-mono tabular-nums font-medium text-[#231F1B]">100 MB</span>
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <span className="px-4 py-2 text-sm font-semibold text-white bg-[#2C5545] hover:bg-[#224437] rounded transition-colors">
                  Chọn tệp tài liệu
                </span>
                <button
                  type="button"
                  disabled={isLoadingFile}
                  onClick={(e) => {
                    e.stopPropagation();
                    onLoadSample();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#3B332B] bg-[#F5F1E6] border border-[#CFC4AD] hover:bg-[#EBE4D2] rounded transition-colors whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-[#7B1E23]" />
                  Thử với đề Vật lý mẫu
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="px-4 py-3 text-sm text-[#8B1E24] bg-[#FAEDED] border border-[#DFB5B5] rounded">
                {errorMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#DDD4C1] text-xs text-[#5A5043]">
              <div>
                <p className="font-bold text-[#231F1B]">1. Tách trang tại máy</p>
                <p className="mt-1 leading-relaxed">
                  Đọc và cắt đúng phạm vi trang đã nhập bằng pdf.js mà không tải cả tệp 100 MB lên máy chủ.
                </p>
              </div>
              <div>
                <p className="font-bold text-[#231F1B]">2. Tái tạo LaTeX &amp; SVG</p>
                <p className="mt-1 leading-relaxed">
                  Giữ nguyên câu chữ, công thức hiển thị bằng KaTeX và hình vẽ Vật lý được dựng mới sắc nét.
                </p>
              </div>
              <div>
                <p className="font-bold text-[#231F1B]">3. Đối chiếu &amp; Xuất bản</p>
                <p className="mt-1 leading-relaxed">
                  So sánh song song với bản gốc, chỉnh sửa trực tiếp rồi xuất tệp PDF chuẩn A4.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

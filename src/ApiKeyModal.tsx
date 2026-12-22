import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, KeyRound, ExternalLink, Check, Trash2, RotateCcw } from 'lucide-react';
import {
  DEFAULT_DAILY_QUOTA,
  DEFAULT_MODEL,
  PRESET_MODELS,
  type GeminiModelId,
  type QuotaUsageState,
} from '../types';

const CUSTOM_OPTION_VALUE = '__custom__';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedApiKey: string;
  hasServerKey: boolean;
  onSaveApiKey: (key: string) => void;
  selectedModel: GeminiModelId;
  onSaveModel: (model: GeminiModelId) => void;
  quotaUsage: QuotaUsageState;
  onUpdateDailyQuota: (limit: number) => void;
  onResetTodayUsage: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  savedApiKey,
  hasServerKey,
  onSaveApiKey,
  selectedModel,
  onSaveModel,
  quotaUsage,
  onUpdateDailyQuota,
  onResetTodayUsage,
}) => {
  const [inputKey, setInputKey] = useState(savedApiKey);
  const [showKey, setShowKey] = useState(false);
  const [modelSelect, setModelSelect] = useState<string>(DEFAULT_MODEL);
  const [customModelInput, setCustomModelInput] = useState<string>('');
  const [quotaInput, setQuotaInput] = useState<string>(String(quotaUsage.dailyLimit));
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setInputKey(savedApiKey);
      const isPreset = PRESET_MODELS.some((m) => m.id === selectedModel);
      if (isPreset) {
        setModelSelect(selectedModel);
        setCustomModelInput('');
      } else {
        setModelSelect(CUSTOM_OPTION_VALUE);
        setCustomModelInput(selectedModel);
      }
      setQuotaInput(String(quotaUsage.dailyLimit));
      setSavedNotice(false);
    }
  }, [isOpen, savedApiKey, selectedModel, quotaUsage.dailyLimit]);

  if (!isOpen) return null;

  const resolvedModel =
    modelSelect === CUSTOM_OPTION_VALUE
      ? customModelInput.trim().replace(/^models\//i, '') || DEFAULT_MODEL
      : modelSelect;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(inputKey.trim());
    onSaveModel(resolvedModel);
    const parsedQuota = parseInt(quotaInput, 10);
    onUpdateDailyQuota(Number.isFinite(parsedQuota) ? parsedQuota : DEFAULT_DAILY_QUOTA);
    setSavedNotice(true);
    setTimeout(() => {
      onClose();
    }, 500);
  };

  const handleClear = () => {
    setInputKey('');
    onSaveApiKey('');
    setSavedNotice(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1A15]/55 p-4 backdrop-blur-[1.5px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FAF8F2] border border-[#C9BEA6] rounded-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 bg-[#EFEAD8] border-b border-[#D6CCB8]">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#7B1E23] shrink-0" />
            <h2 id="api-key-modal-title" className="text-base font-bold text-[#7B1E23]">
              Cài đặt API Gemini &amp; Hạn mức sử dụng
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 text-[#5A5043] hover:text-[#231F1B] hover:bg-[#E4DCC6] rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Model Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="settings-model-select" className="text-sm font-semibold text-[#231F1B]">
                Mô hình Trí tuệ nhân tạo (Model)
              </label>
              <span className="text-xs font-mono text-[#6B5F4F] truncate max-w-[220px]">
                {resolvedModel}
              </span>
            </div>

            <select
              id="settings-model-select"
              value={modelSelect}
              onChange={(e) => setModelSelect(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#CFC4AD] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#7B1E23]/30 focus:border-[#7B1E23]"
            >
              {PRESET_MODELS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
              <option value={CUSTOM_OPTION_VALUE}>Tự nhập tên model tùy chỉnh...</option>
            </select>

            {modelSelect === CUSTOM_OPTION_VALUE && (
              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor="custom-model-input"
                  className="block text-xs font-medium text-[#5A5043]"
                >
                  Tên model tùy chỉnh (ví dụ: gemini-helium, gemini-3.5-flash-lite)
                </label>
                <input
                  id="custom-model-input"
                  type="text"
                  value={customModelInput}
                  onChange={(e) => setCustomModelInput(e.target.value)}
                  placeholder="gemini-helium"
                  spellCheck={false}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-[#CFC4AD] rounded text-[#231F1B] placeholder:text-[#9A8E7A] focus:outline-none focus:ring-2 focus:ring-[#7B1E23]/30 focus:border-[#7B1E23]"
                />
              </div>
            )}

            <p className="text-xs text-[#6B5F4F] leading-relaxed">
              Hai model hoạt động ổn định nhất hiện nay là <code className="text-[#231F1B]">gemini-helium</code> và <code className="text-[#231F1B]">gemini-3.5-flash-lite</code> (các dòng 2.5 cũ đã bị Google ngừng hỗ trợ cho khóa mới nên đã được gỡ bỏ).
            </p>
          </div>

          <hr className="border-[#DDD4C1]" />

          {/* Quota Settings */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="daily-quota-input" className="text-sm font-semibold text-[#231F1B]">
                Hạn mức lượt gọi mỗi ngày (lượt/ngày)
              </label>
              <button
                type="button"
                onClick={onResetTodayUsage}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7B1E23] hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Đặt lại bộ đếm hôm nay ({quotaUsage.requestsUsed})
              </button>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="daily-quota-input"
                type="text"
                inputMode="numeric"
                value={quotaInput}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^\d*$/.test(v)) setQuotaInput(v);
                }}
                placeholder="250"
                className="w-36 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#CFC4AD] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#7B1E23]/30 focus:border-[#7B1E23]"
              />
              <span className="text-xs text-[#6B5F4F]">
                Gói miễn phí phổ biến: 250 – 1.000 lượt/ngày (tự làm mới mỗi ngày).
              </span>
            </div>
          </div>

          <hr className="border-[#DDD4C1]" />

          {/* API Key Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="gemini-api-key-input" className="text-sm font-semibold text-[#231F1B]">
                Gemini API Key cá nhân
              </label>
              <span className="text-xs text-[#6B5F4F]">
                {savedApiKey
                  ? 'Đang dùng khóa cá nhân'
                  : hasServerKey
                  ? 'Đang dùng khóa mặc định hệ thống'
                  : 'Chưa thiết lập khóa API'}
              </span>
            </div>

            <div className="relative flex items-center">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="AIzaSy..."
                autoComplete="off"
                spellCheck={false}
                className="w-full pl-3.5 pr-11 py-2.5 text-sm font-mono bg-white border border-[#CFC4AD] rounded text-[#231F1B] placeholder:text-[#9A8E7A] focus:outline-none focus:ring-2 focus:ring-[#7B1E23]/30 focus:border-[#7B1E23]"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                className="absolute right-2 p-1.5 text-[#6B5F4F] hover:text-[#231F1B] rounded"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <p className="text-xs text-[#6B5F4F] leading-relaxed">
              Khóa API được lưu cục bộ trong <code className="text-[#231F1B]">localStorage</code> của trình duyệt.
              {hasServerKey && ' Nếu để trống, hệ thống tự động dùng khóa mặc định có sẵn.'}
            </p>
          </div>

          <div className="bg-[#F2EDE0] border border-[#D6CCB8] rounded p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#7B1E23]">
                Hướng dẫn lấy Gemini API Key miễn phí
              </h3>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2C5545] hover:underline whitespace-nowrap shrink-0"
              >
                Mở Google AI Studio
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <ol className="space-y-1.5 text-sm text-[#3B332B] leading-relaxed list-decimal list-inside">
              <li>
                Truy cập Google AI Studio tại{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs text-[#7B1E23] hover:underline"
                >
                  https://aistudio.google.com/apikey
                </a>
                .
              </li>
              <li>Đăng nhập bằng tài khoản Google của bạn.</li>
              <li>
                Nhấn nút <strong className="font-semibold text-[#231F1B]">&quot;Create API key&quot;</strong> (Tạo khóa API) và chọn một project có sẵn (hoặc tạo mới).
              </li>
              <li>
                Sao chép (Copy) mã API Key vừa tạo và dán vào ô bên trên rồi nhấn <strong className="font-semibold text-[#231F1B]">Lưu cài đặt</strong>.
              </li>
            </ol>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#DDD4C1]">
            <div>
              {savedApiKey && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#8B1E24] hover:bg-[#F3E2E2] rounded transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa khóa đã lưu
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#4A4136] bg-[#F2EDE0] border border-[#CFC4AD] hover:bg-[#E7DFCD] rounded transition-colors whitespace-nowrap"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#2C5545] hover:bg-[#224437] rounded transition-colors whitespace-nowrap"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-4 h-4" />
                    Đã lưu
                  </>
                ) : (
                  'Lưu cài đặt'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

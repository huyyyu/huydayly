export type GeminiModelId = string;

export interface ModelPreset {
  id: string;
  label: string;
  description: string;
}

export const PRESET_MODELS: ModelPreset[] = [
  {
    id: 'gemini-helium',
    label: 'gemini-helium (Gemini Flash — Khuyên dùng)',
    description: 'Nhanh, nhận diện chính xác văn bản Vật lý, công thức LaTeX và tọa độ hình vẽ',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'gemini-3.5-flash-lite (Nhanh · Tiết kiệm hạn mức)',
    description: 'Model tốc độ cao, hạn mức rộng và ổn định cho tài liệu nhiều trang',
  },
];

export const RETIRED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);

export const DEFAULT_MODEL: GeminiModelId = 'gemini-helium';

export type FigureMode = 'crop' | 'svg';

export type DocumentFontFamily = 'times' | 'be-vietnam' | 'arial';

export type PageStatus = 'pending' | 'rendering' | 'processing' | 'done' | 'error';

export type ViewMode = 'split' | 'continuous';

export interface TokenUsageInfo {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface QuotaUsageState {
  dateKey: string;
  requestsUsed: number;
  pagesSucceeded: number;
  totalTokensUsed: number;
  dailyLimit: number;
}

export interface DigitizedPage {
  pageNumber: number;
  status: PageStatus;
  originalDataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  markdown: string;
  originalAiMarkdown: string;
  editedHtml?: string;
  error?: string;
  errorStatusCode?: number;
  errorRawMessage?: string;
  errorKind?: 'recitation' | 'not_found' | 'quota' | 'auth' | 'other';
  modelUsed?: GeminiModelId;
  recoveryMode?: 'scan-restore' | 'pdf-text' | 'tesseract';
  recoveryNote?: string;
}

export interface LoadedDocument {
  kind: 'pdf' | 'image';
  fileName: string;
  fileSize: number;
  totalPages: number;
  objectUrl: string;
  imageDataUrl?: string;
  imageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
}

export const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
export const API_KEY_STORAGE_KEY = 'physdoc_gemini_api_key';
export const MODEL_STORAGE_KEY = 'physdoc_gemini_model';
export const QUOTA_STORAGE_KEY = 'physdoc_daily_quota_v1';
export const DEFAULT_DAILY_QUOTA = 250;

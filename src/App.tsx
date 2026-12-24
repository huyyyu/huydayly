import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Settings,
  Play,
  Square,
  FileText,
  FileDown,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Pencil,
  Eye,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Columns2,
  ScrollText,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import type {
  DigitizedPage,
  DocumentFontFamily,
  FigureMode,
  GeminiModelId,
  QuotaUsageState,
  TokenUsageInfo,
  ViewMode,
} from './types';
import {
  API_KEY_STORAGE_KEY,
  DEFAULT_MODEL,
  MODEL_STORAGE_KEY,
  PRESET_MODELS,
  RETIRED_MODELS,
} from './types';
import {
  formatFileSize,
  loadDocumentFile,
  renderSessionPage,
  type PdfSession,
} from './lib/pdfProcessor';
import {
  formatTokenCount,
  loadQuotaUsage,
  recordQuotaRequest,
  resetTodayQuotaUsage,
  updateDailyQuotaLimit,
} from './lib/quotaTracker';
import { createSamplePhysicsScanFile } from './lib/sampleScan';
import { exportPagesToPdfFile } from './lib/exportDocument';
import { runLocalPageTextExtraction } from './lib/localOcr';
import { digitizePageDirectInBrowser } from './lib/directGeminiClient';
import { ApiKeyModal } from './components/ApiKeyModal';
import { UploadDropzone } from './components/UploadDropzone';
import { PhysicsPaperView } from './components/PhysicsPaperView';
import { PageEditorPanel } from './components/PageEditorPanel';
import { VisualWordPageEditor } from './components/VisualWordPageEditor';
import { PdfPreExportStudioModal } from './components/PdfPreExportStudioModal';

/** Classic Vietnamese institutional Physics Atom Emblem (SVG) */
const PhysicsEmblem: React.FC = () => (
  <svg
    viewBox="0 0 48 48"
    className="w-10 h-10 shrink-0 text-[#7B1E23]"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <ellipse cx="24" cy="24" rx="19" ry="7.5" stroke="currentColor" strokeWidth="2" />
    <ellipse
      cx="24"
      cy="24"
      rx="19"
      ry="7.5"
      transform="rotate(60 24 24)"
      stroke="currentColor"
      strokeWidth="2"
    />
    <ellipse
      cx="24"
      cy="24"
      rx="19"
      ry="7.5"
      transform="rotate(120 24 24)"
      stroke="currentColor"
      strokeWidth="2"
    />
    <circle cx="24" cy="24" r="3.4" fill="currentColor" />
  </svg>
);

export default function App() {
  // API Key & Model state
  const [savedApiKey, setSavedApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [hasServerKey, setHasServerKey] = useState<boolean>(true);
  const [hasBackendApi, setHasBackendApi] = useState<boolean>(true);
  const [isApiModalOpen, setIsApiModalOpen] = useState<boolean>(false);

  const [model, setModel] = useState<GeminiModelId>(() => {
    try {
      const stored = localStorage.getItem(MODEL_STORAGE_KEY)?.trim();
      if (!stored || RETIRED_MODELS.has(stored)) {
        localStorage.setItem(MODEL_STORAGE_KEY, DEFAULT_MODEL);
        return DEFAULT_MODEL;
      }
      return stored;
    } catch {
      return DEFAULT_MODEL;
    }
  });

  // Daily Quota & Usage tracker
  const [quotaUsage, setQuotaUsage] = useState<QuotaUsageState>(() => loadQuotaUsage());

  // Loaded document session state
  const sessionRef = useRef<PdfSession | null>(null);
  const [docInfo, setDocInfo] = useState<PdfSession['docInfo'] | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Committed page range AND free-typing string draft inputs
  const [startPage, setStartPage] = useState<number>(1);
  const [endPage, setEndPage] = useState<number>(1);
  const [startPageInput, setStartPageInput] = useState<string>('1');
  const [endPageInput, setEndPageInput] = useState<string>('1');
  const [fontFamily, setFontFamily] = useState<DocumentFontFamily>('times');
  const [figureMode, setFigureMode] = useState<FigureMode>('crop');

  // Pre-digitization preview of startPage
  const [previewScanUrl, setPreviewScanUrl] = useState<string>('');
  const [previewScanLoading, setPreviewScanLoading] = useState<boolean>(false);

  // Digitization progress & results
  const [pages, setPages] = useState<DigitizedPage[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [currentProcessingPage, setCurrentProcessingPage] = useState<number | null>(null);
  const [progressStageText, setProgressStageText] = useState<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);
  const cancelRequestedRef = useRef<boolean>(false);

  // Viewer & editor controls
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [activePageIdx, setActivePageIdx] = useState<number>(0);
  const [editingPageNumber, setEditingPageNumber] = useState<number | null>(null);
  const [isRawCodeEditMode, setIsRawCodeEditMode] = useState<boolean>(false);
  const [isPdfStudioOpen, setIsPdfStudioOpen] = useState<boolean>(false);
  const [scanZoom, setScanZoom] = useState<number>(100);
  const [showContinuousScans, setShowContinuousScans] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [globalNotice, setGlobalNotice] = useState<{ type: 'error' | 'info'; message: string } | null>(null);

  // Check if Express backend (/api/status) is running & whether it provides a default server key
  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('Backend not available');
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error('Non-JSON response from static host');
        }
        return (await res.json()) as { hasServerKey?: boolean };
      })
      .then((data) => {
        if (active) {
          setHasBackendApi(true);
          setHasServerKey(Boolean(data.hasServerKey));
        }
      })
      .catch(() => {
        if (active) {
          // Static hosting (GitHub Pages, Vercel static, Netlify) -> switch to direct browser Gemini API
          setHasBackendApi(false);
          setHasServerKey(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Cleanup PDF.js session on unmount
  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        void sessionRef.current.destroy();
      }
    };
  }, []);

  // Render preview of startPage before digitization begins so user can confirm page range
  useEffect(() => {
    const session = sessionRef.current;
    if (!session || !docInfo || pages.length > 0) return;

    const clampedPage = Math.max(1, Math.min(startPage, docInfo.totalPages));
    let cancelled = false;
    setPreviewScanLoading(true);

    renderSessionPage(session, clampedPage)
      .then((res) => {
        if (!cancelled) {
          setPreviewScanUrl(res.dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setPreviewScanUrl('');
      })
      .finally(() => {
        if (!cancelled) setPreviewScanLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [docInfo, startPage, pages.length]);

  const handleSaveApiKey = (nextKey: string) => {
    setSavedApiKey(nextKey);
    try {
      if (nextKey) {
        localStorage.setItem(API_KEY_STORAGE_KEY, nextKey);
      } else {
        localStorage.removeItem(API_KEY_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const handleSaveModel = (nextModel: GeminiModelId) => {
    const cleaned = nextModel.trim().replace(/^models\//i, '') || DEFAULT_MODEL;
    setModel(cleaned);
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, cleaned);
    } catch {
      // ignore storage quota errors
    }
  };

  const handleUpdateDailyQuota = (limit: number) => {
    setQuotaUsage((prev) => updateDailyQuotaLimit(prev, limit));
  };

  const handleResetTodayUsage = () => {
    setQuotaUsage((prev) => resetTodayQuotaUsage(prev));
  };

  // Free-typing page range commitment helper (runs on blur, Enter, or Start click)
  const commitPageRangeInputs = useCallback(
    (rawStart: string, rawEnd: string, maxPages: number): { safeStart: number; safeEnd: number } => {
      const parsedStart = parseInt(rawStart.trim(), 10);
      const safeStart = Number.isFinite(parsedStart)
        ? Math.max(1, Math.min(parsedStart, maxPages))
        : 1;

      const parsedEnd = parseInt(rawEnd.trim(), 10);
      const safeEnd = Number.isFinite(parsedEnd)
        ? Math.max(safeStart, Math.min(parsedEnd, maxPages))
        : safeStart;

      setStartPage(safeStart);
      setEndPage(safeEnd);
      setStartPageInput(String(safeStart));
      setEndPageInput(String(safeEnd));

      return { safeStart, safeEnd };
    },
    []
  );

  const resetCurrentDocument = useCallback(async () => {
    if (isProcessing) {
      cancelRequestedRef.current = true;
      abortControllerRef.current?.abort();
    }
    if (sessionRef.current) {
      await sessionRef.current.destroy();
      sessionRef.current = null;
    }
    setDocInfo(null);
    setPages([]);
    setPreviewScanUrl('');
    setStartPage(1);
    setEndPage(1);
    setStartPageInput('1');
    setEndPageInput('1');
    setActivePageIdx(0);
    setEditingPageNumber(null);
    setGlobalNotice(null);
    setUploadError(null);
    setProgressStageText('');
    setCurrentProcessingPage(null);
  }, [isProcessing]);

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    setGlobalNotice(null);
    setIsLoadingFile(true);

    try {
      if (sessionRef.current) {
        await sessionRef.current.destroy();
        sessionRef.current = null;
      }

      const session = await loadDocumentFile(file);
      sessionRef.current = session;
      setDocInfo(session.docInfo);
      setPages([]);
      setActivePageIdx(0);
      setEditingPageNumber(null);
      const defaultEnd = Math.min(session.docInfo.totalPages, 5);
      setStartPage(1);
      setEndPage(defaultEnd);
      setStartPageInput('1');
      setEndPageInput(String(defaultEnd));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tải tệp tài liệu.';
      setUploadError(msg);
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleLoadSample = async () => {
    setIsLoadingFile(true);
    setUploadError(null);
    try {
      const sampleFile = await createSamplePhysicsScanFile();
      await handleFileSelected(sampleFile);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tạo tệp mẫu.';
      setUploadError(msg);
      setIsLoadingFile(false);
    }
  };

  const callDigitizeApi = async (
    base64: string,
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
    pageNumber: number,
    selectedModel: GeminiModelId,
    signal?: AbortSignal,
    studyMode?: boolean
  ): Promise<{ markdown: string; usage?: TokenUsageInfo; adaptedForStudy?: boolean }> => {
    const runDirectBrowserCall = async () => {
      try {
        const directRes = await digitizePageDirectInBrowser({
          apiKey: savedApiKey,
          base64,
          mimeType,
          pageNumber,
          selectedModel,
          figureMode,
          studyMode: Boolean(studyMode),
          signal,
        });
        setQuotaUsage((prev) => recordQuotaRequest(prev, true, directRes.usage));
        return {
          markdown: directRes.markdown,
          usage: directRes.usage,
          adaptedForStudy: directRes.adaptedForStudy,
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        setQuotaUsage((prev) => recordQuotaRequest(prev, false));
        const typed = err as Error & { statusCode?: number };
        if (typed.statusCode === 401) {
          setIsApiModalOpen(true);
        }
        throw err;
      }
    };

    // On static hosts (GitHub Pages / Vercel static / Netlify) without Express backend, call Gemini directly
    if (!hasBackendApi) {
      return runDirectBrowserCall();
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (savedApiKey.trim()) {
      headers['x-gemini-api-key'] = savedApiKey.trim();
    }

    let res: Response;
    try {
      res = await fetch('/api/digitize', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          model: selectedModel,
          pageNumber,
          figureMode,
          studyMode: Boolean(studyMode),
        }),
        signal,
      });
    } catch (fetchErr) {
      if (fetchErr instanceof DOMException && fetchErr.name === 'AbortError') {
        throw fetchErr;
      }
      setHasBackendApi(false);
      setHasServerKey(false);
      return runDirectBrowserCall();
    }

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    // Static hosting returns non-JSON 404/405 for POST /api/digitize -> seamlessly fall back to direct browser call
    if ((res.status === 404 || res.status === 405) && !isJson) {
      setHasBackendApi(false);
      setHasServerKey(false);
      return runDirectBrowserCall();
    }

    const data = (isJson ? await res.json().catch(() => ({})) : {}) as {
      markdown?: string;
      error?: string;
      statusCode?: number;
      rawError?: string;
      errorKind?: DigitizedPage['errorKind'];
      model?: string;
      adaptedForStudy?: boolean;
      usage?: TokenUsageInfo;
    };

    // Also detect static hosts that return empty/generic 404 without our structured error fields
    if ((res.status === 404 || res.status === 405) && !data.error && !data.rawError) {
      setHasBackendApi(false);
      setHasServerKey(false);
      return runDirectBrowserCall();
    }

    if (!res.ok) {
      setQuotaUsage((prev) => recordQuotaRequest(prev, false, data.usage));
      if (res.status === 401) {
        setIsApiModalOpen(true);
      }
      const err = new Error(
        data.error || `Lỗi máy chủ (HTTP ${res.status}): Không nhận được phản hồi hợp lệ.`
      ) as Error & {
        statusCode?: number;
        rawError?: string;
        errorKind?: DigitizedPage['errorKind'];
        modelUsed?: string;
      };
      err.statusCode = data.statusCode ?? res.status;
      err.rawError = data.rawError || data.error || `HTTP ${res.status} ${res.statusText}`;
      err.errorKind = data.errorKind || 'other';
      err.modelUsed = data.model || selectedModel;
      throw err;
    }

    setQuotaUsage((prev) => recordQuotaRequest(prev, true, data.usage));
    return {
      markdown: data.markdown || '',
      usage: data.usage,
      adaptedForStudy: data.adaptedForStudy,
    };
  };

  const handleStartDigitization = async () => {
    const session = sessionRef.current;
    if (!session || !docInfo) return;

    if (!savedApiKey.trim() && !hasServerKey) {
      setIsApiModalOpen(true);
      setGlobalNotice({
        type: 'error',
        message: 'Vui lòng nhập Gemini API Key trong phần Cài đặt API Gemini trước khi bắt đầu số hóa.',
      });
      return;
    }

    const { safeStart, safeEnd } = commitPageRangeInputs(
      startPageInput,
      endPageInput,
      docInfo.totalPages
    );

    const targetPageNumbers: number[] = [];
    for (let p = safeStart; p <= safeEnd; p++) {
      targetPageNumbers.push(p);
    }

    const initialPages: DigitizedPage[] = targetPageNumbers.map((pageNumber) => ({
      pageNumber,
      status: 'pending',
      originalDataUrl: '',
      mimeType: 'image/jpeg',
      markdown: '',
      originalAiMarkdown: '',
    }));

    setPages(initialPages);
    setActivePageIdx(0);
    setEditingPageNumber(null);
    setGlobalNotice(null);
    setIsProcessing(true);
    cancelRequestedRef.current = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Serialize pdf.js page canvas rendering to keep RAM low on 100MB PDFs,
    // while running up to 3 Gemini API digitization requests concurrently (~3-4x faster!)
    const CONCURRENCY = Math.min(3, targetPageNumbers.length);
    let nextQueueIdx = 0;
    let finishedCount = 0;
    let renderQueue: Promise<unknown> = Promise.resolve();
    const activePagesSet = new Set<number>();

    const updateProgressStatus = () => {
      if (cancelRequestedRef.current) return;
      const activeList = Array.from(activePagesSet).sort((a, b) => a - b);
      const pct = Math.round((finishedCount / Math.max(1, targetPageNumbers.length)) * 100);
      if (activeList.length > 1) {
        setProgressStageText(
          `Đang số hóa song song trang ${activeList.join(', ')} · hoàn tất ${finishedCount}/${targetPageNumbers.length} (${pct}%)`
        );
      } else if (activeList.length === 1) {
        setProgressStageText(
          `Đang xử lý trang ${activeList[0]}/${safeEnd} · hoàn tất ${finishedCount}/${targetPageNumbers.length} (${pct}%)`
        );
      }
    };

    const renderPageSerialized = (pageNum: number) => {
      const task = renderQueue.then(() => renderSessionPage(session, pageNum));
      renderQueue = task.catch(() => undefined);
      return task;
    };

    const runWorker = async () => {
      while (!cancelRequestedRef.current) {
        const myIdx = nextQueueIdx++;
        if (myIdx >= targetPageNumbers.length) break;

        const pageNumber = targetPageNumbers[myIdx];
        activePagesSet.add(pageNumber);
        setCurrentProcessingPage(pageNumber);
        updateProgressStatus();

        setPages((prev) =>
          prev.map((item) =>
            item.pageNumber === pageNumber
              ? { ...item, status: 'rendering', error: undefined }
              : item
          )
        );

        try {
          const rendered = await renderPageSerialized(pageNumber);
          if (cancelRequestedRef.current) break;

          setPages((prev) =>
            prev.map((item) =>
              item.pageNumber === pageNumber
                ? {
                    ...item,
                    status: 'processing',
                    originalDataUrl: rendered.dataUrl,
                    mimeType: rendered.mimeType,
                  }
                : item
            )
          );
          updateProgressStatus();

          const { markdown } = await callDigitizeApi(
            rendered.base64,
            rendered.mimeType,
            pageNumber,
            model,
            controller.signal
          );

          setPages((prev) =>
            prev.map((item) =>
              item.pageNumber === pageNumber
                ? {
                    ...item,
                    status: 'done',
                    markdown,
                    originalAiMarkdown: markdown,
                    modelUsed: model,
                    error: undefined,
                    errorStatusCode: undefined,
                    errorRawMessage: undefined,
                    errorKind: undefined,
                    recoveryMode: undefined,
                    recoveryNote: undefined,
                  }
                : item
            )
          );

          if (myIdx === 0) {
            setActivePageIdx(0);
          }
        } catch (err) {
          if (cancelRequestedRef.current || (err instanceof DOMException && err.name === 'AbortError')) {
            setPages((prev) =>
              prev.map((item) =>
                item.pageNumber === pageNumber && item.status !== 'done'
                  ? { ...item, status: 'pending', error: 'Đã dừng xử lý theo yêu cầu.' }
                  : item
              )
            );
            break;
          }
          const typedErr = err as Error & {
            statusCode?: number;
            rawError?: string;
            errorKind?: DigitizedPage['errorKind'];
            modelUsed?: string;
          };

          // If Google API blocks a page with copyright/recitation, auto-recover locally via
          // pure-white scan restoration (100% browser-local, keeps exact formulas & graphs for PDF)
          if (typedErr.errorKind === 'recitation') {
            const restoredMarkdown = `[[FIGURE: 0, 0, 1000, 1000 | Trang ${pageNumber} phục hồi sắc nét trực tiếp từ bản gốc]]`;
            setPages((prev) =>
              prev.map((item) =>
                item.pageNumber === pageNumber
                  ? {
                      ...item,
                      status: 'done',
                      markdown: restoredMarkdown,
                      originalAiMarkdown: restoredMarkdown,
                      error: undefined,
                      errorStatusCode: undefined,
                      errorRawMessage: undefined,
                      errorKind: undefined,
                      recoveryMode: 'scan-restore',
                      recoveryNote:
                        'Google API tự động chặn trang này do trùng lặp đề công khai — hệ thống đã tự tẩy trắng nền & làm nét trực tiếp từ bản gốc (giữ nguyên 100% chữ, công thức và đồ thị, sẵn sàng xuất PDF).',
                    }
                  : item
              )
            );
            if (myIdx === 0) {
              setActivePageIdx(0);
            }
          } else {
            const msg =
              typedErr instanceof Error ? typedErr.message : 'Lỗi không xác định khi số hóa trang.';
            setPages((prev) =>
              prev.map((item) =>
                item.pageNumber === pageNumber
                  ? {
                      ...item,
                      status: 'error',
                      error: msg,
                      errorStatusCode: typedErr.statusCode,
                      errorRawMessage: typedErr.rawError,
                      errorKind: typedErr.errorKind,
                      modelUsed: typedErr.modelUsed || model,
                    }
                  : item
              )
            );
            // Only pause briefly if the API signals rate limiting (HTTP 429)
            if (typedErr.statusCode === 429 && !cancelRequestedRef.current) {
              await new Promise((r) => setTimeout(r, 2000));
            }
          }
        } finally {
          activePagesSet.delete(pageNumber);
          finishedCount++;
          updateProgressStatus();
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));

    setIsProcessing(false);
    setCurrentProcessingPage(null);
    abortControllerRef.current = null;
    if (cancelRequestedRef.current) {
      setProgressStageText('Đã dừng xử lý. Bạn vẫn có thể xem và xuất các trang đã hoàn tất.');
    } else {
      setProgressStageText(`Hoàn tất xử lý trang ${safeStart}–${safeEnd} (100%)`);
    }
  };

  const handleStopDigitization = () => {
    cancelRequestedRef.current = true;
    abortControllerRef.current?.abort();
  };

  const handleRetrySinglePage = async (
    pageNumber: number,
    overrideModel?: GeminiModelId,
    studyMode = false
  ) => {
    const session = sessionRef.current;
    if (!session || isProcessing) return;

    const targetModel = overrideModel || model;
    if (overrideModel) {
      handleSaveModel(overrideModel);
    }

    setIsProcessing(true);
    setCurrentProcessingPage(pageNumber);
    setProgressStageText(
      studyMode
        ? `Đang biên soạn trang ${pageNumber} sang dạng phiếu dạy học (${targetModel})...`
        : `Đang số hóa lại trang ${pageNumber} với ${targetModel}...`
    );
    setGlobalNotice(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    cancelRequestedRef.current = false;

    setPages((prev) =>
      prev.map((item) =>
        item.pageNumber === pageNumber
          ? {
              ...item,
              status: 'processing',
              error: undefined,
              errorStatusCode: undefined,
              errorRawMessage: undefined,
              errorKind: undefined,
            }
          : item
      )
    );

    try {
      const rendered = await renderSessionPage(session, pageNumber);
      const { markdown } = await callDigitizeApi(
        rendered.base64,
        rendered.mimeType,
        pageNumber,
        targetModel,
        controller.signal,
        studyMode
      );

      setPages((prev) =>
        prev.map((item) =>
          item.pageNumber === pageNumber
            ? {
                ...item,
                status: 'done',
                originalDataUrl: rendered.dataUrl,
                mimeType: rendered.mimeType,
                markdown,
                originalAiMarkdown: markdown,
                modelUsed: targetModel,
                error: undefined,
                errorStatusCode: undefined,
                errorRawMessage: undefined,
                errorKind: undefined,
                recoveryMode: undefined,
                recoveryNote: undefined,
              }
            : item
        )
      );
      setProgressStageText(`Đã số hóa lại thành công trang ${pageNumber}.`);
    } catch (err) {
      const typedErr = err as Error & {
        statusCode?: number;
        rawError?: string;
        errorKind?: DigitizedPage['errorKind'];
        modelUsed?: string;
      };
      const msg = typedErr instanceof Error ? typedErr.message : 'Lỗi khi số hóa lại trang.';
      setPages((prev) =>
        prev.map((item) =>
          item.pageNumber === pageNumber
            ? {
                ...item,
                status: 'error',
                error: msg,
                errorStatusCode: typedErr.statusCode,
                errorRawMessage: typedErr.rawError,
                errorKind: typedErr.errorKind,
                modelUsed: typedErr.modelUsed || targetModel,
              }
            : item
        )
      );
      setProgressStageText('');
    } finally {
      setIsProcessing(false);
      setCurrentProcessingPage(null);
      abortControllerRef.current = null;
    }
  };

  /**
   * 100% local/offline scan restoration fallback: whitens gray scan background to #FFFFFF,
   * deepens faded ink & sharpens formulas/graphs without calling Gemini API.
   */
  const handleRestoreOriginalScanFallback = async (pageNumber: number) => {
    const existing = pages.find((p) => p.pageNumber === pageNumber);
    let dataUrl = existing?.originalDataUrl || '';
    let mimeType = existing?.mimeType || 'image/jpeg';

    if (!dataUrl && sessionRef.current) {
      try {
        const rendered = await renderSessionPage(sessionRef.current, pageNumber);
        dataUrl = rendered.dataUrl;
        mimeType = rendered.mimeType;
      } catch {
        setGlobalNotice({
          type: 'error',
          message: `Không thể đọc ảnh bản gốc của trang ${pageNumber}.`,
        });
        return;
      }
    }

    if (!dataUrl) return;

    const restoredMarkdown = `[[FIGURE: 0, 0, 1000, 1000 | Trang ${pageNumber} phục hồi sắc nét trực tiếp từ bản gốc]]`;

    setPages((prev) =>
      prev.map((item) =>
        item.pageNumber === pageNumber
          ? {
              ...item,
              status: 'done',
              originalDataUrl: dataUrl,
              mimeType,
              markdown: restoredMarkdown,
              originalAiMarkdown: restoredMarkdown,
              error: undefined,
              errorStatusCode: undefined,
              errorRawMessage: undefined,
              errorKind: undefined,
              recoveryMode: 'scan-restore',
              recoveryNote:
                'Đã tẩy trắng nền & làm nét trực tiếp trang gốc trên trình duyệt (không qua Google AI, giữ nguyên 100% chữ, công thức và đồ thị).',
            }
          : item
      )
    );
    setEditingPageNumber((curr) => (curr === pageNumber ? null : curr));
    setGlobalNotice({
      type: 'info',
      message: `Đã làm trắng nền & làm nét trực tiếp trang ${pageNumber} từ bản gốc (không qua AI) để ghép vào tệp PDF.`,
    });
  };

  /**
   * 100% browser-local text extraction (PDF text layer first, then Tesseract.js Vietnamese OCR).
   * Never calls Google Gemini API — zero copyright/recitation blocks and zero API quota usage.
   */
  const handleRunOfflineOcr = async (pageNumber: number) => {
    if (isProcessing) return;

    const existing = pages.find((p) => p.pageNumber === pageNumber);
    let dataUrl = existing?.originalDataUrl || '';
    let mimeType = existing?.mimeType || 'image/jpeg';

    setIsProcessing(true);
    setCurrentProcessingPage(pageNumber);
    setGlobalNotice(null);

    try {
      if (!dataUrl && sessionRef.current) {
        setProgressStageText(`Đang đọc ảnh trang ${pageNumber}...`);
        const rendered = await renderSessionPage(sessionRef.current, pageNumber);
        dataUrl = rendered.dataUrl;
        mimeType = rendered.mimeType;
      }

      if (!dataUrl) {
        throw new Error(`Không tìm thấy ảnh gốc cho trang ${pageNumber}.`);
      }

      const result = await runLocalPageTextExtraction(
        sessionRef.current,
        pageNumber,
        dataUrl,
        (statusLabel) => setProgressStageText(statusLabel)
      );

      const sourceNote =
        result.source === 'pdf-text'
          ? 'Đã trích xuất chữ trực tiếp từ lớp văn bản PDF trên máy (không qua Google API). Bạn có thể bấm "Chỉnh sửa" để tinh chỉnh công thức hoặc quay lại chế độ làm nét bản gốc.'
          : 'Đã nhận dạng chữ tiếng Việt ngoại tuyến trên trình duyệt bằng OCR (không qua Google API). Bạn có thể bấm "Chỉnh sửa" để hoàn thiện công thức hoặc quay lại chế độ làm nét bản gốc.';

      setPages((prev) =>
        prev.map((item) =>
          item.pageNumber === pageNumber
            ? {
                ...item,
                status: 'done',
                originalDataUrl: dataUrl,
                mimeType,
                markdown: result.markdown,
                originalAiMarkdown: result.markdown,
                error: undefined,
                errorStatusCode: undefined,
                errorRawMessage: undefined,
                errorKind: undefined,
                recoveryMode: result.source,
                recoveryNote: sourceNote,
              }
            : item
        )
      );
      setProgressStageText(`Đã trích xuất chữ ngoại tuyến thành công trang ${pageNumber}.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể chạy OCR ngoại tuyến trên trang này.';
      setGlobalNotice({ type: 'error', message: msg });
      setProgressStageText('');
    } finally {
      setIsProcessing(false);
      setCurrentProcessingPage(null);
    }
  };

  /** Allows opening the direct editor on an error-blocked page (e.g. copyright/recitation) */
  const handleManualEditFallback = (pageNumber: number) => {
    setPages((prev) =>
      prev.map((item) =>
        item.pageNumber === pageNumber
          ? {
              ...item,
              status: 'done',
              markdown:
                item.markdown ||
                `### Trang ${pageNumber}\n\n*(Nhập hoặc dán nội dung trang ${pageNumber} tại đây, hỗ trợ công thức LaTeX $...$ và mã SVG)*`,
              error: undefined,
              errorStatusCode: undefined,
              errorRawMessage: undefined,
              errorKind: undefined,
            }
          : item
      )
    );
    setEditingPageNumber(pageNumber);
  };

  const handleUpdatePageMarkdown = (pageNumber: number, nextMarkdown: string) => {
    setPages((prev) =>
      prev.map((item) =>
        item.pageNumber === pageNumber
          ? { ...item, markdown: nextMarkdown, editedHtml: undefined }
          : item
      )
    );
  };

  const handleUpdatePageHtml = (pageNumber: number, nextHtml: string) => {
    setPages((prev) =>
      prev.map((item) =>
        item.pageNumber === pageNumber ? { ...item, editedHtml: nextHtml } : item
      )
    );
  };

  const handleResetPageHtml = (pageNumber: number) => {
    setPages((prev) =>
      prev.map((item) =>
        item.pageNumber === pageNumber
          ? { ...item, editedHtml: undefined, markdown: item.originalAiMarkdown || item.markdown }
          : item
      )
    );
  };

  /** Removes a page completely from the current document & final PDF export */
  const handleRemovePage = (pageNumber: number) => {
    setPages((prev) => {
      const next = prev.filter((item) => item.pageNumber !== pageNumber);
      setActivePageIdx((curr) => {
        if (next.length === 0) return 0;
        return Math.min(curr, next.length - 1);
      });
      return next;
    });
    setEditingPageNumber((curr) => (curr === pageNumber ? null : curr));
  };

  const completedPages = pages.filter(
    (p) => (p.editedHtml && p.editedHtml.trim().length > 0) || p.markdown.trim().length > 0
  );
  const doneOrErrorCount = pages.filter((p) => p.status === 'done' || p.status === 'error').length;
  const progressPercent =
    pages.length > 0 ? Math.round((doneOrErrorCount / pages.length) * 100) : 0;

  const activePage = pages[activePageIdx] ?? null;

  const handleExportPdf = async () => {
    if (completedPages.length === 0) {
      setGlobalNotice({ type: 'error', message: 'Chưa có trang nào hoàn tất để xuất file PDF.' });
      return;
    }
    setIsExportingPdf(true);
    setGlobalNotice(null);
    try {
      await exportPagesToPdfFile(
        completedPages,
        docInfo?.fileName || 'tai_lieu_vat_ly',
        fontFamily
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể xuất file PDF.';
      setGlobalNotice({ type: 'error', message: msg });
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Quota display calculations
  const quotaPercent = Math.min(
    100,
    Math.round((quotaUsage.requestsUsed / Math.max(1, quotaUsage.dailyLimit)) * 100)
  );
  const quotaRemaining = Math.max(0, quotaUsage.dailyLimit - quotaUsage.requestsUsed);
  const quotaBarColor =
    quotaPercent >= 95
      ? 'bg-[#8B1E24]'
      : quotaPercent >= 75
      ? 'bg-[#B45309]'
      : 'bg-[#2C5545]';

  // Live preview of selected count based on typed inputs
  const typedStartNum = parseInt(startPageInput, 10);
  const typedEndNum = parseInt(endPageInput, 10);
  const displaySelectedCount =
    docInfo && Number.isFinite(typedStartNum) && Number.isFinite(typedEndNum) && typedEndNum >= typedStartNum
      ? Math.min(docInfo.totalPages, typedEndNum) - Math.max(1, typedStartNum) + 1
      : Math.max(1, endPage - startPage + 1);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F2E8] text-[#231F1B]">
      {/* Classic Vietnamese State Institutional Header */}
      <header className="sticky top-0 z-30 bg-[#F3EEE1] border-b-2 border-[#D6CCB8]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => void resetCurrentDocument()}
            className="flex items-center gap-3.5 text-left group shrink-0"
          >
            <PhysicsEmblem />
            <div>
              <div className="text-lg sm:text-xl font-extrabold tracking-tight text-[#7B1E23] group-hover:text-[#5E1418] transition-colors leading-tight">
                HỆ THỐNG SỐ HÓA TÀI LIỆU VẬT LÝ
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#5A5043] leading-snug mt-0.5">
                Số hóa &amp; Phục hồi Tài liệu Giáo khoa
              </div>
            </div>
          </button>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsApiModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#2E2720] bg-[#FAF8F2] border border-[#C9BEA6] hover:bg-[#EFEAD8] hover:border-[#A99B7F] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="w-4 h-4 text-[#7B1E23]" />
              Cài đặt API Gemini
            </button>
          </div>
        </div>
      </header>

      {/* Quota & Daily Usage Status Bar */}
      <div className="bg-[#EFEAD8]/80 border-b border-[#D6CCB8]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4A4136]">
            <span className="font-semibold text-[#231F1B]">Hạn mức API hôm nay</span>
            <span aria-hidden="true" className="text-[#B8AC94]">·</span>
            <span className="font-mono tabular-nums">
              Đã dùng:{' '}
              <strong className="font-semibold text-[#231F1B]">
                {quotaUsage.requestsUsed} / {quotaUsage.dailyLimit}
              </strong>{' '}
              lượt ({quotaPercent}%)
            </span>
            <span aria-hidden="true" className="text-[#B8AC94]">·</span>
            <span className="font-mono tabular-nums">
              Còn lại: <strong className="font-semibold text-[#2C5545]">{quotaRemaining}</strong> lượt
            </span>
            {quotaUsage.totalTokensUsed > 0 && (
              <>
                <span aria-hidden="true" className="text-[#B8AC94]">·</span>
                <span className="font-mono tabular-nums text-[#5A5043]">
                  Token đã dùng: {formatTokenCount(quotaUsage.totalTokensUsed)}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 flex-1 sm:flex-initial min-w-[200px] sm:min-w-[260px]">
            <div className="flex-1 h-2 bg-[#DFD7C4] rounded-full overflow-hidden border border-[#CFC4AD]">
              <div
                className={`h-full transition-all duration-300 ${quotaBarColor}`}
                style={{ width: `${Math.max(quotaUsage.requestsUsed > 0 ? 3 : 0, quotaPercent)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setIsApiModalOpen(true)}
              className="text-xs font-medium text-[#7B1E23] hover:underline whitespace-nowrap shrink-0"
            >
              Chỉnh hạn mức
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1">
        {!docInfo ? (
          <UploadDropzone
            onFileSelected={(f) => void handleFileSelected(f)}
            onLoadSample={() => void handleLoadSample()}
            isLoadingFile={isLoadingFile}
            errorMessage={uploadError}
          />
        ) : (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 space-y-4">
            {/* Compact Classic Control Strip (Matches Image 1) */}
            <section className="bg-[#FAF8F2] border border-[#D6CCB8] rounded-md p-3.5 sm:px-5 sm:py-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                {/* Left Group: File + Page Range (Free Keyboard Input) + AI Model + Paper Font */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                  {/* File info & Change file */}
                  <div className="flex items-center gap-2.5 pr-4 border-r border-[#DDD4C1]">
                    <FileText className="w-4 h-4 text-[#7B1E23] shrink-0" />
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span
                        className="text-sm font-semibold text-[#231F1B] truncate max-w-[200px] sm:max-w-[240px]"
                        title={docInfo.fileName}
                      >
                        {docInfo.fileName}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#6B5F4F] whitespace-nowrap">
                        ({formatFileSize(docInfo.fileSize)} · {docInfo.totalPages} tr.)
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => void resetCurrentDocument()}
                      className="px-2.5 py-1 text-xs font-medium text-[#3B332B] bg-[#F3EEE1] border border-[#CFC4AD] hover:bg-[#E7DFCD] disabled:opacity-50 rounded transition-colors whitespace-nowrap"
                    >
                      Đổi file
                    </button>
                  </div>

                  {/* Page Range: Free Keyboard Input */}
                  <div className="flex items-center gap-2 pr-4 border-r border-[#DDD4C1]">
                    <label
                      htmlFor="start-page-input"
                      className="text-xs sm:text-sm font-medium text-[#4A4136] whitespace-nowrap"
                    >
                      Trang:
                    </label>
                    <input
                      id="start-page-input"
                      type="text"
                      inputMode="numeric"
                      aria-label="Trang bắt đầu"
                      disabled={isProcessing || docInfo.totalPages === 1}
                      value={startPageInput}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setStartPageInput(val);
                          const parsed = parseInt(val, 10);
                          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= docInfo.totalPages) {
                            setStartPage(parsed);
                          }
                        }
                      }}
                      onBlur={() =>
                        commitPageRangeInputs(startPageInput, endPageInput, docInfo.totalPages)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitPageRangeInputs(startPageInput, endPageInput, docInfo.totalPages);
                        }
                      }}
                      placeholder="1"
                      className="w-16 px-2.5 py-1.5 text-sm text-center font-mono tabular-nums bg-white border border-[#C9BEA6] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#2C5545]/30 focus:border-[#2C5545] disabled:bg-[#EFEAD8]"
                    />
                    <span className="text-xs sm:text-sm text-[#5A5043]">đến</span>
                    <input
                      id="end-page-input"
                      type="text"
                      inputMode="numeric"
                      aria-label="Trang kết thúc"
                      disabled={isProcessing || docInfo.totalPages === 1}
                      value={endPageInput}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d*$/.test(val)) {
                          setEndPageInput(val);
                          const parsed = parseInt(val, 10);
                          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= docInfo.totalPages) {
                            setEndPage(parsed);
                          }
                        }
                      }}
                      onBlur={() =>
                        commitPageRangeInputs(startPageInput, endPageInput, docInfo.totalPages)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitPageRangeInputs(startPageInput, endPageInput, docInfo.totalPages);
                        }
                      }}
                      placeholder={String(docInfo.totalPages)}
                      className="w-16 px-2.5 py-1.5 text-sm text-center font-mono tabular-nums bg-white border border-[#C9BEA6] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#2C5545]/30 focus:border-[#2C5545] disabled:bg-[#EFEAD8]"
                    />
                    <span className="text-xs font-mono tabular-nums text-[#6B5F4F] whitespace-nowrap">
                      ({displaySelectedCount} trang)
                    </span>
                  </div>

                  {/* AI Model Selector */}
                  <div className="flex items-center gap-2 pr-4 border-r border-[#DDD4C1]">
                    <label
                      htmlFor="model-select"
                      className="text-xs sm:text-sm font-medium text-[#4A4136] whitespace-nowrap"
                    >
                      Trí tuệ nhân tạo:
                    </label>
                    <select
                      id="model-select"
                      disabled={isProcessing}
                      value={model}
                      onChange={(e) => {
                        if (e.target.value === '__open_settings__') {
                          setIsApiModalOpen(true);
                          return;
                        }
                        handleSaveModel(e.target.value);
                      }}
                      className="px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-[#C9BEA6] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#2C5545]/30 focus:border-[#2C5545] disabled:bg-[#EFEAD8] max-w-[235px]"
                    >
                      {!PRESET_MODELS.some((p) => p.id === model) && (
                        <option value={model}>Tùy chỉnh: {model}</option>
                      )}
                      {PRESET_MODELS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                      <option value="__open_settings__">+ Tự nhập tên model...</option>
                    </select>
                  </div>

                  {/* Figure Handling Selector */}
                  <div className="flex items-center gap-2 pr-4 border-r border-[#DDD4C1]">
                    <label
                      htmlFor="figure-mode-select"
                      className="text-xs sm:text-sm font-medium text-[#4A4136] whitespace-nowrap"
                    >
                      Hình vẽ:
                    </label>
                    <select
                      id="figure-mode-select"
                      disabled={isProcessing}
                      value={figureMode}
                      onChange={(e) => setFigureMode(e.target.value as FigureMode)}
                      className="px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-[#C9BEA6] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#2C5545]/30 focus:border-[#2C5545] disabled:bg-[#EFEAD8]"
                    >
                      <option value="crop">Cắt &amp; làm nét ảnh gốc (Chính xác 100%)</option>
                      <option value="svg">Vẽ lại SVG (Đồ thị đơn giản)</option>
                    </select>
                  </div>

                  {/* Paper Font Selector */}
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="paper-font-select"
                      className="text-xs sm:text-sm font-medium text-[#4A4136] whitespace-nowrap"
                    >
                      Phông in:
                    </label>
                    <select
                      id="paper-font-select"
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value as DocumentFontFamily)}
                      className="px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-[#C9BEA6] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#2C5545]/30 focus:border-[#2C5545]"
                    >
                      <option value="times">Times New Roman</option>
                      <option value="be-vietnam">Be Vietnam Pro</option>
                      <option value="arial">Arial</option>
                    </select>
                  </div>
                </div>

                {/* Right Primary CTA: Classic Institutional Forest Green Button */}
                <div className="flex flex-col items-end gap-1 shrink-0">
                  {isProcessing ? (
                    <button
                      type="button"
                      onClick={handleStopDigitization}
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-bold uppercase tracking-wide text-white bg-[#8B1E24] hover:bg-[#70161B] rounded transition-colors whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Dừng xử lý
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleStartDigitization()}
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-bold uppercase tracking-wide text-white bg-[#2C5545] hover:bg-[#224437] rounded transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Bắt đầu số hóa
                    </button>
                  )}

                  {(isProcessing || pages.length > 0) && (
                    <span className="text-[11px] font-medium text-[#5A5043] font-mono tabular-nums">
                      {progressStageText ||
                        (currentProcessingPage
                          ? `Đang xử lý trang ${currentProcessingPage}/${endPage} (${progressPercent}%)`
                          : `Hoàn tất ${completedPages.length}/${pages.length} trang (${progressPercent}%)`)}
                    </span>
                  )}
                </div>
              </div>

              {/* Slim Progress Bar when active or completed */}
              {(isProcessing || pages.length > 0) && (
                <div className="pt-2 border-t border-[#E4DCC6] flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-xs text-[#4A4136] shrink-0">
                    {isProcessing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2C5545]" />
                    ) : completedPages.length === pages.length && pages.length > 0 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2C5545]" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-[#B45309]" />
                    )}
                    <span className="font-mono tabular-nums font-medium">
                      {doneOrErrorCount}/{pages.length} trang
                    </span>
                  </div>
                  <div className="flex-1 h-1.5 bg-[#E6DFCE] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2C5545] transition-all duration-300 ease-out"
                      style={{ width: `${Math.max(isProcessing ? 6 : 0, progressPercent)}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#5A5043] shrink-0">
                    {progressPercent}%
                  </span>
                </div>
              )}

              {globalNotice && (
                <div
                  className={`px-4 py-2.5 text-sm rounded border ${
                    globalNotice.type === 'error'
                      ? 'bg-[#FAEDED] border-[#DFB5B5] text-[#8B1E24]'
                      : 'bg-[#EEF4F1] border-[#BFD4CA] text-[#224437]'
                  }`}
                >
                  {globalNotice.message}
                </div>
              )}
            </section>

            {/* Pre-digitization Preview State */}
            {pages.length === 0 ? (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                <div className="bg-[#FAF8F2] border border-[#D6CCB8] rounded-md overflow-hidden flex flex-col">
                  <div className="px-4 py-2.5 border-b border-[#D6CCB8] bg-[#EFEAD8] flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#231F1B]">
                      Bản scan gốc (Trang {startPage})
                    </span>
                    <span className="text-xs text-[#5A5043] font-mono tabular-nums">
                      Trang {startPage} / {docInfo.totalPages}
                    </span>
                  </div>
                  <div className="flex-1 p-5 bg-[#EDE7D9]/70 flex items-center justify-center min-h-[480px]">
                    {previewScanLoading ? (
                      <div className="flex items-center gap-2 text-sm text-[#5A5043]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#7B1E23]" />
                        Đang dựng ảnh xem trước trang {startPage}...
                      </div>
                    ) : previewScanUrl ? (
                      <img
                        src={previewScanUrl}
                        alt={`Trang gốc số ${startPage}`}
                        referrerPolicy="no-referrer"
                        className="max-h-[620px] w-auto object-contain border border-[#C9BEA6] bg-white shadow-sm"
                      />
                    ) : (
                      <p className="text-sm text-[#6B5F4F]">Không thể hiển thị ảnh xem trước.</p>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#D6CCB8] rounded-md overflow-hidden flex flex-col">
                  <div className="px-4 py-2.5 border-b border-[#D6CCB8] bg-[#EFEAD8] flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#231F1B]">
                      Bản số hóa hoàn thiện
                    </span>
                    <span className="text-xs text-[#5A5043]">Chờ lệnh số hóa</span>
                  </div>
                  <div className="flex-1 p-8 flex flex-col justify-center items-start space-y-5 min-h-[480px]">
                    <h2 className="text-xl font-bold text-[#7B1E23]">
                      Sẵn sàng số hóa trang {startPage} đến {endPage}
                    </h2>
                    <p className="text-sm text-[#4A4136] leading-relaxed max-w-lg">
                      Bạn có thể nhập trực tiếp số <strong className="text-[#231F1B]">Trang bắt đầu</strong> và{' '}
                      <strong className="text-[#231F1B]">Trang kết thúc</strong> bằng bàn phím ở thanh phía trên, sau đó nhấn{' '}
                      <strong className="text-[#2C5545]">BẮT ĐẦU SỐ HÓA</strong>.
                    </p>
                    <ul className="space-y-2 text-sm text-[#3B332B] list-disc list-inside">
                      <li>Giữ nguyên 100% câu chữ, ký hiệu, số liệu và các phương án A, B, C, D.</li>
                      <li>Loại bỏ đầu trang, chân trang, số trang cũ, watermark và viền scan đen.</li>
                      <li>Hiển thị toàn bộ công thức Vật lý, vectơ, phân số bằng LaTeX sắc nét.</li>
                      <li>Vẽ lại sạch sẽ mạch điện, đồ thị dao động, tia sáng bằng đồ họa SVG nền trắng.</li>
                    </ul>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => void handleStartDigitization()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-white bg-[#2C5545] hover:bg-[#224437] rounded transition-colors"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Bắt đầu số hóa ({displaySelectedCount} trang)
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              /* DIGITIZED WORKSPACE */
              <section className="space-y-4">
                {/* SPLIT-SCREEN VIEW (Mirrors Image 1 closely) */}
                {viewMode === 'split' && activePage && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    {/* Left Pane: Original Scan */}
                    <div className="bg-[#FAF8F2] border border-[#D6CCB8] rounded-md overflow-hidden flex flex-col">
                      <div className="px-4 py-2.5 border-b border-[#D6CCB8] bg-[#EFEAD8] flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wide text-[#231F1B]">
                          Bản scan gốc (Trang {activePage.pageNumber})
                        </span>

                        <div className="inline-flex items-center border border-[#CFC4AD] rounded bg-[#FAF8F2]">
                          <button
                            type="button"
                            onClick={() => setScanZoom((z) => Math.max(60, z - 20))}
                            aria-label="Thu nhỏ ảnh gốc"
                            className="p-1 text-[#4A4136] hover:text-[#231F1B]"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-mono tabular-nums text-[#3B332B]">
                            {scanZoom}%
                          </span>
                          <button
                            type="button"
                            onClick={() => setScanZoom((z) => Math.min(200, z + 20))}
                            aria-label="Phóng to ảnh gốc"
                            className="p-1 text-[#4A4136] hover:text-[#231F1B]"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-4 bg-[#EAE4D5] overflow-auto max-h-[74vh] min-h-[540px] flex justify-center items-start">
                        {activePage.originalDataUrl ? (
                          <img
                            src={activePage.originalDataUrl}
                            alt={`Bản scan gốc trang ${activePage.pageNumber}`}
                            referrerPolicy="no-referrer"
                            style={{ width: `${scanZoom}%`, maxWidth: 'none' }}
                            className="h-auto border border-[#C6BA9F] bg-white shadow-sm transition-[width] duration-150"
                          />
                        ) : (
                          <div className="self-center flex items-center gap-2 text-sm text-[#5A5043]">
                            <Loader2 className="w-4 h-4 animate-spin text-[#7B1E23]" />
                            Đang chờ cắt ảnh trang {activePage.pageNumber}...
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right Pane: Restored Pure-White Document + Direct Word-Style Editor */}
                    <div className="relative group bg-white border border-[#D6CCB8] rounded-md overflow-hidden flex flex-col">
                      <div className="px-4 py-2.5 border-b border-[#D6CCB8] bg-[#EFEAD8] flex flex-wrap items-center justify-between gap-2 pr-11">
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wide text-[#231F1B]">
                          Bản số hóa hoàn thiện (Trang {activePage.pageNumber})
                        </span>

                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#5A5043] hidden sm:inline">Chế độ:</span>
                          <div className="inline-flex border border-[#CFC4AD] rounded overflow-hidden bg-[#FAF8F2]">
                            <button
                              type="button"
                              disabled={activePage.status !== 'done' && !activePage.markdown}
                              onClick={() => {
                                setIsRawCodeEditMode(false);
                                setEditingPageNumber(activePage.pageNumber);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap ${
                                editingPageNumber === activePage.pageNumber
                                  ? 'bg-[#2C5545] text-white'
                                  : 'text-[#3B332B] hover:bg-[#EAE3D1]'
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                              Chỉnh sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPageNumber(null);
                                setIsRawCodeEditMode(false);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                editingPageNumber !== activePage.pageNumber
                                  ? 'bg-[#7B1E23] text-white'
                                  : 'text-[#3B332B] hover:bg-[#EAE3D1]'
                              }`}
                            >
                              <Eye className="w-3 h-3" />
                              Xem thử
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => void handleRetrySinglePage(activePage.pageNumber)}
                            title="Số hóa lại trang này"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#3B332B] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] disabled:opacity-40 rounded transition-colors whitespace-nowrap"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Số hóa lại
                          </button>
                        </div>
                      </div>

                      {/* Hover gray "X" remove button at top-right corner of page */}
                      <button
                        type="button"
                        onClick={() => handleRemovePage(activePage.pageNumber)}
                        title="Xóa trang này khỏi tài liệu"
                        aria-label={`Xóa trang ${activePage.pageNumber} khỏi tài liệu`}
                        className="absolute top-2 right-2 z-10 w-7 h-7 flex items-center justify-center rounded-full text-[#8C8273] hover:text-[#7B1E23] hover:bg-[#E4DCC8] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      >
                        <X className="w-4 h-4" />
                      </button>

                      <div className="p-5 sm:p-7 bg-white overflow-auto max-h-[74vh] min-h-[540px] space-y-5">
                        {activePage.status === 'pending' ||
                        activePage.status === 'rendering' ||
                        activePage.status === 'processing' ? (
                          <div className="p-12 flex flex-col items-center justify-center text-center space-y-3 min-h-[460px]">
                            <Loader2 className="w-7 h-7 animate-spin text-[#2C5545]" />
                            <p className="text-sm font-semibold text-[#231F1B]">
                              {activePage.status === 'rendering'
                                ? `Đang cắt ảnh trang ${activePage.pageNumber}...`
                                : activePage.status === 'processing'
                                ? `AI đang nhận diện văn bản, LaTeX & vẽ lại SVG trang ${activePage.pageNumber}...`
                                : `Trang ${activePage.pageNumber} đang trong hàng đợi...`}
                            </p>
                            <p className="text-xs text-[#6B5F4F] max-w-sm">
                              Các trang có nhiều sơ đồ mạch điện hoặc đồ thị Vật lý có thể mất 10–25 giây để dựng lại chính xác.
                            </p>
                          </div>
                        ) : activePage.status === 'error' ? (
                          <div className="bg-[#FDF7F7] border border-[#E0B7B7] rounded-md p-6 space-y-4">
                            <div className="flex items-start gap-3">
                              <AlertCircle className="w-5 h-5 text-[#8B1E24] shrink-0 mt-0.5" />
                              <div className="space-y-2 min-w-0 flex-1">
                                <p className="text-sm font-bold text-[#7B1E23]">
                                  Không thể số hóa trang #{activePage.pageNumber}
                                  {activePage.errorStatusCode
                                    ? ` — HTTP ${activePage.errorStatusCode}`
                                    : ''}
                                  {activePage.modelUsed ? ` (model: ${activePage.modelUsed})` : ''}
                                </p>
                                <p className="text-sm text-[#4A2527] leading-relaxed">
                                  {activePage.error}
                                </p>
                                {activePage.errorRawMessage && (
                                  <div className="mt-2 p-3 bg-white border border-[#E5C5C5] rounded font-mono text-xs text-[#7B1E23] break-words whitespace-pre-wrap">
                                    Status: {activePage.errorStatusCode ?? 'N/A'} · Model:{' '}
                                    {activePage.modelUsed ?? model}
                                    {'\n'}
                                    API Message: {activePage.errorRawMessage}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() =>
                                  void handleRestoreOriginalScanFallback(activePage.pageNumber)
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2C5545] hover:bg-[#224437] rounded transition-colors"
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                                Làm nét trang gốc ghép PDF (không cần AI)
                              </button>

                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => void handleRunOfflineOcr(activePage.pageNumber)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7B1E23] bg-[#F5EAEB] border border-[#D8B4B7] hover:bg-[#EED9DB] rounded transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                Trích xuất chữ ngoại tuyến (OCR trên máy)
                              </button>

                              {activePage.errorKind !== 'recitation' && (
                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={() =>
                                    void handleRetrySinglePage(activePage.pageNumber)
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#3B332B] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] rounded transition-colors"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Thử số hóa lại
                                </button>
                              )}

                              {activePage.errorStatusCode === 404 &&
                                activePage.modelUsed !== DEFAULT_MODEL && (
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() =>
                                      void handleRetrySinglePage(
                                        activePage.pageNumber,
                                        DEFAULT_MODEL
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7B1E23] bg-[#F5EAEB] border border-[#D8B4B7] hover:bg-[#EED9DB] rounded transition-colors"
                                  >
                                    Đổi sang {DEFAULT_MODEL} &amp; thử lại
                                  </button>
                                )}

                              <button
                                type="button"
                                onClick={() => handleManualEditFallback(activePage.pageNumber)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#3B332B] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] rounded transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Tự nhập/sửa thủ công trang này
                              </button>

                              <button
                                type="button"
                                onClick={() => setIsApiModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#5A5043] hover:text-[#231F1B] hover:underline"
                              >
                                <Settings className="w-3.5 h-3.5" />
                                Cài đặt model
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {activePage.recoveryNote && (
                              <div className="mb-3 px-4 py-3 bg-[#F7F3E7] border border-[#D6CCB8] rounded text-xs text-[#3B332B] flex flex-wrap items-center justify-between gap-2.5">
                                <p className="leading-relaxed flex-1 min-w-[220px]">
                                  {activePage.recoveryNote}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  {activePage.recoveryMode === 'scan-restore' ? (
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() => void handleRunOfflineOcr(activePage.pageNumber)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#7B1E23] bg-white border border-[#D8B4B7] hover:bg-[#F5EAEB] disabled:opacity-40 rounded transition-colors"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      Trích xuất chữ ngoại tuyến (OCR)
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() =>
                                        void handleRestoreOriginalScanFallback(
                                          activePage.pageNumber
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#2C5545] bg-white border border-[#B8CFC5] hover:bg-[#EEF4F1] disabled:opacity-40 rounded transition-colors"
                                    >
                                      <ImageIcon className="w-3.5 h-3.5" />
                                      Quay lại làm nét trang gốc
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}

                            {editingPageNumber === activePage.pageNumber ? (
                              isRawCodeEditMode ? (
                                <div className="space-y-4">
                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => setIsRawCodeEditMode(false)}
                                      className="text-xs font-medium text-[#2C5545] hover:underline"
                                    >
                                      ← Quay lại chỉnh sửa trực quan như Word
                                    </button>
                                  </div>
                                  <PageEditorPanel
                                    value={activePage.markdown}
                                    originalAiValue={activePage.originalAiMarkdown}
                                    onChange={(next) =>
                                      handleUpdatePageMarkdown(activePage.pageNumber, next)
                                    }
                                  />
                                  <div className="bg-white px-3 sm:px-6 py-2 mx-auto max-w-[794px]">
                                    <PhysicsPaperView
                                      markdown={activePage.markdown}
                                      editedHtml={activePage.editedHtml}
                                      originalDataUrl={activePage.originalDataUrl}
                                      pageNumber={activePage.pageNumber}
                                      fontFamily={fontFamily}
                                      scopeSuffix="split"
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="mx-auto max-w-[794px]">
                                  <VisualWordPageEditor
                                    markdown={activePage.markdown}
                                    editedHtml={activePage.editedHtml}
                                    originalDataUrl={activePage.originalDataUrl}
                                    pageNumber={activePage.pageNumber}
                                    fontFamily={fontFamily}
                                    onChangeHtml={(nextHtml) =>
                                      handleUpdatePageHtml(activePage.pageNumber, nextHtml)
                                    }
                                    onResetToAi={() => handleResetPageHtml(activePage.pageNumber)}
                                    onSwitchToRawCode={() => setIsRawCodeEditMode(true)}
                                  />
                                </div>
                              )
                            ) : (
                              <div className="bg-white px-3 sm:px-6 py-2 mx-auto max-w-[794px]">
                                <PhysicsPaperView
                                  markdown={activePage.markdown}
                                  editedHtml={activePage.editedHtml}
                                  originalDataUrl={activePage.originalDataUrl}
                                  pageNumber={activePage.pageNumber}
                                  fontFamily={fontFamily}
                                  scopeSuffix="split"
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* CONTINUOUS ALL-PAGES VIEW */}
                {viewMode === 'continuous' && (
                  <div className="space-y-4">
                    <div className="bg-[#FAF8F2] border border-[#D6CCB8] rounded-md px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                      <span className="font-semibold text-[#231F1B]">
                        Chế độ xem nối tiếp toàn bộ {pages.length} trang đã chọn
                      </span>
                      <label className="inline-flex items-center gap-2 font-medium text-[#4A4136] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={showContinuousScans}
                          onChange={(e) => setShowContinuousScans(e.target.checked)}
                          className="rounded border-[#C9BEA6] accent-[#2C5545]"
                        />
                        Hiển thị kèm ảnh scan đối chiếu
                      </label>
                    </div>

                    {pages.map((page) => {
                      const isEditingThis = editingPageNumber === page.pageNumber;
                      return (
                        <article
                          key={page.pageNumber}
                          className="relative group bg-white border border-[#D6CCB8] rounded-md overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-[#EFEAD8] border-b border-[#D6CCB8] flex flex-wrap items-center justify-between gap-2 pr-11 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-bold uppercase text-[#231F1B] font-mono tabular-nums">
                                Trang {page.pageNumber}
                              </span>
                              <span aria-hidden="true" className="text-[#B8AC94]">·</span>
                              <span
                                className={
                                  page.status === 'done'
                                    ? 'text-[#2C5545] font-semibold'
                                    : page.status === 'error'
                                    ? 'text-[#8B1E24] font-semibold'
                                    : 'text-[#6B5F4F]'
                                }
                              >
                                {page.status === 'done'
                                  ? 'Đã hoàn tất'
                                  : page.status === 'error'
                                  ? `Lỗi HTTP ${page.errorStatusCode ?? ''}`
                                  : page.status === 'processing' || page.status === 'rendering'
                                  ? 'Đang xử lý...'
                                  : 'Đang chờ'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => void handleRetrySinglePage(page.pageNumber)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#3B332B] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] disabled:opacity-40 rounded"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Số hóa lại
                              </button>
                              {page.status === 'done' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsRawCodeEditMode(false);
                                    setEditingPageNumber(isEditingThis ? null : page.pageNumber);
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border ${
                                    isEditingThis
                                      ? 'bg-[#2C5545] text-white border-[#2C5545]'
                                      : 'bg-[#FAF8F2] text-[#3B332B] border-[#CFC4AD] hover:bg-[#EAE3D1]'
                                  }`}
                                >
                                  {isEditingThis ? <Eye className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                                  {isEditingThis ? 'Xem thử' : 'Chỉnh sửa'}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Hover gray "X" remove button at top-right corner of page */}
                          <button
                            type="button"
                            onClick={() => handleRemovePage(page.pageNumber)}
                            title="Xóa trang này khỏi tài liệu"
                            aria-label={`Xóa trang ${page.pageNumber} khỏi tài liệu`}
                            className="absolute top-2 right-2 z-10 w-7 h-7 flex items-center justify-center rounded-full text-[#8C8273] hover:text-[#7B1E23] hover:bg-[#E4DCC8] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                          >
                            <X className="w-4 h-4" />
                          </button>

                          <div
                            className={`p-5 sm:p-7 bg-white ${
                              showContinuousScans
                                ? 'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start'
                                : 'block'
                            }`}
                          >
                            {showContinuousScans && (
                              <div className="flex justify-center bg-[#EAE4D5] p-4 rounded border border-[#D6CCB8]">
                                {page.originalDataUrl ? (
                                  <img
                                    src={page.originalDataUrl}
                                    alt={`Bản scan gốc trang ${page.pageNumber}`}
                                    referrerPolicy="no-referrer"
                                    className="max-w-full h-auto border border-[#C6BA9F] bg-white shadow-xs"
                                  />
                                ) : (
                                  <div className="py-16 text-xs text-[#6B5F4F]">Chưa có ảnh gốc</div>
                                )}
                              </div>
                            )}

                            <div className="space-y-4">
                              {page.status === 'error' ? (
                                <div className="bg-[#FDF7F7] border border-[#E0B7B7] rounded p-5 space-y-2.5 text-sm text-[#4A2527]">
                                  <p className="font-bold text-[#7B1E23]">
                                    Lỗi trang #{page.pageNumber}
                                    {page.errorStatusCode ? ` (HTTP ${page.errorStatusCode})` : ''}
                                    {page.modelUsed ? ` · model: ${page.modelUsed}` : ''}
                                  </p>
                                  <p>{page.error}</p>
                                  {page.errorRawMessage && (
                                    <div className="p-2.5 bg-white border border-[#E5C5C5] rounded font-mono text-xs text-[#7B1E23] break-words whitespace-pre-wrap">
                                      API Message: {page.errorRawMessage}
                                    </div>
                                  )}
                                  <div className="pt-1 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() =>
                                        void handleRestoreOriginalScanFallback(page.pageNumber)
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#2C5545] hover:bg-[#224437] rounded"
                                    >
                                      <ImageIcon className="w-3 h-3" />
                                      Làm nét trang gốc ghép PDF
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() => void handleRunOfflineOcr(page.pageNumber)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#7B1E23] bg-[#F5EAEB] border border-[#D8B4B7] hover:bg-[#EED9DB] rounded"
                                    >
                                      <FileText className="w-3 h-3" />
                                      Trích xuất chữ ngoại tuyến (OCR)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleManualEditFallback(page.pageNumber)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#3B332B] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] rounded"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      Tự nhập thủ công trang này
                                    </button>
                                  </div>
                                </div>
                              ) : page.status !== 'done' ? (
                                <div className="p-12 flex items-center justify-center gap-2 text-sm text-[#6B5F4F]">
                                  <Loader2 className="w-4 h-4 animate-spin text-[#2C5545]" />
                                  Đang chờ hoàn tất trang {page.pageNumber}...
                                </div>
                              ) : (
                                <>
                                  {page.recoveryNote && (
                                    <div className="px-4 py-3 bg-[#F7F3E7] border border-[#D6CCB8] rounded text-xs text-[#3B332B] flex flex-wrap items-center justify-between gap-2.5">
                                      <p className="leading-relaxed flex-1 min-w-[220px]">
                                        {page.recoveryNote}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {page.recoveryMode === 'scan-restore' ? (
                                          <button
                                            type="button"
                                            disabled={isProcessing}
                                            onClick={() => void handleRunOfflineOcr(page.pageNumber)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#7B1E23] bg-white border border-[#D8B4B7] hover:bg-[#F5EAEB] disabled:opacity-40 rounded transition-colors"
                                          >
                                            <FileText className="w-3.5 h-3.5" />
                                            Trích xuất chữ ngoại tuyến (OCR)
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={isProcessing}
                                            onClick={() =>
                                              void handleRestoreOriginalScanFallback(page.pageNumber)
                                            }
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold text-[#2C5545] bg-white border border-[#B8CFC5] hover:bg-[#EEF4F1] disabled:opacity-40 rounded transition-colors"
                                          >
                                            <ImageIcon className="w-3.5 h-3.5" />
                                            Quay lại làm nét trang gốc
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                  {isEditingThis ? (
                                    isRawCodeEditMode ? (
                                      <div className="space-y-4">
                                        <div className="flex justify-end">
                                          <button
                                            type="button"
                                            onClick={() => setIsRawCodeEditMode(false)}
                                            className="text-xs font-medium text-[#2C5545] hover:underline"
                                          >
                                            ← Quay lại chỉnh sửa trực quan như Word
                                          </button>
                                        </div>
                                        <PageEditorPanel
                                          value={page.markdown}
                                          originalAiValue={page.originalAiMarkdown}
                                          onChange={(next) =>
                                            handleUpdatePageMarkdown(page.pageNumber, next)
                                          }
                                        />
                                        <div className="bg-white px-4 sm:px-8 py-4 mx-auto max-w-[820px]">
                                          <PhysicsPaperView
                                            markdown={page.markdown}
                                            editedHtml={page.editedHtml}
                                            originalDataUrl={page.originalDataUrl}
                                            pageNumber={page.pageNumber}
                                            fontFamily={fontFamily}
                                            scopeSuffix="cont"
                                          />
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="mx-auto max-w-[820px]">
                                        <VisualWordPageEditor
                                          markdown={page.markdown}
                                          editedHtml={page.editedHtml}
                                          originalDataUrl={page.originalDataUrl}
                                          pageNumber={page.pageNumber}
                                          fontFamily={fontFamily}
                                          onChangeHtml={(nextHtml) =>
                                            handleUpdatePageHtml(page.pageNumber, nextHtml)
                                          }
                                          onResetToAi={() => handleResetPageHtml(page.pageNumber)}
                                          onSwitchToRawCode={() => setIsRawCodeEditMode(true)}
                                        />
                                      </div>
                                    )
                                  ) : (
                                    <div className="bg-white px-4 sm:px-8 py-4 mx-auto max-w-[820px]">
                                      <PhysicsPaperView
                                        markdown={page.markdown}
                                        editedHtml={page.editedHtml}
                                        originalDataUrl={page.originalDataUrl}
                                        pageNumber={page.pageNumber}
                                        fontFamily={fontFamily}
                                        scopeSuffix="cont"
                                      />
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Classic Bottom Pagination & Export Action Bar (Matches Image 1) */}
                <footer className="sticky bottom-0 z-20 bg-[#F3EEE1] border border-[#D6CCB8] rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-4 shadow-sm">
                  {/* Left: Page Nav + View Mode Switch */}
                  <div className="flex flex-wrap items-center gap-3">
                    {viewMode === 'split' && pages.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={activePageIdx <= 0}
                          onClick={() => setActivePageIdx((i) => Math.max(0, i - 1))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs sm:text-sm font-medium text-[#2E2720] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] disabled:opacity-40 rounded transition-colors whitespace-nowrap"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          Trang trước
                        </button>

                        <select
                          aria-label="Chọn trang hiển thị"
                          value={activePageIdx}
                          onChange={(e) => setActivePageIdx(Number(e.target.value))}
                          className="px-2.5 py-1.5 text-xs sm:text-sm font-mono tabular-nums font-semibold bg-white border border-[#CFC4AD] rounded text-[#231F1B] focus:outline-none focus:ring-2 focus:ring-[#7B1E23]/30"
                        >
                          {pages.map((p, i) => {
                            const statusMark =
                              p.status === 'done'
                                ? '✓'
                                : p.status === 'error'
                                ? '!'
                                : p.status === 'processing' || p.status === 'rendering'
                                ? '…'
                                : '·';
                            return (
                              <option key={p.pageNumber} value={i}>
                                Trang {p.pageNumber} / {endPage} ({statusMark})
                              </option>
                            );
                          })}
                        </select>

                        <button
                          type="button"
                          disabled={activePageIdx >= pages.length - 1}
                          onClick={() => setActivePageIdx((i) => Math.min(pages.length - 1, i + 1))}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs sm:text-sm font-medium text-[#2E2720] bg-[#FAF8F2] border border-[#CFC4AD] hover:bg-[#EAE3D1] disabled:opacity-40 rounded transition-colors whitespace-nowrap"
                        >
                          Trang sau
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <div className="inline-flex border border-[#CFC4AD] rounded overflow-hidden bg-[#FAF8F2]">
                      <button
                        type="button"
                        onClick={() => setViewMode('split')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          viewMode === 'split'
                            ? 'bg-[#2C5545] text-white'
                            : 'text-[#3B332B] hover:bg-[#EAE3D1]'
                        }`}
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        Từng trang
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('continuous')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          viewMode === 'continuous'
                            ? 'bg-[#2C5545] text-white'
                            : 'text-[#3B332B] hover:bg-[#EAE3D1]'
                        }`}
                      >
                        <ScrollText className="w-3.5 h-3.5" />
                        Nối tiếp ({pages.length})
                      </button>
                    </div>
                  </div>

                  {/* Right: Pre-Export Word-Style PDF Editor + Crimson PDF Export Button */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={completedPages.length === 0}
                      onClick={() => setIsPdfStudioOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#2E2720] bg-[#FAF8F2] border border-[#C9BEA6] hover:bg-[#EAE3D1] disabled:opacity-45 rounded transition-colors whitespace-nowrap"
                    >
                      <Pencil className="w-4 h-4 text-[#2C5545]" />
                      Chỉnh PDF trước khi xuất
                    </button>

                    <button
                      type="button"
                      disabled={isExportingPdf || completedPages.length === 0}
                      onClick={() => void handleExportPdf()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#8B1E24] hover:bg-[#70161B] disabled:opacity-45 rounded transition-colors whitespace-nowrap"
                    >
                      {isExportingPdf ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileDown className="w-4 h-4" />
                      )}
                      {isExportingPdf ? 'Đang tạo PDF...' : 'Xuất file PDF'}
                    </button>
                  </div>
                </footer>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Full-Document Word-Style Pre-Export PDF Studio Modal */}
      <PdfPreExportStudioModal
        isOpen={isPdfStudioOpen}
        pages={pages}
        fontFamily={fontFamily}
        isExportingPdf={isExportingPdf}
        onClose={() => setIsPdfStudioOpen(false)}
        onChangePageHtml={handleUpdatePageHtml}
        onResetPageHtml={handleResetPageHtml}
        onRemovePage={handleRemovePage}
        onExportPdf={() => void handleExportPdf()}
      />

      {/* API Key, Model & Quota Settings Modal */}
      <ApiKeyModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
        savedApiKey={savedApiKey}
        hasServerKey={hasServerKey}
        onSaveApiKey={handleSaveApiKey}
        selectedModel={model}
        onSaveModel={handleSaveModel}
        quotaUsage={quotaUsage}
        onUpdateDailyQuota={handleUpdateDailyQuota}
        onResetTodayUsage={handleResetTodayUsage}
      />
    </div>
  );
}

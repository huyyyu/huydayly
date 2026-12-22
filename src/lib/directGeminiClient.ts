import { GoogleGenAI } from '@google/genai';
import type { DigitizedPage, FigureMode, GeminiModelId, TokenUsageInfo } from '../types';
import { DEFAULT_MODEL, RETIRED_MODELS } from '../types';

const FALLBACK_WORKING_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];
const MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{2,80}$/;

function buildPhysicsSystemInstruction(
  pageNumber: number,
  figureMode: FigureMode,
  studyMode = false
): string {
  const figureSection =
    figureMode === 'svg'
      ? `4. HÌNH VẼ & SƠ ĐỒ VẬT LÝ (CHẾ ĐỘ VẼ LẠI SVG):
   - Với sơ đồ mạch điện hoặc đồ thị đơn giản, vẽ lại bằng thẻ <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" width="W" height="H"> có nền trắng <rect width="100%" height="100%" fill="#FFFFFF" />, id marker kèm tiền tố trang ${pageNumber}, đặt trên dòng riêng không bọc \`\`\`svg.
   - Nếu hình quá phức tạp hoặc có lưới ô vuông nhiều chu kỳ (dễ vẽ sai tỷ lệ), hãy KHÔNG vẽ SVG sai lệch mà dùng thẻ cắt ảnh gốc chính xác theo cú pháp:
     [[FIGURE: ymin, xmin, ymax, xmax | Mô tả ngắn]]
     (tọa độ chuẩn hóa từ 0 đến 1000 so với toàn bộ ảnh trang, bao trọn cả nhãn trục và số liệu).`
      : `4. HÌNH VẼ, ĐỒ THỊ & SƠ ĐỒ VẬT LÝ (CẮT & LÀM NÉT TỪ ẢNH GỐC — CHÍNH XÁC 100%):
   - TUYỆT ĐỐI KHÔNG tự vẽ lại đồ thị, lưới ô vuông, đường cong dao động hay sơ đồ mạch điện bằng mã <svg> (vì dễ sai số chu kỳ, lệch tọa độ và cắt chữ).
   - Thay vào đó, với MỌI đồ thị, hình vẽ, sơ đồ mạch điện, đường đi tia sáng hoặc hình minh họa có trong trang, hãy XÁC ĐỊNH CHÍNH XÁC HỘP BAO (bounding box) của hình trong ảnh gốc và chèn đúng một dòng lệnh tại đúng vị trí của hình trong bài:
     [[FIGURE: ymin, xmin, ymax, xmax | Mô tả ngắn hình vẽ]]
   - Quy tắc tọa độ hộp bao (chuẩn hóa 0 đến 1000):
     * ymin: mép trên của hình (0 = đỉnh ảnh, 1000 = đáy ảnh).
     * xmin: mép trái của hình (0 = cạnh trái ảnh, 1000 = cạnh phải ảnh).
     * ymax: mép dưới của hình (ymax > ymin).
     * xmax: mép phải của hình (xmax > xmin).
     * BẮT BUỘC mở rộng nhẹ hộp bao (~10–15 đơn vị) để ôm trọn toàn bộ nhãn trục như x (cm), t (ms), t (s), các số âm/dương (-4, 4, 0,8, 20...), mũi tên trục và lưới ô vuông — KHÔNG cắt cụt chữ hoặc mũi tên.
     * KHÔNG bao gồm phần chữ đề bài bên cạnh nếu hình nằm gọn một góc; chỉ khoanh gọn vùng hình vẽ + nhãn trục của hình đó.
     * Đặt mỗi thẻ [[FIGURE: ...]] trên một dòng riêng biệt (có dòng trống phía trước và sau).`;

  const contentRule = studyMode
    ? `1. BIÊN SOẠN PHIẾU BÀI TẬP GIẢNG DẠY (DIỄN ĐẠT LẠI TỰ NHIÊN, GIỮ NGUYÊN SỐ LIỆU):
   - Viết lại lời dẫn mỗi câu hỏi theo văn phong hướng dẫn học sinh tự nhiên, rõ ràng và súc tích (KHÔNG sao chép nguyên văn từng từ của sách hay đề thi cũ).
   - GIỮ CHÍNH XÁC TUYỆT ĐỐI: số thứ tự câu (**Câu 15.**, **Câu 16.**...), toàn bộ số liệu, phương trình, đơn vị đo, ẩn số vật lý và đầy đủ các phương án **A.**, **B.**, **C.**, **D.**.
   - KHÔNG bỏ sót câu hỏi, KHÔNG bỏ sót phương án A/B/C/D, KHÔNG tự thêm đáp án hay lời giải nếu bản gốc không có.
   - Bỏ qua nhãn nguồn đề cũ (như "(MH - 2018)", "(QG - 2019)") và biểu tượng logo nhỏ trước số câu.`
    : `1. BẢO TOÀN ĐẦY ĐỦ NỘI DUNG KHOA HỌC & BÀI TẬP:
   - Giữ đầy đủ mọi câu hỏi, đánh số (**Câu 15.**, **Câu 16.**...), mọi dữ kiện số liệu, đơn vị đo và đầy đủ tất cả các phương án trả lời **A.**, **B.**, **C.**, **D.**.
   - KHÔNG bỏ sót câu hỏi, KHÔNG bỏ sót phương án A/B/C/D, KHÔNG tự ý thêm lời giải nếu ảnh gốc không có lời giải.
   - Bỏ qua biểu tượng logo nhỏ đứng trước số câu (như biểu tượng chữ M đỏ trong khung).`;

  return `Bạn là giáo viên Vật lý hỗ trợ biên soạn và phục hồi phiếu bài tập giảng dạy cá nhân từ ảnh chụp tài liệu.

NHIỆM VỤ: Chuyển đổi hình ảnh trang tài liệu Vật lý thành phiếu bài tập Markdown sạch sẽ, chuẩn in ấn với công thức LaTeX sắc nét và giữ nguyên độ chính xác khoa học tuyệt đối.

CÁC QUY TẮC BẮT BUỘC:

${contentRule}

2. LOẠI BỎ HOÀN TOÀN RÁC TRANG:
   - Xóa bỏ hoàn toàn: tiêu đề đầu trang (header), chân trang (footer), số trang cũ, chữ chìm (watermark), logo website, số điện thoại quảng cáo, viền đen bản scan và vết nhiễu.

3. CÔNG THỨC VẬT LÝ & TOÁN HỌC (LATEX CHUẨN KATEX):
   - Chuyển TOÀN BỘ công thức, phân số, căn thức, vectơ, chỉ số trên/dưới, ký hiệu Hy Lạp và đơn vị sang cú pháp LaTeX chuẩn.
   - Dùng $...$ cho công thức cùng dòng và $$...$$ cho công thức độc lập.
   - Ví dụ: $x = A\\cos(\\omega t + \\varphi)$, $x = 4\\cos\\left(4\\pi t + \\frac{\\pi}{3}\\right)\\text{ (cm)}$, $\\frac{\\pi}{3}\\text{ rad}$, $\\vec{F}$, $10^{-6}\\text{ C}$.

${figureSection}

5. ĐỊNH DẠNG ĐẦU RA:
   - Trả về trực tiếp nội dung Markdown (kèm LaTeX và thẻ [[FIGURE: ...]]).
   - KHÔNG mở đầu bằng lời chào hay giải thích.
   - KHÔNG bọc toàn bộ kết quả trong khối mã \`\`\`markdown ... \`\`\`.
   - Nếu trang gốc không có nội dung Vật lý, chỉ trả về đúng một dòng: *[Trang này không có nội dung tài liệu]*`;
}

function cleanModelMarkdown(raw: string): string {
  let text = raw.trim();
  const outerFenceMatch = text.match(/^```(?:markdown|md|html)?\s*\n([\s\S]*?)\n```$/i);
  if (outerFenceMatch) {
    text = outerFenceMatch[1].trim();
  }
  text = text.replace(/```(?:svg|xml|html)\s*\n([\s\S]*?<svg[\s\S]*?<\/svg>[\s\S]*?)\n```/gi, '\n$1\n');
  return text;
}

function sanitizeModelName(rawModel: string): string {
  const normalized = rawModel.trim().replace(/^models\//i, '');
  if (!normalized || !MODEL_ID_REGEX.test(normalized)) {
    return DEFAULT_MODEL;
  }
  return RETIRED_MODELS.has(normalized) ? DEFAULT_MODEL : normalized;
}

function extractRawErrorDetails(err: unknown): { statusCode: number; rawMessage: string } {
  const errObj = err as { status?: number; statusCode?: number; code?: number; message?: string };
  let statusCode =
    typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : typeof errObj?.statusCode === 'number' && errObj.statusCode >= 400 && errObj.statusCode < 600
      ? errObj.statusCode
      : typeof errObj?.code === 'number' && errObj.code >= 400 && errObj.code < 600
      ? errObj.code
      : 500;

  let rawMessage = typeof errObj?.message === 'string' ? errObj.message.trim() : String(err);

  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { code?: number; status?: string; message?: string };
      };
      if (parsed?.error?.code && statusCode === 500) {
        statusCode = parsed.error.code;
      }
      if (parsed?.error?.message) {
        const statusLabel = parsed.error.status ? `[${parsed.error.status}] ` : '';
        rawMessage = `${statusLabel}${parsed.error.message}`;
      }
    } catch {
      // keep raw message
    }
  }

  return { statusCode, rawMessage };
}

function createTypedGeminiError(
  err: unknown,
  failedModel: string
): Error & {
  statusCode?: number;
  rawError?: string;
  errorKind?: DigitizedPage['errorKind'];
  modelUsed?: string;
} {
  const { statusCode, rawMessage } = extractRawErrorDetails(err);
  const lower = rawMessage.toLowerCase();

  let summary = `Lỗi khi gọi trực tiếp Gemini API với model "${failedModel}".`;
  let errorKind: DigitizedPage['errorKind'] = 'other';

  if (lower.includes('copyright') || lower.includes('recitation')) {
    errorKind = 'recitation';
    summary =
      'Bộ lọc tự động của máy chủ Google API phát hiện nội dung giống đề thi/sách công khai nên tự động chặn.';
  } else if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    statusCode === 401 ||
    (statusCode === 400 && lower.includes('key'))
  ) {
    errorKind = 'auth';
    summary = 'API Key không hợp lệ. Vui lòng kiểm tra lại khóa Gemini API trong mục Cài đặt.';
  } else if (lower.includes('permission_denied') || statusCode === 403) {
    errorKind = 'auth';
    summary = `API Key không có quyền truy cập model "${failedModel}".`;
  } else if (lower.includes('resource_exhausted') || lower.includes('quota') || statusCode === 429) {
    errorKind = 'quota';
    summary = `Đã vượt giới hạn gọi API (Rate Limit / Quota) cho model "${failedModel}". Hãy đợi vài giây rồi thử lại.`;
  } else if (lower.includes('not_found') || lower.includes('no longer available') || statusCode === 404) {
    errorKind = 'not_found';
    summary = `Model "${failedModel}" không khả dụng với API Key này (HTTP ${statusCode}). Bạn có thể đổi sang model khác trong phần Cài đặt.`;
  }

  const out = new Error(summary) as Error & {
    statusCode?: number;
    rawError?: string;
    errorKind?: DigitizedPage['errorKind'];
    modelUsed?: string;
  };
  out.statusCode = statusCode;
  out.rawError = rawMessage;
  out.errorKind = errorKind;
  out.modelUsed = failedModel;
  return out;
}

export interface DirectDigitizeParams {
  apiKey: string;
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  pageNumber: number;
  selectedModel: GeminiModelId;
  figureMode: FigureMode;
  studyMode?: boolean;
  signal?: AbortSignal;
}

/**
 * Calls Gemini API directly from the browser using the user's own API key (entered in Settings).
 * Used automatically when deployed on static hosts (GitHub Pages, Vercel static, Netlify)
 * where the Express backend (/api/digitize) is not running.
 */
export async function digitizePageDirectInBrowser(
  params: DirectDigitizeParams
): Promise<{ markdown: string; usage?: TokenUsageInfo; adaptedForStudy?: boolean; modelUsed: string }> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    const err = new Error(
      'Đang chạy ở chế độ web tĩnh (không có máy chủ backend). Vui lòng bấm "Cài đặt API Gemini" ở góc trên để nhập khóa API miễn phí của bạn.'
    ) as Error & {
      statusCode?: number;
      rawError?: string;
      errorKind?: DigitizedPage['errorKind'];
      modelUsed?: string;
    };
    err.statusCode = 401;
    err.rawError = 'Missing user Gemini API key in static hosting mode';
    err.errorKind = 'auth';
    err.modelUsed = params.selectedModel;
    throw err;
  }

  const primaryModel = sanitizeModelName(params.selectedModel);
  const modelsToTry = Array.from(new Set([primaryModel, ...FALLBACK_WORKING_MODELS]));
  const requestedStudyMode = Boolean(params.studyMode);

  const attemptPlan: Array<{ tryModel: string; useStudyMode: boolean }> = [];
  if (requestedStudyMode) {
    for (const m of modelsToTry) {
      attemptPlan.push({ tryModel: m, useStudyMode: true });
    }
  } else {
    for (const m of modelsToTry) {
      attemptPlan.push({ tryModel: m, useStudyMode: false });
    }
    for (const m of modelsToTry) {
      attemptPlan.push({ tryModel: m, useStudyMode: true });
    }
  }

  const buildPromptForMode = (useStudyMode: boolean) => {
    if (useStudyMode) {
      return `Hãy biên soạn lại trang bài tập Vật lý số ${params.pageNumber} trong ảnh thành phiếu bài tập giảng dạy cho học sinh: diễn đạt lại lời dẫn câu hỏi ngắn gọn tự nhiên, giữ nguyên tuyệt đối mọi số liệu, công thức LaTeX, các phương án A/B/C/D, và đánh dấu mọi đồ thị/hình vẽ bằng thẻ [[FIGURE: ymin, xmin, ymax, xmax | mô tả]].`;
    }
    return params.figureMode === 'svg'
      ? `Hãy số hóa trang tài liệu Vật lý số ${params.pageNumber} trong ảnh đính kèm: chuyển công thức sang LaTeX chuẩn và chỉ vẽ SVG cho hình đơn giản (hoặc dùng [[FIGURE: ymin, xmin, ymax, xmax | mô tả]] cho đồ thị phức tạp).`
      : `Hãy số hóa trang tài liệu Vật lý số ${params.pageNumber} trong ảnh đính kèm: chuyển toàn bộ chữ, câu hỏi, đáp án A/B/C/D sang Markdown chuẩn, công thức sang LaTeX, và đánh dấu chính xác vị trí mọi đồ thị/hình vẽ bằng thẻ [[FIGURE: ymin, xmin, ymax, xmax | mô tả]] để hệ thống cắt nét trực tiếp từ ảnh gốc.`;
  };

  const ai = new GoogleGenAI({ apiKey });

  let lastFailure: { err: unknown; model: string } | null = null;
  let sawRecitation = false;

  for (const step of attemptPlan) {
    if (params.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    if (!requestedStudyMode && step.useStudyMode && !sawRecitation) {
      continue;
    }

    const systemInstruction = buildPhysicsSystemInstruction(
      params.pageNumber,
      params.figureMode,
      step.useStudyMode
    );
    const userPrompt = buildPromptForMode(step.useStudyMode);

    for (let attempt = 0; attempt < 2; attempt++) {
      if (params.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        const interaction = await ai.interactions.create({
          model: step.tryModel,
          system_instruction: systemInstruction,
          input: [
            {
              type: 'image',
              mime_type: params.mimeType,
              data: params.base64,
            },
            {
              type: 'text',
              text: userPrompt,
            },
          ],
          store: false,
        });

        const rawText = interaction.output_text ?? '';
        const cleaned = cleanModelMarkdown(rawText);

        const rawUsage = (interaction as unknown as {
          usage?: {
            total_input_tokens?: number;
            total_output_tokens?: number;
            total_tokens?: number;
            input_tokens?: number;
            output_tokens?: number;
          };
        }).usage;

        const inputTokens = rawUsage?.total_input_tokens ?? rawUsage?.input_tokens ?? 0;
        const outputTokens = rawUsage?.total_output_tokens ?? rawUsage?.output_tokens ?? 0;
        const totalTokens = rawUsage?.total_tokens ?? inputTokens + outputTokens;

        if (cleaned) {
          return {
            markdown: cleaned,
            usage: { inputTokens, outputTokens, totalTokens },
            adaptedForStudy: step.useStudyMode,
            modelUsed: step.tryModel,
          };
        }

        lastFailure = {
          err: new Error('Empty output_text returned from Gemini API'),
          model: step.tryModel,
        };
        break;
      } catch (err) {
        lastFailure = { err, model: step.tryModel };
        const { rawMessage, statusCode } = extractRawErrorDetails(err);
        const lower = rawMessage.toLowerCase();

        if (
          lower.includes('api_key_invalid') ||
          lower.includes('api key not valid') ||
          statusCode === 401 ||
          statusCode === 403
        ) {
          throw createTypedGeminiError(err, step.tryModel);
        }

        if (lower.includes('copyright') || lower.includes('recitation')) {
          sawRecitation = true;
          break;
        }

        if (statusCode === 404) {
          break;
        }

        if ((statusCode === 429 || statusCode >= 500) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break;
      }
    }
  }

  throw createTypedGeminiError(
    lastFailure?.err ?? new Error('Không nhận được phản hồi từ Gemini API.'),
    lastFailure?.model ?? primaryModel
  );
}

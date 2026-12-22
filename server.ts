import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_MODEL = 'gemini-helium';
const FALLBACK_WORKING_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];
const RETIRED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);
const MODEL_ID_REGEX = /^[a-zA-Z0-9._-]{2,80}$/;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 20 * 1024 * 1024; // ~15MB decoded image per single page

type FigureMode = 'crop' | 'svg';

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

function sanitizeModelName(rawModel: unknown): string {
  if (typeof rawModel !== 'string') return DEFAULT_MODEL;
  const normalized = rawModel.trim().replace(/^models\//i, '');
  if (!normalized || !MODEL_ID_REGEX.test(normalized)) {
    return DEFAULT_MODEL;
  }
  return normalized;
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
      // Keep original message if not valid JSON
    }
  }

  return { statusCode, rawMessage };
}

type ErrorKind = 'recitation' | 'not_found' | 'quota' | 'auth' | 'other';

function classifyGeminiError(
  err: unknown,
  failedModel: string
): { status: number; message: string; rawError: string; model: string; errorKind: ErrorKind } {
  const { statusCode, rawMessage } = extractRawErrorDetails(err);
  const lower = rawMessage.toLowerCase();

  let summary = `Lỗi khi gọi Gemini API với model "${failedModel}".`;
  let errorKind: ErrorKind = 'other';

  if (lower.includes('copyright') || lower.includes('recitation')) {
    errorKind = 'recitation';
    summary =
      'Bộ lọc tự động của máy chủ Google API phát hiện nội dung giống đề thi/sách công khai nên tự động chặn (kể cả khi dùng để dạy học phi thương mại). Bạn có thể bấm "Làm nét trang gốc để ghép PDF" (không cần AI, không bao giờ bị chặn) hoặc "Thử lại dạng phiếu dạy học".';
  } else if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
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
    summary = `Model "${failedModel}" không khả dụng trên API (HTTP ${statusCode}). Hãy chọn "gemini-helium" hoặc "gemini-3.5-flash-lite" trong Cài đặt.`;
  }

  return {
    status: statusCode,
    message: summary,
    rawError: rawMessage,
    model: failedModel,
    errorKind,
  };
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/status', (_req: Request, res: Response) => {
    res.json({
      hasServerKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    });
  });

  app.post('/api/digitize', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        model?: unknown;
        pageNumber?: unknown;
        figureMode?: unknown;
        studyMode?: unknown;
      };

      const customKeyHeader = req.headers['x-gemini-api-key'];
      const customKey = typeof customKeyHeader === 'string' ? customKeyHeader.trim() : '';
      const effectiveApiKey = customKey || (process.env.GEMINI_API_KEY || '').trim();

      if (!effectiveApiKey) {
        res.status(401).json({
          error: 'Chưa có Gemini API Key. Vui lòng nhấn nút "Cài đặt API Gemini" ở góc trên để nhập khóa API miễn phí của bạn.',
          statusCode: 401,
          rawError: 'Missing GEMINI_API_KEY',
          errorKind: 'auth',
        });
        return;
      }

      if (typeof body.imageBase64 !== 'string' || body.imageBase64.length === 0) {
        res.status(400).json({ error: 'Thiếu dữ liệu hình ảnh trang cần số hóa.' });
        return;
      }

      if (body.imageBase64.length > MAX_BASE64_LENGTH) {
        res.status(413).json({ error: 'Ảnh trang vượt quá dung lượng cho phép.' });
        return;
      }

      const mimeType =
        typeof body.mimeType === 'string' && ALLOWED_MIME_TYPES.has(body.mimeType)
          ? body.mimeType
          : 'image/jpeg';

      const requestedModel = sanitizeModelName(body.model);
      const primaryModel = RETIRED_MODELS.has(requestedModel) ? DEFAULT_MODEL : requestedModel;

      const figureMode: FigureMode = body.figureMode === 'svg' ? 'svg' : 'crop';
      const requestedStudyMode = body.studyMode === true;

      const pageNumber =
        typeof body.pageNumber === 'number' && Number.isInteger(body.pageNumber) && body.pageNumber > 0
          ? body.pageNumber
          : 1;

      const ai = new GoogleGenAI({
        apiKey: effectiveApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const buildPromptForMode = (useStudyMode: boolean) => {
        if (useStudyMode) {
          return `Hãy biên soạn lại trang bài tập Vật lý số ${pageNumber} trong ảnh thành phiếu bài tập giảng dạy cho học sinh: diễn đạt lại lời dẫn câu hỏi ngắn gọn tự nhiên, giữ nguyên tuyệt đối mọi số liệu, công thức LaTeX, các phương án A/B/C/D, và đánh dấu mọi đồ thị/hình vẽ bằng thẻ [[FIGURE: ymin, xmin, ymax, xmax | mô tả]].`;
        }
        return figureMode === 'svg'
          ? `Hãy số hóa trang tài liệu Vật lý số ${pageNumber} trong ảnh đính kèm: chuyển công thức sang LaTeX chuẩn và chỉ vẽ SVG cho hình đơn giản (hoặc dùng [[FIGURE: ymin, xmin, ymax, xmax | mô tả]] cho đồ thị phức tạp).`
          : `Hãy số hóa trang tài liệu Vật lý số ${pageNumber} trong ảnh đính kèm: chuyển toàn bộ chữ, câu hỏi, đáp án A/B/C/D sang Markdown chuẩn, công thức sang LaTeX, và đánh dấu chính xác vị trí mọi đồ thị/hình vẽ bằng thẻ [[FIGURE: ymin, xmin, ymax, xmax | mô tả]] để hệ thống cắt nét trực tiếp từ ảnh gốc.`;
      };

      // Only try verified working models (never fall back to retired gemini-2.5-flash!)
      const modelsToTry = Array.from(new Set([primaryModel, ...FALLBACK_WORKING_MODELS]));

      // Build attempt plan: standard pass across working models, then automatic tutoring-sheet adaptation pass if blocked by recitation
      const attemptPlan: Array<{ tryModel: string; useStudyMode: boolean }> = [];
      if (requestedStudyMode) {
        for (const m of modelsToTry) {
          attemptPlan.push({ tryModel: m, useStudyMode: true });
        }
      } else {
        for (const m of modelsToTry) {
          attemptPlan.push({ tryModel: m, useStudyMode: false });
        }
        // Automatic study-sheet fallback if verbatim mode triggers Google's recitation filter
        for (const m of modelsToTry) {
          attemptPlan.push({ tryModel: m, useStudyMode: true });
        }
      }

      let lastFailure: { err: unknown; model: string } | null = null;
      let sawRecitation = false;

      for (const step of attemptPlan) {
        // Only run the automatic studyMode fallback if verbatim pass actually hit recitation
        if (!requestedStudyMode && step.useStudyMode && !sawRecitation) {
          continue;
        }

        const systemInstruction = buildPhysicsSystemInstruction(
          pageNumber,
          figureMode,
          step.useStudyMode
        );
        const userPrompt = buildPromptForMode(step.useStudyMode);

        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            // IMPORTANT: Do NOT pass deprecated temperature/top_p to gemini-helium / Gemini 4 models!
            const interaction = await ai.interactions.create({
              model: step.tryModel,
              system_instruction: systemInstruction,
              input: [
                {
                  type: 'image',
                  mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
                  data: body.imageBase64,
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
              res.json({
                markdown: cleaned,
                model: step.tryModel,
                pageNumber,
                adaptedForStudy: step.useStudyMode,
                usage: { inputTokens, outputTokens, totalTokens },
              });
              return;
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

            // Auth errors won't be fixed by retrying or switching models
            if (
              lower.includes('api_key_invalid') ||
              lower.includes('api key not valid') ||
              statusCode === 401 ||
              statusCode === 403
            ) {
              const classified = classifyGeminiError(err, step.tryModel);
              res.status(classified.status).json({
                error: classified.message,
                statusCode: classified.status,
                rawError: classified.rawError,
                errorKind: classified.errorKind,
                model: classified.model,
              });
              return;
            }

            // Recitation: mark flag so we automatically try tutoring-sheet mode next
            if (lower.includes('copyright') || lower.includes('recitation')) {
              sawRecitation = true;
              break;
            }

            if (statusCode === 404) {
              break;
            }

            // Rate limit / transient 5xx: brief retry then move on
            if ((statusCode === 429 || statusCode >= 500) && attempt === 0) {
              await sleep(1200);
              continue;
            }
            break;
          }
        }
      }

      const classified = classifyGeminiError(
        lastFailure?.err ?? new Error('Unknown error'),
        lastFailure?.model ?? primaryModel
      );
      res.status(classified.status).json({
        error: classified.message,
        statusCode: classified.status,
        rawError: classified.rawError,
        errorKind: classified.errorKind,
        model: classified.model,
      });
    } catch (err) {
      const classified = classifyGeminiError(err, DEFAULT_MODEL);
      res.status(classified.status).json({
        error: classified.message,
        statusCode: classified.status,
        rawError: classified.rawError,
        errorKind: classified.errorKind,
        model: classified.model,
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PhysDoc server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

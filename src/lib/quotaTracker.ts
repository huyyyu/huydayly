import {
  DEFAULT_DAILY_QUOTA,
  QUOTA_STORAGE_KEY,
  type QuotaUsageState,
  type TokenUsageInfo,
} from '../types';

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadQuotaUsage(): QuotaUsageState {
  const today = getTodayDateKey();
  try {
    const raw = localStorage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) {
      return {
        dateKey: today,
        requestsUsed: 0,
        pagesSucceeded: 0,
        totalTokensUsed: 0,
        dailyLimit: DEFAULT_DAILY_QUOTA,
      };
    }
    const parsed = JSON.parse(raw) as Partial<QuotaUsageState>;
    const savedLimit =
      typeof parsed.dailyLimit === 'number' && parsed.dailyLimit >= 10 && parsed.dailyLimit <= 100000
        ? Math.round(parsed.dailyLimit)
        : DEFAULT_DAILY_QUOTA;

    // Automatically reset daily usage counter at start of a new calendar day
    if (parsed.dateKey !== today) {
      const fresh: QuotaUsageState = {
        dateKey: today,
        requestsUsed: 0,
        pagesSucceeded: 0,
        totalTokensUsed: 0,
        dailyLimit: savedLimit,
      };
      localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }

    return {
      dateKey: today,
      requestsUsed: typeof parsed.requestsUsed === 'number' ? Math.max(0, parsed.requestsUsed) : 0,
      pagesSucceeded: typeof parsed.pagesSucceeded === 'number' ? Math.max(0, parsed.pagesSucceeded) : 0,
      totalTokensUsed: typeof parsed.totalTokensUsed === 'number' ? Math.max(0, parsed.totalTokensUsed) : 0,
      dailyLimit: savedLimit,
    };
  } catch {
    return {
      dateKey: today,
      requestsUsed: 0,
      pagesSucceeded: 0,
      totalTokensUsed: 0,
      dailyLimit: DEFAULT_DAILY_QUOTA,
    };
  }
}

export function saveQuotaUsage(state: QuotaUsageState): void {
  try {
    localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function recordQuotaRequest(
  prev: QuotaUsageState,
  succeeded: boolean,
  usage?: TokenUsageInfo
): QuotaUsageState {
  const today = getTodayDateKey();
  const base =
    prev.dateKey === today
      ? prev
      : {
          dateKey: today,
          requestsUsed: 0,
          pagesSucceeded: 0,
          totalTokensUsed: 0,
          dailyLimit: prev.dailyLimit,
        };

  const next: QuotaUsageState = {
    ...base,
    requestsUsed: base.requestsUsed + 1,
    pagesSucceeded: base.pagesSucceeded + (succeeded ? 1 : 0),
    totalTokensUsed: base.totalTokensUsed + (usage?.totalTokens ?? 0),
  };
  saveQuotaUsage(next);
  return next;
}

export function updateDailyQuotaLimit(prev: QuotaUsageState, newLimit: number): QuotaUsageState {
  const clamped = Math.max(10, Math.min(100000, Math.round(newLimit) || DEFAULT_DAILY_QUOTA));
  const next: QuotaUsageState = {
    ...prev,
    dailyLimit: clamped,
  };
  saveQuotaUsage(next);
  return next;
}

export function resetTodayQuotaUsage(prev: QuotaUsageState): QuotaUsageState {
  const next: QuotaUsageState = {
    dateKey: getTodayDateKey(),
    requestsUsed: 0,
    pagesSucceeded: 0,
    totalTokensUsed: 0,
    dailyLimit: prev.dailyLimit,
  };
  saveQuotaUsage(next);
  return next;
}

export function formatTokenCount(tokens: number): string {
  if (tokens < 1000) return String(tokens);
  if (tokens < 1_000_000) return `${(tokens / 1000).toFixed(1)}K`;
  return `${(tokens / 1_000_000).toFixed(2)}M`;
}

export type ComparisonResult = {
  success: boolean;
  score: number | null;
  latencyMs: number;
  provider: string;
  model?: string;
};

export type WinnerReason = {
  isTie: boolean;
  isCloseCall: boolean;
  closeCallFlag: string | null;
  flag: string;
  reason: string;
};

export function getWinnerReason(results: ComparisonResult[]): WinnerReason | null;

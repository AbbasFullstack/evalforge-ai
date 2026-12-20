export type UseCaseMode = {
  id: string;
  name: string;
  scoreWeight: number;
  speedWeight: number;
  label: string;
};

export type SelectedBenchmarkModel = { provider: string; model: string };
export type UseCaseBenchmarkRow = {
  provider: string;
  model: string;
  average_score: number | null;
  average_latency_ms: number | null;
  scored_runs: number;
};
export type UseCaseModelScore = {
  provider: string;
  model: string;
  averageScore: number;
  averageLatency: number;
  successfulRuns: number;
  speedScore: number;
  weightedScore: number;
};
export type UseCaseRecommendation = {
  models: [UseCaseModelScore, UseCaseModelScore];
  difference: number;
  isTie: boolean;
  winner: UseCaseModelScore | null;
};

export declare const useCaseModes: UseCaseMode[];
export function calculateUseCaseRecommendation(
  mode: UseCaseMode | undefined,
  selectedModels: SelectedBenchmarkModel[],
  benchmarkRows: UseCaseBenchmarkRow[],
): UseCaseRecommendation | null;

export const useCaseModes = [
  { id: 'balanced', name: 'General Balanced', scoreWeight: 0.70, speedWeight: 0.30, label: '70% score · 30% speed' },
  { id: 'coding', name: 'Coding and Reasoning', scoreWeight: 0.85, speedWeight: 0.15, label: '85% score · 15% speed' },
  { id: 'support', name: 'Customer Support', scoreWeight: 0.60, speedWeight: 0.40, label: '60% score · 40% speed' },
  { id: 'backend', name: 'API and Backend', scoreWeight: 0.75, speedWeight: 0.25, label: '75% score · 25% speed' },
];

export function calculateUseCaseRecommendation(mode, selectedModels, benchmarkRows) {
  if (!mode || !Array.isArray(selectedModels) || selectedModels.length !== 2) return null;
  const rows = selectedModels.map((selected) => benchmarkRows.find((row) =>
    row.provider === selected.provider && row.model === selected.model,
  ));
  if (rows.some((row) => !row || Number(row.scored_runs) < 1 || row.average_score == null || row.average_latency_ms == null || Number(row.average_latency_ms) <= 0)) {
    return null;
  }

  const fastestLatency = Math.min(...rows.map((row) => Number(row.average_latency_ms)));
  const models = rows.map((row) => {
    const averageScore = Number(row.average_score);
    const averageLatency = Number(row.average_latency_ms);
    const speedScore = fastestLatency / averageLatency * 100;
    const weightedScore = mode.scoreWeight * averageScore + mode.speedWeight * speedScore;
    return {
      provider: row.provider,
      model: row.model,
      averageScore,
      averageLatency,
      successfulRuns: Number(row.scored_runs),
      speedScore,
      weightedScore,
    };
  });
  const difference = Math.abs(models[0].weightedScore - models[1].weightedScore);
  return {
    models,
    difference,
    isTie: difference < 1.0,
    winner: difference < 1.0 ? null : (models[0].weightedScore > models[1].weightedScore ? models[0] : models[1]),
  };
}

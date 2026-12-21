export function getWinnerReason(results) {
  if (
    results.length !== 2
    || results.some((result) => !result.success || typeof result.score !== 'number' || !Number.isFinite(result.score))
  ) return null;

  const [first, second] = results;
  const scoreGap = Math.abs(first.score - second.score);
  const isCloseCall = scoreGap <= 2;
  const closeCallFlag = isCloseCall
    ? `Close Call — only ${scoreGap} point${scoreGap === 1 ? '' : 's'} apart`
    : null;
  const closeCallAdvice = isCloseCall
    ? 'The score gap is small; run more test cases before deciding.'
    : '';

  if (first.score === second.score) {
    const latencyDifference = Math.abs(first.latencyMs - second.latencyMs);
    const closeCallReason = isCloseCall
      ? ` Close Call — only ${scoreGap} points apart. ${closeCallAdvice}`
      : '';
    if (latencyDifference === 0) {
      return {
        isTie: true,
        isCloseCall,
        closeCallFlag,
        flag: `TIE — both models scored ${first.score}/100`,
        reason: `Scores are tied at ${first.score}/100 and both responses had the same measured latency (${first.latencyMs} ms).${closeCallReason}`,
      };
    }
    const faster = first.latencyMs < second.latencyMs ? first : second;
    const slower = first.latencyMs < second.latencyMs ? second : first;
    const speedRatio = faster.latencyMs > 0 ? ` (${(slower.latencyMs / faster.latencyMs).toFixed(1)}×)` : '';
    return {
      isTie: true,
      isCloseCall,
      closeCallFlag,
      flag: `TIE — ${first.score}/100 each · ${faster.provider} faster by ${(latencyDifference / 1000).toFixed(1)} s${speedRatio}`,
      reason: `Scores are tied at ${first.score}/100. ${faster.provider} was faster by ${(latencyDifference / 1000).toFixed(1)} s${speedRatio}, measured ${faster.latencyMs} ms vs ${slower.latencyMs} ms.${closeCallReason}`,
    };
  }

  const winner = first.score > second.score ? first : second;
  const loser = winner === first ? second : first;
  const reason = isCloseCall
    ? `Close Call: ${winner.provider} leads by ${scoreGap} point${scoreGap === 1 ? '' : 's'} (${winner.score}/100 vs ${loser.score}/100). ${closeCallAdvice}`
    : `${winner.provider} won by ${scoreGap} points (${winner.score}/100 vs ${loser.score}/100).`;
  return {
    isTie: false,
    isCloseCall,
    closeCallFlag,
    flag: `${winner.provider} wins`,
    reason,
  };
}

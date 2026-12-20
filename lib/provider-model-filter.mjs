const excludedChatModelId = /(embed(?:ding)?|image|audio|speech|transcri|whisper|\btts\b|text[-_ ]to[-_ ]speech|moderation|safety|safeguard|prompt[-_]?guard|guard[-_]?\d|rerank|re[-_]?rank|ranker|\bvideo\b|\bmusic\b|\b(?:stt|asr)\b)/i;

function isZeroPrice(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value === 0;
  if (typeof value !== 'string' || value.trim() === '') return false;
  const parsed = Number(value.replace(/[$,\s]/g, ''));
  return Number.isFinite(parsed) && parsed === 0;
}

function isFreeModel(item, id) {
  const idIndicatesFree = /(?:^|[:/([_-])free(?:$|[:/)\]_-])/i.test(id);
  const requestIsFree = isZeroPrice(item.pricing?.request);
  const tokenPricingIsFree = isZeroPrice(item.pricing?.prompt) && isZeroPrice(item.pricing?.completion);
  return idIndicatesFree || requestIsFree || tokenPricingIsFree;
}

function isChatModel(item, id, name) {
  const modalities = [item.modality, item.architecture?.modality, item.architecture?.input_modalities, item.architecture?.output_modalities]
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .filter((value) => typeof value === 'string')
    .join(' ');
  return !excludedChatModelId.test(`${id} ${name} ${modalities}`);
}

export function normalizeProviderModels(listed) {
  return listed
    .filter((item) => typeof item?.id === 'string' && item.id.trim().length > 0)
    .filter((item) => isChatModel(item, item.id, typeof item.name === 'string' ? item.name : item.id))
    .map((item) => {
      const id = item.id.trim();
      const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : id;
      const isFree = isFreeModel(item, id);
      return { id, name: `${isFree ? 'Free · ' : ''}${name}`, isFree };
    })
    .sort((a, b) => Number(b.isFree) - Number(a.isFree) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .slice(0, 20);
}

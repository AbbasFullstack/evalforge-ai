export type ListedProviderModel = {
  id?: unknown;
  name?: unknown;
  pricing?: { prompt?: unknown; completion?: unknown; request?: unknown };
  architecture?: { modality?: unknown; input_modalities?: unknown; output_modalities?: unknown };
  modality?: unknown;
};

export type NormalizedProviderModel = { id: string; name: string; isFree: boolean };

export function normalizeProviderModels(listed: ListedProviderModel[]): NormalizedProviderModel[];

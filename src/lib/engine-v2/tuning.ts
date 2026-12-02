import { clamp, round } from "./math";
import type { ParameterBounds, ParameterProposal } from "./types";

export const DEFAULT_BOUNDS: ParameterBounds = {
  minQuality: { min: 60, max: 86, step: 1 },
  syntheticQualityFloor: { min: 74, max: 88, step: 1 },
  safetyMargin: { min: 0.008, max: 0.03, step: 0.002 },
  maxDurationSec: { min: 60, max: 300, step: 30 },
};

export const DEFAULT_PARAMETERS: Record<string, number> = {
  minQuality: 70,
  syntheticQualityFloor: 78,
  safetyMargin: 0.012,
  maxDurationSec: 300,
};

export function proposeTuning(input: {
  current: Record<string, number>;
  evidence: {
    outOfSampleExpectancy: number;
    outOfSampleLowerBound: number;
    sampleTrades: number;
    note: string;
  };
  bounds?: ParameterBounds;
  id?: string;
  baseVersion?: number;
  now?: number;
}): ParameterProposal | null {
  const bounds = input.bounds ?? DEFAULT_BOUNDS;
  if (input.evidence.sampleTrades < 100 || input.evidence.outOfSampleLowerBound <= 0) return null;
  const parameters: Record<string, number> = { ...input.current };
  const quality = parameters.minQuality ?? DEFAULT_PARAMETERS.minQuality;
  parameters.minQuality = round(
    clamp(quality + (bounds.minQuality?.step ?? 1), bounds.minQuality?.min ?? 60, bounds.minQuality?.max ?? 86),
    2
  );
  parameters.safetyMargin = round(
    clamp(
      (parameters.safetyMargin ?? DEFAULT_PARAMETERS.safetyMargin) + 0.002,
      bounds.safetyMargin?.min ?? 0.008,
      bounds.safetyMargin?.max ?? 0.03
    ),
    3
  );
  return {
    id: input.id ?? `proposal_${Date.now()}`,
    baseVersion: input.baseVersion ?? 1,
    parameters,
    evidence: input.evidence,
    status: "pending",
    createdAt: input.now ?? Date.now(),
  };
}

export function clampParameters(input: Record<string, number>, bounds = DEFAULT_BOUNDS) {
  const output: Record<string, number> = { ...input };
  for (const [key, rule] of Object.entries(bounds)) {
    if (!(key in output)) continue;
    output[key] = round(clamp(Number(output[key]), rule.min, rule.max), 4);
  }
  return output;
}

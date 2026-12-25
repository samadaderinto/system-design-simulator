import type {
  BackOfEnvelopeInput,
  BackOfEnvelopeOutput,
  PollingComparisonRow,
} from '../shared/extendedTypes';

export const DEFAULT_ENVELOPE_INPUT: BackOfEnvelopeInput = {
  dau: 10_000_000,
  readsPerUserPerDay: 40,
  writesPerUserPerDay: 5,
  avgRecordBytes: 1024,
  peakFactor: 3,
  retentionYears: 5,
  targetAvailabilityPct: 99.95,
  cacheWorkingSetPct: 20,
  replicationFactor: 3,
  avgLatencyMs: 80,
  pollingIntervalSec: 5,
  activeClients: 100_000,
  changeEventRatePerSec: 2_000,
};

export function calculateBackOfEnvelope(input: BackOfEnvelopeInput): BackOfEnvelopeOutput {
  const secondsPerDay = 86_400;
  const avgReadQps = Math.round((input.dau * input.readsPerUserPerDay) / secondsPerDay);
  const avgWriteQps = Math.round((input.dau * input.writesPerUserPerDay) / secondsPerDay);
  const peakReadQps = Math.round(avgReadQps * input.peakFactor);
  const peakWriteQps = Math.round(avgWriteQps * input.peakFactor);

  const dailyBytes =
    input.dau * input.writesPerUserPerDay * input.avgRecordBytes * input.replicationFactor;
  const dailyStorageGb = Number((dailyBytes / 1_000_000_000).toFixed(2));
  const totalStorageTb = Number(((dailyStorageGb * 365 * input.retentionYears) / 1000).toFixed(2));

  const totalPeakQps = peakReadQps + peakWriteQps;
  const egressMbps = Number(((totalPeakQps * input.avgRecordBytes * 8) / 1_000_000).toFixed(1));

  const dailyReadBytes = input.dau * input.readsPerUserPerDay * input.avgRecordBytes;
  const cacheRamGb = Number(
    ((dailyReadBytes * (input.cacheWorkingSetPct / 100)) / 1_000_000_000).toFixed(1),
  );

  // Little's Law: L = λ * W
  const littlesLawConcurrency = Math.round(totalPeakQps * (input.avgLatencyMs / 1000));

  const downtimeFraction = Math.max(0, 1 - Math.min(99.9999, input.targetAvailabilityPct) / 100);
  const annualDowntimeMinutes = Number((downtimeFraction * 365 * 24 * 60).toFixed(1));
  const monthlyDowntimeMinutes = Number((annualDowntimeMinutes / 12).toFixed(1));

  // Polling Tax Matrix
  const interval = Math.max(1, input.pollingIntervalSec);
  const shortPollRps = Math.round(input.activeClients / interval);
  const shortWasted = Math.max(
    0,
    Math.min(99, Math.round(((shortPollRps - input.changeEventRatePerSec) / Math.max(1, shortPollRps)) * 100)),
  );
  const pollingMatrix: PollingComparisonRow[] = [
    {
      mode: 'Short Polling',
      requestsPerSec: shortPollRps,
      wastedRatioPct: shortWasted,
      openConnections: Math.round(shortPollRps * 0.05),
      estMemoryMb: Math.round(shortPollRps * 0.05 * 0.06),
      recommendedFor: 'Simple dashboards, rare low-scale updates',
    },
    {
      mode: 'Long Polling',
      requestsPerSec: Math.round(input.changeEventRatePerSec + input.activeClients / 30),
      wastedRatioPct: Math.max(0, Math.min(60, 18)),
      openConnections: input.activeClients,
      estMemoryMb: Math.round(input.activeClients * 0.04),
      recommendedFor: 'Legacy proxies when WebSocket is blocked',
    },
    {
      mode: 'SSE',
      requestsPerSec: Math.round(input.changeEventRatePerSec),
      wastedRatioPct: 0,
      openConnections: input.activeClients,
      estMemoryMb: Math.round(input.activeClients * 0.025),
      recommendedFor: 'One-way feeds, notifications, LLM token streams',
    },
    {
      mode: 'WebSocket',
      requestsPerSec: Math.round(input.changeEventRatePerSec * 1.4),
      wastedRatioPct: 0,
      openConnections: input.activeClients,
      estMemoryMb: Math.round(input.activeClients * 0.03),
      recommendedFor: 'Bidirectional chat, gaming, collaborative whiteboards',
    },
  ];

  return {
    avgReadQps,
    avgWriteQps,
    peakReadQps,
    peakWriteQps,
    dailyStorageGb,
    totalStorageTb,
    egressMbps,
    cacheRamGb,
    littlesLawConcurrency,
    annualDowntimeMinutes,
    monthlyDowntimeMinutes,
    pollingMatrix,
  };
}

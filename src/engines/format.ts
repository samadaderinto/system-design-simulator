export function formatRps(rps: number): string {
  if (rps >= 1_000_000) {
    return `${(rps / 1_000_000).toFixed(rps >= 10_000_000 ? 0 : 1)}M RPS`;
  }
  if (rps >= 1_000) {
    return `${(rps / 1_000).toFixed(rps >= 10_000 ? 0 : 1)}k RPS`;
  }
  return `${Math.round(rps)} RPS`;
}

export function formatStorageGb(gb: number): string {
  if (gb >= 1_000_000) {
    return `${(gb / 1_000_000).toFixed(1)} PB`;
  }
  if (gb >= 1_000) {
    return `${(gb / 1_000).toFixed(gb >= 10_000 ? 0 : 1)} TB`;
  }
  return `${Math.round(gb)} GB`;
}

export function formatLatencyMs(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)} s`;
  }
  return `${Math.round(ms)} ms`;
}

export function formatPct(pct: number, decimals = 2): string {
  return `${pct.toFixed(decimals)}%`;
}

/**
 * Availability is a product of many nines, so two decimals round 99.997% up to "100.00%".
 * Nothing in this model reaches 100%, so keep a third decimal whenever two would claim it.
 */
export function formatAvailabilityPct(pct: number): string {
  const rounded = pct.toFixed(2);
  return `${rounded === '100.00' && pct < 100 ? pct.toFixed(3) : rounded}%`;
}

export function formatBandwidthMbps(mbps: number): string {
  if (mbps >= 1000) {
    return `${(mbps / 1000).toFixed(2)} Gbps`;
  }
  return `${Math.round(mbps)} Mbps`;
}

export function formatUsd(usd: number): string {
  return `$${Math.round(usd).toLocaleString('en-US')}/mo`;
}

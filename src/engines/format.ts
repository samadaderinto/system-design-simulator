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
 * Nothing this model computes from a real path reaches 100%, so keep adding decimals until
 * the value prints below 100, and past six decimals say so rather than claim perfection.
 * An input that is exactly 100 is left alone: it means the path was empty, not perfect.
 */
export function formatAvailabilityPct(pct: number): string {
  if (!Number.isFinite(pct)) {
    return 'n/a';
  }
  let decimals = 2;
  let text = pct.toFixed(decimals);
  while (pct < 100 && Number(text) >= 100 && decimals < 6) {
    decimals += 1;
    text = pct.toFixed(decimals);
  }
  if (pct < 100 && Number(text) >= 100) {
    return '<100%';
  }
  return `${text}%`;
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

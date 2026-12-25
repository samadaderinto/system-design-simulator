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

export function formatBandwidthMbps(mbps: number): string {
  if (mbps >= 1000) {
    return `${(mbps / 1000).toFixed(2)} Gbps`;
  }
  return `${Math.round(mbps)} Mbps`;
}

export function formatUsd(usd: number): string {
  return `$${Math.round(usd).toLocaleString('en-US')}/mo`;
}

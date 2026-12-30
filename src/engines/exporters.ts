import type { TableSchema } from '../shared/extendedTypes';
import type { DiagramState, SimulationReport } from '../shared/types';
import {
  formatAvailabilityPct,
  formatBandwidthMbps,
  formatLatencyMs,
  formatPct,
  formatRps,
  formatStorageGb,
  formatUsd,
} from './format';
import { generateSqlDdl } from './schemaEngine';

function safeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function exportMermaid(diagram: DiagramState): string {
  const lines: string[] = ['flowchart LR'];
  for (const node of diagram.nodes) {
    const label = node.label.replace(/"/g, "'");
    const tool = node.config.toolId ? ` (${node.config.toolId})` : '';
    lines.push(`  ${safeId(node.id)}["${label}${tool}"]`);
  }
  for (const edge of diagram.edges) {
    const arrow = edge.protocol === 'Async Queue' ? '-.->' : '-->';
    const lbl = (edge.label || edge.protocol).replace(/"/g, "'");
    lines.push(`  ${safeId(edge.sourceId)} ${arrow}|"${lbl}"| ${safeId(edge.targetId)}`);
  }
  return lines.join('\n');
}

export function exportPlantUml(diagram: DiagramState): string {
  const lines: string[] = ['@startuml', 'left to right direction'];
  for (const node of diagram.nodes) {
    lines.push(`component "${node.label}" as ${safeId(node.id)}`);
  }
  for (const edge of diagram.edges) {
    lines.push(`${safeId(edge.sourceId)} --> ${safeId(edge.targetId)} : ${edge.label || edge.protocol}`);
  }
  lines.push('@enduml');
  return lines.join('\n');
}

export function exportMarkdownRfc(
  diagram: DiagramState,
  report: SimulationReport | null,
  schemas: readonly TableSchema[],
): string {
  const title = diagram.title || diagram.requirements.name || 'System Design RFC';
  const req = diagram.requirements;
  const sections: string[] = [
    `# ${title}`,
    '',
    '## 1. Requirements',
    `- **Target Read RPS**: ${formatRps(req.targetReadRps)}`,
    `- **Target Write RPS**: ${formatRps(req.targetWriteRps)}`,
    `- **Peak Multiplier**: ${req.peakMultiplier}x`,
    `- **Dataset Size**: ${formatStorageGb(req.totalDataSizeGb)}`,
    `- **p95 Latency Budget**: <= ${formatLatencyMs(req.maxP95LatencyMs)}`,
    `- **Availability SLA**: ${formatPct(req.minAvailabilityPct, 2)}`,
    '',
    '## 2. Architecture Diagram (Mermaid)',
    '```mermaid',
    exportMermaid(diagram),
    '```',
  ];

  if (report) {
    sections.push(
      '',
      '## 3. Simulation Summary',
      `- **Overall**: ${report.overallStatus.toUpperCase()} (${report.scorePct}%)`,
      `- **Estimated p95 Latency**: ${formatLatencyMs(report.estimatedP95LatencyMs)}`,
      `- **Storage Capacity**: ${formatStorageGb(report.totalStorageCapacityGb)}`,
      `- **Availability**: ${formatAvailabilityPct(report.estimatedAvailabilityPct)}`,
      `- **Bandwidth**: ${formatBandwidthMbps(report.estimatedBandwidthMbps)}`,
      `- **Estimated Cost**: ${formatUsd(report.estimatedMonthlyCostUsd)}`,
      '',
      '| Check | Status | Target | Actual |',
      '| --- | --- | --- | --- |',
      ...report.checks.map(
        (c) => `| ${c.title} | ${c.status.toUpperCase()} | ${c.targetLabel} | ${c.actualLabel} |`,
      ),
    );
  }

  if (schemas.length > 0) {
    sections.push('', '## 4. Database Schema', '```sql', generateSqlDdl(schemas), '```');
  }

  return sections.join('\n');
}

export function exportAiReviewPrompt(
  diagram: DiagramState,
  report: SimulationReport | null,
  schemas: readonly TableSchema[],
): string {
  return [
    'Act as a Staff Engineer conducting a strict system design interview review.',
    'Critique the following architecture for bottlenecks, race conditions, failure modes, CAP trade-offs, security gaps, and cost optimizations.',
    '',
    exportMarkdownRfc(diagram, report, schemas),
  ].join('\n');
}

export function exportDiagramSvg(diagram: DiagramState): string {
  const width = 1280;
  const height = 720;
  const nodeMap = new Map(diagram.nodes.map((n) => [n.id, n]));
  const edgesSvg = diagram.edges
    .map((e) => {
      const s = nodeMap.get(e.sourceId);
      const t = nodeMap.get(e.targetId);
      if (!s || !t) return '';
      const x1 = s.x + 176;
      const y1 = s.y + 44;
      const x2 = t.x;
      const y2 = t.y + 44;
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#64748b" stroke-width="2" />`;
    })
    .join('\n');

  const nodesSvg = diagram.nodes
    .map(
      (n) => `<g transform="translate(${n.x}, ${n.y})">
  <rect width="176" height="72" rx="10" fill="#0f172a" stroke="#475569" stroke-width="1.5" />
  <text x="14" y="30" fill="#f8fafc" font-family="sans-serif" font-size="13" font-weight="600">${n.label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>
  <text x="14" y="50" fill="#94a3b8" font-family="sans-serif" font-size="11">${n.config.replicas}x · ${n.config.latencyMs}ms${n.config.toolId ? ` · ${n.config.toolId}` : ''}</text>
</g>`,
    )
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <rect width="${width}" height="${height}" fill="#020617" />
  ${edgesSvg}
  ${nodesSvg}
</svg>`;
}

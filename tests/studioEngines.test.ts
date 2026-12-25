import { describe, expect, it } from 'vitest';
import {
  calculateBackOfEnvelope,
  DEFAULT_ENVELOPE_INPUT,
} from '../src/engines/calculatorEngine';
import {
  exportAiReviewPrompt,
  exportDiagramSvg,
  exportMarkdownRfc,
  exportMermaid,
  exportPlantUml,
} from '../src/engines/exporters';
import {
  autoLayoutDiagram,
  generateAutoFixes,
  generateRubricScorecard,
} from '../src/engines/layoutEngine';
import {
  analyzeTableSchema,
  generateNoSqlSchemaJson,
  generateSqlDdl,
} from '../src/engines/schemaEngine';
import { runSimulation } from '../src/engines/simulationEngine';
import { DEFAULT_SCHEMA_TEMPLATES } from '../src/shared/interviewScenarios';
import { CHALLENGE_PRESETS, createEmptyDiagram } from '../src/shared/presets';
import type { TableSchema } from '../src/shared/extendedTypes';
import type { DiagramState } from '../src/shared/types';

describe('calculatorEngine', () => {
  it('computes QPS, storage, Little Law concurrency, SLA downtime, and polling tax', () => {
    const out = calculateBackOfEnvelope(DEFAULT_ENVELOPE_INPUT);
    expect(out.avgReadQps).toBeGreaterThan(4000);
    expect(out.peakReadQps).toBe(out.avgReadQps * DEFAULT_ENVELOPE_INPUT.peakFactor);
    expect(out.totalStorageTb).toBeGreaterThan(0);
    expect(out.annualDowntimeMinutes).toBeCloseTo(262.8, 0);
    expect(out.pollingMatrix).toHaveLength(4);
    expect(out.pollingMatrix[0]?.mode).toBe('Short Polling');
    expect(out.pollingMatrix[2]?.wastedRatioPct).toBe(0);
  });
});

describe('schemaEngine', () => {
  it('analyzes schema size, write amplification, BLOB antipattern, and unindexed scans', () => {
    const badTable: TableSchema = {
      id: 't1',
      name: 'media_uploads',
      engine: 'nosql',
      estimatedRows: 1_000_000,
      annualGrowthPct: 50,
      multiTenant: 'shared_schema',
      softDelete: true,
      columns: [
        {
          id: 'c1',
          name: 'payload',
          type: 'blob',
          nullable: false,
          isPrimaryKey: false,
          isPartitionKey: false,
          isSortKey: false,
        },
        {
          id: 'c2',
          name: 'owner_email',
          type: 'varchar',
          nullable: false,
          isPrimaryKey: false,
          isPartitionKey: false,
          isSortKey: false,
        },
      ],
      indexes: [],
      sampleQueries: ['SELECT * FROM media_uploads WHERE owner_email = ?'],
    };

    const res = analyzeTableSchema(badTable);
    expect(res.totalBytesPerRow).toBeGreaterThan(65536);
    expect(res.fiveYearStorageGb).toBeGreaterThan(res.currentStorageGb);
    expect(res.warnings.some((w) => w.includes('no primary key'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('no partition key'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('BLOB column'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('owner_email'))).toBe(true);

    const ddl = generateSqlDdl(DEFAULT_SCHEMA_TEMPLATES);
    expect(ddl).toContain('CREATE TABLE short_urls');
    expect(ddl).toContain('CREATE UNIQUE INDEX uniq_idempotency');

    const nosqlJson = generateNoSqlSchemaJson(DEFAULT_SCHEMA_TEMPLATES);
    expect(nosqlJson).toContain('"partitionKey": "short_code"');
  });
});

describe('layout, rubric, auto-fix, and exporters', () => {
  it('layouts graphs, scores rubrics, suggests fixes, and exports all formats', () => {
    const preset = CHALLENGE_PRESETS[0];
    if (!preset) return;
    const diagram: DiagramState = {
      ...createEmptyDiagram(),
      title: preset.title,
      nodes: preset.starterNodes,
      edges: preset.starterEdges,
      requirements: {
        ...preset.requirements,
        requireAsyncWrite: true,
        requireCdnForRead: true,
        maxMonthlyCostUsd: 500,
      },
      killedNodeIds: ['n-db'],
    };

    const laidOut = autoLayoutDiagram(diagram, 'LR');
    expect(laidOut).toHaveLength(diagram.nodes.length);

    const sim = runSimulation(diagram);
    expect(sim.ok).toBe(true);
    if (!sim.ok) return;

    expect(sim.value.estimatedP50LatencyMs).toBeLessThanOrEqual(sim.value.estimatedP95LatencyMs);
    expect(sim.value.estimatedP99LatencyMs).toBeGreaterThanOrEqual(sim.value.estimatedP95LatencyMs);
    expect(sim.value.checks.some((c) => c.category === 'chaos')).toBe(true);
    expect(sim.value.checks.some((c) => c.category === 'cost')).toBe(true);

    const rubric = generateRubricScorecard(diagram, sim.value);
    expect(rubric).toHaveLength(5);

    const fixes = generateAutoFixes(diagram, sim.value);
    expect(fixes.some((f) => f.actionType === 'add_queue')).toBe(true);
    expect(fixes.some((f) => f.actionType === 'add_cdn')).toBe(true);

    expect(exportMermaid(diagram)).toContain('flowchart LR');
    expect(exportPlantUml(diagram)).toContain('@startuml');
    expect(exportMarkdownRfc(diagram, sim.value, DEFAULT_SCHEMA_TEMPLATES)).toContain('CREATE TABLE');
    expect(exportAiReviewPrompt(diagram, sim.value, [])).toContain('Staff Engineer');
    expect(exportDiagramSvg(diagram)).toContain('<svg');
  });
});

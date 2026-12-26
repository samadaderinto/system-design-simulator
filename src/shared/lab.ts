import type { DiagramState, SimulationReport } from './types';
export interface Version {
  name: string;
  diagram: DiagramState;
  saved: number;
  level?: number;
}
export interface Hop {
  node: string;
  action: string;
  ms: number;
  detail: string;
}
export interface Journey {
  hops: Hop[];
  cache: string[];
  status: number;
  elapsed: number;
}
export type Incident = 'Flash crowd' | 'Retry storm' | 'Cache stampede' | 'Cascading outage';
export interface Frame {
  second: number;
  phase: string;
  cpu: number;
  memory: number;
  throughput: number;
  errors: number;
  queue: number;
  latency: number;
  replicas: number;
  report: SimulationReport;
  counts: Record<string, number>;
  changes: string[];
}
export type Clock = { kind: 'paused' | 'playing'; index: number };
export type Tick = 'toggle' | 'next' | number;

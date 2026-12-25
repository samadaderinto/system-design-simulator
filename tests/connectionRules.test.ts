import { describe, expect, it } from 'vitest';
import { createNode } from '../src/shared/catalog';
import {
  evaluateConnection,
  pickDefaultProtocol,
  validateGraphConnectionRules,
} from '../src/shared/connectionRules';

describe('connectionRules', () => {
  it('flags unrealistic direct connections', () => {
    expect(evaluateConnection('client', 'database_sql').level).toBe('invalid');
    expect(evaluateConnection('client', 'zookeeper').level).toBe('invalid');
    expect(evaluateConnection('load_balancer', 'database_sql').level).toBe('invalid');
    expect(evaluateConnection('load_balancer', 'cache').level).toBe('invalid');
    expect(evaluateConnection('connection_pooler', 'database_nosql').level).toBe('invalid');
    expect(evaluateConnection('dns', 'database_sql').level).toBe('invalid');
    expect(evaluateConnection('database_sql', 'client').level).toBe('invalid');
    expect(evaluateConnection('forward_proxy', 'database_sql').level).toBe('invalid');
    expect(evaluateConnection('reverse_proxy', 'database_sql').level).toBe('invalid');
  });

  it('accepts realistic production connections and picks sensible protocols', () => {
    expect(evaluateConnection('client', 'load_balancer').level).toBe('valid');
    expect(evaluateConnection('load_balancer', 'service').level).toBe('valid');
    expect(evaluateConnection('service', 'cache').level).toBe('valid');
    expect(evaluateConnection('service', 'connection_pooler').level).toBe('valid');
    expect(evaluateConnection('connection_pooler', 'database_sql').level).toBe('valid');
    expect(evaluateConnection('service_discovery', 'service').level).toBe('valid');
    expect(evaluateConnection('zookeeper', 'message_queue').level).toBe('valid');

    expect(pickDefaultProtocol('service', 'message_queue')).toBe('Async Queue');
    expect(pickDefaultProtocol('service', 'database_sql')).toBe('TCP');
    expect(pickDefaultProtocol('service_mesh', 'service')).toBe('gRPC');
  });

  it('warns when service discovery, zookeeper, or pooler have nothing valid wired', () => {
    const nodes = [
      createNode('sd', 'service_discovery', 0, 0),
      createNode('zk', 'zookeeper', 200, 0),
      createNode('pool', 'connection_pooler', 400, 0),
    ];
    const issues = validateGraphConnectionRules(nodes, []);
    expect(issues.some((i) => i.nodeIds.includes('sd'))).toBe(true);
    expect(issues.some((i) => i.nodeIds.includes('zk'))).toBe(true);
    expect(issues.some((i) => i.nodeIds.includes('pool'))).toBe(true);
  });
});

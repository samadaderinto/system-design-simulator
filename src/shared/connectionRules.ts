import type {
  ArchitectureNode,
  ComponentKind,
  ConnectionEdge,
  EdgeProtocol,
} from './types';

export interface ConnectionVerdict {
  readonly level: 'valid' | 'warn' | 'invalid';
  readonly defaultProtocol: EdgeProtocol;
  readonly reason: string | null;
  readonly suggestion: string | null;
}

const DATA_STORES: ReadonlySet<ComponentKind> = new Set([
  'database_sql',
  'database_nosql',
  'cache',
  'search_index',
  'object_storage',
]);

const CONTROL_PLANE: ReadonlySet<ComponentKind> = new Set([
  'zookeeper',
  'service_discovery',
  'k8s_control_plane',
  'secrets_kms',
]);

const DISCOVERABLE_TARGETS: ReadonlySet<ComponentKind> = new Set([
  'service',
  'api_gateway',
  'worker',
  'database_sql',
  'database_nosql',
  'cache',
  'message_queue',
  'search_index',
  'id_generator',
  'scheduler',
]);

const COORDINATABLE_TARGETS: ReadonlySet<ComponentKind> = new Set([
  'service',
  'worker',
  'message_queue',
  'database_sql',
  'database_nosql',
  'scheduler',
  'k8s_control_plane',
  'service_discovery',
  'id_generator',
]);

export function pickDefaultProtocol(
  source: ComponentKind,
  target: ComponentKind,
): EdgeProtocol {
  if (target === 'message_queue' || source === 'message_queue') {
    return 'Async Queue';
  }
  if (source === 'database_sql' && target === 'cache') {
    return 'CDC (Debezium)';
  }
  if (
    target === 'database_sql' ||
    target === 'database_nosql' ||
    target === 'cache' ||
    target === 'connection_pooler'
  ) {
    return 'TCP';
  }
  if (source === 'service_mesh' || target === 'service_mesh') {
    return 'gRPC';
  }
  return 'HTTPS';
}

export function evaluateConnection(
  source: ComponentKind,
  target: ComponentKind,
): ConnectionVerdict {
  const defaultProtocol = pickDefaultProtocol(source, target);

  // 1. Client should never hit databases, caches, queues, poolers, or internal control plane directly
  if (source === 'client') {
    if (DATA_STORES.has(target) && target !== 'object_storage') {
      return {
        level: 'invalid',
        defaultProtocol,
        reason: 'Clients should not connect directly to internal databases, caches, or search indexes.',
        suggestion: 'Place a Load Balancer, API Gateway, and App Service between Client and data stores.',
      };
    }
    if (target === 'message_queue' || target === 'worker' || target === 'connection_pooler') {
      return {
        level: 'invalid',
        defaultProtocol,
        reason: 'Clients should not connect directly to internal queues, workers, or DB poolers.',
        suggestion: 'Route requests through an API Gateway / App Service first.',
      };
    }
    if (CONTROL_PLANE.has(target) || target === 'service_mesh') {
      return {
        level: 'invalid',
        defaultProtocol,
        reason: 'Clients must never access internal coordination, discovery, secrets, or service mesh directly.',
        suggestion: 'Keep coordination and mesh components inside a private VPC behind your edge layer.',
      };
    }
    if (target === 'object_storage') {
      return {
        level: 'warn',
        defaultProtocol,
        reason: 'Direct Client → Object Storage is only safe with short-lived pre-signed URLs.',
        suggestion: 'Issue pre-signed URLs from an App Service or put a CDN in front for reads.',
      };
    }
  }

  // 2. Load Balancer / Ingress / Reverse Proxy should sit in front of compute/routing/gateway/mesh, not raw DBs/caches
  if (
    source === 'load_balancer' ||
    source === 'ingress_controller' ||
    source === 'reverse_proxy'
  ) {
    if (target === 'database_sql' || target === 'database_nosql' || target === 'cache') {
      return {
        level: 'invalid',
        defaultProtocol,
        reason: 'An L7 Load Balancer / Ingress / Reverse Proxy does not sit directly in front of databases or Redis caches.',
        suggestion: 'Route to App Service, API Gateway, or Service Mesh first, then connect services to data stores.',
      };
    }
    if (target === 'message_queue' || target === 'worker') {
      return {
        level: 'warn',
        defaultProtocol,
        reason: 'Load Balancers and Reverse Proxies rarely route user HTTP traffic straight to background queues or workers.',
        suggestion: 'Put an App Service or API Gateway in front to validate and publish messages.',
      };
    }
  }

  // 2b. Forward Proxy sits on the client/egress side — never directly in front of internal DBs
  if (source === 'forward_proxy' && (DATA_STORES.has(target) || target === 'message_queue')) {
    return {
      level: 'invalid',
      defaultProtocol,
      reason: 'A Forward Proxy routes outbound client traffic to edge/external services, not directly to internal databases or queues.',
      suggestion: 'Route Forward Proxy → DNS, CDN, Reverse Proxy, Load Balancer, or API Gateway.',
    };
  }

  // 3. Connection Pooler only belongs in front of SQL databases
  if (source === 'connection_pooler' && target !== 'database_sql') {
    return {
      level: 'invalid',
      defaultProtocol,
      reason: 'A SQL Connection Pooler (PgBouncer/ProxySQL) only fronts SQL databases.',
      suggestion: 'Connect Connection Pooler → SQL Database.',
    };
  }

  // 4. DNS / WAF only front edge or compute entry points
  if (source === 'dns' || source === 'waf_ddos') {
    if (DATA_STORES.has(target) || target === 'worker' || target === 'message_queue') {
      return {
        level: 'invalid',
        defaultProtocol,
        reason: `${source === 'dns' ? 'DNS' : 'WAF'} cannot front internal data stores, queues, or workers directly.`,
        suggestion: 'Point DNS / WAF to CDN, Load Balancer, Ingress Controller, or API Gateway.',
      };
    }
  }

  // 5. Async Worker shouldn't connect back to Client or DNS
  if (source === 'worker' && (target === 'client' || target === 'dns' || target === 'waf_ddos')) {
    return {
      level: 'invalid',
      defaultProtocol,
      reason: 'Background workers cannot initiate inbound edge connections to Clients, DNS, or WAF.',
      suggestion: 'Send outbound events via a Message Queue, Push/Notification service, or Object Storage.',
    };
  }

  // 6. Database shouldn't route straight into a Load Balancer or Client
  if (
    (source === 'database_sql' || source === 'database_nosql') &&
    (target === 'client' || target === 'dns' || target === 'load_balancer')
  ) {
    return {
      level: 'invalid',
      defaultProtocol,
      reason: 'Databases do not initiate traffic to Clients, DNS, or Load Balancers.',
      suggestion: 'Databases can replicate to Read Replicas, stream CDC to Message Queues, or invalidate Cache.',
    };
  }

  // 7. Service Discovery points to services/backends it registers & resolves
  if (source === 'service_discovery' && !DISCOVERABLE_TARGETS.has(target)) {
    return {
      level: 'warn',
      defaultProtocol,
      reason: 'Service Discovery normally tracks services, gateways, workers, or data nodes — not edge entry points.',
      suggestion: 'Connect Service Discovery to App Services, API Gateways, or backend clusters.',
    };
  }

  // 8. ZooKeeper / etcd normally coordinates compute, queues, schedulers, or clusters
  if (source === 'zookeeper' && !COORDINATABLE_TARGETS.has(target)) {
    return {
      level: 'warn',
      defaultProtocol,
      reason: 'ZooKeeper / etcd is typically wired to services, queues (Kafka), schedulers, or K8s control plane.',
      suggestion: 'Connect it to the services or distributed clusters it coordinates.',
    };
  }

  return {
    level: 'valid',
    defaultProtocol,
    reason: null,
    suggestion: null,
  };
}

export interface GraphRuleIssue {
  readonly severity: 'warn' | 'fail';
  readonly message: string;
  readonly nodeIds: readonly string[];
}

export function validateGraphConnectionRules(
  nodes: readonly ArchitectureNode[],
  edges: readonly ConnectionEdge[],
): readonly GraphRuleIssue[] {
  const issues: GraphRuleIssue[] = [];
  const nodeMap = new Map<string, ArchitectureNode>();
  const outgoing = new Map<string, ArchitectureNode[]>();
  const incoming = new Map<string, ArchitectureNode[]>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    outgoing.set(node.id, []);
    incoming.set(node.id, []);
  }

  for (const edge of edges) {
    const src = nodeMap.get(edge.sourceId);
    const tgt = nodeMap.get(edge.targetId);
    if (!src || !tgt) {
      continue;
    }
    outgoing.get(src.id)?.push(tgt);
    incoming.get(tgt.id)?.push(src);

    const verdict = evaluateConnection(src.kind, tgt.kind);
    if (verdict.level === 'invalid') {
      issues.push({
        severity: 'fail',
        message: `Unrealistic link: ${src.label} → ${tgt.label}. ${verdict.reason ?? ''}`,
        nodeIds: [src.id, tgt.id],
      });
    } else if (verdict.level === 'warn') {
      issues.push({
        severity: 'warn',
        message: `Caution: ${src.label} → ${tgt.label}. ${verdict.reason ?? ''}`,
        nodeIds: [src.id, tgt.id],
      });
    }
  }

  // Contextual real-world checks for coordination & pooler nodes
  for (const node of nodes) {
    const outTargets = outgoing.get(node.id) ?? [];
    const inSources = incoming.get(node.id) ?? [];
    const neighbors = [...outTargets, ...inSources];

    if (node.kind === 'service_discovery') {
      const hasDiscoverable = neighbors.some((n) => DISCOVERABLE_TARGETS.has(n.kind));
      if (!hasDiscoverable) {
        issues.push({
          severity: 'warn',
          message: `${node.label} has no services or backend instances connected to discover.`,
          nodeIds: [node.id],
        });
      }
    }

    if (node.kind === 'zookeeper') {
      const hasTarget = neighbors.some((n) => COORDINATABLE_TARGETS.has(n.kind));
      if (!hasTarget) {
        issues.push({
          severity: 'warn',
          message: `${node.label} has no services, queues, or clusters connected to coordinate.`,
          nodeIds: [node.id],
        });
      }
    }

    if (node.kind === 'connection_pooler') {
      const hasSql = outTargets.some((n) => n.kind === 'database_sql');
      if (!hasSql) {
        issues.push({
          severity: 'warn',
          message: `${node.label} should connect to a SQL Database.`,
          nodeIds: [node.id],
        });
      }
    }

    if (node.kind === 'service_mesh') {
      const hasService = neighbors.some(
        (n) => n.kind === 'service' || n.kind === 'worker' || n.kind === 'api_gateway',
      );
      if (!hasService) {
        issues.push({
          severity: 'warn',
          message: `${node.label} has no services connected to manage traffic/mTLS.`,
          nodeIds: [node.id],
        });
      }
    }
  }

  return issues;
}

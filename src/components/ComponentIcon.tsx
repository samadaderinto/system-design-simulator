import {
  Activity,
  Box,
  CalendarClock,
  Cog,
  Compass,
  Cpu,
  Database,
  FileText,
  Fingerprint,
  Flag,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  ListOrdered,
  Lock,
  Network,
  PlugZap,
  Repeat2,
  Route,
  Search,
  ServerCog,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Waypoints,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentKind } from '../shared/types';

export interface ComponentStyle {
  readonly icon: LucideIcon;
  readonly badgeBg: string;
  readonly iconColor: string;
}

export const COMPONENT_STYLES: Readonly<Record<ComponentKind, ComponentStyle>> = {
  client: {
    icon: Users,
    badgeBg: 'bg-sky-100 dark:bg-sky-950/70',
    iconColor: 'text-sky-700 dark:text-sky-300',
  },
  dns: {
    icon: Globe,
    badgeBg: 'bg-indigo-100 dark:bg-indigo-950/70',
    iconColor: 'text-indigo-700 dark:text-indigo-300',
  },
  cdn: {
    icon: Network,
    badgeBg: 'bg-cyan-100 dark:bg-cyan-950/70',
    iconColor: 'text-cyan-700 dark:text-cyan-300',
  },
  load_balancer: {
    icon: Route,
    badgeBg: 'bg-violet-100 dark:bg-violet-950/70',
    iconColor: 'text-violet-700 dark:text-violet-300',
  },
  api_gateway: {
    icon: Layers,
    badgeBg: 'bg-purple-100 dark:bg-purple-950/70',
    iconColor: 'text-purple-700 dark:text-purple-300',
  },
  rate_limiter: {
    icon: ShieldAlert,
    badgeBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-amber-700 dark:text-amber-300',
  },
  service: {
    icon: Cpu,
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    iconColor: 'text-emerald-700 dark:text-emerald-300',
  },
  cache: {
    icon: Zap,
    badgeBg: 'bg-rose-100 dark:bg-rose-950/70',
    iconColor: 'text-rose-700 dark:text-rose-300',
  },
  database_sql: {
    icon: Database,
    badgeBg: 'bg-blue-100 dark:bg-blue-950/70',
    iconColor: 'text-blue-700 dark:text-blue-300',
  },
  database_nosql: {
    icon: Box,
    badgeBg: 'bg-teal-100 dark:bg-teal-950/70',
    iconColor: 'text-teal-700 dark:text-teal-300',
  },
  message_queue: {
    icon: ListOrdered,
    badgeBg: 'bg-orange-100 dark:bg-orange-950/70',
    iconColor: 'text-orange-700 dark:text-orange-300',
  },
  worker: {
    icon: Cog,
    badgeBg: 'bg-lime-100 dark:bg-lime-950/70',
    iconColor: 'text-lime-700 dark:text-lime-300',
  },
  object_storage: {
    icon: HardDrive,
    badgeBg: 'bg-slate-200 dark:bg-slate-800',
    iconColor: 'text-slate-700 dark:text-slate-300',
  },
  search_index: {
    icon: Search,
    badgeBg: 'bg-fuchsia-100 dark:bg-fuchsia-950/70',
    iconColor: 'text-fuchsia-700 dark:text-fuchsia-300',
  },
  zookeeper: {
    icon: Lock,
    badgeBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-amber-700 dark:text-amber-300',
  },
  service_discovery: {
    icon: Compass,
    badgeBg: 'bg-cyan-100 dark:bg-cyan-950/70',
    iconColor: 'text-cyan-700 dark:text-cyan-300',
  },
  service_mesh: {
    icon: Share2,
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    iconColor: 'text-emerald-700 dark:text-emerald-300',
  },
  ingress_controller: {
    icon: Waypoints,
    badgeBg: 'bg-indigo-100 dark:bg-indigo-950/70',
    iconColor: 'text-indigo-700 dark:text-indigo-300',
  },
  waf_ddos: {
    icon: ShieldCheck,
    badgeBg: 'bg-rose-100 dark:bg-rose-950/70',
    iconColor: 'text-rose-700 dark:text-rose-300',
  },
  identity_provider: {
    icon: UserCheck,
    badgeBg: 'bg-blue-100 dark:bg-blue-950/70',
    iconColor: 'text-blue-700 dark:text-blue-300',
  },
  secrets_kms: {
    icon: KeyRound,
    badgeBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-amber-700 dark:text-amber-300',
  },
  config_flags: {
    icon: Flag,
    badgeBg: 'bg-purple-100 dark:bg-purple-950/70',
    iconColor: 'text-purple-700 dark:text-purple-300',
  },
  k8s_control_plane: {
    icon: ServerCog,
    badgeBg: 'bg-sky-100 dark:bg-sky-950/70',
    iconColor: 'text-sky-700 dark:text-sky-300',
  },
  connection_pooler: {
    icon: PlugZap,
    badgeBg: 'bg-teal-100 dark:bg-teal-950/70',
    iconColor: 'text-teal-700 dark:text-teal-300',
  },
  scheduler: {
    icon: CalendarClock,
    badgeBg: 'bg-orange-100 dark:bg-orange-950/70',
    iconColor: 'text-orange-700 dark:text-orange-300',
  },
  id_generator: {
    icon: Fingerprint,
    badgeBg: 'bg-violet-100 dark:bg-violet-950/70',
    iconColor: 'text-violet-700 dark:text-violet-300',
  },
  metrics_tsdb: {
    icon: Activity,
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    iconColor: 'text-emerald-700 dark:text-emerald-300',
  },
  tracing: {
    icon: Route,
    badgeBg: 'bg-cyan-100 dark:bg-cyan-950/70',
    iconColor: 'text-cyan-700 dark:text-cyan-300',
  },
  log_aggregator: {
    icon: FileText,
    badgeBg: 'bg-slate-200 dark:bg-slate-800',
    iconColor: 'text-slate-700 dark:text-slate-300',
  },
  cdc_connector: {
    icon: Repeat2,
    badgeBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-amber-700 dark:text-amber-300',
  },
  stream_processor: {
    icon: Workflow,
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/70',
    iconColor: 'text-emerald-700 dark:text-emerald-300',
  },
  batch_processor: {
    icon: Sparkles,
    badgeBg: 'bg-orange-100 dark:bg-orange-950/70',
    iconColor: 'text-orange-700 dark:text-orange-300',
  },
  data_warehouse: {
    icon: Layers,
    badgeBg: 'bg-sky-100 dark:bg-sky-950/70',
    iconColor: 'text-sky-700 dark:text-sky-300',
  },
  block_storage: {
    icon: HardDrive,
    badgeBg: 'bg-zinc-200 dark:bg-zinc-800',
    iconColor: 'text-zinc-700 dark:text-zinc-300',
  },
  forward_proxy: {
    icon: Waypoints,
    badgeBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-amber-700 dark:text-amber-300',
  },
  reverse_proxy: {
    icon: Repeat2,
    badgeBg: 'bg-indigo-100 dark:bg-indigo-950/70',
    iconColor: 'text-indigo-700 dark:text-indigo-300',
  },
};

interface ComponentIconProps {
  readonly kind: ComponentKind;
  readonly className?: string;
}

export function ComponentIcon({ kind, className = 'h-4 w-4' }: ComponentIconProps) {
  const style = COMPONENT_STYLES[kind];
  const Icon = style.icon;
  return <Icon className={`${className} ${style.iconColor}`} />;
}

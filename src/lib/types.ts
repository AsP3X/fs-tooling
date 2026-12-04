// Human: Shared domain types for the content script. Keep page settings backward-compatible with sth-settings-v2.
// Agent: READS by every module; WRITES none. Do not rename persisted field names.

export type ModuleId = 'tickets' | 'journeys';
export type ModuleSetting = 'auto' | ModuleId;
export type MatchMode = 'and' | 'or';
export type SortDir = 'asc' | 'desc';
export type SortKey = 'default' | 'start' | 'created' | 'status' | 'initiator' | 'progress';

export interface Preset {
  id: string;
  name: string;
  days: number;
  statuses: string[];
  matchMode: MatchMode;
  maxProgress?: number | null;
  startWithin?: number | null;
  startDates?: string[];
  startFrom?: string | null;
  startTo?: string | null;
}

/** Extensible bag of highlight dimensions. Unknown keys are ignored until a criterion is registered. */
export interface FilterCriteria {
  idleDays?: number | null;
  idleDaysMax?: number | null;
  createdDays?: number | null;
  createdDaysMax?: number | null;
  statuses?: string[];
  excludeStatuses?: string[];
  startDates?: string[];
  maxProgress?: number | null;
  minProgress?: number | null;
  startWithin?: number | null;
  startPassed?: boolean | null;
  kinds?: string[];
  initiators?: string[];
  subjectIncludes?: string[];
  /** Unicode regex (`iu`) tested against the status cell. Empty = off. */
  statusPattern?: string | null;
  /** Unicode regex (`iu`) tested against subject and label. Empty = off. */
  subjectPattern?: string | null;
  /** Unicode regex (`iu`) tested against the Priority cell (and API label fallback). Empty = off. */
  priorityPattern?: string | null;
  /** Unicode regex (`iu`) tested against the Agent cell. Empty = off. */
  unassignedPattern?: string | null;
  /** Unicode regex (`iu`) tested against the SLA / Escalated cell. Empty = off. */
  escalatedPattern?: string | null;
  /** Unicode regex (`iu`) tested against the Due date cell. Empty = off. */
  duePattern?: string | null;
  dueWithin?: number | null;
  escalated?: boolean | null;
  priorities?: number[];
  unassigned?: boolean | null;
  [key: string]: unknown;
}

export interface FilterRule {
  id: string;
  name: string;
  builtin: boolean;
  enabled: boolean;
  color: string;
  matchMode: MatchMode;
  /** When true, paint rows that fail the rule instead of those that match. */
  invert: boolean;
  criteria: FilterCriteria;
  /** Builtin id this custom rule was forked from. Restore puts the default back. */
  sourceId?: string | null;
}

export interface PageSettings {
  days: number;
  color: string;
  enabled: boolean;
  statuses: string[];
  statusOpen: boolean;
  matchMode: MatchMode;
  presets: Preset[];
  activePreset: string | null;
  maxProgress: number | null;
  startWithin: number | null;
  startDates: string[];
  /** Inclusive YYYY-MM-DD overlay range. Null = unbound. Not used by itemMatches. */
  startFrom: string | null;
  startTo: string | null;
  startOpen: boolean;
  sortKey: SortKey;
  sortDir: SortDir;
  /** Ordered highlight rules. First enabled match paints the row. */
  filters: FilterRule[];
}

export interface Settings {
  module: ModuleSetting;
  collapsed: boolean;
  /** Top-left of the expanded panel. */
  x: number | null;
  y: number | null;
  /**
   * Gap from the expanded panel's bottom edge to the window bottom, saved when it is docked in the lower half.
   * Null when docked to the top. Wins over y, because the panel's height differs between list and ticket views.
   */
  yBottom: number | null;
  /** Top-left of the collapsed FAB. Independent of x/y so collapse returns to the last FAB dock. */
  fabX: number | null;
  fabY: number | null;
  uiOpen: Record<string, boolean>;
  tickets: PageSettings;
  journeys: PageSettings;
}

export interface Progress {
  done: number | null;
  total: number | null;
  pct: number | null;
}

export interface RowItem {
  row: HTMLTableRowElement;
  cell: Element | null;
  href: string | null;
  status: string;
  idleDays: number | null;
  /** True when idleDays came from the status control ("since N days"), not Updated/Created. Not persisted. */
  idleFromStatus?: boolean;
  created: Date | null;
  updated: Date | null;
  start: Date | null;
  startIn: number | null;
  kind: string;
  progress: Progress;
  startKey: string | null;
  updatedKey: string | null;
  initiator: string;
  ord: number;
  label: string;
  recordId: number | null;
  fromApi: boolean;
  subject: string;
  createdDays: number | null;
  dueIn: number | null;
  priority: number | null;
  unassigned: boolean | null;
  escalated: boolean | null;
  /** Scraped Priority cell text (labels, titles). Null when the column is missing. */
  priorityText?: string | null;
  /** Scraped Agent cell text. Null when the column is missing. */
  agentText?: string | null;
  /** Scraped SLA / Escalated cell text. Null when the column is missing. */
  escalatedText?: string | null;
  /** Scraped Due date cell text. Null when the column is missing. */
  dueText?: string | null;
}

export interface Matchable {
  status: string;
  idleDays: number | null;
  startKey: string | null;
  updatedKey?: string | null;
  startIn: number | null;
  progress: { pct: number | null };
  kind?: string;
  initiator?: string;
  subject?: string;
  label?: string;
  createdDays?: number | null;
  dueIn?: number | null;
  priority?: number | null;
  unassigned?: boolean | null;
  escalated?: boolean | null;
  priorityText?: string | null;
  agentText?: string | null;
  escalatedText?: string | null;
  dueText?: string | null;
}

export interface Sortable {
  ord: number;
  start: Date | null;
  created: Date | null;
  status: string;
  initiator: string;
  progress: { pct: number | null };
}

export interface Snapshot {
  t: number;
  module: ModuleId;
  n: number;
  idleAvg: number | null;
  progAvg: number | null;
  awaiting: number;
  processing: number;
}

export interface ListStats {
  tickets: number;
  marked: number;
  extraMarked: number;
  fromApi: boolean;
}

export interface Reportable {
  status: string;
  idleDays: number | null;
  startKey: string | null;
  updatedKey?: string | null;
  startIn: number | null;
  progress: { pct: number | null };
  kind: string;
  href?: string | null;
  label?: string;
  initiator?: string;
  subject?: string;
  createdDays?: number | null;
  dueIn?: number | null;
  priority?: number | null;
  unassigned?: boolean | null;
  escalated?: boolean | null;
  priorityText?: string | null;
  agentText?: string | null;
  escalatedText?: string | null;
  dueText?: string | null;
}

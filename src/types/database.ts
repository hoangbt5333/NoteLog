export interface TabRecord {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  position: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface EntryRecord {
  id: string;
  user_id: string;
  tab_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  edited_at: string | null;
  deleted_at: string | null;
}

export type OutboxTable = 'tabs' | 'entries';
export type OutboxOp = 'upsert' | 'delete';

export interface OutboxItem {
  id?: number;
  table: OutboxTable;
  row_id: string;
  op: OutboxOp;
  payload: TabRecord | EntryRecord;
  updated_at: string;
  created_at: string;
  attempts: number;
  last_error?: string;
}

export interface SearchResult {
  id: string;
  tab_id: string;
  tab_name: string;
  tab_color: string | null;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  rank: number;
  snippet: string;
  source: 'local' | 'server';
}

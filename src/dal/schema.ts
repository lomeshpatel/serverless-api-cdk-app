import type { Generated, Insertable } from 'kysely';

export interface AuditLogTable {
  id: Generated<bigint>;
  timestamp: Date;
  actor: string;
  entity_type: string;
  event_type: string;
  old_data: string | null;
  new_data: string | null;
}

export interface Database {
  audit_log: AuditLogTable;
}

export type SaveAuditLogDto = Insertable<AuditLogTable>;

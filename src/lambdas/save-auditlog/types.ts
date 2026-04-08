export interface AuditLogEventDetail {
  timestamp: string;
  actor: string;
  entity_type: string;
  event_type: string;
  old_data?: string | null;
  new_data?: string | null;
}

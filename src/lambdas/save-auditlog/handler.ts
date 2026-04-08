import type { EventBridgeEvent } from 'aws-lambda';
import { AuditLogRepository } from '../../dal/audit-log-repository.js';
import { createDb } from '../../dal/db.js';
import type { AuditLogEventDetail } from './types.js';

// Created once per Lambda container for warm-start reuse
const db = createDb();
const repository = new AuditLogRepository(db);

export function createHandler(repo: AuditLogRepository) {
  return async (event: EventBridgeEvent<string, AuditLogEventDetail>): Promise<void> => {
    const { detail } = event;

    const timestamp = new Date(detail.timestamp);
    if (isNaN(timestamp.getTime())) {
      throw new Error(`Invalid timestamp in event detail: "${detail.timestamp}"`);
    }

    await repo.save({
      timestamp,
      actor: detail.actor,
      entity_type: detail.entity_type,
      event_type: detail.event_type,
      old_data: detail.old_data ?? null,
      new_data: detail.new_data ?? null,
    });
  };
}

export const handler = createHandler(repository);

import type { Kysely } from 'kysely';
import type { Database, SaveAuditLogDto } from './schema.js';

const SCHEMA = process.env.DB_SCHEMA ?? 'zk2282';

export class AuditLogRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async save(dto: SaveAuditLogDto): Promise<void> {
    await this.db.withSchema(SCHEMA).insertInto('audit_log').values(dto).execute();
  }
}

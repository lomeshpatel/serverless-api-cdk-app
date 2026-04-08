import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Kysely } from 'kysely';
import { AuditLogRepository } from './audit-log-repository.js';
import type { Database, SaveAuditLogDto } from './schema.js';

function makeMockDb() {
  const mockExecute = vi.fn().mockResolvedValue([]);
  const mockValues = vi.fn().mockReturnValue({ execute: mockExecute });
  const mockInsertInto = vi.fn().mockReturnValue({ values: mockValues });
  const mockWithSchema = vi.fn().mockReturnValue({ insertInto: mockInsertInto });

  const db = { withSchema: mockWithSchema } as unknown as Kysely<Database>;

  return { db, mockWithSchema, mockInsertInto, mockValues, mockExecute };
}

const baseDto: SaveAuditLogDto = {
  timestamp: new Date('2024-01-15T10:30:00.000Z'),
  actor: 'user@example.com',
  entity_type: 'Order',
  event_type: 'CREATED',
  old_data: null,
  new_data: '{"id":1}',
};

describe('AuditLogRepository', () => {
  let mocks: ReturnType<typeof makeMockDb>;
  let repository: AuditLogRepository;

  beforeEach(() => {
    mocks = makeMockDb();
    repository = new AuditLogRepository(mocks.db);
  });

  describe('save', () => {
    it('inserts record into the zk2282 schema', async () => {
      await repository.save(baseDto);

      expect(mocks.mockWithSchema).toHaveBeenCalledWith('zk2282');
      expect(mocks.mockInsertInto).toHaveBeenCalledWith('audit_log');
    });

    it('passes the full DTO as insert values', async () => {
      await repository.save(baseDto);

      expect(mocks.mockValues).toHaveBeenCalledWith(baseDto);
      expect(mocks.mockExecute).toHaveBeenCalledOnce();
    });

    it('saves record with null optional fields', async () => {
      const dto: SaveAuditLogDto = {
        timestamp: new Date(),
        actor: 'system',
        entity_type: 'Invoice',
        event_type: 'DELETED',
        old_data: null,
        new_data: null,
      };

      await repository.save(dto);

      expect(mocks.mockValues).toHaveBeenCalledWith(dto);
    });

    it('propagates database errors', async () => {
      const dbError = new Error('Unique constraint violation');
      mocks.mockExecute.mockRejectedValue(dbError);

      await expect(repository.save(baseDto)).rejects.toThrow('Unique constraint violation');
    });
  });
});

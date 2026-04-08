import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EventBridgeEvent } from 'aws-lambda';
import type { AuditLogEventDetail } from './types.js';
import type { AuditLogRepository } from '../../dal/audit-log-repository.js';

// Prevent module-level createDb() from running during import
vi.mock('../../dal/db.js', () => ({ createDb: vi.fn().mockReturnValue({}) }));

// Import after mocks are registered
const { createHandler } = await import('./handler.js');

const mockSave = vi.fn<AuditLogRepository['save']>();

const mockRepository = {
  save: mockSave,
} as unknown as AuditLogRepository;

function makeEvent(detail: AuditLogEventDetail): EventBridgeEvent<string, AuditLogEventDetail> {
  return {
    version: '0',
    id: 'test-id',
    source: 'test.source',
    account: '123456789012',
    time: '2024-01-01T00:00:00Z',
    region: 'us-east-1',
    resources: [],
    'detail-type': 'AuditLogCreated',
    detail,
  };
}

describe('save-auditlog handler', () => {
  beforeEach(() => {
    mockSave.mockReset();
    mockSave.mockResolvedValue(undefined);
  });

  it('saves audit log with all fields from EventBridge event', async () => {
    const handler = createHandler(mockRepository);
    const detail: AuditLogEventDetail = {
      timestamp: '2024-01-15T10:30:00.000Z',
      actor: 'user@example.com',
      entity_type: 'Order',
      event_type: 'CREATED',
      old_data: null,
      new_data: '{"id":1,"status":"pending"}',
    };

    await handler(makeEvent(detail));

    expect(mockSave).toHaveBeenCalledOnce();
    expect(mockSave).toHaveBeenCalledWith({
      timestamp: new Date('2024-01-15T10:30:00.000Z'),
      actor: 'user@example.com',
      entity_type: 'Order',
      event_type: 'CREATED',
      old_data: null,
      new_data: '{"id":1,"status":"pending"}',
    });
  });

  it('converts timestamp string to Date object', async () => {
    const handler = createHandler(mockRepository);
    const timestamp = '2024-06-20T14:45:00.000Z';

    await handler(
      makeEvent({
        timestamp,
        actor: 'system',
        entity_type: 'Payment',
        event_type: 'UPDATED',
      }),
    );

    const saved = mockSave.mock.calls[0][0];
    expect(saved.timestamp).toBeInstanceOf(Date);
    expect(saved.timestamp.toISOString()).toBe(timestamp);
  });

  it('maps undefined optional fields to null', async () => {
    const handler = createHandler(mockRepository);

    await handler(
      makeEvent({
        timestamp: '2024-01-01T00:00:00.000Z',
        actor: 'system',
        entity_type: 'Invoice',
        event_type: 'DELETED',
      }),
    );

    const saved = mockSave.mock.calls[0][0];
    expect(saved.old_data).toBeNull();
    expect(saved.new_data).toBeNull();
  });

  it('passes through non-null optional fields', async () => {
    const handler = createHandler(mockRepository);

    await handler(
      makeEvent({
        timestamp: '2024-01-01T00:00:00.000Z',
        actor: 'admin',
        entity_type: 'User',
        event_type: 'UPDATED',
        old_data: '{"name":"old"}',
        new_data: '{"name":"new"}',
      }),
    );

    const saved = mockSave.mock.calls[0][0];
    expect(saved.old_data).toBe('{"name":"old"}');
    expect(saved.new_data).toBe('{"name":"new"}');
  });

  it('throws and does not save when timestamp is invalid', async () => {
    const handler = createHandler(mockRepository);

    await expect(
      handler(
        makeEvent({
          timestamp: 'not-a-valid-date',
          actor: 'user',
          entity_type: 'Order',
          event_type: 'CREATED',
        }),
      ),
    ).rejects.toThrow('Invalid timestamp in event detail: "not-a-valid-date"');

    expect(mockSave).not.toHaveBeenCalled();
  });

  it('propagates errors from the repository', async () => {
    const handler = createHandler(mockRepository);
    const dbError = new Error('Connection refused');
    mockSave.mockRejectedValue(dbError);

    await expect(
      handler(
        makeEvent({
          timestamp: '2024-01-01T00:00:00.000Z',
          actor: 'user',
          entity_type: 'Order',
          event_type: 'CREATED',
        }),
      ),
    ).rejects.toThrow('Connection refused');
  });
});

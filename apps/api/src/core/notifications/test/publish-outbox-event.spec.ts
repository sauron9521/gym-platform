import { randomUUID } from 'node:crypto';
import type { Prisma } from '#prisma/client';
import { publishOutboxEvent, type OutboxEventInput } from '../public-api.js';
import { outboxEventKey, outboxEventSchema } from '../domain/outbox-event.policy.js';

function input(): Extract<OutboxEventInput, { type: 'account.security.changed' }> {
  const userId = randomUUID();
  return {
    type: 'account.security.changed',
    schemaVersion: 1,
    occurredAt: new Date(),
    actorUserId: userId,
    payload: {
      aggregate: { kind: 'MfaLifecycleAudit', id: randomUUID() },
      context: { userId, action: 'FIRST_TOTP_CONFIRMED' },
    },
  };
}

describe('publishOutboxEvent', () => {
  it.each([
    (e: Extract<OutboxEventInput, { type: 'account.security.changed' }>) => ({
      ...e,
      schemaVersion: 2,
    }),
    (e: Extract<OutboxEventInput, { type: 'account.security.changed' }>) => ({
      ...e,
      type: 'unknown',
    }),
    (e: Extract<OutboxEventInput, { type: 'account.security.changed' }>) => ({
      ...e,
      actorUserId: randomUUID(),
    }),
    (e: Extract<OutboxEventInput, { type: 'account.security.changed' }>) => ({
      ...e,
      occurredAt: new Date(NaN),
    }),
    (e: Extract<OutboxEventInput, { type: 'account.security.changed' }>) => ({
      ...e,
      payload: { ...e.payload, secret: 'private-proof' },
    }),
    (e: Extract<OutboxEventInput, { type: 'account.security.changed' }>) => ({
      ...e,
      payload: {
        ...e.payload,
        context: { ...e.payload.context, action: 'ADMIN_TOTP_CHALLENGE_VERIFIED' },
      },
    }),
  ])('rejects invalid or excessive payload before persistence', async (mutate) => {
    const createMany = vi.fn();
    const tx = { outboxEvent: { createMany } } as unknown as Prisma.TransactionClient;
    await expect(publishOutboxEvent(tx, mutate(input()) as OutboxEventInput)).rejects.toThrow(
      'Invalid outbox event',
    );
    expect(createMany).not.toHaveBeenCalled();
  });
});

describe('retained version-one outbox identities', () => {
  const id = 'a382ec23-2681-4d5f-9697-c71e21636ed6';
  const families = [
    [
      'TrainerAthlete',
      'trainer-relationship',
      [
        'trainer.invitation.created',
        'trainer.invitation.accepted',
        'trainer.invitation.declined',
        'trainer.invitation.cancelled',
        'trainer.relationship.terminated',
      ],
    ],
    [
      'TrainingProgramAssignment',
      'program-assignment',
      [
        'program.assigned',
        'program.assignment.cancelled',
        'program.assignment.terminated',
        'program.assignment.completed',
      ],
    ],
    [
      'TrainerApplication',
      'trainer-application',
      [
        'trainer.application.reviewed',
        'trainer.application.revoked',
        'admin.trainer.review.required',
      ],
    ],
  ] as const;

  it('preserves legacy aggregate kinds and deduplication keys for all current families', () => {
    const account = input();
    account.payload.aggregate.id = id;
    expect(outboxEventKey(outboxEventSchema.parse(account))).toBe('mfa-lifecycle:' + id + ':v1');
    for (const [kind, prefix, types] of families) {
      for (const type of types) {
        const event = {
          type,
          schemaVersion: 1,
          occurredAt: new Date('2026-01-01T00:00:00Z'),
          actorUserId: id,
          payload: { aggregate: { kind, id } },
        };
        expect(outboxEventKey(outboxEventSchema.parse(event))).toBe(
          prefix + ':' + id + ':' + type + ':v1',
        );
        expect(outboxEventSchema.safeParse({ ...event, schemaVersion: 2 }).success).toBe(false);
      }
    }
  });
});

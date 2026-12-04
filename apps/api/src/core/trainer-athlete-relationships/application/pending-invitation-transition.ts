export type AcceptInvitationCommand = {
  relationshipId: string;
  actorId: string;
  respondedAt: Date;
};

export type ClosePendingInvitationCommand = {
  relationshipId: string;
  actorId: string;
} & (
  | { status: 'DECLINED'; respondedAt: Date }
  | { status: 'CANCELLED'; endedAt: Date; endReason: string | null }
);

export class PendingInvitationConflict extends Error {
  constructor() {
    super('Relationship state has changed. Reload and try again.');
    this.name = 'PendingInvitationConflict';
  }
}

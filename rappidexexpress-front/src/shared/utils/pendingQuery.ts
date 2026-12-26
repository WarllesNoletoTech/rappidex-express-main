export type PendingQuery = { requestId: number; scope: string };

export function isDuplicateScheduledQuery(
  pending: PendingQuery | null,
  scope: string,
): boolean {
  return pending?.scope === scope;
}

export function clearCompletedQuery(
  pending: PendingQuery | null,
  completedRequestId: number,
): PendingQuery | null {
  return pending?.requestId === completedRequestId ? null : pending;
}

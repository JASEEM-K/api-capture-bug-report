import type { CapturedRequest } from './types';

export const MAX_CAPTURED_REQUESTS = 500;

export interface AppendResult {
  requests: CapturedRequest[];
  evictedCount: number;
}

/**
 * Appends a newly captured request while enforcing a session cap.
 * Evicts the oldest unselected requests first so selected entries are never dropped.
 */
export function appendWithCap(
  current: CapturedRequest[],
  incoming: CapturedRequest,
  selectedIds: ReadonlySet<string>,
  maxRequests: number = MAX_CAPTURED_REQUESTS,
): AppendResult {
  const next = [...current, incoming];
  if (next.length <= maxRequests) {
    return { requests: next, evictedCount: 0 };
  }

  let excess = current.length + 1 - maxRequests;
  let evictedCount = 0;
  const kept: CapturedRequest[] = [];

  for (const req of current) {
    if (excess > 0 && !selectedIds.has(req.id)) {
      excess -= 1;
      evictedCount += 1;
      continue;
    }
    kept.push(req);
  }

  kept.push(incoming);
  return { requests: kept, evictedCount };
}

import type { CapturedRequest } from '../types';

function shortUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return rawUrl;
  }
}

function statusBadgeClass(status: number): string {
  if (status >= 200 && status < 300) return 'badge badge-2xx';
  if (status >= 300 && status < 400) return 'badge badge-3xx';
  if (status >= 400 && status < 500) return 'badge badge-4xx';
  if (status >= 500 || status === 0) return 'badge badge-5xx';
  return 'badge';
}

interface RequestTableProps {
  requests: CapturedRequest[];
  capturing: boolean;
  activeId: string | null;
  selectedIds: ReadonlySet<string>;
  allVisibleSelected: boolean;
  onToggleSelectAll: () => void;
  onToggleSelect: (id: string) => void;
  onSelectActive: (id: string) => void;
}

export function RequestTable({
  requests,
  capturing,
  activeId,
  selectedIds,
  allVisibleSelected,
  onToggleSelectAll,
  onToggleSelect,
  onSelectActive,
}: RequestTableProps) {
  return (
    <div className="table-pane">
      <table className="req-table">
        <thead>
          <tr>
            <th className="col-check">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={onToggleSelectAll}
                aria-label="Select all visible requests"
              />
            </th>
            <th className="col-method">Method</th>
            <th className="col-status">Status</th>
            <th>URL</th>
            <th className="col-type">Type</th>
            <th className="col-time">Time</th>
          </tr>
        </thead>
        <tbody>
          {requests.length === 0 ? (
            <tr>
              <td colSpan={6} className="empty-cell">
                {capturing
                  ? 'Waiting for matching network requests...'
                  : 'Toggle Capture ON to record requests in this session.'}
              </td>
            </tr>
          ) : (
            requests.map((req) => {
              const isActive = req.id === activeId;
              const isSelected = selectedIds.has(req.id);
              return (
                <tr
                  key={req.id}
                  className={`${isActive ? 'row-active' : ''} ${isSelected ? 'row-selected' : ''}`}
                  onClick={() => onSelectActive(req.id)}
                >
                  <td className="col-check" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(req.id)}
                      aria-label={`Select ${req.method} ${req.url}`}
                    />
                  </td>
                  <td className="col-method mono">{req.method}</td>
                  <td className="col-status">
                    <span className={statusBadgeClass(req.status)}>
                      {req.status === 0 ? 'ERR' : req.status}
                    </span>
                  </td>
                  <td className="col-url mono" title={req.url}>
                    {req.note.trim() ? <span className="note-dot" title="Has note" /> : null}
                    {shortUrl(req.url)}
                  </td>
                  <td className="col-type muted">{req.resourceType}</td>
                  <td className="col-time muted">{req.durationMs} ms</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

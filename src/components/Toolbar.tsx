import type { PanelFilters } from '../types';

interface ToolbarProps {
  capturing: boolean;
  hasRequests: boolean;
  selectedCount: number;
  filters: PanelFilters;
  onToggleCapture: () => void;
  onClear: () => void;
  onFiltersChange: (filters: PanelFilters) => void;
  onToggleExport: () => void;
}

export function Toolbar({
  capturing,
  hasRequests,
  selectedCount,
  filters,
  onToggleCapture,
  onClear,
  onFiltersChange,
  onToggleExport,
}: ToolbarProps) {
  return (
    <header className="toolbar">
      <button
        type="button"
        className={capturing ? 'btn btn-recording' : 'btn btn-primary'}
        onClick={onToggleCapture}
      >
        {capturing ? 'Capture ON' : 'Capture OFF'}
      </button>

      <button type="button" className="btn" onClick={onClear} disabled={!hasRequests}>
        Clear
      </button>

      <input
        type="search"
        className="search-input"
        placeholder="Filter URL, method, status, note..."
        value={filters.search}
        onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
      />

      <label className="toggle">
        <input
          type="checkbox"
          checked={filters.fetchXhrOnly}
          onChange={(e) => onFiltersChange({ ...filters, fetchXhrOnly: e.target.checked })}
        />
        Fetch/XHR only
      </label>

      <label className="toggle">
        <input
          type="checkbox"
          checked={filters.hideOptions}
          onChange={(e) => onFiltersChange({ ...filters, hideOptions: e.target.checked })}
        />
        Hide OPTIONS
      </label>

      <label className="toggle">
        <input
          type="checkbox"
          checked={filters.errorsOnly}
          onChange={(e) => onFiltersChange({ ...filters, errorsOnly: e.target.checked })}
        />
        4xx/5xx only
      </label>

      <button
        type="button"
        className="btn btn-export"
        disabled={selectedCount === 0}
        onClick={onToggleExport}
      >
        Export HTML ({selectedCount})
      </button>
    </header>
  );
}

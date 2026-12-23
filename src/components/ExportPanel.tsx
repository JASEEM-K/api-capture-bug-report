interface ExportPanelProps {
  title: string;
  summary: string;
  redactSecrets: boolean;
  selectedCount: number;
  onTitleChange: (value: string) => void;
  onSummaryChange: (value: string) => void;
  onRedactChange: (value: boolean) => void;
  onCancel: () => void;
  onExport: () => void;
}

export function ExportPanel({
  title,
  summary,
  redactSecrets,
  selectedCount,
  onTitleChange,
  onSummaryChange,
  onRedactChange,
  onCancel,
  onExport,
}: ExportPanelProps) {
  return (
    <section className="export-bar">
      <div className="export-fields">
        <input
          type="text"
          className="text-input"
          placeholder="Report title"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
        />
        <textarea
          className="text-area"
          rows={2}
          placeholder="Optional summary for your backend developer..."
          value={summary}
          onChange={(e) => onSummaryChange(e.target.value)}
        />
      </div>
      <div className="export-actions">
        <label className="toggle">
          <input
            type="checkbox"
            checked={redactSecrets}
            onChange={(e) => onRedactChange(e.target.checked)}
          />
          Redact sensitive headers (query &amp; body values are not redacted)
        </label>
        <div className="export-buttons">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={onExport}>
            Download .html ({selectedCount} selected)
          </button>
        </div>
      </div>
    </section>
  );
}

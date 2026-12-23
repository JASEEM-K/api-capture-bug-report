import { useMemo, useState } from 'react';
import { isFetchOrXhr } from './capture';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExportPanel } from './components/ExportPanel';
import { RequestDetail } from './components/RequestDetail';
import { RequestTable } from './components/RequestTable';
import { Toolbar } from './components/Toolbar';
import { useCaptureSession } from './hooks/useCaptureSession';
import { downloadHtmlReport, generateBugReportHtml } from './report';
import type { PanelFilters } from './types';

function PanelContent() {
  const {
    capturing,
    requests,
    selectedIds,
    selectedRequests,
    activeId,
    activeRequest,
    evictedCount,
    devToolsAvailable,
    setActiveId,
    toggleCapturing,
    toggleSelect,
    toggleSelectVisible,
    updateNote,
    clearSession,
  } = useCaptureSession();

  const [filters, setFilters] = useState<PanelFilters>({
    search: '',
    fetchXhrOnly: true,
    hideOptions: true,
    errorsOnly: false,
  });

  const [exportOpen, setExportOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState('API Bug Report');
  const [reportSummary, setReportSummary] = useState('');
  const [redactSecrets, setRedactSecrets] = useState(true);

  const visibleRequests = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    return requests.filter((req) => {
      if (filters.fetchXhrOnly && !isFetchOrXhr(req)) return false;
      if (filters.hideOptions && req.method.toUpperCase() === 'OPTIONS') return false;
      if (filters.errorsOnly && req.status > 0 && req.status < 400) return false;
      if (query) {
        const haystack = `${req.method} ${req.url} ${req.status} ${req.note}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [requests, filters]);

  const allVisibleSelected =
    visibleRequests.length > 0 && visibleRequests.every((req) => selectedIds.has(req.id));

  function handleClear() {
    clearSession();
    setExportOpen(false);
  }

  function handleExport() {
    if (selectedRequests.length === 0) {
      return;
    }
    const html = generateBugReportHtml(selectedRequests, {
      title: reportTitle,
      summary: reportSummary,
      redactSecrets,
      exportedAt: new Date().toISOString(),
    });
    downloadHtmlReport(html, reportTitle);
    setExportOpen(false);
  }

  return (
    <div className="app">
      <Toolbar
        capturing={capturing}
        hasRequests={requests.length > 0}
        selectedCount={selectedRequests.length}
        filters={filters}
        onToggleCapture={toggleCapturing}
        onClear={handleClear}
        onFiltersChange={setFilters}
        onToggleExport={() => setExportOpen((value) => !value)}
      />

      {exportOpen && (
        <ExportPanel
          title={reportTitle}
          summary={reportSummary}
          redactSecrets={redactSecrets}
          selectedCount={selectedRequests.length}
          onTitleChange={setReportTitle}
          onSummaryChange={setReportSummary}
          onRedactChange={setRedactSecrets}
          onCancel={() => setExportOpen(false)}
          onExport={handleExport}
        />
      )}

      {!devToolsAvailable && (
        <div className="notice">
          Chrome DevTools API is not available in this context. Load the built <code>dist/</code>{' '}
          folder as an unpacked extension and open the <strong>API Capture</strong> tab in DevTools.
        </div>
      )}

      {evictedCount > 0 && (
        <div className="notice" role="status">
          Session cap reached (500 requests). {evictedCount} older unselected request
          {evictedCount === 1 ? '' : 's'} dropped. Selected requests are preserved.
        </div>
      )}

      <div className="workspace">
        <RequestTable
          requests={visibleRequests}
          capturing={capturing}
          activeId={activeId}
          selectedIds={selectedIds}
          allVisibleSelected={allVisibleSelected}
          onToggleSelectAll={() => toggleSelectVisible(visibleRequests, allVisibleSelected)}
          onToggleSelect={toggleSelect}
          onSelectActive={setActiveId}
        />
        <RequestDetail
          request={activeRequest}
          redactSecrets={redactSecrets}
          onNoteChange={updateNote}
        />
      </div>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <PanelContent />
    </ErrorBoundary>
  );
}

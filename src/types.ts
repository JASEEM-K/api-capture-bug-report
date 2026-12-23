export interface HeaderEntry {
  name: string;
  value: string;
}

export interface QueryParamEntry {
  name: string;
  value: string;
}

export interface CapturedBody {
  text: string | null;
  mimeType: string;
  sizeBytes: number;
  isBinary: boolean;
  isTruncated: boolean;
}

export interface CapturedRequest {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  status: number;
  statusText: string;
  resourceType: string;
  durationMs: number;
  requestHeaders: HeaderEntry[];
  queryString: QueryParamEntry[];
  requestBody: CapturedBody | null;
  responseHeaders: HeaderEntry[];
  responseBody: CapturedBody;
  note: string;
}

export interface ReportMetadata {
  title: string;
  summary: string;
  redactSecrets: boolean;
  exportedAt: string;
}

export interface PanelFilters {
  search: string;
  fetchXhrOnly: boolean;
  hideOptions: boolean;
  errorsOnly: boolean;
}

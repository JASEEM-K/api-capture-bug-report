import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { captureFromHarEntry } from '../capture';
import { appendWithCap } from '../session';
import type { CapturedRequest } from '../types';

export function useCaptureSession() {
  const [capturing, setCapturing] = useState(false);
  const [requests, setRequests] = useState<CapturedRequest[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [evictedCount, setEvictedCount] = useState(0);

  const capturingRef = useRef(capturing);
  const selectedIdsRef = useRef(selectedIds);

  useEffect(() => {
    capturingRef.current = capturing;
  }, [capturing]);

  useEffect(() => {
    selectedIdsRef.current = selectedIds;
  }, [selectedIds]);

  useEffect(() => {
    const network = typeof chrome !== 'undefined' ? chrome.devtools?.network : undefined;
    if (!network) {
      return;
    }

    const handleRequestFinished = (entry: chrome.devtools.network.Request) => {
      if (!capturingRef.current) {
        return;
      }
      captureFromHarEntry(entry)
        .then((captured) => {
          setRequests((prev) => {
            const result = appendWithCap(prev, captured, selectedIdsRef.current);
            if (result.evictedCount > 0) {
              setEvictedCount((count) => count + result.evictedCount);
            }
            return result.requests;
          });
        })
        .catch(() => {
          // Ignore malformed DevTools HAR entries without breaking capture
        });
    };

    network.onRequestFinished.addListener(handleRequestFinished);
    return () => {
      network.onRequestFinished.removeListener(handleRequestFinished);
    };
  }, []);

  const toggleCapturing = useCallback(() => {
    setCapturing((value) => !value);
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const toggleSelectVisible = useCallback(
    (visibleRequests: CapturedRequest[], allVisibleSelected: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (allVisibleSelected) {
          visibleRequests.forEach((req) => next.delete(req.id));
        } else {
          visibleRequests.forEach((req) => next.add(req.id));
        }
        return next;
      });
    },
    [],
  );

  const updateNote = useCallback((id: string, note: string) => {
    setRequests((prev) => prev.map((req) => (req.id === id ? { ...req, note } : req)));
  }, []);

  const clearSession = useCallback(() => {
    setRequests([]);
    setSelectedIds(new Set());
    setActiveId(null);
    setEvictedCount(0);
  }, []);

  const activeRequest = useMemo(
    () => requests.find((req) => req.id === activeId) ?? null,
    [requests, activeId],
  );

  const selectedRequests = useMemo(
    () => requests.filter((req) => selectedIds.has(req.id)),
    [requests, selectedIds],
  );

  const devToolsAvailable = typeof chrome !== 'undefined' && Boolean(chrome.devtools?.network);

  return {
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
  };
}

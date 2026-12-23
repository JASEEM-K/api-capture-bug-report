import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

type FinishedListener = (entry: chrome.devtools.network.Request) => void;

function createHarEntry(overrides: {
  method?: string;
  url?: string;
  status?: number;
  statusText?: string;
  resourceType?: string;
  responseContent?: string;
  requestHeaders?: Array<{ name: string; value: string }>;
}) {
  return {
    startedDateTime: '2026-12-23T10:00:00.000Z',
    time: 25,
    _resourceType: overrides.resourceType ?? 'fetch',
    request: {
      method: overrides.method ?? 'GET',
      url: overrides.url ?? 'https://api.example.com/v1/users',
      headers: overrides.requestHeaders ?? [{ name: 'Authorization', value: 'Bearer secret' }],
      queryString: [],
    },
    response: {
      status: overrides.status ?? 200,
      statusText: overrides.statusText ?? 'OK',
      headers: [{ name: 'Content-Type', value: 'application/json' }],
      content: { mimeType: 'application/json', size: 11 },
    },
    getContent: (cb: (content: string, encoding: string) => void) => {
      cb(overrides.responseContent ?? '{"id":1}', '');
    },
  } as unknown as chrome.devtools.network.Request;
}

describe('App', () => {
  let listener: FinishedListener | null = null;
  const originalChrome = (globalThis as { chrome?: unknown }).chrome;

  beforeEach(() => {
    listener = null;
    const addListener = vi.fn((fn: FinishedListener) => {
      listener = fn;
    });
    const removeListener = vi.fn();

    (globalThis as { chrome?: unknown }).chrome = {
      devtools: {
        network: {
          onRequestFinished: {
            addListener,
            removeListener,
          },
        },
      },
    };
  });

  afterEach(() => {
    if (originalChrome === undefined) {
      delete (globalThis as { chrome?: unknown }).chrome;
    } else {
      (globalThis as { chrome?: unknown }).chrome = originalChrome;
    }
  });

  it('shows a notice when chrome.devtools.network is unavailable', () => {
    delete (globalThis as { chrome?: unknown }).chrome;
    render(<App />);
    expect(screen.getByText(/Chrome DevTools API is not available/i)).toBeInTheDocument();
  });

  it('ignores requests while Capture OFF and records requests when Capture ON', async () => {
    const user = userEvent.setup();
    render(<App />);

    act(() => {
      listener?.(createHarEntry({ url: 'https://api.example.com/ignored' }));
    });
    expect(screen.queryByText('/ignored')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Capture OFF' }));
    expect(screen.getByRole('button', { name: 'Capture ON' })).toBeInTheDocument();

    act(() => {
      listener?.(createHarEntry({ url: 'https://api.example.com/captured' }));
    });
    expect(await screen.findByText('/captured')).toBeInTheDocument();
  });

  it('filters by Fetch/XHR, OPTIONS, status errors, and search text', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Capture OFF' }));

    act(() => {
      listener?.(createHarEntry({ method: 'GET', url: 'https://api.example.com/ok', status: 200 }));
      listener?.(
        createHarEntry({ method: 'POST', url: 'https://api.example.com/fail', status: 500 }),
      );
      listener?.(
        createHarEntry({ method: 'OPTIONS', url: 'https://api.example.com/preflight', status: 204 }),
      );
      listener?.(
        createHarEntry({
          method: 'GET',
          url: 'https://api.example.com/bundle.js',
          resourceType: 'script',
          status: 200,
        }),
      );
    });

    expect(await screen.findByText('/ok')).toBeInTheDocument();
    expect(screen.getByText('/fail')).toBeInTheDocument();
    expect(screen.queryByText('/preflight')).not.toBeInTheDocument();
    expect(screen.queryByText('/bundle.js')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('4xx/5xx only'));
    expect(screen.queryByText('/ok')).not.toBeInTheDocument();
    expect(screen.getByText('/fail')).toBeInTheDocument();

    await user.click(screen.getByLabelText('4xx/5xx only'));
    await user.click(screen.getByLabelText('Hide OPTIONS'));
    expect(screen.getByText('/preflight')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Fetch/XHR only'));
    expect(screen.getByText('/bundle.js')).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText(/Filter URL/i), 'fail');
    expect(screen.getByText('/fail')).toBeInTheDocument();
    expect(screen.queryByText('/ok')).not.toBeInTheDocument();
  });

  it('supports selecting requests, adding notes, copying cURL, exporting HTML, and clearing', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn(() => 'blob:report');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Capture OFF' }));

    act(() => {
      listener?.(
        createHarEntry({
          method: 'POST',
          url: 'https://api.example.com/v1/pay',
          status: 500,
          statusText: 'Internal Server Error',
        }),
      );
    });

    const row = await screen.findByText('/v1/pay');
    await user.click(row);

    const noteInput = screen.getByLabelText('Note for Bug Report');
    await user.type(noteInput, 'Payment failed');
    expect(noteInput).toHaveValue('Payment failed');

    await user.click(screen.getByRole('button', { name: 'Copy as cURL' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain("'Authorization: [REDACTED]'");

    await user.click(screen.getByLabelText('Select all visible requests'));
    expect(screen.getByRole('button', { name: 'Export HTML (1)' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Export HTML (1)' }));
    await user.clear(screen.getByPlaceholderText('Report title'));
    await user.type(screen.getByPlaceholderText('Report title'), 'Pay Bug');
    await user.click(screen.getByRole('button', { name: 'Download .html (1 selected)' }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText(/Waiting for matching network requests/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export HTML (0)' })).toBeDisabled();

    clickSpy.mockRestore();
  });

  it('evicts oldest unselected requests past 500 and displays a notice', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Capture OFF' }));

    act(() => {
      for (let i = 1; i <= 502; i += 1) {
        listener?.(createHarEntry({ url: `https://api.example.com/r/${i}` }));
      }
    });

    expect(await screen.findByText(/2 older unselected requests dropped/i)).toBeInTheDocument();
    expect(screen.queryByText('/r/1')).not.toBeInTheDocument();
    expect(screen.queryByText('/r/2')).not.toBeInTheDocument();
    expect(screen.getByText('/r/502')).toBeInTheDocument();
  });
});

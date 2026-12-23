import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled panel error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="notice" role="alert">
          Something went wrong rendering the API Capture panel. Close and reopen DevTools to reset
          the session.
        </div>
      );
    }

    return this.props.children;
  }
}

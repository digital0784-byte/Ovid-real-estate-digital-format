import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export const TabLoadingFallback: React.FC = () => (
  <div
    className="flex flex-col items-center justify-center py-16 px-4 text-slate-600"
    role="status"
    aria-live="polite"
  >
    <div className="w-8 h-8 border-4 border-slate-200 border-t-red-600 rounded-full animate-spin mb-3" />
    <p className="text-sm font-semibold text-slate-700">
      Loading… / በመጫን ላይ…
    </p>
  </div>
);

interface TabChunkErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  onRetryImport?: () => void;
}

interface TabChunkErrorBoundaryState {
  hasError: boolean;
  retriedOnce: boolean;
}

export class TabChunkErrorBoundary extends Component<
  TabChunkErrorBoundaryProps,
  TabChunkErrorBoundaryState
> {
  declare readonly props: Readonly<TabChunkErrorBoundaryProps>;

  state: TabChunkErrorBoundaryState = {
    hasError: false,
    retriedOnce: false,
  };

  static getDerivedStateFromError(): Partial<TabChunkErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Failed to load tab module chunk:", error, errorInfo);
  }

  componentDidUpdate(prevProps: TabChunkErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      (this as any).setState({ hasError: false, retriedOnce: false });
    }
  }

  handleRetry = () => {
    if (!this.state.retriedOnce) {
      this.props.onRetryImport?.();
      (this as any).setState({ hasError: false, retriedOnce: true });
      return;
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto my-12 p-6 bg-white border border-red-200 rounded-2xl shadow-sm text-center space-y-4">
          <div className="inline-flex p-3 bg-red-50 text-red-600 rounded-xl border border-red-100">
            <AlertTriangle size={28} />
          </div>
          <p className="text-sm font-bold text-slate-900">
            Could not load this section — Retry / እንደገና ሞክር
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw size={14} />
            <span>Retry / እንደገና ሞክር</span>
          </button>
        </div>
      );
    }

    return (this as any).props.children;
  }
}

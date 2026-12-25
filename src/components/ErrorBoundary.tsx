import { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Uncaught app error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#090d16] p-6 text-center">
          <div className="hud-surface rounded-2xl p-6 max-w-md w-full flex flex-col items-center gap-4">
            <h1 className="font-display text-xl font-bold text-[#ffe49c]">
              Empire Chronicle Interrupted
            </h1>
            <p className="text-xs text-[#e5cfa8] leading-relaxed break-words max-h-28 overflow-y-auto w-full">
              {this.state.error.message || 'An unexpected error occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ornate-btn-gold rounded-xl px-5 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Realm
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

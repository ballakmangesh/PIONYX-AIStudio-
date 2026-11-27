import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('PIONYX ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#0B0812] text-[#F4F1FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-[#141020] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-500/15 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-rose-300" />
              </div>
              <div>
                <h1 className="text-base font-bold text-white">PIONYX Encountered an Issue</h1>
                <p className="text-xs text-[#A89FC2]">
                  Your session was protected and no unauthorized payment was processed.
                </p>
              </div>
            </div>
            <p className="text-xs text-rose-200/90 bg-[#0F0B1A] border border-white/10 rounded-xl p-3 break-words font-mono">
              {this.state.errorMessage.slice(0, 260)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Reload PIONYX</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// ULTRA+ Safe Boundary Component
// Isolates component failures silently, prevents cascading crashes, and records diagnostic telemetry

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { autoDiagnostics } from '../../services/maintenance/autoDiagnostics';

export interface SafeBoundaryProps {
  children: ReactNode;
  componentName?: string;
  featureKey?: string;
  fallback?: ReactNode;
  isolateOnly?: boolean;
}

export interface SafeBoundaryState {
  hasError: boolean;
  errorCount: number;
}

export class SafeBoundary extends Component<SafeBoundaryProps, SafeBoundaryState> {
  constructor(props: SafeBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorCount: 0
    };
  }

  public static getDerivedStateFromError(_: Error): Partial<SafeBoundaryState> {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const compName = this.props.componentName || 'UnknownComponent';

    // Silently log internal diagnostic record
    autoDiagnostics.recordError({
      errorType: 'COMPONENT_CRASH',
      severity: this.props.isolateOnly ? 'LOW' : 'MEDIUM',
      component: compName,
      featureKey: this.props.featureKey,
      details: `${error?.name || 'Error'}: ${error?.message || 'Component render failed'}\nStack: ${errorInfo?.componentStack?.slice(0, 200) || ''}`,
      recoveryAttempt: 'Isolating failed sub-tree and rendering fallback container',
      recoveryResult: 'ISOLATED'
    });

    this.setState((prev) => ({ errorCount: prev.errorCount + 1 }));
  }

  public componentDidUpdate(prevProps: SafeBoundaryProps): void {
    if (this.state.hasError && prevProps.componentName !== this.props.componentName) {
      this.setState({ hasError: false });
    }
  }

  public handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      // If isolation requested without custom fallback, render an invisible or graceful neutral container
      if (this.props.isolateOnly) {
        return null;
      }

      // Quiet fallback for page-level or major section errors
      return (
        <div className="w-full py-12 px-6 flex flex-col items-center justify-center text-center space-y-4 rounded-2xl bg-white/[0.02] border border-white/[0.05]">
          <div className="w-10 h-10 rounded-full bg-white/[0.05] flex items-center justify-center text-slate-400">
            <svg
              className="w-5 h-5 opacity-60"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-300">
              Content temporarily unavailable
            </p>
            <p className="text-xs text-slate-500 max-w-sm">
              We encountered a minor display issue. Click below to reload this section.
            </p>
          </div>
          <button
            onClick={this.handleRetry}
            className="px-4 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition-all cursor-pointer"
          >
            Reload Section
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

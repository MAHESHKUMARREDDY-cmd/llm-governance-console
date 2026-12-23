import React, { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null, errorInfo: null };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.setState({ errorInfo });
    console.error("[ErrorBoundary] caught error:", error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback && !import.meta.env.DEV) return this.props.fallback;
      return (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 overflow-auto bg-red-50 p-6 text-red-900"
          role="alert"
        >
          <h2 className="text-xl font-bold">App failed to render</h2>
          <pre className="max-w-4xl whitespace-pre-wrap break-words text-sm text-red-700">
            {this.state.error?.message ?? "Unknown error"}
          </pre>
          {import.meta.env.DEV && (
            <details className="w-full max-w-4xl rounded border border-red-200 bg-white p-3">
              <summary className="cursor-pointer font-medium">Development stack trace</summary>
              <pre className="mt-2 max-h-[50vh] overflow-auto whitespace-pre-wrap break-words text-xs">
                {this.state.error?.stack ?? "No JavaScript stack available."}
                {this.state.errorInfo?.componentStack
                  ? `\n\nReact component stack:${this.state.errorInfo.componentStack}`
                  : ""}
              </pre>
            </details>
          )}
          <button
            onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
            className="rounded bg-red-900 px-4 py-2 text-sm text-white hover:bg-red-800"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;

import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while loading this view.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.operationType && parsed.error) {
        message = 'We could not sync with your cloud account right now. Please refresh and try again.';
      }
    } catch {
      if (error.message && error.message.length < 180) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  override componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-white px-6 py-20 text-center text-[#111111]">
          <div className="max-w-md border border-black/15 bg-[#F5F5F5] p-10">
            <p className="font-editorial text-3xl tracking-tight">VÉLORA</p>
            <h1 className="mt-4 text-base font-semibold">Unable to complete request</h1>
            <p className="mt-2 text-sm text-[#444444]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 h-11 bg-[#111111] px-6 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#333333]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

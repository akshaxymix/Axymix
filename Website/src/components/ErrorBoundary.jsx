import { Component } from 'react';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Uncaught error:', error, info.componentStack);
  }

  handleReset() {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '16px', textAlign: 'center', padding: '40px 20px' }}>
        <h1 style={{ fontSize: '32px', fontWeight: 700, color: '#111827', margin: 0 }}>Something went wrong</h1>
        <p style={{ color: '#6b7280', maxWidth: '440px', margin: 0 }}>
          An unexpected error occurred. Our team has been notified. You can try returning to the home page.
        </p>
        {import.meta.env.DEV && this.state.error && (
          <pre style={{ background: '#fee2e2', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', fontSize: '12px', textAlign: 'left', maxWidth: '600px', overflow: 'auto', whiteSpace: 'pre-wrap' }}>
            {this.state.error.toString()}
          </pre>
        )}
        <button
          onClick={() => this.handleReset()}
          style={{ padding: '10px 24px', background: '#4f46e5', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
        >
          Go to home
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;

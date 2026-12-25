import { Alert, Button } from 'antd';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Properties {
  children: ReactNode;
  fallback: ReactNode;
  resetKey?: string;
}

interface State {
  failed: boolean;
  resetKey?: string | undefined;
}

export class ErrorBoundary extends Component<Properties, State> {
  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(properties: Properties, state: State): Partial<State> | null {
    return properties.resetKey === state.resetKey ? null : { failed: false, resetKey: properties.resetKey };
  }

  override state: State = { failed: false, resetKey: this.props.resetKey };

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function reloadAfresh() {
  localStorage.removeItem('budget.cache');
  location.reload();
}

export function Failed({ title }: { title: string }) {
  return (
    <Alert
      type="error"
      showIcon
      title={title}
      description="Reloading usually fixes this."
      action={
        <Button size="small" onClick={reloadAfresh}>
          Reload
        </Button>
      }
    />
  );
}

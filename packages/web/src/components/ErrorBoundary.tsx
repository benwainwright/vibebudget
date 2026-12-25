import { Alert, Button } from 'antd';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback: ReactNode;
  resetKey?: string;
}

interface State {
  failed: boolean;
  resetKey?: string;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function reloadAfresh() {
  localStorage.removeItem('budget.cache');
  window.location.reload();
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

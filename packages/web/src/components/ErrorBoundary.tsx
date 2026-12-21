import { Alert, Button } from 'antd';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** What to show instead when the children fail to draw. */
  fallback: ReactNode;
  /** When this changes, the children are drawn again, e.g. after moving to another page. */
  resetKey?: string;
}

interface State {
  failed: boolean;
  resetKey?: string;
}

/**
 * Keeps a part of the app that fails to draw from blanking the whole app:
 * it shows the fallback in its place, and everything else as normal.
 */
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

/** Throws away the data the app kept from before, and loads it again. */
export function reloadAfresh() {
  localStorage.removeItem('budget.cache');
  window.location.reload();
}

/** Shown in place of something that failed to draw. */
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

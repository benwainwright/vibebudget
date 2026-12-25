import { type ReactNode, Component, type ErrorInfo } from 'react';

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
  public static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  public static getDerivedStateFromProps(properties: Properties, state: State): Partial<State> | null {
    return properties.resetKey === state.resetKey ? null : { failed: false, resetKey: properties.resetKey };
  }

  public override state: State = { failed: false, resetKey: this.props.resetKey };

  public override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  public override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

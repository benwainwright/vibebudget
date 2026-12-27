import { logger } from '#src/lib/logger.ts';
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
  public override state: State = { failed: false, resetKey: this.props.resetKey };

  public static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  public static getDerivedStateFromProps(
    properties: Properties,
    state: State,
  ): Partial<State> | null {
    return properties.resetKey === state.resetKey
      ? null
      : { failed: false, resetKey: properties.resetKey };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error(
      { err: error, componentStack: info.componentStack },
      'A part of the page couldn’t be shown',
    );
  }

  public override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

/**
 * Last line of defence for render errors: a crash in one screen shows a recoverable
 * message instead of a blank page. Used around the router and the login page.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Unhandled render error', error, info.componentStack);
  }

  render() {
    if (this.state.error) return <CrashScreen error={this.state.error} onReset={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

/** `errorElement` for the router: errors thrown while rendering a route or its loader. */
export function RouteError() {
  const error = useRouteError();
  console.error('Route error', error);
  return <CrashScreen error={error} />;
}

function CrashScreen({ error, onReset }: { error: unknown; onReset?: () => void }) {
  const { t } = useTranslation();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div role="alert" className="grid min-h-dvh place-items-center bg-paper px-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <div className="grid size-12 place-items-center rounded-xl bg-red-100/70 text-red-700"><AlertTriangle className="size-5" aria-hidden /></div>
        <div className="space-y-1.5">
          <p className="text-[15px] font-semibold text-ink-950">{notFound ? t('errors.NOT_FOUND') : t('crash.title')}</p>
          <p className="text-[13px] text-ink-500">{t('crash.hint')}</p>
        </div>
        <div className="flex gap-2">
          {onReset && <Button size="sm" variant="ghost" onClick={onReset}>{t('common.retry')}</Button>}
          <Button size="sm" variant="primary" onClick={() => window.location.assign('/')}><RotateCw />{t('crash.reload')}</Button>
        </div>
      </div>
    </div>
  );
}

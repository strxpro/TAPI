/**
 * One broken screen must not take the app down. Put one around every screen and every sheet:
 *
 *   <ErrorBoundary resetKey={entry.key} onBack={() => router.back()} render={(p) => <Broken {...p} />}>
 *
 * Without `render` it draws plain text and buttons in the inherited colours. It never hides that something
 * went wrong, and never repeats by itself.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { defineCopy, useT } from '../i18n/core';

export interface BrokenProps {
  error: Error;
  /** Draws the screen again from the beginning. */
  retry: () => void;
  /** Leaves the broken screen. */
  back?: () => void;
  /** Loads the whole view again. Offered only after `retry` has not helped. */
  restart?: () => void;
}

interface Props {
  children: ReactNode;
  /** A new value (another screen) forgets the error. */
  resetKey?: string;
  onBack?: () => void;
  onRestart?: () => void;
  onError?: (error: Error, where: string) => void;
  render?: (props: BrokenProps) => ReactNode;
}
interface State {
  error: Error | null;
  tries: number;
  resetKey: string | undefined;
}

const copy = defineCopy({
  pl: { title: 'Ten ekran się zaciął', text: 'To nasz błąd, nie Twój. Reszta aplikacji działa.', retry: 'Spróbuj ponownie', back: 'Wróć', restart: 'Uruchom od nowa' },
  en: { title: 'This screen got stuck', text: 'That one is on us. The rest of the app works.', retry: 'Try again', back: 'Back', restart: 'Restart the app' },
  it: { title: 'Questa schermata si è bloccata', text: 'È colpa nostra, non tua. Il resto dell’app funziona.', retry: 'Riprova', back: 'Indietro', restart: 'Riavvia l’app' },
});

function Broken({ retry, back, restart }: BrokenProps) {
  const t = useT(copy);
  return (
    <div role="alert" style={{ padding: 'var(--broken-pad, 24px)', display: 'grid', gap: 12, justifyItems: 'start' }}>
      <h2 style={{ margin: 0 }}>{t('title')}</h2>
      <p style={{ margin: 0 }}>{t('text')}</p>
      <button type="button" onClick={restart ?? retry} style={{ minHeight: 48 }}>
        {t(restart ? 'restart' : 'retry')}
      </button>
      {back && (
        <button type="button" onClick={back} style={{ minHeight: 48 }}>
          {t('back')}
        </button>
      )}
    </div>
  );
}

const asError = (thrown: unknown): Error => (thrown instanceof Error ? thrown : new Error(String(thrown)));

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, tries: 0, resetKey: this.props.resetKey };

  static getDerivedStateFromError(thrown: unknown): Partial<State> {
    return { error: asError(thrown) };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, tries: 0, resetKey: props.resetKey };
  }

  override componentDidCatch(thrown: unknown, info: ErrorInfo): void {
    this.props.onError?.(asError(thrown), info.componentStack ?? '');
  }

  retry = (): void => this.setState(({ tries }) => ({ error: null, tries: tries + 1 }));

  override render(): ReactNode {
    const { error, tries } = this.state;
    if (!error) return this.props.children;
    const { onBack, onRestart, render = (props) => <Broken {...props} /> } = this.props;
    return render({
      error,
      retry: this.retry,
      ...(onBack ? { back: onBack } : {}),
      ...(onRestart && tries > 0 ? { restart: onRestart } : {}),
    });
  }
}

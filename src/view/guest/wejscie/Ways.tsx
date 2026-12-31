/** „Google” and „Apple”: one touch instead of a code. Nothing is drawn when the server has neither. */
import type { Provider } from '../../api/contract';
import type { Providers } from '../../api';
import { BusyPin, feel, TextButton } from '../../kit';
import { useT } from '../../i18n/core';
import { copy } from './copy';

const SAY = { offline: 'wayOffline', taken: 'wayTaken', unconfirmed: 'wayUnconfirmed', late: 'wayLate', limit: 'wayLimit', blocked: 'wayBlocked', off: 'wayOff', failed: 'wayFailed', last: 'wayFailed' } as const;
const SIGN: Record<Provider, React.ReactNode> = {
  google: (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.27a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.44-3.44A11.96 11.96 0 0 0 1.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  ),
  apple: <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.54c-.03-2.86 2.34-4.24 2.44-4.3-1.33-1.95-3.4-2.21-4.13-2.24-1.76-.18-3.43 1.03-4.32 1.03-.89 0-2.27-1-3.73-.98-1.92.03-3.69 1.12-4.68 2.83-1.99 3.46-.51 8.59 1.43 11.4.95 1.37 2.08 2.92 3.57 2.86 1.43-.06 1.97-.92 3.7-.92 1.73 0 2.22.92 3.73.89 1.54-.03 2.52-1.4 3.46-2.78 1.09-1.59 1.54-3.13 1.56-3.21-.03-.01-3-1.15-3.03-4.58ZM14.2 4.15c.79-.96 1.32-2.28 1.18-3.6-1.14.05-2.51.76-3.33 1.71-.73.85-1.37 2.2-1.2 3.5 1.27.1 2.56-.65 3.35-1.61Z" /></svg>,
};

export function Ways({ ways, onIn }: { ways: Providers; onIn(): void }) {
  const t = useT(copy);
  const { providers, busy, trouble, sample } = ways;
  if (!providers.length) return null;
  const go = async (provider: Provider) => {
    if (busy) return;
    feel('dotyk');
    if (await ways.start(provider)) onIn();
  };
  return (
    <div className="we-ways">
      <p className="we-or">{t('or')}</p>
      <div className="we-ways-row">
        {providers.map((provider) => (
          <button key={provider} type="button" data-press="" aria-label={t('by', { name: t(provider) })} aria-busy={busy?.provider === provider || undefined} aria-disabled={busy ? true : undefined} onClick={() => void go(provider)}>
            {busy?.provider === provider ? <BusyPin size={20} /> : SIGN[provider]}<span>{t(provider)}</span>
          </button>
        ))}
      </div>
      {busy ? <p className="we-small" role="status">{busy.step === 'away' ? <>{t('away', { name: t(busy.provider) })} <TextButton onPress={ways.cancel}>{t('cancel')}</TextButton></> : t('coming')}</p>
        : trouble ? <p className="we-small" role="alert">{t(SAY[trouble.what], { name: t(trouble.provider) })}</p>
          : sample ? <p className="we-small">{t('sampleWays')}</p> : null}
    </div>
  );
}

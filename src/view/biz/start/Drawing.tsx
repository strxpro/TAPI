/** The first drawing of the business side: a sticker that is scanned, a guest who walks in, bars that grow. */
export const Drawing = () => (
  <div className="st-drawing">
    <i />
    <svg viewBox="0 0 238 172" fill="none" aria-hidden="true">
        <g className="st-float">
          <rect x="26" y="26" width="86" height="112" rx="16" fill="var(--surf)" stroke="var(--acct)" strokeWidth="1.5" />
          <rect x="40" y="40" width="46" height="5" rx="2.5" fill="var(--acct)" opacity="0.3" />
          <rect x="40" y="51" width="28" height="5" rx="2.5" fill="var(--acct)" opacity="0.16" />
          <rect x="40" y="68" width="58" height="54" rx="10" stroke="var(--acct)" strokeWidth="1.3" strokeDasharray="5 5" opacity="0.55" />
          <rect x="48" y="76" width="9" height="9" rx="2" fill="var(--acct)" />
          <rect x="81" y="76" width="9" height="9" rx="2" fill="var(--acct)" />
          <rect x="48" y="105" width="9" height="9" rx="2" fill="var(--acct)" />
          <rect x="64" y="90" width="6" height="6" rx="1.5" fill="var(--acct)" opacity="0.55" />
          <rect x="76" y="99" width="6" height="6" rx="1.5" fill="var(--acct)" opacity="0.4" />
          <rect x="64" y="109" width="6" height="6" rx="1.5" fill="var(--acct)" opacity="0.7" />
          <rect x="42" y="70" width="54" height="2.5" rx="1.5" fill="var(--acct)" className="st-beam" />
        </g>
        <path d="M120 96C138 96 142 62 160 62" stroke="var(--acct)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="4 7" opacity="0.45" className="st-path" />
        <g className="st-float" style={{ animationDelay: '0.7s' }}>
          <circle cx="180" cy="52" r="21" fill="var(--acct)" opacity="0.14" className="st-ring" style={{ transformOrigin: '180px 52px' }} />
          <circle cx="180" cy="52" r="12" fill="var(--surf)" stroke="var(--acct)" strokeWidth="1.4" />
          <circle cx="180" cy="52" r="4.5" fill="var(--acct)" />
        </g>
        <rect x="138" y="110" width="14" height="24" rx="5" fill="var(--acct)" opacity="0.32" className="st-bar" style={{ transformOrigin: '145px 134px' }} />
        <rect x="159" y="98" width="14" height="36" rx="5" fill="var(--acct)" opacity="0.58" className="st-bar" style={{ transformOrigin: '166px 134px', animationDelay: '0.24s' }} />
        <rect x="180" y="84" width="14" height="50" rx="5" fill="var(--acct)" className="st-bar" style={{ transformOrigin: '187px 134px', animationDelay: '0.48s' }} />
        <path d="M136 138h62" stroke="var(--acct)" strokeWidth="1.2" opacity="0.22" strokeLinecap="round" />
        <path d="M8 160h116" stroke="var(--acct)" strokeWidth="1.1" opacity="0.2" strokeLinecap="round" />
        <circle cx="16" cy="153" r="4.6" fill="var(--acct)" opacity="0.8" className="st-walk" />
        <circle cx="16" cy="153" r="4.6" fill="var(--acct)" opacity="0.55" className="st-walk" style={{ animationDelay: '1.1s' }} />
        <circle cx="16" cy="153" r="4.6" fill="var(--acct)" opacity="0.35" className="st-walk" style={{ animationDelay: '2.2s' }} />
      </svg>
  </div>
);

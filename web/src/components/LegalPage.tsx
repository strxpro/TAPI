import { Fragment } from 'react';
import type { Locale } from '@tapi/api/contract';
import { getLegalDoc, isApproved, isTable, legalParts, missingFields, type Block, type DocId } from '@tapi/legal';
import { pages } from '@/copy/pages';
import s from '@/styles/site.module.css';

const Text = ({ children }: { children: string }) =>
  legalParts(children).map((part, i) =>
    part.kind === 'link' ? <a key={i} href={part.href}>{part.text}</a>
    : part.kind === 'missing' ? <mark key={i}>{part.text}</mark>
    : <Fragment key={i}>{part.text}</Fragment>,
  );

function Content({ block }: { block: Block }) {
  if (typeof block === 'string') return <p><Text>{block}</Text></p>;
  if (!isTable(block)) return <ul>{block.map((item) => <li key={item}><Text>{item}</Text></li>)}</ul>;
  return (
    <div className={s.scroll} tabIndex={0} role="region" aria-label={block.head.join(', ')}>
      <table className={s.table}>
        <thead><tr>{block.head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{block.rows.map((row) => <tr key={row.join()}>{row.map((cell, i) => <td key={i}><Text>{cell}</Text></td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** The same text as in the app: src/view/legal. */
export function LegalPage({ id, locale }: { id: DocId; locale: Locale }) {
  const t = pages[locale].legal;
  const doc = getLegalDoc(id, locale);
  const draft = !isApproved(id) || missingFields().some((field) => !field.optional);
  return (
    <article className={`${s.section} ${s.prose}`}>
      <header className={s.stack}>
        <h1 lang={doc.locale}>{doc.title}</h1>
        <p className={s.muted} lang={doc.locale}>{doc.validFrom}</p>
        {draft && <p><strong>{t.draft}</strong></p>}
        {doc.locale !== locale && <p>{t.polishOnly}</p>}
      </header>
      <div lang={doc.locale} className={s.section}>
        <section className={s.stack} aria-labelledby="w-skrocie">
          <h2 id="w-skrocie" lang={locale}>{t.short}</h2>
          <ul>{doc.short.map((line) => <li key={line}><Text>{line}</Text></li>)}</ul>
        </section>
        <nav aria-labelledby="spis" className={s.tight}>
          <h2 id="spis" lang={locale}>{t.toc}</h2>
          <ol>{doc.sections.map((section) => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ol>
        </nav>
        {doc.sections.map((section, i) => (
          <section key={section.id} id={section.id} className={s.stack}>
            <h2>{i + 1}. {section.title}</h2>
            {section.body.map((block, j) => <Content key={j} block={block} />)}
          </section>
        ))}
      </div>
    </article>
  );
}

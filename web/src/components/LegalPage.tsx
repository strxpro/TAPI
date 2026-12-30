import { Fragment } from 'react';
import type { Locale } from '@tapi/api/contract';
import { getLegalDoc, isApproved, isTable, legalParts, missingFields, type Block, type DocId } from '@tapi/legal';
import { pages } from '@/copy/pages';
import { Lead } from './Note';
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
    // On a phone every row is a card with its headings inside. The roles keep it a table for a screen reader.
    <table className={`${s.table} ${s.cards}`} role="table">
      <thead role="rowgroup"><tr role="row">{block.head.map((cell) => <th key={cell} scope="col" role="columnheader">{cell}</th>)}</tr></thead>
      <tbody role="rowgroup">{block.rows.map((row) => <tr key={row.join()} role="row">{row.map((cell, i) => <td key={i} role="cell" data-head={block.head[i]}><Text>{cell}</Text></td>)}</tr>)}</tbody>
    </table>
  );
}

/** The same text as in the app: src/view/legal. */
export function LegalPage({ id, locale }: { id: DocId; locale: Locale }) {
  const t = pages[locale].legal;
  const doc = getLegalDoc(id, locale);
  const draft = !isApproved(id) || missingFields().some((field) => !field.optional);
  return (
    <article className={s.page}>
      <div lang={doc.locale} className={s.page} style={{ padding: 0 }}>
        <Lead title={doc.title} short>
          {/* A draft is in force from no day at all. */}
          {draft ? <p lang={locale} className={s.lead}>{t.draft}</p> : <p className={s.lead}>{doc.validFrom}</p>}
          {doc.locale !== locale && <p lang={locale}>{t.polishOnly}</p>}
        </Lead>
        <section className={s.block} data-tone="active" aria-labelledby="w-skrocie">
          <h2 id="w-skrocie" lang={locale}>{t.short}</h2>
          <ul>{doc.short.map((line) => <li key={line}><Text>{line}</Text></li>)}</ul>
        </section>
        <details className={s.faq} data-tone="block">
          <summary>{t.toc}</summary>
          <ol className={s.toc}>{doc.sections.map((section) => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ol>
        </details>
        <div className={s.text}>
        {doc.sections.map((section, i) => (
          <section key={section.id} id={section.id} className={s.stack}>
            <h2>{i + 1}. {section.title}</h2>
            {section.body.map((block, j) => <Content key={j} block={block} />)}
          </section>
        ))}
        </div>
      </div>
    </article>
  );
}

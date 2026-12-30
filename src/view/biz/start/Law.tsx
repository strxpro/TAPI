import type { ReactNode } from 'react';
import { useLocale, useT } from '../../i18n/core';
import { Block, Stack, Text, Word } from '../../kit';
import { getLegalDoc, isApproved, isTable, legalParts, type Block as LegalBlock } from '../../legal';
import { copy } from './copy';

const parts = (text: string): ReactNode[] => legalParts(text).map((part, i) => (part.kind === 'link' ? <a key={i} href={part.href}>{part.text}</a> : part.kind === 'missing' ? <mark key={i}>{part.text}</mark> : part.text));

function Paragraph({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <p>{parts(block)}</p>;
  if (!isTable(block)) return <ul>{block.map((item) => <li key={item}>{parts(item)}</li>)}</ul>;
  return block.rows.map((row, i) => <dl key={i}>{row.map((cell, j) => <div key={j}><dt>{block.head[j]}</dt><dd>{parts(cell)}</dd></div>)}</dl>);
}

/** The terms for venues, whole, over the question that asks about them: nothing typed is lost. */
export default function Law() {
  const t = useT(copy);
  const locale = useLocale();
  const doc = getLegalDoc('biz', locale);
  return (
    <Stack>
      <Word heading={2} height={104} label={doc.title} style={{ margin: '14px 76px 6px 14px' }}>{doc.title}</Word>
      {doc.locale === locale ? null : <Text kind="small" style={{ padding: '0 16px 4px' }}>{t('polishOnly')}</Text>}
      {isApproved('biz') ? null : <Text kind="small" style={{ padding: '0 16px 4px' }}>{t('lawDraft')}</Text>}
      <Block tone="open" grow={0} radius={34}><div className="st-law" lang={doc.locale}>{doc.short.map((line) => <p key={line}>{parts(line)}</p>)}</div></Block>
      <div className="st-law" lang={doc.locale} style={{ padding: '10px 16px 20px' }}>
        {doc.sections.map((section) => (
          <section key={section.id}>
            <h3>{section.title}</h3>
            {section.body.map((block, i) => <Paragraph key={i} block={block} />)}
          </section>
        ))}
      </div>
    </Stack>
  );
}

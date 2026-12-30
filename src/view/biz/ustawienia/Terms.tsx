import { Fragment, type ReactNode } from 'react';
import { useLocale } from '../../i18n/core';
import { Block, Pair, Text, Word } from '../../kit';
import { getLegalDoc, isTable, legalParts, type Block as LegalBlock } from '../../legal';

const parts = (text: string): ReactNode[] =>
  legalParts(text).map((part, i) => (part.kind === 'link' ? <a key={i} href={part.href} style={{ color: 'inherit' }}>{part.text}</a> : part.kind === 'missing' ? <mark key={i} style={{ background: 'none', color: 'inherit', textDecoration: 'underline dotted' }}>{part.text}</mark> : part.text));

function Paragraph({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <Text read style={{ marginBottom: 10 }}>{parts(block)}</Text>;
  if (!isTable(block)) return <ul style={{ margin: '0 0 10px', paddingInlineStart: 20 }}>{block.map((item) => <li key={item} style={{ marginBottom: 6 }}><Text read>{parts(item)}</Text></li>)}</ul>;
  return block.rows.map((row, i) => (
    <div key={i} style={{ marginBottom: 12 }}>
      {row.map((cell, j) => <Pair key={j} kind="small"><span>{block.head[j]}</span><span>{parts(cell)}</span></Pair>)}
    </div>
  ));
}

export default function Terms() {
  const doc = getLegalDoc('biz', useLocale());
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>
      <Block tone="number" height={180} pad="18px 20px 16px">
        <Word heading={2} valign="middle" style={{ marginRight: 60 }}>{doc.title}</Word>
        <Text kind="small" style={{ marginTop: 8 }}>{doc.validFrom}</Text>
      </Block>
      <div style={{ padding: '14px 16px 20px' }}>
        {doc.sections.map((section) => (
          <Fragment key={section.title}>
            <Text kind="sub" as="h3" style={{ margin: '18px 0 8px' }}>{section.title}</Text>
            {section.body.map((block, i) => <Paragraph key={i} block={block} />)}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

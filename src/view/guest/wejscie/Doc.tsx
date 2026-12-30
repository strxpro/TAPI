/** A legal text inside the sheet: it opens without a connection, and what was typed before is still there after. */
import { useLayoutEffect, useRef } from 'react';
import { Button, Text, Word } from '../../kit';
import { useLocale, useT } from '../../i18n/core';
import { getLegalDoc, isTable, legalParts, type Block as LegalBlock, type DocId } from '../../legal';
import { copy } from './copy';

const Parts = ({ text }: { text: string }) => <>{legalParts(text).map((part, i) => (part.kind === 'link' ? <a key={i} href={part.href}>{part.text}</a> : <span key={i}>{part.text}</span>))}</>;

function Paragraph({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <Text read><Parts text={block} /></Text>;
  if (!isTable(block)) return <ul>{block.map((item) => <Text key={item} as="li" read><Parts text={item} /></Text>)}</ul>;
  return (
    <>
      {block.rows.map((row, n) => (
        <dl key={n} data-tone="block" className="k-text" data-read="">
          {row.map((cell, i) => <div key={i}><dt>{block.head[i]}</dt><dd><Parts text={cell} /></dd></div>)}
        </dl>
      ))}
    </>
  );
}

export function Doc({ id, onBack }: { id: DocId; onBack(): void }) {
  const t = useT(copy);
  const locale = useLocale();
  const doc = getLegalDoc(id, locale);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scroller = box.current?.closest('.sheet-body');
    const before = scroller?.scrollTop ?? 0;
    scroller?.scrollTo({ top: 0, behavior: 'instant' });
    return () => void requestAnimationFrame(() => scroller?.scrollTo({ top: before, behavior: 'instant' }));
  }, []);
  return (
    <div ref={box} className="w" lang={doc.locale}>
      <div className="w-head"><Word heading={2} height={72} valign="middle">{doc.title}</Word></div>
      <div className="w-doc">
        <Text kind="small">{doc.validFrom}</Text>
        {doc.locale === locale ? null : <Text kind="small">{t('polishOnly')}</Text>}
        <Text as="h3" kind="sub">{t('inShort')}</Text>
        <ul>{doc.short.map((line) => <Text key={line} as="li" read>{line}</Text>)}</ul>
        {doc.sections.map((section, i) => (
          <section key={section.id}>
            <Text as="h3" kind="sub">{`${i + 1}. ${section.title}`}</Text>
            {section.body.map((block, n) => <Paragraph key={n} block={block} />)}
          </section>
        ))}
      </div>
      <div className="w-back"><Button onPress={onBack}>{t('back')}</Button></div>
    </div>
  );
}

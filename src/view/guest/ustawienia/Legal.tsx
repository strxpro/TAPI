import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { shareFile } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Line, say, Screen, Text, Word } from '../../kit';
import { getLegalDoc, isApproved, isTable, legalParts, legalPlainText, missingFields, type Block as LegalBlock } from '../../legal';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { copyLong } from './file';
import './legal.css';

const NAMES = { terms: 'terms', privacy: 'policy', biz: 'forVenues' } as const;

const parts = (text: string): ReactNode[] =>
  legalParts(text).map((part, i) =>
    part.kind === 'link' ? <a key={i} href={part.href}>{part.text}</a> : part.kind === 'missing' ? <mark key={i}>{part.text}</mark> : part.text,
  );

function Paragraph({ block }: { block: LegalBlock }) {
  if (typeof block === 'string') return <p>{parts(block)}</p>;
  if (!isTable(block)) return <ul>{block.map((item) => <li key={item}>{parts(item)}</li>)}</ul>;
  return block.rows.map((row, i) => (
    <dl key={i} data-tone="tint">
      {row.map((cell, j) => <div key={j}><dt>{block.head[j]}</dt><dd>{parts(cell)}</dd></div>)}
    </dl>
  ));
}

export default function Legal({ params, entryKey }: ScreenProps<'guest.legal'>) {
  const t = useT(copy);
  const locale = useLocale();
  const words = glossary[locale].done;
  const doc = getLegalDoc(params.doc, locale);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLayoutEffect(() => {
    if (params.section) box.current?.querySelector(`#law-${CSS.escape(params.section)}`)?.scrollIntoView({ block: 'start' });
  }, [params.section]);

  const copyIt = async () => {
    const done = await copyLong(legalPlainText(doc));
    feel(done ? 'zgoda' : 'odmowa');
    say(done ? words.copied : t('notCopied'), { at: 'top' });
  };
  const send = () =>
    shareFile({ text: legalPlainText(doc), mime: 'text/plain', name: `tapi-${doc.id}-${doc.version}`, title: doc.title }).catch(() => {
      feel('odmowa');
      say(t('notSent'), { at: 'top' });
    });
  return (
    <Screen
      scroll
      scrollRef={box}
      onClose={() => router.back()}
      footer={
        <Line height={72}>
          <Block pad="16px 18px" onPress={() => void copyIt()}><Word align="middle" valign="middle">{t('copyDoc')}</Word></Block>
          <Block pad="16px 18px" tone="active" onPress={() => void send()}><Word align="middle" valign="middle">{t('shareDoc')}</Word></Block>
        </Line>
      }
    >
      <Word heading={1} height={96} style={{ margin: '0 14px 8px' }} label={doc.title}>{t(NAMES[params.doc])}</Word>
      <Text kind="small" style={{ padding: '0 14px 8px' }}>{doc.validFrom}</Text>
      {(!isApproved(params.doc) || missingFields().some(({ optional }) => !optional)) && <Text kind="small" style={{ padding: '0 14px 8px' }}>{t('draft')}</Text>}
      {doc.locale !== locale && <Text kind="small" style={{ padding: '0 14px 8px' }}>{t('polishOnly')}</Text>}
      <div className="law-short" data-tone="lemon" lang={doc.locale}>
        <h2>{t('legalShort')}</h2>
        {doc.short.map((line) => <p key={line}>{parts(line)}</p>)}
      </div>
      <div className="law" data-tone="block" lang={doc.locale}>
        {doc.sections.map((section, i) => (
          <section key={section.id} id={`law-${section.id}`}>
            <h2>{i + 1}. {section.title}</h2>
            {section.body.map((block, j) => <Paragraph key={j} block={block} />)}
          </section>
        ))}
      </div>
    </Screen>
  );
}

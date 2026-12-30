/**
 * One legal document over whatever is on screen, in every world, without a connection:
 *
 *   sheets.open('legal', { doc: 'biz' })
 *
 * What was typed underneath is still there after it closes.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { copyText, shareFile } from '../feel/bridge';
import { useLocale, useT } from '../i18n/core';
import { Block, feel, Line, say, Text, Word } from '../kit';
import type { SheetProps } from '../shell/sheets';
import { copy } from './copy';
import { validFrom, getLegalDoc, isApproved, isTable, legalParts, legalPlainText, missingFields, type Block as LegalBlock } from './index';
import './legal-sheet.css';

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

export default function LegalSheet({ params }: SheetProps<'legal'>) {
  const t = useT(copy);
  const locale = useLocale();
  const doc = getLegalDoc(params.doc, locale);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (params.section) box.current?.querySelector(`#ls-${CSS.escape(params.section)}`)?.scrollIntoView({ block: 'start' });
  }, [params.section]);

  const keep = async () => {
    const done = await copyLong(legalPlainText(doc));
    feel(done ? 'zgoda' : 'odmowa');
    say(t(done ? 'copied' : 'notCopied'), { at: 'top' });
  };
  const send = () =>
    shareFile({ text: legalPlainText(doc), mime: 'text/plain', name: `tapi-${doc.id}-${doc.version}`, title: doc.title }).catch(() => {
      feel('odmowa');
      say(t('notSent'), { at: 'top' });
    });
  return (
    <div ref={box} className="ls">
      <Word heading={2} height={104} label={doc.title} style={{ margin: '14px 76px 0 14px' }}>{t(params.doc)}</Word>
      <div style={{ padding: '0 16px 8px' }}>
        <Text kind="small">{validFrom(params.doc, locale)}</Text>
        {(!isApproved(params.doc) || missingFields().some(({ optional }) => !optional)) && <Text kind="small">{t('draft')}</Text>}
        {doc.locale !== locale && <Text kind="small">{t('polishOnly')}</Text>}
      </div>
      <div className="ls-short" data-tone="lemon" lang={doc.locale}>
        <h3 lang={locale}>{t('inShort')}</h3>
        {doc.short.map((line) => <p key={line}>{parts(line)}</p>)}
      </div>
      <div className="ls-text" data-tone="block" lang={doc.locale}>
        {doc.sections.map((section, i) => (
          <section key={section.id} id={`ls-${section.id}`}>
            <h3>{i + 1}. {section.title}</h3>
            {section.body.map((block, j) => <Paragraph key={j} block={block} />)}
          </section>
        ))}
      </div>
      <Line height={76}>
        <Block pad="16px 18px" onPress={() => void keep()}><Word align="middle" valign="middle">{t('copy')}</Word></Block>
        <Block pad="16px 18px" tone="active" onPress={() => void send()}><Word align="middle" valign="middle">{t('send')}</Word></Block>
      </Line>
    </div>
  );
}

/** What the bridge takes in one text; the clipboard of the web view itself takes any length. */
const BRIDGE_TEXT = 5_000;

async function copyLong(text: string): Promise<boolean> {
  try {
    if (text.length <= BRIDGE_TEXT) await copyText(text);
    else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyByHand(text);
  }
}

function copyByHand(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.append(field);
  field.select();
  const done = document.execCommand('copy');
  field.remove();
  return done;
}

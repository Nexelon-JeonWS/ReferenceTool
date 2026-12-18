// AI 답의 꾸밈 몇 가지만 그린다: ## 제목, - 목록, 1. 목록, **굵게**, `글자`, 웹 주소. 나머지는 글 그대로 둔다.
import { memo, type ReactNode } from 'react';

// 주소 뒤에 바로 붙은 조사(a.com에서)는 빼고, 한글 주소(/wiki/한국)는 넣는다
const LINK = String.raw`https?:\/\/(?:\([\w\-.~:/?#@!$&+,;=%]*\)|(?<=[/=_-])[가-힣]+|[\w\-.~:/?#@!$&+,;=%])+(?<=[\w/=&#%~)가-힣-])`;
const MARKS = new RegExp(String.raw`(\*\*(?=\S).*?[^\s*]\*\*|\`[^\`]+\`|${LINK})`, 'g');

const inline = (text: string): ReactNode[] =>
  text.split(MARKS).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith('**')) return <b key={i}>{inline(part.slice(2, -2))}</b>;
    if (part.startsWith('`')) return <code key={i} className="rounded bg-black/7 px-1 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
    return <a key={i} href={part} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">{part}</a>;
  });

/** 한 줄에서 꾸밈 글자를 뺀다. */
export const plain = (line: string): string =>
  line.replace(/^(## |\s*- )/, '').replace(MARKS, (part) => (part.startsWith('**') ? plain(part.slice(2, -2)) : part.startsWith('`') ? part.slice(1, -1) : part));

// 줄 끝의 \n은 화면에는 안 보이고, 글을 골라 댓글을 달 때 줄을 나눠 준다
function Line({ text }: { text: string }) {
  if (/^## ./.test(text)) return <h3 className="mt-1 text-base font-bold first:mt-0">{inline(text.slice(3))}{'\n'}</h3>;
  const [, space, mark, rest] = text.match(/^(\s*)(-|\d{1,2}\.) (.+)/) ?? [];
  if (!rest) return <div>{inline(text)}{'\n'}</div>;
  return (
    <div className="my-0.5 flex gap-1.5" style={{ paddingLeft: `${space.length / 2}em` }}>
      <span className="shrink-0">{mark === '-' ? '•' : mark}</span>
      <div className="min-w-0">{inline(rest)}{'\n'}</div>
    </div>
  );
}

export const AnswerText = memo(({ text }: { text: string }) => text.split('\n').map((line, i) => <Line key={i} text={line} />));

import { Handle, NodeResizer, Position, useViewportStore, type Node, type NodeProps } from '@xyflow/react';
import { cn } from 'cn';
import { memo, useState } from 'react';
import { board, colorOf, type Card, type Table } from '@/lib/board';
import { assetUrl } from '@/lib/files';
import { edit } from '@/lib/history';
import { CardComments } from './CardComments';
import { Editor } from './Editor';
import { LinkCard } from './LinkCard';
import { SectionCard } from './SectionCard';
import { SubBoardCard } from './SubBoardCard';
import { TableCard } from './TableCard';
import { FAR } from './view';

export type CardNode = Node<{ card: Card }, 'card'>;

const SHADOW = 'shadow-[0_1px_2px_rgb(0_0_0/8%),0_4px_12px_rgb(0_0_0/7%)]';
const LOOK = {
  note: `rounded-xl border border-(--line)/45 bg-(--fill) p-3.5 ${SHADOW}`,
  rect: 'grid place-items-center rounded-xl border-2 border-(--line) bg-white/60 p-3 text-center font-semibold text-(--ink)',
  ellipse: 'grid place-items-center rounded-[50%] border-2 border-(--line) bg-white/60 p-6 text-center font-semibold text-(--ink)',
  text: 'p-1 text-[30px] leading-tight font-bold text-(--ink)',
  image: `rounded-xl border bg-white ${SHADOW}`,
  link: `rounded-xl border bg-white ${SHADOW}`,
  section: 'rounded-2xl border-2 border-(--line)/50 bg-(--fill)/40',
  // 여러 장이 겹친 묶음처럼 보인다
  board: 'rounded-xl border-2 border-(--line) bg-(--fill) shadow-[6px_6px_0_-2px_#fff,6px_6px_0_0_var(--line),12px_12px_0_-2px_#fff,12px_12px_0_0_var(--line)]',
  table: `flex flex-col rounded-xl border-2 border-(--line) bg-white ${SHADOW}`,
};

/** 메모는 첫 줄을 제목으로 보인다. 한 줄뿐이면 그냥 글이다. */
function NoteText({ text }: { text: string }) {
  const [title, ...rest] = text.split('\n');
  if (!rest.join('').trim()) return text;
  return (
    <>
      <span className="text-[17px] leading-snug font-bold">{title}</span>
      {`\n${rest.join('\n')}`}
    </>
  );
}

export const CardNode = memo(({ id, data: { card }, selected }: NodeProps<CardNode>) => {
  const editing = board.use((s) => s.editing === id);
  const alone = board.use((s) => s.selected.length === 1);
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const { type, text, src } = card;
  const [broken, setBroken] = useState(''); // 다른 보드에서 복사해 온 카드의 그림은 여기 없을 수 있다
  // 멀리서 보면 작은 글 대신 제목만 크게 보인다. 크기가 안 흔들리게 원래 글은 자리만 남긴다
  const big = far && !editing && type !== 'text' && type !== 'image' && type !== 'table' && type !== 'link' && type !== 'section' && type !== 'board' && text.trim();

  return (
    <>
      <NodeResizer
        isVisible={selected && alone && !editing}
        minWidth={40}
        minHeight={type === 'text' ? 20 : 40}
        keepAspectRatio={type === 'image'}
        onResizeEnd={(_, size) => {
          const w = Math.round(size.width);
          // 그림 카드의 높이는 설명 글을 뺀 그림만의 높이다
          const h = type === 'image' ? Math.round((w * card.h) / card.w) : Math.round(size.height);
          edit([{ id, set: { x: Math.round(size.x), y: Math.round(size.y), w, h } }]);
        }}
      />
      <div
        data-color={colorOf(card)}
        data-type={type}
        className={cn(
          'relative h-full min-h-[inherit] w-full wrap-anywhere whitespace-pre-wrap',
          LOOK[type],
          selected && 'outline-2 outline-offset-2 outline-primary',
        )}
      >
        {type === 'image' &&
          (src && src !== broken ? (
            <img src={assetUrl(src)} alt={text || '그림'} draggable={false} onError={() => setBroken(src)} className="block min-h-10 w-full rounded-[inherit] bg-muted" />
          ) : (
            <p className="p-6 text-center text-muted-foreground">그림이 없어요</p>
          ))}
        {type === 'table' ? (
          <TableCard id={id} card={card as Table} far={far} />
        ) : type === 'section' ? (
          <SectionCard id={id} card={card} far={far} />
        ) : type === 'board' ? (
          <SubBoardCard id={id} card={card} far={far} />
        ) : type === 'link' && !editing ? (
          <LinkCard card={card} />
        ) : editing ? (
          <Editor id={id} card={card} className={cn(type === 'image' && 'px-3 py-2', type === 'link' && 'p-3', (type === 'rect' || type === 'ellipse') && 'text-center')} />
        ) : (
          text && (
            <div className={cn(type === 'image' && 'px-3 py-2 text-sm', big && 'invisible')}>
              {type === 'note' ? <NoteText text={text} /> : text}
            </div>
          )
        )}
        {big && (
          <div className={cn('absolute inset-0 flex overflow-hidden p-3 text-[27px] leading-tight font-bold text-(--ink)', type !== 'note' && 'items-center justify-center')}>
            <span className="line-clamp-4">{text.trim().split('\n')[0]}</span>
          </div>
        )}
        {!far && type !== 'text' && (
          <span className="pointer-events-none absolute -top-2.5 right-3 rounded-full border border-(--line)/50 bg-white px-1.5 text-[11px] leading-[18px] font-semibold text-(--ink)">
            {card.by === 'me' ? '나' : 'AI'}
          </span>
        )}
        <CardComments id={id} />
      </div>
      {[Position.Top, Position.Right, Position.Bottom, Position.Left].map((side) => (
        <Handle key={side} id={side} type="source" position={side} title="끌어서 다른 카드와 잇기" className={cn(type === 'section' && 'invisible')} />
      ))}
    </>
  );
});

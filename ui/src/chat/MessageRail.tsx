// 대화 빠른 이동: 내가 한 말마다 줄 하나. 올리면 내용이 보이고 누르면 그 말로 간다.
import { cn } from 'cn';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Message } from '@/lib/talk';
import { plain } from './AnswerText';

const PITCH = 10; // 줄 사이 간격
const TIGHT = 6; // 말이 많을 때 가장 좁은 간격

const getBox = () => document.getElementById('messages')!;
const getMine = () => [...getBox().querySelectorAll<HTMLElement>('[data-message=me]')];

/** 내 말과 그 답의 첫 줄 */
function toTurns(messages: Message[]) {
  const turns: { text: string; answer: string }[] = [];
  for (const { by, text, docs } of messages) {
    if (by === 'me') turns.push({ text: text || docs?.[0]?.name || '그림', answer: '' });
    else if (turns.length) turns.at(-1)!.answer ||= plain(text.trim().split('\n')[0]);
  }
  return turns;
}

export function MessageRail({ messages }: { messages: Message[] }) {
  const rail = useRef<HTMLElement>(null);
  const target = useRef<number | null>(null); // 누른 말의 자리. 가는 동안에는 지나가는 말을 표시하지 않는다
  const [size, setSize] = useState({ height: 0, scrollbar: 0 });
  const [current, setCurrent] = useState(0); // 지금 보고 있는 말
  const [open, setOpen] = useState<number | null>(null); // 내용을 보이는 줄

  useEffect(() => {
    const box = getBox();
    const look = () => {
      if (target.current !== null) return;
      const mine = getMine();
      const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 5;
      const line = box.getBoundingClientRect().top + 40;
      setCurrent(atBottom ? mine.length - 1 : Math.max(0, mine.findLastIndex((el) => el.getBoundingClientRect().top <= line)));
    };
    const arrive = () => {
      const to = target.current;
      target.current = null;
      if (to !== null && Math.abs(to - box.scrollTop) > 2) look(); // 가다가 다른 데로 스크롤했다
    };
    const watch = new ResizeObserver(() => {
      setSize({ height: box.clientHeight, scrollbar: box.offsetWidth - box.clientWidth });
      look();
    });
    watch.observe(box);
    box.addEventListener('scroll', look);
    box.addEventListener('scrollend', arrive);
    return () => {
      watch.disconnect();
      box.removeEventListener('scroll', look);
      box.removeEventListener('scrollend', arrive);
    };
  }, []);

  const turns = toTurns(messages);
  if (turns.length < 3) return null;
  const room = size.height * 0.6;
  const count = Math.max(1, Math.min(turns.length, Math.floor(room / TIGHT))); // 다 안 들어가면 이웃한 말을 한 줄로 합친다
  const pitch = Math.min(PITCH, room / count);
  const first = (line: number) => Math.ceil((line * turns.length) / count); // 그 줄의 첫 말
  const here = Math.min(count - 1, Math.floor((current * count) / turns.length));

  const go = (index: number) => {
    const box = getBox();
    const el = getMine()[index];
    const to = box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 16;
    const top = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, to));
    target.current = Math.abs(top - box.scrollTop) > 1 ? top : null;
    setCurrent(index);
    box.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    el.animate({ boxShadow: ['0 0 0 3px var(--primary)', '0 0 0 3px var(--primary)', '0 0 0 3px transparent'] }, 1800);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(null);
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = [...rail.current!.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) + step;
    rail.current!.querySelectorAll('button')[next]?.focus();
  };

  const shown = open === null ? null : turns[first(open)];
  const others = open === null ? 0 : first(open + 1) - first(open) - 1;
  return (
    <nav
      ref={rail}
      data-rail
      aria-label="내가 한 말로 가기"
      style={{ right: size.scrollbar }}
      className="absolute top-1/2 z-10 w-7 -translate-y-1/2 select-none"
      onKeyDown={onKeyDown}
      onPointerLeave={() => setOpen(null)}
      onBlur={() => setOpen(null)}
      onWheel={(e) => getBox().scrollBy(0, e.deltaY)}
    >
      {Array.from({ length: count }, (_, i) => {
        const far = open === null ? 9 : Math.abs(open - i);
        return (
          <button
            key={i}
            type="button"
            aria-label={turns[first(i)].text.slice(0, 80)}
            aria-current={i === here || undefined}
            tabIndex={i === here ? 0 : -1}
            style={{ height: pitch }}
            className="group/line flex w-full items-center justify-end pr-1 outline-none"
            onPointerEnter={(e) => e.buttons || setOpen(i)} // 글을 끌어 고르는 중에는 안 뜬다
            onFocus={() => setOpen(i)}
            onClick={() => go(first(i))}
          >
            <span
              style={{ width: far === 0 ? 22 : far === 1 ? 16 : 11 }}
              className={cn(
                'h-0.5 rounded-full transition-[width] motion-reduce:transition-none group-focus-visible/line:outline-2 group-focus-visible/line:outline-ring',
                i === here ? 'bg-primary' : far === 0 ? 'bg-foreground' : 'bg-muted-foreground/40',
              )}
            />
          </button>
        );
      })}
      {shown && (
        <div style={{ top: (open! + 0.5) * pitch }} className="pointer-events-none absolute right-full w-56 -translate-y-1/2 rounded-xl border bg-white p-3 text-sm shadow-lg break-keep wrap-anywhere">
          <p className="line-clamp-2 font-medium">{shown.text}</p>
          {shown.answer && <p className="mt-1 truncate text-muted-foreground">{shown.answer}</p>}
          {others > 0 && <p className="mt-1 text-xs text-muted-foreground">이어진 말 {others}개 더</p>}
        </div>
      )}
    </nav>
  );
}

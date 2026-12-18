// 대화창 왼쪽 가장자리를 끌어 폭을 바꾼다.
import { useLayoutEffect, useRef, useState } from 'react';

const KEY = 'chat-width';
const FIRST = 380;
const MIN = 300;
const MAX = 0.6; // 창 폭의 60%까지

function remembered() {
  try {
    return Number(localStorage.getItem(KEY)) || FIRST;
  } catch {
    return FIRST; // 저장소를 못 쓰는 브라우저
  }
}

export function ResizeHandle() {
  const handle = useRef<HTMLDivElement>(null);
  const grab = useRef<number | null>(null); // 잡았을 때의 커서 자리 + 폭
  const [width, setWidth] = useState(remembered);
  const panel = () => handle.current!.parentElement!;

  // 대화창의 폭만 바로 바꾼다. 상태로 넘기면 끄는 동안 말풍선을 모두 다시 그린다
  useLayoutEffect(() => {
    panel().style.width = `clamp(${MIN}px, ${width}px, ${MAX * 100}vw)`;
  }, [width]);

  const resize = (to: number) => {
    const next = Math.round(Math.max(MIN, Math.min(innerWidth * MAX, to)));
    setWidth(next);
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      // 기억만 못 할 뿐 폭은 바뀐다
    }
  };

  return (
    <div
      ref={handle}
      role="separator"
      aria-orientation="vertical"
      aria-label="대화창 폭"
      aria-valuenow={width}
      aria-valuemin={MIN}
      aria-valuemax={Math.round(innerWidth * MAX)}
      tabIndex={0}
      title="끌어서 폭 바꾸기, 두 번 누르면 처음 폭"
      className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 hover:after:bg-primary/60 focus-visible:after:bg-primary active:after:bg-primary"
      onMouseDown={(e) => e.preventDefault()} // 끄는 동안 글이 골라지지 않게
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = e.clientX + panel().offsetWidth;
      }}
      onPointerMove={(e) => {
        if (grab.current !== null) resize(grab.current - e.clientX);
      }}
      onLostPointerCapture={() => (grab.current = null)}
      onDoubleClick={() => resize(FIRST)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: 20, ArrowRight: -20 }[e.key];
        if (!step) return;
        e.preventDefault();
        resize(panel().offsetWidth + step);
      }}
    />
  );
}

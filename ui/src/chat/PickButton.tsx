// AI 답의 글을 끌어서 고르면 뜨는 [댓글] 단추.
import { MessageSquarePlus } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { addComment } from '@/lib/draft';
import { talk } from '@/lib/talk';

/** 끌어서 고른 글 중 AI 답에 든 부분. 고르다 답 밖으로 나가도 답 안쪽만 쓴다. */
export function pickedText() {
  const selection = getSelection();
  if (!selection || selection.isCollapsed) return '';
  const range = selection.getRangeAt(0);
  return [...document.querySelectorAll('[data-message=ai] [data-text]')]
    .filter((el) => range.intersectsNode(el))
    .map((el) => {
      const part = range.cloneRange();
      if (!el.contains(range.startContainer)) part.setStart(el, 0);
      if (!el.contains(range.endContainer)) part.setEnd(el, el.childNodes.length);
      return part.toString().trim();
    })
    .filter(Boolean)
    .join('\n');
}

export function PickButton() {
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<DOMRect | null>(null);

  useEffect(() => {
    let dragging = false;
    const place = () => setAt(!dragging && pickedText() ? getSelection()!.getRangeAt(0).getBoundingClientRect() : null);
    const down = (e: Event) => {
      dragging = !button.current?.contains(e.target as Node);
      place();
    };
    const up = () => {
      dragging = false;
      place();
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
    document.addEventListener('selectionchange', place);
    document.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      document.removeEventListener('selectionchange', place);
      document.removeEventListener('scroll', place, true);
    };
  }, []);

  useLayoutEffect(() => {
    const el = button.current;
    if (!at || !el) return;
    const box = document.getElementById('messages')!.getBoundingClientRect();
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    el.style.left = `${clamp(at.left, box.left + 8, box.right - el.offsetWidth - 44)}px`;
    el.style.top = `${clamp(at.top - el.offsetHeight - 6, box.top + 4, box.bottom - el.offsetHeight - 4)}px`;
  }, [at]);

  if (!at) return null;
  return (
    <Button
      ref={button}
      className="fixed z-20 shadow-lg"
      onMouseDown={(e) => e.preventDefault()} // 고른 글이 풀리지 않게
      onClick={() => {
        const quote = pickedText();
        addComment(); // 다른 글에 쓰던 의견이 있으면 먼저 쌓는다
        talk.set({ comment: { quote, note: '' } });
        setAt(null);
      }}
    >
      <MessageSquarePlus /> 댓글
    </Button>
  );
}

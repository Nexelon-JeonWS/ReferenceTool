import { Button } from '@/components/ui/button';
import { chatAction, type Message } from '@/lib/talk';

/** 답이 끝나기를 기다리는 말 */
export function Queue({ queue }: { queue: Message[] }) {
  return (
    <ul aria-label="기다리는 말" className="grid max-h-[12vh] grid-cols-1 gap-1.5 overflow-y-auto [scrollbar-width:thin] px-3 pb-3 empty:hidden">
      {queue.map(({ id, text, docs }, i) => (
        <li key={i} className="flex min-h-9 items-center gap-2 rounded-lg bg-[#fff7d9] py-1 pr-1 pl-3 text-sm">
          <span className="min-w-0 flex-1 truncate">다음: {text || docs?.[0]?.name || '그림'}</span>
          {id && <Button variant="ghost" size="sm" onClick={() => chatAction('unqueue', { id })}>빼기</Button>}
        </li>
      ))}
    </ul>
  );
}

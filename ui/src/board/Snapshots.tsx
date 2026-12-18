// 되돌아갈 지점: 지금 모습을 남기고, 남긴 때로 돌아간다.
import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { showStatus } from '@/lib/board';
import { message } from '@/lib/files';
import { clearHistory } from '@/lib/history';
import { loadBoard } from '@/lib/save';
import { ask } from '@/lib/server';

type Snapshot = { id: string; at: number; name: string; auto: boolean; count: number };

const DAY = 24 * 60 * 60 * 1000;

/** 방금, 5분 전, 오늘 오후 3:20, 어제 오후 3:20, 12월 3일 오후 3:20 */
function when(at: number) {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY);
  const day = ['오늘', '어제'][days] ?? new Date(at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  return `${day} ${new Date(at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`;
}

export function Snapshots({ close }: { close: () => void }) {
  const [list, setList] = useState<Snapshot[]>([]);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState(''); // 돌아갈지 묻는 중인 지점
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      showStatus(`되돌아갈 지점: ${message(err)}`);
    }
    setBusy(false);
  };
  useEffect(() => {
    run(async () => {
      const res = await fetch('/snapshots');
      if (!res.ok) throw new Error(await res.text());
      setList(await res.json());
    });
  }, []);

  const keep = () =>
    run(async () => {
      setList(await (await ask('/snapshots', { name })).json());
      setName('');
    });
  const restore = () =>
    run(async () => {
      await ask('/restore', { id: picked });
      await loadBoard();
      clearHistory(); // 앞의 되돌리기가 돌아온 카드를 옛 글로 덮지 않게
      close();
    });

  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">지금 모습 남기기</h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) keep();
        }}
      >
        <input
          aria-label="지점 이름"
          placeholder="이름 (안 써도 돼요)"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-lg border border-input px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <Button type="submit" disabled={busy}>남기기</Button>
      </form>
      {list.length > 0 && (
        <ul aria-label="되돌아갈 지점" className="-mx-1 grid max-h-72 overflow-y-auto [scrollbar-width:thin]">
          {list.map(({ id, at, name, auto, count }) => (
            <li key={id} className={cn('rounded-lg', picked === id && 'bg-accent')}>
              <button
                type="button"
                aria-expanded={picked === id}
                onClick={() => setPicked(picked === id ? '' : id)}
                className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <span className={cn('min-w-0 flex-1 truncate', auto ? 'text-muted-foreground' : 'font-medium')}>{name || when(at)}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {name && `${when(at)} · `}카드 {count}장
                </span>
              </button>
              {picked === id && (
                <div className="flex items-center gap-2 px-2 pb-2 text-sm">
                  <p className="flex-1">
                    이때로 돌아갈까요?
                    <br />
                    <span className="text-xs text-muted-foreground">지금 모습도 남겨 둬요</span>
                  </p>
                  <Button size="sm" disabled={busy} onClick={restore}>돌아가기</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

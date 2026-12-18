import { cn } from 'cn';
import type { Chat } from '@/lib/talk';

const when = (ms: number) =>
  new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** 주간과 5시간 사용량 */
export function Usage({ usage }: { usage: Chat['usage'] }) {
  return ([['주간', usage?.weekly], ['5시간', usage?.fiveHour]] as const).map(
    ([name, limit]) =>
      limit && (
        <span
          key={name}
          title={`${name} 사용량은 ${when(limit.resetsAt)}에 초기화돼요`}
          className={cn('flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground', limit.used >= 80 && 'font-bold text-destructive')}
        >
          {name} {Math.round(limit.used)}%
          <span className="h-1.5 w-10 overflow-hidden rounded-full bg-muted">
            <span className={cn('block h-full rounded-full bg-primary', limit.used >= 80 && 'bg-destructive')} style={{ width: `${limit.used}%` }} />
          </span>
        </span>
      ),
  );
}

import { useViewportStore } from '@xyflow/react';
import { cn } from 'cn';
import { ExternalLink } from 'lucide-react';
import { isLink } from '../../../model.mjs';
import { Button } from '@/components/ui/button';
import type { Card } from '@/lib/board';
import { assetUrl } from '@/lib/files';
import { FAR } from './view';

/** 링크 카드의 속: 그림, 제목, 사이트 이름, 열기 단추 */
export function LinkCard({ card: { url = '', text, src } }: { card: Card }) {
  const far = useViewportStore((s) => s.transform[2] < FAR);
  return (
    // 카드 높이에 맞춰 그림만 늘고 줄게, 속은 카드 높이를 밀지 않는다
    <div className="absolute inset-0 flex flex-col overflow-hidden rounded-[inherit]">
      {src && <img src={assetUrl(src)} alt="" draggable={false} className="min-h-0 w-full flex-1 bg-muted object-cover" />}
      <div className={cn('flex flex-col gap-1 p-3', !src && 'flex-1 justify-center')}>
        <b className={cn('line-clamp-2 shrink-0 leading-tight', far && 'text-[27px]')}>{text || url}</b>
        {!far && isLink(url) && (
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
            <span className="truncate">{new URL(url).hostname.replace(/^www\./, '')}</span>
            <Button
              variant="outline"
              size="xs"
              className="nodrag nopan text-foreground"
              title="새 탭으로 열기"
              onClick={() => open(url, '_blank', 'noopener,noreferrer')}
              onDoubleClick={(e) => e.stopPropagation()} // 제목 고치기가 열리지 않게
            >
              <ExternalLink /> 열기
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

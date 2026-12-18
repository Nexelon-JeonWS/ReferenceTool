import { FileText, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { setDraft } from '@/lib/draft';
import { assetUrl } from '@/lib/files';
import { talk } from '@/lib/talk';

/** 붙인 파일 하나. 누르면 빠진다. */
function Chip({ label, onRemove, children }: { label: string; onRemove: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={`${label} 빼기`} onClick={onRemove} className="relative flex max-w-full items-center gap-1.5 rounded-lg border bg-white text-sm hover:border-destructive">
      {children}
      <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-foreground text-white">
        <X className="size-3" />
      </span>
    </button>
  );
}

/** 할 말에 붙인 그림과 문서 */
export function Attachments() {
  const { images, docs } = talk.use((s) => s.draft);
  if (!images.length && !docs.length) return null;
  return (
    <div className="flex max-h-[16vh] flex-wrap items-center gap-2.5 overflow-y-auto [scrollbar-width:thin] pt-1.5 pr-1.5">
      {images.map((src) => (
        <Chip key={src} label="붙인 그림" onRemove={() => setDraft({ images: images.filter((other) => other !== src) })}>
          <img src={assetUrl(src)} alt="" className="h-14 rounded-lg" />
        </Chip>
      ))}
      {docs.map((doc) => (
        <Chip key={doc.src} label={doc.name} onRemove={() => setDraft({ docs: docs.filter((other) => other !== doc) })}>
          <FileText className="ml-2.5 size-4 shrink-0" />
          <span className="truncate py-1.5 pr-4">{doc.name}</span>
        </Chip>
      ))}
    </div>
  );
}

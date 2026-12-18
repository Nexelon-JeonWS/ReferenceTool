import { cn } from 'cn';
import { Check, Copy, FileText, Pencil } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { showStatus } from '@/lib/board';
import { startEdit } from '@/lib/draft';
import { assetUrl, message } from '@/lib/files';
import type { Message } from '@/lib/talk';
import { AnswerText } from './AnswerText';

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch (err) {
      showStatus(`복사하지 못했어요. (${message(err)})`);
    }
  };
  return (
    <Button variant="ghost" size="xs" onClick={copy}>
      {done ? <Check /> : <Copy />} {done ? '복사했어요' : '복사'}
    </Button>
  );
}

export function Bubble({ by, text, images = [], docs = [], canEdit }: Message & { canEdit: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('group/bubble flex max-w-[min(88%,640px)] flex-col', by === 'me' ? 'self-end' : 'self-start')}
    >
      <div
        data-message={by}
        className={cn('rounded-2xl px-3.5 py-2.5 leading-relaxed break-keep wrap-anywhere', by === 'me' ? 'rounded-br-md bg-[#fff0b3]' : 'rounded-bl-md bg-[#eaf2ff]')}
      >
        {images.map((src) => (
          <img key={src} src={assetUrl(src)} alt="붙인 그림" className="mb-2 max-h-48 max-w-full rounded-lg" />
        ))}
        {docs.map(({ src, name }) => (
          <p key={src} className="mb-2 flex items-center gap-1.5 rounded-lg border bg-white/80 px-2 py-1 text-sm">
            <FileText className="size-4 shrink-0" />
            <span className="truncate">{name}</span>
          </p>
        ))}
        <div data-text className="whitespace-pre-wrap">{by === 'ai' ? <AnswerText text={text} /> : text}</div>
      </div>
      <div className={cn('flex opacity-0 transition-opacity select-none group-hover/bubble:opacity-100 focus-within:opacity-100', by === 'me' && 'self-end')}>
        {text && <CopyButton text={text} />}
        {canEdit && (
          <Button variant="ghost" size="xs" onClick={startEdit}>
            <Pencil /> 고치기
          </Button>
        )}
      </div>
    </motion.div>
  );
}

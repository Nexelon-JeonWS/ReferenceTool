// 마지막 답 아래에 뜨는 단추.
import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { edit } from '@/lib/history';
import { say } from '@/lib/send';
import type { Message } from '@/lib/talk';

/** AI가 물은 것에 고르는 단추 */
export function Choices({ choices }: { choices: string[] }) {
  return (
    <div className="grid justify-items-start gap-1.5">
      {choices.map((choice) => (
        <Button
          key={choice}
          variant="outline"
          className="h-auto min-h-9 border-primary/40 py-1.5 text-left break-keep whitespace-normal text-accent-foreground hover:bg-accent"
          onClick={() => say(choice)}
        >
          {choice}
        </Button>
      ))}
    </div>
  );
}

export function UndoCards({ undo }: { undo: NonNullable<Message['undo']> }) {
  const [done, setDone] = useState(false);
  const run = () => {
    edit(undo);
    setDone(true);
  };
  return (
    <Button variant="outline" className="self-start" disabled={done} onClick={run}>
      <Undo2 /> 카드 {undo.length}장 바꾼 것 되돌리기
    </Button>
  );
}

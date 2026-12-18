// 기획서로 내보내기: 쓴 파일의 길을 보여 준다.
import { Check, Copy, FileText } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { showStatus } from '@/lib/board';
import { message } from '@/lib/files';
import { ask } from '@/lib/server';

export function Export() {
  const [path, setPath] = useState('');
  const [copied, setCopied] = useState(false);

  const write = async () => {
    try {
      setPath(await (await ask('/export')).text());
      setCopied(false);
    } catch (err) {
      showStatus(`기획서: ${message(err)}`);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(path);
      setCopied(true);
    } catch (err) {
      showStatus(`복사하지 못했어요. (${message(err)})`);
    }
  };

  return (
    <section className="grid gap-2">
      <Button variant="outline" onClick={write}>
        <FileText /> 기획서로 내보내기
      </Button>
      {path && (
        <div className="flex items-center gap-2 rounded-lg bg-muted py-1.5 pr-1.5 pl-2.5 text-sm">
          <span role="status" className="min-w-0 flex-1 wrap-anywhere select-text">{path}</span>
          <Button variant="outline" size="sm" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? '복사했어요' : '복사'}
          </Button>
        </div>
      )}
    </section>
  );
}

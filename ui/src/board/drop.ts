import { useReactFlow, type XYPosition } from '@xyflow/react';
import { useEffect, type RefObject } from 'react';
import { showStatus } from '@/lib/board';
import { addCard } from '@/lib/cards';
import { attachFiles } from '@/lib/chat';
import { message, upload } from '@/lib/files';

/** 붙여넣거나 끌어다 놓은 파일: 보드에 놓은 그림은 카드로 놓고, 나머지는 할 말에 붙인다. */
export function useFiles(stage: RefObject<HTMLDivElement | null>) {
  const flow = useReactFlow();
  useEffect(() => {
    async function addFiles(files: File[], target: EventTarget | null, screen: XYPosition) {
      const inChat = (target as Element).closest('#chat');
      const forBoard = (file: File) => file.type.startsWith('image/') && !inChat;
      attachFiles(files.filter((file) => !forBoard(file)));
      let point = flow.screenToFlowPosition(screen);
      try {
        for (const file of files.filter(forBoard)) {
          const { width, height } = await createImageBitmap(file);
          const scale = Math.min(1, 360 / width);
          const w = Math.round(width * scale);
          const h = Math.round(height * scale);
          const src = await upload(file);
          addCard({ type: 'image', src, w, h, x: Math.round(point.x - w / 2), y: Math.round(point.y - h / 2) });
          point = { x: point.x + 30, y: point.y + 30 }; // 여러 장이면 조금씩 비껴 놓는다
        }
      } catch (err) {
        showStatus(`그림을 넣지 못했어요. (${message(err)})`);
      }
    }
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      // 엑셀 등에서 복사하면 글과 그림이 같이 온다. 글을 쓰던 중이면 글을 붙인다
      if (!files.length || ((e.target as Element).closest('textarea') && e.clipboardData!.types.includes('text/plain'))) return;
      e.preventDefault();
      const box = stage.current!.getBoundingClientRect();
      addFiles(files, e.target, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
    };
    // 막지 않으면 놓은 파일로 페이지가 넘어간다
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      addFiles([...e.dataTransfer.files], e.target, { x: e.clientX, y: e.clientY });
    };
    addEventListener('paste', paste);
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('paste', paste);
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
    };
  }, [flow, stage]);
}

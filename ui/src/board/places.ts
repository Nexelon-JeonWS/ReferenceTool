// 보드마다 보던 자리. 처음 들어간 보드는 카드가 다 보이게 맞추고, 다시 오면 떠날 때 보던 자리로 돌아온다.
import { getViewportForBounds, useReactFlow, type Viewport } from '@xyflow/react';
import { useRef, type RefObject } from 'react';
import { FIT } from './view';

export function usePlaces(stage: RefObject<HTMLDivElement | null>) {
  const flow = useReactFlow();
  const places = useRef(new Map<string | null, Viewport>());
  const now = useRef<string | null>(null);
  const fitting = useRef(false);
  return {
    /** at 보드의 자리로 간다. 이미 그 보드면 false. */
    goTo(at: string | null, isEmpty: boolean) {
      if (at === now.current) return false;
      places.current.set(now.current, flow.getViewport());
      now.current = at;
      const place = places.current.get(at);
      fitting.current = !place && !isEmpty;
      flow.setViewport(place ?? { x: 0, y: 0, zoom: 1 });
      return true;
    },
    /** 글이 길면 카드가 늘어나서, 카드 크기를 잰 뒤에(화면에 나오기 전이다) 맞춘다. */
    fitMeasured(ids: string[]) {
      if (!fitting.current) return;
      fitting.current = false;
      const { width, height } = stage.current!.getBoundingClientRect();
      flow.setViewport(getViewportForBounds(flow.getNodesBounds(ids), width, height, 0.1, FIT.maxZoom, FIT.padding));
    },
  };
}

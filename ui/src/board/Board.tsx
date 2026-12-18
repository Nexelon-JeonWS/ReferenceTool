import {
  Background, ConnectionMode, MiniMap, ReactFlow, SelectionMode, ViewportPortal,
  useReactFlow, type EdgeChangeset, type NodeChangeset, type OnConnectEnd, type XYPosition,
} from '@xyflow/react';
import { cn } from 'cn';
import { useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { board, colorOf, isCard, newId, select, startEditing } from '@/lib/board';
import { edit } from '@/lib/history';
import { cardsIn, enter } from '@/lib/subboards';
import { CardNode } from './CardNode';
import { useClipboard } from './clipboard';
import { useDrawing } from './drawing';
import { useFiles } from './drop';
import { useKeys } from './keys';
import { LineEdge } from './LineEdge';
import { useMoving } from './moving';
import { HEX, toEdges, toNodes } from './nodes';
import { usePlaces } from './places';
import { SelectionBar } from './SelectionBar';
import { cellAt } from './TableCard';
import { FIT } from './view';

const nodeTypes = { card: CardNode };
const edgeTypes = { line: LineEdge };

const isSection = (id: string) => board.get().cards[id]?.type === 'section';

function pick(changes: { id: string; selected: boolean }[]) {
  if (!changes.length) return;
  const next = new Set(board.get().selected);
  for (const { id, selected } of changes) {
    if (selected) next.add(id);
    else next.delete(id);
  }
  select([...next]);
}

// 탭 키로 카드에 가면 그 카드를 고른다
function pickFocused({ target }: FocusEvent) {
  const el = target as HTMLElement;
  const { id } = el.dataset;
  if (id && el.matches('.react-flow__node:focus-visible, .react-flow__edge:focus-visible') && !board.get().selected.includes(id)) select([id]);
}

export function Board() {
  const stage = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const all = board.use((s) => s.cards);
  const at = board.use((s) => s.at);
  const cards = useMemo(() => cardsIn(all, at), [all, at]);
  const selected = board.use((s) => s.selected);
  const editing = board.use((s) => s.editing);
  const tool = board.use((s) => s.tool);
  const [nodes, setNodes] = useState(() => toNodes(cards, [], null, []));
  const edges = useMemo(() => toEdges(cards, selected), [cards, selected]);
  const move = useMoving(setNodes);
  const places = usePlaces(stage);
  const boxStart = useRef<XYPosition | null>(null); // 끌어서 여러 개 고르는 중이면 시작한 곳
  const [connecting, setConnecting] = useState(false);
  const { drawing, startDrawing } = useDrawing();
  useFiles(stage);
  useKeys();
  useClipboard(stage);
  // 화면에 나오기 전에 바꿔야 드나들 때 옛 카드가 번쩍이지 않는다
  useLayoutEffect(() => {
    const entered = places.goTo(at, !Object.values(cards).some(isCard));
    setNodes((old) => entered
      ? toNodes(cards, selected, editing, []).map((n) => ({ ...n, initialHeight: undefined })) // 늘어난 높이를 잴 때까지 숨긴다
      : toNodes(cards, selected, editing, old));
    // AI가 다른 보드로 옮긴 카드를 고른 채로 두면 안 보이는 카드가 지워질 수 있다
    const shown = selected.filter((id) => cards[id] || id === editing);
    if (shown.length < selected.length) select(shown);
  }, [cards, at, selected, editing]);

  const onNodesChange = (changes: NodeChangeset<CardNode>) => {
    // 구역 안에서 카드를 여러 개 고를 때 닿은 구역까지 골라지지 않게 한다
    pick(changes.getByType('select').filter((c) => !(boxStart.current && c.selected && isSection(c.id))));
    // 크기를 줄이는 동안에는 원래 높이가 막지 않게 한다
    setNodes((old) => changes.applyTo(old).map((n) => (n.resizing ? { ...n, style: { ...n.style, minHeight: 0 } } : n)));
    move(changes);
    if (changes.getByType('dimensions').length) places.fitMeasured(nodes.map((n) => n.id));
  };

  const pointAt = (e: MouseEvent) => flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
  // 구역은 통째로 둘러쌌을 때만 고른다
  const endBox = (e: MouseEvent) => {
    const [a, b] = [boxStart.current!, pointAt(e)];
    boxStart.current = null;
    const around = Object.entries(cards).filter(([, c]) =>
      isCard(c) && c.type === 'section' && c.x >= Math.min(a.x, b.x) && c.y >= Math.min(a.y, b.y) && c.x + c.w <= Math.max(a.x, b.x) && c.y + c.h <= Math.max(a.y, b.y));
    if (around.length) select([...new Set([...board.get().selected, ...around.map(([id]) => id)])]);
  };

  const onConnectEnd: OnConnectEnd = (e, { fromNode, toNode }) => {
    setConnecting(false);
    const at = 'changedTouches' in e ? e.changedTouches[0] : e;
    // 점에 딱 맞추지 않고 카드 위에 놓아도 잇는다
    const to = toNode?.id ?? document.elementFromPoint(at.clientX, at.clientY)?.closest<HTMLElement>('.react-flow__node')?.dataset.id;
    const from = fromNode?.id;
    if (!from || !to || from === to) return;
    if (Object.values(board.get().cards).some((c) => c.type === 'line' && c.from === from && c.to === to)) return;
    const id = newId();
    edit([{ id, set: { type: 'line', by: 'me', from, to, text: '', color: null } }]);
    select([id]);
  };

  const placing = tool !== 'select' && tool !== 'box';
  return (
    <div
      ref={stage}
      className={cn('@container h-full', placing && 'placing', connecting && 'connecting')}
      onPointerDownCapture={(e) => {
        if (!(e.target as Element).closest('textarea')) getSelection()!.empty(); // 대화창에서 고른 글이 남아 있으면 카드 단축키가 막힌다
        startDrawing(e);
      }}
      onFocusCapture={pickFocused}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={(changes: EdgeChangeset<LineEdge>) => pick(changes.getByType('select'))}
        onSelectionStart={(e) => (boxStart.current = pointAt(e))}
        onSelectionEnd={endBox}
        onNodeDoubleClick={(e, { id, data }) => {
          if (data.card.type !== 'board') startEditing(id, cellAt(e.target as Element));
          else if (!(e.target as Element).closest('textarea')) enter(id); // 이름을 고치는 중이면 낱말을 고르는 것이다
        }}
        onEdgeDoubleClick={(_, { id }) => startEditing(id)}
        onConnectStart={() => setConnecting(true)}
        onConnectEnd={onConnectEnd}
        connectionMode={ConnectionMode.Loose}
        connectionRadius={30}
        connectionLineStyle={{ stroke: 'var(--primary)', strokeWidth: 2.5 }}
        nodesDraggable={!placing}
        nodeDragThreshold={4} // 손떨림은 클릭으로 본다
        elementsSelectable={!placing}
        nodesConnectable={!placing}
        panOnDrag={tool === 'select' ? [0, 1] : [1]}
        selectionOnDrag={tool === 'box'}
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
        deleteKeyCode={null}
        disableKeyboardA11y
        zoomOnDoubleClick={false}
        elevateNodesOnSelect={false}
        zIndexMode="manual"
        minZoom={0.1}
        maxZoom={4}
        fitView
        fitViewOptions={{ ...FIT, duration: 0 }}
        forceColorMode="light"
      >
        <Background gap={24} size={1.5} />
        {drawing && (
          <ViewportPortal>
            <div
              className="absolute rounded-xl border-2 border-dashed border-primary bg-primary/10"
              style={{ transform: `translate(${drawing.x}px, ${drawing.y}px)`, width: drawing.w, height: drawing.h }}
            />
          </ViewportPortal>
        )}
        {nodes.length > 0 && (
          <MiniMap<CardNode>
            pannable
            zoomable
            ariaLabel="작은 지도"
            nodeColor={({ data }) => HEX[colorOf(data.card)] + (data.card.type === 'section' ? '33' : '')}
            nodeBorderRadius={12}
            style={{ width: 160, height: 110 }}
            // 도구 막대와 안 겹치게 그 위에 둔다. 좁으면 막대가 두 줄이 된다
            className="mb-[92px]! @max-[766px]:mb-[122px]! overflow-hidden rounded-xl border shadow-md"
          />
        )}
      </ReactFlow>
      <SelectionBar nodes={nodes} />
      {!nodes.length && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center pb-24 text-center text-muted-foreground">
          <p>
            <b className="mb-1 block text-xl text-foreground">빈 보드예요</b>
            아래에서 메모를 고르고 보드를 누르거나, 오른쪽에서 AI에게 말해 보세요.
          </p>
        </div>
      )}
    </div>
  );
}

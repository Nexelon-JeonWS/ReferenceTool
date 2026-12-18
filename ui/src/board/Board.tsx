import {
  Background, ConnectionMode, MiniMap, ReactFlow, SelectionMode, ViewportPortal,
  type EdgeChangeset, type NodeChangeset, type OnConnectEnd,
} from '@xyflow/react';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { board, colorOf, isCard, newId, select, startEditing } from '@/lib/board';
import { edit } from '@/lib/history';
import { CardNode } from './CardNode';
import { useDrawing } from './drawing';
import { useFiles } from './drop';
import { useKeys } from './keys';
import { LineEdge } from './LineEdge';
import { HEX, toEdges, toNodes } from './nodes';
import { SelectionBar } from './SelectionBar';
import { cellAt } from './TableCard';
import { FIT } from './view';

const nodeTypes = { card: CardNode };
const edgeTypes = { line: LineEdge };
function pick(changes: { id: string; selected: boolean }[]) {
  if (!changes.length) return;
  const next = new Set(board.get().selected);
  for (const { id, selected } of changes) {
    if (selected) next.add(id);
    else next.delete(id);
  }
  select([...next]);
}

const saveMoved = (moved: CardNode[]) =>
  edit(moved.flatMap(({ id, position }) => {
    const c = board.get().cards[id];
    const set = { x: Math.round(position.x), y: Math.round(position.y) };
    return isCard(c) && (c.x !== set.x || c.y !== set.y) ? [{ id, set }] : [];
  }));

// 탭 키로 카드에 가면 그 카드를 고른다
function pickFocused({ target }: FocusEvent) {
  const el = target as HTMLElement;
  const { id } = el.dataset;
  if (id && el.matches('.react-flow__node:focus-visible, .react-flow__edge:focus-visible') && !board.get().selected.includes(id)) select([id]);
}

export function Board() {
  const stage = useRef<HTMLDivElement>(null);
  const cards = board.use((s) => s.cards);
  const selected = board.use((s) => s.selected);
  const editing = board.use((s) => s.editing);
  const tool = board.use((s) => s.tool);
  const [nodes, setNodes] = useState(() => toNodes(cards, [], null, []));
  const edges = useMemo(() => toEdges(cards, selected), [cards, selected]);
  const [connecting, setConnecting] = useState(false);
  const { drawing, startDrawing } = useDrawing();
  useFiles(stage);
  useKeys();
  useEffect(() => setNodes((old) => toNodes(cards, selected, editing, old)), [cards, selected, editing]);

  const onNodesChange = (changes: NodeChangeset<CardNode>) => {
    pick(changes.getByType('select'));
    // 크기를 줄이는 동안에는 원래 높이가 막지 않게 한다
    setNodes((old) => changes.applyTo(old).map((n) => (n.resizing ? { ...n, style: { minHeight: 0 } } : n)));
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
      className={cn('h-full', placing && 'placing', connecting && 'connecting')}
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
        onNodeDragStop={(_, __, moved) => saveMoved(moved)}
        onSelectionDragStop={(_, moved) => saveMoved(moved)}
        onNodeDoubleClick={(e, { id }) => startEditing(id, cellAt(e.target as Element))}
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
            nodeColor={({ data }) => HEX[colorOf(data.card)]}
            nodeBorderRadius={12}
            style={{ width: 160, height: 110, marginBottom: 92 }} // 좁은 창에서 도구 막대와 안 겹치게 그 위에 둔다
            className="overflow-hidden rounded-xl border shadow-md"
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

import React, { useEffect, useMemo, useState } from 'react';
import ReactFlow, { Background, Controls, Edge, MiniMap, Node } from 'reactflow';

type LootType = 'error' | 'data' | 'success';

interface SessionNode {
  id: string;
  command: string;
  output_summary: string;
  loot_type: LootType;
}

interface SessionEdge {
  id: string;
  source: string;
  target: string;
  action: string;
}

interface SessionGraph {
  nodes: SessionNode[];
  edges: SessionEdge[];
}

const EMPTY_GRAPH: SessionGraph = { nodes: [], edges: [] };

const lootStyles: Record<LootType, { background: string; border: string }> = {
  error: { background: '#3b1f2b', border: '#ff6b6b' },
  data: { background: '#1f2c3b', border: '#4dabf7' },
  success: { background: '#1f3b2f', border: '#51cf66' },
};

const lootMiniMap = {
  error: '#ff6b6b',
  data: '#4dabf7',
  success: '#51cf66',
};

const buildNodes = (graph: SessionGraph): Node[] =>
  graph.nodes.map((node, index) => {
    const style = lootStyles[node.loot_type] ?? lootStyles.data;
    return {
      id: node.id,
      data: {
        loot_type: node.loot_type,
        label: (
          <div className="node-card">
            <div className="node-command">{node.command || 'unknown command'}</div>
            <div className="node-summary">{node.output_summary}</div>
          </div>
        ),
      },
      position: {
        x: index * 280,
        y: 100,
      },
      style: {
        background: style.background,
        border: `1px solid ${style.border}`,
        borderRadius: 10,
        color: '#e6edf3',
        padding: 10,
        width: 240,
        boxShadow: '0 8px 20px rgba(0, 0, 0, 0.35)',
      },
    };
  });

const buildEdges = (graph: SessionGraph): Edge[] =>
  graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    type: 'smoothstep',
    animated: true,
    label: edge.action,
  }));

export default function App(): JSX.Element {
  const [graph, setGraph] = useState<SessionGraph>(EMPTY_GRAPH);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const message = event.data as { type?: string; graph?: SessionGraph };
      if (message?.type === 'graph-update' && message.graph) {
        setGraph(message.graph);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const nodes = useMemo(() => buildNodes(graph), [graph]);
  const edges = useMemo(() => buildEdges(graph), [graph]);

  return (
    <div className="cartographer-shell">
      <header className="cartographer-header">
        <div className="cartographer-title">The Cartographer</div>
        <div className="cartographer-subtitle">
          Trace the dungeon of commands, prompts, and loot.
        </div>
      </header>
      <div className="cartographer-map">
        <ReactFlow nodes={nodes} edges={edges} fitView>
          <Background color="#2f3b4a" gap={24} />
          <MiniMap
            nodeColor={(node) => {
              const lootType = (node.data as { loot_type?: LootType })?.loot_type;
              if (!lootType) {
                return '#4dabf7';
              }
              return lootMiniMap[lootType];
            }}
            nodeStrokeWidth={2}
          />
          <Controls />
        </ReactFlow>
      </div>
    </div>
  );
}

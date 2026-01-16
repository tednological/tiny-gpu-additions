import { TerminalExecutionBlock } from './TerminalListener';

export type LootType = 'error' | 'data' | 'success';

export interface SessionNode {
  id: string;
  command: string;
  output_summary: string;
  loot_type: LootType;
  raw_output: string;
  timestamp: number;
}

export interface SessionEdge {
  id: string;
  source: string;
  target: string;
  action: string;
}

export interface SessionGraph {
  nodes: SessionNode[];
  edges: SessionEdge[];
}

export interface DungeonSummary {
  summary: string;
  lootType: LootType;
}

export interface DungeonMasterAI {
  summarize(block: TerminalExecutionBlock): Promise<DungeonSummary>;
}

export class HeuristicDungeonMaster implements DungeonMasterAI {
  async summarize(block: TerminalExecutionBlock): Promise<DungeonSummary> {
    const lootType = detectLootType(block.output);
    const command = block.command || 'an unknown ritual';
    const outcome = buildOutcome(lootType, block.output);
    return {
      summary: `The adventurer invoked "${command}". ${outcome}`,
      lootType,
    };
  }
}

export class GameLoop {
  private readonly graph: SessionGraph = { nodes: [], edges: [] };
  private lastNodeId: string | undefined;
  private sequence = 0;

  constructor(private readonly narrator: DungeonMasterAI) {}

  getGraph(): SessionGraph {
    return this.graph;
  }

  async ingest(block: TerminalExecutionBlock): Promise<SessionGraph> {
    const summary = await this.narrator.summarize(block);
    const nodeId = this.nextId('room');

    const node: SessionNode = {
      id: nodeId,
      command: block.command || 'unknown command',
      output_summary: truncate(summary.summary, 220),
      loot_type: summary.lootType,
      raw_output: block.output,
      timestamp: block.timestamp,
    };

    this.graph.nodes.push(node);

    if (this.lastNodeId) {
      this.graph.edges.push({
        id: this.nextId('edge'),
        source: this.lastNodeId,
        target: nodeId,
        action: node.command,
      });
    }

    this.lastNodeId = nodeId;
    return this.graph;
  }

  private nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}-${this.sequence}`;
  }
}

const ERROR_KEYWORDS = [
  'error',
  'failed',
  'exception',
  'traceback',
  'fatal',
  'cannot',
  'not found',
];

function detectLootType(output: string): LootType {
  const normalized = output.toLowerCase();
  if (!normalized.trim()) {
    return 'success';
  }
  if (ERROR_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return 'error';
  }
  return 'data';
}

function buildOutcome(lootType: LootType, output: string): string {
  switch (lootType) {
    case 'error':
      return 'The path is blocked by hostile errors.';
    case 'data':
      return output.trim()
        ? 'A trove of output spills into the corridor.'
        : 'The room hums with quiet data.';
    case 'success':
    default:
      return 'Silence follows; the room yields without protest.';
  }
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 1)}…`;
}

import * as vscode from 'vscode';

export interface TerminalExecutionBlock {
  terminalId: number;
  command: string;
  output: string;
  prompt: string;
  raw: string;
  timestamp: number;
}

export interface TerminalDataListenerOptions {
  debounceMs?: number;
  maxBufferLength?: number;
  promptPatterns?: RegExp[];
}

interface TerminalBufferState {
  buffer: string;
  lastPromptLineIndex: number;
  debounceHandle?: NodeJS.Timeout;
}

const DEFAULT_PROMPTS = [
  /^PS [^>]*>\s*$/,
  /^>>> \s*$/,
  /^.{0,120}[$#>]\s*$/,
];

export class TerminalDataListener implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<TerminalExecutionBlock>();
  readonly onDidDetectBlock = this.emitter.event;

  private readonly buffers = new Map<number, TerminalBufferState>();
  private readonly terminalIds = new WeakMap<vscode.Terminal, number>();
  private nextTerminalId = 1;
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly debounceMs: number;
  private readonly maxBufferLength: number;
  private readonly promptPatterns: RegExp[];

  constructor(options: TerminalDataListenerOptions = {}) {
    this.debounceMs = options.debounceMs ?? 200;
    this.maxBufferLength = options.maxBufferLength ?? 50_000;
    this.promptPatterns = options.promptPatterns ?? DEFAULT_PROMPTS;

    this.subscriptions.push(
      vscode.window.onDidWriteTerminalData((event) => this.onData(event)),
    );
  }

  dispose(): void {
    for (const state of this.buffers.values()) {
      if (state.debounceHandle) {
        clearTimeout(state.debounceHandle);
      }
    }
    this.subscriptions.forEach((sub) => sub.dispose());
    this.emitter.dispose();
    this.buffers.clear();
  }

  private onData(event: vscode.TerminalDataWriteEvent): void {
    const terminalId = this.getTerminalId(event.terminal);
    const state = this.getState(terminalId);

    state.buffer += event.data;
    if (state.buffer.length > this.maxBufferLength) {
      state.buffer = state.buffer.slice(-this.maxBufferLength);
    }

    if (state.debounceHandle) {
      clearTimeout(state.debounceHandle);
    }

    state.debounceHandle = setTimeout(() => {
      state.debounceHandle = undefined;
      this.flushBuffer(terminalId);
    }, this.debounceMs);
  }

  private getTerminalId(terminal: vscode.Terminal): number {
    const existing = this.terminalIds.get(terminal);
    if (existing) {
      return existing;
    }
    const nextId = this.nextTerminalId++;
    this.terminalIds.set(terminal, nextId);
    return nextId;
  }

  private getState(terminalId: number): TerminalBufferState {
    const existing = this.buffers.get(terminalId);
    if (existing) {
      return existing;
    }
    const created = { buffer: '', lastPromptLineIndex: -1 } satisfies TerminalBufferState;
    this.buffers.set(terminalId, created);
    return created;
  }

  private flushBuffer(terminalId: number): void {
    const state = this.buffers.get(terminalId);
    if (!state) {
      return;
    }

    const sanitized = stripAnsi(state.buffer);
    const lines = sanitized.split(/\r?\n/);
    let lastPromptIndex = state.lastPromptLineIndex;

    for (let i = Math.max(0, lastPromptIndex + 1); i < lines.length; i += 1) {
      if (this.isPromptLine(lines[i])) {
        if (lastPromptIndex >= 0) {
          const blockLines = lines.slice(lastPromptIndex + 1, i);
          const raw = blockLines.join('\n').trim();
          if (raw.length > 0) {
            const { command, output } = this.extractCommandAndOutput(blockLines);
            this.emitter.fire({
              terminalId,
              command,
              output,
              prompt: lines[i],
              raw,
              timestamp: Date.now(),
            });
          }
        }
        lastPromptIndex = i;
      }
    }

    if (lastPromptIndex >= 0) {
      state.buffer = lines.slice(lastPromptIndex).join('\n');
      state.lastPromptLineIndex = 0;
    } else {
      state.buffer = lines.join('\n');
      state.lastPromptLineIndex = lastPromptIndex;
    }
  }

  private isPromptLine(line: string): boolean {
    const trimmed = line.trimEnd();
    return this.promptPatterns.some((pattern) => pattern.test(trimmed));
  }

  private extractCommandAndOutput(lines: string[]): { command: string; output: string } {
    if (lines.length === 0) {
      return { command: '', output: '' };
    }
    const [firstLine, ...rest] = lines;
    const command = this.stripPromptPrefix(firstLine ?? '').trim();
    return {
      command,
      output: rest.join('\n').trimEnd(),
    };
  }

  private stripPromptPrefix(line: string): string {
    const trimmed = line.trim();
    const powerShellMatch = trimmed.match(/^PS [^>]*>\s*(.*)$/);
    if (powerShellMatch) {
      return powerShellMatch[1];
    }
    const unixMatch = trimmed.match(/^[^$#>]*[$#>]\s*(.*)$/);
    if (unixMatch) {
      return unixMatch[1];
    }
    return trimmed;
  }
}

const ANSI_ESCAPE = /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;

function stripAnsi(value: string): string {
  return value.replace(ANSI_ESCAPE, '');
}

import { mergeProjectChanges } from './change.js';
import type { ProjectCommand } from './commands.js';

export interface ProjectHistorySnapshot {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  undoDepth: number;
  redoDepth: number;
}

interface TimedCommand {
  command: ProjectCommand;
  committedAt: number;
}

type HistoryListener = (snapshot: ProjectHistorySnapshot) => void;

function coalesceCommands(
  previous: ProjectCommand,
  next: ProjectCommand,
): ProjectCommand {
  return {
    label: next.label,
    change: mergeProjectChanges(previous.change, next.change),
    coalesceKey: next.coalesceKey,
    coalesceWindowMs: next.coalesceWindowMs,
    apply: next.apply,
    revert: previous.revert,
  };
}

export class ProjectHistory {
  private readonly undoStack: TimedCommand[] = [];
  private readonly redoStack: TimedCommand[] = [];
  private readonly listeners = new Set<HistoryListener>();

  constructor(private readonly limit = 100) {
    if (!Number.isInteger(limit) || limit < 1)
      throw new Error('Project history limit must be a positive integer.');
  }

  snapshot(): ProjectHistorySnapshot {
    return {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoLabel: this.undoStack.at(-1)?.command.label ?? null,
      redoLabel: this.redoStack.at(-1)?.command.label ?? null,
      undoDepth: this.undoStack.length,
      redoDepth: this.redoStack.length,
    };
  }

  subscribe(listener: HistoryListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  push(command: ProjectCommand, committedAt: number): void {
    this.redoStack.length = 0;
    const previous = this.undoStack.at(-1);
    if (
      command.coalesceKey !== null &&
      previous?.command.coalesceKey === command.coalesceKey &&
      committedAt - previous.committedAt <= command.coalesceWindowMs
    ) {
      previous.command = coalesceCommands(previous.command, command);
      previous.committedAt = committedAt;
    } else {
      this.undoStack.push({ command, committedAt });
      if (this.undoStack.length > this.limit) this.undoStack.shift();
    }
    this.emit();
  }

  undo(): ProjectCommand | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    this.redoStack.push(entry);
    this.emit();
    return entry.command;
  }

  redo(): ProjectCommand | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    this.undoStack.push(entry);
    this.emit();
    return entry.command;
  }

  clear(): void {
    if (this.undoStack.length === 0 && this.redoStack.length === 0) return;
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.emit();
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}

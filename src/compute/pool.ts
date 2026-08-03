import {
  executeComputeTask,
  type ComputeRequest,
  type ComputeResponse,
  type ComputeTaskKind,
  type ComputeTaskMap,
} from './tasks.js';

interface PendingTask<Kind extends ComputeTaskKind = ComputeTaskKind> {
  id: number;
  kind: Kind;
  input: ComputeTaskMap[Kind]['input'];
  transfer: Transferable[];
  resolve: (output: ComputeTaskMap[Kind]['output']) => void;
  reject: (error: Error) => void;
}

interface WorkerSlot {
  worker: Worker;
  task: PendingTask | null;
}

function defaultPoolSize(): number {
  const logicalProcessors = typeof navigator === 'undefined'
    ? 1
    : Math.max(1, navigator.hardwareConcurrency || 1);
  return Math.max(1, Math.min(4, logicalProcessors - 1 || 1));
}

export class ComputeWorkerPool {
  private readonly slots: WorkerSlot[] = [];
  private readonly queue: PendingTask[] = [];
  private nextId = 1;
  private disposed = false;

  constructor(size = defaultPoolSize()) {
    if (typeof Worker === 'undefined') return;
    for (let index = 0; index < Math.max(1, Math.floor(size)); index++) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url), {
        type: 'module',
        name: `painterly-compute-${index + 1}`,
      });
      const slot: WorkerSlot = { worker, task: null };
      worker.onmessage = (event: MessageEvent<ComputeResponse>) => {
        const task = slot.task;
        if (!task || event.data.id !== task.id) return;
        slot.task = null;
        if (event.data.ok) task.resolve(event.data.output as never);
        else task.reject(new Error(event.data.error));
        this.dispatch();
      };
      worker.onerror = (event) => {
        const task = slot.task;
        slot.task = null;
        task?.reject(new Error(event.message || 'Compute worker failed.'));
        worker.terminate();
        const slotIndex = this.slots.indexOf(slot);
        if (slotIndex >= 0) this.slots.splice(slotIndex, 1);
        if (this.slots.length === 0) {
          for (const queued of this.queue.splice(0))
            queued.reject(new Error('All compute workers failed.'));
        } else {
          this.dispatch();
        }
      };
      this.slots.push(slot);
    }
  }

  run<Kind extends ComputeTaskKind>(
    kind: Kind,
    input: ComputeTaskMap[Kind]['input'],
    transfer: Transferable[] = [],
  ): Promise<ComputeTaskMap[Kind]['output']> {
    if (this.disposed) return Promise.reject(new Error('Compute worker pool is disposed.'));
    if (this.slots.length === 0) {
      return Promise.resolve().then(() => executeComputeTask(kind, input));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({
        id: this.nextId++,
        kind,
        input,
        transfer,
        resolve,
        reject,
      } as PendingTask);
      this.dispatch();
    });
  }

  private dispatch(): void {
    if (this.disposed) return;
    for (const slot of this.slots) {
      if (slot.task) continue;
      const task = this.queue.shift();
      if (!task) return;
      slot.task = task;
      const request: ComputeRequest = {
        id: task.id,
        kind: task.kind,
        input: task.input,
      } as ComputeRequest;
      try {
        slot.worker.postMessage(request, task.transfer);
      } catch (error) {
        slot.task = null;
        task.reject(error instanceof Error ? error : new Error(String(error)));
      }
    }
    if (this.queue.length > 0 && this.slots.some((slot) => !slot.task))
      queueMicrotask(() => this.dispatch());
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const task of this.queue.splice(0))
      task.reject(new Error('Compute worker pool was disposed.'));
    for (const slot of this.slots) {
      slot.task?.reject(new Error('Compute worker pool was disposed.'));
      slot.worker.terminate();
    }
    this.slots.length = 0;
  }
}

import {
  computeOutputTransferables,
  executeComputeTask,
  type ComputeRequest,
  type ComputeResponse,
} from './tasks.js';

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<ComputeRequest>) => void) | null;
  postMessage(message: ComputeResponse, transfer?: Transferable[]): void;
};

workerScope.onmessage = (event) => {
  const request = event.data;
  try {
    const output = executeComputeTask(request.kind, request.input as never);
    workerScope.postMessage(
      { id: request.id, kind: request.kind, ok: true, output } as ComputeResponse,
      computeOutputTransferables(output),
    );
  } catch (error) {
    workerScope.postMessage({
      id: request.id,
      kind: request.kind,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

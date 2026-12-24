const requestIdMap = new WeakMap<object, string>();

export function setRequestId(req: object, requestId: string): void {
  requestIdMap.set(req, requestId);
}

export function getRequestId(req: object): string {
  return requestIdMap.get(req) ?? "req_unknown";
}

export class RequestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function assertLocal(request: Request) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      (origin && origin !== "http://" + host)) {
    throw new RequestError("The demo API is available on this machine only.", 403);
  }
}

export function failure(error: unknown) {
  if (error instanceof RequestError) return Response.json({ error: error.message }, { status: error.status });
  console.error("FixFlow demo request failed", error);
  return Response.json({ error: "The demo database could not complete this request." }, { status: 500 });
}

import { checkout } from "@/db/sales";
import { assertLocal, failure } from "@/db/http";

export async function POST(request: Request) {
  try {
    assertLocal(request);
    return Response.json({ data: await checkout(await request.json()), simulated: true }, {status:201});
  } catch (error) { return failure(error); }
}

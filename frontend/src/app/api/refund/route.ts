import { refund } from "@/server/sales-service";
import { assertLocal, failure } from "@/server/http";

export async function POST(request: Request) {
  try {
    assertLocal(request);
    return Response.json({ data: await refund(await request.json()), simulated: true }, {status:201});
  } catch (error) { return failure(error); }
}

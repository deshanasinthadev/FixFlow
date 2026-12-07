import { pool } from "@/server/database";
import { assertLocal, failure } from "@/server/http";
import type { RowDataPacket } from "mysql2";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    assertLocal(request);
    const [rows] = await pool.query<RowDataPacket[]>("select DATABASE() as database_name, @@port as mysql_port");
    return Response.json({ ok: true, demoMode: true, connection: rows[0] });
  } catch (error) { return failure(error); }
}

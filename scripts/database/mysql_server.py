"""MySQL wire-protocol server backed by a persistent DuckDB file.

This is the sandbox stand-in for `mysqld`: clients (the FixFlow Node backend,
the `mysql` CLI, `mysql2`, …) speak the real MySQL protocol to it on
127.0.0.1:3306 and every row is stored in a DuckDB database file on disk, so
data survives process restarts. On the demo machine START_DEMO.bat talks to a
real MySQL 8.x server instead — the schema and queries are portable.

Usage:  python tools/mysql_server.py [--port 3306] [--data-dir .data/duckdb]
"""
from __future__ import annotations

import argparse
import asyncio
import pathlib
import re
import threading
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

import os

import duckdb
from mysql_mimic import MysqlServer, Session
from mysql_mimic.auth import IdentityProvider, NativePasswordAuthPlugin, User
from mysql_mimic.schema import BaseInfoSchema, InfoSchema

LOCK = threading.RLock()

DB_USER = os.environ.get("FIXFLOW_DB_USER", "fixflow")
DB_PASSWORD = os.environ.get("FIXFLOW_DB_PASSWORD", "fixflow")

_MYSQL_ESCAPES = {
    "0": "\0",
    "n": "\n",
    "r": "\r",
    "t": "\t",
    "b": "\b",
    "Z": "\x1a",
}


def requote_mysql_literals(sql: str) -> str:
    """Resolve MySQL backslash escapes in string literals and re-quote for DuckDB.

    Clients like mysql2 escape ' " \\ as \\' \\" \\\\ inside single-quoted
    literals (real mysqld unescapes them). DuckDB keeps the backslashes, which
    would corrupt JSON payloads, so literals are parsed with MySQL semantics and
    re-emitted with standard '' quoting. The app keeps writing normal MySQL SQL.
    """
    out: List[str] = []
    i = 0
    n = len(sql)
    while i < n:
        ch = sql[i]
        if ch == "'":
            i += 1
            buf: List[str] = []
            while i < n:
                c = sql[i]
                if c == "\\" and i + 1 < n:
                    nxt = sql[i + 1]
                    buf.append(_MYSQL_ESCAPES.get(nxt, nxt))
                    i += 2
                    continue
                if c == "'":
                    if i + 1 < n and sql[i + 1] == "'":
                        buf.append("'")
                        i += 2
                        continue
                    i += 1
                    break
                buf.append(c)
                i += 1
            out.append("'" + "".join(buf).replace("'", "''") + "'")
            continue
        out.append(ch)
        i += 1
    return "".join(out)


class FixedUserProvider(IdentityProvider):
    """Authenticates exactly one configured user with mysql_native_password."""

    def get_plugins(self):  # noqa: ANN201
        return [NativePasswordAuthPlugin()]

    async def get_user(self, username: str):  # noqa: ANN201
        if username != DB_USER:
            return None
        return User(
            name=username,
            auth_string=NativePasswordAuthPlugin.create_auth_string(DB_PASSWORD),
            auth_plugin=NativePasswordAuthPlugin.name,
        )


class DuckSession(Session):
    """One MySQL connection -> SQL executed against the shared DuckDB file."""

    def __init__(self, conn: duckdb.DuckDBPyConnection, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self._conn = conn

    async def query(self, expression: Any, sql: str, attrs: Dict[str, str]) -> Any:
        text = sql.strip().rstrip(";").strip()
        if not text:
            return [], []
        upper = text.upper()
        # Version banner some clients request on connect.
        if upper == "SELECT @@VERSION_COMMENT() LIMIT 1" or upper == "SELECT @@VERSION_COMMENT LIMIT 1":
            return [("FixFlow MySQL-protocol sandbox server (mysql-mimic + DuckDB)",)], ["@@version_comment"]
        if upper.startswith("SELECT VERSION()"):
            return [("8.0.36-fixflow-sandbox",)], ["VERSION()"]
        if re.match(r"^SELECT\s+DATABASE\(\)", upper):
            with LOCK:
                row = self._conn.execute("SELECT current_database()").fetchall()
            return row, ["DATABASE()"]
        try:
            text = requote_mysql_literals(text)
            with LOCK:
                result = self._conn.execute(text)
                if result.description is None:
                    return [], []
                names = [d[0] for d in result.description]
                rows = result.fetchall()
            return rows, names
        except duckdb.Error as exc:  # surface as a MySQL error to the client
            from mysql_mimic.errors import MysqlError

            raise MysqlError(str(exc)) from exc

    async def schema(self) -> BaseInfoSchema:
        with LOCK:
            tables = self._conn.execute(
                "SELECT table_name, column_name, data_type FROM duckdb_columns() ORDER BY table_name, column_index"
            ).fetchall()
        schema: InfoSchema = {}
        for table_name, column_name, data_type in tables:
            schema.setdefault(table_name, {})[column_name] = data_type
        return schema


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=3306)
    parser.add_argument("--data-dir", default=".data/duckdb")
    args = parser.parse_args()

    data_dir = pathlib.Path(args.data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    db_file = data_dir / "fixflow.duckdb"
    conn = duckdb.connect(str(db_file))
    # Keep writes durable after every commit — persistence is the whole point.
    conn.execute("PRAGMA checkpoint_threshold='16MB'")

    def factory() -> DuckSession:
        return DuckSession(conn)

    server = MysqlServer(session_factory=factory, identity_provider=FixedUserProvider())
    print(f"[mysql-sandbox] listening on {args.host}:{args.port}, data file: {db_file}", flush=True)

    async def run() -> None:
        await server.serve_forever(host=args.host, port=args.port)

    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        pass
    finally:
        try:
            conn.execute("CHECKPOINT")
        except Exception:
            pass
        conn.close()


if __name__ == "__main__":
    main()

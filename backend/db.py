from contextlib import contextmanager
from datetime import date, timedelta
from decimal import Decimal
import pymysql
from pymysql.cursors import DictCursor

from backend.config import Config
from backend.security import ssl_options


def _serialize_value(value):
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, timedelta):
        total = int(value.total_seconds())
        hours, remainder = divmod(total, 3600)
        minutes, seconds = divmod(remainder, 60)
        return f"{hours:02d}:{minutes:02d}:{seconds:02d}"
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    return value


def serialize_row(row: dict | None) -> dict | None:
    if row is None:
        return None
    return {key: _serialize_value(val) for key, val in row.items()}


def get_connection(autocommit: bool = True):
    return pymysql.connect(
        host=Config.DB_HOST,
        port=Config.DB_PORT,
        user=Config.DB_USER,
        password=Config.DB_PASSWORD,
        database=Config.DB_NAME,
        charset="utf8mb4",
        cursorclass=DictCursor,
        connect_timeout=5,
        autocommit=autocommit,
        **ssl_options(Config.DB_HOST, Config.DB_SSL_VERIFY),
    )


def query(sql: str, values: tuple | list = ()) -> list[dict]:
    conn = get_connection(autocommit=True)
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql, values)
            return [serialize_row(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def execute(sql: str, values: tuple | list = ()) -> dict:
    conn = get_connection(autocommit=True)
    try:
        with conn.cursor() as cursor:
            affected = cursor.execute(sql, values)
            return {"insertId": cursor.lastrowid, "affectedRows": affected}
    finally:
        conn.close()


def insert_row(table: str, data: dict, cursor=None) -> int:
    columns = list(data.keys())
    cols_sql = ", ".join(f"`{col}`" for col in columns)
    placeholders = ", ".join(["%s"] * len(columns))
    sql = f"INSERT INTO `{table}` ({cols_sql}) VALUES ({placeholders})"
    values = [data[col] for col in columns]
    if cursor is not None:
        cursor.execute(sql, values)
        return cursor.lastrowid
    return execute(sql, values)["insertId"]


def update_row(table: str, pk_col: str, record_id: int, data: dict, cursor=None) -> int:
    columns = list(data.keys())
    set_sql = ", ".join(f"`{col}` = %s" for col in columns)
    sql = f"UPDATE `{table}` SET {set_sql} WHERE `{pk_col}` = %s"
    values = [data[col] for col in columns] + [record_id]
    if cursor is not None:
        return cursor.execute(sql, values)
    return execute(sql, values)["affectedRows"]


@contextmanager
def transaction():
    """Run multiple statements atomically: commit on success, rollback on error."""
    conn = get_connection(autocommit=False)
    try:
        with conn.cursor() as cursor:
            yield cursor
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise
    finally:
        conn.close()

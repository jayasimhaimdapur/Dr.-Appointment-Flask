from flask import Blueprint, jsonify, request, Response
import pymysql

from backend.db import execute, insert_row, query, update_row
from backend.errors import (
    HttpError,
    MYSQL_DUPLICATE_ENTRY,
    MYSQL_ROW_IS_REFERENCED,
    mysql_error_code,
)
from backend.validate import (
    check_id,
    email,
    get_json_body,
    like,
    phone,
    reference,
    text,
    validate,
)

doctors_bp = Blueprint("doctors", __name__)

RULES = {
    "Name": text("doctor’s name", max_len=100),
    "Specialization": text("specialization", max_len=100),
    "Department_ID": reference("department"),
    "Phone": phone(),
    "Email": email(),
}


def _explain_duplicate(error: pymysql.MySQLError):
    if mysql_error_code(error) == MYSQL_DUPLICATE_ENTRY:
        raise HttpError(
            409,
            "Check the highlighted fields.",
            {"Email": "Another doctor already uses this email."},
        )
    raise error


@doctors_bp.get("/api/doctors")
def list_doctors():
    search = request.args.get("search", "")
    where = ["(d.Name LIKE %s OR d.Specialization LIKE %s)"]
    values: list = [like(search), like(search)]

    dept_raw = request.args.get("department", "")
    try:
        dept_id = int(dept_raw)
    except ValueError:
        dept_id = 0
    if dept_id:
        where.append("d.Department_ID = %s")
        values.append(dept_id)

    rows = query(
        f"""
        SELECT d.*, dep.Department_Name, dep.Location
        FROM Doctor d
        JOIN Department dep ON dep.Department_ID = d.Department_ID
        WHERE {' AND '.join(where)}
        ORDER BY dep.Department_Name, d.Name
        """,
        values,
    )
    return jsonify(rows)


@doctors_bp.post("/api/doctors")
def create_doctor():
    data = validate(get_json_body(), RULES)
    try:
        new_id = insert_row("Doctor", data)
    except pymysql.MySQLError as error:
        _explain_duplicate(error)
    return jsonify({"Doctor_ID": new_id, **data}), 201


@doctors_bp.put("/api/doctors/<int:record_id>")
def update_doctor(record_id: int):
    doc_id = check_id(record_id)
    data = validate(get_json_body(), RULES)
    try:
        affected = update_row("Doctor", "Doctor_ID", doc_id, data)
    except pymysql.MySQLError as error:
        _explain_duplicate(error)
    if not affected:
        raise HttpError(404, "That doctor no longer exists.")
    return jsonify({"Doctor_ID": doc_id, **data})


@doctors_bp.delete("/api/doctors/<int:record_id>")
def delete_doctor(record_id: int):
    doc_id = check_id(record_id)
    try:
        result = execute("DELETE FROM Doctor WHERE Doctor_ID = %s", [doc_id])
    except pymysql.MySQLError as error:
        if mysql_error_code(error) == MYSQL_ROW_IS_REFERENCED:
            raise HttpError(
                409,
                "This doctor has appointments on record, so the entry has to stay.",
            )
        raise
    if not result["affectedRows"]:
        raise HttpError(404, "That doctor no longer exists.")
    return Response(status=204)

from flask import Blueprint, jsonify, Response
import pymysql

from backend.db import execute, insert_row, query, update_row
from backend.errors import (
    HttpError,
    MYSQL_DUPLICATE_ENTRY,
    MYSQL_ROW_IS_REFERENCED,
    mysql_error_code,
)
from backend.validate import check_id, get_json_body, text, validate

departments_bp = Blueprint("departments", __name__)

RULES = {
    "Department_Name": text("department name", max_len=80),
    "Location": text("location", max_len=120),
}


def _explain_duplicate(error: pymysql.MySQLError):
    if mysql_error_code(error) == MYSQL_DUPLICATE_ENTRY:
        raise HttpError(
            409,
            "Check the highlighted fields.",
            {"Department_Name": "A department with this name already exists."},
        )
    raise error


@departments_bp.get("/api/departments")
def list_departments():
    rows = query(
        """
        SELECT dep.*, COUNT(d.Doctor_ID) AS Doctor_Count
        FROM Department dep
        LEFT JOIN Doctor d ON d.Department_ID = dep.Department_ID
        GROUP BY dep.Department_ID
        ORDER BY dep.Department_Name
        """
    )
    return jsonify(rows)


@departments_bp.post("/api/departments")
def create_department():
    data = validate(get_json_body(), RULES)
    try:
        new_id = insert_row("Department", data)
    except pymysql.MySQLError as error:
        _explain_duplicate(error)
    return jsonify({"Department_ID": new_id, **data}), 201


@departments_bp.put("/api/departments/<int:record_id>")
def update_department(record_id: int):
    dep_id = check_id(record_id)
    data = validate(get_json_body(), RULES)
    try:
        affected = update_row("Department", "Department_ID", dep_id, data)
    except pymysql.MySQLError as error:
        _explain_duplicate(error)
    if not affected:
        raise HttpError(404, "That department no longer exists.")
    return jsonify({"Department_ID": dep_id, **data})


@departments_bp.delete("/api/departments/<int:record_id>")
def delete_department(record_id: int):
    dep_id = check_id(record_id)
    try:
        result = execute("DELETE FROM Department WHERE Department_ID = %s", [dep_id])
    except pymysql.MySQLError as error:
        if mysql_error_code(error) == MYSQL_ROW_IS_REFERENCED:
            raise HttpError(
                409,
                "Doctors still belong to this department. Move them to another department first.",
            )
        raise
    if not result["affectedRows"]:
        raise HttpError(404, "That department no longer exists.")
    return Response(status=204)

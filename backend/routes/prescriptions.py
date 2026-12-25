from flask import Blueprint, jsonify, request, Response
import pymysql

from backend.db import execute, insert_row, query, update_row
from backend.errors import HttpError, MYSQL_DUPLICATE_ENTRY, mysql_error_code
from backend.validate import (
    check_id,
    date_rule,
    get_json_body,
    like,
    paging,
    reference,
    text,
    validate,
)

prescriptions_bp = Blueprint("prescriptions", __name__)

RULES = {
    "Date": date_rule(),
    "Medicine_List": text("medicines, one on each line", max_len=5000),
    "Notes": text("notes", max_len=2000, optional=True),
}


@prescriptions_bp.get("/api/prescriptions")
def list_prescriptions():
    pg = paging()
    search = like(request.args.get("search", ""))
    values = [search, search]
    from_sql = """
      FROM Prescription rx JOIN Patient p ON p.Patient_ID = rx.Patient_ID
      WHERE p.Name LIKE %s OR rx.Medicine_List LIKE %s
    """
    total = query(f"SELECT COUNT(*) AS total {from_sql}", values)[0]["total"]
    rows = query(
        f"""
        SELECT rx.*, p.Name AS Patient_Name, p.Age, p.Gender, p.Phone {from_sql}
        ORDER BY rx.`Date` DESC, rx.Prescription_ID DESC
        LIMIT %s OFFSET %s
        """,
        values + [pg["pageSize"], pg["offset"]],
    )
    return jsonify({"rows": rows, "total": total, "page": pg["page"], "pageSize": pg["pageSize"]})


@prescriptions_bp.post("/api/prescriptions")
def create_prescription():
    data = validate(get_json_body(), {"Patient_ID": reference("patient"), **RULES})
    try:
        new_id = insert_row("Prescription", data)
    except pymysql.MySQLError as error:
        if mysql_error_code(error) == MYSQL_DUPLICATE_ENTRY:
            raise HttpError(
                409,
                "Check the highlighted fields.",
                {"Patient_ID": "This patient already has a prescription. Edit that one instead."},
            )
        raise
    return jsonify({"Prescription_ID": new_id, **data}), 201


@prescriptions_bp.put("/api/prescriptions/<int:record_id>")
def update_prescription(record_id: int):
    rx_id = check_id(record_id)
    data = validate(get_json_body(), RULES)
    affected = update_row("Prescription", "Prescription_ID", rx_id, data)
    if not affected:
        raise HttpError(404, "That prescription no longer exists.")
    return jsonify({"Prescription_ID": rx_id, **data})


@prescriptions_bp.delete("/api/prescriptions/<int:record_id>")
def delete_prescription(record_id: int):
    rx_id = check_id(record_id)
    result = execute("DELETE FROM Prescription WHERE Prescription_ID = %s", [rx_id])
    if not result["affectedRows"]:
        raise HttpError(404, "That prescription no longer exists.")
    return Response(status=204)

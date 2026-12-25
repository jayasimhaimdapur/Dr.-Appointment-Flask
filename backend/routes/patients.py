import re
from flask import Blueprint, jsonify, request, Response
import pymysql

from backend.db import execute, insert_row, query, update_row
from backend.errors import HttpError, MYSQL_ROW_IS_REFERENCED, mysql_error_code
from backend.validate import (
    check_id,
    email,
    get_json_body,
    integer,
    like,
    one_of,
    paging,
    phone,
    text,
    validate,
)

patients_bp = Blueprint("patients", __name__)

PATIENT_RULES = {
    "Name": text("patient’s name", max_len=100),
    "Age": integer("age", 0, 130),
    "Gender": one_of("gender", ["Male", "Female", "Other"]),
    "Phone": phone(),
    "Email": email(optional=True),
}


@patients_bp.get("/api/patients")
def list_patients():
    pg = paging()
    search = str(request.args.get("search") or "").strip()
    digits = re.sub(r"[\s()-]", "", search)
    where = "(p.Name LIKE %s OR p.Email LIKE %s OR p.Phone LIKE %s)"
    values: list = [like(search), like(search), like(digits)]
    if request.args.get("without_prescription"):
        where += " AND rx.Prescription_ID IS NULL"

    from_sql = f"FROM Patient p LEFT JOIN Prescription rx ON rx.Patient_ID = p.Patient_ID WHERE {where}"
    total = query(f"SELECT COUNT(*) AS total {from_sql}", values)[0]["total"]
    rows = query(
        f"""
        SELECT p.*, rx.Prescription_ID,
          (SELECT COUNT(*) FROM Appointment a WHERE a.Patient_ID = p.Patient_ID) AS Appointment_Count
        {from_sql}
        ORDER BY p.Name, p.Patient_ID
        LIMIT %s OFFSET %s
        """,
        values + [pg["pageSize"], pg["offset"]],
    )
    return jsonify({"rows": rows, "total": total, "page": pg["page"], "pageSize": pg["pageSize"]})


@patients_bp.get("/api/patients/<int:record_id>")
def get_patient(record_id: int):
    patient_id = check_id(record_id)
    found = query("SELECT * FROM Patient WHERE Patient_ID = %s", [patient_id])
    if not found:
        raise HttpError(404, "That patient no longer exists.")

    appointments = query(
        """
        SELECT a.*, d.Name AS Doctor_Name, d.Specialization, dep.Department_Name
        FROM Appointment a
        JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
        JOIN Department dep ON dep.Department_ID = d.Department_ID
        WHERE a.Patient_ID = %s
        ORDER BY a.Date DESC, a.Time DESC
        """,
        [patient_id],
    )
    payments = query(
        """
        SELECT pay.*, a.Date AS Appointment_Date, d.Name AS Doctor_Name
        FROM Payment pay
        JOIN Appointment a ON a.Appointment_ID = pay.Appointment_ID
        JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
        WHERE a.Patient_ID = %s
        ORDER BY pay.Payment_Date DESC, pay.Payment_ID DESC
        """,
        [patient_id],
    )
    rx_rows = query("SELECT * FROM Prescription WHERE Patient_ID = %s", [patient_id])
    return jsonify(
        {
            **found[0],
            "appointments": appointments,
            "payments": payments,
            "prescription": rx_rows[0] if rx_rows else None,
        }
    )


@patients_bp.post("/api/patients")
def create_patient():
    data = validate(get_json_body(), PATIENT_RULES)
    new_id = insert_row("Patient", data)
    return jsonify({"Patient_ID": new_id, **data}), 201


@patients_bp.put("/api/patients/<int:record_id>")
def update_patient(record_id: int):
    patient_id = check_id(record_id)
    data = validate(get_json_body(), PATIENT_RULES)
    affected = update_row("Patient", "Patient_ID", patient_id, data)
    if not affected:
        raise HttpError(404, "That patient no longer exists.")
    return jsonify({"Patient_ID": patient_id, **data})


@patients_bp.delete("/api/patients/<int:record_id>")
def delete_patient(record_id: int):
    patient_id = check_id(record_id)
    try:
        result = execute("DELETE FROM Patient WHERE Patient_ID = %s", [patient_id])
    except pymysql.MySQLError as error:
        if mysql_error_code(error) == MYSQL_ROW_IS_REFERENCED:
            raise HttpError(
                409,
                "This patient has appointments or a prescription on record. Delete those first.",
            )
        raise
    if not result["affectedRows"]:
        raise HttpError(404, "That patient no longer exists.")
    return Response(status=204)

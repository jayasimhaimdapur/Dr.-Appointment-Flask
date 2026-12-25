from flask import Blueprint, jsonify, request, Response
import pymysql

from backend.db import execute, insert_row, query, transaction, update_row
from backend.errors import HttpError, MYSQL_ROW_IS_REFERENCED, mysql_error_code
from backend.routes.patients import PATIENT_RULES
from backend.validate import (
    check_id,
    date_rule,
    get_json_body,
    is_date,
    like,
    one_of,
    paging,
    reference,
    time_rule,
    validate,
)

appointments_bp = Blueprint("appointments", __name__)

STATUSES = ["Scheduled", "Completed", "Cancelled"]

SELECT_SQL = """
  SELECT a.Appointment_ID, a.Date, a.Time, a.Status,
    p.Patient_ID, p.Name AS Patient_Name, p.Phone AS Patient_Phone,
    d.Doctor_ID, d.Name AS Doctor_Name, d.Specialization, dep.Department_Name, dep.Location,
    COALESCE((SELECT SUM(pay.Amount) FROM Payment pay
      WHERE pay.Appointment_ID = a.Appointment_ID AND pay.Status = 'Paid'), 0) AS Paid,
    COALESCE((SELECT SUM(pay.Amount) FROM Payment pay
      WHERE pay.Appointment_ID = a.Appointment_ID AND pay.Status = 'Pending'), 0) AS Pending
"""

FROM_SQL = """
  FROM Appointment a
  JOIN Patient p ON p.Patient_ID = a.Patient_ID
  JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
  JOIN Department dep ON dep.Department_ID = d.Department_ID
"""

SLOT_RULES = {
    "Doctor_ID": reference("doctor"),
    "Date": date_rule(),
    "Time": time_rule(),
}


def _claim_slot(cursor, slot: dict, ignore_id: int = 0) -> None:
    cursor.execute("SELECT Name FROM Doctor WHERE Doctor_ID = %s FOR UPDATE", [slot["Doctor_ID"]])
    doctor = cursor.fetchone()
    if not doctor:
        raise HttpError(409, "Check the highlighted fields.", {"Doctor_ID": "This doctor no longer exists."})

    cursor.execute(
        """
        SELECT 1 FROM Appointment
        WHERE Doctor_ID = %s AND `Date` = %s AND `Time` = %s
          AND `Status` <> 'Cancelled' AND Appointment_ID <> %s
        """,
        [slot["Doctor_ID"], slot["Date"], slot["Time"], ignore_id],
    )
    if cursor.fetchone():
        raise HttpError(
            409,
            "Check the highlighted fields.",
            {"Time": f"{doctor['Name']} is already booked at this time."},
        )

    patient_id = slot.get("Patient_ID")
    if not patient_id:
        return

    cursor.execute("SELECT Name FROM Patient WHERE Patient_ID = %s FOR UPDATE", [patient_id])
    patient = cursor.fetchone()
    if not patient:
        raise HttpError(409, "Check the highlighted fields.", {"Patient_ID": "This patient no longer exists."})

    cursor.execute(
        """
        SELECT d.Name FROM Appointment a
        JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
        WHERE a.Patient_ID = %s AND a.`Date` = %s AND a.`Time` = %s
          AND a.`Status` <> 'Cancelled' AND a.Appointment_ID <> %s
        """,
        [patient_id, slot["Date"], slot["Time"], ignore_id],
    )
    clash = cursor.fetchone()
    if clash:
        raise HttpError(
            409,
            "Check the highlighted fields.",
            {"Time": f"{patient['Name']} is with {clash['Name']} at this time."},
        )


@appointments_bp.get("/api/appointments/day")
def day_sheet():
    day_param = str(request.args.get("date") or "")
    if not is_date(day_param):
        raise HttpError(400, "Choose a date.")
    doctors = query(
        """
        SELECT d.Doctor_ID, d.Name, d.Specialization, d.Department_ID, dep.Department_Name, dep.Location
        FROM Doctor d JOIN Department dep ON dep.Department_ID = d.Department_ID
        ORDER BY dep.Department_Name, d.Name
        """
    )
    appointments = query(
        f"{SELECT_SQL} {FROM_SQL} WHERE a.`Date` = %s ORDER BY a.`Time`, a.Appointment_ID",
        [day_param],
    )
    return jsonify({"doctors": doctors, "appointments": appointments})


@appointments_bp.get("/api/appointments")
def list_appointments():
    pg = paging()
    search = request.args.get("search", "")
    where = ["(p.Name LIKE %s OR d.Name LIKE %s)"]
    values: list = [like(search), like(search)]

    status = request.args.get("status", "")
    if status in STATUSES:
        where.append("a.`Status` = %s")
        values.append(status)

    from_date = str(request.args.get("from") or "")
    if is_date(from_date):
        where.append("a.`Date` >= %s")
        values.append(from_date)

    to_date = str(request.args.get("to") or "")
    if is_date(to_date):
        where.append("a.`Date` <= %s")
        values.append(to_date)

    filter_sql = f"WHERE {' AND '.join(where)}"
    total = query(f"SELECT COUNT(*) AS total {FROM_SQL} {filter_sql}", values)[0]["total"]
    rows = query(
        f"""
        {SELECT_SQL} {FROM_SQL} {filter_sql}
        ORDER BY a.`Date` DESC, a.`Time` DESC, a.Appointment_ID DESC
        LIMIT %s OFFSET %s
        """,
        values + [pg["pageSize"], pg["offset"]],
    )
    return jsonify({"rows": rows, "total": total, "page": pg["page"], "pageSize": pg["pageSize"]})


@appointments_bp.get("/api/appointments/<int:record_id>")
def get_appointment(record_id: int):
    appt_id = check_id(record_id)
    found = query(f"{SELECT_SQL} {FROM_SQL} WHERE a.Appointment_ID = %s", [appt_id])
    if not found:
        raise HttpError(404, "That appointment no longer exists.")
    payments = query(
        "SELECT * FROM Payment WHERE Appointment_ID = %s ORDER BY Payment_Date, Payment_ID",
        [appt_id],
    )
    return jsonify({**found[0], "payments": payments})


@appointments_bp.post("/api/appointments")
def create_appointment():
    body = get_json_body()
    new_patient = body.get("New_Patient")
    has_new_patient = isinstance(new_patient, dict)
    if has_new_patient:
        merged = {**body, **new_patient}
        data = validate(merged, {**PATIENT_RULES, **SLOT_RULES})
    else:
        data = validate(body, {"Patient_ID": reference("patient"), **SLOT_RULES})

    slot = {"Doctor_ID": data["Doctor_ID"], "Date": data["Date"], "Time": data["Time"]}

    with transaction() as cursor:
        _claim_slot(cursor, {**slot, "Patient_ID": data.get("Patient_ID")})
        patient_id = data.get("Patient_ID")
        if has_new_patient:
            patient_id = insert_row(
                "Patient",
                {
                    "Name": data["Name"],
                    "Age": data["Age"],
                    "Gender": data["Gender"],
                    "Phone": data["Phone"],
                    "Email": data["Email"],
                },
                cursor=cursor,
            )
        appt_id = insert_row(
            "Appointment",
            {**slot, "Patient_ID": patient_id, "Status": "Scheduled"},
            cursor=cursor,
        )

    appointment = query(f"{SELECT_SQL} {FROM_SQL} WHERE a.Appointment_ID = %s", [appt_id])[0]
    return jsonify(appointment), 201


@appointments_bp.put("/api/appointments/<int:record_id>")
def reschedule_appointment(record_id: int):
    appt_id = check_id(record_id)
    slot = validate(get_json_body(), SLOT_RULES)

    with transaction() as cursor:
        cursor.execute(
            "SELECT Patient_ID, `Status` FROM Appointment WHERE Appointment_ID = %s",
            [appt_id],
        )
        current = cursor.fetchone()
        if not current:
            raise HttpError(404, "That appointment no longer exists.")
        if current["Status"] != "Cancelled":
            _claim_slot(cursor, {**slot, "Patient_ID": current["Patient_ID"]}, appt_id)
        update_row("Appointment", "Appointment_ID", appt_id, slot, cursor=cursor)

    appointment = query(f"{SELECT_SQL} {FROM_SQL} WHERE a.Appointment_ID = %s", [appt_id])[0]
    return jsonify(appointment)


@appointments_bp.patch("/api/appointments/<int:record_id>/status")
def update_status(record_id: int):
    appt_id = check_id(record_id)
    status = validate(get_json_body(), {"Status": one_of("status", STATUSES)})["Status"]

    with transaction() as cursor:
        cursor.execute("SELECT * FROM Appointment WHERE Appointment_ID = %s", [appt_id])
        current = cursor.fetchone()
        if not current:
            raise HttpError(404, "That appointment no longer exists.")
        if current["Status"] == "Cancelled" and status != "Cancelled":
            try:
                _claim_slot(cursor, current, appt_id)
            except HttpError as error:
                if error.fields:
                    first_msg = next(iter(error.fields.values()))
                    raise HttpError(409, f"{first_msg} Reschedule it first.")
                raise
        cursor.execute(
            "UPDATE Appointment SET `Status` = %s WHERE Appointment_ID = %s",
            [status, appt_id],
        )

    return jsonify({"Appointment_ID": appt_id, "Status": status})


@appointments_bp.delete("/api/appointments/<int:record_id>")
def delete_appointment(record_id: int):
    appt_id = check_id(record_id)
    try:
        result = execute("DELETE FROM Appointment WHERE Appointment_ID = %s", [appt_id])
    except pymysql.MySQLError as error:
        if mysql_error_code(error) == MYSQL_ROW_IS_REFERENCED:
            raise HttpError(
                409,
                "Payments are recorded against this appointment. Cancel it instead, or delete the payments first.",
            )
        raise
    if not result["affectedRows"]:
        raise HttpError(404, "That appointment no longer exists.")
    return Response(status=204)

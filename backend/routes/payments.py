from flask import Blueprint, jsonify, request, Response

from backend.db import execute, insert_row, query, update_row
from backend.errors import HttpError
from backend.validate import (
    amount,
    check_id,
    date_rule,
    get_json_body,
    like,
    one_of,
    paging,
    reference,
    validate,
)

payments_bp = Blueprint("payments", __name__)

STATUSES = ["Paid", "Pending", "Refunded"]
METHODS = ["Cash", "UPI", "Card", "Insurance"]

RULES = {
    "Amount": amount(),
    "Payment_Method": one_of("payment method", METHODS),
    "Status": one_of("status", STATUSES),
    "Payment_Date": date_rule(),
}

FROM_SQL = """
  FROM Payment pay
  JOIN Appointment a ON a.Appointment_ID = pay.Appointment_ID
  JOIN Patient p ON p.Patient_ID = a.Patient_ID
  JOIN Doctor d ON d.Doctor_ID = a.Doctor_ID
"""


@payments_bp.get("/api/payments")
def list_payments():
    pg = paging()
    where = ["p.Name LIKE %s"]
    values: list = [like(request.args.get("search", ""))]

    status = request.args.get("status", "")
    if status in STATUSES:
        where.append("pay.`Status` = %s")
        values.append(status)

    method = request.args.get("method", "")
    if method in METHODS:
        where.append("pay.Payment_Method = %s")
        values.append(method)

    filter_sql = f"WHERE {' AND '.join(where)}"
    totals = query(
        f"""
        SELECT COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN pay.`Status` = 'Paid' THEN pay.Amount END), 0) AS paid,
          COALESCE(SUM(CASE WHEN pay.`Status` = 'Pending' THEN pay.Amount END), 0) AS pending
        {FROM_SQL} {filter_sql}
        """,
        values,
    )[0]
    rows = query(
        f"""
        SELECT pay.*, a.`Date` AS Appointment_Date, a.`Time` AS Appointment_Time,
          p.Patient_ID, p.Name AS Patient_Name, d.Name AS Doctor_Name
        {FROM_SQL} {filter_sql}
        ORDER BY pay.Payment_Date DESC, pay.Payment_ID DESC
        LIMIT %s OFFSET %s
        """,
        values + [pg["pageSize"], pg["offset"]],
    )
    return jsonify({"rows": rows, **totals, "page": pg["page"], "pageSize": pg["pageSize"]})


@payments_bp.post("/api/payments")
def create_payment():
    data = validate(get_json_body(), {"Appointment_ID": reference("appointment"), **RULES})
    new_id = insert_row("Payment", data)
    return jsonify({"Payment_ID": new_id, **data}), 201


@payments_bp.put("/api/payments/<int:record_id>")
def update_payment(record_id: int):
    payment_id = check_id(record_id)
    data = validate(get_json_body(), RULES)
    affected = update_row("Payment", "Payment_ID", payment_id, data)
    if not affected:
        raise HttpError(404, "That payment no longer exists.")
    return jsonify({"Payment_ID": payment_id, **data})


@payments_bp.delete("/api/payments/<int:record_id>")
def delete_payment(record_id: int):
    payment_id = check_id(record_id)
    result = execute("DELETE FROM Payment WHERE Payment_ID = %s", [payment_id])
    if not result["affectedRows"]:
        raise HttpError(404, "That payment no longer exists.")
    return Response(status=204)

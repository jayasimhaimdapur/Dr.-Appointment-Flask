from flask import Blueprint, jsonify

from backend.config import Config
from backend.db import query
from backend.errors import connection_problem

health_bp = Blueprint("health", __name__)


@health_bp.get("/api/health")
def health():
    server = Config.db_info()
    try:
        version = query("SELECT VERSION() AS version")[0]["version"]
        query(
            "SELECT 1 FROM Department, Doctor, Patient, Appointment, Payment, Prescription LIMIT 1"
        )
        return jsonify({"connected": True, "version": version, **server})
    except Exception as error:
        problem = connection_problem(error) or {
            "title": str(error),
            "steps": ["Check DB_* values in .env and ensure database/schema.sql was run."],
        }
        return jsonify({"connected": False, **problem, **server})

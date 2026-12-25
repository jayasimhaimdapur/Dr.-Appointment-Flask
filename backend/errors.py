from flask import jsonify
import pymysql
from werkzeug.exceptions import BadRequest, RequestEntityTooLarge

from backend.config import Config

MYSQL_DUPLICATE_ENTRY = 1062
MYSQL_ROW_IS_REFERENCED = 1451
MYSQL_NO_REFERENCED_ROW = 1452
MYSQL_LOCK_DEADLOCK = 1213
MYSQL_LOCK_WAIT_TIMEOUT = 1205


class HttpError(Exception):
    def __init__(self, status: int, message: str, fields: dict | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.fields = fields


def mysql_error_code(error: Exception) -> int | None:
    if isinstance(error, pymysql.MySQLError) and error.args:
        return error.args[0] if isinstance(error.args[0], int) else None
    return None


def connection_problem(error: Exception) -> dict | None:
    code = mysql_error_code(error)
    server = f"{Config.DB_HOST}:{Config.DB_PORT}"
    user = Config.DB_USER
    database = Config.DB_NAME

    if code == 2003:
        text = str(error).lower()
        if "timed out" in text:
            return {
                "title": f"{server} did not reply in time",
                "steps": [
                    "Check that the server is reachable and that a firewall is not blocking the port."
                ],
            }
        return {
            "title": f"Nothing is answering at {server}",
            "steps": [
                "Start the MySQL server. On Windows, open Services and start MySQL80.",
                "In MySQL Workbench, check that your connection opens, and that its host and port match the ones above.",
            ],
        }
    if code == 2005:
        return {
            "title": f"There is no server called {Config.DB_HOST}",
            "steps": [
                "Copy the hostname from your MySQL Workbench connection into .env and restart Flask."
            ],
        }
    if code == 1045:
        return {
            "title": f"MySQL refused the password for {user}",
            "steps": [
                "Update DB_USER and DB_PASSWORD in .env to match MySQL Workbench."
            ],
        }
    if code in (1044, 1142):
        return {
            "title": f"{user} is not allowed to use the {database} database",
            "steps": [
                f"In MySQL Workbench, grant {user} access to {database}, or set another user in .env."
            ],
        }
    if code == 1049:
        return {
            "title": f"The {database} database does not exist yet",
            "steps": [
                "Open database/schema.sql in MySQL Workbench and run it."
            ],
        }
    if code == 1146:
        return {
            "title": f"Some tables are missing from {database}",
            "steps": [
                "Open database/schema.sql in MySQL Workbench and run it."
            ],
        }
    if code in (2006, 2013):
        return {
            "title": "The connection to MySQL dropped",
            "steps": ["Check that the MySQL server is still running, then try again."],
        }
    return None


def register_error_handlers(app) -> None:
    @app.errorhandler(HttpError)
    def handle_http_error(error: HttpError):
        payload = {"error": error.message}
        if error.fields is not None:
            payload["fields"] = error.fields
        return jsonify(payload), error.status

    @app.errorhandler(BadRequest)
    def handle_bad_request(error: BadRequest):
        return jsonify({"error": "The request was not valid JSON."}), 400

    @app.errorhandler(RequestEntityTooLarge)
    def handle_too_large(error: RequestEntityTooLarge):
        return jsonify({"error": "The request body is too large."}), 413

    @app.errorhandler(pymysql.MySQLError)
    def handle_mysql_error(error: pymysql.MySQLError):
        problem = connection_problem(error)
        if problem:
            return jsonify({"error": problem["title"], "connection": problem}), 503
        code = mysql_error_code(error)
        if code == MYSQL_NO_REFERENCED_ROW:
            return jsonify({"error": "A linked record no longer exists. Reload the page and try again."}), 409
        if code in (MYSQL_LOCK_DEADLOCK, MYSQL_LOCK_WAIT_TIMEOUT):
            return jsonify({"error": "Someone else was saving at the same moment. Try again."}), 409
        app.logger.exception("Unhandled MySQL error")
        return jsonify({"error": "The server hit an unexpected error. The details are in the terminal window."}), 500

    @app.errorhandler(404)
    def handle_not_found(_error):
        return jsonify({"error": "There is nothing at this address."}), 404

    @app.errorhandler(Exception)
    def handle_unexpected(error: Exception):
        app.logger.exception("Unhandled server error")
        return jsonify({"error": "The server hit an unexpected error. The details are in the terminal window."}), 500

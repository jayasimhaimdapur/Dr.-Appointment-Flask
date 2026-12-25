from pathlib import Path
from flask import Flask, send_from_directory
from flask_cors import CORS

from backend.config import Config
from backend.db import query
from backend.errors import HttpError, connection_problem, register_error_handlers
from backend.routes.appointments import appointments_bp
from backend.routes.departments import departments_bp
from backend.routes.doctors import doctors_bp
from backend.routes.health import health_bp
from backend.routes.patients import patients_bp
from backend.routes.payments import payments_bp
from backend.routes.prescriptions import prescriptions_bp

PUBLIC_DIR = Path(__file__).resolve().parent / "public"
API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]


def create_app() -> Flask:
    app = Flask(__name__, static_folder=str(PUBLIC_DIR), static_url_path="")
    app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
    app.url_map.strict_slashes = False
    app.json.sort_keys = False

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": Config.CORS_ORIGINS,
                "methods": API_METHODS,
                "allow_headers": ["Content-Type", "Authorization"],
                "supports_credentials": False,
            }
        },
    )

    register_error_handlers(app)

    app.register_blueprint(health_bp)
    app.register_blueprint(departments_bp)
    app.register_blueprint(doctors_bp)
    app.register_blueprint(patients_bp)
    app.register_blueprint(appointments_bp)
    app.register_blueprint(payments_bp)
    app.register_blueprint(prescriptions_bp)

    @app.route("/api", defaults={"subpath": ""}, methods=API_METHODS)
    @app.route("/api/<path:subpath>", methods=API_METHODS)
    def api_not_found(subpath: str):
        raise HttpError(404, "There is nothing at this address.")

    @app.get("/")
    def index():
        return send_from_directory(PUBLIC_DIR, "index.html")

    return app


app = create_app()

if __name__ == "__main__":
    print(f"\nWebsite: http://{Config.HOST}:{Config.PORT}")
    try:
        version = query("SELECT VERSION() AS version")[0]["version"]
        print(
            f"MySQL:   connected to {Config.DB_NAME} at {Config.DB_HOST}:{Config.DB_PORT} (version {version})\n"
        )
    except Exception as error:
        problem = connection_problem(error)
        print(f"MySQL:   not connected. {problem['title'] if problem else error}")
        if problem:
            for step in problem["steps"]:
                print(f"         {step}")
        print("")

    app.run(host=Config.HOST, port=Config.PORT, debug=False)

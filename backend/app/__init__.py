import logging
import os
import sys
from collections.abc import Mapping
from typing import Any

from flask import Flask
from flask.json.provider import DefaultJSONProvider
from flask_cors import CORS
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config import build_config
from app.errors import register_error_handlers
from app.extensions import db, migrate

MIGRATIONS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "migrations")


class _JSONProvider(DefaultJSONProvider):
    def loads(self, s, **kwargs):
        try:
            return super().loads(s, **kwargs)
        except RecursionError:  # deeply nested body: invalid input, not a server error
            raise ValueError("JSON is nested too deeply.") from None


def create_app(config_name: str = "default", config_overrides: Mapping[str, Any] | None = None) -> Flask:
    # No static files: the API is the only thing served (nginx serves the SPA).
    app = Flask(__name__, static_folder=None)

    app.json = _JSONProvider(app)

    # Validated at startup: raises ConfigError on missing/invalid values.
    app.config.from_mapping(build_config(config_name, config_overrides))

    hops = app.config["TRUSTED_PROXY_HOPS"]
    if hops > 0:
        # Each proxy appends to X-Forwarded-For and X-Forwarded-Proto (see infrastructure/nginx),
        # so both are read TRUSTED_PROXY_HOPS entries from the end.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=hops, x_proto=hops)

    # Initialize extensions
    from app import models  # noqa: F401  (register all models on db.metadata)

    db.init_app(app)
    migrate.init_app(app, db, directory=MIGRATIONS_DIR)
    if app.config["CORS_ORIGINS"]:
        CORS(app, origins=app.config["CORS_ORIGINS"], supports_credentials=True)

    register_error_handlers(app)

    from app.services import password_service

    password_service.init_app(app)
    if not app.testing:
        _configure_logging()

    from app.cli import auth_cli, documents_cli, ops_cli
    from app.security.auth import init_auth

    init_auth(app)
    app.cli.add_command(auth_cli)
    app.cli.add_command(documents_cli)
    app.cli.add_command(ops_cli)

    # Register blueprints
    from app.routes.auth import auth_bp
    from app.routes.contractors import contractors_bp
    from app.routes.departments import departments_bp
    from app.routes.documents import documents_bp
    from app.routes.users import users_bp
    from app.routes.workflow import workflow_bp
    from app.routes.ocr import ocr_bp
    from app.routes.health import health_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(documents_bp, url_prefix="/api/documents")
    app.register_blueprint(users_bp, url_prefix="/api/users")
    app.register_blueprint(contractors_bp, url_prefix="/api/contractors")
    app.register_blueprint(departments_bp, url_prefix="/api/departments")
    app.register_blueprint(workflow_bp, url_prefix="/api/workflow")
    app.register_blueprint(ocr_bp, url_prefix="/api/ocr")
    app.register_blueprint(health_bp, url_prefix="/api/health")

    return app


def _configure_logging() -> None:
    """INFO for our loggers (fluxis.*, e.g. fluxis.audit) on stderr; gunicorn has no root handler."""
    logger = logging.getLogger("fluxis")
    logger.setLevel(logging.INFO)
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stderr)
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(name)s] %(message)s"))
        logger.addHandler(handler)
        logger.propagate = False

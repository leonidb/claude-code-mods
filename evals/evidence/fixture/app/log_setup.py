import logging
import logging.config
from pathlib import Path

from app import config

INI_PATH = config.BASE_DIR / "logging.ini"


def setup_logging() -> None:
    """Configure logging from logging.ini, then apply overrides from the environment."""
    if INI_PATH.exists():
        Path(config.BASE_DIR / "logs").mkdir(exist_ok=True)
        logging.config.fileConfig(INI_PATH, disable_existing_loggers=False)
    else:
        logging.basicConfig(level=logging.INFO)

    if config.LOG_LEVEL:
        logging.getLogger().setLevel(config.LOG_LEVEL.upper())
    if config.DEBUG:
        logging.getLogger("app.jobs").setLevel(logging.DEBUG)

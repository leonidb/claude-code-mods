import logging

from app import config
from app.jobs import JobQueue
from app.log_setup import setup_logging

log = logging.getLogger(__name__)


def main() -> None:
    setup_logging()
    queue = JobQueue(lease_seconds=config.LEASE_SECONDS)
    log.warning("starting with %d workers", config.WORKERS)
    for _ in range(config.WORKERS):
        job = queue.lease()
        if job is None:
            break
        log.info("leased %s", job.id)


if __name__ == "__main__":
    main()

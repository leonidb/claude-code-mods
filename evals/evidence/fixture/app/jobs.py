import itertools
import logging
import time
from dataclasses import dataclass, field

log = logging.getLogger(__name__)
_ids = itertools.count(1)


@dataclass
class Job:
    payload: dict
    id: int = field(default_factory=lambda: next(_ids))
    leased_until: float | None = None
    attempts: int = 0


class JobQueue:
    """In-memory queue. A leased job must be acknowledged before its lease runs out."""

    def __init__(self, lease_seconds: int = 30, max_attempts: int = 5):
        self.lease_seconds = lease_seconds
        self.max_attempts = max_attempts
        self._jobs: dict[int, Job] = {}

    def put(self, payload: dict) -> Job:
        job = Job(payload)
        self._jobs[job.id] = job
        return job

    def lease(self) -> Job | None:
        now = time.monotonic()
        for job in self._jobs.values():
            if job.leased_until is None or job.leased_until < now:
                if job.attempts >= self.max_attempts:
                    log.error("dropping job %s after %d attempts", job.id, job.attempts)
                    del self._jobs[job.id]
                    return None
                job.leased_until = now + self.lease_seconds
                job.attempts += 1
                return job
        return None

    def ack(self, job_id: int) -> None:
        self._jobs.pop(job_id, None)

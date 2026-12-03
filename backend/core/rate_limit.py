from collections import deque
from threading import Lock
from time import monotonic


class PreCheckLimit:
    def __init__(self):
        self.recent: deque[tuple[float, str]] = deque()
        self.lock = Lock()

    def allow(self, client: str) -> bool:
        with self.lock:
            now = monotonic()
            while self.recent and self.recent[0][0] <= now - 60:
                self.recent.popleft()
            if len(self.recent) >= 120 or sum(host == client for _, host in self.recent) >= 12:
                return False
            self.recent.append((now, client))
            return True

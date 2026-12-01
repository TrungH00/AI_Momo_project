import secrets
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import APIKeyHeader


staff_key = APIKeyHeader(name="X-Staff-Key", auto_error=False)


def staff_actor(request: Request, key: Annotated[str | None, Depends(staff_key)]) -> str:
    settings = request.app.state.settings
    if key is None or not secrets.compare_digest(key.encode(), settings.staff_key.encode()):
        raise HTTPException(401, detail="Staff authorization required.")
    return settings.staff_actor


Staff = Annotated[str, Depends(staff_actor)]

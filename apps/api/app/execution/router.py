"""API routes for secure code execution sandbox."""
from fastapi import APIRouter, HTTPException, Request, status
from app.api.deps import DbSession, CurrentUser
from app.core.rate_limit import limiter
from app.execution.sandbox import execute_code, DEFAULT_MEMORY, DEFAULT_CPUS
from app.execution.models import CodeExecutionRequest, CodeExecutionResponse

router = APIRouter(prefix="/api/v1/execute", tags=["execution"])

MAX_SOURCE_BYTES = 65536
MAX_STDIN_BYTES = 65536


@router.post("", response_model=CodeExecutionResponse)
@limiter.limit("20/minute")
async def run_code(
    request: Request,
    payload: CodeExecutionRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """Execute source code in an isolated Docker sandbox.

    Security: Code never executes inside the FastAPI application process, and
    resource limits (memory/CPU/timeout) are strictly server-enforced.
    """
    if payload.language not in ("python", "cpp"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported language. Use 'python' or 'cpp'.",
        )

    if len(payload.source_code.encode("utf-8")) > MAX_SOURCE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source code exceeds 64KB limit.",
        )

    if len((payload.test_input or "").encode("utf-8")) > MAX_STDIN_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Test input exceeds 64KB limit.",
        )

    # Never pass user-controlled memory or CPU strings to Docker CLI
    safe_timeout = min(max(1, payload.timeout or 15), 30)

    result = execute_code(
        source_code=payload.source_code,
        language=payload.language,
        test_input=payload.test_input or "",
        timeout=safe_timeout,
        memory=DEFAULT_MEMORY,
        cpus=DEFAULT_CPUS,
    )

    return CodeExecutionResponse(**result.to_dict())

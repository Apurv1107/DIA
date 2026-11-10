"""API routes for secure code execution sandbox."""
from fastapi import APIRouter, HTTPException, status, Depends
from app.api.deps import DbSession, CurrentUser
from app.execution.sandbox import execute_code
from app.execution.models import CodeExecutionRequest, CodeExecutionResponse

router = APIRouter(prefix="/api/v1/execute", tags=["execution"])


@router.post("", response_model=CodeExecutionResponse)
async def run_code(
    request: CodeExecutionRequest,
    current_user: CurrentUser,
    db: DbSession,
):
    """Execute source code in an isolated Docker sandbox.

    Security: Code never executes inside the FastAPI process.
    Container has no network, limited CPU/memory, read-only FS, non-root user.
    """
    # Validate language
    if request.language not in ("python", "cpp"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported language. Use 'python' or 'cpp'.",
        )

    # Validate timeout bounds
    if request.timeout is not None and (request.timeout < 1 or request.timeout > 120):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Timeout must be between 1 and 120 seconds.",
        )

    result = execute_code(
        source_code=request.source_code,
        language=request.language,
        test_input=request.test_input or "",
        timeout=request.timeout or 30,
        memory=request.memory or "128m",
        cpus=request.cpus or "0.5",
    )

    return CodeExecutionResponse(**result.to_dict())

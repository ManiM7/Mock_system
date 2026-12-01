from fastapi import APIRouter, BackgroundTasks, Request, Response

from app.core.database import get_db
from app.core.paths import normalize_path
from app.mocks.schemas import HTTP_METHODS
from app.runtime.engine import IncomingRequest, execute, save_log

router = APIRouter(tags=["runtime"])


async def _serve(request: Request, background: BackgroundTasks) -> Response:
    db = get_db()
    incoming = IncomingRequest(
        method=request.method,
        path=normalize_path(request.path_params.get("path", "")),
        full_url=str(request.url),
        query_params=list(request.query_params.multi_items()),
        headers=list(request.headers.items()),
        body=await request.body(),
        client_ip=request.client.host if request.client else None,
    )
    result = await execute(db, incoming)
    # Store the log after the response is sent so logging never adds latency.
    background.add_task(save_log, db, result.log_doc)

    response = Response(content=result.body, status_code=result.status_code, background=background)
    for name, value in result.headers:
        response.headers.append(name, value)
    return response


@router.api_route("/mock", methods=list(HTTP_METHODS), include_in_schema=False)
async def serve_root(request: Request, background: BackgroundTasks) -> Response:
    return await _serve(request, background)


async def serve(request: Request, background: BackgroundTasks, path: str) -> Response:
    return await _serve(request, background)


# One route per method so each gets its own entry (and operation id) in the Swagger docs.
for _method in HTTP_METHODS:
    router.add_api_route(
        "/mock/{path:path}",
        serve,
        methods=[_method],
        operation_id=f"call_mock_{_method.lower()}",
        summary=f"Call a configured {_method} mock",
        description="Any request under /mock/ is matched against the configured mocks.",
    )

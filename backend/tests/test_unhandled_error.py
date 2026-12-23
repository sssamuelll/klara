"""An exception nobody caught still has to reach the phone as a 500: without the CORS
headers its WebView rejects the answer, and the app takes that for no connection."""

import pytest
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_an_unhandled_error_is_a_500_with_the_cors_headers():
    from klara.config import get_settings
    from klara.main import create_app

    app = create_app()

    @app.get("/boom")
    async def boom():
        raise RuntimeError("boom")

    origin = get_settings().cors_origin_list[0]
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        r = await ac.get("/boom", headers={"Origin": origin})
    assert r.status_code == 500
    assert r.headers["access-control-allow-origin"] == origin
    assert "boom" not in r.text

"""/tts paga al proveedor de voz en cada fallo de caché: sin sesión no llega a sintetizar."""

from uuid import uuid4

from klara.routers import tts as tts_ruta
from tests.test_srs_next import _login
from tests.test_tts_service import FakeTTS


def _proveedor(monkeypatch) -> FakeTTS:
    fake = FakeTTS()
    monkeypatch.setattr(tts_ruta, "_build_provider", lambda settings, locale: fake)
    return fake


async def test_sin_sesion_no_sintetiza(client, monkeypatch):
    fake = _proveedor(monkeypatch)

    r = await client.get("/api/v1/tts", params={"text": f"Hallo {uuid4()}", "lang": "de"})

    assert r.status_code == 401
    assert fake.calls == []


async def test_con_sesion_sintetiza_una_vez_y_no_en_caches_compartidas(
    client, seed_invite, app_settings, monkeypatch
):
    fake = _proveedor(monkeypatch)
    cookie = await _login(client, seed_invite, app_settings)
    params = {"text": f"Hallo {uuid4()}", "lang": "de"}

    primera = await client.get("/api/v1/tts", params=params, headers=cookie)
    segunda = await client.get("/api/v1/tts", params=params, headers=cookie)

    assert (primera.status_code, segunda.status_code) == (200, 200)
    assert primera.content == b"x"
    assert (primera.headers["x-tts-cache"], segunda.headers["x-tts-cache"]) == ("MISS", "HIT")
    assert primera.headers["cache-control"].startswith("private")
    assert len(fake.calls) == 1

"""The browser comes back from Google to an API URL: whatever happened there, it has to land in the app."""

from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

CALLBACK = "/api/v1/auth/google/callback"
EMAIL = "ana@example.com"


@pytest.fixture
def google(app_settings, monkeypatch):
    """Google configured, and its two answers replaced. Ask for it before `client`, which reads the settings."""
    from httpx_oauth.clients.google import GoogleOAuth2

    async def token(self, *args, **kwargs):
        return {"access_token": "x"}

    async def who(self, token):
        return "g-1", EMAIL

    monkeypatch.setattr(GoogleOAuth2, "get_access_token", token)
    monkeypatch.setattr(GoogleOAuth2, "get_id_email", who)
    app_settings(
        GOOGLE_OAUTH_CLIENT_ID="id", GOOGLE_OAUTH_CLIENT_SECRET="secret", INITIAL_OWNER_EMAIL=""
    )


async def _come_back(client):
    """To Google and back, with the real state and its cookie."""
    start = await client.get("/api/v1/auth/google/authorize")
    state = parse_qs(urlsplit(start.json()["authorization_url"]).query)["state"][0]
    return await client.get(
        CALLBACK,
        params={"code": "c", "state": state},
        headers={"Cookie": start.headers["set-cookie"].split(";")[0]},
    )


@pytest.mark.asyncio
async def test_a_known_account_enters_the_app(google, client, seed_invite):
    invite = await seed_invite(email=None)
    r = await client.post(
        "/api/v1/auth/register",
        json={"email": EMAIL, "password": "hunter2hunter2", "invite_token": invite},
    )
    assert r.status_code == 201, r.text

    r = await _come_back(client)
    assert (r.status_code, r.headers["location"]) == (302, "/")
    assert "klara_session=" in r.headers["set-cookie"]


@pytest.mark.asyncio
async def test_an_account_without_invitation_goes_to_the_login_with_the_reason(google, client):
    r = await _come_back(client)
    assert (r.status_code, r.headers["location"]) == (302, "/login?google=invite")
    assert "set-cookie" not in r.headers


@pytest.mark.asyncio
async def test_cancelling_on_googles_page_goes_back_to_the_login(google, client):
    r = await client.get(CALLBACK, params={"error": "access_denied", "state": "s"})
    assert (r.status_code, r.headers["location"]) == (302, "/login")


@pytest.mark.asyncio
async def test_an_expired_or_foreign_state_goes_to_the_login_with_a_failure(google, client):
    r = await client.get(CALLBACK, params={"code": "c", "state": "not-a-state"})
    assert (r.status_code, r.headers["location"]) == (302, "/login?google=failed")


@pytest.mark.asyncio
async def test_an_error_nobody_caught_goes_to_the_login_too(google, client, monkeypatch):
    from httpx_oauth.clients.google import GoogleOAuth2

    async def no_answer(self, token):
        raise httpx.ReadTimeout("no answer")

    monkeypatch.setattr(GoogleOAuth2, "get_id_email", no_answer)
    r = await _come_back(client)
    assert (r.status_code, r.headers["location"]) == (302, "/login?google=failed")

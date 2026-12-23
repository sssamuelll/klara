import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ApiError, api } from "../api/client";
import type { InvitePublic } from "../api/types";
import { AccountExists, useAuth } from "../lib/auth";
import { errorText } from "../lib/errorText";
import { detectBrowserLang } from "../lib/preferences";

export default function Signup() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { signup } = useAuth();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get("invite");

  const [invite, setInvite] = useState<InvitePublic | null>(null);
  const [inviteLoading, setInviteLoading] = useState<boolean>(Boolean(inviteToken));
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [unread, setUnread] = useState(false); // the check itself failed: the link may be fine
  const [attempt, setAttempt] = useState(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Validate the invite token on mount; bail fast if it's stale or unknown.
  useEffect(() => {
    if (!inviteToken) return;
    let cancelled = false;
    setInviteLoading(true);
    setInviteError(null);
    setUnread(false);
    (async () => {
      try {
        const body = await api.publicInvitation(inviteToken);
        if (cancelled) return;
        setInvite(body);
        if (body.email) setEmail(body.email);
        if (body.state !== "active") {
          const key =
            body.state === "expired"
              ? "auth.signup.error.inviteExpired"
              : body.state === "used"
              ? "auth.signup.error.inviteUsed"
              : "auth.signup.error.inviteRevoked";
          setInviteError(t(key));
        }
      } catch (e) {
        if (cancelled) return;
        const unknown = e instanceof ApiError && e.status === 404;
        setInviteError(unknown ? t("auth.signup.error.inviteInvalid") : errorText(e));
        setUnread(!unknown);
      } finally {
        if (!cancelled) setInviteLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inviteToken, attempt, t]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError(t("auth.signup.error.passwordMismatch"));
      return;
    }
    if (!inviteToken) return;
    setSubmitting(true);
    setError(null);
    try {
      await signup({
        email: email.trim().toLowerCase(),
        password,
        native_language: detectBrowserLang() ?? undefined,
        invite_token: inviteToken,
      });
      navigate("/", { replace: true });
    } catch (e2) {
      setError(
        e2 instanceof AccountExists
          ? t("auth.signup.error.accountExists")
          : e2 instanceof ApiError && e2.status === 422
            ? t("waitlist.error.invalid")
            : errorText(e2),
      );
    } finally {
      setSubmitting(false);
    }
  }

  // No token → invitation-only gate.
  if (!inviteToken) {
    return (
      <main className="k-live">
        <header className="k-hero k-hero--quiet">
          <h1 className="k-hero__title">{t("auth.signup.inviteOnly.title")}</h1>
          <p className="k-hero__dek">{t("auth.signup.inviteOnly.body")}</p>
        </header>
        <hr className="k-hairline" />
        <div className="k-wrap">
          <Link className="k-btn" to="/login">{t("auth.signup.loginLink")}</Link>
        </div>
      </main>
    );
  }

  if (inviteLoading) {
    return (
      <main className="k-live">
        <p className="k-note" role="status">{t("common.loading")}</p>
      </main>
    );
  }

  if (inviteError) {
    return (
      <main className="k-live">
        <header className="k-hero k-hero--quiet">
          <h1 className="k-hero__title">{t("auth.signup.inviteOnly.title")}</h1>
        </header>
        <hr className="k-hairline" />
        <div className="k-error" role="alert">
          {inviteError}{" "}
          {unread && (
            <button type="button" className="k-btn k-btn--text" onClick={() => setAttempt((n) => n + 1)}>
              {t("hoy.reintentar")}
            </button>
          )}
        </div>
        <div className="k-wrap">
          <Link className="k-btn" to="/login">{t("auth.signup.loginLink")}</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="k-live">
      <header className="k-hero k-hero--quiet">
        <h1 className="k-hero__title">{t("auth.signup.invitedTitle")}</h1>
        <p className="k-hero__dek">{t("auth.signup.invitedSub")}</p>
      </header>
      <hr className="k-hairline" />

      {error && <div className="k-error" role="alert">{error}</div>}

      <form onSubmit={onSubmit}>
        <label className="k-field">
          <span className="k-field__label">{t("auth.signup.emailLabel")}</span>
          <input
            className="k-field__input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting || Boolean(invite?.email)}
          />
        </label>

        <label className="k-field">
          <span className="k-field__label">{t("auth.signup.passwordLabel")}</span>
          <input
            className="k-field__input"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
          />
        </label>

        <label className="k-field">
          <span className="k-field__label">{t("auth.signup.confirmLabel")}</span>
          <input
            className="k-field__input"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={submitting}
          />
        </label>

        <div className="k-wrap">
          <button type="submit" className="k-btn" disabled={submitting}>
            {t("auth.signup.submit")}
          </button>
        </div>
      </form>

      <footer className="k-topline k-topline--foot">
        <Link className="k-link" to="/login">{t("auth.signup.loginLink")}</Link>
      </footer>
    </main>
  );
}

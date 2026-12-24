import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../lib/auth";
import KlaraMark from "./KlaraMark";

/** The session could not be read. It may well be there, so this is neither the app nor the way in. */
export default function SessionError() {
  const { t } = useTranslation();
  const { error, reload } = useAuth();
  const [asking, setAsking] = useState(false);

  return (
    <main className="k-page">
      <header className="k-topline">
        <span className="k-topline__mark"><KlaraMark size={14} /><span className="wordmark">Klara</span></span>
      </header>
      <p className="k-error" role="alert">
        {error}{" "}
        <button
          type="button"
          className="k-btn k-btn--text"
          disabled={asking}
          aria-busy={asking}
          onClick={() => {
            setAsking(true);
            void reload().finally(() => setAsking(false));
          }}
        >
          {t("hoy.reintentar")}
        </button>
      </p>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import styles from "./PlayPage.module.scss";

/** Only Chrome, Edge and similar browsers send this event, so it isn't in TypeScript's own types. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

/** Puts the games on the visitor's computer as an app. Shown only where the browser can do that. */
export function InstallButton() {
  const [offer, setOffer] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onOffer = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallEvent);
    };
    const onInstalled = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", onOffer);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onOffer);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!offer) return null;

  return (
    <button
      type="button"
      className={styles.install}
      onClick={async () => {
        await offer.prompt();
        // The browser lets each offer be used once.
        setOffer(null);
      }}
    >
      Install as an app
    </button>
  );
}

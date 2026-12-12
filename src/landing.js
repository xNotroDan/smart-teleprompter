import "./styles/index.css";

// Register the service worker (offline support / installable PWA).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(registration => {
      // Check when returning to the app. Never reload an active filming session.
      window.addEventListener("focus", () => registration.update().catch(() => {}));
    }).catch(() => {});
  });
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// A cached HTML shell can outlive a deploy. When a hashed chunk it references
// is gone, reload once to pick up the new shell instead of failing the match.
const RETRY_KEY = "breakout.preload-retry";
window.addEventListener("vite:preloadError", () => {
  if (sessionStorage.getItem(RETRY_KEY)) return;
  sessionStorage.setItem(RETRY_KEY, "1");
  location.reload();
});
sessionStorage.removeItem(RETRY_KEY);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

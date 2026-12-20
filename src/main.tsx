import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import { ConfigErrorScreen } from "./components/config-error-screen";

const root = ReactDOM.createRoot(document.getElementById("root")!);

// App is imported lazily so a missing Supabase configuration, which throws while
// the client module loads, can be shown as a readable screen instead of a blank page.
import("./App.tsx")
  .then(({ default: App }) => {
    root.render(<App />);
  })
  .catch((error: unknown) => {
    console.error("App failed to start:", error);
    const isConfig = error instanceof Error && error.name === "SupabaseConfigError";
    root.render(
      <ConfigErrorScreen
        title={isConfig ? "Configuration needed" : "The app failed to start"}
        message={
          isConfig
            ? (error as Error).message
            : "Something went wrong while loading the app. Reload the page; if it keeps happening, contact the administrator."
        }
      />,
    );
  });

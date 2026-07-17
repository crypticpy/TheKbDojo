import React from "react";

export default function Custom500(): JSX.Element {
  return (
    <main
      style={{
        padding: 24,
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      }}
    >
      <h1 style={{ marginBottom: 12 }}>500 — Internal Server Error</h1>
      <p>Something went wrong. Please try again later.</p>
    </main>
  );
}

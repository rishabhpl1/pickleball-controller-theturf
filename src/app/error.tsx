"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <h1>Unable to display this page</h1>
      <p>Try again or reconnect to your device.</p>
      <button onClick={reset}>Try again</button>
    </main>
  );
}

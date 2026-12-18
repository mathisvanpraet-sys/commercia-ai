/** Compact Suspense fallback while PrivateGate resolves the session. */
export function SessionLoading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center bg-canvas px-6">
      <div className="surface-card w-full max-w-sm animate-pulse p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turquoise">
          Commercia AI
        </p>
        <p className="mt-3 text-sm text-muted">Vérification de la session…</p>
      </div>
    </div>
  );
}

"use client";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center bg-canvas px-6">
      <div className="surface-card w-full max-w-md p-8 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-warm">Erreur</p>
        <h1 className="mt-3 font-display text-3xl text-ink">Une erreur est survenue</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          La page n&apos;a pas pu s&apos;afficher. Réessayez, ou revenez au tableau de bord.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button type="button" onClick={reset} className="btn-primary">
            Réessayer
          </button>
          <a href="/dashboard" className="btn-secondary">
            Tableau de bord
          </a>
        </div>
      </div>
    </div>
  );
}

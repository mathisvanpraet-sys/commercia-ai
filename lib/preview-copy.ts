import type { Account } from "@/lib/account";

export const PREVIEW_SIMULATION_NOTICE =
  "Preview : simulations uniquement. Aucun appel IA réel, aucun crédit débité, aucun paiement demandé.";

export function isPreviewSimulationAccount(account: Account | null | undefined): boolean {
  return account?.previewSimulation === true;
}

export function toolQuotaStatusLine(account: Account, planLabel: string): string {
  const textUsed = account.quotas?.text.used ?? account.used;
  const textLimit = account.quotas?.text.limit ?? account.limit;
  const imageUsed = account.quotas?.images.used ?? 0;
  const imageLimit = account.quotas?.images.limit ?? 0;
  if (account.previewSimulation) {
    return `Offre ${planLabel} · texte ${textUsed} / ${textLimit} · images ${imageUsed} / ${imageLimit} · ${PREVIEW_SIMULATION_NOTICE}`;
  }
  if (account.isAdmin) {
    return `Mode test administrateur · texte ${account.used} / ${account.limit} · images ${imageUsed} / ${imageLimit} · mode réel`;
  }
  if (account.mode === "demo") {
    return `Offre ${planLabel} · texte ${textUsed} / ${textLimit} · images ${imageUsed} / ${imageLimit} · mode démo texte (crédits texte non consommés ; images hors démo)`;
  }
  return `Offre ${planLabel} · texte ${textUsed} / ${textLimit} · images ${imageUsed} / ${imageLimit} · mode réel (1 crédit si succès)`;
}

export function textCreditConsumedNotice(
  account: Account | null | undefined,
  liveNotice: string,
  persisted?: boolean,
): string {
  if (account?.previewSimulation) {
    if (persisted === true) {
      return "Simulation Preview enregistrée. Aucun crédit texte n'a été débité.";
    }
    if (persisted === false) {
      return "Simulation Preview affichée. Elle n'a pas été enregistrée dans la bibliothèque. Aucun crédit texte n'a été débité.";
    }
    return "Simulation Preview prête. Aucun crédit texte n'a été débité.";
  }
  return liveNotice;
}

export function imageCreditConsumedNotice(
  account: Account | null | undefined,
  liveNotice: string,
  persisted?: boolean,
): string {
  if (account?.previewSimulation) {
    if (persisted === true) {
      return "Simulation Preview enregistrée. Aucun crédit image n'a été débité.";
    }
    if (persisted === false) {
      return "Simulation Preview affichée. Elle n'a pas été enregistrée dans la bibliothèque. Aucun crédit image n'a été débité.";
    }
    return "Simulation Preview prête. Aucun crédit image n'a été débité.";
  }
  return liveNotice;
}

export const LIBRARY_PERSIST_FAILED_NOTICE =
  "Le résultat s'affiche ici, mais il n'a pas été enregistré dans la bibliothèque.";

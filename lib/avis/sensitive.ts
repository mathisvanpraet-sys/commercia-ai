const SENSITIVE_PATTERNS: Array<{ reason: string; pattern: RegExp }> = [
  {
    reason: "Accusation grave / illégalité alléguée",
    pattern: /\b(vol|voleur|arnaque|escroquerie|fraude|illégal|illegal)\b/i,
  },
  {
    reason: "Menace juridique",
    pattern: /\b(avocat|tribunal|plainte|procès|proces|poursuivre|mise en demeure|juridique)\b/i,
  },
  {
    reason: "Sécurité",
    pattern: /\b(danger|sécurité|securite|incendie|intoxication|allergie sévère|allergie severe)\b/i,
  },
  {
    reason: "Discrimination alléguée",
    pattern: /\b(racis|sexis|discrimin|homophob|handiphob)\w*/i,
  },
  {
    reason: "Santé",
    pattern: /\b(maladie|hôpital|hopital|médecin|medecin|santé|sante|contamination|intoxiqué|intoxique)\b/i,
  },
  {
    reason: "Données personnelles",
    pattern: /\b(\d{2}[./]\d{2}[./]\d{2,4}|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+?\d[\d\s.-]{8,}\d)\b/i,
  },
  {
    reason: "Litige important / agression",
    pattern: /\b(agression|violence|harcèlement|harcelement|menace|police)\b/i,
  },
];

export function detectSensitiveSituations(text: string): {
  sensitive: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  for (const item of SENSITIVE_PATTERNS) {
    if (item.pattern.test(text)) reasons.push(item.reason);
  }
  return { sensitive: reasons.length > 0, reasons: [...new Set(reasons)] };
}

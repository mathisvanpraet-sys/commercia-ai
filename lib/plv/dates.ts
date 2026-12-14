export type DateValidation = {
  ok: boolean;
  start: Date | null;
  end: Date | null;
  error: string | null;
  warning: string | null;
  phrase: string;
  startIso: string;
  endIso: string;
  startDisplay: string;
  endDisplay: string;
};

const MONTHS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Parse JJ/MM/AAAA strictly. Never invents a date. */
export function parseFrenchDate(raw: string): Date | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function formatFrenchDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()}`;
}

export function formatFrenchLongDate(date: Date): string {
  return `${date.getDate()} ${MONTHS_FR[date.getMonth()]} ${date.getFullYear()}`;
}

/** Convert HTML date input (YYYY-MM-DD) to JJ/MM/AAAA. */
export function isoToFrenchDate(iso: string): string {
  const match = (iso ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function frenchToIsoDate(raw: string): string {
  const date = parseFrenchDate(raw);
  if (!date) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function buildOfferPhrase(start: Date | null, end: Date | null): string {
  if (start && end) {
    return `Offre valable du ${formatFrenchLongDate(start)} au ${formatFrenchLongDate(end)}`;
  }
  if (start) return `Offre valable à partir du ${formatFrenchLongDate(start)}`;
  if (end) return `Offre valable jusqu'au ${formatFrenchLongDate(end)}`;
  return "";
}

export function validatePromotionDates(input: {
  dateStart: string;
  dateEnd: string;
  now?: Date;
}): DateValidation {
  const now = startOfDay(input.now ?? new Date());
  const startRaw = (input.dateStart ?? "").trim();
  const endRaw = (input.dateEnd ?? "").trim();

  const empty: DateValidation = {
    ok: true,
    start: null,
    end: null,
    error: null,
    warning: null,
    phrase: "",
    startIso: "",
    endIso: "",
    startDisplay: "",
    endDisplay: "",
  };

  if (!startRaw && !endRaw) return empty;

  let start: Date | null = null;
  let end: Date | null = null;

  if (startRaw) {
    start = parseFrenchDate(startRaw);
    if (!start) {
      return {
        ...empty,
        ok: false,
        error: "Date de début invalide. Utilisez le format JJ/MM/AAAA.",
      };
    }
  }
  if (endRaw) {
    end = parseFrenchDate(endRaw);
    if (!end) {
      return {
        ...empty,
        ok: false,
        error: "Date de fin invalide. Utilisez le format JJ/MM/AAAA.",
      };
    }
  }

  if (start && end && end < start) {
    return {
      ...empty,
      ok: false,
      start,
      end,
      startDisplay: formatFrenchDate(start),
      endDisplay: formatFrenchDate(end),
      startIso: frenchToIsoDate(formatFrenchDate(start)),
      endIso: frenchToIsoDate(formatFrenchDate(end)),
      error: "La date de fin ne peut pas être antérieure à la date de début.",
    };
  }

  let warning: string | null = null;
  if (end && end < now) {
    warning = "Attention : cette promotion est déjà terminée.";
  } else if (!end && start && start < now) {
    warning = "Attention : la date de début est déjà passée.";
  }

  return {
    ok: true,
    start,
    end,
    error: null,
    warning,
    phrase: buildOfferPhrase(start, end),
    startIso: start ? frenchToIsoDate(formatFrenchDate(start)) : "",
    endIso: end ? frenchToIsoDate(formatFrenchDate(end)) : "",
    startDisplay: start ? formatFrenchDate(start) : "",
    endDisplay: end ? formatFrenchDate(end) : "",
  };
}

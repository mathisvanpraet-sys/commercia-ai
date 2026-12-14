export const CALENDAR_SECTORS = [
  "Supermarché",
  "Commerce alimentaire",
  "Boulangerie",
  "Boucherie",
  "Restaurant",
  "Boutique de vêtements",
  "Magasin de chaussures",
  "Beauté et cosmétique",
  "Animalerie",
  "Électronique",
  "Commerce indépendant",
  "Autre activité",
] as const;

export type CalendarSector = (typeof CALENDAR_SECTORS)[number];

export const CALENDAR_NETWORKS = ["Instagram", "Facebook", "TikTok"] as const;
export type CalendarNetwork = (typeof CALENDAR_NETWORKS)[number];

export const CALENDAR_CONTENT_TYPES = [
  "Produit",
  "Promotion",
  "Nouveauté",
  "Service",
  "Conseil",
  "Coulisses",
  "Témoignage",
  "Jeu-concours",
  "Événement",
  "Saisonnier",
] as const;

export type CalendarContentType = (typeof CALENDAR_CONTENT_TYPES)[number];

/** Stored values (ASCII-safe for SQL CHECK). */
export const CALENDAR_STATUSES = [
  "Idee",
  "A preparer",
  "Pret",
  "Programme",
  "Publie",
  "Annule",
] as const;

export type CalendarStatus = (typeof CALENDAR_STATUSES)[number];

export const CALENDAR_STATUS_LABELS: Record<CalendarStatus, string> = {
  Idee: "Idée",
  "A preparer": "À préparer",
  Pret: "Prêt",
  Programme: "Programmé",
  Publie: "Publié",
  Annule: "Annulé",
};

export const CALENDAR_FREQUENCIES = [
  "3 posts / semaine",
  "5 posts / semaine",
  "1 post / jour",
  "Mix réseaux (variable)",
] as const;

export type CalendarBrief = {
  companyName: string;
  sector: CalendarSector | string;
  audience: string;
  networks: CalendarNetwork[];
  goals: string;
  frequency: string;
  promotions: string;
  events: string;
  startDate: string; // YYYY-MM-DD
};

export type MarketingPost = {
  id: string;
  dayIndex: number;
  date: string; // YYYY-MM-DD
  objective: string;
  contentType: string;
  network: string;
  subject: string;
  hook: string;
  body: string;
  hashtags: string;
  suggestedTime: string;
  visualIdea: string;
  cta: string;
  status: CalendarStatus;
  campaignId: string | null;
};

export type MarketingCampaign = {
  id: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  objective: string;
  networks: string[];
  status: CalendarStatus;
  postIds: string[];
};

export type MarketingCalendar = {
  id: string;
  creationId: string | null;
  title: string;
  brief: CalendarBrief;
  posts: MarketingPost[];
  campaigns: MarketingCampaign[];
  demo: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CalendarCreationPayload = {
  kind: "marketing-calendar";
  version: 1;
  calendarId: string;
  title: string;
  brief: CalendarBrief;
  posts: MarketingPost[];
  campaigns: MarketingCampaign[];
};

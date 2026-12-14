/**
 * Future review-platform connectors.
 * V1 is paste-only: no automatic fetch or publish without explicit auth + API config.
 */
export const AVIS_FUTURE_CONNECTORS = [
  {
    id: "google_business_profile",
    label: "Google Business Profile",
    status: "planned" as const,
    canFetch: false,
    canPublish: false,
  },
  {
    id: "facebook",
    label: "Facebook",
    status: "planned" as const,
    canFetch: false,
    canPublish: false,
  },
  {
    id: "tripadvisor",
    label: "Tripadvisor",
    status: "planned" as const,
    canFetch: false,
    canPublish: false,
  },
  {
    id: "trustpilot",
    label: "Trustpilot",
    status: "planned" as const,
    canFetch: false,
    canPublish: false,
  },
] as const;

export type AvisConnectorId = (typeof AVIS_FUTURE_CONNECTORS)[number]["id"];

export function isConnectorFetchEnabled(_id: AvisConnectorId) {
  return false;
}

export function isConnectorPublishEnabled(_id: AvisConnectorId) {
  return false;
}

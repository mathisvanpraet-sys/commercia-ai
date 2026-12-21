/**
 * Classify a service_role probe of org_billing_for_user.
 * Live Preview grants EXECUTE to authenticated only.
 * Permission denied proves the function exists and service_role is correctly refused.
 * A successful service_role call is an unexpected privilege expansion.
 */
export function classifyOrgBillingServiceRoleProbe(errorMessage: string | null | undefined): {
  functionPresent: boolean;
  serviceRoleExecuteDenied: boolean;
  unexpectedServiceRoleSuccess: boolean;
  missingFunction: boolean;
} {
  const message = (errorMessage ?? "").toLowerCase();
  if (!message) {
    return {
      functionPresent: true,
      serviceRoleExecuteDenied: false,
      unexpectedServiceRoleSuccess: true,
      missingFunction: false,
    };
  }
  const missingFunction =
    message.includes("could not find the function") ||
    message.includes("pgrst202") ||
    message.includes("does not exist");
  const denied =
    message.includes("permission denied") ||
    message.includes("42501") ||
    message.includes("not authorized");
  return {
    functionPresent: !missingFunction,
    serviceRoleExecuteDenied: denied && !missingFunction,
    unexpectedServiceRoleSuccess: false,
    missingFunction,
  };
}

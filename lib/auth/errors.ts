/** User-facing Auth error messages (safe to unit-test without Next path aliases). */
export function authErrorMessage(code: string | undefined, message: string) {
  const text = message.toLowerCase();
  if (code === "user_already_exists" || text.includes("already registered")) {
    return "Un compte existe déjà avec cet e-mail.";
  }
  if (code === "email_not_confirmed" || text.includes("email not confirmed")) {
    return "Confirmez votre e-mail avant de vous connecter.";
  }
  if (code === "invalid_credentials" || text.includes("invalid login")) {
    return "E-mail ou mot de passe incorrect.";
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    text.includes("rate limit") ||
    text.includes("once every") ||
    text.includes("security purposes")
  ) {
    return "Trop d'e-mails envoyés. Patientez une minute, puis réessayez.";
  }
  return "L'opération a échoué. Réessayez.";
}

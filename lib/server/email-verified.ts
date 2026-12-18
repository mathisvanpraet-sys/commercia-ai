/** Fail closed: unconfirmed mailboxes cannot generate, pay, or spend provider credits. */
export function isEmailVerifiedForPaidAction(account: {
  emailVerified?: boolean;
  isAdmin?: boolean;
}): boolean {
  return Boolean(account.isAdmin || account.emailVerified);
}

export const EMAIL_UNVERIFIED_ERROR =
  "Confirmez votre e-mail avant d'utiliser cette action.";

/**
 * French Auth e-mail templates for Commercia AI.
 * GoTrue placeholders such as {{ .ConfirmationURL }} must stay intact.
 */

export const AUTH_EMAIL_BRAND = {
  name: "Commercia AI",
  navy: "#070b1a",
  card: "#121830",
  ink: "#eef2ff",
  muted: "#9aa3c7",
  accent: "#3b82f6",
  line: "rgba(148, 163, 255, 0.18)",
} as const;

function layout(opts: {
  preheader: string;
  title: string;
  intro: string;
  ctaLabel?: string;
  ctaHrefVar?: string;
  extraHtml?: string;
}): string {
  const button =
    opts.ctaLabel && opts.ctaHrefVar
      ? `<tr>
            <td style="padding:8px 28px 20px 28px;">
              <a href="${opts.ctaHrefVar}" style="display:inline-block;background:${AUTH_EMAIL_BRAND.accent};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;line-height:1.2;padding:14px 22px;border-radius:999px;">${opts.ctaLabel}</a>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 24px 28px;color:${AUTH_EMAIL_BRAND.muted};font-size:13px;line-height:1.6;">
              Si le bouton ne s’ouvre pas, copiez ce lien dans votre navigateur :<br />
              <a href="${opts.ctaHrefVar}" style="color:#38bdf8;word-break:break-all;">${opts.ctaHrefVar}</a>
            </td>
          </tr>`
      : "";

  return `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${opts.title}</title>
  </head>
  <body style="margin:0;padding:0;background:${AUTH_EMAIL_BRAND.navy};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${opts.preheader}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${AUTH_EMAIL_BRAND.navy};padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${AUTH_EMAIL_BRAND.card};border:1px solid ${AUTH_EMAIL_BRAND.line};border-radius:24px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;">
            <tr>
              <td style="padding:24px 28px 8px 28px;">
                <p style="margin:0;color:#38bdf8;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;font-weight:700;">Commercia AI</p>
                <h1 style="margin:12px 0 0 0;color:${AUTH_EMAIL_BRAND.ink};font-size:26px;line-height:1.25;">${opts.title}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 28px 8px 28px;color:${AUTH_EMAIL_BRAND.muted};font-size:16px;line-height:1.65;">
                ${opts.intro}
              </td>
            </tr>
            ${button}
            ${opts.extraHtml ?? ""}
            <tr>
              <td style="padding:8px 28px 28px 28px;color:${AUTH_EMAIL_BRAND.muted};font-size:13px;line-height:1.6;">
                Cet e-mail concerne votre espace commerçant Commercia AI. Si vous n’êtes pas à l’origine de cette demande, ignorez simplement ce message.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export const AUTH_EMAIL_TEMPLATES = {
  confirmation: {
    subject: "Confirmez votre compte Commercia AI",
    html: layout({
      preheader: "Confirmez votre adresse e-mail pour ouvrir votre espace Commercia AI.",
      title: "Confirmez votre inscription",
      intro:
        "Bonjour,<br /><br />Merci d’avoir créé votre compte Commercia AI. Pour préparer vos publications, descriptions et promotions, confirmez d’abord votre adresse e-mail.",
      ctaLabel: "Confirmer mon adresse e-mail",
      ctaHrefVar: "{{ .ConfirmationURL }}",
    }),
  },
  recovery: {
    subject: "Réinitialisez votre mot de passe Commercia AI",
    html: layout({
      preheader: "Choisissez un nouveau mot de passe pour votre compte Commercia AI.",
      title: "Réinitialiser votre mot de passe",
      intro:
        "Bonjour,<br /><br />Vous avez demandé à réinitialiser le mot de passe de votre compte Commercia AI. Cliquez sur le bouton ci-dessous pour en choisir un nouveau. Ce lien expire rapidement.",
      ctaLabel: "Choisir un nouveau mot de passe",
      ctaHrefVar: "{{ .ConfirmationURL }}",
    }),
  },
  emailChange: {
    subject: "Confirmez votre nouvelle adresse e-mail Commercia AI",
    html: layout({
      preheader: "Confirmez le changement d’adresse e-mail de votre compte Commercia AI.",
      title: "Confirmez votre nouvelle adresse",
      intro:
        "Bonjour,<br /><br />Une demande a été faite pour modifier l’adresse e-mail de votre compte Commercia AI. Confirmez <strong>{{ .NewEmail }}</strong> comme nouvelle adresse pour continuer à recevoir vos messages de compte.",
      ctaLabel: "Confirmer la nouvelle adresse",
      ctaHrefVar: "{{ .ConfirmationURL }}",
    }),
  },
  invite: {
    subject: "Invitation à rejoindre Commercia AI",
    html: layout({
      preheader: "Vous êtes invité à ouvrir un accès Commercia AI.",
      title: "Vous êtes invité",
      intro:
        "Bonjour,<br /><br />Vous avez été invité à rejoindre Commercia AI, l’espace qui aide les commerces à préparer leurs contenus marketing. Acceptez l’invitation pour créer votre accès.",
      ctaLabel: "Accepter l’invitation",
      ctaHrefVar: "{{ .ConfirmationURL }}",
    }),
  },
  magicLink: {
    subject: "Votre lien de connexion Commercia AI",
    html: layout({
      preheader: "Connectez-vous à Commercia AI avec ce lien sécurisé.",
      title: "Connexion à votre espace",
      intro:
        "Bonjour,<br /><br />Voici votre lien de connexion à Commercia AI. Il est personnel et expire rapidement. Si un code vous est demandé, utilisez : <strong>{{ .Token }}</strong>",
      ctaLabel: "Ouvrir mon espace",
      ctaHrefVar: "{{ .ConfirmationURL }}",
    }),
  },
  reauthentication: {
    subject: "{{ .Token }} est votre code Commercia AI",
    html: layout({
      preheader: "Un code de confirmation est nécessaire pour continuer.",
      title: "Confirmez que c’est bien vous",
      intro:
        "Bonjour,<br /><br />Pour protéger votre compte Commercia AI, saisissez ce code de confirmation :",
      extraHtml: `<tr>
            <td style="padding:8px 28px 20px 28px;">
              <p style="margin:0;display:inline-block;background:#0b1228;border:1px solid ${AUTH_EMAIL_BRAND.line};border-radius:16px;padding:14px 18px;color:${AUTH_EMAIL_BRAND.ink};font-size:28px;letter-spacing:0.18em;font-weight:700;">{{ .Token }}</p>
            </td>
          </tr>`,
    }),
  },
  passwordChanged: {
    subject: "Votre mot de passe Commercia AI a été modifié",
    html: layout({
      preheader: "Le mot de passe de votre compte Commercia AI vient d’être modifié.",
      title: "Mot de passe modifié",
      intro:
        "Bonjour,<br /><br />Le mot de passe de votre compte Commercia AI a bien été modifié. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.",
      extraHtml: `<tr>
            <td style="padding:8px 28px 20px 28px;color:${AUTH_EMAIL_BRAND.muted};font-size:16px;line-height:1.65;">
              Si vous n’êtes pas à l’origine de ce changement, réinitialisez immédiatement votre mot de passe depuis la page « Mot de passe oublié » et contactez l’assistance.
            </td>
          </tr>`,
    }),
  },
} as const;

export type AuthEmailTemplateId = keyof typeof AUTH_EMAIL_TEMPLATES;

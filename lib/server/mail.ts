import "server-only";
import { Resend } from "resend";

const ink = "#1a1814";
const muted = "#6f675e";
const pine = "#1e5c40";
const gold = "#9a7433";
const canvas = "#f3efe7";
const card = "#fffdf9";

type MailMessage = {
  to: string;
  subject: string;
  html: string;
};

export function mailConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (!key || !key.startsWith("re_") || !from) return null;
  return { key, from };
}

function resendError(message: string) {
  const text = message.toLowerCase();
  if (text.includes("api key")) return "La clé Resend est refusée.";
  if (text.includes("domain") || text.includes("verified") || text.includes("from")) {
    return "L'adresse d'expéditeur n'est pas vérifiée chez Resend.";
  }
  return "Resend a refusé l'envoi.";
}

export async function sendMail(message: MailMessage): Promise<{ ok: true } | { ok: false; error: string }> {
  const config = mailConfig();
  if (!config) return { ok: false, error: "L'expéditeur d'e-mail n'est pas configuré." };
  const resend = new Resend(config.key);
  const { error } = await resend.emails.send({
    from: config.from,
    to: message.to,
    subject: message.subject,
    html: message.html,
  });
  if (error) return { ok: false, error: resendError(error.message) };
  return { ok: true };
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function escapeText(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function layout(title: string, paragraphs: string[], action?: { href: string; label: string }) {
  const button = action
    ? `<tr><td style="padding:8px 0 20px"><a href="${escapeAttr(action.href)}" style="display:inline-block;background:${pine};color:#ffffff;text-decoration:none;border-radius:999px;padding:12px 22px;font-size:14px;font-weight:600">${escapeText(action.label)}</a></td></tr>`
    : "";
  const body = paragraphs
    .map((paragraph) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${ink}">${paragraph}</p>`)
    .join("");
  return `<div style="margin:0;padding:32px 16px;background:${canvas}">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:${card};border:1px solid #e4dcd0;border-radius:24px">
      <tr><td style="height:8px;background:${pine};border-radius:24px 24px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>
      <tr><td style="padding:32px 32px 8px;font-family:Georgia,serif;color:${ink}">
        <p style="margin:0 0 18px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:${gold}">Commercia AI</p>
        <h1 style="margin:0 0 18px;font-size:30px;font-weight:normal;line-height:1.2">${escapeText(title)}</h1>
        ${body}
      </td></tr>
      <tr><td style="padding:0 32px 28px;font-family:Georgia,serif">${button ? `<table role="presentation" cellspacing="0" cellpadding="0">${button}</table>` : ""}
        <p style="margin:8px 0 0;font-size:13px;line-height:1.5;color:${muted}">Commercia AI prépare les textes de votre commerce. Ce message vous a été envoyé parce qu'une action a été demandée sur votre compte.</p>
      </td></tr>
    </table>
  </div>`;
}

export function recoveryEmail(link: string) {
  return layout(
    "Choisissez un nouveau mot de passe",
    [
      "Vous avez demandé à réinitialiser le mot de passe de votre compte.",
      "Ce lien expire rapidement. S'il ne fonctionne plus, demandez-en un nouveau depuis la page Mot de passe oublié.",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message. Votre mot de passe actuel reste inchangé.",
    ],
    { href: link, label: "Définir un nouveau mot de passe" }
  );
}

export function welcomeEmail(name: string) {
  const safeName = name.trim() || "bonjour";
  return layout("Bienvenue", [
    `${escapeText(safeName)}, votre espace Commercia AI est prêt.`,
    "Vous pouvez préparer vos publications, fiches et promotions. En mode démo, les textes sont des exemples : OpenAI n'est pas appelé et vos crédits ne sont pas consommés.",
    "Le mode réel et les offres avancées s'ouvrent lorsque votre compte y est autorisé.",
  ]);
}

export function confirmationEmail(link: string) {
  return layout(
    "Confirmez votre adresse",
    [
      "Bienvenue sur Commercia AI. Confirmez votre adresse pour ouvrir votre espace.",
      "Si vous n'avez pas créé de compte, ignorez ce message.",
    ],
    { href: link, label: "Confirmer mon adresse" }
  );
}

export function organizationInviteEmail(input: {
  organizationName: string;
  roleLabel: string;
  acceptUrl: string;
  expiresAt: string;
}) {
  const expiresLabel = (() => {
    try {
      return new Date(input.expiresAt).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return "dans 7 jours";
    }
  })();
  return layout(
    "Invitation à rejoindre une équipe",
    [
      `Vous êtes invité(e) à rejoindre <strong style="font-weight:600">${escapeText(input.organizationName)}</strong> sur Commercia AI.`,
      `Rôle proposé : ${escapeText(input.roleLabel)}.`,
      `Ce lien expire le ${escapeText(expiresLabel)}. Après acceptation, vous partagerez les quotas IA du compte Business.`,
      "Si vous n'attendiez pas cette invitation, ignorez ce message.",
    ],
    { href: input.acceptUrl, label: "Accepter l'invitation" },
  );
}

import { CALENDAR_STATUS_LABELS, type MarketingCalendar } from "./types.ts";

export function calendarToCsv(calendar: MarketingCalendar): string {
  const header = [
    "Jour",
    "Date",
    "Heure",
    "Reseau",
    "Type",
    "Sujet",
    "Objectif",
    "Accroche",
    "Texte",
    "Hashtags",
    "CTA",
    "Idee visu",
    "Statut",
  ];
  const rows = calendar.posts.map((post) =>
    [
      post.dayIndex,
      post.date,
      post.suggestedTime,
      post.network,
      post.contentType,
      post.subject,
      post.objective,
      post.hook,
      post.body,
      post.hashtags,
      post.cta,
      post.visualIdea,
      CALENDAR_STATUS_LABELS[post.status] ?? post.status,
    ]
      .map((value) => `"${String(value).replace(/"/g, '""')}"`)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}

export function calendarToPrintableHtml(calendar: MarketingCalendar): string {
  const rows = calendar.posts
    .map(
      (post) => `
      <tr>
        <td>${post.dayIndex}</td>
        <td>${post.date}<br/>${post.suggestedTime}</td>
        <td>${post.network}<br/>${post.contentType}</td>
        <td><strong>${escapeHtml(post.subject)}</strong><br/>${escapeHtml(post.hook)}</td>
        <td>${escapeHtml(post.body)}</td>
        <td>${CALENDAR_STATUS_LABELS[post.status] ?? post.status}</td>
      </tr>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(calendar.title)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; padding: 24px; }
    h1 { font-size: 22px; margin-bottom: 4px; }
    p { color: #444; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
    th, td { border: 1px solid #ddd; padding: 8px; vertical-align: top; }
    th { background: #f3f4f6; text-align: left; }
    @media print { button { display: none; } }
  </style>
</head>
<body>
  <button onclick="window.print()">Imprimer / PDF</button>
  <h1>${escapeHtml(calendar.title)}</h1>
  <p>${escapeHtml(calendar.brief.companyName)} · ${escapeHtml(String(calendar.brief.sector))} · début ${calendar.brief.startDate}</p>
  <p>Statut « Programmé » = planification manuelle. Aucune publication automatique sur les réseaux.</p>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Date</th><th>Réseau</th><th>Sujet</th><th>Texte</th><th>Statut</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

import { stdin, stdout } from "node:process";

const testEmails = new Set([
  "camille.audit@commerce.fr",
  "camille.audit2@commerce.fr",
  "camille.ui@commerce.fr",
  "audit.1796991342163@commerce.fr",
  "quota.1796991967660@commerce.fr",
  "gate.1796991967660@commerce.fr",
  "pace.1796991967660@commerce.fr",
  "reset.1796991967660@commerce.fr",
  "verify.1796991967660@commerce.fr",
  "session.1796992022361@commerce.fr",
  "session2.1796992048958@commerce.fr",
]);

const apply = process.argv.includes("--apply");

if (process.argv.length > 3) {
  console.error("Ne passez ni mot de passe ni clé en argument.");
  process.exit(1);
}

if (!apply) {
  console.log("Simulation : création d'un seul compte principal.");
  console.log("Rôle : administrateur. Offre : Free. Quota du mois : 0. Mode : démo.");
  console.log("Aucun compte de test et aucune création ne sont importés.");
  console.log("store.json n'est ni lu ni modifié.");
  console.log("Aucune connexion. Le mot de passe sera demandé seulement avec --apply.");
  process.exit(0);
}

function ask(label) {
  return new Promise((resolve) => {
    stdout.write(label);
    stdin.resume();
    stdin.setEncoding("utf8");
    stdin.once("data", (value) => {
      stdin.pause();
      resolve(String(value).trim());
    });
  });
}

function askHidden(label) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || !stdout.isTTY) {
      reject(new Error("Ouvrez votre propre terminal pour saisir le mot de passe."));
      return;
    }
    stdout.write(label);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (key) => {
      if (key === "\u0003") {
        stdin.setRawMode(false);
        process.exit(1);
      }
      if (key === "\r" || key === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(value);
        return;
      }
      if (key === "\u007f" || key === "\b") {
        value = value.slice(0, -1);
        return;
      }
      if (key < " ") return;
      value += key;
    };
    stdin.on("data", onData);
  });
}

const url = process.env.SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !serviceKey) {
  console.error("Définissez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans ce terminal, sans les afficher.");
  process.exit(1);
}

const email = (await ask("E-mail du compte principal : ")).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || testEmails.has(email)) {
  console.error("Cet e-mail ne peut pas devenir le compte principal.");
  process.exit(1);
}
const name = (await ask("Nom affiché : ")) || email.split("@")[0];
const password = await askHidden("Mot de passe (8 caractères minimum, il ne s'affiche pas) : ");
const confirmation = await askHidden("Confirmez le mot de passe : ");
if (password.length < 8 || password.length > 100 || password !== confirmation) {
  console.error("Le mot de passe n'a pas été retenu.");
  process.exit(1);
}

const endpoint = url.replace(/\/$/, "");
const headers = {
  apikey: serviceKey,
  authorization: `Bearer ${serviceKey}`,
  "content-type": "application/json",
};
const period = new Date().toISOString().slice(0, 7);

const created = await fetch(`${endpoint}/auth/v1/admin/users`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  }),
});
if (!created.ok) {
  console.error(`Création refusée (${created.status}). store.json est intact.`);
  process.exit(1);
}
const account = await created.json();
const userId = account?.id;
if (!userId) {
  console.error("Le compte n'a pas renvoyé d'identifiant. store.json est intact.");
  process.exit(1);
}

const profile = await fetch(`${endpoint}/rest/v1/profiles?id=eq.${userId}`, {
  method: "PATCH",
  headers: { ...headers, prefer: "return=minimal" },
  body: JSON.stringify({ name, shop_name: "", mode: "demo", role: "admin" }),
});
const subscription = await fetch(`${endpoint}/rest/v1/subscriptions?user_id=eq.${userId}`, {
  method: "PATCH",
  headers: { ...headers, prefer: "return=minimal" },
  body: JSON.stringify({ plan: "free", source: "test" }),
});
const usage = await fetch(`${endpoint}/rest/v1/usage_months`, {
  method: "POST",
  headers: { ...headers, prefer: "return=minimal" },
  body: JSON.stringify({ user_id: userId, period, generation_count: 0 }),
});

if (![profile, subscription, usage].every((response) => response.ok)) {
  console.error("Le compte Auth existe, mais le profil, l'offre ou le quota n'a pas été enregistré. store.json est intact.");
  process.exit(1);
}

console.log("Compte principal créé : administrateur, offre Free, quota à 0, mode démo.");
console.log("Aucune création importée. store.json n'a pas été modifié.");

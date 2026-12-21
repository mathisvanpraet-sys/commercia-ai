# Production prep blockers — status report

**Updated:** 2026-12-16 23:15 (Wave A SQL **appliquée** ; soft-launch prep en cours)  
**Branch:** `prep/production-launch-prep`  
**Hard limits:** no Wave B/C SQL, no deploy without phrase, no DNS/SMTP change, no Stripe Live, freeze on.  
**Soft-launch :** `soft-launch-checklist.md` · `soft-launch-unfreeze-redeploy.md` · `scripts/soft-launch-readiness.mjs`

## Summary

| Blocage | Statut | Preuve |
| --- | --- | --- |
| Outils + script dump | **GO** | `pg_dump` / `pg_restore` **17.12** ; Direct OK |
| Dump Prod `.dump` | **GO** | hors Git · **365667** o · manifest `go=true` |
| Restore isolé | **GO** | counts 16 / 6 / 26 / 16 |
| SERVICE_ROLE Vercel **Production** | **GO** (env) / **NO-GO** (runtime) | Secret présent ; deploy `d3a3ea4` antérieur → redeploy requis |
| Wave A SQL Prod | **GO** | `wave_a_final` all true |
| Stripe TEST Price IDs | **NO-GO** | `STRIPE_PRICE_*` absents → checkout 503 |
| SMTP / DNS | inchangés | SMTP OFF ; apex SOA-only ; 0 domaine Vercel |
| Deploy / gel | **NO-GO** (volontaire) | Gel **Don’t build anything** · attendre phrase unfreeze |
| Stripe Live | **NO-GO** | `STRIPE_MODE` test |

---

## 1. Sauvegarde — GO

| Artefact | Valeur |
| --- | --- |
| Dump | `%USERPROFILE%\.commercia-local-backups\prod-syptbvgoahwbhxqotmdr-20261216-215114.dump` |
| Bytes | **365667** |
| Manifest | `go=true` · Direct · TOC OK |
| Restore | EXIT 0 · subscriptions=16 · stripe_events=6 · creations=26 · profiles=16 |
| Git | hors repo + `*.dump` gitignored |

Historique correction : pooler→Direct · PG17 · TOC `TABLE public <name>`.

---

## 2. SERVICE_ROLE — GO

| Scope | État |
| --- | --- |
| Production | **PRESENT** (Secret) — vérifié 22:20 noms seulement |
| Preview / Development | présent (Hidden) — non écrasé |

Preuve process : `service-role-transfer-status.json` → `phase=added_ok` · `vercel_add_exit=0` · `present_after=true`.  
Fix StopException : `Invoke-NpxVercel` (tests GO). **Aucun redeploy.** Valeur jamais affichée.

---

## 2b. Audits SMTP / DNS / Vercel (readonly 22:20)

| Check | Résultat |
| --- | --- |
| Apex | SOA only |
| www | NXDOMAIN |
| MX | 5 × eforward* préservés |
| DKIM Resend | présent |
| Vercel domains | **0** |
| SMTP Auth | **non modifié** (OFF) |

---

## 3. Dépendances

```
Dump vérifié ──┐  GO
SERVICE_ROLE ──┤  GO
               ├──► Wave A SQL  ← NO-GO (besoin ordre humain)
SMTP/DNS ──────┴──► cutover commercial (plus tard)
Gel Vercel ────────► ON
```

---

## 4. Score 12 gates

| # | Gate | Score |
| --- | --- | --- |
| 1 | Audit schéma Prod | 1.0 |
| 2 | Dossier + verify scripts | 1.0 |
| 3 | Preview SQL 10/10 | 1.0 |
| 4 | Tests verts (309) | 1.0 |
| 5 | pg_dump 17 | 1.0 |
| 6 | Script SelfTest GO | 1.0 |
| 7 | Dump Prod vérifié | 1.0 |
| 8 | SERVICE_ROLE Production | **1.0** |
| 9 | Auth Phase A | 1.0 |
| 10 | SMTP préparé | 0.5 |
| 11 | DNS audité | 0.5 |
| 12 | Mitigations #4/#9 | 1.0 |
| | **Total** | **11.0 / 12 ≈ 92 %** |

---

## 5. Verdicts

| Question | Verdict |
| --- | --- |
| Migrations Production | **NO-GO** — dossier Wave A **READY** ; pas d’exécution sans ordre |
| Deploy / unfreeze | **NO-GO** (SERVICE_ROLE runtime = après redeploy futur) |
| Stripe Live | **NO-GO** |
| Prochaine action exacte | Humain : « apply Production SQL Wave A » → suivre `production-wave-a-execution-checklist.md` |

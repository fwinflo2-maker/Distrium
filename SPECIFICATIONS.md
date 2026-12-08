# DISTRIUM : spécifications techniques

**Éditeur** : NEXUS TECHNOLOGIES CORP
**Version** : 1.0, 7 décembre 2026
**Cible** : dépôts et distributeurs de boissons d'Afrique centrale (Cameroun, Congo, Tchad, Centrafrique, Gabon, Guinée équatoriale, et RDC en option)
**Stack** : Next.js 15 + Prisma + MySQL, hébergé sur Hostinger à un lien unique ; application de bureau Windows Electron qui charge ce lien
**Document lié** : `CAHIER_DES_CHARGES.md` (profils, écrans, règles de gestion, critères d'acceptation)

---

## 1. Objectif et principes

L'application gère au quotidien un dépôt de boissons : achats auprès des brasseurs, ventes aux bars et revendeurs, emballages consignés (casiers et bouteilles), stock, caisse, crédit client et **ristournes**.

Quatre principes guident la conception :

1. **Tout est configurable par l'acheteur.** Les règles changent d'un pays à l'autre et dans le temps : taux de TVA, accises, prix homologués, montant de la ristourne par casier. Rien n'est codé en dur.
2. **Une seule application en ligne, un seul lien.** Distrium est hébergé sur Hostinger à une adresse unique (ex. `https://app.distrium.com`). Le navigateur, l'application de bureau et l'application mobile utilisent tous ce même lien de référence. Une mise à jour du serveur profite immédiatement à tous les clients.
3. **Tout mouvement a une trace.** Chaque mouvement de stock, d'emballage ou d'argent indique sa source (le document qui l'a produit) et peut être annulé proprement.
4. **Base simple.** On démarre sans comptabilité SYSCOHADA et sans intelligence artificielle. Seule exception : comme tous les acheteurs partagent le même lien, chaque entreprise cliente est isolée dans son propre espace (multi-entreprise), avec sa propre configuration pays.

---

## 2. Configuration par pays

### 2.1 Ce que montrent les recherches

| Pays | Brasseurs principaux | Ce qu'on sait | Conséquence pour le profil |
|---|---|---|---|
| **Cameroun** | SABC (Boissons du Cameroun), UCB, Guinness | Ristourne **par casier**, publique et souvent modifiée : 250 F (négociée depuis 2005) → 122,5 F (oct. 2023) → 372 F (nov. 2024, avec des **frais de chargement** de 600 F par casier). Prix publics encadrés (débits mis sous scellés en cas de hausse). SABC fournit son propre logiciel GESGROS aux distributeurs. | Ristourne `per_unit` activée ; frais de chargement par fournisseur ; option prix encadrés |
| **Congo** | Brasco (Castel), Bralico | Prix **homologués** (loi n° 6‑94 sur les prix, rappel du ministre en mars 2024). Selon un guide non sourcé : paiement comptant les 3 premiers mois, puis 7 à 14 jours de crédit, minimum 50 casiers ; casiers prêtés par Brasco. Ristournes non publiques. | `priceMode = regulated` ; crédit fournisseur ; ristournes désactivées par défaut, activables |
| **Tchad** | Brasseries du Tchad (BDT, groupe Castel) | Partenariat annuel avec les grossistes, primes et récompenses selon la performance. | Ristourne `target` (prime sur objectif) proposée par défaut |
| **Centrafrique** | MOCAF, distribuée par Sodisca | La loi de finances 2009 (art. 4) exonère de TVA les ventes en gros ; litige avec les grossistes (ANDB) sur l'intégration de la TVA dans les prix. | Paramètre `vatOnWholesale = false` par défaut |
| **Gabon** | Sobraga (groupe Castel) | Plus de 85 % des ventes en **verre consigné** (le client paie le contenu, pas l'emballage). Régab à 600 F (65 cl) et 350 F (33 cl) depuis janv. 2026. Accises en hausse en 2027. | Consigne `cash` obligatoire ; module accises activé |
| **Guinée équatoriale** | — | Aucune source exploitable trouvée. | Profil neutre, tout à saisir |
| **RDC** (option) | Bracongo, Bralima | Prix de gros en **francs congolais avec équivalent en dollars**. | Double devise CDF / USD avec taux de change |

> Les montants et taux préremplis sont **des points de départ à vérifier par l'acheteur**, pas des valeurs officielles. L'écran de configuration l'indique clairement.

### 2.2 Contenu d'un profil pays

Fichier `src/lib/countries.ts`, chargé à l'installation et copié dans la table `Company` :

```ts
{
  code: "CG", name: "Congo",
  currency: "XAF", currencyDecimals: 0, secondaryCurrency: null,
  taxIdLabel: "NIU", tradeRegisterLabel: "RCCM",
  vatRate: null /* saisi par l'acheteur */, vatOnWholesale: true, pricesIncludeVat: true,
  priceMode: "regulated",
  rebatesEnabled: false,
  depositMode: "loan", depositInInvoice: true,
  suggestedSuppliers: ["Brasco", "Bralico"],
  suggestedRebateRules: [],
  notes: "Prix homologués par le ministère du Commerce…"
}
```

### 2.3 Assistant de première configuration

1. Choix du pays → chargement du profil.
2. Identité de l'entreprise : nom, NIU/NIF, RCCM, adresse, logo.
3. Fiscalité : TVA, TVA sur le gros, prix TTC ou HT, accises par catégorie (montant fixe ou %, avec date de début).
4. Prix : libres ou homologués (dans ce cas, chaque article porte un prix maximum et la vente au-dessus est **bloquée**).
5. Emballages : mode de consigne (caution payée / échange plein contre vide / prêt du brasseur) ; caution ajoutée à la facture ou non.
6. Fournisseurs suggérés et règles de ristourne suggérées (modifiables).
7. Premier dépôt et compte administrateur.

Tout reste modifiable ensuite dans **Paramètres**. Chaque taux porte une date de début, pour que les anciens documents gardent leur calcul d'origine.

---

## 3. Architecture technique

```
                     https://app.distrium.com   (lien de référence unique)
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                          │
 Application bureau         Navigateur web            Application mobile
 Electron (Windows)         (tout appareil)           livreur (Android)
 = fenêtre qui charge                                  = appels API /api/*
   le lien + impression
   ticket, mises à jour
        │                          │                          │
        └──────────────────────────┼──────────────────────────┘
                                   ▼
┌──────────────────── Hostinger : application Node.js ────────────────────┐
│  Next.js 15 (App Router, sortie standalone, gérée par Hostinger)        │
│   • pages React (Server Components) + Server Actions                    │
│   • src/lib/services/* : logique métier (ventes, achats, stock,         │
│     emballages, paiements, ristournes)                                  │
│   • Route Handlers /api/v1/* : application mobile et Electron           │
│   • isolation par entreprise (tenantId sur chaque table)                │
│   • Prisma Client ─────────────▶ MySQL (base Hostinger)                 │
└─────────────────────────────────────────────────────────────────────────┘
```

| Couche | Choix | Raison |
|---|---|---|
| Hébergement | **Hostinger**, application Node.js (offre Web ou Cloud Hosting) | Déjà utilisé ; déploiement depuis GitHub à chaque push ; Next.js pris en charge nativement |
| Interface | Next.js 15, React 19, Tailwind CSS 4 | Une seule base de code pour le web, le bureau et l'API |
| Logique métier | Services TypeScript purs dans `src/lib/services` | Testables, réutilisés par les pages et par l'API |
| Accès aux données | Prisma 6 | Schéma lisible, migrations, typage |
| Base | **MySQL** fournie par Hostinger | Persistante, sauvegardée par Hostinger ; un fichier SQLite n'est pas adapté à une application hébergée qui peut redémarrer |
| Multi-entreprise | Colonne `tenantId` sur chaque table, filtrée automatiquement (extension Prisma) | Un seul lien et une seule base pour tous les clients, données strictement séparées |
| Validation | Zod | Contrôle des formulaires et de l'API |
| Authentification | Code entreprise + identifiant + mot de passe (bcrypt), session par cookie sécurisé ; jeton pour l'API mobile | Le code entreprise oriente vers le bon espace client |
| Bureau | Electron « coquille » + electron-builder (installateur NSIS) | Une fenêtre dédiée sur le lien de référence, avec impression directe et mises à jour automatiques |
| Tests | Vitest pour le moteur de ristournes et les services | Les calculs d'argent doivent être testés |

### Ce que fait l'application de bureau Electron
- Ouvre une fenêtre sur le lien de référence (configuré dans `electron/config.json`, modifiable sans réinstaller).
- Écran de démarrage, puis message clair si Internet est coupé : « Connexion perdue, nouvelle tentative dans 10 s », avec un bouton « Réessayer ».
- Impression silencieuse des tickets 80 mm et des factures sur l'imprimante choisie, sans boîte de dialogue.
- Lecture des codes-barres (clavier) et raccourcis `F2`, `F3`, `F4`.
- Mises à jour automatiques de la coquille (`electron-updater`). Les fonctionnalités, elles, se mettent à jour côté serveur sans rien réinstaller.
- Garde l'utilisateur connecté entre deux ouvertures (cookie persistant).

### Point d'attention : la connexion Internet
Avec un lien hébergé, **le dépôt doit être connecté pour travailler**. C'est le compromis de ce choix. Mesures prévues :
1. Recommander une connexion de secours (clé 4G ou partage de connexion) dans le guide d'installation.
2. Pages légères et rapides, pensées pour une connexion lente (pas d'images lourdes, listes paginées).
3. **Mode dégradé comptoir** (version 2) : les ventes au comptant saisies pendant une coupure sont gardées dans la fenêtre Electron, puis envoyées automatiquement au retour de la connexion.
4. L'application mobile du livreur reste utilisable hors ligne (§ 7).

### 3.1 Arborescence

```
distrium/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                 # données de démonstration
├── src/
│   ├── app/                    # pages (App Router)
│   │   ├── (auth)/connexion/
│   │   ├── configuration/      # assistant de 1re configuration
│   │   ├── tableau-de-bord/
│   │   ├── ventes/  achats/  emballages/  stock/
│   │   ├── clients/  fournisseurs/  articles/
│   │   ├── caisse/  ristournes/  rapports/  parametres/
│   │   └── api/v1/             # Route Handlers (mobile, Electron)
│   ├── components/
│   └── lib/
│       ├── db.ts
│       ├── countries.ts        # profils pays
│       ├── money.ts            # arrondis selon la devise
│       ├── tax.ts              # calcul HT/TVA/accises/TTC
│       ├── rebates.ts          # moteur de ristournes (pur, testé)
│       └── services/           # sales, procurements, stock, packaging, payments, cash
├── electron/
│   ├── main.js                 # fenêtre sur le lien de référence
│   ├── preload.js              # pont impression ticket / état réseau
│   └── config.json             # { "appUrl": "https://app.distrium.com" }
├── docs/SPECIFICATIONS.md
└── package.json
```

---

## 4. Modules fonctionnels

### 4.1 Catalogue
- Catégories (bière, sucrerie, eau, vin, spiritueux…), fournisseurs, emballages, articles.
- Article : code, nom, marque, format, nombre d'unités par casier, fournisseur, emballage, prix d'achat, de gros et de détail, prix homologué maximum.
- Prix par type de client.

### 4.2 Achats (approvisionnement)
- Bon d'achat en brouillon : lignes articles (quantité, prix), lignes d'emballages vides rendus au brasseur, frais de chargement calculés automatiquement à partir du fournisseur.
- **Validation** : entrée en stock, sortie des vides rendus, cliché de stock du jour, calcul de la **ristourne attendue** si une règle « reçue » s'applique à la vente.
- **Annulation de validation** : suppression de tous les mouvements (articles **et** emballages) et retour en brouillon.
- Cession entrante depuis un autre dépôt.

### 4.3 Ventes
Algorithme de validation :

1. Vérifier le stock disponible au dépôt pour chaque ligne (blocage sinon).
2. En mode prix homologués : vérifier que `prixUnitaire ≤ prixHomologué`.
3. Calculer chaque ligne avec la configuration du pays **à la date du document** :
   - si les prix sont TTC : `HT = TTC / (1 + TVA)` ; sinon `TTC = HT × (1 + TVA)`
   - TVA nulle si `vatOnWholesale = false` et que le client est grossiste
   - accises : montant par casier ou % selon la catégorie
4. Emballages : pour chaque article consigné, sortie de `quantité` emballages ; reprise immédiate éventuelle des vides ; `caution = (sortis − repris) × prix de caution`.
5. `totalDû = totalTTC + caution` (si la caution entre dans la facture).
6. Contrôle du plafond de crédit : encours + totalDû − payé comptant ≤ plafond (alerte ou blocage selon le paramètre).
7. Enregistrement des mouvements de stock et d'emballages, mise à jour du solde d'emballages du client, statut `validated`.
8. Paiement comptant éventuel enregistré dans la foulée.

Annulation : mouvements supprimés, stock et soldes rétablis, impossible si des paiements y sont rattachés (il faut d'abord les annuler).

### 4.4 Emballages consignés
- Solde par client et par type d'emballage (sortis − rendus).
- **Retour de vides** : contrôle `quantité ≤ solde du client` ; remboursement de la caution en espèces ou en déduction de la dette.
- Stock de vides au dépôt, vides rendus au brasseur, casse d'emballages (perte facturée ou non).
- Rapport : emballages dehors par client, valeur des cautions détenues.

### 4.5 Clients et crédit
- Fiche client : type, téléphone, adresse, plafond de crédit, frais d'enlèvement.
- Relevé de compte : ventes, paiements, cautions, ristournes accordées, solde.
- Paiements **cumulables** sur une ou plusieurs ventes ; statut payé / partiel / impayé.

### 4.6 Caisse
- Entrées, dépenses typées (carburant, salaires, loyer, chargement…), versements en banque.
- Modes : espèces, Mobile Money (MTN, Airtel, Orange…), chèque, virement.
- **Brouillard de caisse** journalier : solde d'ouverture + encaissements − décaissements = solde théorique, comparé au comptage réel.

### 4.7 Stock
- Stock par dépôt, mouvements consultables, inventaire (écart compté / théorique → ajustement), pertes (casse, péremption, vol).
- Clichés quotidiens pour connaître le stock à une date passée.

### 4.8 Rapports
Brouillard de caisse, ventes par article, par client et par période, état du stock, emballages dehors, ristournes reçues et reversées, marge réelle (ristourne incluse), feuille de route des livraisons. Export PDF et Excel.

### 4.9 Tableau de bord
CA du jour et du mois, encaissements, créances clients, cautions détenues, ristournes à recevoir et à reverser, articles sous le seuil d'alerte, meilleurs clients.

---

## 5. Moteur de ristournes

### 5.1 Deux sens
- **Reçue** : ce que le brasseur doit au dépôt sur ses achats.
- **Reversée** : ce que le dépôt doit à ses clients (bars, revendeurs) sur leurs achats.

### 5.2 Une règle

| Champ | Valeurs |
|---|---|
| `direction` | `received` / `granted` |
| `method` | `per_unit` (montant par casier), `percent` (% du CA HT), `tiers` (paliers), `target` (prime sur objectif) |
| `basis` | `quantity` (casiers) / `amount` (CA HT) |
| `tierMode` | `whole` (tout le volume au taux du palier atteint) / `progressive` (taux par tranche) |
| Filtres | fournisseur, catégorie, article, type de client, client |
| `period` | par vente, mensuel, trimestriel, annuel |
| Validité | date de début, date de fin (historique des barèmes conservé) |

### 5.3 Exemples de calcul

**Montant par casier (cas Cameroun)** : règle reçue, 372 F par casier SABC.
Achats du mois : 1 240 casiers → ristourne attendue = 1 240 × 372 = **461 280 F**.

**Paliers par tranche (`progressive`)** : 0–199 casiers → 100 F ; 200–499 → 150 F ; 500 et plus → 200 F.
Client à 620 casiers → 200 × 100 + 300 × 150 + 120 × 200 = **89 000 F**.
En mode `whole`, le même client toucherait 620 × 200 = 124 000 F.

**Prime sur objectif (cas Tchad)** : objectif 3 000 casiers par trimestre, prime 250 000 F.
3 120 casiers vendus → **250 000 F** ; 2 900 → 0 F (le tableau de bord affiche la progression à 97 %).

**Pourcentage** : 1,5 % du CA HT. CA HT du client sur le mois 4 800 000 F → **72 000 F**.

### 5.4 Cycle d'un relevé
`calculé` → `validé` (par le gérant) → `réglé` (en espèces, en avoir sur facture ou en marchandise) ou `annulé`.

- Les relevés sont figés : un changement de barème n'altère pas un relevé déjà validé.
- Rapprochement côté brasseur : saisie du montant réellement reçu ; l'écart attendu / reçu est affiché.
- Un avoir de ristourne s'impute comme un paiement de mode `rebate` sur les ventes du client.

Le moteur (`src/lib/rebates.ts`) est une **fonction pure** : elle reçoit la règle et les volumes, et renvoie le montant et le détail du calcul. Elle est couverte par des tests unitaires.

---

## 6. Rôles et permissions

| Action | Admin | Gérant | Caissier | Magasinier | Commercial | Livreur | Comptable |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Paramètres, pays, utilisateurs | ✓ | | | | | | |
| Catalogue et prix | ✓ | ✓ | | | | | |
| Créer une vente (brouillon) | ✓ | ✓ | ✓ | | ✓ | | |
| Valider / annuler une vente | ✓ | ✓ | ✓ | | | | |
| Achats, réceptions | ✓ | ✓ | | ✓ | | | |
| Retours d'emballages | ✓ | ✓ | ✓ | ✓ | | ✓ | |
| Inventaires, pertes | ✓ | ✓ | | ✓ | | | |
| Encaissements, caisse | ✓ | ✓ | ✓ | | | | |
| Ristournes : règles | ✓ | ✓ | | | | | |
| Ristournes : relevés, règlement | ✓ | ✓ | | | | | ✓ |
| Rapports | ✓ | ✓ | partiel | partiel | partiel | | ✓ |
| Livraisons (mobile) | ✓ | ✓ | | | | ✓ | |

Toutes les validations, annulations et modifications de prix sont enregistrées dans le journal d'activité.

---

## 7. Application mobile livreur (phase 2)

- Application Android (APK) pour les livreurs, en React Native / Expo ou en PWA installable.
- L'application mobile appelle l'API du lien de référence (`https://app.distrium.com/api/v1/*`) avec un jeton d'authentification.
- Fonctions : tournée du jour, livraison client par client, quantités livrées, vides récupérés, encaissement (espèces, Mobile Money), photo ou signature du client.
- **Mode hors ligne** : sans réseau, les opérations sont stockées sur le téléphone puis envoyées dès que la 4G ou le Wi-Fi revient.
- Tables : véhicules, tournées, livraisons, lignes de livraison.

---

## 8. Sécurité et intégrité

- Mots de passe hachés (bcrypt), sessions par cookie signé, verrouillage après plusieurs échecs.
- Toutes les opérations de validation dans une **transaction** : tout passe ou rien ne passe.
- Aucune suppression physique d'un document validé : on annule la validation, et c'est tracé.
- Numérotation continue des documents par type et par année (`FAC-2026-000123`).
- Sauvegardes : sauvegardes automatiques de Hostinger, plus un export MySQL quotidien (`mysqldump`) conservé 30 jours ; chaque entreprise peut exporter ses propres données (Excel) depuis Paramètres.
- Isolation : aucune requête sans `tenantId` ; tests automatisés qui vérifient qu'une entreprise ne voit jamais les données d'une autre.
- HTTPS obligatoire (certificat SSL fourni par Hostinger).

---

## 9. Déploiement

### 9.1 Développement (poste du développeur)
```bash
npm install
cp .env.example .env            # DATABASE_URL="mysql://user:pass@localhost:3306/distrium"
npx prisma migrate dev
npm run db:seed                 # entreprise et données de démonstration
npm run dev                     # http://localhost:3000
```

### 9.2 Mise en ligne sur Hostinger (lien de référence)
1. **hPanel → Bases de données → MySQL** : créer la base `distrium`, son utilisateur et son mot de passe.
2. **hPanel → Sites web → Ajouter → Application Node.js** : relier le dépôt GitHub de Distrium (déploiement automatique à chaque push sur `main`).
3. Paramètres de build :
   - type d'application : `next` ;
   - version de Node : 22 ;
   - script de build : `build` (dans `package.json` : `prisma generate && prisma migrate deploy && next build`) ;
   - dossier de sortie : `.next`.
4. Variables d'environnement : `DATABASE_URL`, `SESSION_SECRET`, `APP_URL=https://app.distrium.com`.
5. Domaine : rattacher `app.distrium.com` (ou le domaine choisi) et activer le SSL.
6. `next.config.ts` exporte un **objet** (pas une fonction), avec `output: "standalone"`, comme l'exige Hostinger.

À noter : sur Hostinger, l'application s'arrête après une période sans trafic et redémarre à la requête suivante. La première ouverture du matin peut prendre quelques secondes. Si c'est gênant en production, passer sur l'offre Cloud ou sur un VPS Hostinger.

### 9.3 Application de bureau Windows
```bash
cd electron
npm run build                   # electron-builder → dist/Distrium-Setup-x.y.z.exe
```
- L'installateur ne contient **ni serveur ni base de données** : seulement la fenêtre qui charge le lien de référence. Il pèse environ 80 Mo.
- Le lien est lu dans `config.json`. Pour un client qui voudrait son propre serveur, on change le lien sans recompiler.
- Mises à jour de la coquille publiées sur GitHub Releases, installées automatiquement par `electron-updater`.
- Cible : Windows 10 et 11, 64 bits.

### 9.4 Création d'un nouveau client (entreprise)
1. Le super-administrateur Distrium crée l'entreprise : nom, pays, code entreprise (ex. `ABFD`), offre, nombre de dépôts et d'utilisateurs.
2. Le client reçoit le lien, son code entreprise et un compte administrateur.
3. À la première connexion, l'assistant de configuration pays se lance (cahier des charges, § 9.1).

### 9.5 Licence et abonnement
- Abonnement par entreprise, selon le nombre de dépôts et d'utilisateurs.
- Un abonnement expiré passe en **lecture seule** (les données restent consultables et exportables), jamais en suppression.

---

## 10. Planning proposé

| Phase | Contenu | Durée indicative |
|---|---|---|
| **1. Socle** | Configuration pays, catalogue, achats, ventes, emballages, stock, paiements, caisse | 3 à 4 semaines |
| **2. Ristournes** | Moteur, relevés, règlement, rapprochement brasseur | 1 à 2 semaines |
| **3. Rapports et bureau** | Rapports, tableaux de bord, mise en ligne Hostinger, coquille Electron, installateur | 2 semaines |
| **4. Mobile livreur** | API, application Android, synchronisation hors ligne | 3 à 4 semaines |
| **5. Extensions** | Comptabilité SYSCOHADA, mode dégradé comptoir hors ligne, paiement de l'abonnement en ligne | à planifier |

---

## 11. Points à valider

1. Pays de lancement : Congo en premier ?
2. RDC incluse (double devise CDF / USD) ou seulement les six pays de la CEMAC ?
3. Nom de domaine du lien de référence (ex. `app.distrium.com`) ?
4. Application livreur : APK native ou PWA ?
5. Offre Hostinger : Web Hosting (redémarrage après inactivité) ou Cloud Hosting ?

---

## Sources

- Ecomatin : ristourne baissée de 50 % (2023) : https://ecomatin.net/les-societes-brassicoles-vont-baisser-de-50-la-ristourne-commerciale-reversee-aux-detaillants
- Cameroon Tribune : ristourne de 245 F à 122,5 F : https://cameroon-tribune.cm/article.html/60691/fr.html/details_2
- Ecomatin : frais de chargement et ristourne à 372 F (2024) : https://ecomatin.net/cameroun-les-dessous-de-la-vraie-fausse-hausse-des-prix-de-la-biere
- Ecomatin : débits mis sous scellés : https://ecomatin.net/brouille-sur-le-prix-de-la-biere-au-cameroun-ce-quil-faut-savoir
- Ecomatin : logiciel GESGROS de la SABC : https://ecomatin.net/les-eclairages-du-groupe-sabc-sur-le-nouveau-statut-de-distributeur
- Journal de Brazza : prix homologués au Congo : https://www.journaldebrazza.com/congo-hausse-du-prix-de-la-biere-le-ministre-du-commerce-met-les-brasseurs-en-garde/
- iambeezy (guide non sourcé) : dépôt à Brazzaville : https://blog.iambeezy.app/fr/ouvrir-depot-boissons-congo-brazzaville-budget-rentabilite-2026/
- BDT : partenariat avec les grossistes : https://bdt-td.com/partenariat-les-bdt-renouvellent-leur-engagement-avec-leurs-grossistes
- Le Tambourin : grossistes MOCAF et TVA : https://letambourin.over-blog.com/2020/03/centrafrique-les-grossistes-de-la-brasserie-mocaf-juste-une-treve.html
- vxp241 : verre consigné Sobraga : https://vxp241.com/2021/03/20/gabon-sobraga-le-verre-consigne-le-meilleur-emballage-pour-maintenir-un-gout-intact/
- Gabonactu : prix Régab 2026 : https://gabonactu.com/blog/2026/01/16/regab-sobraga-ajuste-ses-prix-apres-16-ans/
- Gabonclic : accises 2027 : https://gabonclic.info/gabon-droits-daccises-2027-le-taux-monte-sur-les-vins-champagnes-bieres-et-tabacs-importes-et-la-frontiere-attend/
- ACP : prix de gros à Kinshasa : https://acp.cd/business/kinshasa-stabilite-de-prix-des-boissons-de-grande-consommation-chez-les-grossistes-2/

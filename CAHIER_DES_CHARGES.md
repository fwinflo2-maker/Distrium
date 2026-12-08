# DISTRIUM : cahier des charges fonctionnel

**Logiciel de gestion de dépôts et de distribution de boissons pour l'Afrique centrale**

| | |
|---|---|
| Version | 1.0 |
| Date | 7 décembre 2026 |
| Éditeur | NEXUS TECHNOLOGIES CORP |
| Document lié | `SPECIFICATIONS.md` (architecture, stack, déploiement) |
| Statut | Référence de conception : tout ce qui est décrit ici est à développer tel quel |

---

## Sommaire

1. Présentation du produit
2. Glossaire métier
3. Profils utilisateurs
4. Matrice des droits
5. Navigation et structure des écrans
6. Tableaux de bord par profil
7. Modules fonctionnels (écrans, champs, règles)
8. Moteur de ristournes
9. Configuration par pays et paramètres
10. Rapports et impressions
11. Alertes et notifications
12. Application mobile livreur
13. Règles transverses
14. Exigences non fonctionnelles
15. Données de démonstration
16. Critères d'acceptation
17. Lots de livraison
18. Hors périmètre de la version 1

---

## 1. Présentation du produit

### 1.1 Problème
Un dépôt de boissons manipule chaque jour des centaines de casiers, des emballages consignés qui partent et reviennent, des ventes à crédit et des ristournes dont les barèmes changent souvent. La plupart des dépôts gèrent tout cela sur cahier ou sur Excel. Résultat : des écarts de stock, des emballages perdus, des créances oubliées et des ristournes jamais réclamées.

### 1.2 Solution
**Distrium** est une application en ligne hébergée à un lien unique, utilisable dans le navigateur, dans une application de bureau Windows et, pour les livreurs, sur Android. Elle couvre tout le cycle du dépôt :
achat chez le brasseur → stock → vente aux bars et revendeurs → livraison → encaissement → retour des vides → ristournes.

### 1.3 Cibles
- Dépôts de boissons indépendants (1 point de vente, 2 à 10 utilisateurs).
- Distributeurs et grossistes agréés des brasseries (plusieurs dépôts, livreurs, commerciaux).
- Pays : Cameroun, Congo, Tchad, Centrafrique, Gabon, Guinée équatoriale ; RDC en option.

### 1.4 Différenciation
1. **Ristournes maîtrisées** : barèmes datés, calcul automatique, rapprochement avec le brasseur.
2. **Emballages suivis à l'unité et en valeur** pour chaque client.
3. **Configuration par pays** : TVA, accises, prix homologués, mode de consigne, devise.
4. **Un seul lien, rien à installer côté serveur** : chaque client a son espace isolé, les mises à jour sont immédiates pour tous.
5. **Application livreur** pour enregistrer livraisons, vides et encaissements sur le terrain.

---

## 2. Glossaire métier

| Terme | Définition |
|---|---|
| **Casier** | Unité de vente de référence (ex. 12 × 65 cl). Toutes les quantités sont en casiers, avec décimales possibles. |
| **Plein / vide** | Emballage contenant de la boisson / emballage rendu sans contenu. |
| **Consigne / caution** | Somme payée par le client en garantie des emballages emportés, remboursée à leur retour. |
| **Déconsignation** | Retour des vides par le client et remboursement ou déduction de la caution. |
| **Ristourne reçue** | Somme due par le brasseur au dépôt selon le volume acheté. |
| **Ristourne accordée** | Somme due par le dépôt à son client selon le volume que ce client a acheté. |
| **Frais de chargement** | Montant facturé par le brasseur par casier enlevé (ex. Cameroun 2024). |
| **Prix homologué** | Prix maximum fixé par l'État, qu'on ne peut pas dépasser. |
| **Cession** | Transfert de marchandise entre deux dépôts de la même entreprise. |
| **Stock frigo** | Stock mis au frais pour la vente au détail, distinct du stock principal. |
| **Brouillard de caisse** | Journal quotidien de tous les encaissements et décaissements. |
| **Feuille de route** | Liste des livraisons d'une tournée, avec quantités et montants à encaisser. |
| **Document** | Toute pièce numérotée : vente, achat, paiement, retour, inventaire, perte, dépense. |
| **Brouillon / Validé / Annulé** | États d'un document. Seul un document validé a un effet sur le stock et l'argent. |

---

## 3. Profils utilisateurs

Sept profils par entreprise cliente, plus un profil **Super-administrateur Distrium** (l'éditeur, NEXUS TECHNOLOGIES CORP) qui crée les entreprises, gère les abonnements et le support, sans accès aux données métier sauf demande du client. Un utilisateur a un seul profil et est rattaché à un dépôt (sauf l'administrateur et le gérant général, qui voient tous les dépôts).

### 3.1 Administrateur
- **Qui** : le propriétaire de l'entreprise ou son informaticien.
- **Mission** : configurer le logiciel et gérer les accès.
- **Fait** : configuration pays et fiscalité, dépôts, utilisateurs, export des données, abonnement, journal d'activité. A aussi tous les droits du gérant.
- **Écran d'accueil** : tableau de bord Gérant + encart « État du compte » (abonnement, utilisateurs connectés, dernier export).

### 3.2 Gérant
- **Qui** : responsable d'un dépôt ou directeur commercial.
- **Mission** : piloter l'activité, fixer les prix, valider les opérations sensibles.
- **Fait** : catalogue et prix, règles de ristourne, validation des achats, inventaires, pertes et relevés de ristourne, annulation de documents, consultation de tous les rapports, plafonds de crédit.
- **Écran d'accueil** : tableau de bord Gérant (§ 6.1).

### 3.3 Caissier
- **Qui** : la personne au comptoir.
- **Mission** : vendre, encaisser, reprendre les vides, tenir la caisse.
- **Fait** : ventes (création et validation), encaissements, retours d'emballages, dépenses de caisse dans la limite fixée, ouverture et clôture de caisse.
- **Ne fait pas** : modifier les prix, annuler une vente validée d'un autre jour, voir les marges.
- **Écran d'accueil** : tableau de bord Caissier (§ 6.2), bouton « Nouvelle vente » toujours visible.

### 3.4 Magasinier
- **Qui** : le responsable du magasin.
- **Mission** : réceptionner, ranger, préparer, compter.
- **Fait** : réceptions d'achats (brouillon et validation si autorisé), préparation des commandes, vides rendus au brasseur, inventaires (saisie), pertes (saisie), cessions.
- **Ne voit pas** : les montants des ventes, les créances, la caisse.
- **Écran d'accueil** : tableau de bord Magasinier (§ 6.3).

### 3.5 Commercial
- **Qui** : le prévendeur qui visite les bars.
- **Mission** : prendre les commandes et suivre ses clients.
- **Fait** : création de clients (soumis à validation du gérant), commandes clients (ventes en brouillon), consultation des soldes et des emballages de ses clients, suivi de leurs objectifs de ristourne.
- **Écran d'accueil** : tableau de bord Commercial (§ 6.4).

### 3.6 Livreur
- **Qui** : le chauffeur ou l'aide-livreur.
- **Mission** : livrer, récupérer les vides, encaisser.
- **Fait** (principalement sur mobile) : consultation de sa tournée, confirmation des livraisons (quantités réellement livrées), saisie des vides récupérés, encaissements, signature ou photo du client.
- **Écran d'accueil** : « Ma tournée du jour » (§ 6.5).

### 3.7 Comptable
- **Qui** : comptable interne ou cabinet externe.
- **Mission** : contrôler l'argent et les ristournes.
- **Fait** : consultation de tous les documents, rapports financiers, relevés de ristourne (validation et règlement), rapprochement avec le brasseur, contrôle des versements bancaires, exports Excel.
- **Ne fait pas** : créer ou modifier des ventes ou des achats.
- **Écran d'accueil** : tableau de bord Comptable (§ 6.6).

---

## 4. Matrice des droits

Légende : **C** créer · **V** valider · **A** annuler une validation · **L** lire · **M** modifier · — aucun accès

| Fonction | Admin | Gérant | Caissier | Magasinier | Commercial | Livreur | Comptable |
|---|---|---|---|---|---|---|---|
| Configuration pays et fiscalité | CM | L | — | — | — | — | L |
| Dépôts | CM | L | — | — | — | — | L |
| Utilisateurs | CM | L | — | — | — | — | — |
| Catégories, emballages, articles | CM | CM | L | L | L | — | L |
| Prix et prix par type de client | CM | CM | L | — | L | — | L |
| Fournisseurs | CM | CM | — | L | — | — | L |
| Clients | CM | CM | C L | — | C L¹ | L¹ | L |
| Plafond de crédit client | M | M | — | — | — | — | L |
| Ventes | CVA | CVA | CV A² | — | C¹ | — | L |
| Prix modifié sur une vente | ✓ | ✓ | ✓³ | — | ✓³ | — | — |
| Remise manuelle | ✓ | ✓ | ✓⁴ | — | — | — | — |
| Achats / réceptions | CVA | CVA | — | C V⁵ | — | — | L |
| Retours d'emballages | CA | CA | C | C | — | C | L |
| Vides rendus au brasseur | CA | CA | — | C | — | — | L |
| Cessions entre dépôts | CVA | CVA | — | C | — | — | L |
| Paiements clients | CA | CA | C | — | — | C | L |
| Caisse : entrées, dépenses | CA | CA | C⁶ | — | — | — | L |
| Versements bancaires | CVA | CVA | C | — | — | — | V L |
| Ouverture / clôture de caisse | ✓ | ✓ | ✓ | — | — | — | L |
| Inventaires | CVA | CVA | — | C | — | — | L |
| Pertes / casse | CVA | CVA | — | C | — | — | L |
| Règles de ristourne | CM | CM | — | — | L¹ | — | L |
| Relevés de ristourne | CVA | CVA | — | — | L¹ | — | C V |
| Règlement des ristournes | ✓ | ✓ | — | — | — | — | ✓ |
| Tournées et livraisons | CVA | CVA | — | C | L¹ | L M¹ | L |
| Rapports | tous | tous | caisse, ventes du jour | stock | ses clients | sa tournée | tous |
| Voir les prix d'achat et les marges | ✓ | ✓ | — | — | — | — | ✓ |
| Journal d'activité | L | L | — | — | — | — | L |
| Export complet des données | ✓ | — | — | — | — | — | — |

¹ uniquement ses propres clients ou sa propre tournée.
² seulement les ventes du jour qu'il a lui-même validées et sans paiement rattaché.
³ uniquement à la baisse, dans la limite du prix minimum autorisé ; jamais au-dessus du prix homologué.
⁴ dans la limite du pourcentage de remise maximum fixé en paramètre.
⁵ validation si le paramètre « le magasinier valide les réceptions » est activé.
⁶ dépense limitée au plafond de dépense caissier fixé en paramètre.

L'administrateur peut créer des **profils personnalisés** en partant d'un profil existant et en cochant ou décochant chaque droit.

---

## 5. Navigation et structure des écrans

### 5.1 Disposition générale
- **Barre latérale gauche** (repliable) avec les menus autorisés au profil.
- **Barre supérieure** : nom du dépôt actif (sélecteur si plusieurs dépôts), date de travail, recherche globale (client, article, n° de document), état de la caisse (ouverte / fermée), utilisateur connecté et déconnexion.
- **Zone centrale** : listes et formulaires.
- **Raccourcis clavier** : `F2` nouvelle vente, `F3` encaissement, `F4` retour de vides, `F9` valider, `Échap` fermer.

### 5.2 Menu

```
Tableau de bord
Ventes
  ├ Nouvelle vente
  ├ Liste des ventes
  ├ Commandes en attente
  └ Cessions sortantes
Achats
  ├ Nouvel achat / réception
  ├ Liste des achats
  ├ Vides rendus au brasseur
  └ Cessions entrantes
Emballages
  ├ Retour de vides
  ├ Soldes par client
  ├ Stock de vides
  └ Casse d'emballages
Clients
  ├ Liste des clients
  ├ Relevés de compte
  └ Créances
Encaissements
  ├ Nouveau paiement
  └ Liste des paiements
Caisse
  ├ Ouverture / clôture
  ├ Entrées et dépenses
  ├ Versements bancaires
  └ Brouillard de caisse
Stock
  ├ État du stock
  ├ Mouvements
  ├ Inventaires
  ├ Pertes
  └ Stock frigo
Ristournes
  ├ Règles
  ├ Relevés à recevoir (brasseurs)
  ├ Relevés à reverser (clients)
  └ Rapprochement brasseur
Livraisons
  ├ Tournées
  ├ Véhicules
  └ Feuilles de route
Rapports
Catalogue
  ├ Articles
  ├ Catégories
  ├ Emballages
  └ Fournisseurs
Paramètres
  ├ Entreprise et pays
  ├ Fiscalité
  ├ Ventes et crédit
  ├ Emballages
  ├ Ristournes
  ├ Numérotation et impressions
  ├ Dépôts
  ├ Utilisateurs et profils
  ├ Sauvegardes
  └ Journal d'activité
```

### 5.3 Conventions de liste
Toutes les listes de documents ont :
- filtres : période (aujourd'hui, hier, cette semaine, ce mois, personnalisée), dépôt, statut, client ou fournisseur, utilisateur ;
- colonnes triables, pagination de 50 lignes ;
- totaux en pied de liste ;
- export Excel et PDF ;
- pastilles de statut : **Brouillon** (gris), **Validé** (vert), **Annulé** (rouge barré), **Partiel** (orange), **Payé** (vert foncé).

---

## 6. Tableaux de bord par profil

Chaque tableau de bord s'ouvre sur la date du jour, avec un sélecteur de période et de dépôt.

### 6.1 Gérant (et administrateur)

**Ligne 1 : indicateurs clés (cartes)**
| Carte | Calcul | Comparaison |
|---|---|---|
| Chiffre d'affaires du jour | Σ totalTTC des ventes validées du jour | vs même jour semaine précédente |
| CA du mois | Σ du mois en cours | vs mois précédent à date |
| Casiers vendus (mois) | Σ quantités | vs mois précédent |
| Encaissements du jour | Σ paiements du jour, par mode | — |
| Créances clients | Σ (totalDû − payé) des ventes validées | dont > 30 jours |
| Cautions détenues | Σ soldes d'emballages × prix de caution | — |
| Ristournes à recevoir | relevés reçus validés non réglés + estimation de la période en cours | — |
| Ristournes à reverser | relevés accordés validés non réglés + estimation | — |

**Ligne 2 : graphiques**
- Courbe des ventes des 30 derniers jours (CA et casiers).
- Barres : top 10 articles du mois en casiers.
- Anneau : répartition des encaissements par mode (espèces, Mobile Money, chèque, virement).

**Ligne 3 : tableaux**
- Top 10 clients du mois (CA, casiers, créance, emballages dehors).
- Articles sous le seuil d'alerte (stock, seuil, ventes moyennes par jour, jours de stock restants).
- Clients au-dessus de leur plafond de crédit.
- Documents en brouillon depuis plus de 24 h.

**Ligne 4 : ristournes**
- Progression vers chaque objectif brasseur de la période (barre de progression, % atteint, casiers manquants, jours restants).

### 6.2 Caissier
- Cartes : ventes du jour (nombre, montant), encaissé du jour par mode, solde théorique de caisse, vides repris aujourd'hui.
- Boutons larges : **Nouvelle vente**, **Encaisser**, **Retour de vides**, **Dépense**.
- Liste : ses 20 dernières ventes du jour avec statut de paiement.
- Liste : ventes impayées du jour.
- Alerte si la caisse n'est pas ouverte.

### 6.3 Magasinier
- Cartes : stock total en casiers, valeur du stock (masquée si pas le droit), vides au dépôt par type, réceptions du jour.
- Tableau : stock par article (plein, frigo, seuil, statut).
- Tableau : commandes à préparer (ventes en brouillon marquées « à préparer »).
- Tableau : stock de vides par type d'emballage et vides à rendre au brasseur.
- Alerte : articles en rupture ou sous le seuil.
- Dernier inventaire : date, écart en casiers.

### 6.4 Commercial
- Cartes : ses ventes du mois, nombre de clients actifs, créances de ses clients, emballages dehors chez ses clients.
- Tableau : ses clients (dernière commande, CA du mois, créance, vides dus, progression de ristourne).
- Liste : clients non commandés depuis plus de 7 jours (paramétrable).
- Liste : ses commandes en attente de validation.

### 6.5 Livreur (mobile et bureau)
- Tournée du jour : liste ordonnée des clients, statut de chaque livraison (à livrer, livré, partiel, refusé).
- Totaux de la tournée : casiers à livrer, montant à encaisser, vides attendus.
- Encaissé à ce stade, vides récupérés.

### 6.6 Comptable
- Cartes : CA HT et TVA du mois, encaissements du mois, créances totales, dépenses du mois, écart de caisse cumulé.
- Tableau : âge des créances (0–7 j, 8–30 j, 31–60 j, > 60 j).
- Tableau : ristournes par brasseur (attendu, reçu, écart).
- Tableau : ristournes accordées (calculées, validées, réglées).
- Tableau : versements bancaires du mois vs encaissements en espèces.
- Liste : documents annulés du mois (qui, quand, motif).

---

## 7. Modules fonctionnels

Chaque module est décrit par ses écrans, ses champs (* = obligatoire), ses règles de gestion (RG) et ses messages.

### 7.1 Cycle de vie commun des documents

```
 Brouillon ──(Valider)──▶ Validé ──(Annuler la validation)──▶ Brouillon
     │                                                           
     └──(Supprimer)──▶ supprimé (seulement en brouillon)          
 Validé ──(Annuler définitivement, motif obligatoire)──▶ Annulé
```

- **RG-DOC-01** Un brouillon n'a aucun effet sur le stock, les emballages ou l'argent.
- **RG-DOC-02** La validation applique tous les effets dans une seule transaction : si une seule étape échoue, rien n'est enregistré.
- **RG-DOC-03** L'annulation de validation retire exactement les effets produits par la validation (mouvements de stock **et** d'emballages, soldes clients, totaux).
- **RG-DOC-04** Un document validé ne peut pas être supprimé. Pour l'annuler définitivement, un motif est obligatoire, et l'annulation est tracée.
- **RG-DOC-05** Une vente ne peut pas être annulée tant que des paiements y sont rattachés : il faut d'abord annuler les paiements.
- **RG-DOC-06** Numérotation automatique, continue, par type, par dépôt et par année : `VTE-D01-2026-000123`. Le préfixe est paramétrable. Un numéro n'est jamais réutilisé.
- **RG-DOC-07** La date du document est par défaut la date de travail. Un document antérieur à la dernière clôture de caisse ou au dernier inventaire validé ne peut être créé que par le gérant.
- **RG-DOC-08** Chaque document garde : créé par / le, validé par / le, annulé par / le / motif.

### 7.2 Catalogue

#### 7.2.1 Catégories
Champs : nom*, actif. Exemples préchargés : Bière, Boisson gazeuse, Eau, Jus, Vin, Spiritueux, Alcool mix, Énergisante.

#### 7.2.2 Emballages
| Champ | Type | Règle |
|---|---|---|
| Code* | texte | unique (ex. `CAS12-65`) |
| Nom* | texte | ex. « Casier 12 × 65 cl » |
| Type* | liste | casier, bouteille, fût, palette, autre |
| Prix de caution* | montant | ≥ 0 |
| Consigné | oui/non | si non, l'emballage n'est pas suivi chez le client |
| Actif | oui/non | |

#### 7.2.3 Articles
| Champ | Type | Règle |
|---|---|---|
| Code* | texte | unique, saisie ou code-barres |
| Désignation* | texte | ex. « Castel 65 cl » |
| Marque | texte | |
| Catégorie* | liste | |
| Fournisseur principal* | liste | |
| Format | texte | ex. « 12 × 65 cl » |
| Unités par casier* | entier | ≥ 1, permet la vente à la bouteille |
| Emballage | liste | vide si non consigné (canettes, PET) |
| Prix d'achat* | montant | par casier |
| Prix de gros* | montant | par casier |
| Prix de détail | montant | par casier ou par bouteille (paramètre) |
| Prix minimum de vente | montant | en dessous, vente bloquée sauf gérant |
| Prix homologué | montant | obligatoire si le pays est en mode prix homologués |
| Seuil d'alerte | quantité | |
| Vendable au frigo | oui/non | |
| Actif | oui/non | un article inactif n'apparaît plus dans les ventes |

Onglet **Prix par type de client** : une ligne par type (bar, grossiste, restaurant, particulier, revendeur), avec un prix. Le prix appliqué à la vente est, dans l'ordre : prix spécifique du type de client → prix de gros (pour bar, grossiste, revendeur) → prix de détail (pour particulier).

- **RG-ART-01** Prix de gros ≥ prix minimum ; avertissement si prix de gros < prix d'achat.
- **RG-ART-02** En mode prix homologués, aucun prix (gros, détail, par type) ne peut dépasser le prix homologué.
- **RG-ART-03** Changer un prix n'a aucun effet sur les documents déjà enregistrés. L'historique des prix est conservé (date, ancien, nouveau, utilisateur).

#### 7.2.4 Fournisseurs (brasseurs)
Champs : code*, nom*, téléphone, adresse, NIU/NIF, délai de paiement (jours), quantité minimale de commande (casiers), frais de chargement par casier, actif.

### 7.3 Clients

| Champ | Type | Règle |
|---|---|---|
| Code* | texte | automatique (`CLI-00001`), modifiable |
| Nom / enseigne* | texte | |
| Type* | liste | bar, grossiste, restaurant, particulier, revendeur (liste paramétrable) |
| Téléphone* | texte | format du pays |
| Quartier / adresse | texte | |
| Ville | texte | |
| Position GPS | coordonnées | saisie par le livreur sur mobile |
| Commercial attitré | utilisateur | |
| Plafond de crédit | montant | 0 = vente au comptant uniquement |
| Délai de paiement | jours | |
| Exonéré de caution | oui/non | sur décision du gérant |
| Frais d'enlèvement | montant | par casier, si le client vient chercher lui-même |
| Statut | liste | actif, bloqué, en attente de validation |

**Fiche client** (onglets) : Informations · Ventes · Paiements · Emballages (solde par type, valeur de la caution) · Ristournes (progression, relevés) · Relevé de compte.

- **RG-CLI-01** Un client créé par un commercial est « en attente de validation » : on peut lui préparer une commande, mais pas la valider.
- **RG-CLI-02** Un client « bloqué » ne peut plus acheter à crédit ; la vente au comptant reste possible.
- **RG-CLI-03** Encours client = Σ (totalDû − payé) des ventes validées non soldées.
- Un client de passage générique, « CLIENT COMPTANT », existe par défaut pour les ventes rapides.

### 7.4 Ventes

#### 7.4.1 Écran « Nouvelle vente »

**En-tête** : dépôt (par défaut celui de l'utilisateur), date, client* (recherche par nom, code ou téléphone ; « CLIENT COMPTANT » par défaut), type de vente (normale, frigo, cession sortante), mode de retrait (enlèvement au dépôt / livraison), observation.

À la sélection du client, un **bandeau d'information** affiche : encours / plafond, emballages dus, progression de ristourne de la période, et un avertissement si le client est bloqué.

**Lignes articles** (tableau éditable) :
| Colonne | Comportement |
|---|---|
| Article | recherche par code, nom ou code-barres |
| Stock dispo | affiché, en rouge si insuffisant |
| Quantité | casiers, décimales autorisées ; option « bouteilles » qui convertit automatiquement |
| Prix unitaire | prérempli selon le type de client, modifiable selon les droits |
| Remise % | selon les droits |
| Montant HT, TVA, taxes, TTC | calculés |

**Bloc emballages** (rempli automatiquement à partir des articles consignés) :
| Colonne | Comportement |
|---|---|
| Emballage | automatique |
| Sortis | = quantité des articles consignés (modifiable) |
| Vides repris maintenant | saisie |
| Net à consigner | sortis − repris |
| Caution | net × prix de caution (0 si client exonéré ou mode « échange ») |

**Pied de vente** :
```
Total HT ............................  
TVA (x %) ...........................  
Accises / autres taxes ..............  
Total TTC marchandise ...............  
Caution emballages ..................  
Ristourne déduite (avoir) ...........  
NET À PAYER .........................  
Payé maintenant  [mode ▼] [montant] [référence Mobile Money]
Reste dû ............................  
```

**Boutons** : Enregistrer en brouillon · Valider · Valider et imprimer · Annuler.

#### 7.4.2 Règles de calcul
- **RG-VTE-01** Si les prix sont TTC : `HT = TTC ÷ (1 + taux TVA)`, `TVA = TTC − HT`. Sinon : `TVA = HT × taux`, `TTC = HT + TVA`.
- **RG-VTE-02** Si « TVA sur ventes en gros » = non et que le client est de type grossiste, la TVA est nulle.
- **RG-VTE-03** Accises et autres taxes : par casier (`montant × quantité`) ou en % du HT, selon la catégorie, au taux valable à la date du document.
- **RG-VTE-04** Les arrondis suivent la devise : 0 décimale pour XAF et CDF, 2 pour USD. L'arrondi se fait par ligne, puis les totaux sont la somme des lignes.
- **RG-VTE-05** Caution ajoutée au net à payer seulement si le paramètre « caution sur facture » est actif et que le mode de consigne est « caution payée ».
- **RG-VTE-06** Un avoir de ristourne disponible peut être déduit, au choix du caissier, dans la limite du net à payer.

#### 7.4.3 Contrôles à la validation
| Code | Contrôle | Comportement |
|---|---|---|
| RG-VTE-10 | Stock du dépôt ≥ quantité pour chaque article | **Bloquant** : « Stock insuffisant pour Castel 65 cl : 12 disponibles, 15 demandés. » |
| RG-VTE-11 | Prix ≤ prix homologué (si mode homologué) | **Bloquant** |
| RG-VTE-12 | Prix ≥ prix minimum | Bloquant sauf gérant |
| RG-VTE-13 | Encours + reste dû ≤ plafond de crédit | Bloquant ou avertissement selon le paramètre ; le gérant peut forcer, et c'est tracé |
| RG-VTE-14 | Client en attente de validation ou bloqué (vente à crédit) | Bloquant |
| RG-VTE-15 | Caisse ouverte (si paiement en espèces) | Bloquant |
| RG-VTE-16 | Vides repris ≤ sortis + solde dû par le client | Bloquant |

#### 7.4.4 Effets de la validation
1. Sortie de stock de chaque article au dépôt (mouvement `vente`).
2. Mouvement d'emballages « sortie consignée » et augmentation du solde d'emballages du client ; « retour » pour les vides repris.
3. Enregistrement du paiement immédiat s'il y en a un.
4. Mise à jour du statut de paiement : **Payé** / **Partiel** / **Impayé**.
5. Si la vente est « à livrer » : elle apparaît dans les commandes à préparer et à affecter à une tournée.
6. Impression du ticket ou de la facture si demandée.

#### 7.4.5 Vente rapide comptoir
Un mode simplifié (bouton « Comptoir ») : client comptant, recherche d'article au clavier, quantité, encaissement en espèces par défaut, validation et impression en un clic. Utilisé pour la vente au détail et au frigo.

#### 7.4.6 Commandes
Une commande est une vente en brouillon marquée « commande », créée par un commercial ou par téléphone. Statuts : à préparer → préparée → affectée à une tournée → livrée (validation) / partiellement livrée / refusée.

#### 7.4.7 Cession sortante
Vente vers un autre dépôt de l'entreprise, au prix d'achat, sans TVA ni caution. Sa validation crée automatiquement la cession entrante correspondante en brouillon dans le dépôt de destination.

### 7.5 Achats et réceptions

**En-tête** : dépôt, fournisseur*, date, n° du bon de livraison du brasseur, n° de facture brasseur, observation.

**Lignes articles** : article (filtré sur le fournisseur), quantité commandée, quantité reçue*, prix d'achat (prérempli), montant.

**Bloc emballages** :
- vides rendus au brasseur (sortie de vides du dépôt) ;
- emballages reçus (entrée de pleins) ;
- solde d'emballages avec le brasseur après l'opération.

**Pied** : total marchandise, frais de chargement (quantité × frais du fournisseur, modifiable), caution des emballages, total à payer au brasseur, **ristourne attendue** sur cet achat (calculée selon les règles actives, pour information).

- **RG-ACH-01** Validation : entrée en stock des quantités reçues ; sortie des vides rendus ; mise à jour du prix d'achat de l'article (dernier prix ou prix moyen pondéré, selon le paramètre) ; cliché de stock du jour.
- **RG-ACH-02** Annulation de validation : retrait des entrées en stock **et** des mouvements d'emballages. Impossible si le stock est devenu insuffisant (les marchandises ont déjà été vendues).
- **RG-ACH-03** Avertissement si la quantité reçue est différente de la quantité commandée.
- **RG-ACH-04** Avertissement si la quantité est inférieure au minimum de commande du fournisseur.
- **RG-ACH-05** Règlement fournisseur : paiements enregistrés sur l'achat (espèces, virement, chèque), suivi des dettes fournisseurs et de l'échéance (date + délai de paiement).

### 7.6 Emballages

#### 7.6.1 Retour de vides (déconsignation)
Champs : client*, date, lignes (type d'emballage, quantité rendue, état : bon / cassé), mode de remboursement (espèces / déduction de la dette / avoir).

- **RG-EMB-01** Quantité rendue ≤ solde du client pour ce type d'emballage. Message : « Ce client ne doit que 8 casiers. »
- **RG-EMB-02** Emballage cassé : il est enregistré en casse et sa valeur n'est pas remboursée (paramètre : retenue de 100 % ou d'un pourcentage).
- **RG-EMB-03** Remboursement = quantité en bon état × prix de caution. En mode « déduction », un paiement de mode « caution » est créé sur les ventes impayées les plus anciennes.
- **RG-EMB-04** Effets : retour en stock des vides au dépôt, baisse du solde client, mouvement de caisse si remboursement en espèces.

#### 7.6.2 Soldes par client
Tableau : client, type d'emballage, sortis, rendus, solde, valeur, date du dernier mouvement. Filtre « solde depuis plus de X jours ». Export.

#### 7.6.3 Stock de vides
Par dépôt et par type : vides présents, vides dehors chez les clients, vides dus au brasseur, total. Mouvements détaillés.

#### 7.6.4 Casse d'emballages
Saisie : type, quantité, cause (manutention, client, transport), facturée au client oui/non. La casse sort l'emballage du stock de vides.

#### 7.6.5 Modes de consigne (paramètre pays)
| Mode | Comportement |
|---|---|
| **Caution payée** | Le client paie la caution ; elle est remboursée au retour. |
| **Échange plein / vide** | Pas de caution : le client doit rendre autant de vides qu'il emporte de pleins. Seul le solde en quantité est suivi. |
| **Prêt du brasseur** | Les casiers appartiennent au brasseur. Le dépôt suit les quantités prêtées et dues, sans caution client par défaut. |

### 7.7 Encaissements

Champs : client*, date, montant*, mode* (espèces, Mobile Money, chèque, virement, avoir de ristourne, caution), référence (n° de transaction Mobile Money, n° de chèque), ventes à régler.

- **RG-PAI-01** Par défaut, le paiement est affecté aux ventes impayées **de la plus ancienne à la plus récente**. Le caissier peut cocher les ventes manuellement.
- **RG-PAI-02** Plusieurs paiements sur une même vente s'additionnent. Payé de la vente = Σ des affectations.
- **RG-PAI-03** Un trop-perçu devient un **avoir client**, utilisable sur une prochaine vente.
- **RG-PAI-04** Un paiement en espèces exige une caisse ouverte.
- **RG-PAI-05** L'annulation d'un paiement exige un motif et rétablit le reste dû des ventes concernées.
- Impression d'un **reçu** numéroté.

### 7.8 Caisse

#### 7.8.1 Ouverture / clôture
- Ouverture : fond de caisse (prérempli avec le solde de la clôture précédente).
- Clôture : comptage par coupure (10 000, 5 000, 2 000, 1 000, 500 F, pièces), comptage Mobile Money ; affichage du solde théorique, du solde compté et de l'**écart** ; motif obligatoire si l'écart dépasse le seuil paramétré.
- Une seule caisse ouverte par dépôt et par caissier (paramètre : caisse unique ou une caisse par caissier).

#### 7.8.2 Entrées et dépenses
Champs : type (entrée / dépense), catégorie (carburant, salaire, loyer, électricité, chargement, réparation, divers…, liste paramétrable), montant, mode, libellé, justificatif (photo ou PDF joint).
- **RG-CAI-01** Dépense supérieure au plafond caissier → statut « à valider » par le gérant.

#### 7.8.3 Versements bancaires
Champs : banque, date, montant espèces, montant chèques, référence du bordereau, justificatif. Le versement sort de la caisse. Le comptable valide le versement à réception du relevé bancaire.

#### 7.8.4 Brouillard de caisse
Pour une date et un dépôt : solde d'ouverture, chaque mouvement dans l'ordre (heure, document, libellé, entrée, sortie, solde), totaux par mode de paiement, solde théorique, solde compté, écart. Imprimable.

### 7.9 Stock

#### 7.9.1 État du stock
Par dépôt et par article : stock plein, stock frigo, en commande (brouillons d'achats), réservé (commandes préparées), disponible, seuil, valeur au prix d'achat, jours de stock restants (stock ÷ ventes moyennes des 30 derniers jours). Option « au [date] » à partir des clichés quotidiens.

#### 7.9.2 Mouvements
Liste filtrable : date, article, dépôt, type (achat, vente, cession, inventaire, perte, frigo), quantité (+ / −), document source (cliquable), utilisateur.

#### 7.9.3 Inventaire
1. Création : dépôt, date, périmètre (tout le stock, une catégorie ou une sélection d'articles).
2. Saisie du compté par article. Le stock théorique est masqué pendant la saisie (paramètre : inventaire en aveugle).
3. Écart = compté − théorique, en quantité et en valeur.
4. Validation par le gérant → mouvements d'ajustement.
- **RG-INV-01** Pendant un inventaire en cours, les ventes et achats sur les articles concernés génèrent un avertissement.
- Inventaire des **vides** : même principe, pour les emballages.

#### 7.9.4 Pertes
Champs : article, quantité, motif (casse, péremption, vol, dégustation, autre), photo. Validation par le gérant → sortie de stock valorisée au prix d'achat.

#### 7.9.5 Stock frigo
Transfert stock principal → frigo (et retour). Les ventes de type « frigo » sortent du stock frigo. Rapport des ventes frigo séparé.

### 7.10 Livraisons

#### 7.10.1 Véhicules
Nom, immatriculation, capacité en casiers, chauffeur habituel, actif.

#### 7.10.2 Tournées
Champs : date, véhicule, livreur, aide-livreur, liste ordonnée des commandes (glisser-déposer pour l'ordre).
- **RG-LIV-01** Avertissement si le total de casiers dépasse la capacité du véhicule.
- Statuts : planifiée → chargée → en cours → terminée → clôturée.
- **Chargement** : sortie de stock en « stock camion » (sous-dépôt virtuel du véhicule).
- **Retour de tournée** : invendus et refus réintégrés, vides récupérés entrés en stock, argent encaissé remis au caissier, avec rapprochement (attendu / remis / écart).

#### 7.10.3 Feuille de route (impression)
Pour chaque arrêt : ordre, client, quartier, téléphone, articles et quantités, montant à encaisser, crédit autorisé, vides attendus, case signature. Totaux en bas.

### 7.11 Ristournes (écrans)
Voir le § 8 pour le moteur. Écrans :
- **Règles** : liste et formulaire (tous les champs du § 8.2), avec un simulateur : « avec 650 casiers, cette règle donne… ».
- **Relevés à recevoir** : par brasseur et par période : volume, montant attendu, montant reçu, écart, statut.
- **Relevés à reverser** : par client et par période : volume, montant, statut, mode de règlement.
- **Calcul de période** : bouton « Calculer les ristournes de [période] », qui produit tous les relevés en statut « calculé », pour revue.
- **Progression** : pour chaque règle à objectif, volume atteint, % atteint et projection en fin de période.


---

## 8. Moteur de ristournes

### 8.1 Deux sens
| Sens | Qui paie | Base de calcul |
|---|---|---|
| **Reçue** | le brasseur → le dépôt | achats validés auprès de ce brasseur |
| **Accordée** | le dépôt → son client | ventes validées à ce client |

### 8.2 Champs d'une règle
| Champ | Valeurs | Obligatoire |
|---|---|---|
| Nom | texte | ✓ |
| Sens | reçue / accordée | ✓ |
| Méthode | montant par casier · % du CA HT · paliers de volume · prime sur objectif | ✓ |
| Base | casiers / CA HT | ✓ |
| Valeur | montant par casier, %, ou prime | selon méthode |
| Paliers | tableau « à partir de … → valeur » | si paliers |
| Mode des paliers | tout le volume au palier atteint / par tranche | si paliers |
| Objectif | casiers ou montant | si prime sur objectif |
| Filtres | fournisseur, catégorie, article, type de client, client précis | |
| Périodicité | par opération, mensuelle, trimestrielle, annuelle | ✓ |
| Date de début | date | ✓ |
| Date de fin | date | |
| Conditions | client à jour de ses paiements ; vides rendus à X % minimum | |
| Actif | oui/non | ✓ |

### 8.3 Méthodes de calcul
| Méthode | Formule |
|---|---|
| Montant par casier | casiers × valeur |
| % du CA | CA HT × valeur ÷ 100 |
| Paliers, tout le volume | volume × valeur du palier le plus haut atteint |
| Paliers, par tranche | Σ (volume dans chaque tranche × valeur de la tranche) |
| Prime sur objectif | valeur si volume ≥ objectif, sinon 0 |

### 8.4 Exemples de référence (à reprendre dans les tests)
1. **Par casier** : 372 F par casier, 1 240 casiers → **461 280 F**.
2. **Paliers par tranche** : 0–199 → 100 F ; 200–499 → 150 F ; 500 et plus → 200 F. Avec 620 casiers : 200 × 100 + 300 × 150 + 120 × 200 = **89 000 F**.
3. **Paliers, tout le volume** : mêmes paliers, 620 casiers → 620 × 200 = **124 000 F**.
4. **Objectif** : 3 000 casiers par trimestre, prime 250 000 F. Avec 3 120 casiers → **250 000 F** ; avec 2 900 → **0 F**, progression affichée à 96,7 %.
5. **Pourcentage** : 1,5 % sur 4 800 000 F de CA HT → **72 000 F**.

### 8.5 Règles de gestion
- **RG-RIS-01** Le volume pris en compte = documents **validés** dont la date est dans la période, moins les documents annulés.
- **RG-RIS-02** Une vente dont la validation est annulée après le calcul d'un relevé déclenche une alerte « relevé à recalculer ».
- **RG-RIS-03** Plusieurs règles peuvent s'appliquer à la même vente : leurs montants s'additionnent, sauf si une règle est marquée « exclusive ».
- **RG-RIS-04** Un relevé validé est figé : un changement de barème ultérieur ne le modifie pas.
- **RG-RIS-05** Règlement d'une ristourne accordée : espèces (sortie de caisse), avoir (utilisable en paiement de ventes) ou marchandise (vente à prix 0 liée au relevé).
- **RG-RIS-06** Règlement d'une ristourne reçue : saisie du montant réellement versé par le brasseur, de la date et du mode. L'écart est affiché et peut être justifié.
- **RG-RIS-07** Si le module ristournes est désactivé dans les paramètres, tous les menus et blocs correspondants sont masqués.

### 8.6 Statuts d'un relevé
`Calculé` → `Validé` → `Réglé partiellement` → `Réglé` · ou `Annulé` (motif obligatoire).

---

## 9. Configuration par pays et paramètres

### 9.1 Assistant de première installation
| Étape | Contenu |
|---|---|
| 1. Pays | Choix parmi Cameroun, Congo, Tchad, Centrafrique, Gabon, Guinée équatoriale, RDC. Charge le profil du pays. |
| 2. Entreprise | Raison sociale, sigle, NIU/NIF (le libellé change selon le pays), RCCM, adresse, téléphone, logo. |
| 3. Fiscalité | Taux de TVA, TVA sur ventes en gros, prix saisis TTC ou HT, accises par catégorie. |
| 4. Prix | Libres ou homologués. |
| 5. Emballages | Mode de consigne, caution sur facture oui/non, emballages types préchargés. |
| 6. Ristournes | Activé ou non ; règles suggérées par le profil, à accepter ou modifier. |
| 7. Fournisseurs | Brasseurs du pays proposés, à cocher. |
| 8. Dépôt et administrateur | Nom du premier dépôt, compte administrateur. |

Un bandeau rappelle sur chaque étape : *« Les valeurs proposées sont indicatives. Vérifiez-les selon la réglementation en vigueur et vos accords avec vos fournisseurs. »*

### 9.2 Profils pays livrés
| Pays | Devise | TVA en gros | Prix | Consigne | Ristournes | Brasseurs proposés | Règle suggérée |
|---|---|---|---|---|---|---|---|
| Cameroun | XAF | oui | encadrés | caution payée | activées | SABC, UCB, Guinness | reçue, montant par casier, mensuelle |
| Congo | XAF | oui | homologués | prêt du brasseur | désactivées | Brasco, Bralico | — |
| Tchad | XAF | oui | libres | caution payée | activées | Brasseries du Tchad | reçue, prime sur objectif, trimestrielle |
| Centrafrique | XAF | **non** | libres | caution payée | activées | MOCAF | — |
| Gabon | XAF | oui | libres | caution payée | activées | Sobraga | — |
| Guinée équatoriale | XAF | oui | libres | caution payée | désactivées | — | — |
| RDC | CDF + USD | oui | libres | caution payée | activées | Bracongo, Bralima | — |

Les taux de TVA et d'accises ne sont **pas préremplis** : l'acheteur doit les saisir à l'étape 3 (champ obligatoire).

### 9.3 Paramètres modifiables après installation

**Entreprise et pays** : identité, logo, devise, devise secondaire et taux de change (avec historique), format des numéros de téléphone.

**Fiscalité** : TVA (historique daté), TVA sur gros, prix TTC/HT, liste des taxes (nom, catégorie, montant par casier ou %, dates de validité).

**Ventes et crédit** : contrôle du plafond (bloquant / avertissement), remise maximum caissier en %, modification du prix par le caissier (oui / à la baisse / non), vente en dessous du prix d'achat (interdite / avertissement), unité de vente au détail (casier / bouteille), types de clients, délai de relance des impayés, clients inactifs après X jours.

**Achats** : valorisation du stock (dernier prix / prix moyen pondéré), le magasinier valide les réceptions (oui/non).

**Emballages** : mode de consigne, caution sur facture, retenue sur emballage cassé (%), alerte « vides non rendus depuis X jours ».

**Ristournes** : activé, règles, conditions par défaut.

**Caisse** : caisse unique ou par caissier, plafond de dépense caissier, seuil d'écart de clôture, modes de paiement actifs, opérateurs Mobile Money.

**Stock** : stock frigo activé, inventaire en aveugle, blocage des ventes pendant un inventaire.

**Numérotation et impressions** : préfixes par type de document, format (ticket 80 mm / A5 / A4), mentions légales en pied de facture, nombre d'exemplaires, impression automatique à la validation.

**Dépôts** : création, modification, désactivation.

**Utilisateurs et profils** : comptes, profil, dépôt, réinitialisation du mot de passe, désactivation, profils personnalisés.

**Données** : export complet des données de l'entreprise (Excel), historique des exports.

---

## 10. Rapports et impressions

### 10.1 Rapports
Tous les rapports : filtres période / dépôt / utilisateur, affichage à l'écran, export PDF et Excel.

| # | Rapport | Contenu | Profils |
|---|---|---|---|
| R01 | Brouillard de caisse | voir § 7.8.4 | Gérant, Caissier, Comptable |
| R02 | Ventes par jour | nombre, casiers, HT, TVA, TTC, encaissé | Gérant, Comptable |
| R03 | Ventes par article | casiers, CA, marge (si autorisé) | Gérant, Comptable |
| R04 | Ventes par client | casiers, CA, payé, reste dû | Gérant, Commercial (les siens), Comptable |
| R05 | Ventes par commercial | CA, clients servis, nouveaux clients | Gérant |
| R06 | Achats par fournisseur | casiers, montant, frais de chargement | Gérant, Comptable |
| R07 | État du stock | voir § 7.9.1 | Gérant, Magasinier |
| R08 | Mouvements de stock | par article, entrées, sorties, solde | Gérant, Magasinier |
| R09 | Écarts d'inventaire | quantité et valeur | Gérant, Comptable |
| R10 | Pertes | par motif, quantité, valeur | Gérant, Comptable |
| R11 | Emballages dehors | par client et type, valeur des cautions | Gérant, Caissier, Comptable |
| R12 | Échéancier des créances | par tranche d'âge | Gérant, Comptable |
| R13 | Relevé de compte client | ventes, paiements, cautions, ristournes, solde | Gérant, Caissier, Comptable |
| R14 | Ristournes reçues | attendu, reçu, écart par brasseur | Gérant, Comptable |
| R15 | Ristournes accordées | par client, calculé, réglé | Gérant, Comptable |
| R16 | Marge réelle | CA − coût d'achat − frais de chargement + ristournes reçues − ristournes accordées | Gérant, Comptable |
| R17 | Dépenses | par catégorie | Gérant, Comptable |
| R18 | TVA collectée | par mois, base HT, TVA | Comptable |
| R19 | Feuilles de route | voir § 7.10.3 | Gérant, Livreur |
| R20 | Journal d'activité | qui, quoi, quand | Administrateur, Gérant |

### 10.2 Documents imprimés
| Document | Format | Contenu obligatoire |
|---|---|---|
| Ticket de caisse | 80 mm | logo, n°, date, caissier, lignes, totaux, caution, payé, rendu, reste dû |
| Facture | A4 / A5 | identité complète, NIU/NIF, RCCM, client, lignes HT/TVA/TTC, taxes, caution, mentions légales, solde du client |
| Bon de livraison | A5 | articles, quantités, emballages, signature |
| Reçu de paiement | 80 mm / A5 | montant en chiffres et en lettres, mode, ventes réglées |
| Bon de retour d'emballages | 80 mm | quantités, remboursement, nouveau solde |
| Bon de réception | A4 | quantités commandées / reçues, vides rendus |
| Relevé de ristourne | A4 | période, volume, calcul détaillé, montant, signature |
| Feuille de route | A4 paysage | voir § 7.10.3 |
| Brouillard de caisse | A4 | voir § 7.8.4 |

---

## 11. Alertes et notifications

Affichées dans une cloche en haut de l'écran, et sur le tableau de bord du profil concerné.

| Alerte | Déclencheur | Destinataires |
|---|---|---|
| Stock bas | stock ≤ seuil | Gérant, Magasinier |
| Rupture | stock = 0 | Gérant, Magasinier, Caissier |
| Plafond de crédit dépassé | encours > plafond | Gérant, Commercial |
| Facture échue | date + délai dépassé | Gérant, Comptable, Commercial |
| Vides non rendus | solde d'emballages > X jours | Gérant, Caissier |
| Brouillon ancien | brouillon > 24 h | auteur, Gérant |
| Écart de caisse | écart > seuil | Gérant, Comptable |
| Dépense à valider | dépense > plafond caissier | Gérant |
| Objectif de ristourne | à 80 %, 90 % et 100 % ; risque de ne pas l'atteindre | Gérant |
| Relevé à recalculer | document modifié après calcul | Gérant, Comptable |
| Client inactif | aucune commande depuis X jours | Commercial |
| Abonnement | expiration dans 15 jours, puis 3 jours | Administrateur |
| Dette fournisseur | échéance dans 3 jours | Gérant, Comptable |

---

## 12. Application mobile livreur

### 12.1 Écrans
1. **Connexion** : code entreprise, identifiant, mot de passe (ou QR code affiché dans Paramètres pour préremplir).
2. **Ma tournée** : liste ordonnée des arrêts, statut, totaux.
3. **Arrêt client** : nom, téléphone (appel en un clic), position sur la carte, articles à livrer, vides attendus, montant à encaisser, crédit autorisé.
4. **Livrer** : quantités livrées (préremplies, modifiables), motif d'écart (refus, manque d'argent, client absent), vides récupérés par type, encaissement (espèces / Mobile Money + référence), signature tactile ou photo.
5. **Nouveau client** : création rapide avec position GPS (en attente de validation).
6. **Fin de tournée** : récapitulatif livré / retourné / encaissé / vides, envoi au dépôt.

### 12.2 Règles
- **RG-MOB-01** Fonctionne sans réseau : les données sont stockées sur le téléphone et envoyées au lien de référence dès que la 4G ou le Wi-Fi revient.
- **RG-MOB-02** Une livraison confirmée sur le téléphone valide la vente au dépôt lors de la synchronisation.
- **RG-MOB-03** Un livreur ne voit que sa tournée du jour.
- **RG-MOB-04** En cas de conflit (vente modifiée au dépôt pendant la tournée), la version du dépôt prévaut, et le livreur et le gérant sont alertés.

---

## 13. Règles transverses

- **RG-GEN-01** Montants dans la devise de l'entreprise, avec le séparateur de milliers par une espace : `1 250 000 F`.
- **RG-GEN-02** Dates au format `JJ/MM/AAAA`, heures en 24 h.
- **RG-GEN-03** Interface en français. Prévoir les fichiers de traduction pour l'anglais (Cameroun, Guinée équatoriale) et l'espagnol (Guinée équatoriale) en version 2.
- **RG-GEN-04** Toute suppression ou annulation demande une confirmation.
- **RG-GEN-05** Tous les messages d'erreur disent ce qui ne va pas et comment le corriger.
- **RG-GEN-06** Journal d'activité : connexion, déconnexion, création, validation, annulation, modification de prix, de plafond ou de paramètre, avec utilisateur, date, heure et valeurs avant / après.
- **RG-GEN-07** Déconnexion automatique après 30 minutes d'inactivité (paramétrable).
- **RG-GEN-08** Le dépôt actif filtre toutes les listes. Seuls l'administrateur et le gérant général peuvent choisir « Tous les dépôts ».

---

## 14. Exigences non fonctionnelles

| Domaine | Exigence |
|---|---|
| Disponibilité | Application hébergée sur Hostinger, accessible au lien de référence ; Internet requis au dépôt (connexion de secours 4G recommandée) ; application livreur utilisable hors ligne |
| Multi-entreprise | Chaque entreprise cliente est isolée (code entreprise à la connexion) ; aucune donnée visible d'une entreprise à l'autre |
| Connexion lente | Pages utilisables en 3G : moins de 300 Ko par page, listes paginées |
| Performance | Ouverture d'une liste < 1 s jusqu'à 100 000 documents ; validation d'une vente < 500 ms |
| Matériel minimum | Windows 10/11 64 bits, 4 Go de RAM, écran 1366 × 768 ; ou tout navigateur récent |
| Imprimantes | Imprimante ticket 80 mm (ESC/POS) et imprimante A4 standard |
| Lecteur de codes-barres | Compatible avec les lecteurs USB qui émulent un clavier |
| Sauvegarde | Sauvegardes Hostinger + export MySQL quotidien conservé 30 jours ; export Excel des données par chaque entreprise |
| Sécurité | Mots de passe chiffrés, droits contrôlés côté serveur (jamais seulement dans l'interface), verrouillage après 5 échecs |
| Intégrité | Transactions pour toute validation ; aucun document validé supprimable |
| Mises à jour | Fonctionnalités mises à jour côté serveur, sans réinstallation ; coquille de bureau mise à jour automatiquement |
| Ergonomie | Utilisable au clavier seul pour la vente ; boutons larges ; contraste lisible en plein jour |
| Abonnement | Par entreprise ; expiré = lecture seule, jamais de suppression de données |

---

## 15. Données de démonstration

Fournies à l'installation en option « Mode démonstration » :
- 1 entreprise au Congo, 2 dépôts (Brazzaville Poto-Poto, Brazzaville Bacongo) ;
- 7 utilisateurs, un par profil ;
- 2 fournisseurs, 20 articles, 4 types d'emballages ;
- 30 clients de types variés ;
- 3 mois de ventes, d'achats, de paiements et de retours de vides ;
- 3 règles de ristourne (une par casier, une par paliers, une sur objectif) ;
- 1 tournée avec 8 arrêts.

---

## 16. Critères d'acceptation

La version est acceptée quand les scénarios suivants passent, à la main et en tests automatisés.

| # | Scénario | Résultat attendu |
|---|---|---|
| A01 | Installer, choisir le Congo, terminer l'assistant | Devise XAF, mode prix homologués, ristournes désactivées |
| A02 | Achat de 100 casiers Castel + rendre 80 vides, valider | Stock +100, vides −80, frais de chargement calculés |
| A03 | Annuler la validation de A02 | Stock et vides revenus exactement à l'état initial |
| A04 | Vente de 10 casiers à un bar, 4 vides repris, caution 3 000 F/casier, TVA 18 %, prix TTC | Caution = 6 × 3 000 = 18 000 F ; HT = TTC ÷ 1,18 ; solde emballages du client +6 |
| A05 | Vente de 15 casiers avec 12 en stock | Blocage avec le message de RG-VTE-10 |
| A06 | Vente au-dessus du prix homologué | Blocage |
| A07 | Deux paiements de 20 000 F et 30 000 F sur une vente de 50 000 F | Vente « Payée », payé = 50 000 F (les deux paiements sont conservés) |
| A08 | Paiement de 80 000 F pour une dette de 50 000 F | Vente soldée + avoir client de 30 000 F |
| A09 | Retour de 10 vides par un client qui en doit 6 | Blocage avec le message de RG-EMB-01 |
| A10 | Retour de 6 vides dont 1 cassé | Remboursement 5 × caution ; 1 casse enregistrée ; solde client 0 |
| A11 | Vente à crédit dépassant le plafond, contrôle bloquant | Blocage ; le gérant peut forcer, et c'est tracé |
| A12 | Les cinq exemples du § 8.4 | Montants exacts |
| A13 | Changer le barème après validation d'un relevé | Le relevé validé est inchangé |
| A14 | Clôture de caisse avec un écart de 2 500 F, seuil 1 000 F | Motif obligatoire, alerte au gérant |
| A15 | Inventaire avec 3 casiers manquants | Ajustement −3, valeur au prix d'achat dans le rapport R09 |
| A16 | Caissier qui tente de modifier un prix à la hausse | Refusé |
| A17 | Magasinier qui ouvre l'écran des ventes | Accès refusé |
| A18 | Livreur hors ligne : 3 livraisons, puis retour au dépôt | 3 ventes validées, encaissements et vides enregistrés |
| A19 | Centrafrique, vente à un grossiste | TVA nulle |
| A20 | Deux entreprises (Congo et Cameroun) sur le même lien | Chacune ne voit que ses données, avec sa propre TVA et sa propre devise |
| A21 | Coupure Internet sur l'application de bureau | Message « Connexion perdue » et reconnexion automatique, sans perte de la vente en cours de saisie |

---

## 17. Lots de livraison

| Lot | Contenu | Durée indicative |
|---|---|---|
| **Lot 1 : Socle** | Installation, assistant pays, paramètres, utilisateurs et droits, catalogue, clients, fournisseurs | 2 semaines |
| **Lot 2 : Flux** | Achats, ventes (dont comptoir), emballages, encaissements, caisse, stock, inventaires, pertes, impressions | 3 semaines |
| **Lot 3 : Ristournes et pilotage** | Moteur de ristournes, relevés, tableaux de bord des 7 profils, rapports R01 à R20, alertes | 2 semaines |
| **Lot 4 : Mise en ligne et bureau** | Hostinger (application Node.js, MySQL, domaine, SSL), coquille Electron, installateur Windows, mises à jour, abonnements | 1 semaine |
| **Lot 5 : Livraisons et mobile** | Véhicules, tournées, feuilles de route, application Android hors ligne | 3 à 4 semaines |

Chaque lot se termine par une démonstration et la validation des critères d'acceptation qui le concernent.

---

## 18. Hors périmètre de la version 1

- Comptabilité SYSCOHADA (journal, grand livre, états financiers) : prévue en version 2.
- Mode dégradé comptoir hors ligne sur l'application de bureau (prévu en version 2).
- Connexion directe aux API Mobile Money (la version 1 enregistre seulement la référence de transaction).
- Portail client en ligne et commandes par les bars.
- Échanges automatiques avec les logiciels des brasseurs.
- Intelligence artificielle (prévisions de ventes, assistant).

// Matrice des droits (cahier des charges § 4). Contrôlée côté serveur.
import type { Role } from "@prisma/client";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrateur", MANAGER: "Gérant", CASHIER: "Caissier", STOREKEEPER: "Magasinier",
  SALES: "Commercial", DRIVER: "Livreur", ACCOUNTANT: "Comptable",
};
export const ROLES = Object.keys(ROLE_LABEL) as Role[];

/** Zones de navigation (menu latéral). */
export type Area =
  | "dashboard" | "sales" | "purchases" | "packaging" | "customers" | "payments" | "cash" | "stock"
  | "rebates" | "deliveries" | "reports" | "catalog" | "settings" | "margins";

const ALL: Area[] = ["dashboard", "sales", "purchases", "packaging", "customers", "payments", "cash", "stock", "rebates", "deliveries", "reports", "catalog", "settings", "margins"];

export const ACCESS: Record<Role, Area[]> = {
  ADMIN: ALL,
  MANAGER: ALL,
  CASHIER: ["dashboard", "sales", "packaging", "customers", "payments", "cash", "deliveries", "reports", "catalog"],
  STOREKEEPER: ["dashboard", "purchases", "packaging", "stock", "deliveries", "reports", "catalog"],
  SALES: ["dashboard", "sales", "customers", "rebates", "deliveries", "reports", "catalog"],
  DRIVER: ["dashboard", "deliveries", "packaging", "customers", "payments"],
  ACCOUNTANT: ALL,
};

export function can(role: Role, area: Area): boolean {
  return ACCESS[role].includes(area);
}

/**
 * Droits fins du Lot 1 (lignes « Configuration » à « Clients » de la matrice § 4, plus journal et export).
 * Un profil personnalisé part d'un rôle de base et coche ou décoche chacun de ces droits.
 */
export const RIGHTS = {
  "settings.read": "Consulter la configuration, la fiscalité et les dépôts",
  "settings.write": "Modifier la configuration, la fiscalité et les dépôts",
  "users.read": "Consulter les utilisateurs",
  "users.write": "Créer et modifier les utilisateurs et les profils",
  "catalog.read": "Consulter le catalogue",
  "catalog.write": "Créer et modifier catégories, emballages et articles",
  "prices.read": "Consulter les prix de vente",
  "prices.write": "Modifier les prix et les prix par type de client",
  "costs.read": "Voir les prix d'achat et les marges",
  "suppliers.read": "Consulter les fournisseurs",
  "suppliers.write": "Créer et modifier les fournisseurs",
  "customers.read": "Consulter les clients",
  "customers.create": "Créer des clients",
  "customers.write": "Modifier les clients",
  "customers.credit": "Fixer le plafond de crédit",
  "customers.own": "Limité à ses propres clients",
  "audit.read": "Consulter le journal d'activité",
  "data.export": "Exporter toutes les données",
  // Lot 2 : flux
  "sales.create": "Créer des ventes et des commandes",
  "sales.validate": "Valider les ventes",
  "sales.cancel": "Annuler la validation ou annuler une vente",
  "sales.price": "Modifier le prix sur une vente",
  "sales.discount": "Accorder une remise manuelle",
  "purchases.create": "Saisir les achats et réceptions",
  "purchases.validate": "Valider les achats et réceptions",
  "purchases.pay": "Enregistrer les règlements fournisseurs",
  "packaging.return": "Enregistrer les retours de vides",
  "packaging.manage": "Vides rendus au brasseur, casse d'emballages",
  "payments.create": "Encaisser les paiements clients",
  "payments.cancel": "Annuler un paiement",
  "cash.operate": "Ouvrir et clôturer la caisse, saisir entrées et dépenses",
  "cash.supervise": "Valider les dépenses au-delà du plafond caissier",
  "bank.deposit": "Saisir les versements bancaires",
  "bank.validate": "Valider les versements bancaires",
  "stock.read": "Consulter le stock et ses mouvements",
  "stock.adjust": "Saisir inventaires, pertes et transferts frigo",
  "stock.validate": "Valider inventaires et pertes",
  "docs.supervise": "Forcer le crédit, vendre sous le prix minimum",
  "rebates.manage": "Gérer les règles, calculer et valider les ristournes",
  "rebates.settle": "Enregistrer les règlements de ristournes",
  // Lot 5 : livraisons
  "deliveries.manage": "Gérer les véhicules, planifier et charger les tournées",
  "deliveries.close": "Clôturer les tournées (retour et rapprochement)",
  "deliveries.drive": "Livrer sa tournée (application livreur)",
} as const;
export type Right = keyof typeof RIGHTS;

const R = (...r: Right[]) => r;
const FLOWS_ALL = R("sales.create", "sales.validate", "sales.cancel", "sales.price", "sales.discount", "purchases.create", "purchases.validate", "purchases.pay",
  "packaging.return", "packaging.manage", "payments.create", "payments.cancel", "cash.operate", "cash.supervise", "bank.deposit", "bank.validate",
  "stock.read", "stock.adjust", "stock.validate", "docs.supervise", "rebates.manage", "rebates.settle",
  "deliveries.manage", "deliveries.close", "deliveries.drive");
export const ROLE_RIGHTS: Record<Role, Right[]> = {
  ADMIN: R("settings.read", "settings.write", "users.read", "users.write", "catalog.read", "catalog.write", "prices.read", "prices.write", "costs.read",
    "suppliers.read", "suppliers.write", "customers.read", "customers.create", "customers.write", "customers.credit", "audit.read", "data.export", ...FLOWS_ALL),
  MANAGER: R("settings.read", "users.read", "catalog.read", "catalog.write", "prices.read", "prices.write", "costs.read",
    "suppliers.read", "suppliers.write", "customers.read", "customers.create", "customers.write", "customers.credit", "audit.read", ...FLOWS_ALL),
  CASHIER: R("catalog.read", "prices.read", "customers.read", "customers.create", "sales.create", "sales.validate", "sales.price", "sales.discount",
    "packaging.return", "payments.create", "cash.operate", "bank.deposit", "deliveries.close"),
  STOREKEEPER: R("catalog.read", "suppliers.read", "purchases.create", "packaging.return", "packaging.manage", "stock.read", "stock.adjust", "deliveries.manage"),
  SALES: R("catalog.read", "prices.read", "customers.read", "customers.create", "customers.own", "sales.create", "sales.price"),
  DRIVER: R("customers.read", "customers.own", "packaging.return", "payments.create", "deliveries.drive"),
  ACCOUNTANT: R("settings.read", "catalog.read", "prices.read", "costs.read", "suppliers.read", "customers.read", "audit.read", "stock.read", "bank.validate", "rebates.settle"),
};

/** Droits effectifs : ceux du profil personnalisé s'il existe, sinon ceux du rôle. */
export function rightsOf(role: Role, custom?: unknown): Set<Right> {
  if (Array.isArray(custom)) return new Set(custom.filter((r): r is Right => typeof r === "string" && r in RIGHTS));
  return new Set(ROLE_RIGHTS[role]);
}

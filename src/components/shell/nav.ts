import type { Area } from "@/lib/permissions";

export interface NavItem { label: string; href: string; area: Area; icon: IconName; children?: { label: string; href: string }[] }
export type IconName = "home" | "cart" | "truck-in" | "crate" | "users" | "coins" | "register" | "boxes" | "percent" | "route" | "chart" | "book" | "gear";

// Menu du cahier des charges § 5.2
export const NAV: NavItem[] = [
  { label: "Tableau de bord", href: "/tableau-de-bord", area: "dashboard", icon: "home" },
  { label: "Ventes", href: "/ventes", area: "sales", icon: "cart", children: [
    { label: "Nouvelle vente", href: "/ventes/nouvelle" }, { label: "Liste des ventes", href: "/ventes" },
    { label: "Commandes en attente", href: "/ventes/commandes" }, { label: "Cessions sortantes", href: "/ventes/cessions" } ] },
  { label: "Achats", href: "/achats", area: "purchases", icon: "truck-in", children: [
    { label: "Nouvel achat / réception", href: "/achats/nouveau" }, { label: "Liste des achats", href: "/achats" },
    { label: "Vides rendus au brasseur", href: "/achats/vides-rendus" }, { label: "Cessions entrantes", href: "/achats/cessions" } ] },
  { label: "Emballages", href: "/emballages", area: "packaging", icon: "crate", children: [
    { label: "Retour de vides", href: "/emballages/retour" }, { label: "Soldes par client", href: "/emballages/soldes" },
    { label: "Stock de vides", href: "/emballages/stock" }, { label: "Casse d'emballages", href: "/emballages/casse" } ] },
  { label: "Clients", href: "/clients", area: "customers", icon: "users", children: [
    { label: "Liste des clients", href: "/clients" }, { label: "Relevés de compte", href: "/clients/releves" }, { label: "Créances", href: "/clients/creances" } ] },
  { label: "Encaissements", href: "/encaissements", area: "payments", icon: "coins", children: [
    { label: "Nouveau paiement", href: "/encaissements/nouveau" }, { label: "Liste des paiements", href: "/encaissements" } ] },
  { label: "Caisse", href: "/caisse", area: "cash", icon: "register", children: [
    { label: "Ouverture / clôture", href: "/caisse" }, { label: "Entrées et dépenses", href: "/caisse/mouvements" },
    { label: "Versements bancaires", href: "/caisse/versements" }, { label: "Brouillard de caisse", href: "/caisse/brouillard" } ] },
  { label: "Stock", href: "/stock", area: "stock", icon: "boxes", children: [
    { label: "État du stock", href: "/stock" }, { label: "Mouvements", href: "/stock/mouvements" }, { label: "Inventaires", href: "/stock/inventaires" },
    { label: "Pertes", href: "/stock/pertes" }, { label: "Stock frigo", href: "/stock/frigo" } ] },
  { label: "Ristournes", href: "/ristournes", area: "rebates", icon: "percent", children: [
    { label: "Relevés à recevoir", href: "/ristournes" }, { label: "Relevés à reverser", href: "/ristournes/reverser" },
    { label: "Progression", href: "/ristournes/progression" }, { label: "Règles", href: "/ristournes/regles" } ] },
  { label: "Livraisons", href: "/livraisons", area: "deliveries", icon: "route", children: [
    { label: "Tournées", href: "/livraisons" }, { label: "Véhicules", href: "/livraisons/vehicules" } ] },
  { label: "Rapports", href: "/rapports", area: "reports", icon: "chart" },
  { label: "Catalogue", href: "/catalogue", area: "catalog", icon: "book", children: [
    { label: "Articles", href: "/catalogue" }, { label: "Catégories", href: "/catalogue/categories" },
    { label: "Emballages", href: "/catalogue/emballages" }, { label: "Fournisseurs", href: "/catalogue/fournisseurs" } ] },
  { label: "Paramètres", href: "/parametres", area: "settings", icon: "gear", children: [
    { label: "Entreprise et pays", href: "/parametres" }, { label: "Fiscalité", href: "/parametres/fiscalite" },
    { label: "Ventes, caisse et stock", href: "/parametres/ventes" }, { label: "Emballages et ristournes", href: "/parametres/emballages" },
    { label: "Numérotation et impressions", href: "/parametres/impressions" }, { label: "Dépôts", href: "/parametres/depots" },
    { label: "Utilisateurs et profils", href: "/parametres/utilisateurs" }, { label: "Sauvegardes", href: "/parametres/sauvegardes" },
    { label: "Journal d'activité", href: "/parametres/journal" } ] },
];

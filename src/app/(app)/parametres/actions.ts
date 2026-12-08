"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { actionCtx, audit, type Ctx } from "@/lib/auth";
import { errorState, formValues, parseForm, zf, type FormState } from "@/lib/forms";
import { readSettings, DOC_TYPES, type CompanySettings } from "@/lib/settings";
import { RIGHTS, ROLES, ROLE_LABEL, type Right } from "@/lib/permissions";

const done = (path: string, ok: string): FormState => { revalidatePath(path, "layout"); return { ok }; };
const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
const zDate = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, msg);

async function company(ctx: Ctx) {
  const c = await ctx.db.company.findFirst();
  if (!c) throw new Error("Configuration de l'entreprise introuvable : terminez d'abord l'assistant d'installation.");
  return c;
}

async function patchSettings(ctx: Ctx, patch: Partial<{ [K in keyof CompanySettings]: Partial<CompanySettings[K]> }>, extra: Prisma.CompanyUpdateInput = {}) {
  const c = await company(ctx);
  const cur = readSettings(c.settings);
  const next = { ...cur } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) next[k] = { ...(cur as Record<string, object>)[k], ...v };
  await ctx.db.company.update({ where: { id: c.id }, data: { ...extra, settings: next as Prisma.InputJsonValue } });
  await audit(ctx, "setting_change", "Company", c.id, { settings: Object.fromEntries(Object.keys(patch).map((k) => [k, (cur as Record<string, unknown>)[k]])), ...Object.fromEntries(Object.keys(extra).map((k) => [k, (c as Record<string, unknown>)[k]])) }, { settings: patch, ...extra });
}

// ───────────── Entreprise et pays

const companySchema = z.object({
  legalName: zf.text("Saisissez la raison sociale."), shortName: zf.opt(), taxId: zf.opt(), tradeRegister: zf.opt(),
  address: zf.opt(), phone: zf.opt(), logoUrl: zf.opt(),
  secondaryCurrency: z.string().trim().toUpperCase().regex(/^([A-Z]{3})?$/, "Code devise à 3 lettres (ex. USD).").transform((s) => s || null),
});

export async function saveCompany(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(companySchema, fd);
  if ("state" in p) return p.state;
  try {
    const ctx = await actionCtx("settings.write");
    const c = await company(ctx);
    await ctx.db.company.update({ where: { id: c.id }, data: p.data });
    await audit(ctx, "setting_change", "Company", c.id, c, p.data);
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres", "Informations de l'entreprise enregistrées.");
}

const rateSchema = z.object({ currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Code devise à 3 lettres."), rate: zf.money("Saisissez le taux."), validFrom: zDate("Choisissez une date.") });
export async function addExchangeRate(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(rateSchema, fd);
  if ("state" in p) return p.state;
  if (p.data.rate <= 0) return { error: "Le taux doit être supérieur à 0.", fieldErrors: { rate: "Supérieur à 0." }, values: formValues(fd) };
  try {
    const ctx = await actionCtx("settings.write");
    const r = await ctx.db.exchangeRate.create({ data: { tenantId: ctx.s.tid, currency: p.data.currency, rate: p.data.rate, validFrom: day(p.data.validFrom) } });
    await audit(ctx, "create", "ExchangeRate", r.id, undefined, p.data);
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres", "Taux de change ajouté.");
}

// ───────────── Fiscalité

const taxConfigSchema = z.object({ vatOnWholesale: zf.check(), pricesIncludeVat: zf.check(), priceMode: z.enum(["FREE", "CONTROLLED", "REGULATED"]) });
export async function saveTaxConfig(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(taxConfigSchema, fd);
  if ("state" in p) return p.state;
  try {
    const ctx = await actionCtx("settings.write");
    const c = await company(ctx);
    await ctx.db.company.update({ where: { id: c.id }, data: p.data });
    await audit(ctx, "setting_change", "Company", c.id, { vatOnWholesale: c.vatOnWholesale, pricesIncludeVat: c.pricesIncludeVat, priceMode: c.priceMode }, p.data);
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/fiscalite", "Règles de TVA et de prix enregistrées.");
}

const vatSchema = z.object({ rate: zf.pct("Saisissez le taux de TVA."), validFrom: zDate("Choisissez la date d'entrée en vigueur.") });
export async function addVatRate(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(vatSchema, fd);
  if ("state" in p) return p.state;
  try {
    const ctx = await actionCtx("settings.write");
    const r = await ctx.db.vatRate.create({ data: { tenantId: ctx.s.tid, rate: p.data.rate, validFrom: day(p.data.validFrom) } });
    await audit(ctx, "create", "VatRate", r.id, undefined, p.data);
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/fiscalite", "Taux de TVA ajouté. Il s'applique aux documents datés à partir de sa date d'effet.");
}

const taxSchema = z.object({
  id: zf.opt(), name: zf.text("Saisissez le nom de la taxe."), categoryId: zf.opt(),
  kind: z.enum(["PER_UNIT", "PERCENT"], { error: "Choisissez le mode de calcul." }), value: zf.money("Saisissez la valeur."),
  validFrom: zDate("Choisissez la date de début."), validTo: z.string().optional().transform((s) => (s ? s : null)), active: zf.check(),
});
export async function saveTax(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(taxSchema, fd);
  if ("state" in p) return p.state;
  const { id, validFrom, validTo, ...f } = p.data;
  if (validTo && validTo < validFrom) return { error: "La date de fin précède la date de début.", fieldErrors: { validTo: "Après la date de début." }, values: formValues(fd) };
  try {
    const ctx = await actionCtx("settings.write");
    if (f.categoryId && !(await ctx.db.category.findFirst({ where: { id: f.categoryId } }))) return { error: "Catégorie introuvable.", values: formValues(fd) };
    const data = { ...f, validFrom: day(validFrom), validTo: validTo ? day(validTo) : null };
    if (id) {
      const before = await ctx.db.tax.findFirst({ where: { id } });
      if (!before) return { error: "Taxe introuvable." };
      await ctx.db.tax.update({ where: { id }, data });
      await audit(ctx, "update", "Tax", id, before, data);
    } else {
      const t = await ctx.db.tax.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "Tax", t.id, undefined, data);
    }
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/fiscalite", "Taxe enregistrée.");
}

// ───────────── Ventes, achats, caisse, stock

const salesSchema = z.object({
  creditControl: z.enum(["block", "warn"]), cashierMaxDiscountPct: zf.pct("Saisissez un pourcentage."),
  cashierPriceEdit: z.enum(["yes", "down", "no"]), belowCost: z.enum(["forbid", "warn"]), retailUnit: z.enum(["case", "bottle"]),
  overdueReminderDays: zf.int("Saisissez un nombre de jours.", 1), inactiveCustomerDays: zf.int("Saisissez un nombre de jours.", 1),
  valuation: z.enum(["last", "wac"]), storekeeperValidates: zf.check(),
  singleRegister: zf.check(), cashierExpenseCap: zf.money(), closingGapThreshold: zf.money(),
  pm_cash: zf.check(), pm_mobile_money: zf.check(), pm_cheque: zf.check(), pm_transfer: zf.check(),
  mobileOperators: z.string().transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean)),
  fridgeEnabled: zf.check(), blindInventory: zf.check(), blockSalesDuringInventory: zf.check(),
});
export async function saveSalesSettings(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(salesSchema, fd);
  if ("state" in p) return p.state;
  const d = p.data;
  const paymentModes = (["cash", "mobile_money", "cheque", "transfer"] as const).filter((m) => d[`pm_${m}`]);
  if (!paymentModes.length) return { error: "Gardez au moins un mode de paiement actif.", values: formValues(fd) };
  try {
    const ctx = await actionCtx("settings.write");
    await patchSettings(ctx, {
      sales: { creditControl: d.creditControl, cashierMaxDiscountPct: d.cashierMaxDiscountPct, cashierPriceEdit: d.cashierPriceEdit, belowCost: d.belowCost, retailUnit: d.retailUnit, overdueReminderDays: d.overdueReminderDays, inactiveCustomerDays: d.inactiveCustomerDays },
      purchases: { valuation: d.valuation, storekeeperValidates: d.storekeeperValidates },
      cash: { singleRegister: d.singleRegister, cashierExpenseCap: d.cashierExpenseCap, closingGapThreshold: d.closingGapThreshold, paymentModes, mobileOperators: d.mobileOperators },
      stock: { fridgeEnabled: d.fridgeEnabled, blindInventory: d.blindInventory, blockSalesDuringInventory: d.blockSalesDuringInventory },
    });
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/ventes", "Paramètres de vente, de caisse et de stock enregistrés.");
}

const typeSchema = z.object({
  id: zf.opt(), code: zf.text("Saisissez un code.").transform((s) => s.toLowerCase().replace(/\s+/g, "-")), name: zf.text("Saisissez le nom."),
  isWholesale: zf.check(), usesWholesalePrice: zf.check(),
});
export async function saveCustomerType(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(typeSchema, fd);
  if ("state" in p) return p.state;
  const { id, ...data } = p.data;
  try {
    const ctx = await actionCtx("settings.write");
    if (id) {
      const before = await ctx.db.customerType.findFirst({ where: { id } });
      if (!before) return { error: "Type introuvable." };
      await ctx.db.customerType.update({ where: { id }, data });
      await audit(ctx, "update", "CustomerType", id, before, data);
    } else {
      const t = await ctx.db.customerType.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "CustomerType", t.id, undefined, data);
    }
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/ventes", id ? "Type de client enregistré." : `Type « ${data.name} » ajouté.`);
}

// ───────────── Emballages et ristournes

const packSchema = z.object({
  depositMode: z.enum(["CASH", "EXCHANGE", "LOAN"]), depositInInvoice: zf.check(),
  brokenRetentionPct: zf.pct("Saisissez un pourcentage."), unreturnedAlertDays: zf.int("Saisissez un nombre de jours.", 1),
  rebatesEnabled: zf.check(),
});
export async function savePackagingSettings(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(packSchema, fd);
  if ("state" in p) return p.state;
  const d = p.data;
  try {
    const ctx = await actionCtx("settings.write");
    await patchSettings(ctx, { packaging: { brokenRetentionPct: d.brokenRetentionPct, unreturnedAlertDays: d.unreturnedAlertDays } },
      { depositMode: d.depositMode, depositInInvoice: d.depositInInvoice, rebatesEnabled: d.rebatesEnabled });
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/emballages", "Paramètres d'emballages et de ristournes enregistrés.");
}

// ───────────── Numérotation et impressions

const printSchema = z.object({
  format: z.enum(["80mm", "A5", "A4"]), copies: zf.int("Saisissez un nombre d'exemplaires.", 1), autoPrint: zf.check(), legalFooter: z.string().trim().max(500, "500 caractères au maximum."),
  ...Object.fromEntries(Object.keys(DOC_TYPES).map((k) => [`px_${k}`, z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,8}$/, "1 à 8 lettres ou chiffres.")])),
});
export async function savePrintingSettings(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(printSchema, fd);
  if ("state" in p) return p.state;
  const d = p.data as Record<string, unknown> & z.infer<typeof printSchema>;
  const prefixes = Object.fromEntries(Object.keys(DOC_TYPES).map((k) => [k, String(d[`px_${k}`])]));
  if (new Set(Object.values(prefixes)).size !== Object.keys(prefixes).length) return { error: "Deux types de documents ont le même préfixe : chaque préfixe doit être unique.", values: formValues(fd) };
  try {
    const ctx = await actionCtx("settings.write");
    await patchSettings(ctx, { printing: { format: d.format, copies: d.copies, autoPrint: d.autoPrint, legalFooter: d.legalFooter }, numbering: { prefixes } });
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/impressions", "Numérotation et impressions enregistrées. Les numéros déjà attribués ne changent pas.");
}

// ───────────── Dépôts

const depotSchema = z.object({ id: zf.opt(), code: zf.text("Saisissez un code (ex. D02).").transform((s) => s.toUpperCase()), name: zf.text("Saisissez le nom du dépôt."), address: zf.opt(), active: zf.check() });
export async function saveDepot(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(depotSchema, fd);
  if ("state" in p) return p.state;
  const { id, ...data } = p.data;
  try {
    const ctx = await actionCtx("settings.write");
    const tenant = await prisma.tenant.findUnique({ where: { id: ctx.s.tid } });
    const activeCount = await ctx.db.depot.count({ where: { active: true, isVehicle: false, ...(id && { id: { not: id } }) } });
    if (data.active && tenant && activeCount + 1 > tenant.maxDepots)
      return { error: `Votre abonnement permet ${tenant.maxDepots} dépôt${tenant.maxDepots > 1 ? "s" : ""} actif${tenant.maxDepots > 1 ? "s" : ""}. Désactivez-en un ou contactez Distrium pour changer d'offre.`, values: formValues(fd) };
    if (id) {
      const before = await ctx.db.depot.findFirst({ where: { id } });
      if (!before) return { error: "Dépôt introuvable." };
      if (!data.active && before.active && (await ctx.db.user.count({ where: { depotId: id, active: true } })))
        return { error: "Des utilisateurs actifs sont rattachés à ce dépôt : rattachez-les à un autre dépôt avant de le désactiver.", values: formValues(fd) };
      await ctx.db.depot.update({ where: { id }, data });
      await audit(ctx, "update", "Depot", id, before, data);
    } else {
      const d = await ctx.db.depot.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "Depot", d.id, undefined, data);
    }
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/depots", id ? "Dépôt enregistré." : `Dépôt ${data.name} créé.`);
}

// ───────────── Utilisateurs et profils

const userSchema = z.object({
  id: zf.opt(), login: zf.text("Saisissez l'identifiant.").transform((s) => s.toLowerCase()).pipe(z.string().regex(/^[a-z0-9._-]{3,32}$/, "3 à 32 caractères : lettres, chiffres, point, tiret.")),
  name: zf.text("Saisissez le nom."), phone: zf.opt(),
  role: z.enum(ROLES as [string, ...string[]], { error: "Choisissez un profil." }), customRoleId: zf.opt(),
  depotId: zf.opt(), allDepots: zf.check(), password: z.string().optional().default(""),
});
const PWD_MIN = 8;

export async function saveUser(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(userSchema, fd);
  if ("state" in p) return p.state;
  const { id, password, ...f } = p.data;
  const role = f.role as (typeof ROLES)[number];
  const errs: Record<string, string> = {};
  if (!id && password.length < PWD_MIN) errs.password = `Au moins ${PWD_MIN} caractères.`;
  const allDepots = (role === "ADMIN" || role === "MANAGER" || role === "ACCOUNTANT") && f.allDepots;
  if (!allDepots && !f.depotId) errs.depotId = "Choisissez le dépôt de rattachement.";
  if (Object.keys(errs).length) return { error: "Certains champs sont à corriger.", fieldErrors: errs, values };
  try {
    const ctx = await actionCtx("users.write");
    if (f.depotId && !(await ctx.db.depot.findFirst({ where: { id: f.depotId, active: true } }))) return { error: "Dépôt introuvable ou inactif.", values };
    if (f.customRoleId) {
      const cr = await ctx.db.customRole.findFirst({ where: { id: f.customRoleId } });
      if (!cr) return { error: "Profil personnalisé introuvable.", values };
      if (cr.baseRole !== role) return { error: "Certains champs sont à corriger.", fieldErrors: { customRoleId: `Le profil « ${cr.name} » part du rôle ${ROLE_LABEL[cr.baseRole]} : choisissez ce rôle.` }, values };
    }
    const data = { ...f, role, allDepots, depotId: allDepots ? null : f.depotId };
    if (id) {
      const before = await ctx.db.user.findFirst({ where: { id } });
      if (!before) return { error: "Utilisateur introuvable." };
      if (id === ctx.s.uid && role !== before.role) return { error: "Vous ne pouvez pas changer votre propre profil : demandez à un autre administrateur.", values };
      await ctx.db.user.update({ where: { id }, data });
      const { passwordHash: _h, ...safe } = before;
      await audit(ctx, "update", "User", id, safe, data);
    } else {
      const tenant = await prisma.tenant.findUnique({ where: { id: ctx.s.tid } });
      const count = await ctx.db.user.count({ where: { active: true } });
      if (tenant && count >= tenant.maxUsers) return { error: `Votre abonnement permet ${tenant.maxUsers} utilisateurs actifs. Désactivez un compte ou contactez Distrium pour changer d'offre.`, values };
      const u = await ctx.db.user.create({ data: { ...data, tenantId: ctx.s.tid, passwordHash: await bcrypt.hash(password, 10) } });
      await audit(ctx, "create", "User", u.id, undefined, data);
    }
  } catch (e) {
    const st = errorState(e, values, "login");
    if (st.fieldErrors?.login) { st.error = "Cet identifiant est déjà utilisé."; st.fieldErrors.login = "Choisissez un autre identifiant."; }
    return st;
  }
  return done("/parametres/utilisateurs", id ? "Utilisateur enregistré." : `Compte ${f.login} créé. Communiquez-lui son mot de passe en main propre.`);
}

export async function userAction(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? ""), op = String(fd.get("op") ?? "");
  try {
    const ctx = await actionCtx("users.write");
    const u = await ctx.db.user.findFirst({ where: { id } });
    if (!u) return { error: "Utilisateur introuvable." };
    if (id === ctx.s.uid && op === "deactivate") return { error: "Vous ne pouvez pas désactiver votre propre compte." };
    if (op === "deactivate") await ctx.db.user.update({ where: { id }, data: { active: false } });
    else if (op === "activate") {
      const tenant = await prisma.tenant.findUnique({ where: { id: ctx.s.tid } });
      if (tenant && (await ctx.db.user.count({ where: { active: true } })) >= tenant.maxUsers) return { error: `Limite de ${tenant.maxUsers} utilisateurs actifs atteinte.` };
      await ctx.db.user.update({ where: { id }, data: { active: true } });
    } else if (op === "unlock") await ctx.db.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null } });
    else if (op === "reset") {
      const pwd = String(fd.get("password") ?? "");
      if (pwd.length < PWD_MIN) return { error: `Le nouveau mot de passe doit faire au moins ${PWD_MIN} caractères.` };
      await ctx.db.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(pwd, 10), failedLogins: 0, lockedUntil: null } });
    } else return { error: "Action inconnue." };
    await audit(ctx, `user_${op}`, "User", id);
  } catch (e) { return errorState(e); }
  const msg = { deactivate: "Compte désactivé.", activate: "Compte réactivé.", unlock: "Compte débloqué.", reset: "Mot de passe réinitialisé." }[op];
  return done("/parametres/utilisateurs", msg ?? "Fait.");
}

const roleSchema = z.object({ id: zf.opt(), name: zf.text("Saisissez le nom du profil."), baseRole: z.enum(ROLES as [string, ...string[]], { error: "Choisissez le rôle de base." }) });
export async function saveCustomRole(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(roleSchema, fd);
  if ("state" in p) return p.state;
  const permissions = (Object.keys(RIGHTS) as Right[]).filter((r) => fd.get(`r_${r}`) === "on");
  const { id, ...f } = p.data;
  try {
    const ctx = await actionCtx("users.write");
    const data = { name: f.name, baseRole: f.baseRole as (typeof ROLES)[number], permissions };
    if (id) {
      const before = await ctx.db.customRole.findFirst({ where: { id } });
      if (!before) return { error: "Profil introuvable." };
      await ctx.db.customRole.update({ where: { id }, data });
      await audit(ctx, "update", "CustomRole", id, before, data);
    } else {
      const r = await ctx.db.customRole.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "CustomRole", r.id, undefined, data);
    }
  } catch (e) { return errorState(e, formValues(fd)); }
  return done("/parametres/utilisateurs", "Profil personnalisé enregistré. Il s'applique dès la prochaine page ouverte par ses utilisateurs.");
}

"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { actionCtx, audit } from "@/lib/auth";
import { errorState, formValues, parseForm, parseNumber, zf, type FormState } from "@/lib/forms";
import { checkArticlePrices, priceChanges, type PriceMode } from "@/lib/catalog";

const ok = (path: string, msg: string): never => redirect(`${path}?ok=${encodeURIComponent(msg)}`);

// ───────────── Catégories (§ 7.2.1)

const categorySchema = z.object({ id: zf.opt(), name: zf.text("Saisissez le nom de la catégorie."), active: zf.check() });

export async function saveCategory(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(categorySchema, fd);
  if ("state" in p) return p.state;
  const { id, ...data } = p.data;
  try {
    const ctx = await actionCtx("catalog.write");
    if (id) {
      const before = await ctx.db.category.findFirst({ where: { id } });
      if (!before) return { error: "Catégorie introuvable." };
      await ctx.db.category.update({ where: { id }, data });
      await audit(ctx, "update", "Category", id, before, data);
    } else {
      const c = await ctx.db.category.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "Category", c.id, undefined, data);
    }
  } catch (e) {
    const st = errorState(e, formValues(fd), "name");
    if (st.fieldErrors?.name) st.fieldErrors.name = "Une catégorie porte déjà ce nom.";
    return st;
  }
  revalidatePath("/catalogue/categories");
  return { ok: id ? "Catégorie enregistrée." : `Catégorie « ${data.name} » ajoutée.` };
}

// ───────────── Emballages (§ 7.2.2)

const packagingSchema = z.object({
  id: zf.opt(),
  code: zf.text("Saisissez un code (ex. CAS12-65).").transform((s) => s.toUpperCase()),
  name: zf.text("Saisissez le nom de l'emballage."),
  type: z.enum(["CRATE", "BOTTLE", "KEG", "PALLET", "OTHER"], { error: "Choisissez un type." }),
  depositPrice: zf.money("Saisissez le prix de caution (0 si aucune)."),
  returnable: zf.check(),
  active: zf.check(),
});

export async function savePackaging(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(packagingSchema, fd);
  if ("state" in p) return p.state;
  const { id, ...data } = p.data;
  try {
    const ctx = await actionCtx("catalog.write");
    if (id) {
      const before = await ctx.db.packaging.findFirst({ where: { id } });
      if (!before) return { error: "Emballage introuvable." };
      await ctx.db.packaging.update({ where: { id }, data });
      await audit(ctx, "update", "Packaging", id, before, data);
    } else {
      const c = await ctx.db.packaging.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "Packaging", c.id, undefined, data);
    }
  } catch (e) { return errorState(e, formValues(fd)); }
  revalidatePath("/catalogue/emballages");
  return ok("/catalogue/emballages", `Emballage ${data.code} enregistré.`);
}

// ───────────── Fournisseurs (§ 7.2.4)

const supplierSchema = z.object({
  id: zf.opt(),
  code: zf.text("Saisissez un code.").transform((s) => s.toUpperCase()),
  name: zf.text("Saisissez le nom du fournisseur."),
  phone: zf.opt(), address: zf.opt(), taxId: zf.opt(),
  paymentDays: zf.int("Saisissez un nombre de jours (0 = comptant)."),
  minOrderQty: zf.money("Saisissez une quantité (0 si aucune)."),
  loadingFee: zf.money("Saisissez un montant (0 si aucun)."),
  active: zf.check(),
});

export async function saveSupplier(_: FormState, fd: FormData): Promise<FormState> {
  const p = parseForm(supplierSchema, fd);
  if ("state" in p) return p.state;
  const { id, ...data } = p.data;
  try {
    const ctx = await actionCtx("suppliers.write");
    if (id) {
      const before = await ctx.db.supplier.findFirst({ where: { id } });
      if (!before) return { error: "Fournisseur introuvable." };
      await ctx.db.supplier.update({ where: { id }, data });
      await audit(ctx, "update", "Supplier", id, before, data);
    } else {
      const c = await ctx.db.supplier.create({ data: { ...data, tenantId: ctx.s.tid } });
      await audit(ctx, "create", "Supplier", c.id, undefined, data);
    }
  } catch (e) { return errorState(e, formValues(fd)); }
  revalidatePath("/catalogue/fournisseurs");
  return ok("/catalogue/fournisseurs", `Fournisseur ${data.name} enregistré.`);
}

// ───────────── Articles (§ 7.2.3)

const articleSchema = z.object({
  id: zf.opt(),
  code: zf.text("Saisissez un code ou scannez le code-barres.").transform((s) => s.toUpperCase()),
  barcode: zf.opt(),
  name: zf.text("Saisissez la désignation."),
  brand: zf.opt(), format: zf.opt(),
  categoryId: zf.text("Choisissez une catégorie."),
  supplierId: zf.text("Choisissez le fournisseur principal."),
  packagingId: zf.opt(),
  unitsPerCase: zf.int("Saisissez le nombre d'unités par casier.", 1),
  purchasePrice: zf.money("Saisissez le prix d'achat par casier.").optional(),
  wholesalePrice: zf.money("Saisissez le prix de gros par casier.").optional(),
  retailPrice: zf.optMoney().optional(),
  minPrice: zf.optMoney().optional(),
  regulatedPrice: zf.optMoney().optional(),
  alertThreshold: zf.money("Saisissez un seuil (0 si aucun)."),
  fridgeSellable: zf.check(),
  active: zf.check(),
});

const n = (v: unknown) => (v == null ? null : Number(v));

export async function saveArticle(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(articleSchema, fd);
  if ("state" in p) return p.state;
  const { id, ...f } = p.data;
  try {
    const ctx = await actionCtx("catalog.write");
    const T = ctx.s.tid;
    const [company, cat, sup, pack, types, before] = await Promise.all([
      ctx.db.company.findFirst({ select: { priceMode: true } }),
      ctx.db.category.findFirst({ where: { id: f.categoryId } }),
      ctx.db.supplier.findFirst({ where: { id: f.supplierId } }),
      f.packagingId ? ctx.db.packaging.findFirst({ where: { id: f.packagingId } }) : null,
      ctx.db.customerType.findMany({ orderBy: { name: "asc" } }),
      id ? ctx.db.article.findFirst({ where: { id }, include: { prices: true } }) : null,
    ]);
    if (id && !before) return { error: "Article introuvable.", values };
    if (!cat) return { fieldErrors: { categoryId: "Catégorie introuvable." }, error: "Certains champs sont à corriger.", values };
    if (!sup) return { fieldErrors: { supplierId: "Fournisseur introuvable." }, error: "Certains champs sont à corriger.", values };
    if (f.packagingId && !pack) return { fieldErrors: { packagingId: "Emballage introuvable." }, error: "Certains champs sont à corriger.", values };

    // Prix : un champ absent du formulaire (droit manquant) garde sa valeur.
    const canPrices = ctx.has("prices.write"), canCosts = ctx.has("costs.read");
    const prev = before ? { purchasePrice: n(before.purchasePrice), wholesalePrice: n(before.wholesalePrice), retailPrice: n(before.retailPrice), minPrice: n(before.minPrice), regulatedPrice: n(before.regulatedPrice) } : null;
    const pick = (k: keyof NonNullable<typeof prev>, allowed: boolean) => (allowed && k in values ? (f[k] ?? null) : prev ? prev[k] : null);
    const prices = {
      purchasePrice: pick("purchasePrice", canCosts && canPrices), wholesalePrice: pick("wholesalePrice", canPrices),
      retailPrice: pick("retailPrice", canPrices), minPrice: pick("minPrice", canPrices), regulatedPrice: pick("regulatedPrice", canPrices),
    };
    const missing: Record<string, string> = {};
    if (prices.purchasePrice == null) missing.purchasePrice = "Saisissez le prix d'achat par casier.";
    if (prices.wholesalePrice == null) missing.wholesalePrice = "Saisissez le prix de gros par casier.";
    if (Object.keys(missing).length) return { error: "Certains champs sont à corriger.", fieldErrors: missing, values };

    const typePrices = canPrices
      ? types.flatMap((t) => {
          const v = parseNumber(values[`tp_${t.id}`]);
          return v == null ? [] : [{ type: t, price: v }];
        })
      : null;
    if (typePrices?.some((t) => Number.isNaN(t.price) || t.price < 0))
      return { error: "Un prix par type de client est invalide.", fieldErrors: { typePrices: "Saisissez des montants positifs, ou laissez vide." }, values };

    const check = checkArticlePrices(
      { ...prices, purchasePrice: prices.purchasePrice!, wholesalePrice: prices.wholesalePrice!, typePrices: (typePrices ?? []).map((t) => ({ label: t.type.name, price: t.price })) },
      (company?.priceMode ?? "FREE") as PriceMode,
    );
    if (Object.keys(check.errors).length) return { error: "Certains prix sont à corriger.", fieldErrors: check.errors, values };
    if (check.warnings.length && values.confirm !== "1") return { warnings: check.warnings, values };

    const data = {
      code: f.code, barcode: f.barcode, name: f.name, brand: f.brand, format: f.format, categoryId: f.categoryId, supplierId: f.supplierId,
      packagingId: f.packagingId, unitsPerCase: f.unitsPerCase, alertThreshold: f.alertThreshold, fridgeSellable: f.fridgeSellable, active: f.active,
      purchasePrice: prices.purchasePrice!, wholesalePrice: prices.wholesalePrice!, retailPrice: prices.retailPrice, minPrice: prices.minPrice, regulatedPrice: prices.regulatedPrice,
    };

    const saved = await prisma.$transaction(async (tx) => {
      const a = before
        ? await tx.article.update({ where: { id: before.id }, data })
        : await tx.article.create({ data: { ...data, tenantId: T } });
      // RG-ART-03 : historique, sans effet sur les documents déjà enregistrés
      const changes = prev ? priceChanges(prev, prices) : [];
      if (typePrices) {
        for (const t of types) {
          const old = before?.prices.find((x) => x.customerTypeId === t.id);
          const nu = typePrices.find((x) => x.type.id === t.id);
          const o = old ? Number(old.price) : null, v = nu ? nu.price : null;
          if (o === v) continue;
          if (before) changes.push({ field: `type:${t.code}`, oldValue: o, newValue: v });
          if (v == null) await tx.articlePrice.delete({ where: { id: old!.id } });
          else await tx.articlePrice.upsert({ where: { articleId_customerTypeId: { articleId: a.id, customerTypeId: t.id } }, create: { tenantId: T, articleId: a.id, customerTypeId: t.id, price: v }, update: { price: v } });
        }
      }
      if (changes.length) await tx.priceHistory.createMany({ data: changes.map((c) => ({ tenantId: T, articleId: a.id, userId: ctx.s.uid, ...c })) });
      return a;
    });
    await audit(ctx, before ? "update" : "create", "Article", saved.id, before ? { ...prev, code: before.code, name: before.name } : undefined, data);
  } catch (e) { return errorState(e, values); }
  revalidatePath("/catalogue");
  return ok("/catalogue", `Article ${f.name} enregistré.`);
}

"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionCtx, audit } from "@/lib/auth";
import { getCountry } from "@/lib/countries";
import { normalizePhone, nextCustomerCode } from "@/lib/catalog";
import { errorState, formValues, parseForm, zf, type FormState } from "@/lib/forms";

const schema = z.object({
  id: zf.opt(),
  code: zf.opt(),
  name: zf.text("Saisissez le nom ou l'enseigne."),
  customerTypeId: zf.text("Choisissez le type de client."),
  phone: zf.text("Saisissez le téléphone."),
  district: zf.opt(), city: zf.opt(),
  salesRepId: zf.opt(),
  creditLimit: zf.money("Saisissez un plafond (0 = comptant uniquement).").optional(),
  paymentDays: zf.int("Saisissez un nombre de jours.").optional(),
  depositExempt: zf.check(),
  pickupFee: zf.money("Saisissez un montant (0 si aucun).").optional(),
  status: z.enum(["ACTIVE", "BLOCKED", "PENDING"]).optional(),
});

export async function saveCustomer(_: FormState, fd: FormData): Promise<FormState> {
  const values = formValues(fd);
  const p = parseForm(schema, fd);
  if ("state" in p) return p.state;
  const { id, ...f } = p.data;
  let savedId = id;
  try {
    const ctx = await actionCtx(id ? "customers.write" : "customers.create");
    const own = ctx.has("customers.own");
    const [company, type, before] = await Promise.all([
      ctx.db.company.findFirst({ select: { countryCode: true } }),
      ctx.db.customerType.findFirst({ where: { id: f.customerTypeId } }),
      id ? ctx.db.customer.findFirst({ where: { id, ...(own && { salesRepId: ctx.s.uid }) } }) : null,
    ]);
    if (id && !before) return { error: "Client introuvable.", values };
    if (before?.isWalkIn) return { error: "Le client de passage « CLIENT COMPTANT » ne se modifie pas.", values };
    if (!type) return { error: "Certains champs sont à corriger.", fieldErrors: { customerTypeId: "Type de client introuvable." }, values };

    const phone = normalizePhone(f.phone, getCountry(company?.countryCode ?? "CG").phonePrefix);
    if ("error" in phone) return { error: "Certains champs sont à corriger.", fieldErrors: { phone: phone.error }, values };

    if (f.salesRepId && !(await ctx.db.user.findFirst({ where: { id: f.salesRepId } })))
      return { error: "Certains champs sont à corriger.", fieldErrors: { salesRepId: "Commercial introuvable." }, values };

    const credit = ctx.has("customers.credit");
    const manage = ctx.has("customers.write");
    const data = {
      name: f.name, customerTypeId: f.customerTypeId, phone: phone.value, district: f.district, city: f.city,
      salesRepId: own ? ctx.s.uid : f.salesRepId,
      paymentDays: manage ? (f.paymentDays ?? 0) : (before?.paymentDays ?? 0),
      depositExempt: manage ? f.depositExempt : (before?.depositExempt ?? false),
      pickupFee: manage ? (f.pickupFee ?? 0) : (before?.pickupFee ?? 0),
      creditLimit: credit ? (f.creditLimit ?? 0) : (before?.creditLimit ?? 0),
    };

    if (before) {
      const status = manage && f.status ? f.status : before.status;
      const code = f.code?.toUpperCase() || before.code;
      await ctx.db.customer.update({ where: { id: before.id }, data: { ...data, code, status } });
      await audit(ctx, "update", "Customer", before.id, before, { ...data, code, status });
      if (Number(before.creditLimit) !== Number(data.creditLimit)) await audit(ctx, "credit_limit_change", "Customer", before.id, { creditLimit: Number(before.creditLimit) }, { creditLimit: data.creditLimit });
    } else {
      const last = await ctx.db.customer.findFirst({ where: { code: { startsWith: "CLI-" } }, orderBy: { code: "desc" }, select: { code: true } });
      const code = f.code?.toUpperCase() || nextCustomerCode(last?.code ?? null);
      // RG-CLI-01 : un client créé par un commercial attend la validation du gérant
      const status = own ? "PENDING" : manage && f.status ? f.status : "ACTIVE";
      const c = await ctx.db.customer.create({ data: { ...data, code, status, tenantId: ctx.s.tid } });
      savedId = c.id;
      await audit(ctx, "create", "Customer", c.id, undefined, { ...data, code, status });
    }
  } catch (e) { return errorState(e, values); }
  revalidatePath("/clients");
  redirect(`/clients/${savedId}?ok=${encodeURIComponent(id ? "Client enregistré." : "Client créé.")}`);
}

const STATUS_MSG = { ACTIVE: "Client validé : il peut désormais acheter.", BLOCKED: "Client bloqué : la vente à crédit lui est fermée, le comptant reste possible." } as const;

/** Validation d'un client en attente (RG-CLI-01) ou blocage / déblocage (RG-CLI-02). */
export async function setCustomerStatus(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("id") ?? "");
  const status = String(fd.get("status") ?? "") as keyof typeof STATUS_MSG;
  if (!(status in STATUS_MSG)) return { error: "Statut inconnu." };
  try {
    const ctx = await actionCtx("customers.write");
    const before = await ctx.db.customer.findFirst({ where: { id } });
    if (!before || before.isWalkIn) return { error: "Client introuvable." };
    await ctx.db.customer.update({ where: { id }, data: { status } });
    await audit(ctx, status === "ACTIVE" && before.status === "PENDING" ? "validate" : "status_change", "Customer", id, { status: before.status }, { status });
  } catch (e) { return errorState(e); }
  revalidatePath(`/clients/${id}`);
  redirect(`/clients/${id}?ok=${encodeURIComponent(STATUS_MSG[status])}`);
}

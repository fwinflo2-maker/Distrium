import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient({ log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });
if (process.env.NODE_ENV !== "production") g.prisma = prisma;

/**
 * Client restreint à une entreprise : toute lecture et écriture des modèles portant un tenantId
 * est filtrée automatiquement (spécifications § 3, critère A20).
 */
const TENANT_MODELS = new Set([
  "Company", "VatRate", "Tax", "ExchangeRate", "Depot", "User", "CustomRole", "ApiToken", "AuditLog", "DocumentSequence",
  "Category", "Packaging", "Supplier", "Article", "CustomerType", "ArticlePrice", "PriceHistory", "Customer",
  "CustomerPackagingBalance", "Sale", "Purchase", "PackagingReturn", "Stock", "StockMovement", "StockSnapshot",
  "PackagingStock", "PackagingMovement", "Payment", "CashSession", "CashEntry", "RebateRule", "RebateStatement", "Notification",
  "Inventory", "Loss", "PackagingBreakage", "SupplierPayment", "Vehicle", "Tour", "TourStop",
]);

export function tenantDb(tenantId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);
          const a = (args ?? {}) as Record<string, unknown>;
          if (["findMany", "findFirst", "findFirstOrThrow", "count", "aggregate", "groupBy", "updateMany", "deleteMany"].includes(operation)) {
            a.where = { ...(a.where as object), tenantId };
          } else if (["findUnique", "findUniqueOrThrow", "update", "delete"].includes(operation)) {
            a.where = { ...(a.where as object), tenantId };
          } else if (operation === "create") {
            a.data = { ...(a.data as object), tenantId };
          } else if (operation === "createMany") {
            const d = a.data as object | object[];
            a.data = Array.isArray(d) ? d.map((x) => ({ ...x, tenantId })) : { ...d, tenantId };
          } else if (operation === "upsert") {
            a.where = { ...(a.where as object), tenantId };
            a.create = { ...(a.create as object), tenantId };
          }
          return query(a as typeof args);
        },
      },
    },
  });
}
export type TenantDb = ReturnType<typeof tenantDb>;

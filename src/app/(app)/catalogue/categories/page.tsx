import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader, ReadOnlyNote } from "@/components/ui/list";
import CategoryRows from "./CategoryRows";

export const metadata: Metadata = { title: "Catégories" };

export default async function CategoriesPage() {
  const ctx = await pageCtx("catalog", "catalog.read");
  const cats = await ctx.db.category.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { articles: true } } } });
  const canEdit = ctx.has("catalog.write");
  return (
    <>
      <PageHeader title="Catégories" parent={{ label: "Catalogue" }} sub="Regroupent les articles dans les ventes, les rapports et les accises." />
      {!canEdit && <ReadOnlyNote />}
      <CategoryRows canEdit={canEdit} rows={cats.map((c) => ({ id: c.id, name: c.name, active: c.active, articles: c._count.articles }))} />
    </>
  );
}

import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader } from "@/components/ui/list";
import ArticleForm from "../ArticleForm";
import { articleFormContext } from "../options";

export const metadata: Metadata = { title: "Nouvel article" };

export default async function NewArticlePage() {
  const ctx = await pageCtx("catalog", "catalog.write");
  const o = await articleFormContext(ctx);
  return (
    <>
      <PageHeader title="Nouvel article" parent={{ label: "Articles", href: "/catalogue" }} />
      <ArticleForm a={{ active: true }} {...o} readOnly={false} />
    </>
  );
}

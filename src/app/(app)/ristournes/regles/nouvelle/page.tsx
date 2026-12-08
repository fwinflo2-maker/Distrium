import type { Metadata } from "next";
import { pageCtx } from "@/lib/auth";
import { PageHeader } from "@/components/ui/list";
import RuleForm from "../../RuleForm";
import { ruleOptions } from "../../data";

export const metadata: Metadata = { title: "Nouvelle règle" };

export default async function NewRulePage() {
  const ctx = await pageCtx("rebates", "rebates.manage");
  return (<><PageHeader title="Nouvelle règle" parent={{ label: "Règles", href: "/ristournes/regles" }} /><RuleForm o={await ruleOptions(ctx)} /></>);
}

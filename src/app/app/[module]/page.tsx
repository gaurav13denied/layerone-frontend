import { notFound } from "next/navigation";
import { MODULE_NAV } from "@/lib/api";
import { ModulePlaceholder } from "./placeholder";

export const instant = false;

export function generateStaticParams() {
  return MODULE_NAV.map((m) => ({ module: m.path }));
}

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const nav = MODULE_NAV.find((m) => m.path === module);
  if (!nav) notFound();
  return <ModulePlaceholder moduleKey={nav.key} label={nav.label} icon={nav.icon} />;
}

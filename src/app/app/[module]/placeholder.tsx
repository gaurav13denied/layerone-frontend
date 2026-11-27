"use client";

import Link from "next/link";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { useSession } from "@/lib/session";

/**
 * The fallback for a module path that has no screen of its own to show:
 * almost always because the module is switched off for this farm. Every
 * built module has its own folder next to this one, which wins over this route.
 */
export function ModulePlaceholder({ moduleKey, label, icon }: { moduleKey: string; label: string; icon: string }) {
  const { session } = useSession();
  const enabled = session.tenant!.modules.includes(moduleKey);
  return (
    <>
      <PageHeader title={label} sub={session.tenant!.name} />
      <main className="flex-1 grid place-items-center p-6">
        <div className="text-center max-w-sm flex flex-col items-center gap-4 rise">
          <span className="grid place-items-center w-16 h-16 rounded-2xl bg-pri/12 text-pri">
            <Icon name={icon} size={30} />
          </span>
          <h2 className="font-semibold text-2xl">
            {enabled ? `${label} has no screen here` : `${label} isn't on your plan`}
          </h2>
          <p className="text-mut">
            {enabled
              ? "This address does not open a screen. Go back to Home and pick the area from the menu."
              : "This module is switched off for your farm. Contact LayerOne support to add it."}
          </p>
          <Link href="/app" className="btn btn-ghost mt-2">Back to Home</Link>
        </div>
      </main>
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Icon, Logo } from "@/components/icons";
import { MODULE_NAV, ROLE_LABEL } from "@/lib/api";
import { SessionGate, useSession } from "@/lib/session";

/**
 * The sidebar, grouped by what the work is. Every module here has its own
 * screen; a farm only sees the ones switched on for it.
 */
const NAV_GROUPS: { label: string; keys: string[] }[] = [
  { label: "Sell", keys: ["orders", "crm", "whatsapp", "online_orders", "billing"] },
  { label: "Make", keys: ["plan", "printing", "calendar", "filament"] },
  { label: "Ship", keys: ["delivery"] },
  { label: "Insight", keys: ["reports"] },
];

function NavLink({ href, icon, label, active, onClick }: {
  href: string; icon: string; label: string; active: boolean; onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-2.5 px-2.5 h-[30px] rounded-md text-[13.5px] transition-colors ${
        active ? "bg-pri/10 text-pri font-semibold" : "text-mut font-medium hover:bg-s2 hover:text-fg"
      }`}
    >
      <Icon name={icon} size={16} />
      <span className="flex-1 truncate">{label}</span>
    </Link>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { session, logout, openAccount } = useSession();
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const tenant = session.tenant!;
  const modules = MODULE_NAV.filter((m) => tenant.modules.includes(m.key));
  const groups = NAV_GROUPS
    .map((g) => ({ label: g.label, items: g.keys.flatMap((k) => modules.filter((m) => m.key === k)) }))
    .filter((g) => g.items.length > 0);
  // a module added later that no group names still gets a link
  const grouped = new Set(NAV_GROUPS.flatMap((g) => g.keys));
  const other = modules.filter((m) => !grouped.has(m.key));
  if (other.length) groups.push({ label: "More", items: other });
  const isAdmin = session.user.role === "tenant_admin";
  const [trialDays] = useState(() => {
    const { status, trialEndsAt } = tenant.subscription;
    return status === "trialing" && trialEndsAt
      ? Math.max(0, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 864e5))
      : null;
  });
  const close = () => setDrawer(false);
  const link = (m: (typeof modules)[number]) => (
    <NavLink key={m.key} onClick={close} href={`/app/${m.path}`} icon={m.icon} label={m.label} active={path === `/app/${m.path}` || path.startsWith(`/app/${m.path}/`)} />
  );
  const heading = (label: string) => <div className="lbl px-2.5 pt-3 pb-1">{label}</div>;

  const sidebar = (
    <>
      <div className="px-2.5 h-[52px] flex items-center flex-none"><Logo size={24} /></div>
      <div className="px-2.5 pb-3 mb-1 border-b border-line">
        <div className="text-[13.5px] font-semibold truncate">{tenant.name}</div>
        <div className="text-xs text-mut first-letter:uppercase">
          {trialDays !== null ? `Free trial · ${trialDays} days left` : `${tenant.subscription.plan} plan`}
        </div>
      </div>
      <nav className="flex flex-col gap-px pb-3" aria-label="Main">
        <NavLink onClick={close} href="/app" icon="home" label="Home" active={path === "/app"} />
        {groups.map((g) => (
          <div key={g.label} role="group" aria-label={g.label} className="flex flex-col gap-px">
            {heading(g.label)}
            {g.items.map(link)}
          </div>
        ))}
        {(isAdmin || session.user.role === "manager") && (
          <div role="group" aria-label="Manage" className="flex flex-col gap-px">
            {heading("Manage")}
            {isAdmin && <NavLink onClick={close} href="/app/team" icon="shield" label="Team & roles" active={path === "/app/team"} />}
            {(isAdmin || (tenant.modules.includes("calendar") && tenant.modules.includes("printing"))) && <NavLink onClick={close} href="/app/settings" icon="gear" label="Settings" active={path === "/app/settings"} />}
            {isAdmin && <NavLink onClick={close} href="/app/activity" icon="clock" label="Activity log" active={path === "/app/activity"} />}
            <NavLink onClick={close} href="/app/import" icon="inbox" label="Import" active={path === "/app/import"} />
          </div>
        )}
      </nav>
      <div className="mt-auto pt-3 border-t border-line flex items-center gap-1.5 px-1 flex-none">
        <span className="grid place-items-center w-7 h-7 rounded-full bg-pri/10 font-semibold text-[11px] text-pri flex-none">
          {session.user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium truncate">{session.user.name}</div>
          <div className="text-[11.5px] text-mut truncate">{ROLE_LABEL[session.user.role]}</div>
        </div>
        <button onClick={() => { close(); openAccount(); }} aria-label="Change password" title="Change password" className="grid place-items-center w-7 h-7 flex-none rounded-md text-mut hover:bg-s2 hover:text-fg">
          <Icon name="shield" size={15} />
        </button>
        <button onClick={logout} aria-label="Log out" title="Log out" className="grid place-items-center w-7 h-7 rounded-md text-mut hover:bg-s2 hover:text-fg">
          <Icon name="logout" size={15} />
        </button>
      </div>
    </>
  );

  return (
    <div className="flex-1 flex bg-bg min-h-screen">
      <aside className="hidden md:flex w-[216px] flex-none flex-col border-r border-line bg-s1 px-2 pb-3 sticky top-0 h-screen overflow-y-auto">
        {sidebar}
      </aside>

      {drawer && (
        <div className="md:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40 fade" onClick={close} />
          <aside className="absolute inset-y-0 left-0 w-[260px] flex flex-col bg-s1 border-r border-line px-2 pb-3 overflow-y-auto">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* phones only: a top bar that opens the same menu */}
        <div className="md:hidden flex items-center gap-2 h-11 px-3 border-b border-line bg-s1">
          <button onClick={() => setDrawer(true)} aria-label="Open menu" className="grid place-items-center w-8 h-8 rounded-md text-mut hover:bg-s2">
            <Icon name="menu" size={18} />
          </button>
          <Logo size={22} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SessionGate area="tenant">
      <Shell>{children}</Shell>
    </SessionGate>
  );
}

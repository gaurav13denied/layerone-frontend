import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, Logo } from "./icons";
import { ThemeToggle } from "./theme-toggle";

const POINTS = [
  "A weekly plan for every printer",
  "Plates counted from live printer data",
  "Bills sent on WhatsApp with one tap",
];

/** Two-column frame shared by the login and sign-up pages. */
export function AuthShell({ title, subtitle, children, footer }: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex-1 grid lg:grid-cols-[1fr_1.05fr] bg-bg">
      <div className="flex flex-col px-6 sm:px-12 py-8">
        <div className="flex items-center justify-between"><Link href="/" aria-label="LayerOne home"><Logo /></Link><ThemeToggle /></div>
        <div className="flex-1 flex items-center">
          <div className="w-full max-w-[400px] mx-auto py-10 rise">
            <h1 className="text-[34px] leading-tight font-bold tracking-tight">{title}</h1>
            <p className="text-mut mt-2">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <p className="text-sm text-mut mt-6 text-center">{footer}</p>
          </div>
        </div>
      </div>
      <aside className="hidden lg:flex relative overflow-hidden border-l border-line bg-page p-14 flex-col justify-end">
        <div className="absolute inset-0 glow" />
        <div className="absolute inset-0 grid-lines" />
        <div className="relative max-w-md">
          <p className="text-4xl font-bold tracking-tight leading-[1.1] text-balance">
            From WhatsApp order to paid bill, on one screen.
          </p>
          <ul className="mt-8 flex flex-col gap-3 text-mut">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3">
                <span className="grid place-items-center w-6 h-6 rounded-full bg-pri/15 text-pri">
                  <Icon name="check" size={14} strokeWidth={2.6} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

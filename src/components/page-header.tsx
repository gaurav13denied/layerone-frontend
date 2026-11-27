import type { ReactNode } from "react";
import { ThemeToggle } from "./theme-toggle";

/** Sticky title bar at the top of every signed-in page. */
export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 px-4 sm:px-6 h-[52px] border-b border-line bg-s1">
      <div className="min-w-0 flex-1 flex items-baseline gap-2.5">
        <h1 className="text-[15px] font-semibold tracking-tight truncate">{title}</h1>
        {sub && <div className="text-[12.5px] text-mut truncate hidden sm:block">{sub}</div>}
      </div>
      {children}
      <ThemeToggle />
    </header>
  );
}

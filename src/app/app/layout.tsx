import { AppShell } from "@/components/app-shell";

// Signed-in pages render only in the browser after the session loads,
// so there is nothing to prerender for instant navigation.
export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

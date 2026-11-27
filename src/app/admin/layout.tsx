import { SessionGate } from "@/lib/session";

// Rendered only in the browser after the session loads.
export const instant = false;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <SessionGate area="admin">{children}</SessionGate>;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const TOKEN_KEY = "layerone.token";

export const token = {
  get: () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const t = token.get();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(t ? { Authorization: `Bearer ${t}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new ApiError(msg || "Something went wrong", res.status);
  }
  return data as T;
}

/* ---------- shared types ---------- */
export type Role = "super_admin" | "tenant_admin" | "manager" | "operator" | "packer" | "accountant";

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super admin",
  tenant_admin: "Owner / Admin",
  manager: "Manager",
  operator: "Operator",
  packer: "Packer",
  accountant: "Accountant",
};

export interface Session {
  user: { id: string; name: string; email: string; role: Role };
  tenant: {
    id: string;
    name: string;
    slug: string;
    modules: string[];
    subscription: { plan: string; status: string; trialEndsAt?: string };
  } | null;
}

export type Level = "urgent" | "attention" | "info";

/** Module key -> nav label, icon and URL segment under /app. */
export const MODULE_NAV: { key: string; label: string; icon: string; path: string }[] = [
  { key: "orders", label: "Orders", icon: "orders", path: "orders" },
  { key: "crm", label: "Clients & CRM", icon: "users", path: "crm" },
  { key: "whatsapp", label: "WhatsApp drafts", icon: "chat", path: "whatsapp" },
  { key: "online_orders", label: "Online orders", icon: "bag", path: "online-orders" },
  { key: "plan", label: "Weekly plan", icon: "plan", path: "plan" },
  { key: "printing", label: "Printing", icon: "printer", path: "printing" },
  { key: "calendar", label: "Printer calendar", icon: "cal", path: "calendar" },
  { key: "filament", label: "Filament", icon: "spool", path: "filament" },
  { key: "delivery", label: "Stock & delivery", icon: "truck", path: "delivery" },
  { key: "billing", label: "Billing", icon: "bill", path: "billing" },
  { key: "reports", label: "Reports", icon: "chart", path: "reports" },
];

export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

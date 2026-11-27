/**
 * The browser calls the website's own /api path, which next.config.ts forwards
 * to the backend. That keeps the session cookie first-party. (NEXT_PUBLIC_API_URL
 * stays the backend's full address, for things used outside the browser.)
 */
const API_URL = "/api";

/** Older versions kept the session token here, where any script could read it. */
if (typeof window !== "undefined") {
  try {
    localStorage.removeItem("layerone.token");
  } catch {
    /* storage blocked: there is nothing to remove */
  }
}

/**
 * @deprecated The session is an httpOnly cookie that scripts cannot read, so
 * there is no token here any more: use api(), apiFetch() or downloadFile().
 * Kept only so older imports still compile.
 */
export const token: { get: () => string | null; set: (t: string) => void; clear: () => void } = {
  get: () => null,
  set: () => {},
  clear: () => {},
};

/** Sent with every call: the server requires it before trusting the cookie (CSRF protection). */
const APP_HEADERS = { "X-Requested-With": "layerone" };

const OFFLINE = "Can't reach the server. Check your connection and try again.";
const WAKING = "The server is waking up. This can take about a minute, please try again.";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

function failure(res: Response, data: { message?: string | string[] } | null) {
  const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
  // a 5xx without our JSON comes from the proxy or the host while the server starts
  return new ApiError(msg || (res.status >= 500 ? WAKING : "Something went wrong"), res.status);
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        ...APP_HEADERS,
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw failure(res, data);
  // the host's "starting up" page arrives as a successful HTML answer
  if (data === null && res.headers.get("content-type")?.includes("text/html")) throw new ApiError(WAKING, 503);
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
  user: { id: string; name: string; email: string; role: Role; emailVerified?: boolean };
  /** Whether the server can send email. */
  emailAvailable?: boolean;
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

/**
 * Authenticated request that returns the raw Response: for file uploads
 * (pass a FormData as `body`; do not set Content-Type) and file downloads.
 * Throws ApiError with the server's message when the response is not OK.
 */
export async function apiFetch(path: string, init: { method?: string; body?: FormData } = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: APP_HEADERS,
      body: init.body,
    });
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
  if (!res.ok) throw failure(res, await res.json().catch(() => null));
  return res;
}

/** Fetches a file with the session and saves it under `filename`. */
export async function downloadFile(path: string, filename: string) {
  const blob = await (await apiFetch(path)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

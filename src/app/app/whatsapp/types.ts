/* Shapes returned by /api/whatsapp/*. */

export type Source = "message" | "default" | "edited";
export type LineAction = "include" | "leave_out" | "new_item";

export interface Overview {
  today: string;
  tag: string;
  dueDateDefaultDays: number;
  rejectReasons: string[];
  kpis: { pending: number; linesNeedingDecision: number; approvedThisWeek: number; rejected: number };
  connection: { mode: "paste"; connected: boolean; receivingNumber: string | null; webhookConfigured: boolean };
}

export interface OrderRef { id: string; ref: string }

export interface Row {
  id: string;
  status: "pending" | "approved" | "rejected";
  command: "order" | "add";
  route: "reply" | "own_list" | "forward";
  via: "paste" | "webhook" | "app";
  clientId: string | null;
  client: string;
  clientNameRaw: string;
  ref: string;
  type: "small" | "bulk";
  orderDate: string;
  dueDate: string;
  lineCount: number;
  pieces: number;
  needDecision: number;
  unknownItems: number;
  duplicates: number;
  excerpt: string;
  receivedAt: string;
  createdBy: string;
  order: OrderRef | null;
  targetOrder: OrderRef | null;
  approvedAt: string | null;
  approvedBy: string;
  rejectReason: string;
  rejectNote: string;
  rejectedAt: string | null;
  rejectedBy: string;
}

export interface DraftLine {
  id: string;
  raw: string;
  raws: string[];
  name: string;
  itemId: string | null;
  item: string;
  variants: string[];
  variant: string;
  qty: number;
  packOf: number;
  pieces: number;
  note: string;
  sure: boolean;
  reason: string;
  matchedBy: string;
  /** Empty when the line is ready; otherwise what a person must decide. */
  needs: string;
  suggestions: { itemId: string; name: string }[];
  action: LineAction;
  newItemName: string;
  newItemVariants: string[];
}

export interface Confirmation {
  messageId: string;
  text: string;
  status: "prepared" | "marked_sent";
  sentAt: string | null;
  sentBy: string;
  contactName: string;
  phone: string;
  whatsappOptIn: boolean;
  waLink: string | null;
  reason: string;
}

export interface DuplicateWarning { type: "recent" | "open_order"; orderId: string; ref: string; items: string[]; message: string }

export interface Detail extends Row {
  clientSource: string;
  refSource: Source;
  typeSource: Source;
  dueSource: Source;
  notes: string[];
  message: { id: string; direction: "in" | "out"; chatType: string; via: string; body: string; status: string; receivedAt: string } | null;
  quotedBody: string;
  lines: DraftLine[];
  duplicateWarnings: DuplicateWarning[];
  blockers: string[];
  leftOut: string[];
  confirmation: Confirmation | null;
}

export interface LinePatch {
  id?: string;
  itemId?: string | null;
  variant?: string;
  qty?: number;
  packOf?: number;
  note?: string;
  action?: LineAction;
  newItemName?: string;
  newItemVariants?: string[];
}
export interface DraftPatch { clientId?: string; ref?: string; type?: string; dueDate?: string; lines?: LinePatch[]; removeLineIds?: string[] }

export interface PreviewLine {
  raw: string; name: string; itemId: string | null; item: string; variant: string;
  qty: number; packOf: number; pieces: number; note: string; sure: boolean; reason: string; reasonText: string;
}
export type Preview =
  | { outcome: "no_tag" | "nothing_to_read" | "no_client" | "no_open_order"; message: string }
  | { outcome: "status"; message: string; share: { text: string; contactName: string; phone: string; whatsappOptIn: boolean; waLink: string | null; ref: string } }
  | {
      outcome: "preview";
      already: { draftId: string; status: string; message: string } | null;
      command: "order" | "add";
      client: { id: string; name: string } | null;
      clientSource: string;
      clientNameRaw: string;
      targetOrder: OrderRef | null;
      ref: string; refSource: Source;
      type: string; typeSource: Source;
      orderDate: string;
      dueDate: string; dueSource: Source;
      notes: string[];
      lines: PreviewLine[];
    };
export type IntakeResult =
  | { outcome: "draft"; message: string; draftId: string }
  | { outcome: "already"; message: string; draftId: string; status: string; orderId: string | null }
  | Exclude<Preview, { outcome: "preview" }>;

export const REJECT_LABEL: Record<string, string> = {
  duplicate: "Duplicate",
  wrong_client: "Wrong client",
  not_an_order: "Not an order",
  test: "A test",
};
export const ROUTE_LABEL: Record<string, string> = {
  reply: "Reply to the client's list",
  own_list: "Clean list",
  forward: "Forwarded with the client's name",
};
export const SOURCE_LABEL: Record<string, string> = {
  message: "from the message",
  default: "default",
  edited: "edited",
  picked: "picked by you",
  chat: "the chat's contact",
};

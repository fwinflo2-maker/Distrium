// Données échangées entre l'application livreur et le dépôt.
export interface DriverStop {
  id: string; position: number; status: string; version: string;
  customer: { name: string; phone: string; district: string | null; latitude: number | null; longitude: number | null; creditLimit: number };
  lines: { articleId: string; name: string; quantity: number }[];
  empties: { packagingId: string; name: string; expected: number }[];
  total: number; collected: number; reason: string | null;
}
export interface DriverData {
  driver: string; company: string; currency: string; date: string;
  tour: { id: string; number: string; status: string; vehicle: string; stops: DriverStop[] } | null;
  customerTypes: { id: string; name: string }[];
  fetchedAt: string;
}
export interface PendingDelivery {
  kind: "delivery"; stopId: string; clientRef: string; version: string; delivered: { articleId: string; qty: number }[]; empties: { packagingId: string; qty: number }[];
  absent: boolean; reason: string | null; collected: number; payMode: string | null; payRef: string | null; signature: string | null; at: string;
}
export interface PendingCustomer { kind: "customer"; clientRef: string; name: string; phone: string; district: string | null; customerTypeId: string; latitude: number | null; longitude: number | null }
export type Pending = PendingDelivery | PendingCustomer;
export interface SyncResult { clientRef: string; ok: boolean; message?: string }

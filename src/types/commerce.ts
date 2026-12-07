import type { Artwork, ArtworkNote } from "@/types/artwork";

export type OrderStatus = "pending" | "paid" | "shipped" | "cancelled";

export interface Client {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  shipping_address: string;
  created_at: string;
}

export interface ClientInput {
  full_name: string;
  email: string;
  phone: string;
  shipping_address: string;
}

export interface OrderClientSummary {
  id: string;
  full_name: string;
  email: string;
  phone: string;
}

export interface Order {
  id: string;
  client_id: string;
  artwork_mongo_id: string;
  artwork_title_snapshot: string;
  total_amount: number;
  status: OrderStatus;
  notes: string;
  created_at: string;
  client?: OrderClientSummary | null;
}

export interface OrderInput {
  client_id: string;
  artwork_mongo_id: string;
  artwork_title_snapshot: string;
  total_amount: number;
  status?: OrderStatus;
  notes?: string;
}

export interface IntegratedOrderItem {
  order: Order;
  artwork: Artwork | null;
  notes: ArtworkNote[];
}

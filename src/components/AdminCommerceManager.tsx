"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { Artwork } from "@/types/artwork";
import { formatMXN } from "@/lib/currency";
import type { Client, Order, OrderStatus } from "@/types/commerce";

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Pendiente",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  paid: {
    label: "Pagado",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  shipped: {
    label: "Enviado",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
  cancelled: {
    label: "Cancelado",
    badgeClass: "border-stone-200 bg-stone-100 text-stone-600",
  },
};

interface AdminCommerceManagerProps {
  refreshTrigger?: number;
  onDataChanged?: () => void;
}

export function AdminCommerceManager({
  refreshTrigger = 0,
  onDataChanged,
}: AdminCommerceManagerProps = {}) {
  const [activeTab, setActiveTab] = useState<"orders" | "clients">("orders");
  const [clients, setClients] = useState<Client[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Filtros
  const [clientSearch, setClientSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    "all" | OrderStatus
  >("all");
  const [orderClientFilter, setOrderClientFilter] = useState<string>("all");

  // Modal Cliente
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [savingClient, setSavingClient] = useState(false);
  const [clientModalError, setClientModalError] = useState<string | null>(null);

  // Modal Pedido
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [orderClientId, setOrderClientId] = useState("");
  const [orderArtworkId, setOrderArtworkId] = useState("");
  const [orderTitleSnapshot, setOrderTitleSnapshot] = useState("");
  const [orderTotalAmount, setOrderTotalAmount] = useState("");
  const [orderStatus, setOrderStatus] = useState<OrderStatus>("pending");
  const [orderNotes, setOrderNotes] = useState("");
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderModalError, setOrderModalError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyClientId, setBusyClientId] = useState<string | null>(null);

  const fetchAllCommerceData = useCallback(async () => {
    const clientParams = new URLSearchParams();
    if (clientSearch.trim()) clientParams.set("q", clientSearch.trim());

    const orderParams = new URLSearchParams();
    if (orderStatusFilter !== "all") {
      orderParams.set("status", orderStatusFilter);
    }
    if (orderClientFilter !== "all") {
      orderParams.set("clientId", orderClientFilter);
    }

    const [clientsRes, ordersRes, artworksRes] = await Promise.all([
      fetch(`/api/clients?${clientParams.toString()}`, { cache: "no-store" }),
      fetch(`/api/orders?${orderParams.toString()}`, { cache: "no-store" }),
      fetch("/api/artworks", { cache: "no-store" }),
    ]);

    const [clientsData, ordersData, artworksData] = await Promise.all([
      clientsRes.json(),
      ordersRes.json(),
      artworksRes.json(),
    ]);

    if (!clientsRes.ok) {
      throw new Error(clientsData?.error || "Error al consultar clientes.");
    }
    if (!ordersRes.ok) {
      throw new Error(ordersData?.error || "Error al consultar pedidos.");
    }

    return {
      clients: (clientsData.clients ?? []) as Client[],
      orders: (ordersData.orders ?? []) as Order[],
      artworks: (artworksData?.artworks ?? []) as Artwork[],
    };
  }, [clientSearch, orderClientFilter, orderStatusFilter]);

  const reloadData = useCallback(async () => {
    const result = await fetchAllCommerceData();
    setClients(result.clients);
    setOrders(result.orders);
    setArtworks(result.artworks);
  }, [fetchAllCommerceData]);

  useEffect(() => {
    let active = true;
    fetchAllCommerceData()
      .then((result) => {
        if (!active) return;
        setClients(result.clients);
        setOrders(result.orders);
        setArtworks(result.artworks);
        setFeedback(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFeedback({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "No se pudo conectar con las tablas de Supabase.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAllCommerceData, refreshTrigger]);

  const handleManualRefresh = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      await reloadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al actualizar.",
      });
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================================
  // Acciones CRUD de Clientes
  // ==========================================================================

  const openCreateClient = () => {
    setEditingClient(null);
    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setClientAddress("");
    setClientModalError(null);
    setFeedback(null);
    setClientModalOpen(true);
  };

  const openEditClient = (client: Client) => {
    setEditingClient(client);
    setClientName(client.full_name);
    setClientEmail(client.email);
    setClientPhone(client.phone);
    setClientAddress(client.shipping_address);
    setClientModalError(null);
    setFeedback(null);
    setClientModalOpen(true);
  };

  const handleSaveClient = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingClient(true);
    setClientModalError(null);
    setFeedback(null);

    try {
      const isEdit = Boolean(editingClient);
      const url = isEdit
        ? `/api/clients/${editingClient!.id}`
        : "/api/clients";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: clientName,
          email: clientEmail,
          phone: clientPhone,
          shipping_address: clientAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo guardar el cliente.");
      }

      setClientModalOpen(false);
      setFeedback({
        type: "success",
        text: isEdit
          ? "Cliente actualizado en Supabase."
          : "Cliente registrado en Supabase.",
      });
      await reloadData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Error al guardar el cliente.";
      setClientModalError(msg);
      setFeedback({ type: "error", text: msg });
    } finally {
      setSavingClient(false);
    }
  };

  const handleDeleteClient = async (client: Client) => {
    if (
      !window.confirm(
        `¿Eliminar al cliente "${client.full_name}"? También se eliminarán sus pedidos asociados (ON DELETE CASCADE).`
      )
    ) {
      return;
    }

    setFeedback(null);
    setBusyClientId(client.id);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo eliminar el cliente.");
      }

      setFeedback({
        type: "success",
        text: "Cliente y pedidos asociados eliminados de Supabase.",
      });
      await reloadData();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Error al eliminar el cliente.",
      });
    } finally {
      setBusyClientId(null);
    }
  };

  // ==========================================================================
  // Acciones CRUD de Pedidos
  // ==========================================================================

  const openCreateOrder = () => {
    const firstClient = clients[0]?.id ?? "";
    const firstArtwork = artworks[0];
    setEditingOrder(null);
    setOrderClientId(firstClient);
    setOrderArtworkId(firstArtwork?.id ?? "");
    setOrderTitleSnapshot(firstArtwork?.title ?? "");
    setOrderTotalAmount(firstArtwork ? String(firstArtwork.price) : "0");
    setOrderStatus("pending");
    setOrderNotes("");
    setOrderModalError(null);
    setFeedback(null);
    setOrderModalOpen(true);
  };

  const openEditOrder = (order: Order) => {
    setEditingOrder(order);
    setOrderClientId(order.client_id);
    setOrderArtworkId(order.artwork_mongo_id);
    setOrderTitleSnapshot(order.artwork_title_snapshot);
    setOrderTotalAmount(String(order.total_amount));
    setOrderStatus(order.status);
    setOrderNotes(order.notes);
    setOrderModalError(null);
    setFeedback(null);
    setOrderModalOpen(true);
  };

  const handleArtworkSelection = (selectedId: string) => {
    setOrderArtworkId(selectedId);
    const matched = artworks.find((a) => a.id === selectedId);
    if (matched) {
      setOrderTitleSnapshot(matched.title);
      setOrderTotalAmount(String(matched.price));
    }
  };

  const handleSaveOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingOrder(true);
    setOrderModalError(null);
    setFeedback(null);

    try {
      const isEdit = Boolean(editingOrder);
      const url = isEdit ? `/api/orders/${editingOrder!.id}` : "/api/orders";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: orderClientId,
          artwork_mongo_id: orderArtworkId,
          artwork_title_snapshot: orderTitleSnapshot,
          total_amount: Number(orderTotalAmount),
          status: orderStatus,
          notes: orderNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo guardar el pedido.");
      }

      setOrderModalOpen(false);
      setFeedback({
        type: data?.syncWarning ? "error" : "success",
        text: data?.syncWarning
          ? data.syncWarning
          : isEdit
          ? "Pedido actualizado en Supabase y sincronizado con MongoDB Atlas."
          : "Pedido creado en Supabase y obra marcada como no disponible en MongoDB Atlas.",
      });
      await reloadData();
      onDataChanged?.();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Error al guardar el pedido.";
      setOrderModalError(msg);
      setFeedback({ type: "error", text: msg });
    } finally {
      setSavingOrder(false);
    }
  };

  const handleQuickStatusChange = async (
    orderId: string,
    newStatus: OrderStatus
  ) => {
    setFeedback(null);
    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo cambiar el estado.");
      }

      setOrders((prev) =>
        prev.map((item) => (item.id === orderId ? data.order : item))
      );
      setFeedback({
        type: data?.syncWarning ? "error" : "success",
        text: data?.syncWarning
          ? data.syncWarning
          : `Estado del pedido actualizado a "${ORDER_STATUS_META[newStatus].label}" y sincronizado con MongoDB Atlas.`,
      });
      onDataChanged?.();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Error al actualizar estado.",
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: Order) => {
    if (
      !window.confirm(
        `¿Eliminar el pedido de "${order.artwork_title_snapshot}"?`
      )
    ) {
      return;
    }

    setFeedback(null);
    setBusyOrderId(order.id);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo eliminar el pedido.");
      }

      setFeedback({
        type: data?.syncWarning ? "error" : "success",
        text: data?.syncWarning
          ? data.syncWarning
          : "Pedido eliminado de Supabase y disponibilidad restaurada en MongoDB Atlas.",
      });
      await reloadData();
      onDataChanged?.();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Error al eliminar el pedido.",
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 border-b border-[#F0ECE4] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#8C5828]">
            Supabase PostgreSQL · clients & orders
          </span>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#171614]">
            Gestión Relacional de Clientes y Pedidos
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Administra compradores y órdenes vinculadas a obras de MongoDB Atlas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DED8CD] bg-white px-4 py-2 text-xs font-medium text-[#171614] hover:border-[#8C5828]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={openCreateClient}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#171614] bg-white px-4 py-2 text-xs font-medium text-[#171614] hover:bg-[#171614] hover:text-white"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Nuevo cliente</span>
          </button>
          <button
            type="button"
            onClick={openCreateOrder}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F5] transition-colors hover:bg-[#8C5828]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nuevo pedido</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-full border border-[#E5E0D8] bg-[#FAF8F5] p-1">
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "orders"
                ? "bg-[#171614] text-white"
                : "text-[#57534E] hover:text-[#171614]"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            <span>Pedidos ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("clients")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "clients"
                ? "bg-[#171614] text-white"
                : "text-[#57534E] hover:text-[#171614]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Clientes ({clients.length})</span>
          </button>
        </div>

        {activeTab === "orders" ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="filter-order-status"
              name="orderStatusFilter"
              aria-label="Filtrar pedidos por estado"
              value={orderStatusFilter}
              onChange={(e) =>
                setOrderStatusFilter(e.target.value as "all" | OrderStatus)
              }
              className="h-9 rounded-full border border-[#DED8CD] bg-[#FAF8F5] px-3.5 text-xs font-medium text-[#171614] focus:border-[#8C5828] focus:outline-none"
            >
              <option value="all">Todos los estados</option>
              <option value="pending">Pendiente</option>
              <option value="paid">Pagado</option>
              <option value="shipped">Enviado</option>
              <option value="cancelled">Cancelado</option>
            </select>

            <select
              id="filter-order-client"
              name="orderClientFilter"
              aria-label="Filtrar pedidos por cliente"
              value={orderClientFilter}
              onChange={(e) => setOrderClientFilter(e.target.value)}
              className="h-9 rounded-full border border-[#DED8CD] bg-[#FAF8F5] px-3.5 text-xs font-medium text-[#171614] focus:border-[#8C5828] focus:outline-none"
            >
              <option value="all">Todos los clientes</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="relative w-full sm:w-auto sm:min-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]" />
            <input
              id="search-clients"
              name="clientSearch"
              aria-label="Buscar cliente por nombre o correo"
              type="search"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Buscar cliente por nombre o correo..."
              className="h-9 w-full rounded-full border border-[#DED8CD] bg-[#FAF8F5] pr-4 pl-8 text-xs text-[#171614] focus:border-[#8C5828] focus:bg-white focus:outline-none"
            />
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Contenido de la pestaña */}
      <div className="mt-6 overflow-x-auto">
        {loading ? (
          <div className="h-36 animate-pulse rounded-xl bg-[#FAF8F5]" />
        ) : activeTab === "orders" ? (
          orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F5] p-8 text-center text-sm text-[#6E6A63]">
              No hay pedidos registrados con los filtros actuales.
            </div>
          ) : (
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E0D8] text-[#78716C]">
                  <th className="pb-3 font-medium">Obra (Snapshot)</th>
                  <th className="pb-3 font-medium">Cliente</th>
                  <th className="pb-3 font-medium">Total</th>
                  <th className="pb-3 font-medium">Estado</th>
                  <th className="pb-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EEE7]">
                {orders.map((order) => (
                  <tr key={order.id} className="align-middle">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#171614]">
                        {order.artwork_title_snapshot}
                      </p>
                      <p className="font-mono text-[10px] text-[#78716C]">
                        Mongo ID: {order.artwork_mongo_id}
                      </p>
                      {order.notes && (
                        <p className="mt-0.5 text-[11px] text-[#57534E]">
                          {order.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#171614]">
                        {order.client?.full_name ?? "Cliente"}
                      </p>
                      <p className="text-[#6E6A63]">
                        {order.client?.email ?? order.client_id}
                      </p>
                    </td>
                    <td className="py-3 pr-4 font-mono font-semibold text-[#171614]">
                      {formatMXN(Number(order.total_amount))}
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        value={order.status}
                        disabled={busyOrderId === order.id}
                        onChange={(e) =>
                          void handleQuickStatusChange(
                            order.id,
                            e.target.value as OrderStatus
                          )
                        }
                        aria-label={`Estado del pedido ${order.artwork_title_snapshot}`}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium focus:outline-none disabled:opacity-50 ${
                          ORDER_STATUS_META[order.status].badgeClass
                        }`}
                      >
                        <option value="pending">Pendiente</option>
                        <option value="paid">Pagado</option>
                        <option value="shipped">Enviado</option>
                        <option value="cancelled">Cancelado</option>
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditOrder(order)}
                          className="rounded-full border border-[#E5E0D8] p-1.5 text-[#57534E] hover:border-[#171614] hover:text-[#171614]"
                          aria-label="Editar pedido"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyOrderId === order.id}
                          onClick={() => void handleDeleteOrder(order)}
                          className="rounded-full border border-[#E5E0D8] p-1.5 text-[#57534E] hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                          aria-label="Eliminar pedido"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : clients.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F5] p-8 text-center text-sm text-[#6E6A63]">
            No hay clientes registrados aún. Crea el primer cliente desde el
            botón <strong>Nuevo cliente</strong>.
          </div>
        ) : (
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E0D8] text-[#78716C]">
                <th className="pb-3 font-medium">Nombre Completo</th>
                <th className="pb-3 font-medium">Correo y Teléfono</th>
                <th className="pb-3 font-medium">Dirección de Envío</th>
                <th className="pb-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EEE7]">
              {clients.map((client) => (
                <tr key={client.id} className="align-middle">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[#171614]">
                      {client.full_name}
                    </p>
                    <p className="font-mono text-[10px] text-[#78716C]">
                      {client.id}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="text-[#171614]">{client.email}</p>
                    <p className="text-[#6E6A63]">
                      {client.phone || "Sin teléfono"}
                    </p>
                  </td>
                  <td className="py-3 pr-4 text-[#44403C]">
                    {client.shipping_address || "Sin dirección"}
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditClient(client)}
                        className="rounded-full border border-[#E5E0D8] p-1.5 text-[#57534E] hover:border-[#171614] hover:text-[#171614]"
                        aria-label={`Editar ${client.full_name}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busyClientId === client.id}
                        onClick={() => void handleDeleteClient(client)}
                        className="rounded-full border border-[#E5E0D8] p-1.5 text-[#57534E] hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                        aria-label={`Eliminar ${client.full_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal Cliente */}
      {clientModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] pb-4">
              <h3 className="font-display text-2xl font-semibold text-[#171614]">
                {editingClient ? "Editar Cliente" : "Nuevo Cliente"}
              </h3>
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                className="rounded-full border border-[#E5E0D8] bg-white p-2 text-[#57534E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="mt-5 space-y-4">
              {clientModalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                  {clientModalError}
                </div>
              )}
              <div>
                <label
                  htmlFor="client-full-name"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Nombre completo *
                </label>
                <input
                  id="client-full-name"
                  name="full_name"
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="client-email"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Correo electrónico *
                </label>
                <input
                  id="client-email"
                  name="email"
                  type="email"
                  required
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="client-phone"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Teléfono
                </label>
                <input
                  id="client-phone"
                  name="phone"
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="client-shipping-address"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Dirección de envío
                </label>
                <textarea
                  id="client-shipping-address"
                  name="shipping_address"
                  rows={2}
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClientModalOpen(false)}
                  className="rounded-full border border-[#DED8CD] bg-white px-4 py-2 text-xs font-medium text-[#57534E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingClient}
                  className="rounded-full bg-[#171614] px-5 py-2 text-xs font-medium text-white hover:bg-[#8C5828] disabled:opacity-50"
                >
                  {savingClient
                    ? "Guardando..."
                    : editingClient
                    ? "Actualizar cliente"
                    : "Registrar cliente"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pedido */}
      {orderModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] pb-4">
              <h3 className="font-display text-2xl font-semibold text-[#171614]">
                {editingOrder ? "Editar Pedido" : "Nuevo Pedido"}
              </h3>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="rounded-full border border-[#E5E0D8] bg-white p-2 text-[#57534E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOrder} className="mt-5 space-y-4">
              {orderModalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
                  {orderModalError}
                </div>
              )}
              <div>
                <label
                  htmlFor="order-client-id"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Cliente (Supabase) *
                </label>
                <select
                  id="order-client-id"
                  name="client_id"
                  required
                  value={orderClientId}
                  onChange={(e) => setOrderClientId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                >
                  <option value="" disabled>
                    Selecciona un cliente...
                  </option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="order-artwork-id"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Pintura (MongoDB Atlas) *
                </label>
                <select
                  id="order-artwork-id"
                  name="artwork_mongo_id"
                  required
                  value={orderArtworkId}
                  onChange={(e) => handleArtworkSelection(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                >
                  <option value="" disabled>
                    Selecciona una pintura...
                  </option>
                  {artworks.map((art) => (
                    <option key={art.id} value={art.id}>
                      {art.title} — {art.artist} (
                      {formatMXN(art.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="order-title-snapshot"
                    className="block text-xs font-medium text-[#44403C]"
                  >
                    Título snapshot *
                  </label>
                  <input
                    id="order-title-snapshot"
                    name="artwork_title_snapshot"
                    type="text"
                    required
                    value={orderTitleSnapshot}
                    onChange={(e) => setOrderTitleSnapshot(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="order-total-amount"
                    className="block text-xs font-medium text-[#44403C]"
                  >
                    Monto total MXN *
                  </label>
                  <input
                    id="order-total-amount"
                    name="total_amount"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="ej. 15000.00"
                    value={orderTotalAmount}
                    onChange={(e) => setOrderTotalAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm font-mono focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="order-status"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Estado *
                </label>
                <select
                  id="order-status"
                  name="status"
                  value={orderStatus}
                  onChange={(e) =>
                    setOrderStatus(e.target.value as OrderStatus)
                  }
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                >
                  <option value="pending">Pendiente (pending)</option>
                  <option value="paid">Pagado (paid)</option>
                  <option value="shipped">Enviado (shipped)</option>
                  <option value="cancelled">Cancelado (cancelled)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="order-notes"
                  className="block text-xs font-medium text-[#44403C]"
                >
                  Notas del pedido
                </label>
                <textarea
                  id="order-notes"
                  name="notes"
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOrderModalOpen(false)}
                  className="rounded-full border border-[#DED8CD] bg-white px-4 py-2 text-xs font-medium text-[#57534E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingOrder || clients.length === 0}
                  className="rounded-full bg-[#171614] px-5 py-2 text-xs font-medium text-white hover:bg-[#8C5828] disabled:opacity-50"
                >
                  {savingOrder
                    ? "Guardando..."
                    : editingOrder
                    ? "Actualizar pedido"
                    : "Crear pedido"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

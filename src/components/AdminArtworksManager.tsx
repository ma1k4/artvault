"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  ImagePlus,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ArtworkVisual } from "@/components/ArtworkVisual";
import { formatMXN } from "@/lib/currency";
import type {
  Artwork,
  ArtworkNote,
  FlexibleAttributeValue,
  NoteType,
} from "@/types/artwork";

interface ArtworkFormState {
  title: string;
  artist: string;
  description: string;
  price: string;
  available: boolean;
  technique: string;
  dimensions: string;
  imageUrl: string;
  tagsText: string;
  catalogCode: string;
  year: string;
  mediumSupport: string;
  framed: boolean;
  provenance: string;
  colorPaletteText: string;
  customEntries: Array<{ key: string; value: string }>;
}

const EMPTY_FORM: ArtworkFormState = {
  title: "",
  artist: "",
  description: "",
  price: "",
  available: true,
  technique: "Óleo sobre lino",
  dimensions: "",
  imageUrl: "",
  tagsText: "",
  catalogCode: "",
  year: String(new Date().getFullYear()),
  mediumSupport: "",
  framed: false,
  provenance: "",
  colorPaletteText: "",
  customEntries: [],
};

const NOTE_TYPE_LABELS: Record<NoteType, string> = {
  "creative-note": "Nota creativa",
  inquiry: "Consulta",
  review: "Reseña",
};

function artworkToForm(artwork: Artwork): ArtworkFormState {
  return {
    title: artwork.title,
    artist: artwork.artist,
    description: artwork.description,
    price: String(artwork.price),
    available: artwork.available,
    technique: artwork.technique,
    dimensions: artwork.dimensions,
    imageUrl: artwork.imageUrl ?? "",
    tagsText: artwork.tags.join(", "),
    catalogCode: artwork.catalogCode ?? "",
    year: artwork.year ? String(artwork.year) : "",
    mediumSupport: artwork.mediumSupport ?? "",
    framed: Boolean(artwork.framed),
    provenance: artwork.provenance ?? "",
    colorPaletteText: artwork.colorPalette?.join(", ") ?? "",
    customEntries: artwork.customAttributes
      ? Object.entries(artwork.customAttributes).map(([key, value]) => ({
          key,
          value: String(value),
        }))
      : [],
  };
}

function parseFlexibleValue(raw: string): FlexibleAttributeValue {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

interface AdminArtworksManagerProps {
  refreshTrigger?: number;
  onDataChanged?: () => void;
}

export function AdminArtworksManager({
  refreshTrigger = 0,
  onDataChanged,
}: AdminArtworksManagerProps = {}) {
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [source, setSource] = useState<"mongodb" | "curated-fallback">(
    "curated-fallback"
  );
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "true" | "false"
  >("all");

  // Modal de creación / edición de obra
  const [formOpen, setFormOpen] = useState(false);
  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [form, setForm] = useState<ArtworkFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Panel de notas (`artwork_notes`) para obra seleccionada
  const [notesArtwork, setNotesArtwork] = useState<Artwork | null>(null);
  const [notes, setNotes] = useState<ArtworkNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [noteFilterType, setNoteFilterType] = useState<"all" | NoteType>("all");
  const [editingNote, setEditingNote] = useState<ArtworkNote | null>(null);
  const [noteAuthor, setNoteAuthor] = useState("");
  const [noteType, setNoteType] = useState<NoteType>("creative-note");
  const [noteContent, setNoteContent] = useState("");
  const [noteMetadataKey, setNoteMetadataKey] = useState("");
  const [noteMetadataVal, setNoteMetadataVal] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  const fetchArtworksList = useCallback(async () => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (availabilityFilter !== "all") {
      params.set("available", availabilityFilter);
    }

    const res = await fetch(`/api/artworks?${params.toString()}`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || "Error al cargar obras.");
    }

    return {
      artworks: (data.artworks ?? []) as Artwork[],
      source: (data.source === "mongodb"
        ? "mongodb"
        : "curated-fallback") as "mongodb" | "curated-fallback",
    };
  }, [availabilityFilter, searchQuery]);

  const loadArtworks = useCallback(async () => {
    const result = await fetchArtworksList();
    setArtworks(result.artworks);
    setSource(result.source);
  }, [fetchArtworksList]);

  useEffect(() => {
    let active = true;
    fetchArtworksList()
      .then((result) => {
        if (!active) return;
        setArtworks(result.artworks);
        setSource(result.source);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFeedback({
          type: "error",
          text:
            err instanceof Error
              ? err.message
              : "No se pudo consultar /api/artworks.",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchArtworksList, refreshTrigger]);

  const handleRefreshList = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      await loadArtworks();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Error al refrescar.",
      });
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingArtwork(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
    setFormOpen(true);
  };

  const openEditModal = (artwork: Artwork) => {
    setEditingArtwork(artwork);
    setForm(artworkToForm(artwork));
    setFeedback(null);
    setFormOpen(true);
  };

  const handleImageFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Error al subir la imagen a Supabase Storage."
        );
      }

      setForm((prev) => ({ ...prev, imageUrl: data.url }));
      setFeedback({
        type: "success",
        text: `Imagen subida al bucket '${data.bucket}' y URL asignada.`,
      });
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error
            ? error.message
            : "No se pudo subir la imagen.",
      });
    } finally {
      setUploadingImage(false);
      event.target.value = "";
    }
  };

  const handleSaveArtwork = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    const tags = form.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const colorPalette = form.colorPaletteText
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    const customAttributes: Record<string, FlexibleAttributeValue> = {};
    for (const entry of form.customEntries) {
      const k = entry.key.trim();
      if (k) {
        customAttributes[k] = parseFlexibleValue(entry.value);
      }
    }

    const payload = {
      title: form.title,
      artist: form.artist,
      description: form.description,
      price: Number(form.price),
      available: form.available,
      technique: form.technique,
      dimensions: form.dimensions,
      imageUrl: form.imageUrl.trim(),
      tags,
      catalogCode: form.catalogCode.trim() || undefined,
      year: form.year.trim() ? Number(form.year) : undefined,
      mediumSupport: form.mediumSupport.trim() || undefined,
      framed: form.framed,
      provenance: form.provenance.trim() || undefined,
      colorPalette: colorPalette.length > 0 ? colorPalette : undefined,
      customAttributes:
        Object.keys(customAttributes).length > 0 ? customAttributes : undefined,
    };

    try {
      const isEditing = Boolean(editingArtwork);
      const url = isEditing
        ? `/api/artworks/${editingArtwork!.id}`
        : "/api/artworks";
      const method = isEditing ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "No se pudo guardar la obra.");
      }

      setFormOpen(false);
      setFeedback({
        type: "success",
        text: isEditing
          ? "Obra actualizada correctamente en MongoDB Atlas."
          : "Obra creada correctamente en MongoDB Atlas.",
      });
      await loadArtworks();
      onDataChanged?.();
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error ? error.message : "Error al guardar la obra.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteArtwork = async (artwork: Artwork) => {
    if (
      !window.confirm(
        `¿Eliminar "${artwork.title}"? También se eliminarán todas sus notas asociadas en artwork_notes.`
      )
    ) {
      return;
    }

    setFeedback(null);
    try {
      const response = await fetch(`/api/artworks/${artwork.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "No se pudo eliminar la obra.");
      }

      if (notesArtwork?.id === artwork.id) {
        setNotesArtwork(null);
      }

      setFeedback({
        type: "success",
        text: `Obra eliminada (${data.deletedNotesCount ?? 0} notas asociadas limpiadas).`,
      });
      await loadArtworks();
      onDataChanged?.();
    } catch (error) {
      setFeedback({
        type: "error",
        text:
          error instanceof Error ? error.message : "Error al eliminar la obra.",
      });
    }
  };

  // ============================================================================
  // Gestión de Notas (`artwork_notes`)
  // ============================================================================

  const loadNotesForArtwork = useCallback(
    async (artworkId: string, filter: "all" | NoteType) => {
      setNotesLoading(true);
      setNoteError(null);
      try {
        const params = new URLSearchParams({ artworkId });
        if (filter !== "all") params.set("noteType", filter);
        const res = await fetch(`/api/artwork-notes?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Error al cargar notas.");
        }
        setNotes(data.notes ?? []);
      } catch (err) {
        setNoteError(
          err instanceof Error ? err.message : "No se pudieron cargar las notas."
        );
      } finally {
        setNotesLoading(false);
      }
    },
    []
  );

  const openNotesPanel = (artwork: Artwork) => {
    setNotesArtwork(artwork);
    setEditingNote(null);
    setNoteAuthor("");
    setNoteType("creative-note");
    setNoteContent("");
    setNoteMetadataKey("");
    setNoteMetadataVal("");
    setNoteFilterType("all");
    void loadNotesForArtwork(artwork.id, "all");
  };

  const handleNoteSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!notesArtwork) return;

    setNoteSaving(true);
    setNoteError(null);

    const metadata: Record<string, FlexibleAttributeValue> = {};
    if (noteMetadataKey.trim()) {
      metadata[noteMetadataKey.trim()] = parseFlexibleValue(noteMetadataVal);
    }

    try {
      const isEditing = Boolean(editingNote);
      const url = isEditing
        ? `/api/artwork-notes/${editingNote!.id}`
        : "/api/artwork-notes";
      const method = isEditing ? "PATCH" : "POST";

      const bodyPayload = isEditing
        ? {
            author: noteAuthor,
            noteType,
            content: noteContent,
            ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
          }
        : {
            artworkId: notesArtwork.id,
            author: noteAuthor,
            noteType,
            content: noteContent,
            ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo guardar la nota.");
      }

      setEditingNote(null);
      setNoteAuthor("");
      setNoteContent("");
      setNoteMetadataKey("");
      setNoteMetadataVal("");
      await loadNotesForArtwork(notesArtwork.id, noteFilterType);
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : "Error al guardar la nota."
      );
    } finally {
      setNoteSaving(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!notesArtwork) return;
    setNoteError(null);
    try {
      const res = await fetch(`/api/artwork-notes/${noteId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo eliminar la nota.");
      }
      await loadNotesForArtwork(notesArtwork.id, noteFilterType);
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : "Error al eliminar la nota."
      );
    }
  };

  const isMongoActive = source === "mongodb";

  const previewArtwork = useMemo(
    () => ({
      title: form.title || "Vista previa",
      imageUrl: form.imageUrl,
      visualStyle: editingArtwork?.visualStyle ?? "horizon",
      colorPalette: editingArtwork?.colorPalette,
    }),
    [editingArtwork, form.imageUrl, form.title]
  );

  return (
    <section className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-col gap-4 border-b border-[#F0ECE4] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono text-xs uppercase tracking-widest text-[#8C5828]">
            Colección MongoDB Atlas · artworks & artwork_notes
          </span>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#171614]">
            Gestión de Obras, Imágenes y Notas
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Fuente actual:{" "}
            <strong className="text-[#171614]">
              {isMongoActive
                ? "MongoDB Atlas (lectura y escritura en vivo)"
                : "Catálogo base de demostración (configura MONGODB_URI para guardar cambios)"}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefreshList()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DED8CD] bg-white px-4 py-2 text-xs font-medium text-[#171614] hover:border-[#8C5828]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#171614] px-4 py-2 text-xs font-medium text-[#FAF8F5] transition-colors hover:bg-[#8C5828]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva pintura</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full flex-1 sm:min-w-[220px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar por título, artista, técnica o etiqueta..."
            className="h-10 w-full rounded-full border border-[#DED8CD] bg-[#FAF8F5] pr-4 pl-9 text-sm text-[#171614] focus:border-[#8C5828] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={availabilityFilter}
          onChange={(e) =>
            setAvailabilityFilter(e.target.value as "all" | "true" | "false")
          }
          className="h-10 rounded-full border border-[#DED8CD] bg-[#FAF8F5] px-4 text-xs font-medium text-[#171614] focus:border-[#8C5828] focus:outline-none"
        >
          <option value="all">Todas las disponibilidades</option>
          <option value="true">Solo disponibles</option>
          <option value="false">No disponibles</option>
        </select>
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

      {/* Tabla de obras */}
      <div className="mt-6 overflow-x-auto">
        {loading ? (
          <div className="h-36 animate-pulse rounded-xl bg-[#FAF8F5]" />
        ) : artworks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F5] p-8 text-center text-sm text-[#6E6A63]">
            No hay obras registradas con los filtros actuales. Haz clic en{" "}
            <strong>Nueva pintura</strong> para crear la primera en MongoDB
            Atlas.
          </div>
        ) : (
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E0D8] text-[#78716C]">
                <th className="pb-3 font-medium">Obra</th>
                <th className="pb-3 font-medium">Técnica y Dimensiones</th>
                <th className="pb-3 font-medium">Precio</th>
                <th className="pb-3 font-medium">Estado</th>
                <th className="pb-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EEE7]">
              {artworks.map((artwork) => {
                const isPersisted = /^[a-f0-9]{24}$/i.test(artwork.id);
                return (
                  <tr key={artwork.id} className="align-middle">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-16 shrink-0 overflow-hidden rounded border border-[#E5E0D8]">
                          <ArtworkVisual
                            artwork={artwork}
                            className="h-full w-full p-1!"
                          />
                        </div>
                        <div>
                          <p className="font-semibold text-[#171614]">
                            {artwork.title}
                          </p>
                          <p className="text-[#6E6A63]">{artwork.artist}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-[#44403C]">
                      <p>{artwork.technique}</p>
                      <p className="font-mono text-[11px] text-[#78716C]">
                        {artwork.dimensions}
                      </p>
                    </td>
                    <td className="py-3 pr-4 font-mono font-semibold text-[#171614]">
                      {formatMXN(artwork.price)}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          artwork.available
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {artwork.available ? "Disponible" : "No disponible"}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!isPersisted}
                          onClick={() => openNotesPanel(artwork)}
                          title={
                            isPersisted
                              ? "Gestionar notas en artwork_notes"
                              : "Disponible solo para obras guardadas en MongoDB Atlas"
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D8] px-2.5 py-1 text-[11px] font-medium text-[#44403C] hover:border-[#8C5828] hover:text-[#8C5828] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>Notas</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isPersisted}
                          onClick={() => openEditModal(artwork)}
                          title={
                            isPersisted
                              ? "Editar obra"
                              : "Solo obras en MongoDB Atlas"
                          }
                          className="rounded-full border border-[#E5E0D8] p-1.5 text-[#57534E] hover:border-[#171614] hover:text-[#171614] disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Editar ${artwork.title}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!isPersisted}
                          onClick={() => void handleDeleteArtwork(artwork)}
                          title={
                            isPersisted
                              ? "Eliminar obra y sus notas"
                              : "Solo obras en MongoDB Atlas"
                          }
                          className="rounded-full border border-[#E5E0D8] p-1.5 text-[#57534E] hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label={`Eliminar ${artwork.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal de Crear / Editar Obra */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] p-6 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] pb-4">
              <h3 className="font-display text-2xl font-semibold text-[#171614]">
                {editingArtwork
                  ? `Editar: ${editingArtwork.title}`
                  : "Registrar Nueva Pintura"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-full border border-[#E5E0D8] bg-white p-2 text-[#57534E] hover:text-[#171614]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveArtwork} className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#44403C]">
                    Título *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C]">
                    Artista *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.artist}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, artist: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C]">
                    Precio MXN *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    placeholder="ej. 15000.00"
                    value={form.price}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, price: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm font-mono focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C]">
                    Técnica *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.technique}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        technique: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C]">
                    Dimensiones *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ej. 120 × 90 cm"
                    value={form.dimensions}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        dimensions: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44403C]">
                    Etiquetas (separadas por coma)
                  </label>
                  <input
                    type="text"
                    placeholder="abstracto, lino, gran formato"
                    value={form.tagsText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, tagsText: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44403C]">
                  Descripción curatorial *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#DED8CD] bg-white px-3 py-2 text-sm focus:border-[#8C5828] focus:outline-none"
                />
              </div>

              {/* Sección de Imagen: Subida a Supabase Storage o URL manual */}
              <div className="rounded-xl border border-[#DFD8CA] bg-white p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="h-24 w-32 shrink-0 overflow-hidden rounded-lg border border-[#E5E0D8]">
                    <ArtworkVisual
                      artwork={previewArtwork}
                      className="h-full w-full p-1!"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className="block text-xs font-medium text-[#44403C]">
                      URL de imagen (o sube un archivo a Supabase Storage bucket{" "}
                      <code className="font-mono">paintings</code>)
                    </label>
                    <input
                      type="url"
                      placeholder="https://... (opcional)"
                      value={form.imageUrl}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          imageUrl: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#171614] px-3.5 py-1.5 text-xs font-medium text-[#171614] hover:bg-[#171614] hover:text-white">
                      {uploadingImage ? (
                        <Upload className="h-3.5 w-3.5 animate-bounce" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {uploadingImage
                          ? "Subiendo a Supabase..."
                          : "Subir imagen al bucket 'paintings'"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        onChange={(e) => void handleImageFileUpload(e)}
                        disabled={uploadingImage}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Campos flexibles por obra */}
              <div className="rounded-xl border border-[#DFD8CA] bg-white p-4 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8C5828]">
                  Campos flexibles y metadatos de obra
                </p>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] text-[#57534E]">
                      Año
                    </label>
                    <input
                      type="number"
                      value={form.year}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, year: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#DED8CD] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#57534E]">
                      Soporte / Material
                    </label>
                    <input
                      type="text"
                      placeholder="Lino belga 420g"
                      value={form.mediumSupport}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          mediumSupport: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#DED8CD] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#57534E]">
                      Procedencia
                    </label>
                    <input
                      type="text"
                      placeholder="Taller del artista"
                      value={form.provenance}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          provenance: e.target.value,
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#DED8CD] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-[#171614]">
                    <input
                      type="checkbox"
                      checked={form.available}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          available: e.target.checked,
                        }))
                      }
                      className="accent-[#8C5828]"
                    />
                    <span>Disponible para venta</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium text-[#171614]">
                    <input
                      type="checkbox"
                      checked={form.framed}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          framed: e.target.checked,
                        }))
                      }
                      className="accent-[#8C5828]"
                    />
                    <span>Enmarcada</span>
                  </label>
                </div>

                {/* Atributos dinámicos clave-valor */}
                <div className="space-y-2 border-t border-[#F0ECE4] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#57534E]">
                      Atributos personalizados (esquema flexible MongoDB)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          customEntries: [
                            ...prev.customEntries,
                            { key: "", value: "" },
                          ],
                        }))
                      }
                      className="text-xs font-medium text-[#8C5828] hover:underline"
                    >
                      + Añadir campo
                    </button>
                  </div>
                  {form.customEntries.map((entry, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Clave (ej. exhibicion)"
                        value={entry.key}
                        onChange={(e) => {
                          const next = [...form.customEntries];
                          next[idx] = { ...next[idx], key: e.target.value };
                          setForm((prev) => ({ ...prev, customEntries: next }));
                        }}
                        className="w-1/2 rounded-lg border border-[#DED8CD] px-2.5 py-1 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Valor (texto, número o booleano)"
                        value={entry.value}
                        onChange={(e) => {
                          const next = [...form.customEntries];
                          next[idx] = { ...next[idx], value: e.target.value };
                          setForm((prev) => ({ ...prev, customEntries: next }));
                        }}
                        className="w-1/2 rounded-lg border border-[#DED8CD] px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            customEntries: prev.customEntries.filter(
                              (_, i) => i !== idx
                            ),
                          }))
                        }
                        className="p-1 text-[#78716C] hover:text-red-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-full border border-[#DED8CD] bg-white px-5 py-2 text-xs font-medium text-[#57534E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[#171614] px-6 py-2 text-xs font-medium text-white hover:bg-[#8C5828] disabled:opacity-50"
                >
                  {saving
                    ? "Guardando..."
                    : editingArtwork
                    ? "Guardar cambios"
                    : "Crear obra"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Gestión de Notas (`artwork_notes`) */}
      {notesArtwork && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D8] pb-4">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#8C5828]">
                  Colección artwork_notes
                </span>
                <h3 className="font-display text-2xl font-semibold text-[#171614]">
                  Notas de &ldquo;{notesArtwork.title}&rdquo;
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNotesArtwork(null)}
                className="rounded-full border border-[#E5E0D8] bg-white p-2 text-[#57534E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-xs text-[#57534E]">
                Filtrar por tipo de nota:
              </span>
              <select
                value={noteFilterType}
                onChange={(e) => {
                  const val = e.target.value as "all" | NoteType;
                  setNoteFilterType(val);
                  void loadNotesForArtwork(notesArtwork.id, val);
                }}
                className="rounded-full border border-[#DED8CD] bg-white px-3 py-1 text-xs"
              >
                <option value="all">Todas</option>
                <option value="creative-note">Nota creativa</option>
                <option value="inquiry">Consulta</option>
                <option value="review">Reseña</option>
              </select>
            </div>

            <form
              onSubmit={handleNoteSubmit}
              className="mt-4 space-y-3 rounded-xl border border-[#DFD8CA] bg-white p-4"
            >
              <p className="text-xs font-semibold text-[#171614]">
                {editingNote ? "Editar nota seleccionada" : "Agregar nueva nota"}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={noteAuthor}
                  onChange={(e) => setNoteAuthor(e.target.value)}
                  placeholder="Autor *"
                  className="rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs"
                />
                <select
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as NoteType)}
                  className="rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs"
                >
                  <option value="creative-note">Nota creativa</option>
                  <option value="inquiry">Consulta</option>
                  <option value="review">Reseña</option>
                </select>
              </div>
              <textarea
                required
                rows={2}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Contenido de la nota, consulta o reseña *"
                className="w-full rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={noteMetadataKey}
                  onChange={(e) => setNoteMetadataKey(e.target.value)}
                  placeholder="Metadato opcional (ej. rating)"
                  className="rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={noteMetadataVal}
                  onChange={(e) => setNoteMetadataVal(e.target.value)}
                  placeholder="Valor (ej. 5)"
                  className="rounded-lg border border-[#DED8CD] px-3 py-1.5 text-xs"
                />
              </div>
              {noteError && (
                <p className="text-xs text-red-700">{noteError}</p>
              )}
              <div className="flex justify-end gap-2">
                {editingNote && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNote(null);
                      setNoteAuthor("");
                      setNoteContent("");
                    }}
                    className="rounded-full border border-[#DED8CD] px-3.5 py-1.5 text-xs"
                  >
                    Cancelar edición
                  </button>
                )}
                <button
                  type="submit"
                  disabled={noteSaving}
                  className="rounded-full bg-[#171614] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#8C5828] disabled:opacity-50"
                >
                  {noteSaving
                    ? "Guardando..."
                    : editingNote
                    ? "Actualizar nota"
                    : "Guardar nota"}
                </button>
              </div>
            </form>

            <div className="mt-5 space-y-2.5">
              {notesLoading ? (
                <p className="text-xs text-[#78716C]">Cargando notas...</p>
              ) : notes.length === 0 ? (
                <p className="text-xs text-[#78716C]">
                  No hay notas registradas para esta obra.
                </p>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-[#E5E0D8] bg-white p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-semibold text-[#171614]">
                          {note.author}
                        </span>
                        <span className="ml-2 rounded-full bg-[#F5F1EA] px-2 py-0.5 text-[10px] font-medium text-[#8C5828]">
                          {NOTE_TYPE_LABELS[note.noteType]}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNote(note);
                            setNoteAuthor(note.author);
                            setNoteType(note.noteType);
                            setNoteContent(note.content);
                          }}
                          className="rounded p-1 text-[#57534E] hover:text-[#171614]"
                          aria-label="Editar nota"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(note.id)}
                          className="rounded p-1 text-[#57534E] hover:text-red-700"
                          aria-label="Eliminar nota"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 text-[#44403C]">{note.content}</p>
                    {note.metadata && Object.keys(note.metadata).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {Object.entries(note.metadata).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded bg-[#FAF8F5] px-2 py-0.5 font-mono text-[10px] text-[#6E6A63]"
                          >
                            {k}: {String(v)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

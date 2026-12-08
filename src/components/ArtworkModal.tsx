"use client";

import { useEffect, useState } from "react";
import { Award, Check, MapPin, MessageSquarePlus, Plus, X } from "lucide-react";
import { ArtworkLightbox } from "@/components/ArtworkLightbox";
import { ArtworkVisual } from "@/components/ArtworkVisual";
import { formatMXN } from "@/lib/currency";
import type { Artwork, ArtworkNote, NoteType } from "@/types/artwork";

interface ArtworkModalProps {
  artwork: Artwork | null;
  inBag: boolean;
  onClose: () => void;
  onToggleBag: (artwork: Artwork) => void;
}

const NOTE_TYPE_LABELS: Record<NoteType, string> = {
  "creative-note": "Nota creativa",
  inquiry: "Consulta",
  review: "Reseña",
};

export function ArtworkModal({
  artwork,
  inBag,
  onClose,
  onToggleBag,
}: ArtworkModalProps) {
  const [notes, setNotes] = useState<ArtworkNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [author, setAuthor] = useState("");
  const [noteType, setNoteType] = useState<NoteType>("review");
  const [content, setContent] = useState("");
  const [submittingNote, setSubmittingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const isMongoArtwork = Boolean(artwork && /^[a-f0-9]{24}$/i.test(artwork.id));

  useEffect(() => {
    if (!artwork || !/^[a-f0-9]{24}$/i.test(artwork.id)) {
      return;
    }

    let active = true;
    fetch(`/api/artwork-notes?artworkId=${encodeURIComponent(artwork.id)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.notes) return;
        setNotes(data.notes);
      })
      .catch(() => {
        if (active) setNotes([]);
      })
      .finally(() => {
        if (active) setLoadingNotes(false);
      });

    return () => {
      active = false;
    };
  }, [artwork]);

  if (!artwork) return null;

  const canReserve = artwork.available;

  const handleAddNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isMongoArtwork) return;

    setSubmittingNote(true);
    setNoteError(null);

    try {
      const response = await fetch("/api/artwork-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          artworkId: artwork.id,
          author,
          noteType,
          content,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || "No se pudo guardar la nota.");
      }

      setNotes((prev) => [payload.note, ...prev]);
      setAuthor("");
      setContent("");
    } catch (error) {
      setNoteError(
        error instanceof Error ? error.message : "Error al guardar la nota."
      );
    } finally {
      setSubmittingNote(false);
    }
  };

  const extraAttributes = artwork.customAttributes
    ? Object.entries(artwork.customAttributes)
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artwork-modal-title"
    >
      <div className="relative grid max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] shadow-2xl md:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E0D8] bg-white text-[#171614] shadow-sm transition-colors hover:bg-[#171614] hover:text-white"
          aria-label="Cerrar ficha técnica"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col justify-between bg-[#EFECE6] p-6 sm:p-8 md:col-span-5">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="group block w-full cursor-zoom-in text-left focus:outline-none"
            aria-label={`Ampliar imagen completa de ${artwork.title}`}
          >
            <ArtworkVisual
              artwork={artwork}
              className="aspect-[4/3] w-full rounded-sm"
            />
          </button>

          <div className="mt-6 space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              <MessageSquarePlus className="h-3.5 w-3.5 text-[#8C5828]" />
              Notas, Consultas y Reseñas
            </h3>

            {!isMongoArtwork ? (
              <p className="rounded-xl border border-[#DED8CD] bg-white/80 p-3 text-xs text-[#6E6A63]">
                Esta obra pertenece al catálogo base de demostración. Crea obras
                en MongoDB Atlas desde el Panel Administrativo para registrar
                notas y reseñas persistentes.
              </p>
            ) : (
              <>
                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                  {loadingNotes ? (
                    <p className="text-xs text-[#78716C]">Cargando notas...</p>
                  ) : notes.length === 0 ? (
                    <p className="text-xs text-[#78716C]">
                      Aún no hay notas registradas para esta obra.
                    </p>
                  ) : (
                    notes.map((note) => (
                      <div
                        key={note.id}
                        className="rounded-lg border border-[#E5E0D8] bg-white p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#171614]">
                            {note.author}
                          </span>
                          <span className="rounded-full bg-[#F5F1EA] px-2 py-0.5 text-[10px] font-medium text-[#8C5828]">
                            {NOTE_TYPE_LABELS[note.noteType]}
                          </span>
                        </div>
                        <p className="mt-1 text-[#44403C]">{note.content}</p>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleAddNote}
                  className="space-y-2 rounded-xl border border-[#DFD8CA] bg-white p-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="Tu nombre"
                      className="rounded-lg border border-[#E5E0D8] px-2.5 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                    />
                    <select
                      value={noteType}
                      onChange={(e) => setNoteType(e.target.value as NoteType)}
                      className="rounded-lg border border-[#E5E0D8] px-2 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                    >
                      <option value="review">Reseña</option>
                      <option value="inquiry">Consulta</option>
                      <option value="creative-note">Nota creativa</option>
                    </select>
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Escribe una consulta, reseña o apunte curatorial..."
                    className="w-full rounded-lg border border-[#E5E0D8] px-2.5 py-1.5 text-xs focus:border-[#8C5828] focus:outline-none"
                  />
                  {noteError && (
                    <p className="text-[11px] text-red-700">{noteError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={submittingNote}
                    className="w-full rounded-full bg-[#171614] py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#8C5828] disabled:opacity-50"
                  >
                    {submittingNote ? "Guardando..." : "Publicar nota"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-7">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#8C5828]">
              <span>
                {artwork.catalogCode || `AV-${artwork.id.slice(-6).toUpperCase()}`}
              </span>
              {artwork.year && (
                <>
                  <span>·</span>
                  <span>{artwork.year}</span>
                </>
              )}
            </div>

            <h2
              id="artwork-modal-title"
              className="mt-2 font-display text-3xl font-semibold text-[#171614]"
            >
              {artwork.title}
            </h2>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#57534E]">
              <span className="font-medium text-[#171614]">
                {artwork.artist}
              </span>
              {artwork.artistOrigin && (
                <span className="inline-flex items-center gap-1 text-xs">
                  <MapPin className="h-3.5 w-3.5 text-[#8C5828]" />
                  {artwork.artistOrigin}
                </span>
              )}
            </div>

            <p className="mt-5 text-sm leading-relaxed text-[#44403C]">
              {artwork.description}
            </p>

            <dl className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-[#E5E0D8] bg-white p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="uppercase tracking-wider text-[#78716C]">
                  Técnica
                </dt>
                <dd className="mt-0.5 font-medium text-[#171614]">
                  {artwork.technique}
                </dd>
              </div>
              <div>
                <dt className="uppercase tracking-wider text-[#78716C]">
                  Dimensiones
                </dt>
                <dd className="mt-0.5 font-mono font-medium text-[#171614]">
                  {artwork.dimensions}
                </dd>
              </div>

              {artwork.mediumSupport && (
                <div>
                  <dt className="uppercase tracking-wider text-[#78716C]">
                    Soporte
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#171614]">
                    {artwork.mediumSupport}
                  </dd>
                </div>
              )}

              {typeof artwork.framed === "boolean" && (
                <div>
                  <dt className="uppercase tracking-wider text-[#78716C]">
                    Enmarcado
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#171614]">
                    {artwork.framed ? "Incluye marco museográfico" : "Sin marco"}
                  </dd>
                </div>
              )}

              {artwork.provenance && (
                <div className="col-span-2 border-t border-[#F0ECE4] pt-2.5">
                  <dt className="flex items-center gap-1.5 uppercase tracking-wider text-[#78716C]">
                    <Award className="h-3.5 w-3.5 text-[#8C5828]" />
                    Procedencia y Autenticidad
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#171614]">
                    {artwork.provenance}
                  </dd>
                </div>
              )}

              {extraAttributes.length > 0 && (
                <div className="col-span-2 border-t border-[#F0ECE4] pt-2.5">
                  <dt className="uppercase tracking-wider text-[#78716C]">
                    Atributos adicionales
                  </dt>
                  <dd className="mt-1 flex flex-wrap gap-2">
                    {extraAttributes.map(([key, val]) => (
                      <span
                        key={key}
                        className="rounded-md bg-[#FAF8F5] px-2 py-1 font-mono text-[11px] text-[#171614]"
                      >
                        {key}: {String(val)}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            {artwork.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {artwork.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#E5E0D8] bg-white px-2.5 py-0.5 text-xs text-[#57534E]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {artwork.colorPalette && artwork.colorPalette.length > 0 && (
              <div className="mt-4 flex items-center gap-2">
                <span className="text-xs text-[#78716C]">Paleta dominante:</span>
                <div className="flex items-center gap-1.5">
                  {artwork.colorPalette.map((hex) => (
                    <span
                      key={hex}
                      className="h-4 w-4 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {!canReserve && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              Esta obra ya se encuentra apartada o vendida y no puede añadirse a
              una nueva selección.
            </div>
          )}

          <div className="mt-8 flex flex-col gap-4 border-t border-[#E5E0D8] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-xs uppercase tracking-wider text-[#78716C]">
                Precio de adquisición
              </span>
              <p className="font-mono text-2xl font-semibold text-[#171614]">
                {formatMXN(artwork.price)}
              </p>
            </div>

            <button
              type="button"
              disabled={!canReserve}
              onClick={() => onToggleBag(artwork)}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors ${
                !canReserve
                  ? "cursor-not-allowed bg-[#E7E2D9] text-[#78716C]"
                  : inBag
                  ? "bg-[#8C5828] text-white hover:bg-[#73461E]"
                  : "bg-[#171614] text-[#FAF8F5] hover:bg-[#8C5828]"
              }`}
            >
              {inBag ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>En tu selección</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>{canReserve ? "Añadir a selección" : "No disponible"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <ArtworkLightbox
        artwork={lightboxOpen ? artwork : null}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
}

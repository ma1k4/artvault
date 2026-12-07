export type ArtworkVisualStyle =
  | "horizon"
  | "geometry"
  | "botanical"
  | "nocturne"
  | "terracotta"
  | "coastal";

export type NoteType = "creative-note" | "inquiry" | "review";

export type FlexibleAttributeValue = string | number | boolean;

export interface Artwork {
  id: string;
  catalogCode?: string;
  title: string;
  artist: string;
  description: string;
  price: number;
  available: boolean;
  technique: string;
  dimensions: string;
  imageUrl: string;
  tags: string[];
  // Campos flexibles / variables por obra
  year?: number;
  mediumSupport?: string;
  framed?: boolean;
  colorPalette?: string[];
  provenance?: string;
  artistOrigin?: string;
  visualStyle?: ArtworkVisualStyle;
  featured?: boolean;
  customAttributes?: Record<string, FlexibleAttributeValue>;
  createdAt?: string;
  updatedAt?: string;
}

export interface ArtworkInput {
  title: string;
  artist: string;
  description: string;
  price: number;
  available: boolean;
  technique: string;
  dimensions: string;
  imageUrl?: string;
  tags?: string[];
  catalogCode?: string;
  year?: number;
  mediumSupport?: string;
  framed?: boolean;
  colorPalette?: string[];
  provenance?: string;
  artistOrigin?: string;
  visualStyle?: ArtworkVisualStyle;
  featured?: boolean;
  customAttributes?: Record<string, FlexibleAttributeValue>;
}

export interface ArtworkNote {
  id: string;
  artworkId: string;
  author: string;
  noteType: NoteType;
  content: string;
  metadata?: Record<string, FlexibleAttributeValue>;
  createdAt: string;
  updatedAt: string;
}

export interface ArtworkNoteInput {
  artworkId: string;
  author: string;
  noteType: NoteType;
  content: string;
  metadata?: Record<string, FlexibleAttributeValue>;
}

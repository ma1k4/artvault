-- ============================================================================
-- ArtVault - Esquema Relacional en Supabase (PostgreSQL)
-- Script idempotente para crear las tablas `clients` y `orders`.
-- Ejecuta este script en el SQL Editor de tu proyecto Supabase.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Tabla de clientes
CREATE TABLE IF NOT EXISTS public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(trim(full_name)) > 0),
  email text NOT NULL UNIQUE CHECK (char_length(trim(email)) > 0),
  phone text NOT NULL DEFAULT '',
  shipping_address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_email ON public.clients (email);
CREATE INDEX IF NOT EXISTS idx_clients_created_at ON public.clients (created_at DESC);

-- Tabla de pedidos vinculada a `clients` con ON DELETE CASCADE
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  artwork_mongo_id text NOT NULL CHECK (char_length(trim(artwork_mongo_id)) > 0),
  artwork_title_snapshot text NOT NULL CHECK (char_length(trim(artwork_title_snapshot)) > 0),
  total_amount numeric(12, 2) NOT NULL CHECK (total_amount >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_client_id ON public.orders (client_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);

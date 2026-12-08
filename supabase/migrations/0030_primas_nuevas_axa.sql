-- ============================================================================
-- BONO AXA — pagos de pólizas NUEVAS de gastos médicos (primer año)
--
-- Cómo aplicar: Supabase → SQL Editor → New query → pega TODO esto → Run.
-- (Idempotente: puedes correrlo varias veces. Requiere 0001 a 0005.)
--
-- Qué hace: crea "primas_nuevas_axa", los pagos de pólizas nuevas que vienen
-- en el reporte de prima pagada de AXA. En gastos médicos una póliza nueva
-- termina en 00 (las renovaciones van 01, 02, …). Con esto Clara calcula el
-- Bono AXA con la prima neta PAGADA y APLICADA en cada trimestre, como AXA.
-- Las pólizas 00 que son REEXPEDICIÓN (Roberto las indica) quedan marcadas y
-- no cuentan como nuevas.
-- No guarda nombres de clientes: solo número de póliza, fecha y prima.
--
-- 🔒 Mismo candado: RLS ACTIVADO y SIN políticas públicas (solo tu servidor).
-- ============================================================================

create table if not exists public.primas_nuevas_axa (
  ramo           text not null check (ramo in ('vida', 'gmm')),
  poliza         text not null,                                      -- número de póliza (termina en 00)
  dia            date not null,                                      -- fecha en que AXA aplicó el pago
  moneda         text not null default 'MN' check (moneda in ('MN', 'DLS')),
  vigor          date,                                               -- inicio de vigencia
  pagos          int not null default 1,                             -- renglones del reporte sumados
  prima          numeric(16, 2) not null default 0,                  -- prima neta (las notas de crédito restan)
  comision       numeric(16, 2) not null default 0,
  reexpedida     boolean not null default false,                     -- termina en 00 pero es reexpedición: NO cuenta como nueva
  actualizado_en timestamptz not null default now(),
  primary key (ramo, poliza, dia, moneda)
);
-- Por si la tabla ya existía de una versión anterior de este archivo:
alter table public.primas_nuevas_axa add column if not exists reexpedida boolean not null default false;
create index if not exists primas_nuevas_axa_dia_idx on public.primas_nuevas_axa (dia);

alter table public.primas_nuevas_axa enable row level security;

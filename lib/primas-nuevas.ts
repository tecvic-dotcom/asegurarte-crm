import "server-only";

/**
 * Pagos de pólizas NUEVAS del reporte de prima pagada de AXA (pestaña Bono AXA de Clara) — SOLO SERVIDOR.
 *  - NUBE: tabla primas_nuevas_axa (sin nombres de clientes). La llena Claude Code con el mismo
 *    script que actualiza Crecimiento (EXCEL REPORTES AXA/herramientas/actualizar.cjs).
 *  - DEMO: pagos INVENTADOS, para practicar.
 * Si falta la migración 0030 no truena: devuelve `falta` y la pestaña sigue con las pólizas adjuntas.
 */
import { adminDb, cloudReady } from "./supabase-admin";
import { faltaMigracion } from "./migracion";
import { esFechaValida, hoyLocal } from "./fechas";
import type { PagoNuevoAxa } from "./types";

function normalizar(f: Record<string, unknown>): PagoNuevoAxa | null {
  const dia = String(f.dia ?? "").slice(0, 10);
  if ((f.ramo !== "gmm" && f.ramo !== "vida") || !esFechaValida(dia)) return null;
  const vigor = String(f.vigor ?? "").slice(0, 10);
  return {
    ramo: f.ramo,
    poliza: String(f.poliza ?? ""),
    dia,
    moneda: f.moneda === "DLS" ? "DLS" : "MN",
    vigor: esFechaValida(vigor) ? vigor : null,
    pagos: Number(f.pagos) || 0,
    prima: Number(f.prima) || 0,
    comision: Number(f.comision) || 0,
    reexpedida: f.reexpedida === true,
  };
}

/** Muestra: dos o tres pólizas GMM nuevas por trimestre del año en curso, hasta hoy. */
function demo(): PagoNuevoAxa[] {
  const hoy = hoyLocal();
  const anio = hoy.slice(0, 4);
  const filas: PagoNuevoAxa[] = [];
  const primas = [38_400, 12_900, 51_200, 9_800, 27_300, 44_100, 16_700, 61_500, 23_900, 18_200, 35_600, 14_300];
  primas.forEach((prima, i) => {
    const dia = `${anio}-${String(i + 1).padStart(2, "0")}-${String(8 + ((i * 5) % 18)).padStart(2, "0")}`;
    if (dia > hoy) return;
    // La de octubre hace de reexpedida, para ver cómo se muestra.
    filas.push({ ramo: "gmm", poliza: `DEMO${String(i + 1).padStart(2, "0")}00`, dia, moneda: "MN", vigor: dia, pagos: 1, prima, comision: Math.round(prima * 0.25), reexpedida: i === 9 });
  });
  return filas;
}

export interface PrimasNuevas {
  filas: PagoNuevoAxa[];
  /** Hasta qué día llega el reporte de AXA en gastos médicos (último pago de cualquier póliza GMM, nueva o renovación). */
  corte: string | null;
  /** Archivo de supabase/migrations que falta correr (si aplica). */
  falta: string | null;
}

export async function listarPrimasNuevas(): Promise<PrimasNuevas> {
  if (cloudReady && adminDb) {
    const { data, error } = await adminDb.from("primas_nuevas_axa").select("*").order("dia").limit(20000);
    if (error) {
      if (faltaMigracion(error)) return { filas: [], corte: null, falta: "0030_primas_nuevas_axa.sql" };
      throw new Error(error.message);
    }
    // El corte sale de Crecimiento (mismo reporte): ahí están también las renovaciones.
    const c = await adminDb
      .from("produccion_mensual")
      .select("ultimo_dia")
      .eq("aseguradora", "AXA")
      .eq("ramo", "gmm")
      .not("ultimo_dia", "is", null)
      .order("ultimo_dia", { ascending: false })
      .limit(1);
    const corte = String(c.data?.[0]?.ultimo_dia ?? "").slice(0, 10);
    return {
      filas: (data ?? []).map((f) => normalizar(f as Record<string, unknown>)).filter((f): f is PagoNuevoAxa => f !== null),
      corte: esFechaValida(corte) ? corte : null,
      falta: null,
    };
  }
  return { filas: demo(), corte: hoyLocal(), falta: null };
}

/**
 * Bono AXA (BIC 2026) — la PRIMERA banda de cada ramo, por trimestre (puro: cliente y servidor).
 * Fuente: "Oferta de Valor 2026" de AXA (BIC-2026.pdf): Bono de Vida Individual Primer Año
 * (págs. 7-9) y Bono de Salud Individual Primer Año (pág. 18). Los bonos se evalúan cada trimestre.
 *
 * Gastos médicos: si hay reporte de prima pagada de AXA cargado, cuenta los pagos de pólizas que
 * terminan en 00 (nuevas) por fecha de pago aplicado, como lo mide AXA. Si no, y en Vida, cuenta la
 * prima neta de las pólizas NUEVAS adjuntas en la pestaña Pólizas, por inicio de vigencia (meta de
 * venta, no cálculo del pago).
 */
import type { PagoNuevoAxa, PolizaAdjunta } from "./types";

export type RamoBono = "gmm" | "vida";

export interface BandaInicial {
  ramo: RamoBono;
  nombre: string;
  /** Prima computable trimestral de primer año que pide la primera banda. */
  primaNoBeta: number;
  primaBeta: number;
  /** Negocios nuevos mínimos por trimestre (solo Vida). */
  negociosNuevos: number;
  /** Prima anual mínima de cada negocio nuevo (solo Vida). */
  primaPorNegocio: number;
  pagina: string;
  reglas: string[];
}

export const BANDA_INICIAL: Record<RamoBono, BandaInicial> = {
  gmm: {
    ramo: "gmm",
    nombre: "Gastos médicos · Salud Individual Primer Año",
    primaNoBeta: 200_000,
    primaBeta: 80_000,
    negociosNuevos: 0,
    primaPorNegocio: 0,
    pagina: "pág. 18 del BIC-2026",
    reglas: [
      "Cuenta la prima neta pagada y aplicada de pólizas cuyos asegurados son nuevos en su totalidad.",
      "Altas de asegurados en pólizas existentes y los Planmed® Keralty o Globalmex no cuentan.",
    ],
  },
  vida: {
    ramo: "vida",
    nombre: "Vida individual · Primer Año",
    primaNoBeta: 115_000,
    primaBeta: 52_000,
    negociosNuevos: 4,
    primaPorNegocio: 16_000,
    pagina: "págs. 7 a 9 del BIC-2026",
    reglas: [
      "Pide 4 negocios nuevos en el trimestre, cada uno con prima anual de $16,000 o más.",
      "Pide persistencia mínima de 67.5% (pólizas vigentes a 13 meses): eso no se puede calcular aquí.",
      "Solo participan productos con plazo de pago de 10 años o más (y las excepciones del BIC).",
    ],
  },
};

export type EstadoTrimestre = "cerrado" | "en_curso" | "futuro";

export interface AvanceTrimestre {
  trimestre: 1 | 2 | 3 | 4;
  etiqueta: string;
  meses: string;
  estado: EstadoTrimestre;
  /** Prima neta nueva del trimestre (pesos). */
  prima: number;
  requisito: number;
  /** Lo que falta de prima para la primera banda (0 si ya se alcanzó). */
  falta: number;
  /** Vida: negocios nuevos del trimestre con prima anual suficiente. */
  negocios: number;
  negociosFaltan: number;
  /** Prima y negocios completos. */
  cumple: boolean;
}

const MESES_TRIM = ["ene–mar", "abr–jun", "jul–sep", "oct–dic"];

/** Lo que cuenta para el bono: una fecha (inicio de vigencia o pago aplicado) y su prima neta. */
interface Movimiento {
  fecha: string;
  prima: number;
}

function avanceDe(movs: Movimiento[], ramo: RamoBono, anio: number, hoy: string, beta: boolean): AvanceTrimestre[] {
  const banda = BANDA_INICIAL[ramo];
  const requisito = beta ? banda.primaBeta : banda.primaNoBeta;
  return ([1, 2, 3, 4] as const).map((t) => {
    const mesIni = (t - 1) * 3 + 1;
    const desde = `${anio}-${String(mesIni).padStart(2, "0")}-01`;
    const hasta = `${anio}-${String(mesIni + 2).padStart(2, "0")}-31`;
    const delTrim = movs.filter((m) => m.fecha >= desde && m.fecha <= hasta);
    const prima = Math.round(delTrim.reduce((s, m) => s + m.prima, 0));
    const negocios = banda.negociosNuevos ? delTrim.filter((m) => m.prima >= banda.primaPorNegocio).length : 0;
    const negociosFaltan = Math.max(0, banda.negociosNuevos - negocios);
    const falta = Math.max(0, requisito - prima);
    return {
      trimestre: t,
      etiqueta: `T${t}`,
      meses: MESES_TRIM[t - 1],
      estado: hasta < hoy ? "cerrado" : desde <= hoy ? "en_curso" : "futuro",
      prima,
      requisito,
      falta,
      negocios,
      negociosFaltan,
      cumple: falta === 0 && negociosFaltan === 0,
    };
  });
}

/** Con las pólizas NUEVAS adjuntas (PDF), por inicio de vigencia. */
export function avanceBono(polizas: PolizaAdjunta[], ramo: RamoBono, anio: number, hoy: string, beta: boolean): AvanceTrimestre[] {
  const movs = polizas
    .filter((p) => p.ramo === ramo && p.tipo === "nueva" && p.moneda === "MN")
    .map((p) => ({ fecha: p.inicio, prima: p.prima_neta }));
  return avanceDe(movs, ramo, anio, hoy, beta);
}

/**
 * Con el reporte de prima pagada de AXA (pólizas que terminan en 00), por fecha en que se aplicó
 * el pago: es como AXA mide el bono. Las notas de crédito ya vienen restando. Las reexpedidas no cuentan.
 */
export function avanceBonoReporte(pagos: PagoNuevoAxa[], ramo: RamoBono, anio: number, hoy: string, beta: boolean): AvanceTrimestre[] {
  const movs = pagos.filter((p) => p.ramo === ramo && p.moneda === "MN" && !p.reexpedida).map((p) => ({ fecha: p.dia, prima: p.prima }));
  return avanceDe(movs, ramo, anio, hoy, beta);
}

/** Prima pagada de pólizas nuevas por mes (12 valores) según el reporte de AXA. */
export function mensualReporte(pagos: PagoNuevoAxa[], ramo: RamoBono, anio: number): number[] {
  const meses = Array<number>(12).fill(0);
  for (const p of pagos) {
    if (p.ramo !== ramo || p.moneda !== "MN" || p.reexpedida || !p.dia.startsWith(`${anio}-`)) continue;
    meses[Number(p.dia.slice(5, 7)) - 1] += p.prima;
  }
  return meses.map((v) => Math.round(v));
}

/** Pólizas 00 del reporte en el año (las reexpedidas van marcadas y no suman), para revisarlas. */
export function polizasReporte(
  pagos: PagoNuevoAxa[],
  ramo: RamoBono,
  anio: number,
): { poliza: string; dia: string; vigor: string | null; prima: number; trimestre: number; reexpedida: boolean }[] {
  return pagos
    .filter((p) => p.ramo === ramo && p.moneda === "MN" && p.dia.startsWith(`${anio}-`))
    .map((p) => ({ poliza: p.poliza, dia: p.dia, vigor: p.vigor, prima: Math.round(p.prima), trimestre: Math.ceil(Number(p.dia.slice(5, 7)) / 3), reexpedida: p.reexpedida }))
    .sort((a, b) => a.dia.localeCompare(b.dia));
}

/** El trimestre que va en curso (o el último del año si el año ya pasó). */
export function trimestreEnCurso(avance: AvanceTrimestre[]): AvanceTrimestre {
  return avance.find((a) => a.estado === "en_curso") ?? avance.find((a) => a.estado === "futuro") ?? avance[avance.length - 1];
}

/** Número de póliza comparable: sin espacios, guiones ni minúsculas. */
export function normalizarPoliza(n: string): string {
  return n.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Asegurados nuevos de cada póliza NUEVA adjunta (PDF) del ramo, por número de póliza normalizado. */
export function aseguradosPorPoliza(polizas: PolizaAdjunta[], ramo: RamoBono): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of polizas) {
    if (p.ramo !== ramo || p.tipo !== "nueva") continue;
    const k = normalizarPoliza(p.numero ?? "");
    if (k) m.set(k, p.asegurados_nuevos || p.asegurados_total || 0);
  }
  return m;
}

/** Asegurados del PDF de esa póliza (null si no adjuntaste su PDF). Acepta que el PDF traiga el número con prefijo. */
export function buscarAsegurados(mapa: Map<string, number>, poliza: string): number | null {
  const k = normalizarPoliza(poliza);
  if (mapa.has(k)) return mapa.get(k) ?? null;
  for (const [clave, n] of mapa) if (k.length >= 6 && clave.endsWith(k)) return n;
  return null;
}

export interface AseguradosTrimestre {
  /** Asegurados nuevos de las pólizas del trimestre que tienen PDF. */
  asegurados: number;
  /** Pólizas del trimestre con PDF adjunto. */
  conPdf: number;
  /** Pólizas nuevas del trimestre (sin reexpedidas). */
  polizas: number;
}

/** Asegurados nuevos por trimestre de PAGO: cada póliza una vez, en el trimestre de su primer pago del año. */
export function aseguradosPorTrimestre(lista: ReturnType<typeof polizasReporte>, mapa: Map<string, number>): AseguradosTrimestre[] {
  const r = [1, 2, 3, 4].map(() => ({ asegurados: 0, conPdf: 0, polizas: 0 }));
  const vistas = new Set<string>();
  for (const p of lista) {
    if (p.reexpedida || vistas.has(p.poliza)) continue;
    vistas.add(p.poliza);
    const t = r[p.trimestre - 1];
    t.polizas++;
    const n = buscarAsegurados(mapa, p.poliza);
    if (n !== null) {
      t.conPdf++;
      t.asegurados += n;
    }
  }
  return r;
}

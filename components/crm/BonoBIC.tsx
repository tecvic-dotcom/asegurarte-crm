"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@iconify/react";
import { crmAdjuntas, crmBonoAxa, ErrorCRM } from "@/lib/api";
import { hoyLocal } from "@/lib/fechas";
import { porPeriodo } from "@/lib/adjuntas-reglas";
import {
  BANDA_INICIAL,
  aseguradosPorPoliza,
  aseguradosPorTrimestre,
  avanceBono,
  avanceBonoReporte,
  buscarAsegurados,
  mensualReporte,
  polizasReporte,
  trimestreEnCurso,
  type AseguradosTrimestre,
  type AvanceTrimestre,
  type RamoBono,
} from "@/lib/bono-bic";
import type { PagoNuevoAxa, PolizaAdjunta } from "@/lib/types";
import { AvisoMigracion } from "./panel/AvisoMigracion";
import { dinero } from "./panel/formato";

const RAMOS: RamoBono[] = ["gmm", "vida"];
const NOMBRE_CORTO: Record<RamoBono, string> = { gmm: "Gastos médicos", vida: "Vida individual" };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** 2026-11-15 → "15 nov 2026" */
function fechaCorta(f: string): string {
  return `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]} ${f.slice(0, 4)}`;
}

function leerBeta(): boolean {
  try {
    return window.localStorage.getItem("bono_beta") === "1";
  } catch {
    return false;
  }
}

function textoBono(
  avances: Record<RamoBono, AvanceTrimestre[]>,
  anio: number,
  beta: boolean,
  corteGmm: string | null,
  asegGmm: AseguradosTrimestre[] | null,
): string {
  const t: string[] = [`*Clara · Bono AXA (BIC ${anio}) · primera banda*`, beta ? "Agente Beta" : "Agente No Beta", ""];
  for (const r of RAMOS) {
    const b = BANDA_INICIAL[r];
    t.push(`*${b.nombre}*`);
    for (const a of avances[r]) {
      const estado = a.estado === "cerrado" ? "cerrado" : a.estado === "en_curso" ? "en curso" : "por venir";
      const ag = r === "gmm" && asegGmm ? asegGmm[a.trimestre - 1] : null;
      const extra =
        r === "vida"
          ? ` · ${a.negocios}/${b.negociosNuevos} negocios nuevos`
          : ag && ag.polizas
            ? ` · ${ag.asegurados} asegurados nuevos${ag.conPdf < ag.polizas ? ` (${ag.conPdf} de ${ag.polizas} pólizas con PDF)` : ""}`
            : "";
      t.push(`• ${a.etiqueta} (${a.meses}, ${estado}): ${dinero(a.prima)} de ${dinero(a.requisito)}${extra} → ${a.cumple ? "banda alcanzada ✅" : `faltan ${dinero(a.falta)}${r === "vida" && a.negociosFaltan ? ` y ${a.negociosFaltan} negocios` : ""}`}`);
    }
    t.push("");
  }
  t.push(
    corteGmm
      ? `_Gastos médicos: reporte de prima pagada de AXA al ${fechaCorta(corteGmm)} (pólizas que terminan en 00, por fecha de pago aplicado). Vida: pólizas nuevas adjuntas, por inicio de vigencia._`
      : "_Prima neta de pólizas nuevas adjuntas, por inicio de vigencia. El bono real usa prima neta pagada y aplicada._",
  );
  return t.join("\n");
}

/**
 * Bono AXA (BIC 2026): cuánta prima neta nueva llevas por trimestre en Gastos médicos y Vida
 * individual, y cuánto te falta para la primera banda de bono de cada ramo.
 */
export function BonoBIC() {
  const [polizas, setPolizas] = useState<PolizaAdjunta[] | null>(null);
  const [reporte, setReporte] = useState<{ filas: PagoNuevoAxa[]; corte: string | null; falta: string | null }>({ filas: [], corte: null, falta: null });
  const [error, setError] = useState<Error | null>(null);
  const [beta, setBeta] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const hoy = hoyLocal();
  const anio = Number(hoy.slice(0, 4));

  useEffect(() => {
    // El reporte de AXA es opcional: si falla, la pestaña sigue con las pólizas adjuntas.
    crmBonoAxa().then(
      (d) => setReporte({ filas: d.filas, corte: d.corte, falta: d.falta }),
      () => undefined,
    );
    crmAdjuntas().then(
      (d) => {
        setBeta(leerBeta());
        setPolizas(d.polizas);
      },
      (e: unknown) => setError(e as Error),
    );
  }, []);

  function cambiarBeta(valor: boolean) {
    setBeta(valor);
    try {
      window.localStorage.setItem("bono_beta", valor ? "1" : "0");
    } catch {
      /* sin almacenamiento: queda solo en esta visita */
    }
  }

  // Gastos médicos sale del reporte de AXA en cuanto hay pagos cargados; Vida, de las pólizas adjuntas.
  const gmmReporte = reporte.filas.some((p) => p.ramo === "gmm");
  // Último pago de póliza nueva y hasta dónde llega el reporte (puede haber renovaciones pagadas después).
  const ultimaNueva = gmmReporte ? reporte.filas.filter((p) => p.ramo === "gmm" && !p.reexpedida).reduce((m, p) => (p.dia > m ? p.dia : m), "") : "";
  const corteGmm = gmmReporte ? (reporte.corte && reporte.corte > ultimaNueva ? reporte.corte : ultimaNueva) || null : null;
  const avances = useMemo(
    () => ({
      gmm: gmmReporte ? avanceBonoReporte(reporte.filas, "gmm", anio, hoy, beta) : avanceBono(polizas ?? [], "gmm", anio, hoy, beta),
      vida: avanceBono(polizas ?? [], "vida", anio, hoy, beta),
    }),
    [polizas, reporte, gmmReporte, anio, hoy, beta],
  );
  const mensual = useMemo(
    () =>
      Object.fromEntries(
        RAMOS.map((r) => [r, r === "gmm" && gmmReporte ? mensualReporte(reporte.filas, "gmm", anio) : porPeriodo(polizas ?? [], anio, r, "mes").map((f) => f.primaNueva)]),
      ) as Record<RamoBono, number[]>,
    [polizas, reporte, gmmReporte, anio],
  );
  const listaGmm = useMemo(() => (gmmReporte ? polizasReporte(reporte.filas, "gmm", anio) : []), [reporte, gmmReporte, anio]);
  // Asegurados nuevos: del PDF adjunto con el mismo número de póliza, por trimestre de pago.
  const mapaAseg = useMemo(() => aseguradosPorPoliza(polizas ?? [], "gmm"), [polizas]);
  const asegGmm = useMemo(() => (gmmReporte ? aseguradosPorTrimestre(listaGmm, mapaAseg) : null), [gmmReporte, listaGmm, mapaAseg]);

  if (error instanceof ErrorCRM && error.migracion) {
    return <AvisoMigracion onListo={() => window.location.reload()} archivo={error.archivo} que="tu pestaña de Pólizas" />;
  }
  if (error) return <p className="glass rounded-2xl p-5 text-center text-sm text-ink-soft">{error.message}</p>;
  if (!polizas) return <div className="h-40 animate-pulse rounded-2xl bg-bg-3/70" aria-label="Clara está calculando tu bono" />;

  const actual = trimestreEnCurso(avances.gmm);

  return (
    <article className="clara-imprimible space-y-4">
      <header className="glass rounded-2xl p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">Bono AXA · BIC {anio} · primera banda</p>
        <h3 className="font-display text-xl text-ink">
          Lo que te falta por trimestre ({actual.etiqueta} · {actual.meses} va {actual.estado === "en_curso" ? "en curso" : actual.estado === "cerrado" ? "cerrado" : "por venir"})
        </h3>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ink-soft">Tu segmento en AXA:</span>
          {[false, true].map((b) => (
            <button
              key={String(b)}
              type="button"
              aria-pressed={beta === b}
              onClick={() => cambiarBeta(b)}
              className={`min-h-[36px] rounded-lg border px-3 text-xs ${beta === b ? "border-brand-2 bg-brand/15 font-semibold text-ink" : "border-line bg-glass text-ink-mute hover:text-ink"}`}
            >
              {b ? "Beta (menos de 36 meses)" : "No Beta (más de 36 meses)"}
            </button>
          ))}
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(textoBono(avances, anio, beta, corteGmm, asegGmm));
                setCopiado(true);
                setTimeout(() => setCopiado(false), 2500);
              } catch {
                /* sin portapapeles */
              }
            }}
            className="btn-ghost ml-auto px-3 py-2 text-xs"
          >
            <Icon icon={copiado ? "flat-color-icons:ok" : "flat-color-icons:document"} width={16} aria-hidden /> {copiado ? "¡Copiado!" : "Copiar"}
          </button>
          <button type="button" onClick={() => window.print()} className="btn-ghost px-3 py-2 text-xs">
            <Icon icon="flat-color-icons:print" width={16} aria-hidden /> PDF
          </button>
        </div>
      </header>

      {/* Lo grande: cuánto falta en el trimestre que va */}
      <div className="grid gap-3 md:grid-cols-2">
        {RAMOS.map((r) => {
          const a = trimestreEnCurso(avances[r]);
          const b = BANDA_INICIAL[r];
          return (
            <section
              key={r}
              className="glass-strong rounded-2xl border-2 p-5 text-center"
              style={{ borderColor: `color-mix(in srgb, ${a.cumple ? "var(--green)" : "var(--amber)"} 70%, transparent)` }}
            >
              <p className="text-sm font-semibold uppercase tracking-wide text-ink-soft">
                {NOMBRE_CORTO[r]} · {a.etiqueta} ({a.meses})
              </p>
              {a.cumple ? (
                <p className="mt-2 text-4xl font-extrabold leading-tight sm:text-5xl" style={{ color: "var(--green)" }}>
                  ¡Banda alcanzada!
                </p>
              ) : (
                <>
                  <p className="mt-2 text-sm text-ink-soft">Te faltan de prima neta nueva</p>
                  <p className="text-5xl font-extrabold leading-none tabular-nums sm:text-6xl" style={{ color: "var(--amber)" }}>
                    {dinero(a.falta)}
                  </p>
                  {r === "vida" && a.negociosFaltan > 0 && (
                    <p className="mt-2 text-2xl font-extrabold" style={{ color: "var(--amber)" }}>
                      y {a.negociosFaltan} negocio{a.negociosFaltan === 1 ? "" : "s"} nuevo{a.negociosFaltan === 1 ? "" : "s"} de {dinero(b.primaPorNegocio)}+
                    </p>
                  )}
                </>
              )}
              <p className="mt-3 text-sm text-ink-soft">
                Llevas <strong className="text-ink">{dinero(a.prima)}</strong> de <strong className="text-ink">{dinero(a.requisito)}</strong>
                {r === "vida" ? ` · ${a.negocios} de ${b.negociosNuevos} negocios nuevos` : ""}
                {r === "gmm" && asegGmm && asegGmm[a.trimestre - 1].conPdf > 0 ? (
                  <>
                    {" · "}
                    <strong className="text-ink">{asegGmm[a.trimestre - 1].asegurados}</strong> asegurados nuevos
                    {asegGmm[a.trimestre - 1].conPdf < asegGmm[a.trimestre - 1].polizas
                      ? ` (faltan ${asegGmm[a.trimestre - 1].polizas - asegGmm[a.trimestre - 1].conPdf} PDF)`
                      : ""}
                  </>
                ) : null}
              </p>
              <p className="mt-1 text-xs text-ink-mute">
                {r === "gmm" && corteGmm ? `Reporte de prima pagada de AXA al ${fechaCorta(corteGmm)}` : "Pólizas nuevas que adjuntaste (PDF)"}
              </p>
            </section>
          );
        })}
      </div>

      {/* Por trimestre, ramo por ramo */}
      {RAMOS.map((r) => {
        const b = BANDA_INICIAL[r];
        return (
          <section key={r} className="glass rounded-2xl p-4 sm:p-5">
            <h3 className="font-semibold text-ink">{b.nombre}</h3>
            <p className="text-xs text-ink-mute">
              Primera banda: {dinero(beta ? b.primaBeta : b.primaNoBeta)} de prima neta nueva en el trimestre
              {r === "vida" ? ` y ${b.negociosNuevos} negocios nuevos de ${dinero(b.primaPorNegocio)}+` : ""} · {b.pagina}
            </p>
            <p className="text-xs text-ink-mute">
              {r === "gmm" && corteGmm
                ? `Fuente: reporte de prima pagada de AXA al ${fechaCorta(corteGmm)} (pólizas que terminan en 00), por fecha de pago aplicado${ultimaNueva ? ` · última póliza nueva pagada el ${fechaCorta(ultimaNueva)}` : ""}.`
                : "Fuente: pólizas nuevas que adjuntaste en la pestaña Pólizas, por inicio de vigencia."}
              {r === "gmm" && !corteGmm && reporte.falta ? ` Para tomarlo del reporte de AXA falta correr ${reporte.falta} en Supabase.` : ""}
            </p>
            <div className="no-scrollbar mt-2 overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-ink-mute">
                    <th className="py-2 font-semibold">Trimestre</th>
                    <th className="py-2 text-right font-semibold">Prima neta nueva</th>
                    <th className="py-2 text-right font-semibold">Pide la banda</th>
                    {r === "vida" && <th className="py-2 text-right font-semibold">Negocios nuevos</th>}
                    {r === "gmm" && asegGmm && <th className="py-2 text-right font-semibold">Asegurados nuevos</th>}
                    <th className="py-2 text-right font-semibold">Te falta</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {avances[r].map((a) => (
                    <tr key={a.etiqueta} className="border-b border-line/60">
                      <td className="py-2 text-ink">
                        {a.etiqueta} <span className="text-xs text-ink-mute">{a.meses}{a.estado === "en_curso" ? " · en curso" : a.estado === "cerrado" ? " · cerrado" : ""}</span>
                      </td>
                      <td className="py-2 text-right text-ink">{dinero(a.prima)}</td>
                      <td className="py-2 text-right text-ink-soft">{dinero(a.requisito)}</td>
                      {r === "vida" && (
                        <td className="py-2 text-right text-ink-soft">
                          {a.negocios}/{b.negociosNuevos}
                        </td>
                      )}
                      {r === "gmm" && asegGmm && (
                        <td className="py-2 text-right text-ink">
                          {asegGmm[a.trimestre - 1].conPdf ? asegGmm[a.trimestre - 1].asegurados : "—"}
                          {asegGmm[a.trimestre - 1].conPdf < asegGmm[a.trimestre - 1].polizas && (
                            <span className="block text-[11px] text-ink-mute">
                              {asegGmm[a.trimestre - 1].polizas - asegGmm[a.trimestre - 1].conPdf} sin PDF
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-2 text-right text-base font-bold" style={{ color: a.cumple ? "var(--green)" : "var(--amber)" }}>
                        {a.cumple ? "✓ Alcanzada" : dinero(a.falta)}
                        {!a.cumple && r === "vida" && a.negociosFaltan > 0 && (
                          <span className="block text-xs font-semibold">+ {a.negociosFaltan} negocios</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {r === "gmm" && listaGmm.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-xs font-semibold text-ink-soft">
                  Ver las {listaGmm.filter((p) => !p.reexpedida).length} pólizas nuevas que cuentan en {anio}
                  {(() => {
                    const n = listaGmm.filter((p) => p.reexpedida).length;
                    return n ? ` (y ${n} reexpedida${n === 1 ? "" : "s"} que no cuenta${n === 1 ? "" : "n"})` : "";
                  })()}
                </summary>
                <div className="no-scrollbar mt-2 overflow-x-auto">
                  <table className="w-full min-w-[480px] text-xs">
                    <thead>
                      <tr className="border-b border-line text-left text-ink-mute">
                        <th className="py-1.5 font-semibold">Póliza</th>
                        <th className="py-1.5 font-semibold">Inicio de vigencia</th>
                        <th className="py-1.5 font-semibold">Pago aplicado</th>
                        <th className="py-1.5 text-right font-semibold">Trimestre</th>
                        <th className="py-1.5 text-right font-semibold">Asegurados</th>
                        <th className="py-1.5 text-right font-semibold">Prima neta</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      {listaGmm.map((p) => (
                        <tr key={`${p.poliza}-${p.dia}`} className={`border-b border-line/40 ${p.reexpedida ? "opacity-60" : ""}`}>
                          <td className="py-1.5 font-mono text-ink">
                            <span className={p.reexpedida ? "line-through" : ""}>{p.poliza}</span>
                            {p.reexpedida && <span className="ml-2 font-sans text-[11px] text-ink-mute">Reexpedida · no cuenta</span>}
                          </td>
                          <td className="py-1.5 text-ink-soft">{p.vigor ? fechaCorta(p.vigor) : "—"}</td>
                          <td className="py-1.5 text-ink-soft">{fechaCorta(p.dia)}</td>
                          <td className="py-1.5 text-right text-ink-soft">T{p.trimestre}</td>
                          <td className="py-1.5 text-right text-ink-soft">
                            {(() => {
                              const n = buscarAsegurados(mapaAseg, p.poliza);
                              return n === null ? <span className="text-ink-mute">sin PDF</span> : n;
                            })()}
                          </td>
                          <td className={`py-1.5 text-right text-ink ${p.reexpedida ? "line-through" : ""}`}>{dinero(p.prima)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-ink-mute">
              {b.reglas.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        );
      })}

      {/* Prima neta nueva por mes (el reporte base) */}
      <section className="glass rounded-2xl p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Prima neta nueva por mes · {anio}</h3>
        <p className="text-xs text-ink-mute">
          {corteGmm ? "Gastos médicos por fecha de pago aplicado (reporte de AXA); Vida por inicio de vigencia." : "Por inicio de vigencia, solo pólizas nuevas en pesos."}
        </p>
        <div className="no-scrollbar mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-mute">
                <th className="py-2 font-semibold">Ramo</th>
                {MESES.map((m) => (
                  <th key={m} className="py-2 text-right font-semibold capitalize">
                    {m}
                  </th>
                ))}
                <th className="py-2 text-right font-semibold">Año</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {RAMOS.map((r) => (
                <tr key={r} className="border-b border-line/60">
                  <td className="py-2 text-ink">{NOMBRE_CORTO[r]}</td>
                  {mensual[r].map((v, i) => (
                    <td key={i} className="py-2 text-right text-ink-soft">
                      {v ? dinero(v, true) : "—"}
                    </td>
                  ))}
                  <td className="py-2 text-right font-semibold text-ink">{dinero(mensual[r].reduce((s, v) => s + v, 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-ink-mute">
        {corteGmm && (
          <>
            En gastos médicos Clara suma la prima neta <strong className="text-ink">pagada y aplicada</strong> de las pólizas que terminan en 00 según el reporte de AXA
            (se actualiza cada vez que cargas el Excel). En Vida{" "}
          </>
        )}
        {corteGmm ? "suma" : "Clara suma"} la prima neta anual de las pólizas <strong className="text-ink">nuevas que adjuntaste</strong> en la pestaña Pólizas, por inicio de vigencia. El bono real de
        AXA usa la prima neta <strong className="text-ink">pagada y aplicada</strong> dentro del trimestre (si el cliente paga en parcialidades, solo cuenta lo pagado) y, en Vida,
        exige persistencia mínima de 67.5%. Úsalo como meta de venta; la tabla completa de porcentajes está en el BIC-2026.
      </p>
    </article>
  );
}

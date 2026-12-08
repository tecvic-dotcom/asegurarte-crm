import { exigirAdmin } from "@/lib/sesion-admin";
import { listarPrimasNuevas } from "@/lib/primas-nuevas";
import { isCloud } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Pagos de pólizas nuevas del reporte de AXA (Bono AXA de Clara). Sin nombres de clientes. Solo admin. */
export async function GET(req: Request): Promise<Response> {
  const puerta = exigirAdmin(req, "tu bono AXA");
  if ("respuesta" in puerta) return puerta.respuesta;
  try {
    return Response.json({ ...(await listarPrimasNuevas()), cloud: isCloud() });
  } catch (e) {
    console.error("[bono-axa]", e);
    return Response.json({ error: "No pude leer el reporte de AXA. Intenta de nuevo." }, { status: 500 });
  }
}

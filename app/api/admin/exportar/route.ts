import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { fail, NO_STORE } from "@/lib/http";
import { leerFiltros, reporteFiltrado } from "@/lib/datos";
import { libroAsistencia } from "@/lib/xlsx";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { error } = await exigir("admin");
  if (error) return error;
  const filtros = leerFiltros(req.nextUrl.searchParams);
  if (!filtros) return fail(400, "DATOS_INVALIDOS", "Filtros inválidos.");
  try {
    const { reporte, staff } = await reporteFiltrado(filtros);
    const buffer = await libroAsistencia(reporte, filtros.staffId ? staff.find((s) => s.id === filtros.staffId)?.display_name : undefined);
    const nombre = `jirka-asistencia_${filtros.desde}_${filtros.hasta}.xlsx`;
    return new Response(new Uint8Array(buffer), {
      headers: {
        ...NO_STORE,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${nombre}"`,
      },
    });
  } catch {
    return fail(500, "ERROR_INTERNO", "No pudimos generar el Excel.");
  }
}

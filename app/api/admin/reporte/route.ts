import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { leerFiltros, presentesAhora, reporteFiltrado } from "@/lib/datos";

export async function GET(req: NextRequest) {
  const { error } = await exigir("admin");
  if (error) return error;
  const filtros = leerFiltros(req.nextUrl.searchParams);
  if (!filtros) return fail(400, "DATOS_INVALIDOS", "Filtros inválidos.");
  try {
    const [{ reporte, staff }, presentes] = await Promise.all([reporteFiltrado(filtros), presentesAhora()]);
    return ok({
      reporte,
      presentes,
      trabajadores: staff.filter((s) => s.role === "employee").map((s) => ({ id: s.id, nombre: s.display_name, activo: s.active })),
    });
  } catch {
    return fail(500, "ERROR_INTERNO", "No pudimos generar el reporte.");
  }
}

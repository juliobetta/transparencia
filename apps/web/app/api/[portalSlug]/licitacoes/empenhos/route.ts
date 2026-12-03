import {
  getEmpenhosDoProcesso,
  TAMANHO_PAGINA_EMPENHOS_PROCESSO,
} from "@transparencia/db";
import { type NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

interface RouteParams {
  params: Promise<{ portalSlug: string }>;
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  const { portalSlug } = await params;
  if (!portalSlug) {
    return NextResponse.json(
      { error: "Portal não especificado." },
      { status: 400 },
    );
  }

  // Mesmo teto da rota `details`: 60 requisições por minuto por IP
  const ip = getClientIp(req);
  const rateLimit = checkRateLimit(`licitacao-empenhos:${ip}`, 60, 60 * 1000);
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "Muitas requisições consecutivas. Aguarde alguns instantes." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.resetInSeconds) },
      },
    );
  }

  const { searchParams } = new URL(req.url);
  const numero = searchParams.get("numero")?.trim();
  const empresaId = searchParams.get("empresaId")?.trim();
  const ano = Number.parseInt(searchParams.get("ano") ?? "", 10);
  const pagina = Number.parseInt(searchParams.get("pagina") ?? "1", 10);

  if (!numero || !empresaId || Number.isNaN(ano)) {
    return NextResponse.json(
      { error: "Informe numero, ano e empresaId." },
      { status: 400 },
    );
  }
  if (Number.isNaN(pagina) || pagina < 1) {
    return NextResponse.json({ error: "Página inválida." }, { status: 400 });
  }

  const resultado = await getEmpenhosDoProcesso(portalSlug, {
    ano,
    licitacaoNumero: numero,
    empresaId,
    limite: TAMANHO_PAGINA_EMPENHOS_PROCESSO,
    deslocamento: (pagina - 1) * TAMANHO_PAGINA_EMPENHOS_PROCESSO,
  });

  return NextResponse.json(resultado);
}

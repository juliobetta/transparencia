import {
  getEmpenhosDoProcesso,
  getPortalConfig,
  TAMANHO_PAGINA_EMPENHOS_PROCESSO,
} from "@transparencia/db";
import { type NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

interface RouteParams {
  params: Promise<{ portalSlug: string }>;
}

const TAMANHO_MAXIMO_TEXTO = 64;
const PAGINA_MAXIMA = 1000;
const ANO_MINIMO = 1990;
const ANO_MAXIMO = 2100;

const inteiroEstrito = (texto: string | null): number | null =>
  texto !== null && /^[0-9]{1,6}$/.test(texto.trim())
    ? Number.parseInt(texto, 10)
    : null;

export async function GET(req: NextRequest, { params }: RouteParams) {
  const { portalSlug } = await params;
  if (!portalSlug) {
    return NextResponse.json(
      { error: "Portal não especificado." },
      { status: 400 },
    );
  }

  // Mesmo teto da rota `details`: 60 requisições por minuto por IP (e por portal)
  const ip = getClientIp(req);
  const rateLimit = checkRateLimit(
    `licitacao-empenhos:${portalSlug}:${ip}`,
    60,
    60 * 1000,
  );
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
  const modalidade = searchParams.get("modalidade")?.trim() || null;
  const ano = inteiroEstrito(searchParams.get("ano"));
  const pagina = inteiroEstrito(searchParams.get("pagina") ?? "1");

  if (
    !numero ||
    !empresaId ||
    ano === null ||
    ano < ANO_MINIMO ||
    ano > ANO_MAXIMO
  ) {
    return NextResponse.json(
      { error: "Informe numero, ano e empresaId válidos." },
      { status: 400 },
    );
  }
  if (
    numero.length > TAMANHO_MAXIMO_TEXTO ||
    empresaId.length > TAMANHO_MAXIMO_TEXTO ||
    (modalidade?.length ?? 0) > TAMANHO_MAXIMO_TEXTO
  ) {
    return NextResponse.json(
      { error: "Número ou entidade grande demais." },
      { status: 400 },
    );
  }
  if (pagina === null || pagina < 1 || pagina > PAGINA_MAXIMA) {
    return NextResponse.json({ error: "Página inválida." }, { status: 400 });
  }

  try {
    const portal = await getPortalConfig(portalSlug);
    if (!portal) {
      return NextResponse.json(
        { error: "Portal não encontrado." },
        { status: 404 },
      );
    }

    const resultado = await getEmpenhosDoProcesso(portalSlug, {
      ano,
      licitacaoNumero: numero,
      empresaId,
      modalidade,
      limite: TAMANHO_PAGINA_EMPENHOS_PROCESSO,
      deslocamento: (pagina - 1) * TAMANHO_PAGINA_EMPENHOS_PROCESSO,
    });

    return NextResponse.json(resultado);
  } catch (_erro) {
    return NextResponse.json(
      { error: "Não foi possível carregar os empenhos agora." },
      { status: 500 },
    );
  }
}

import type {
  ComprasPncpDTO,
  ContratosLicitacoesTceDTO,
} from "@transparencia/db";
import type { RawContratosTceData } from "./loader-tce";

export interface ContratosTceViewModel {
  selectedYear: number;
  /** Com contratos marcados "a conferir" a tela mostra o pago com e sem eles; sem marcados, um só. */
  doisTotais: boolean;
  tce: ContratosLicitacoesTceDTO;
  /** Sem contratos no ano: a tela mostra "—" com a causa, nunca "R$ 0". */
  semContratos: boolean;
  semLicitacoes: boolean;
  completudeParcial: boolean;
  pncp: ComprasPncpDTO | null;
  semComprasPncp: boolean;
}

/** Só organiza o que o `@transparencia/db` entrega: nenhuma conta nova. */
export function buildContratosTceViewModel({
  selectedYear,
  tce,
  pncp,
}: RawContratosTceData & {
  tce: ContratosLicitacoesTceDTO;
}): ContratosTceViewModel {
  return {
    selectedYear,
    doisTotais: tce.totais.quantidadeValorAConferir > 0,
    tce,
    semContratos: tce.totais.quantidadeContratos === 0,
    semLicitacoes: tce.totais.quantidadeLicitacoes === 0,
    completudeParcial: tce.completude.parcial,
    pncp,
    semComprasPncp: pncp !== null && pncp.totais.quantidadeCompras === 0,
  };
}

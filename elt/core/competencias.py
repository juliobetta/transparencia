"""Competências mensais no formato AAAAMM, o mesmo da CNES e da atualização mensal da MSC."""


def parse_competencias(valores: list[int]) -> list[tuple[int, int]]:
    """Competências AAAAMM (o formato da CNES) em pares (ano, mês), ordenados e sem repetição; mês inválido é erro."""
    pares: set[tuple[int, int]] = set()
    for valor in valores:
        ano, mes = divmod(int(valor), 100)
        if not 1000 <= ano <= 9999 or not 1 <= mes <= 12:
            raise ValueError(f"Competência inválida: {valor} (use AAAAMM, com mês de 01 a 12)")
        pares.add((ano, mes))
    return sorted(pares)

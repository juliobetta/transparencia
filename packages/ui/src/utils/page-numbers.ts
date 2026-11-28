/** Números de página a mostrar (1-based); texto no lugar de um número marca reticências. */
export function getPageNumbers(
  totalPages: number,
  currentPage: number,
): (number | string)[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  return [
    1,
    ...(currentPage > 3 ? ["ellipsis-start"] : []),
    ...Array.from({ length: end - start + 1 }, (_, i) => start + i),
    ...(currentPage < totalPages - 2 ? ["ellipsis-end"] : []),
    totalPages,
  ];
}

import { AlertBox } from "@transparencia/ui";

/** Aviso de que o Siconfi não traz o RGF mais recente da cidade; o texto vem de `getAvisoRgfAusente`. */
export function AvisoRgfAusente({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <AlertBox type="info" title="RGF mais recente ainda não publicado">
      {texto}
    </AlertBox>
  );
}

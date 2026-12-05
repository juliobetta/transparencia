import { fireEvent, render, screen } from "@testing-library/react";
import { type MultiSelectOption, Sidebar } from "@transparencia/ui";
import { describe, expect, it, vi } from "vitest";
import { EntidadeSelectCompact } from "./entidade-select-compact";

vi.mock("next/navigation", () => ({
  usePathname: () => "/porciuncula-rj",
}));

describe("EntidadeSelectCompact Component", () => {
  const mockEntidades: MultiSelectOption[] = [
    { id: "1", nome: "PREFEITURA MUNICIPAL" },
    { id: "2", nome: "FUNDO MUNICIPAL DE SAÚDE" },
    { id: "3", nome: "CÂMARA MUNICIPAL" },
  ];

  it("deve renderizar o gatilho no estado consolidado padrão", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={[]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    expect(trigger).toBeDefined();
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Todos os órgãos")).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("deve incluir o texto visível do gatilho no nome acessível", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["2"]}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: /^Fundo Municipal de Saúde, escolher órgãos do município$/i,
      }),
    ).toBeDefined();
  });

  it("deve renderizar o nome amigável quando 1 entidade estiver selecionada", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["2"]}
      />,
    );

    expect(screen.getByText("Fundo Municipal de Saúde")).toBeDefined();
  });

  it("deve renderizar a contagem quando múltiplas entidades estiverem selecionadas", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1", "2"]}
      />,
    );

    expect(screen.getByText("2 órgãos")).toBeDefined();
  });

  it("deve abrir o popover com role='dialog' e aria-modal='true' ao clicar no gatilho", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={[]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Órgãos do município")).toBeDefined();
    expect(screen.getByRole("button", { name: "Marcar todos" })).toBeDefined();
  });

  it("deve fechar o popover ao pressionar Escape", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={[]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeDefined();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("deve fechar o popover ao clicar fora via pointerdown", () => {
    render(
      <div>
        <div data-testid="outside">Fora</div>
        <EntidadeSelectCompact
          entidades={mockEntidades}
          selectedEntidades={[]}
        />
      </div>,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeDefined();

    fireEvent.pointerDown(screen.getByTestId("outside"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("deve acionar onChange com array vazio ao clicar em Marcar todos", () => {
    const handleChange = vi.fn();
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1"]}
        onChange={handleChange}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const consolidadoBtn = screen.getByRole("button", {
      name: "Marcar todos",
    });
    fireEvent.click(consolidadoBtn);

    expect(handleChange).toHaveBeenCalledWith([]);
  });

  it("deve alternar a entidade selecionada ao clicar no checkbox", () => {
    const handleChange = vi.fn();
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1"]}
        onChange={handleChange}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    // Clicar na entidade 2 (adicionar ao filtro)
    const entidade2Btn = screen.getByRole("checkbox", {
      name: /fundo municipal de saúde/i,
    });
    fireEvent.click(entidade2Btn);

    expect(handleChange).toHaveBeenCalledWith(["1", "2"]);
  });

  it("deve desmarcar uma entidade já selecionada", () => {
    const handleChange = vi.fn();
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1", "2"]}
        onChange={handleChange}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const entidade1Btn = screen.getByRole("checkbox", {
      name: /prefeitura municipal/i,
    });
    fireEvent.click(entidade1Btn);

    expect(handleChange).toHaveBeenCalledWith(["2"]);
  });

  it("deve selecionar exclusivamente uma entidade ao clicar no botão de texto/label ('Apenas Esta')", () => {
    const handleChange = vi.fn();
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1", "2"]}
        onChange={handleChange}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const labelBtn = screen.getByRole("button", {
      name: /selecionar apenas fundo municipal de saúde/i,
    });
    fireEvent.click(labelBtn);

    expect(handleChange).toHaveBeenCalledWith(["2"]);
  });

  it("deve selecionar exclusivamente uma entidade a partir do estado consolidado ao clicar no label", () => {
    const handleChange = vi.fn();
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={[]}
        onChange={handleChange}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const labelBtn = screen.getByRole("button", {
      name: /selecionar apenas câmara municipal/i,
    });
    fireEvent.click(labelBtn);

    expect(handleChange).toHaveBeenCalledWith(["3"]);
  });

  it("deve segregar cada opção em container role='group' com dois botões irmãos e indicador 'apenas'", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1"]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const group = screen.getByRole("group", { name: "Prefeitura Municipal" });
    expect(group).toBeDefined();

    const buttons = group.querySelectorAll("button");
    expect(buttons.length).toBe(2);

    const checkbox = screen.getByRole("checkbox", {
      name: /prefeitura municipal/i,
    });
    const label = screen.getByRole("button", {
      name: /selecionar apenas prefeitura municipal/i,
    });

    expect(checkbox).toBeDefined();
    expect(label).toBeDefined();
    expect(label.textContent).toContain("apenas");
    expect(checkbox.classList.contains("focus-visible:ring-1")).toBe(true);
    expect(checkbox.classList.contains("min-h-[32px]")).toBe(true);
    expect(label.classList.contains("focus-visible:ring-1")).toBe(true);
    expect(checkbox.querySelector("button")).toBeNull();
    expect(label.querySelector("button")).toBeNull();
  });

  it("deve desativar o gatilho quando disabled ou sem entidades", () => {
    render(
      <EntidadeSelectCompact
        entidades={[]}
        selectedEntidades={[]}
        disabled={true}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    expect(trigger.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Nenhum órgão")).toBeDefined();
  });

  it("deve renderizar os itens de entidade com role='checkbox' e aria-checked correto", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["1"]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes.length).toBe(3);

    expect(checkboxes[0].getAttribute("aria-checked")).toBe("true");
    expect(checkboxes[1].getAttribute("aria-checked")).toBe("false");
    expect(checkboxes[2].getAttribute("aria-checked")).toBe("false");
  });

  it("deve exibir o resumo do escopo atual no cabeçalho do popover", () => {
    const { rerender } = render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={[]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    expect(
      screen.getAllByText("Todos selecionados").length,
    ).toBeGreaterThanOrEqual(1);

    rerender(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["2"]}
      />,
    );
    expect(screen.getByText("1 de 3 selecionados")).toBeDefined();
  });

  it("deve interromper a propagação do evento ao pressionar Escape", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={[]}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /escolher órgãos do município/i,
    });
    fireEvent.click(trigger);

    const escapeEvent = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    const stopPropagationSpy = vi.spyOn(escapeEvent, "stopPropagation");

    fireEvent(document, escapeEvent);

    expect(stopPropagationSpy).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("deve filtrar IDs órfãos vindos da URL sem corromper a contagem ou o rótulo", () => {
    render(
      <EntidadeSelectCompact
        entidades={mockEntidades}
        selectedEntidades={["999", "888", "777"]}
      />,
    );

    // Como nenhum ID existe em entidades, deve ser tratado como todos os órgãos (sem filtro válido)
    expect(screen.getByText("Todos os órgãos")).toBeDefined();
  });
});

describe("Sidebar mobileHeaderRightSlot Integration", () => {
  it("deve renderizar o slot de cabeçalho móvel dentro do Top Header Móvel da Sidebar", () => {
    render(
      <Sidebar
        portalName="Porciúncula"
        portalSlug="porciuncula-rj"
        mobileHeaderRightSlot={
          <span data-testid="custom-mobile-header-slot">Gatilho Entidade</span>
        }
      />,
    );

    const slotElement = screen.getByTestId("custom-mobile-header-slot");
    expect(slotElement).toBeDefined();
    expect(slotElement.textContent).toBe("Gatilho Entidade");
  });
});

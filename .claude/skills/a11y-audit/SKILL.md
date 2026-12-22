---
name: a11y-audit
description: "Use when checking whether a Comunique screen or the extension is accessible: contrast of a color pair, keyboard and focus, screen reader labels, target size, ARIA patterns, WCAG 2.2 doubts, or an axe-core failure in the e2e."
---

> **No Comunique valem antes:** `CLAUDE.md`, `DESIGN.md`, `docs/glossario.md` (quando existir) e português do Brasil sem emojis. Origem, licença e o que mudou: `.claude/skills/LEIA-ME.md`.

# Acessibilidade no Comunique

O que vale como prova é o **e2e**: axe-core (`wcag2a`/`wcag2aa`, nada `serious` ou `critical`), contraste no claro e no escuro (texto 4,5:1, grande 3:1, borda de campo 3:1) e 320 px sem rolar para o lado. A tela é montada em JavaScript, então ler só o HTML não enxerga quase nada dela. Os scripts daqui são um atalho para uma dúvida rápida.

## Passo a passo

1. Olhe a tela nova com `references/testing-checklist.md` (teclado, leitor de tela, visual, movimento, formulários).
2. Componente com teclado próprio (abas, menu, combobox, janela): confira em `references/aria-patterns.md`. Prefira o nativo (`dialog`, `popover`, `details`, `button`).
3. Cor nova: meça o par nos dois temas com o script abaixo.
4. Dúvida de regra: `references/wcag-quick-ref.md` e `references/wcag-22-new-criteria.md`.
5. Corrija a causa e rode o e2e. Achado que o e2e não pega vira teste.

## Scripts (só leem arquivos; na raiz do repositório)

```bash
python3 -I .claude/skills/a11y-audit/scripts/contrast_checker.py "#18774E" "#FAF7F1"
python3 -I .claude/skills/a11y-audit/scripts/contrast_checker.py --suggest "#18774E"
python3 -I .claude/skills/a11y-audit/scripts/a11y_scanner.py index.html --severity critical,serious
```

- `contrast_checker.py --batch estilo.css` **não entende `var(--token)`**: pegue os valores no `:root` e meça o par.
- `a11y_scanner.py` só vê HTML parado e procura padrões de texto. Trate cada achado como pista e confirme na tela.

## Armadilhas daqui

- Cor nunca diz a situação sozinha: sempre com texto (ou `.so-leitor`).
- Botão só com ícone precisa de nome (`aria-label`); ícone de enfeite leva `aria-hidden="true"`.
- A lista redesenha sozinha: o foco tem de voltar ao mesmo botão.
- Barra de baixo no celular e cabeçalho não podem cobrir o elemento com foco (2.4.11).
- Toque: 44 px com `pointer: coarse`; o mínimo da WCAG AA é 24 px.

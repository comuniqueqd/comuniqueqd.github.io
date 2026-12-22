# Skills do Comunique

Guias que o Claude lê quando o assunto aparece. Não fazem parte do app e nenhuma tela usa. Cada uma é uma **cópia fixa** de uma versão lida arquivo por arquivo em 22/12/2026: não atualiza sozinha. Para atualizar, ler a versão nova inteira antes, scripts inclusive.

**Quem manda:** pedido do Lopes, depois `CLAUDE.md`, `DESIGN.md` e `docs/glossario.md`, depois a skill. Todas as de fora têm esse aviso no começo.

## Nossas

| Skill | Para quê |
|---|---|
| `dados-do-comunique` | o que cada número significa, de onde sai e onde engana |
| `varredura-comunique` | revisão do app com o time de especialistas |

## De fora (todas com licença MIT)

| Skill | Para quê | Origem e versão | O que mudou na cópia |
|---|---|---|---|
| `supabase-postgres-best-practices` | consultas, índices, permissões | [supabase/agent-skills](https://github.com/supabase/agent-skills) `c9be0e9` | saíram os arquivos de quem escreve a skill |
| `database-schema-designer` | desenho de tabelas e relações | [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills) `40b19f3` | saíram geradores, dados de exemplo e ferramentas que não usamos; descrição nova |
| `tufte` | gráficos claros | [aref-vc/tufte-claude-skill](https://github.com/aref-vc/tufte-claude-skill) `a145acf` | saíram PDF, imagens, páginas de exemplo e o modelo em React |
| `web-design-guidelines` | revisão de interface | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) `18e8440` | saiu o passo que baixa atualização da internet |
| `ux-heuristics` | facilidade de uso | [wondelai/skills](https://github.com/wondelai/skills) `a060189` | links de compra sem o código de afiliado |
| `refactoring-ui` | hierarquia, espaço, cor | o mesmo | o mesmo |
| `microinteractions` | detalhes de botões e avisos | o mesmo | o mesmo |
| `a11y-audit` | acessibilidade | [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills) `40b19f3` | guia reescrito: o original citava comandos que não existem e errava uma regra da WCAG 2.2; saíram as partes de React, Vue, Angular e CI. Os dois scripts só leem arquivos |
| `supply-demand-balance` | equilíbrio entre entregadores e pedidos | [RefoundAI/lenny-skills](https://github.com/RefoundAI/lenny-skills) `13598cc` | só o guia, sem os arquivos de citações; descrição nova |
| `retention-engagement` | quem para de rodar ou de chamar | o mesmo | o mesmo |
| `user-onboarding-activation` | primeiros passos de quem entra | o mesmo | o mesmo |

Direitos: a licença vem junto na pasta quando o repositório de origem tem o arquivo; Vercel e Lenny declaram MIT no README. Nas três da Lenny, as citações são dos convidados do Lenny's Podcast, usadas com crédito.

## Ficaram de fora

gstack, aakashg/pm-claude-skills, PunkMetrics, AntV (manda os dados do gráfico para um servidor de fora), o resto da alirezarezvani e as da Lenny que repetem o plugin de gestão de produto.

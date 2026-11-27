# surfacent: a API do zero (rascunho)

Escrita a partir de casos de uso, sem herdar decisões da implementação atual. São duas listas: **atributos** (como se aplica) e **variáveis** (como se lê). O surfacent não tem classes próprias.

## Princípios

1. **O elemento diz o que é, e o surfacent pinta.** Cada aspecto é um atributo `data-<aspecto>`.
2. **Tudo é relativo ao contexto.** Um valor se mede a partir do ancestral mais próximo com o mesmo atributo.
3. **O atributo vence.** O que um aspecto controla (fundo, tinta, linhas, sombra, raio, tamanho do texto) nenhuma classe sobrescreve. Migrar é adicionar atributos.
4. **Estados e breakpoints ficam no próprio atributo**, com os prefixos do Tailwind: `data-surface="flat md:sunken aria-selected:raised"`.
5. **O que o surfacent pinta não tem nome público.** Só se expõe o que um componente precisa escrever.
6. **Valor inválido não passa calado.** Uma classe errada some sem aviso; um atributo errado é apontado no build.

## Sintaxe

```
data-<aspecto>="<valor> <prefixo>:<valor> …"
```

- **Valor:** uma palavra. O que ajusta o valor entra como sufixo, com hífen: `raised-2`, `red-tint`, `caption-muted`.
- **Prefixo:** qualquer variante do Tailwind, inclusive empilhada: `md:`, `hover:`, `aria-selected:`, `aria-[current=page]:`, `data-[state=open]:`, `group-hover:`, `md:aria-selected:`. Também as `@custom-variant` do projeto.
- **Os tokens com o mesmo prefixo formam o valor daquela situação.** Aspectos de um valor só aceitam um token por situação; `data-response`, que é um conjunto, aceita vários: `hover press md:hover`.
- **Cada situação tem o valor inteiro.** O que ela não diz volta ao padrão: em `data-surface="raised-2 hover:raised"`, o hover tem um passo, não dois.
- **Sem valor em repouso, só prefixos** (`data-color="aria-checked:accent"`), o elemento fica com o que vem do contexto até a situação acontecer.
- **Duas situações ao mesmo tempo:** vence a que o Tailwind aplicaria por último. Para ser explícito, empilhe os prefixos: `md:aria-selected:raised`.
- O CSS só é gerado para as combinações que aparecem no código.

## Atributos

| Atributo | Valores | Sufixos | Relativo a |
| --- | --- | --- | --- |
| `data-surface` | `raised`, `flat`, `sunken`, `ground` | `-2`, `-3`, só com `raised` e `sunken` | o tom da superfície onde está |
| `data-color` | `accent`, `neutral`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose` | `-tint`, com todos menos `neutral` | a luz onde está |
| `data-response` | `hover`, `focus`, `press`, que combinam | — | o nível onde o elemento repousa |
| `data-corner` | `concentric`, `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `pill` | — | o raio da forma onde está |
| `data-density` | `tighter`, `tight`, `same`, `loose`, `looser` | — | a densidade da região |
| `data-text` | `display`, `figure`, `title`, `heading`, `body`, `prose`, `caption`, e as tintas sozinhas: `muted`, `faint` | `-muted`, `-faint` | o papel e a tinta em volta |

- `body` é o texto do app, que o `<body>` já tem. `prose` é para parágrafos.
- Uma tinta sozinha (`muted`) mantém o papel em volta.
- `data-response` move o elemento a partir de onde ele repousa, em frações de passo ajustadas para o app inteiro. Um prefixo como `hover:` troca o valor. Para reagir ao ponteiro, o caminho é `data-response`; `hover:` serve para trocar outra coisa no hover, como a cor.

## Cantos concêntricos

`concentric` segue a curva da forma onde está (o ancestral mais próximo com `data-corner`), para que os cantos fiquem paralelos:

```
raio = max(raio da forma − padding da forma, raio da forma × corner-min)
```

- **O padding vem das classes de padding do Tailwind** na forma: `p-*`, `px-*`, `py-*` e as de um lado (`pt-*`, `ps-*`…), com variantes e valores arbitrários (`md:p-6`, `p-[10px]`). Conta o maior lado. O plugin lê essas classes no build; elas são do Tailwind, então o surfacent continua sem classes.
- Padding em `style` ou em CSS próprio não conta, porque no build só se vê o que está nas classes. A toolbar confere em runtime e avisa.
- Um wrapper com padding entre duas formas leva `data-corner="concentric"`, senão o padding dele não conta. Sem pintura, o raio dele não aparece.
- Longe da borda a curva não faz sentido, e vale o mínimo: `corner-min` × o raio da forma.
- Qualquer outro valor é um raio próprio, e as formas dentro seguem ele. Uma forma no topo da página segue o raio base, sem padding.

```html
<!-- raio base 12px -->
<article data-surface="raised" data-corner="1" class="p-1">  <!-- 12px, padding 4px -->
  <img data-corner="concentric" …>                              <!-- 12 − 4 = 8px -->
</article>

<article data-surface="raised" data-corner="1" class="p-4">
  <div data-corner="concentric" class="p-1">                    <!-- wrapper sem pintura: leva a curva adiante -->
    <button data-corner="concentric" …>Salvar</button>
  </div>
</article>
```

## Variáveis

| Tipo | Forma | Quem mexe |
| --- | --- | --- |
| Pública | `--<aspecto>-<nome>` | O componente lê |
| Configuração | `--config-<aspecto>-<nome>` | Escrita no `@plugin`, na toolbar ou no `<html>` |
| Interna | `--_<aspecto>-<nome>` | Ninguém |

**Públicas:**

| Variável | É | Uso |
| --- | --- | --- |
| `--density-control` | A altura de todo controle, onde ele está | `h-(--density-control)`, `size-(--density-control)` |
| `--density-inset` | O padding interno de um controle | `px-(--density-inset)` |

**Configuração:**
- `--config-surface-dimmer`, no `<html>`: de 0 (o chão mais escuro) a 100 (o mais claro).
- `--config-strict`: desliga as escalas do Tailwind que os atributos substituem (cores, raios, tamanhos de texto, sombras).
- Os settings: `surface-ground-min`, `surface-ground-max`, `surface-step`, `surface-chroma`, `surface-hue`, `surface-highlight`, `surface-motion`, `color-accent-hue`, `color-chroma`, `color-tone`, `color-step-scale`, `color-tint`, `response-rise`, `response-press`, `corner-radius`, `corner-min`, `density-base`, `density-step`, `density-control`, `text-size`, `text-hierarchy`. Cada um é `--config-<setting>`.

## Pintado sem escrever nada

- O `<body>` é o chão (`ground`) e tem o papel `body`.
- Uma superfície pinta o próprio fundo, a tinta, a linha e a sombra.
- Bordas e divisórias sem cor (`border`, `divide-y`) usam a linha da superfície onde estão.
- Placeholders usam a tinta `faint`.
- Checkbox, radio, range e `outline` usam o accent.
- Uma marca que não é superfície (um ícone, um ponto de gráfico) leva `data-color` e pinta com `currentColor`.

## Lint

Na mesma leitura do código que gera o CSS, o plugin valida cada `data-*` contra a tabela de atributos.

| O que pega | Exemplo |
| --- | --- |
| Valor que não existe | `data-surface="rasied"` |
| Sufixo onde não cabe | `data-surface="flat-2"`, `data-color="neutral-tint"` |
| Sufixos que se excluem | `data-text="caption-muted-faint"` |
| Dois valores na mesma situação, fora `data-response` | `data-surface="flat raised"`, `data-corner="0 md:1 md:2"` |
| Prefixo que não é variante do Tailwind nem `@custom-variant` do projeto | `data-surface="hovr:raised"` |
| Valor calculado, que o build não consegue ler | `data-surface={x}`: troque por prefixos |

- **No dev:** aparece no terminal e no overlay do Vite, com arquivo e linha.
- **No CI:** `surfacent lint` faz a mesma checagem e sai com erro.
- **Em runtime:** a toolbar confere o DOM e marca o que o build não viu.

## Casos de uso

**Página e card**

```html
<body>
  <article data-surface="raised" data-corner="1" class="p-6">
    <h2 data-text="heading">Projetos</h2>
    <p data-text="prose-muted">Tudo o que você criou neste mês.</p>
  </article>
</body>
```

**Botão principal**

```html
<button data-surface="raised" data-color="accent" data-response="hover press" data-corner="concentric"
        class="h-(--density-control) px-(--density-inset)">Publicar</button>
```

**Botão fantasma e item de menu**

```html
<button data-response="hover press" class="h-(--density-control) px-(--density-inset)">Cancelar</button>
```

**Campo**

```html
<input data-surface="sunken" data-response="focus" data-corner="concentric"
       class="h-(--density-control) px-(--density-inset)" placeholder="Seu nome">
```

**Campo com erro**

```html
<input data-surface="sunken" data-color="aria-invalid:red-tint" data-response="focus" …>
```

**Switch**

```html
<Switch.Root data-surface="sunken" data-color="data-checked:accent" data-corner="pill" class="h-6 w-10 p-0.5">
  <Switch.Thumb data-surface="raised-2" data-color="neutral" data-corner="pill" class="aspect-square h-full" />
</Switch.Root>
```

**Abas ou controle segmentado**

```html
<div role="tablist" data-surface="sunken" data-corner="1" class="flex h-(--density-control) p-1">
  <button role="tab" data-response="hover press" data-corner="concentric"
          data-surface="aria-selected:raised" data-text="caption-muted aria-selected:caption" class="h-full px-3">Mês</button>
</div>
```

**Navegação com a página atual**

```html
<a data-response="hover press" data-surface="aria-[current=page]:raised" data-text="muted aria-[current=page]:body">Projetos</a>
```

**Densidade por breakpoint**

```html
<aside data-density="tight lg:same">…</aside>
```

**Cantos por breakpoint:** colado nas bordas no celular, arredondado a partir do `md`

```html
<section data-surface="raised" data-corner="0 md:1">…</section>
```

**Badge de status**

```html
<span data-surface="flat" data-color="red-tint" data-text="caption" data-corner="pill" class="px-2">Falhou</span>
```

**Link e texto colorido**

```html
<a data-color="accent">Ver faturas</a>
<p data-color="green">Pronto</p>
```

**Ícone que muda de cor no hover do card**

```html
<a class="group">
  <svg data-color="neutral group-hover:accent" stroke="currentColor">…</svg>
</a>
```

**Marca de gráfico**

```html
<rect data-color="blue" fill="currentColor" />
```

**Dimmer controlado pelo visitante**

```html
<html style="--config-surface-dimmer: 40">
```

## Decisões em aberto

1. **`press` no lugar de `click`.** Descreve o gesto, e vale para teclado também.
2. **Sufixos com hífen** (`raised-2`, `red-tint`, `caption-muted`) no lugar de espaço, para que cada situação seja uma palavra.
3. **Sem valor em repouso:** o elemento fica com o que vem do contexto. Numa superfície, isso é ficar no plano onde está, sem pintura própria, como um botão fantasma. Num canto, é seguir a curva onde está, como `concentric`.
4. **Duas situações ao mesmo tempo:** a ordem do Tailwind decide; empilhar deixa explícito.
5. **`hover:` em `data-surface`:** permitido, porque é só um prefixo, mas para reagir ao ponteiro a recomendação continua sendo `data-response`.
6. **O lint falha o build?** Proposta: no dev e no `vite build` ele só avisa; quem falha é o `surfacent lint`, no CI.

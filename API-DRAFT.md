# surfacent: a API do zero (rascunho)

Escrita a partir de casos de uso, sem herdar decisões da implementação atual. São duas listas: **atributos** (como se aplica) e **variáveis** (como se lê). O surfacent não tem classes próprias.

## Princípios

1. **O elemento diz o que é, e o surfacent pinta.** Cada aspecto é um atributo `data-<aspecto>`.
2. **Tudo é relativo ao contexto.** Um valor se mede a partir do ancestral mais próximo com o mesmo atributo.
3. **O atributo vence.** O que um aspecto controla (fundo, tinta, linhas, sombra, raio, tamanho do texto) nenhuma classe sobrescreve. Migrar é adicionar atributos.
4. **Estados, interação e breakpoints ficam no próprio atributo**, com os prefixos do Tailwind: `data-surface="flat md:sunken aria-selected:raised hover:up"`.
5. **O que o surfacent pinta não tem nome público.** Só se expõe o que um componente precisa escrever.
6. **Valor inválido não passa calado.** Uma classe errada some sem aviso; um atributo errado é apontado no build.

## Sintaxe

```
data-<aspecto>="<valor> <prefixo>:<valor> …"
```

- **Valor:** uma palavra. O que ajusta o valor entra como sufixo, com hífen: `raised-2`, `red-tint`, `caption-muted`. Um movimento aceita também `/` com uma porcentagem: `up-2/50`.
- **Prefixo:** qualquer variante do Tailwind, inclusive empilhada: `md:`, `hover:`, `aria-selected:`, `aria-[current=page]:`, `data-[state=open]:`, `group-hover:`, `md:aria-selected:`. Também as `@custom-variant` do projeto.
- **Cada situação tem um valor, inteiro.** O que ela não diz volta ao padrão: em `data-surface="raised-2 aria-selected:raised"`, o selecionado tem um passo, não dois.
- **No `data-surface`, posição e movimento são partes separadas.** A posição se mede sempre do pai, e o movimento, da posição do próprio elemento, com ou sem prefixo. Um prefixo troca só a parte que escreve: em `data-surface="raised hover:up"`, o hover continua raised e sobe a partir dali; em `raised hover:raised`, nada muda.
- **Sem valor em repouso, só prefixos** (`data-color="aria-checked:accent"`), o elemento fica com o que vem do contexto até a situação acontecer.
- **Duas situações ao mesmo tempo:** vence a que o Tailwind aplicaria por último. Para ser explícito, empilhe os prefixos: `md:aria-selected:raised`.
- Os valores em repouso têm CSS sempre, mesmo repassados por prop. As combinações com prefixo só ganham CSS quando aparecem escritas no código, como as classes do Tailwind.

## Atributos

| Atributo | Valores | Sufixos | Relativo a |
| --- | --- | --- | --- |
| `data-surface` | Posição: `flat`, `raised`, `sunken`, `ground`. Movimento, só depois de um prefixo: `up`, `down` | `-2`, `-3` em `raised`, `sunken`, `up` e `down`; `/<porcentagem>` só em `up` e `down` | a posição, sempre ao pai; o movimento, à posição do próprio elemento |
| `data-color` | `accent`, `neutral`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose` | `-tint`, com todos menos `neutral` | a luz onde está |
| `data-corner` | `concentric`, `0`, `0.25`, `0.5`, `0.75`, `1`, `1.25`, `1.5`, `2`, `pill` | — | o raio da forma onde está |
| `data-density` | `tighter`, `tight`, `same`, `loose`, `looser` | — | a densidade da região |
| `data-text` | `display`, `figure`, `title`, `heading`, `body`, `prose`, `caption`, e as tintas sozinhas: `muted`, `faint` | `-muted`, `-faint` | o papel e a tinta em volta |

- `body` é o texto do app, que o `<body>` já tem. `prose` é para parágrafos.
- Uma tinta sozinha (`muted`) mantém o papel em volta.
- **Posição:** `flat` pinta o tom do pai e desenha a linha. Sem posição, o elemento fica como sem o atributo: no nível do pai, sem pintura nem linha. É o botão fantasma: `hover:up active:down`.
- **Movimento:** `up` e `down` saem de onde o elemento está, por isso valem em qualquer estado: a aba `aria-selected:raised` continua subindo com `hover:up`.
  - `-2` e `-3` dão a distância em níveis, como nas posições, e `/` a parte dela que o elemento anda. Sem `/`, vale o padrão global (`surface-up`, `surface-down`, 60%), então todo botão se move igual. Com o padrão, `up` sobe 0,6 nível, `up-2` sobe 1,2 e `up-3` sobe 1,8; `up-2/50` sobe 1, e `down-3/100` desce 3.
  - `/` só vale em movimento: a posição fica em passos inteiros, que são o ritmo do app.
  - Um movimento sempre leva prefixo: `hover:up`, nunca `up` sozinho.
  - Uma posição depois de um prefixo também se mede do pai: `flat hover:sunken` fica sunken no hover, sem movimento. Para sair de onde está, é `up` ou `down`.
  - A recomendação: atenção sobe (`hover:up`, `focus:up`), força afunda (`active:down`).
  - Dois movimentos ao mesmo tempo: vence o que o Tailwind aplica por último. `active:` vem depois de `hover:`, então pressionar afunda.
  - Não acontece em elemento desabilitado (`disabled`, `aria-disabled="true"`).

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
- `--config-surface-up` e `--config-surface-down`: a porcentagem de um nível que `up` e `down` andam sem `/`. Padrão: 60.
- Os settings: `surface-ground-min`, `surface-ground-max`, `surface-step`, `surface-chroma`, `surface-hue`, `surface-highlight`, `surface-motion`, `surface-up`, `surface-down`, `color-accent-hue`, `color-chroma`, `color-tone`, `color-step-scale`, `color-tint`, `corner-radius`, `corner-min`, `density-base`, `density-step`, `density-control`, `text-size`, `text-hierarchy`. Cada um é `--config-<setting>`.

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
| Dois valores na mesma situação (no `data-surface`, duas posições ou dois movimentos) | `data-surface="flat raised"`, `data-corner="0 md:1 md:2"` |
| Movimento sem prefixo | `data-surface="raised up"` |
| Prefixo que repete o repouso (aviso) | `data-surface="raised hover:raised"`, `data-color="accent hover:accent"`: não muda nada |
| `/` fora de um movimento | `data-surface="raised/50"` |
| Prefixo que não é variante do Tailwind nem `@custom-variant` do projeto | `data-surface="hovr:raised"` |
| Variante que muda o alvo | `*:raised`, `before:raised`: o atributo fala do próprio elemento |
| Condicional no JSX | `data-surface={on ? "raised" : "flat"}`: troque por um prefixo |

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
<button data-surface="raised hover:up active:down" data-color="accent" data-corner="concentric"
        class="h-(--density-control) px-(--density-inset)">Publicar</button>
```

**Botão fantasma e item de menu:** sem posição, sem pintura nem linha até se mover

```html
<button data-surface="hover:up active:down" class="h-(--density-control) px-(--density-inset)">Cancelar</button>
```

**Campo**

```html
<input data-surface="sunken focus:up" data-corner="concentric"
       class="h-(--density-control) px-(--density-inset)" placeholder="Seu nome">
```

**Campo com erro**

```html
<input data-surface="sunken focus:up" data-color="aria-invalid:red-tint" …>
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
  <button role="tab" data-surface="hover:up active:down aria-selected:raised" data-corner="concentric"
          data-text="caption-muted aria-selected:caption" class="h-full px-3">Mês</button>
</div>
```

**Navegação com a página atual**

```html
<a data-surface="hover:up active:down aria-[current=page]:raised" data-text="muted aria-[current=page]:body">Projetos</a>
```

**Campo com ícone:** o wrapper sobe enquanto o input dentro tem foco

```html
<label data-surface="sunken focus-within:up" data-corner="concentric" class="flex items-center gap-2 px-(--density-inset)">
  <svg …/>
  <input class="h-(--density-control)" placeholder="Buscar">
</label>
```

**Thumb de slider:** continua afundado enquanto é arrastado, mesmo fora do ponteiro

```html
<Slider.Thumb data-surface="raised-2 hover:up active:down data-dragging:down" data-color="neutral" data-corner="pill" class="size-4" />
```

**Miniatura que sobe no hover da linha**

```html
<a class="group flex items-center gap-3">
  <div data-surface="raised group-hover:up" data-corner="1" class="size-12">…</div>
  Relatório
</a>
```

**Card de destaque que sobe o dobro**

```html
<article data-surface="raised hover:up-2 active:down" data-corner="1" class="p-6">…</article>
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

1. **Sufixos com hífen** (`raised-2`, `up-2`, `red-tint`, `caption-muted`) no lugar de espaço, para que cada situação seja uma palavra.
2. **Sem valor em repouso:** o elemento fica com o que vem do contexto. Numa superfície, fica como sem o atributo: no nível do pai, sem pintura nem linha, como um botão fantasma. Num canto, é seguir a curva onde está, como `concentric`.
3. **Duas situações ao mesmo tempo:** a ordem do Tailwind decide; empilhar deixa explícito.
4. **O lint falha o build?** Proposta: no dev e no `vite build` ele só avisa; quem falha é o `surfacent lint`, no CI.
5. **Portais.** Um elemento é relativo ao lugar onde está no DOM: um menu em portal no `body` fica relativo ao chão, não ao dialog que o abriu. Proposta: o portal vai para dentro de quem o abre (as bibliotecas aceitam um `container`); onde não der, o menu usa um degrau a mais.

## Casos que precisam funcionar

Cada linha vira um teste automatizado no navegador, que mede o estilo calculado.

### O atributo vence

Cada atributo possui só estas propriedades; o resto continua com as classes.

| Atributo | Possui |
| --- | --- |
| `data-surface` | `background-color`, `color`, `border-color`, `box-shadow` |
| `data-color` | numa superfície, as mesmas; fora dela, `color` e `accent-color` |
| `data-corner` | `border-radius` |
| `data-text` | `font-size`, `line-height`, `letter-spacing`, `color` e o `font-weight` dos títulos |
| `data-density` | nada: muda a escala (`--spacing`) que `p-*`, `gap-*` e `--density-control` leem |

| Caso | Esperado |
| --- | --- |
| `data-surface="raised"` com `bg-white border-gray-200 shadow-lg` | fundo, linha e sombra do surface |
| `data-corner="1"` com `rounded-lg rounded-t-none` | o raio do corner nos quatro cantos |
| `data-text="caption"` com `text-lg leading-loose tracking-wide` | tamanho, linha e espaçamento do papel |
| `data-color="red"` com `text-blue-500` | vermelho |
| `bg-red-500!`, ou o Tailwind com `important`, num surface | ainda o surface |
| `hover:bg-gray-100` e `dark:bg-black` num surface | ainda o surface, em qualquer estado |
| CSS de terceiros sem camada, mesmo com `!important` | perde para o atributo |
| `style="background: red"` | perde; só um `style` com `!important` vence |
| `p-4 flex gap-2 opacity-50 font-mono uppercase tabular-nums` num elemento com atributos | aplicados: não são de nenhum atributo |
| `border-2` num surface | 2px, com a linha do surface |
| `bg-[url(…)]` num surface | a imagem fica; a cor de fundo é do surface |
| `font-medium` em `body` ou `caption` | fica: só os títulos possuem o peso |
| `data-surface` e `data-text="muted"` no mesmo elemento | a tinta muted dessa superfície |
| Filho com `data-color="red"` dentro de um surface | vermelho: o atributo vence só no próprio elemento |
| `border-red-500` num elemento sem `data-surface` | vermelho: a linha automática é só o padrão |

### Prefixos no atributo

| Caso | Esperado |
| --- | --- |
| `data-color="neutral hover:accent"` | accent só no hover |
| `data-surface="flat md:sunken"` | sunken a partir do `md` |
| `data-surface="md:aria-selected:raised"` | só com os dois |
| `data-color="neutral group-hover:accent"` dentro de `.group`; `group-hover/card:` dentro de `.group/card` | accent no hover do grupo |
| `peer-checked:`, `has-checked:`, `in-focus:`, `not-first:` | como no Tailwind |
| `aria-[current=page]:`, `data-[state=open]:`, `data-checked:` | como no Tailwind |
| `max-md:`, `min-[900px]:`, `@md:`, `motion-safe:`, `dark:`, `print:` | como no Tailwind |
| `@custom-variant selected (&[aria-selected="true"]);` no CSS do projeto, e `selected:raised` | funciona |
| Projeto com `prefix(tw)` | o atributo usa `hover:`, sem o `tw:` |
| `md:sunken flat` | igual a `flat md:sunken` |
| Espaços extras e quebras de linha no valor | iguais a um espaço |
| `data-corner="0.25 md:1.5"` | o ponto funciona |

### Cada situação tem o valor inteiro

| Caso | Esperado |
| --- | --- |
| `data-surface="raised-2 aria-selected:raised"` | selecionado, um passo, não dois |
| `data-text="caption-muted hover:caption"` | no hover, caption com tinta cheia |
| `data-surface="raised-2 hover:up"`, apontado | raised-2, e sobe: o movimento não troca a posição |
| `data-surface="raised hover:raised"` | não muda no hover; o lint avisa a repetição |
| `data-surface="flat hover:sunken"` | sunken no hover, medido do pai, sem movimento |
| `data-surface="flat aria-selected:raised md:sunken"`, selecionado no `md` | sunken: o Tailwind aplica `md:` depois de `aria-*` |
| Sem repouso: `data-surface="aria-selected:raised"` | sem pintura nem linha em repouso; raised quando selecionado |
| Sem repouso: `data-color="aria-checked:accent"` | a cor em volta, até marcar |
| Sem repouso: `data-corner="md:1"` | concêntrico até o `md` |

### Relativo ao contexto

| Caso | Esperado |
| --- | --- |
| `raised` dentro de `raised` | um passo acima do pai |
| `sunken` dentro de `raised` | um passo abaixo do pai |
| `flat` dentro de `raised` | o tom do pai, com a linha |
| `ground` em qualquer profundidade | o tom da página |
| Pai `sunken md:raised`, filho `raised` | um passo acima do pai em cada breakpoint |
| Dez níveis de `raised` | o tom para no limite, e o texto continua legível |
| `tight` dentro de `tight` | igual a `tighter` direto na página |
| `data-density="tight"` com `p-4` no mesmo elemento | o padding já é o denso |
| `p-[13px]` dentro de `tight` | 13px: valor arbitrário não escala |
| `muted` dentro de `muted` | a mesma tinta muted, sem somar |
| Texto `muted` numa superfície accent | legível: a tinta parte da superfície onde está |
| `data-color="neutral"` dentro de uma superfície accent | volta ao neutro, como o thumb do Switch |
| Checkbox nativo com `data-color="red"` | marca vermelha |
| Dimmer em 0 e em 100 | a hierarquia de superfícies aparece nos dois |
| Card `raised` numa sidebar com `bg-gray-900` e sem atributo | relativo ao surface mais próximo, não à classe; a toolbar avisa |

### Cantos concêntricos

| Caso | Esperado |
| --- | --- |
| Pai `data-corner="1" p-1`, filho `concentric` | 8px (12 − 4) |
| Pai com `p-6` | o mínimo: `corner-min` × 12px |
| Pai com `p-1 md:p-3` | o raio do filho muda no `md` |
| Pai com `px-3 py-1`, ou `ps-4` em `dir="rtl"` | conta o maior lado, em qualquer direção |
| Pai com `p-[10px]` | conta 10px |
| Pai com padding no `style` | não conta; a toolbar avisa |
| Wrapper `concentric p-1` entre o card e o botão | o botão segue o wrapper, que segue o card |
| Pai `pill` | o filho também é pill |
| Pai `0` | o filho fica quadrado |
| Pai `data-density="tight"` com `p-4` | o raio do filho acompanha o padding menor |

### Interação

| Caso | Esperado |
| --- | --- |
| `data-surface="raised hover:up"`, apontado | sobe 60% de um nível: o padrão global |
| `hover:up-2/50`, apontado | sobe 1 nível |
| `hover:up-3`, apontado | sobe 1,8 nível: três vezes o padrão |
| `active:down-2/100`, pressionado | desce 2 níveis |
| `hover:up active:down`, apontado e pressionado | afunda: o Tailwind aplica `active:` depois de `hover:` |
| `data-surface="hover:up aria-selected:raised"`, selecionado e apontado | sobe a partir de raised |
| `data-dragging:down` no thumb, arrastado para fora dele | continua afundado |
| `group-hover:up` num filho | sobe no hover do grupo |
| `focus-within:up` num wrapper com um input | sobe enquanto o input tem foco |
| Movimento em `disabled` ou `aria-disabled="true"` | não acontece |
| Tocar num celular | nada fica levantado depois do toque |
| `data-surface="hover:up active:down"`, sem posição | sem pintura nem linha em repouso; ao se mover, uma superfície daquele nível |
| Troca de valor por prefixo | anima com a duração de `surface-motion` |
| `prefers-reduced-motion` | troca sem animar |

### Valores no código

| Caso | Esperado |
| --- | --- |
| Valor repassado por prop: `<Card surface="raised">` e, dentro, `data-surface={surface}` | funciona: o CSS dos valores em repouso existe sempre |
| Prefixo repassado por prop: `<Tab surface="aria-selected:raised">` | funciona: o texto está escrito no código |
| Valor montado: `` data-surface={`${bp}:raised`} `` | não gera CSS, como uma classe montada no Tailwind; a toolbar avisa |
| Condicional: `data-surface={on ? "raised" : "flat"}` | funciona; o lint pede um prefixo |
| Objeto de props: `{ "data-surface": "md:raised" }` | encontrado |
| HTML, JSX, Vue, Svelte, Astro e MDX | encontrados em todos |

### Strict e lint

| Caso | Esperado |
| --- | --- |
| `strict: 1` | `bg-red-500`, `rounded-lg`, `text-sm` e `shadow-md` não geram nada |
| `strict: 1` | `bg-transparent`, `bg-current`, `rounded-none`, `rounded-full` e `shadow-none` continuam |
| Cada linha da tabela do lint | o erro, com arquivo e linha |
| `md:aria-[current=page]:group-hover/nav:raised` | nenhum aviso |
| Variante de outro plugin JS (`addVariant`) | um aviso de variante desconhecida, sem quebrar o build |

### Ferramentas e ambiente

| Caso | Esperado |
| --- | --- |
| Preview na toolbar de um prefixo que não está no código | aparece na hora, gerado no navegador |
| Trocar pela toolbar o repouso de `flat md:sunken` para raised | grava `raised md:sunken`: os prefixos ficam |
| Escrever `md:raised` com o dev server rodando | aplica sem reiniciar |
| Página renderizada no servidor, sem JS | já sai pintada; só a toolbar usa JS |
| Sistema em modo escuro, sem JS | abre escuro |
| `forced-colors` | as superfícies continuam distinguíveis |
| Desligar o plugin no meio da migração | as classes que ainda estão lá voltam a valer, sem erro |
| Menu num portal, aberto de um dialog | distinguível do dialog: decisão 5 |
| Tamanho do CSS | sem prefixos, o de hoje; cada combinação nova soma só as suas regras |

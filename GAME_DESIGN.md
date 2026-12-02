# Slay the Spire II: mecânicas-base para criar o seu jogo

Dec 1, 2026 · @Matheus

Slay the Spire II é um roguelike de cartas: você sobe uma torre em 3 atos, luta por turnos com um baralho que monta durante a própria run, e morrer reinicia tudo (só ficam os desbloqueios). Este documento descreve as regras do jogo como base para você criar o seu, com as suas próprias mecânicas, nomes, cartas e arte. O jogo está em acesso antecipado desde 5 de março de 2026, então os números abaixo ainda mudam com os patches.

## Visão geral

O loop de uma run tem seis passos:

1. Escolher o personagem. Cada um tem baralho inicial, relíquia inicial e uma mecânica própria.
2. Andar por um mapa ramificado, escolhendo a próxima sala a cada passo.
3. Lutar por turnos: você tem uma mão de cartas e gasta energia para jogá-las.
4. Receber recompensas depois da luta (carta, ouro, às vezes poção ou relíquia) e decidir o que levar para o baralho.
5. Vencer o chefe do ato e passar para o próximo.
6. Vencer o chefe do ato 3 para ganhar a run, ou morrer e começar de novo.

O gênero funciona por três motivos:

- **Informação perfeita no combate.** O inimigo mostra o que vai fazer no próximo turno, então toda decisão é um problema de cálculo, não de sorte.
- **O baralho é a progressão.** Não há nível nem equipamento: o jogador fica mais forte escolhendo, recusando e removendo cartas.
- **Risco contra recompensa no mapa.** Lutas difíceis dão relíquias, mas custam vida, que só se recupera em salas de descanso.

## Estrutura da run

Uma run tem 3 atos, e cada ato é um mapa gerado aleatoriamente, com caminhos que se ramificam e terminam num chefe. O jogador escolhe uma sala por vez e nunca volta. A escolha do caminho é uma decisão de risco: mais lutas dão cartas e ouro, mas gastam vida.

| Sala | O que acontece | Pontos de projeto |
| --- | --- | --- |
| Combate normal | Luta contra um grupo de inimigos comuns | Mais frequente. Dá ouro, 3 cartas para escolher e, às vezes, poção |
| Elite | Luta mais difícil | Sempre dá pelo menos uma relíquia. É a aposta de risco do mapa |
| Descanso (fogueira) | Recuperar cerca de 30% da vida ou melhorar uma carta | Vida e força competem entre si |
| Loja (mercador) | Comprar cartas, relíquias e poções, ou pagar para remover uma carta | Onde o ouro vira baralho melhor |
| Evento (?) | Situação aleatória com escolhas, quase sempre com custo | O conteúdo fica oculto até entrar |
| Tesouro | Baú com uma relíquia | Sem risco |
| Ancestral | Personagem que oferece uma bênção poderosa no início do ato | Substitui as relíquias de chefe do primeiro jogo |
| Chefe | Luta final do ato, sorteada de uma lista curta | Marca o fim do ato e dá recompensa maior |

Pontos que valem copiar na estrutura:

- O mapa mostra os tipos de sala (exceto o conteúdo dos eventos), então o jogador planeja o caminho. Um bom mapa força escolhas como "fogueira ou elite".
- **Atos alternativos:** ao entrar num ato, o jogo sorteia uma entre duas versões, cada uma com ambiente, inimigos, elites, chefes e eventos próprios. O ato 1 tem Overgrowth e Underdocks, e os atos 2 e 3 têm as primeiras versões (Hive e Glory), com as segundas anunciadas para depois.
- O jogador pode desenhar anotações no mapa, por exemplo circular as fogueiras, o que ajuda a planejar o caminho.
- No primeiro jogo, a sala antes do chefe é sempre uma fogueira. Vale manter isso, para o jogador chegar preparado à luta mais difícil (confirme se o II mantém a regra).

## Combate por turnos

A cada turno o jogador recebe 3 de energia e compra 5 cartas, gasta a energia jogando cartas e encerra o turno; depois os inimigos agem. A vida persiste entre as lutas, e quando chega a 0 a run termina.

**Ciclo de um turno**

1. Início do turno do jogador: a energia volta ao máximo, o bloqueio do turno anterior some e o jogador compra 5 cartas.
2. O jogador joga as cartas que quiser, enquanto tiver energia. Poções não gastam energia.
3. Ao encerrar o turno, as cartas que sobraram na mão vão para o descarte (exceto as que retêm).
4. Os inimigos executam a ação que estava anunciada, um de cada vez, e depois os efeitos de fim de turno disparam (veneno, regeneração, etc.).
5. Os inimigos escolhem e anunciam a próxima ação, e o ciclo recomeça.

**Pilhas de cartas**

| Pilha | Papel |
| --- | --- |
| Compra | Cartas que ainda vão ser compradas. O jogador vê o conteúdo, mas não a ordem |
| Mão | Cartas jogáveis neste turno |
| Descarte | Cartas usadas. Quando a compra acaba, o descarte é embaralhado e vira a nova compra |
| Exaustão | Cartas removidas até o fim da luta. Voltam ao baralho na luta seguinte |

**Regras que dão profundidade**

- **Intenção:** cada inimigo mostra um ícone com o que fará no próximo turno (atacar e quanto, defender, aplicar um debuff). Isso transforma a luta em cálculo.
- **Bloqueio:** absorve dano antes da vida e some no começo do próximo turno do dono, a menos que um efeito o mantenha. Por isso bloqueio só vale contra um ataque já anunciado.
- **Dano:** o ataque tira primeiro o bloqueio do alvo e só o que sobra reduz a vida.
- **Energia não acumula:** o que sobra se perde. Por isso o jogador sempre compara cartas para gastar toda a energia.
- **Limite de mão:** no primeiro jogo são 10 cartas, e as que excedem vão direto para o descarte. Confirme o valor no II.
- **Fim da luta:** efeitos temporários e cartas de estado são removidos, e a vida que sobrou segue para a próxima sala.

## Cartas

Toda carta tem custo de energia, um tipo, uma raridade e um ou mais efeitos. O baralho inicial é pequeno (10 cartas no Ironclad: 5 ataques básicos, 4 defesas básicas e 1 carta especial), e a graça do jogo é moldá-lo a cada recompensa.

| Tipo | Função |
| --- | --- |
| Ataque | Causa dano |
| Habilidade | Defesa, compra de cartas, buffs, debuffs |
| Poder | Efeito que dura o resto da luta, depois de jogado uma vez |
| Maldição | Carta ruim que fica no baralho até ser removida |
| Estado | Carta ruim criada na luta (por inimigos ou efeitos) e removida no fim dela |
| Missão | Carta injogável que ocupa espaço até você cumprir a tarefa dela, e então dá uma recompensa |

**Raridade e origem.** Cartas básicas (iniciais), comuns, incomuns e raras, mais um conjunto incolor que qualquer personagem pode pegar. Cada personagem tem a sua própria lista. A raridade controla a frequência nas recompensas.

**Custo.** Normalmente 0 a 3. Existem cartas de custo variável (gastam toda a energia disponível) e cartas injogáveis.

**Melhoria.** Cada carta pode ser melhorada uma vez, numa fogueira, e ganha números melhores ou um efeito extra. As cartas melhoradas são marcadas com um sinal.

**Palavras-chave de carta**

| Palavra | Efeito |
| --- | --- |
| Exaurir | A carta sai do baralho até o fim da luta |
| Etérea | Se ainda estiver na mão no fim do turno, é exaurida |
| Inata | Começa a luta na mão |
| Reter | Não é descartada no fim do turno |
| Repetir | É jogada uma vez extra |
| Sorrateira (Sly) | Se for descartada da mão antes do fim do turno, pode ser jogada de graça |
| Injogável | Não pode ser jogada da mão |
| Transformar | Troca a carta por outra aleatória |

**Novidades do II que mudam o design de cartas**

- **Encantamentos:** modificadores que ficam numa carta até o fim da run e sempre trocam um benefício por um custo. Exemplos: causar 50% mais dano em troca de perder vida a cada uso; comprar uma carta na primeira vez que for jogada; reduzir o custo em 1; ser jogada automaticamente no começo de cada luta. Aparecem em eventos raros e outras fontes.
- **Aflições:** o lado ruim dos encantamentos. Inimigos podem prender um efeito negativo numa carta sua (por exemplo, um custo extra de energia).
- **Cartas de missão:** ver a tabela acima.

## Status e fórmulas

Status são contadores presos a um personagem ou inimigo ("2 de Vulnerável", "5 de Veneno"). Eles dizem o que acontece e, em geral, caem em 1 por turno. Quase todo o dano do jogo passa por poucos modificadores, o que torna as contas fáceis de implementar e de balancear.

**Fórmula de dano de um ataque** (padrão do jogo, arredondando para baixo):

```latex
dano = \lfloor (base + Forca + Vigor) \times 0{,}75^{[Fraco]} \times 1{,}5^{[Vulneravel]} \rfloor
```

Onde `[Fraco]` vale 1 se quem ataca está Fraco e `[Vulnerável]` vale 1 se o alvo está Vulnerável. O resultado primeiro reduz o bloqueio do alvo, e o que sobrar reduz a vida. O bloqueio ganho segue a mesma lógica: base da carta + Destreza.

| Status | Efeito |
| --- | --- |
| Força | Soma dano em todos os ataques |
| Destreza | Soma bloqueio em todas as cartas que dão bloqueio |
| Vigor | Soma dano só ao próximo ataque |
| Fraco | Quem está Fraco causa 25% menos dano com ataques |
| Vulnerável | Quem está Vulnerável recebe 50% mais dano de ataques |
| Veneno | Perde vida no início do próprio turno, e o contador cai 1 por turno |
| Regeneração | Recupera vida no fim do turno, e o contador cai 1 por turno |
| Placas | Gera bloqueio no fim do turno, e o contador cai 1 por turno |
| Espinhos | Devolve dano a quem o atacar |
| Buffer | Impede a próxima perda de vida |
| Intangível | Todo dano e toda perda de vida viram 1 neste turno |
| Artefato | Anula debuffs (cada carga anula um) |
| Ritual | Ganha Força no fim do turno |
| Perdição (Doom) | Se o contador for igual ou maior que a vida no fim do turno do inimigo, ele morre |
| Atordoado | O inimigo não age no próximo turno |
| Foco | Aumenta a eficácia dos Orbes (ver Personagens) |

**Como implementar:** trate cada status como um objeto com nome, contador e ganchos ("no início do turno", "ao receber dano", "ao jogar carta"). Assim, cartas, relíquias e inimigos novos entram sem mudar o motor de combate.

## Personagens

O jogo tem 5 personagens, e a regra de projeto é clara: todos compartilham o mesmo núcleo (energia, compra de cartas, bloqueio) e cada um adiciona uma segunda mecânica que muda o jeito de jogar. Para o seu jogo, copie essa ideia, não os personagens.

| Personagem | Vida inicial | Relíquia inicial | Segunda mecânica |
| --- | --- | --- | --- |
| Ironclad | 80 | Cura 6 de vida ao fim de cada luta | Vida como recurso: ganhar Força, exaurir cartas, pagar vida para ganhar poder |
| Silent | 70 | Compra 2 cartas extras no início da luta | Veneno, cartas baratas, descartar para jogar de graça (Sly), lâminas (Shiv) |
| Regent | 75 | Começa a luta com 3 Estrelas | Estrelas, um segundo recurso paralelo à energia, e Forjar, que cria e fortalece uma lâmina |
| Necrobinder | 66 | Invoca 1 no início de cada turno | Osty, um companheiro com vida própria, e Perdição, que mata o inimigo quando o contador alcança a vida dele |
| Defect | 75 | confirmar | Orbes e Foco (descritos abaixo) |

As fontes divergem em alguns números (a vida do Necrobinder variou entre divulgações), então trate a tabela como ponto de partida e ajuste ao seu balanceamento.

**Orbes (Defect).** Existem espaços de orbes em fila. Canalizar coloca um orbe no primeiro espaço livre, e se não houver espaço, o orbe mais antigo é evocado. Cada orbe tem um efeito passivo por turno e um efeito ao ser evocado. Foco soma poder a todos os orbes.

| Orbe | Efeito |
| --- | --- |
| Relâmpago | Causa dano a inimigos aleatórios |
| Gelo | Gera bloqueio |
| Sombrio | Ao ser evocado, atinge o inimigo com menos vida, com dano que cresce a cada turno |
| Vidro | Atinge todos os inimigos, com dano que diminui a cada turno |
| Plasma | Gera energia |

**Osty (Necrobinder).** Um esqueleto aliado com vida própria, que ataca separado do personagem, não sofre os debuffs dele e pode absorver dano que iria para ele. Invocar dá vida a Osty, ou aumenta a vida máxima dele se já existir.

**Desbloqueio.** Só o Ironclad começa liberado. Cada novo personagem libera ao completar uma run com o anterior, na ordem Ironclad, Silent, Regent, Necrobinder e Defect.

**Receita para criar uma classe sua**

1. Escolha um recurso ou regra que só ela tenha (um recurso paralelo, um aliado, uma fila, uma posição no campo).
2. Escreva 3 a 5 arquétipos que explorem essa regra de formas diferentes.
3. Monte o baralho inicial com poucas cartas básicas (ataque, defesa e uma carta que apresente a regra).
4. Dê uma relíquia inicial que torne a regra visível logo no primeiro turno.

## Relíquias, poções e economia

Relíquias são itens passivos que valem até o fim da run, poções são itens de uso único, e o ouro compra os dois e também cartas. Juntos, eles são o que cria "builds" diferentes a cada run.

**Relíquias**

- Passivas, sem custo de energia, e disparam por gatilho: início ou fim da luta, jogar um Poder, embaralhar, descansar, derrotar um inimigo. Outras são modificadores diretos, como comprar cartas extras ou reduzir a vida perdida.
- Raridades: inicial, comum, incomum, rara, de loja, de evento e de Ancestral. Cada personagem tem relíquias exclusivas, além das compartilhadas.
- O acesso antecipado tem mais de 250 relíquias.
- Origens: escolha inicial, elites, tesouros, eventos, loja e Ancestrais.

**Poções**

- Uso único, dentro da luta, sem gastar energia. Servem para sair de apuros ou para um turno forte.
- Cada personagem tem 3 poções próprias, e as demais são compartilhadas. Há 63 no acesso antecipado.
- Origens: lutas, eventos, loja e algumas escolhas do início da run. O número de espaços era 3 no primeiro jogo (confirme no II).

**Ouro e loja**

- O ouro vem de lutas (mais nas de elite) e de eventos. O jogador começa com cerca de 99.
- A loja vende cartas (da classe e incolores), relíquias e poções, e oferece remover uma carta do baralho. Remover cartas básicas é uma das decisões mais fortes do jogo, porque deixa o baralho mais consistente.

**Recompensas depois de uma luta**

| Origem | Recompensa |
| --- | --- |
| Combate normal | Ouro, escolha de 1 entre 3 cartas (ou pular), chance de poção |
| Elite | O mesmo, mais pelo menos 1 relíquia |
| Chefe | Recompensa maior e acesso ao próximo ato |

**Ancestrais.** No início de cada ato, um Ancestral oferece algumas bênçãos para o jogador escolher uma (por exemplo, ganhar uma carta rara ou uma relíquia). Neow, o Ancestral do início da run, sempre aparece, e os atos 2 e 3 têm seus próprios sorteios. Eles tomam o lugar das relíquias de chefe do primeiro jogo.

**Regra de ouro de balanceamento:** recompensa permanente (carta, relíquia) deve sempre ter um custo ou uma escolha. Pular a carta oferecida precisa ser uma opção válida, porque um baralho menor costuma ser mais forte.

## Inimigos, elites e chefes

Cada inimigo é uma pequena máquina de estados que escolhe uma ação por turno e a anuncia com antecedência. O jogador sempre sabe o que vem, e a graça é ter de responder com cartas limitadas.

**Como o inimigo decide.** Três modelos cobrem quase tudo:

- **Ciclo fixo:** a sequência é conhecida (atacar, atacar, aumentar Força). O jogador aprende o padrão.
- **Sorteio com regras:** cada ação tem um peso, com restrições (não repetir a mesma mais de 2 vezes, não usar a defesa duas vezes seguidas).
- **Gatilhos de fase:** chefes e elites mudam de padrão ao passar de um limite de vida ou ao serem atingidos de certa forma.

**Categorias de ação** (a base para você inventar as suas):

| Categoria | Exemplo de efeito |
| --- | --- |
| Dano | Um golpe forte, vários golpes pequenos, ou dano em todo o time |
| Defesa | Ganha bloqueio ou se cura |
| Buff | Ganha Força, Ritual ou Espinhos |
| Debuff | Aplica Fraco, Vulnerável ou outros no jogador |
| Sujar o baralho | Coloca cartas de estado ou maldição na pilha do jogador |
| Invocar | Chama aliados na luta |
| Mexer em cartas | Prende uma aflição nas cartas do jogador (novidade do II) |
| Atordoar ou travar | Impede o jogador de fazer algo no próximo turno |

**Escalonamento dos encontros**

| Tipo | Papel | Como projetar |
| --- | --- | --- |
| Normal | Treinar e dar recursos | Pool por ato, com pesos. Os primeiros são mais fáceis |
| Elite | Teste de build, dá relíquia | Cada elite pune um erro diferente (por exemplo, jogar muitas cartas, ou não ter dano em área) |
| Chefe | Exame final do ato | Sorteado de uma lista curta, com várias fases e uma mecânica memorável |

O que mais escala a dificuldade é a vida e o dano dos inimigos por ato, os níveis de Ascensão (ver a próxima seção) e, no co-op, o número de jogadores. Faça o número de inimigos por luta variar de 1 a 3 no começo e até 4 depois, para as cartas de dano em área terem valor.

## Eventos, progressão e co-op

**Eventos.** São salas "?" com uma situação curta e 2 a 4 escolhas, cada uma com custo e benefício (perder vida por ouro, ganhar uma carta e uma maldição, trocar uma carta por outra). Cada ato tem a sua lista, e alguns eventos aparecem em vários atos. No II eles foram redesenhados para forçar decisões mais difíceis e incluem eventos de missão, que entregam uma carta de missão para cumprir depois. Para o seu jogo: cada evento deve ser uma decisão, não uma sorte.

**Progressão entre runs (meta).** A run em si não dá poder permanente. O que persiste:

- **Desbloqueios por Épocas:** novos personagens, cartas, relíquias e eventos entram no jogo conforme o jogador completa runs e metas. Isso mantém as primeiras runs simples.
- **Ascensão:** depois de vencer o ato 3, o jogador libera níveis de dificuldade (10 no acesso antecipado). Cada nível soma uma regra que torna a run mais difícil.
- **Sementes (no primeiro jogo):** uma semente fixa permite repetir o mesmo mapa e as mesmas recompensas, útil para desafios e para testar.

**Co-op (até 4 jogadores, online).** É a maior novidade do II, e tem regras que valem estudar se um dia o seu jogo tiver multijogador:

| Aspecto | Regra |
| --- | --- |
| Turnos | Cada jogador tem a sua própria energia e mão, e o turno só avança quando todos encerram |
| Mapa | O grupo anda junto pelo mesmo mapa. Se os jogadores discordam, o sorteio decide |
| Inimigos | Os atributos dos inimigos mudam com o tamanho do grupo, e os ataques atingem todo o grupo |
| Recompensas | Cada jogador tem as suas cartas, relíquias, ouro e poções. Num baú, há uma recompensa por jogador, e disputas são decididas por sorteio |
| Morte | Quem morre volta depois de vencer a luta |
| Descanso | Um aliado pode ser curado em cerca de 30% da vida |
| Cartas especiais | Existem cartas que só aparecem no co-op e criam sinergia entre jogadores |
| Ascensão | O progresso do co-op é separado do solo, e vale o nível mais baixo do grupo |
| Sessão | O anfitrião é dono do save, ninguém entra depois que a run começou, e não há matchmaking |

Recomendação: deixe o co-op por último. Ele exige que a lógica do jogo rode de forma determinística e separada da tela, e isso é bom projetar desde o início, mesmo que só se use anos depois.

## Como construir no Claude Code

Construa o motor de regras primeiro, sem tela, e só depois a interface. Esse gênero é quase todo lógica de dados, então separar as duas coisas deixa o Claude Code testar o jogo sozinho e facilita qualquer mudança de regra. Exporte este doc em Markdown e salve como `GAME_DESIGN.md` na raiz do projeto, para o Claude Code ler a cada sessão.

**Arquitetura recomendada**

- **Motor puro:** uma pasta de lógica sem nada de desenho (sem canvas, sem DOM). Ela recebe ações ("jogar a carta 3 no inimigo 1") e devolve o novo estado e uma lista de eventos para a tela animar.
- **Conteúdo em dados:** cartas, inimigos, relíquias e eventos descritos em JSON ou numa tabela de objetos, com efeitos feitos de peças pequenas (causar dano, ganhar bloqueio, aplicar status, comprar cartas). Uma carta nova não deve exigir código novo.
- **Fila de ações e ganchos:** todo efeito entra numa fila e dispara ganchos (início do turno, carta jogada, dano recebido). Relíquias, status e inimigos são só ouvintes desses ganchos. É a peça mais importante do projeto.
- **Aleatoriedade com semente:** um único gerador de números aleatórios inicializado por uma semente, para toda run poder ser reproduzida e testada.
- **Salvamento:** o estado inteiro da run é um objeto simples que vira JSON.

**Arte (sprites).** O jogo é 2D em pixel art, e o desenvolvimento começa sem arte final. Use retângulos coloridos como espaço reservado e deixe a troca por imagem sem custo:

- Cada personagem, inimigo, carta e relíquia tem um campo `sprite` nos dados. Se o arquivo existir, a tela desenha a imagem. Se não, desenha o retângulo com o nome.
- Escala inteira apenas (2x, 3x, 4x) e sem suavização (`image-rendering: pixelated`), para os pixels ficarem nítidos.
- Animações descritas em dados (nome, quadros, velocidade), e não no código.

| Item | Tamanho inicial |
| --- | --- |
| Personagem e inimigo comum | 32x48 px, visão lateral |
| Chefe | 64x64 px ou maior |
| Ilustração de carta | 96x128 px |
| Ícone (status, relíquia, poção) | 16x16 ou 24x24 px |
| Cenário | 480x270 px, em camadas |
| Animações mínimas | Parado, atacar, tomar dano, morrer |

Estilo de referência: nível de detalhe do Pirates Outlaws, silhuetas legíveis como no Slay the Spire, paleta de 16 a 24 cores por personagem e contorno de 1 px em cor escura (não preto puro). Use as referências só como orientação de estilo e crie personagens originais.

**Modelo de dados mínimo**

| Objeto | Campos principais |
| --- | --- |
| Carta | id, tipo, custo, raridade, palavras-chave, efeitos, versão melhorada |
| Criatura | vida, vida máxima, bloqueio, status (nome e contador) |
| Inimigo | criatura, lista de ações, regra de escolha da próxima ação |
| Relíquia / Poção | id, raridade, ganchos ou efeito |
| Run | personagem, baralho, relíquias, poções, ouro, mapa, posição, semente |
| Sala | tipo, conteúdo (grupo de inimigos, evento, loja) |

**Ordem de implementação (cada etapa fecha com testes e algo jogável)**

1. **Um combate:** 1 personagem, cerca de 10 cartas, 2 inimigos, energia, compra, descarte, bloqueio e dano. Teste de combate por linha de comando.
2. **Status e ganchos:** Fraco, Vulnerável, Força e Veneno, mais as palavras-chave Exaurir, Etérea, Inata e Reter.
3. **Tela do combate:** mão, intenções dos inimigos, pilhas e animações simples.
4. **Recompensas e baralho:** escolher 1 entre 3 cartas, pular, melhorar e remover.
5. **Mapa e salas:** gerar o mapa ramificado, navegação, combate normal, elite, fogueira e chefe de um ato.
6. **Loja, relíquias e poções.**
7. **Eventos e mais atos.**
8. **Segundo personagem** com mecânica própria, para provar que o motor aguenta regras diferentes.
9. **Meta:** salvar a run, desbloqueios e níveis de dificuldade.
10. **Co-op,** só se fizer sentido.

**Teste e balanceamento**

- Escreva um "jogador robô" que joga milhares de combates com a mesma semente e relata a taxa de vitória e a vida média perdida. É a forma mais barata de balancear.
- Para cada nova carta ou inimigo, adicione um teste que confirma o efeito esperado.

**Onde criar as suas mecânicas**

O núcleo (energia, compra, bloqueio, intenção) é só a base. Para o jogo ser seu, mude as regras centrais, não só as cartas:

- Troque a energia por outro recurso, como calor que sobe, posição no campo ou tempo.
- Adicione um campo de batalha com posições, em vez de inimigos soltos.
- Faça o dano ter tipo e criar reações (fogo, gelo, raio), ideia que combina com o seu jogo de artilharia.
- Troque o mapa por outra estrutura de progressão, como territórios ou um calendário com prazos.
- Faça o baralho ter forma, como uma grade ou uma fila.

**Sobre usar como base.** Regras e mecânicas de jogo não são protegidas da mesma forma que o conteúdo: nomes, textos das cartas, arte e personagens do jogo original são. Crie os seus próprios nomes, cartas, inimigos e arte. Em caso de dúvida sobre publicar ou vender, vale consultar um advogado.

## Fontes e pontos a confirmar

Este resumo vem de guias e notícias sobre o acesso antecipado (lançado em 5 de março de 2026), que ainda recebe patches. Números podem mudar.

- [allthings.how: guia do acesso antecipado](https://allthings.how/?p=1864): personagens, vida inicial, relíquias (mais de 250), desbloqueio e Épocas.
- Guias da PC Gamer, Mobalytics, Bloxodes, gamer-guides e Destructoid, além da Neowsletter da Mega Crit: estrutura de atos, palavras-chave, encantamentos, Ancestrais e co-op.

**A confirmar antes de fixar no seu projeto:** relíquia inicial do Defect, número de espaços de poção e limite de cartas na mão no II, e custo de vida das cartas Corrompidas. Como o seu jogo será próprio, use estes valores só como ponto de partida e ajuste no balanceamento.

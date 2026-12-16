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
| Elite | Luta mais difícil | A 1ª elite de cada ato sempre dá relíquia; as seguintes, 25% das vezes. É a aposta de risco do mapa |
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

## Primeiro personagem: Guerreiro (30 cartas)

Lista inicial para a etapa 4, com cartas originais. O Guerreiro tem 3 cartas iniciais, 8 cartas neutras e 2 arquétipos: **Bastião** (bloqueio vira dano e defesa permanente) e **Fúria** (Força, risco de vida e golpes fortes). Custos em energia. A versão melhorada de cada carta está na última coluna.

**Baralho inicial (10 cartas):** 5 Golpe, 4 Defesa e 1 Provocação.

| # | Carta | Custo | Tipo | Raridade | Efeito | Melhorada |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Golpe | 1 | Ataque | Inicial | Causa 6 de dano | 9 de dano |
| 2 | Defesa | 1 | Habilidade | Inicial | Ganha 5 de bloqueio | 8 de bloqueio |
| 3 | Provocação | 1 | Habilidade | Inicial | Aplica 2 Vulnerável | Aplica 3 |
| 4 | Estocada | 0 | Ataque | Comum | Causa 4 de dano | 6 de dano |
| 5 | Golpe Duplo | 1 | Ataque | Comum | Causa 4 de dano 2 vezes | 5 de dano 2 vezes |
| 6 | Postura Firme | 1 | Habilidade | Comum | Ganha 7 de bloqueio. Reter | 10 de bloqueio |
| 7 | Respirar | 0 | Habilidade | Comum | Compre 2 cartas. Exaurir | Sem Exaurir |
| 8 | Pancada | 2 | Ataque | Comum | Causa 14 de dano | 18 de dano |
| 9 | Desarmar | 1 | Ataque | Incomum | Causa 7 de dano e aplica 2 Fraco | 9 de dano e 3 Fraco |
| 10 | Adrenalina | 0 | Habilidade | Incomum | Ganha 1 energia. Exaurir | Ganha 1 energia e compra 1 carta |
| 11 | Foco Tático | 1 | Poder | Incomum | No início de cada turno, compre 1 carta | Custa 0 |
| 12 | Escudada | 1 | Ataque | Comum | Causa dano igual ao seu bloqueio atual | Ganha 4 de bloqueio antes de causar o dano |
| 13 | Muralha de Ferro | 2 | Habilidade | Comum | Ganha 12 de bloqueio | 16 de bloqueio |
| 14 | Aparar | 1 | Habilidade | Comum | Ganha 6 de bloqueio e compre 1 carta | 9 de bloqueio |
| 15 | Escudo Vivo | 1 | Habilidade | Comum | Ganha 2 de bloqueio por carta na sua mão | 3 por carta |
| 16 | Retaliar | 1 | Ataque | Incomum | Causa 8 de dano. Se o alvo pretende atacar, ganha 4 de bloqueio | 11 de dano e 6 de bloqueio |
| 17 | Couraça de Espinhos | 1 | Poder | Incomum | Ganha 3 Espinhos | 4 Espinhos |
| 18 | Dobrar Defesa | 2 | Habilidade | Rara | Dobra o seu bloqueio atual. Exaurir | Custa 1 |
| 19 | Baluarte | 2 | Poder | Rara | Seu bloqueio não desaparece no início do turno | Custa 1 |
| 20 | Esmagar Bastião | 3 | Ataque | Rara | Causa dano igual ao dobro do seu bloqueio atual. Exaurir | Custa 2 |
| 21 | Rugido | 1 | Habilidade | Comum | Ganha 1 Força. Exaurir | Ganha 2 Força |
| 22 | Frenesi | 0 | Ataque | Comum | Causa 3 de dano. Se você tem Força, compre 1 carta | 5 de dano |
| 23 | Machadada | 1 | Ataque | Comum | Causa 9 de dano e perde 2 de vida | 12 de dano |
| 24 | Sede de Sangue | 1 | Ataque | Comum | Causa 7 de dano. Se o alvo tem Vulnerável, causa 5 a mais | 9 de dano |
| 25 | Ira | 2 | Ataque | Incomum | Causa 5 de dano 3 vezes | 7 de dano 3 vezes |
| 26 | Dor Fortalece | 1 | Poder | Incomum | Sempre que você perde vida, ganha 1 Força | Custa 0 |
| 27 | Berserker | 1 | Habilidade | Incomum | Perde 3 de vida e ganha 2 de energia. Exaurir | Perde 2 de vida |
| 28 | Massacre | 2 | Ataque | Incomum | Causa 6 de dano a todos os inimigos e aplica 1 Vulnerável a todos | 9 de dano |
| 29 | Fúria Final | 2 | Ataque | Rara | Causa 18 de dano. Custa 0 se sua vida está abaixo da metade | 24 de dano |
| 30 | Lâmina Sedenta | 2 | Poder | Rara | No início do seu turno, ganha 1 Força e perde 1 de vida | Custa 1 |

**O que o motor precisa de novo para estas cartas**

- Status **Espinhos**: quem ataca o jogador recebe dano.
- Efeitos com **condição**: vida abaixo de 50%, o alvo tem Vulnerável, o inimigo pretende atacar (lê a intenção), o jogador tem Força.
- Efeito de **perder vida** (ignora bloqueio) e um gancho "ao perder vida".
- Dano calculado a partir do **bloqueio atual**.
- Alteração de regra: **bloqueio persistente** (Baluarte).

**Como cada arquétipo funciona.** O Bastião acumula bloqueio e o converte em dano (Escudada, Esmagar Bastião), com Baluarte e Dobrar Defesa como cartas-chave. A Fúria troca vida por energia e Força (Berserker, Dor Fortalece, Lâmina Sedenta) e termina o combate rápido, com cartas de vários golpes (Ira, Golpe Duplo) para aproveitar a Força. As cartas neutras servem aos dois. Os números são ponto de partida e devem ser ajustados com o jogador robô da etapa de balanceamento.

## Conteúdo do Ato 1 (etapa 5)

Proposta inicial para o primeiro ato, com inimigos originais. Vida e dano são ponto de partida, pensados para um Guerreiro com 75 de vida e o baralho inicial de 10 cartas. Ajuste com o jogador robô.

**Mapa.** 12 andares. Andar 1 é sempre combate, o andar 11 é sempre fogueira, o andar 12 é o chefe. Elites só a partir do andar 5, no máximo 2 por mapa. Pelo menos 2 fogueiras além da anterior ao chefe. Cada andar tem 2 a 4 salas, e todos os caminhos chegam ao chefe.

**Combates normais.** Dos andares 1 a 3 sai o grupo fácil, e dos andares 4 a 10 sai o grupo difícil. Sem repetir o mesmo grupo duas vezes seguidas.

| Inimigo | Vida | Ações (ciclo) | Grupo |
| --- | --- | --- | --- |
| Slime Verde | 12 | Ataca 5. Ataca 5 e aplica 1 Fraco | Fácil |
| Goblin | 14 | Ataca 6. Ataca 6. Ganha 5 de bloqueio | Fácil |
| Morcego | 10 | Ataca 3 duas vezes. Ataca 3 duas vezes. Foge se estiver sozinho e com pouca vida | Fácil |
| Esqueleto | 20 | Ataca 7. Ganha 2 Força. Ataca 8 | Difícil |
| Cultista | 24 | Ganha Ritual (+1 Força por turno), depois ataca 5 sempre | Difícil |
| Dupla de Goblins | 2 x 14 | Cada um como o Goblin, mas com 10 de vida | Difícil |
| Ogro | 40 | Ataca 12. Ataca 12. Grita e ganha 2 Força | Difícil |

**Elites (andar 5 em diante).**

| Elite | Vida | Ações | Pune |
| --- | --- | --- | --- |
| Capitão Esqueleto | 48 | Ganha 12 de bloqueio. Ataca 10. Ataca 6 duas vezes | Baralho sem dano rápido |
| Ogro Brutamontes | 62 | Ataca 16. Ganha 3 Força. Ataca 10 e aplica 2 Vulnerável | Quem não tem bloqueio suficiente |
| Mago Sombrio | 40 | Aplica 2 Fraco. Ataca 8. Coloca 2 cartas de status (Queimadura) na pilha de compra | Quem joga poucas cartas por turno |

**Chefe: Rei Ogro (120 de vida).** Fase 1: ataca 14, ganha 8 de bloqueio, ataca 10 e aplica 1 Vulnerável, em ciclo. Fase 2, quando a vida cai abaixo de 50%: ganha 3 Força e passa a atacar 8 três vezes, depois 20 de dano forte a cada 3 turnos. A fase muda no meio do combate e o inimigo anuncia a nova intenção.

**Recompensas.** Combate normal: 10 a 15 de ouro, 3 cartas, 30% de chance de poção. Elite: 22 a 32 de ouro, 3 cartas (com chance maior de rara) e a relíquia na etapa 6. Chefe: 55 a 75 de ouro, 3 cartas raras, e a run do ato termina.

**Status novos.** O motor precisa de Ritual (ganha Força por turno) e da carta de status Queimadura (injogável, causa 2 de dano se ficar na mão ao fim do turno).

## Relíquias, poções e loja (etapa 6)

Lista inicial com itens originais. Os números são ponto de partida.

**Relíquias (8)**

| # | Relíquia | Raridade | Gatilho | Efeito |
| --- | --- | --- | --- | --- |
| 1 | Medalha de Ferro | Comum | Fim do combate | Cura 6 de vida |
| 2 | Pedra de Amolar | Comum | Primeiro ataque do combate | Causa 4 de dano a mais |
| 3 | Amuleto de Bronze | Comum | Início do combate | Ganha 6 de bloqueio |
| 4 | Lanterna do Viajante | Comum | Primeiro turno do combate | Compre 1 carta extra |
| 5 | Botas de Couro | Comum | Descansar na fogueira | Cura 5 de vida a mais |
| 6 | Dente de Ogro | Incomum | Derrotar um inimigo | Ganha 5 de ouro |
| 7 | Ampulheta | Incomum | Embaralhar o descarte | Ganha 3 de bloqueio |
| 8 | Núcleo Instável | Rara | Início de cada turno | Ganha 1 energia, mas começa cada combate com 1 carta de Queimadura na pilha de compra |

Origem das relíquias: elites (pelo menos 1), loja e eventos futuros. A relíquia inicial não aparece como recompensa.

**Poções (6).** Máximo de 3 espaços. Uso único, dentro do combate, sem custo de energia.

| # | Poção | Efeito |
| --- | --- | --- |
| 1 | Poção de Cura | Cura 15% da vida máxima |
| 2 | Elixir de Força | Ganha 2 de Força neste combate |
| 3 | Poção de Escudo | Ganha 12 de bloqueio |
| 4 | Poção de Energia | Ganha 2 de energia |
| 5 | Frasco de Fogo | Causa 15 de dano a um inimigo |
| 6 | Poção de Fraqueza | Aplica 3 Fraco a todos os inimigos |

**Loja.** Estoque sorteado com a semente da run: 5 cartas (2 comuns, 2 incomuns, 1 rara), 2 relíquias e 2 poções. Remover uma carta do baralho é sempre oferecido.

| Item | Preço |
| --- | --- |
| Carta comum | 45 a 55 |
| Carta incomum | 70 a 85 |
| Carta rara | 140 a 170 |
| Relíquia comum | 140 a 160 |
| Relíquia incomum | 190 a 220 |
| Relíquia rara | 260 a 300 |
| Poção | 50 a 75 |
| Remover carta | 75, e +25 a cada remoção na run |

O jogador começa a run com 99 de ouro. Os preços variam um pouco ao acaso, dentro das faixas, para a loja não ficar previsível. A loja entra no mapa como novo tipo de sala, a partir do andar 3, com no máximo 2 por mapa.

**Para o motor.** Cada relíquia é um objeto com gatilho (um dos ganchos da etapa 2) e efeitos feitos das mesmas peças das cartas. Uma relíquia nova não deve exigir código novo. Peças que faltam: efeito "cura", gancho "ao descansar", gancho "ao derrotar um inimigo" e gancho "ao embaralhar".

## Eventos, maldições e atos 2 e 3 (etapa 7)

Conteúdo original para a etapa 7. Os números são ponto de partida.

**Salas novas no mapa.** Evento (?): a partir do andar 2, de 3 a 4 por mapa. Tesouro: a partir do andar 4, no máximo 1 por mapa. Quando o jogador abre um baú, 80% das vezes recebe de 25 a 40 de ouro e 20% das vezes uma relíquia comum.

**Cartas de maldição (3).** Entram no baralho pela vida e só saem removendo na loja ou por eventos.

| Maldição | Custo | Efeito |
| --- | --- | --- |
| Fardo | Injogável | Só ocupa espaço na mão |
| Corrosão | Injogável | Se estiver na mão ao fim do turno, perde 1 de vida |
| Pavor | Injogável | Ao ser comprada, você recebe 1 Fraco |

**Eventos (8).** Cada evento tem de 2 a 3 escolhas, sempre com custo e benefício. Sorteados pela semente da run, sem repetir na mesma run.

| # | Evento | Escolhas |
| --- | --- | --- |
| 1 | Estátua Dourada | Pegar o ouro: +60 de ouro e recebe Corrosão. Deixar: nada acontece |
| 2 | Fonte Misteriosa | Beber: cura 25% da vida máxima, com 30% de chance de receber Pavor. Lavar o rosto: remove 1 carta à sua escolha. Ir embora |
| 3 | Mercador Perdido | Comprar: perde 50 de ouro e ganha 1 carta incomum aleatória. Vender: remove 1 carta e ganha 40 de ouro. Recusar |
| 4 | Altar Sombrio | Oferecer sangue: perde 10 de vida e ganha 1 relíquia comum. Oferecer uma carta: remove 1 carta e ganha 60 de ouro. Sair |
| 5 | Forja Abandonada | Reforjar: perde 8 de vida e melhora 1 carta. Fundir: remove 2 cartas e ganha 1 carta rara aleatória. Sair |
| 6 | Acampamento de Goblins | Lutar: combate da Dupla de Goblins, com 40 de ouro e 1 carta extra de recompensa. Roubar: 50% de chance de ganhar 60 de ouro, 50% de perder 12 de vida. Passar |
| 7 | Biblioteca Velha | Ler: escolhe 1 entre 3 cartas, mas recebe Pavor. Descansar: cura 20% da vida máxima. Sair |
| 8 | Poço dos Desejos | Jogar 30 de ouro: ganha 1 poção. Jogar 70 de ouro: ganha 1 relíquia incomum. Sair |

**Escala por ato (fórmula única, no motor).** Vida do inimigo × (1 + 0,25 × (ato − 1)) e dano × (1 + 0,15 × (ato − 1)). Os valores das tabelas abaixo já são os do ato, então a fórmula só se aplica a inimigos reaproveitados de outro ato.

**Passagem entre atos.** Ao vencer o chefe, o jogador cura 30% da vida máxima e ganha a recompensa do chefe. Baralho, relíquias, poções e ouro continuam. Vencer o chefe do ato 3 é a vitória da run.

**Ato 2: Catacumbas.** 14 andares, mesmas regras de mapa do ato 1 (andar 1 combate, fogueira antes do chefe, elites a partir do andar 5).

| Inimigo | Vida | Ações (ciclo) | Grupo |
| --- | --- | --- | --- |
| Rato Gigante | 30 | Ataca 8 e aplica 1 Fraco. Ataca 10 | Fácil |
| Aranha | 28 | Ataca 7 e aplica 3 Veneno. Ganha 6 de bloqueio | Fácil |
| Zumbi | 36 | Ataca 10. Ganha 8 de bloqueio. Ataca 12 | Fácil |
| Cavaleiro Caído | 48 | Ganha 10 de bloqueio. Ataca 8 duas vezes. Ataca 14 | Difícil |
| Sacerdote da Cripta | 36 | Invoca 1 Esqueleto (máximo 2). Aplica 2 Fraco. Ataca 9 | Difícil |
| Gárgula | 55 | Ataca 14. Ganha 3 Força. Ataca 10 e aplica 2 Vulnerável | Difícil |

| Elite | Vida | Ações | Pune |
| --- | --- | --- | --- |
| Cavaleiro Negro | 80 | Ataca 16. Ganha 14 de bloqueio. Ataca 8 três vezes | Baralho sem bloqueio |
| Bruxa do Pântano | 66 | Aplica 4 Veneno. Coloca 1 Pavor na pilha de compra. Ataca 12 | Baralho sem cura |
| Golem de Pedra | 90 | Prepara (não ataca). Prepara. Ataca 30 | Baralho de dano lento |

**Chefe do ato 2: Senhor da Cripta (200 de vida).** Fase 1: invoca 2 Esqueletos, aplica 2 Fraco e ataca 14, em ciclo. Fase 2, abaixo de 50%: ganha 3 Força, aplica 5 Veneno e ataca 10 duas vezes, e a cada 3 turnos invoca 1 Esqueleto.

**Ato 3: Cume do Dragão.** 15 andares. Inimigos dos atos 1 e 2 voltam com a escala por ato (×1,5 de vida e ×1,3 de dano), e entram 2 novos grupos.

| Inimigo novo | Vida | Ações (ciclo) | Grupo |
| --- | --- | --- | --- |
| Cavaleiro de Fogo | 70 | Ataca 14 e coloca 1 Queimadura na pilha de compra. Ganha 12 de bloqueio. Ataca 18 | Difícil |
| Arauto da Tempestade | 60 | Aplica 2 Vulnerável em todos. Ataca 12 em todos. Ganha 2 Força | Difícil |

| Elite | Vida | Ações | Pune |
| --- | --- | --- | --- |
| Ogro Ancestral | 120 | Ataca 20. Ganha 4 Força. Ataca 14 e aplica 2 Fraco | Quem não escala bloqueio |
| Sentinela do Cume | 100 | Ganha 20 de bloqueio. Ataca 12 duas vezes. Aplica 2 Vulnerável e 2 Fraco | Baralho sem dano alto |

**Chefe final: Dragão do Cume (300 de vida).** Fase 1: ataca 18, ganha 10 de bloqueio, sopra fogo e causa 10 de dano com 1 Queimadura na pilha, em ciclo. Fase 2, abaixo de 50%: ganha 4 Força e passa a atacar 12 três vezes, com um sopro de 25 de dano a cada 3 turnos. A fase 2 é anunciada antes de acontecer.

**Recompensas por ato.** Ato 2: normal 10 a 16 de ouro, elite 25 a 35, chefe 75 a 95. Ato 3: normal 11 a 17, elite 25 a 35, chefe final sem ouro e com a tela de vitória.

**Para o motor.** Sala de evento com escolhas em dados (texto, custo, efeito), e as peças de efeito "perder vida", "remover carta", "ganhar carta aleatória por raridade", "ganhar relíquia" e "sorteio com chance". Cartas de maldição como tipo de carta. Invocação de inimigos durante o combate, para o Sacerdote da Cripta e o Senhor da Cripta. Cada ato é um conjunto de dados (inimigos, elites, chefe, eventos).

## Segundo personagem: Mago (30 cartas, etapa 8)

O Mago tem 70 de vida e a mecânica própria **Elementos**: cartas de Fogo, Gelo e Raio aplicam um status elemental no alvo, e combinar dois elementos dispara uma **reação**. Divisão das cartas: 4 iniciais, 6 neutras, 6 de Fogo, 6 de Gelo, 6 de Raio e 2 raras de reação.

**Status elementais (novos)**

| Status | Efeito |
| --- | --- |
| Queimar N | No fim do turno do inimigo, ele sofre N de dano e N diminui em 1 |
| Gelado N | Os ataques do inimigo causam N a menos de dano. N diminui em 1 a cada turno |
| Choque N | O próximo dano de carta que o alvo receber causa N a mais, e o Choque some |

**Reações.** Quando um elemento é aplicado a um alvo que já tem outro, a reação dispara e consome os dois status.

| Combinação | Reação | Efeito |
| --- | --- | --- |
| Queimar + Gelado | Vapor | Causa 8 de dano ao alvo |
| Queimar + Choque | Explosão | Causa 10 de dano a todos os inimigos |
| Gelado + Choque | Estilhaço | Causa 8 de dano ao alvo e aplica 2 Vulnerável |

**Relíquia inicial: Cristal Arcano.** A primeira reação de cada combate faz você comprar 2 cartas. **Baralho inicial (10 cartas):** 4 Centelha, 4 Barreira Arcana, 1 Chama e 1 Brisa Gélida.

| # | Carta | Custo | Tipo | Raridade | Efeito | Melhorada |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Centelha | 1 | Ataque | Inicial | Causa 5 de dano | 8 de dano |
| 2 | Barreira Arcana | 1 | Habilidade | Inicial | Ganha 5 de bloqueio | 8 de bloqueio |
| 3 | Chama | 1 | Ataque | Inicial | Causa 3 de dano e aplica 3 Queimar | 4 de dano e 4 Queimar |
| 4 | Brisa Gélida | 1 | Ataque | Inicial | Causa 3 de dano e aplica 2 Gelado | 4 de dano e 3 Gelado |
| 5 | Pulso Arcano | 1 | Ataque | Comum | Causa 8 de dano | 11 de dano |
| 6 | Escudo de Mana | 1 | Habilidade | Comum | Ganha 7 de bloqueio | 10 de bloqueio |
| 7 | Concentração | 0 | Habilidade | Comum | Compre 2 cartas e descarte 1 | Compre 3 |
| 8 | Meditar | 1 | Habilidade | Incomum | Ganha 6 de bloqueio e 1 energia no próximo turno | 8 de bloqueio |
| 9 | Dissipar | 1 | Habilidade | Incomum | Remove seus debuffs (Fraco e Vulnerável) e ganha 6 de bloqueio | 9 de bloqueio |
| 10 | Explosão de Mana | 2 | Ataque | Incomum | Causa 12 de dano a todos os inimigos | 16 de dano |
| 11 | Bola de Fogo | 2 | Ataque | Comum | Causa 10 de dano e aplica 4 Queimar | 14 de dano e 6 Queimar |
| 12 | Labareda | 1 | Ataque | Comum | Causa 6 de dano a todos e aplica 2 Queimar a todos | 8 de dano e 3 Queimar |
| 13 | Sopro Ardente | 1 | Ataque | Comum | Causa 4 de dano e aplica 5 Queimar | 6 de dano e 7 Queimar |
| 14 | Combustão | 1 | Ataque | Incomum | Causa dano igual a 2 vezes o Queimar do alvo e remove o Queimar | 3 vezes |
| 15 | Aura Flamejante | 1 | Poder | Incomum | Sempre que aplicar Queimar, aplica 1 a mais | Custa 0 |
| 16 | Inferno | 3 | Ataque | Rara | Causa 7 de dano 3 vezes a todos e aplica 2 Queimar a todos. Exaurir | 9 de dano |
| 17 | Lança de Gelo | 1 | Ataque | Comum | Causa 7 de dano e aplica 2 Gelado | 10 de dano e 3 Gelado |
| 18 | Armadura de Gelo | 1 | Habilidade | Comum | Ganha 8 de bloqueio e aplica 2 Gelado a todos | 11 de bloqueio |
| 19 | Nevasca | 2 | Ataque | Comum | Causa 5 de dano a todos e aplica 2 Gelado a todos | 8 de dano e 3 Gelado |
| 20 | Geada Profunda | 0 | Habilidade | Incomum | Dobra o Gelado do alvo | Aplica 2 Gelado e dobra o Gelado do alvo |
| 21 | Muro de Gelo | 2 | Habilidade | Incomum | Ganha 14 de bloqueio. Reter | 18 de bloqueio |
| 22 | Era Glacial | 3 | Habilidade | Rara | Aplica 4 Gelado a todos e ganha 15 de bloqueio. Exaurir | Custa 2 |
| 23 | Faísca | 0 | Ataque | Comum | Causa 3 de dano e aplica 1 Choque | 5 de dano e 2 Choque |
| 24 | Cadeia de Raios | 1 | Ataque | Comum | Causa 6 de dano a um inimigo aleatório, 2 vezes | 8 de dano |
| 25 | Carga Estática | 1 | Habilidade | Comum | Aplica 4 Choque a um inimigo | 6 Choque |
| 26 | Trovão | 2 | Ataque | Incomum | Causa 14 de dano e aplica 3 Choque | 18 de dano |
| 27 | Sobrecarga | 1 | Poder | Incomum | No início do seu turno, aplica 1 Choque a todos os inimigos | Custa 0 |
| 28 | Tempestade | 3 | Ataque | Rara | Causa 10 de dano a todos 2 vezes | 14 de dano |
| 29 | Ressonância | 1 | Habilidade | Rara | Aplica 2 Queimar, 2 Gelado e 2 Choque ao alvo, o que dispara as reações. Exaurir | Custa 0 |
| 30 | Mestre dos Elementos | 2 | Poder | Rara | Suas reações causam 50% a mais de dano e fazem você comprar 1 carta | Custa 1 |

**Como o Mago joga.** Fogo acumula dano ao longo do tempo (Combustão transforma isso em dano imediato), Gelo reduz o dano que chega ao jogador, e Raio prepara o alvo para o golpe seguinte. As reações são o ponto alto: aplicar dois elementos diferentes no mesmo alvo vale mais do que repetir o mesmo.

**Para o motor.** Os três status novos, a reação ao aplicar um elemento (gancho "ao aplicar status"), o efeito "dano a um inimigo aleatório", "descartar" como escolha do jogador, e seleção de personagem no início da run, com baralho, vida e relíquia próprios. O pool de recompensas passa a ser por personagem: o Mago só vê as cartas dele (mais as neutras compartilhadas, se houver).

## Salvar, desbloqueios e dificuldade (etapa 9)

Proposta original para a meta-progressão. Números são ponto de partida.

**Salvar a run.** O estado inteiro da run é um objeto simples (personagem, semente, ato, andar, sala atual, mapa, vida, ouro, baralho, relíquias, poções, eventos já vistos, estado do gerador de números aleatórios) que vira JSON com um número de versão do formato.

- Salvamento automático ao entrar no mapa e ao sair de cada sala. Um único espaço de save por perfil.
- Se o jogador fechar no meio de um combate, a run volta ao início dessa sala, com a mesma semente (o resultado sai igual, sem trapaça).
- Tela inicial com "Continuar", "Nova run" e "Abandonar run". Abandonar conta como derrota.
- O save fica no navegador (`localStorage`), com opção de exportar e importar o JSON.
- Se a versão do save for diferente da do jogo, avisar em vez de quebrar.

**Perfil (meta).** Um segundo objeto, separado do save da run: runs jogadas, vitórias por personagem, desbloqueios, maior nível de Ascensão por personagem, e melhores resultados. Nunca é apagado quando a run termina.

**Desbloqueios.** O jogador começa só com o Guerreiro e com parte das cartas e relíquias.

| Marco | Desbloqueia |
| --- | --- |
| Vencer o chefe do ato 1 | O Mago como personagem |
| Vencer o ato 3 com qualquer personagem | Ascensão 1 para ele |
| Derrotar 3 elites em uma run | 3 cartas incomuns (1 por classe e 1 neutra, se houver) |
| Vencer a run com menos de 30% de vida | A relíquia Coração Teimoso |
| Terminar a run com 300 ou mais de ouro | A relíquia Bolsa Sem Fundo |
| Jogar 10 cartas em um único turno | 1 carta rara do Guerreiro |
| Provocar 5 reações em um combate (Mago) | 1 carta rara do Mago |
| Completar 5 runs | Mais 2 eventos no sorteio |

As cartas e relíquias bloqueadas não aparecem nas recompensas nem na loja até serem liberadas. A tela **Feitos do Herói** (antiga tela de desbloqueios) mostra o que falta para cada uma, o personagem dono de cada carta da recompensa (com a cor dele) e a dica da carta ao passar o mouse; ao concluir um feito, o aviso mostra "Feito concluído: nome".

**Ascensão (dificuldade).** 8 níveis por personagem, cumulativos: o nível N inclui todas as regras dos anteriores. Vencer a run em um nível libera o seguinte para aquele personagem.

**Dificuldade base.** Desde o A0, os inimigos têm +15% de vida e +9% de dano (`run.enemyScale` em `data/run.json`, por tipo de luta), e a Ascensão multiplica por cima. Curva-alvo do robô especialista (média dos 9 heróis): A0 sem talentos 40%, A4 com meia árvore 25%, A8 com a árvore completa 15%, A8 sem talentos 0,5%. Jogadores veteranos ficam bem acima do robô.

| Nível | Regra nova |
| --- | --- |
| 1 | O mapa tem 1 elite a mais |
| 2 | Inimigos normais com +10% de vida |
| 3 | A run começa com a maldição Fardo no baralho |
| 4 | 15% menos ouro em recompensas |
| 5 | Chefes com +20% de vida |
| 6 | A fogueira cura 25% em vez de 30% |
| 7 | Inimigos causam +10% de dano |
| 8 | O jogador começa com 10% menos de vida máxima |

**Sementes.** Campo opcional para digitar uma semente ao iniciar a run. Com a mesma semente, o mapa, as recompensas e as lojas saem iguais. Vale para testes e desafios entre amigos.

**Para o motor.** Funções de serializar e restaurar o estado da run com versão. Um módulo de perfil, separado da run. As regras de Ascensão são modificadores em dados, aplicados pelo mesmo ponto de entrada que a fórmula de escala por ato. Os desbloqueios são dados (condição + recompensa) avaliados por ganchos de fim de combate e de fim de run, sem condições espalhadas pelo código.

## Terceiro personagem: Elfa arqueira (30 cartas) — versão antiga

> **Substituída** pela seção "Elfa (revisão: a arqueira paciente)" no fim do documento (Marca que não se gasta, Mira, cartas e árvore novas). Mantida só como histórico.

A Elfa tem 72 de vida e a mecânica própria **Marca**: marcar o alvo faz os ataques seguintes causarem mais dano. Os três estilos são **Caçada** (marcar e detonar), **Chuva** (flechas em vários inimigos) e **Paciência** (cartas com Reter e muito bloqueio). Divisão: 4 iniciais, 6 neutras, 6 de cada estilo e 2 raras.

**Status novo.** **Marca N**: quando o alvo recebe dano de uma carta de ataque, a carta consome 1 Marca dele (uma por alvo atingido, não por golpe) e todos os golpes dela nesse alvo causam 5 de dano a mais. Dano que não vem de carta (aliados, Espinhos, relíquias) não consome nem recebe o bônus. Marca não some com o tempo, só quando é consumida.

**Relíquia inicial: Aljava Antiga.** No início de cada combate, aplique 1 Marca a todos os inimigos. **Baralho inicial (10 cartas):** 4 Flecha, 4 Esquiva, 1 Marcar Alvo e 1 Tiro Rápido. **Desbloqueio:** vencer o chefe do ato 2 com qualquer personagem.

| # | Carta | Custo | Tipo | Raridade | Efeito | Melhorada |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Flecha | 1 | Ataque | Inicial | Causa 6 de dano | 9 de dano |
| 2 | Esquiva | 1 | Habilidade | Inicial | Ganha 5 de bloqueio | 8 de bloqueio |
| 3 | Marcar Alvo | 1 | Habilidade | Inicial | Aplica 2 Marca | Aplica 3 |
| 4 | Tiro Rápido | 0 | Ataque | Inicial | Causa 4 de dano e aplica 1 Marca | 6 de dano |
| 5 | Tiro Certeiro | 1 | Ataque | Comum | Causa 9 de dano | 12 de dano |
| 6 | Retirada | 1 | Habilidade | Comum | Ganha 8 de bloqueio. Reter | 11 de bloqueio |
| 7 | Respirar Fundo | 0 | Habilidade | Comum | Compre 2 cartas e descarte 1 | Compre 3 |
| 8 | Foco | 0 | Habilidade | Incomum | Ganha 1 energia. Exaurir | Compre 1 carta também |
| 9 | Flecha Envenenada | 1 | Ataque | Incomum | Causa 5 de dano e aplica 3 Veneno | 7 de dano e 4 Veneno |
| 10 | Disparo Pesado | 2 | Ataque | Comum | Causa 15 de dano | 20 de dano |
| 11 | Marca Mortal | 1 | Habilidade | Comum | Aplica 3 Marca | Aplica 4 |
| 12 | Flecha Perfurante | 1 | Ataque | Comum | Causa 6 de dano e aplica 1 Marca | 8 de dano e 2 Marca |
| 13 | Caçada | 1 | Ataque | Comum | Causa 5 de dano. Se o alvo tem Marca, compre 1 carta | 8 de dano |
| 14 | Detonar Marca | 1 | Ataque | Incomum | Causa 6 de dano por Marca do alvo e remove todas | 8 por Marca |
| 15 | Instinto Caçador | 1 | Poder | Incomum | No início do seu turno, aplica 1 Marca a um inimigo aleatório | Custa 0 |
| 16 | Execução | 2 | Ataque | Rara | Causa 12 de dano. Se o alvo tem 3 ou mais Marca, causa o triplo | 16 de dano |
| 17 | Chuva de Flechas | 2 | Ataque | Comum | Causa 5 de dano a todos os inimigos | 8 de dano |
| 18 | Flechas Gêmeas | 1 | Ataque | Comum | Causa 4 de dano a inimigos aleatórios, 2 vezes | 6 de dano |
| 19 | Rajada | 1 | Ataque | Comum | Causa 3 de dano a inimigos aleatórios, 3 vezes | 4 de dano |
| 20 | Tiro Ricocheteante | 1 | Ataque | Incomum | Causa 8 de dano ao alvo e metade a todos os outros | 11 de dano |
| 21 | Aljava Cheia | 1 | Poder | Incomum | Ao jogar o 3º ataque no turno, compre 1 carta | Custa 0 |
| 22 | Tempestade de Flechas | 3 | Ataque | Rara | Causa 5 de dano a todos 4 vezes. Exaurir | 7 de dano |
| 23 | Esquiva Rápida | 0 | Habilidade | Comum | Ganha 4 de bloqueio. Reter | 7 de bloqueio |
| 24 | Passo Lateral | 1 | Habilidade | Comum | Ganha 7 de bloqueio e compre 1 carta | 10 de bloqueio |
| 25 | Paciência | 1 | Habilidade | Incomum | Ganha 4 de bloqueio por carta com Reter na sua mão | 5 por carta |
| 26 | Mira Calma | 1 | Poder | Incomum | No fim do turno, cada carta retida na mão dá 3 de bloqueio | 4 de bloqueio e custa 0 |
| 27 | Camuflagem | 2 | Habilidade | Incomum | Ganha 14 de bloqueio e aplica 1 Fraco a todos | 18 de bloqueio |
| 28 | Sombra da Floresta | 2 | Poder | Rara | Você não descarta a mão no fim do turno | Custa 1 |
| 29 | Flecha do Destino | 2 | Ataque | Rara | Causa 20 de dano e aplica 3 Marca a todos os outros | 25 de dano |
| 30 | Olhos da Águia | 1 | Habilidade | Rara | Aplica 2 Marca a todos os inimigos. Exaurir | Custa 0 |

**Como a Elfa joga.** Ela prepara o alvo (Marca) e depois bate nele com vários ataques baratos, com cada golpe consumindo uma Marca. A Chuva funciona melhor em lutas com vários inimigos, e o estilo Paciência segura cartas boas para o turno certo.

**Para o motor.** O status Marca (consumido a cada ataque que atinge o alvo), "dano por Marca", "aplicar Marca a um inimigo aleatório", contador de ataques jogados no turno, cartas com Reter contadas na mão, e a opção "não descartar a mão no fim do turno". Seleção de personagem passa a ter três opções, e o desbloqueio da Elfa entra na lista de marcos.

## Melhorias entre runs (etapa 11)

Objetivo: o jogador sente que evolui mesmo quando perde, sem tornar o jogo fácil demais. Três peças: o **XP da run**, o **nível do personagem** e o **Santuário do Herói** (melhorias compartilhadas, liberadas por marcos). Não existe moeda: a antiga Essência foi removida. Os bônus são pequenos de propósito, e o jogo tem um **Modo Equilibrado** que ignora todos eles.

**XP da run.** Ganho ao fim de toda run, vencida ou não, e calculado direto (os valores abaixo são os mesmos de quando existia a Essência, que valia metade do XP). Ficam em `data/progression.json`, em `runXp`.

| Origem | XP |
| --- | --- |
| Cada andar vencido | 4 |
| Cada elite derrotado | 10 |
| Cada chefe derrotado | 40 |
| Vitória da run | +80 |
| Multiplicador de Ascensão | ×(1 + 0,1 × nível de Ascensão) |

O total arredonda para baixo até um número par (`runXp.round` = 2), e o XP da run é sempre par. Derrota paga o mesmo, sem o bônus de vitória. Assim até uma run ruim rende progresso.

**Nível do personagem.** Cada personagem tem o seu nível, de 1 a 10, que sobe com XP. XP necessário para o próximo nível: 100, 160, 220, 280, 340, 400, 460, 520, 580. Cada nível dá 1 **Ponto de Talento** para gastar na árvore do personagem.

**Árvore de talentos (por personagem).** 6 talentos, cada um com 1 a 2 níveis. Os bônus aplicam no início da run ou do combate.

| Personagem | Talento | Efeito por nível |
| --- | --- | --- |
| Guerreiro | Pele Grossa (2 níveis) | +3 de vida máxima |
| Guerreiro | Mãos Firmes | Golpe inicial causa +1 de dano |
| Guerreiro | Escudo Treinado | Defesa inicial dá +1 de bloqueio |
| Guerreiro | Veterano | Começa cada combate com 3 de bloqueio |
| Guerreiro | Fôlego de Ferro | Medalha de Ferro cura +3 |
| Guerreiro | Herança de Guerra | Escolhe 1 entre 3 cartas incomuns no início da run |
| Mago | Mente Aguçada | Chama e Brisa Gélida iniciais aplicam +1 de elemento |
| Mago | Pele Arcana (2 níveis) | +3 de vida máxima |
| Mago | Reserva de Mana | Cristal Arcano compra +1 carta |
| Mago | Primeira Faísca | A primeira carta elemental de cada combate aplica +1 de elemento |
| Mago | Estudo Arcano | Começa a run com 1 Concentração no baralho |
| Mago | Herança Arcana | Escolhe 1 entre 3 cartas incomuns no início da run |
| Elfa | Olhar Aguçado | Marcar Alvo e Tiro Rápido iniciais aplicam +1 de Marca |
| Elfa | Pele de Floresta (2 níveis) | +3 de vida máxima |
| Elfa | Aljava Maior | Aljava Antiga aplica +1 Marca em cada inimigo (2 no total) |
| Elfa | Pés Leves | Começa cada combate com 3 de bloqueio |
| Elfa | Marca Duradoura | A primeira Marca de cada combate dura 1 ataque a mais |
| Elfa | Herança da Caça | Escolhe 1 entre 3 cartas incomuns no início da run |
| Espadachim Arcano | Pele de Aço (2 níveis) | +3 de vida máxima |
| Espadachim Arcano | Lâmina Afiada | Golpe de Espada e Corte Arcano iniciais causam +1 de dano |
| Espadachim Arcano | Guarda Firme | Guarda e Postura Arcana iniciais dão +1 de bloqueio |
| Espadachim Arcano | Bússola Calibrada | A Bússola Arcana dá +1 de Combo (2 no total; a Carga Arcana continua 1) |
| Espadachim Arcano | Primeiro Movimento | O primeiro ataque de cada combate dá +1 de Combo |
| Espadachim Arcano | Herança da Lâmina | Escolhe 1 entre 3 cartas incomuns no início da run |
| Bruxa Astral | Pele Estelar (2 níveis) | +3 de vida máxima |
| Bruxa Astral | Foco Estelar | Projétil Estelar inicial causa +1 de dano |
| Bruxa Astral | Véu Reforçado | Véu Estelar inicial dá +1 de bloqueio |
| Bruxa Astral | Astrolábio Polido | O Astrolábio de Prata também compra 1 carta |
| Bruxa Astral | Órbita Inicial | A primeira vez em cada combate que uma carta avança a fase, compra 1 carta (o avanço do início do turno não conta) |
| Bruxa Astral | Herança Cósmica | Escolhe 1 entre 3 cartas incomuns no início da run |

**Santuário do Herói (compartilhada, liberada por marcos).** Vale para todos os personagens. Nada se compra e não há reset: cada nível é liberado por um marco e o nível máximo da melhoria é o número de marcos dela (`unlocks` em `data/progression.json`).

**Ligar e desligar.** Depois de liberada por um marco (pelo menos 1 nível), cada melhoria pode ser desligada e ligada de novo, para o jogador testar builds por diversão. O padrão é ligada. Desligada, a melhoria vale nível 0 na run (todos os níveis dela ficam sem efeito); o nível liberado não se perde, e ligar de novo devolve o efeito. Melhoria ainda bloqueada não pode ser alternada. Na tela, cada melhoria liberada mostra LIGADA ou DESLIGADA, e o painel tem o botão Liga/Desliga (a bloqueada mostra BLOQUEADA). Para alternar: clicar de novo no emblema já selecionado, clicar no botão do painel, Enter ou Espaço, ou apertar de novo a tecla de número (1 a 7) da melhoria já selecionada. A escolha fica guardada no perfil.

| Melhoria | Níveis | Efeito por nível | Marcos (um por nível, na ordem) |
| --- | --- | --- | --- |
| Bolsa de Viagem | 3 | +10 de ouro inicial | Nível 6 com qualquer herói; vencer em A4 com 3 heróis diferentes; vencer em A5 com 5 heróis diferentes |
| Corpo Forte | 3 | +2 de vida máxima | Nível 16 com qualquer herói; vencer em A5 com 3 heróis diferentes; vencer em A7 com 6 heróis diferentes |
| Bolso Extra | 1 | +1 espaço de poção | Vencer em A6 com 4 heróis diferentes |
| Acampamento Melhor | 2 | A fogueira cura +5% | Vencer em A4 com 2 heróis diferentes; vencer em A6 com 5 heróis diferentes |
| Mercador Amigo | 3 | Preços da loja −5% | Derrotar o chefe do ato 1 com 3 heróis diferentes; vencer em A4 com 3 heróis diferentes; vencer em A6 com 6 heróis diferentes |
| Olho para Raridades | 2 | +3% de chance de carta rara nas recompensas | Vencer em A4 com 2 heróis diferentes; vencer em A5 com o Necromante |
| Segunda Chance | 1 | Uma vez por run, ao chegar a 0 de vida, volta com 10% | Vencer em A8 com 3 heróis diferentes |

**Limites para não quebrar o jogo.** A soma de todos os bônus de vida não passa de 20% da vida inicial. Não há melhoria que dê energia ou compra de cartas fixa para sempre. A Ascensão aumenta a dificuldade na mesma medida em que o jogador evolui.

**Modo Equilibrado.** Opção na tela de nova run que ignora nível, talentos e Santuário do Herói e começa todo mundo igual. Runs desse modo não dão XP, mas contam para os Feitos do Herói (desbloqueios de conteúdo). A tela de nova run mostra um aviso quando o modo está ligado.

**Telas novas.** Resumo da run (XP da run por origem, XP ganho, subida de nível e o aviso do teto de Ascensão), árvore de talentos, Santuário do Herói e a tela de personagem, com nível, XP e talentos ativos.

**Para o motor.** O perfil (etapa 9) guarda o XP, o nível e os talentos por personagem e os níveis do Santuário do Herói (sem moeda). Cada melhoria é um dado (id, marcos, efeito) aplicado como modificador na criação da run, pelo mesmo ponto de entrada da Ascensão. O Modo Equilibrado apenas não aplica essa lista.

## Espadachim Arcano (4ª classe, etapa 12)

Classe de dano em sequência. Combina técnica de espada com energia arcana. É o único herói que recompensa jogar muitas cartas no mesmo turno, e fica ao lado do Guerreiro (tanque), do Mago (elementos) e da Elfa (Marca). Entra como 4ª classe para validar o visual e o estilo de jogo. O Guerreiro continua no jogo.

**Visão geral**

| Item | Valor |
| --- | --- |
| Vida inicial | 72 |
| Energia por turno | 3 |
| Cartas por turno | 5 |
| Deck inicial | 10 cartas: 4 Golpe de Espada, 4 Guarda, 1 Corte Arcano, 1 Postura Arcana |
| Pool total | 30 cartas (4 iniciais + 26 de recompensa) |
| Relíquia inicial | Bússola Arcana: o primeiro turno de cada combate começa com 1 de Combo e 1 de Carga Arcana |
| Sprite | 160x160, âncora (80,152); animações parado, atacar, dano, morrer, defesa, vitória, habilidade |

**Mecânica própria: Combo**

- Combo é um contador do turno. Sobe 1 cada vez que você joga uma carta (qualquer tipo) e zera no fim do seu turno.
- Cartas com "Combo N+" ganham um efeito extra quando o contador está em N ou mais. O contador é contado antes da carta que está sendo jogada.
- Golpes múltiplos de uma mesma carta (como o Combo Fluido) contam como UMA carta jogada, não como vários golpes.
- Combo não é perdido ao receber dano. Não passa de um turno para o outro. Trava de segurança: no máximo 100 cartas jogadas por turno; ao chegar nesse limite, o turno do jogador termina.

**Status próprio: Carga Arcana**

- Status permanente até o fim do combate (não zera no turno).
- Cada acúmulo de Carga Arcana faz seus ataques causarem +1 de dano.
- Algumas cartas gastam a Carga para causar muito dano de uma vez (Descarga Arcana, Eclipse).
- Não conta como Força: o Dano de Força e a Carga Arcana somam, cada um por si.

**Arquétipos**

- **Fluxo (Combo):** cartas baratas de custo 0 e 1, compra de cartas e Combo alto. Joga muitas cartas por turno e termina com um Finalizador.
- **Lâmina Arcana (Carga):** acumula Carga Arcana por vários turnos e gasta em golpes enormes. Joga menos cartas, mas mais fortes.

**Cartas (30)**

Legenda: C = comum, I = incomum, R = rara, P = poder. Custo entre parênteses. Valores iniciais, para balancear com o robô.

| # | Carta | Tipo | Raridade | Custo | Efeito |
| --- | --- | --- | --- | --- | --- |
| 1 | Golpe de Espada | Ataque | Inicial | 1 | Cause 6 de dano. |
| 2 | Guarda | Habilidade | Inicial | 1 | Ganhe 5 de bloqueio. |
| 3 | Corte Arcano | Ataque | Inicial | 1 | Cause 7 de dano. |
| 4 | Postura Arcana | Habilidade | Inicial | 1 | Ganhe 7 de bloqueio. |
| 5 | Combo Fluido | Ataque | C | 2 | Cause 6 de dano 2 vezes. |
| 6 | Estocada Rápida | Ataque | C | 0 | Cause 4 de dano. |
| 7 | Passo Lateral | Habilidade | C | 0 | Ganhe 3 de bloqueio. Compre 1 carta. |
| 8 | Ritmo | Ataque | C | 1 | Cause 6 de dano. Ganhe +1 de Combo extra. |
| 9 | Reflexo | Habilidade | C | 1 | Ganhe 7 de bloqueio. Combo 3+: compre 1 carta. |
| 10 | Corte em Arco | Ataque | C | 1 | Cause 4 de dano a todos os inimigos. |
| 11 | Finalizador | Ataque | I | 1 | Cause 3 de dano por ponto de Combo. |
| 12 | Dança das Lâminas | Ataque | I | 1 | Cause 5 de dano a todos os inimigos. Combo 3+: cause novamente. |
| 13 | Tempestade de Aço | Ataque | I | 2 | Cause 2 de dano por carta jogada neste turno (inclui esta; no máximo 10 cartas). |
| 14 | Fôlego | Habilidade | I | 0 | Ganhe 1 de energia. Ganhe +1 de Combo. Exaurir. |
| 15 | Sequência Perfeita | Ataque | R | 2 | Cause 4 de dano 4 vezes. |
| 16 | Ritmo Perfeito | Poder | R | 1 | Comece cada turno com 2 de Combo. |
| 17 | Mestre de Combos | Poder | R | 2 | Sempre que o Combo chegar a 5, ganhe 1 de energia (1 vez por turno). |
| 18 | Lâmina Encantada | Habilidade | C | 1 | Ganhe 2 de Carga Arcana. |
| 19 | Canalizar | Ataque | C | 1 | Cause 6 de dano. Ganhe 1 de Carga Arcana. |
| 20 | Escudo de Energia | Habilidade | C | 1 | Ganhe 7 de bloqueio. Ganhe 1 de Carga Arcana. |
| 21 | Investida Etérea | Ataque | I | 2 | Cause 11 de dano. Sua próxima carta custa 0. |
| 22 | Descarga Arcana | Ataque | I | 2 | Cause 8 de dano, mais 3 por Carga Arcana. Perca toda a Carga. |
| 23 | Ressonância | Habilidade | I | 1 | Dobre sua Carga Arcana. Exaurir. |
| 24 | Aura Turquesa | Poder | I | 1 | No fim do turno, ganhe 1 de Carga Arcana. |
| 25 | Corte Dimensional | Ataque | R | 2 | Cause 12 de dano a todos os inimigos. Custa 1 a menos com 3+ de Carga Arcana. |
| 26 | Espada Viva | Poder | R | 2 | Sempre que jogar um ataque, ganhe 1 de Carga Arcana. |
| 27 | Eclipse | Ataque | R | 3 | Cause 20 de dano, mais 2 por Carga Arcana. Perca toda a Carga. Exaurir. (upgrade: 24, mais 3 por Carga) |
| 28 | Concentração | Habilidade | C | 1 | Compre 2 cartas. Descarte 1. |
| 29 | Contra-Ataque | Habilidade | I | 1 | Ganhe 8 de bloqueio. Quando for atacado neste turno, cause 4 de dano ao atacante. |
| 30 | Foco de Batalha | Habilidade | I | 2 | Ganhe 14 de bloqueio. Combo 3+: ganhe 2 de Carga Arcana. |

**Sprites e efeitos por carta**

| Evento | Animação do herói | Efeito |
| --- | --- | --- |
| Ataque comum (Golpe, Canalizar, Ritmo) | atacar | corte\_arcano + impacto no alvo |
| Ataque em todos (Corte em Arco, Dança das Lâminas) | atacar | corte\_arcano em cada alvo |
| Investida Etérea, Eclipse | habilidade | estocada + impacto |
| Bloqueio | defesa | escudo arcano |
| Poder, ganhar Carga Arcana | habilidade | redemoinho |
| Corte Dimensional | habilidade | corte\_dimensional em todos os alvos |
| Vitória | vitoria | redemoinho em loop |

**Pontos a confirmar no teste**

- Se o Combo sobe rápido demais com cartas de custo 0 (risco de loop de compra com Passo Lateral e Fôlego).
- Se Sequência Perfeita e Tempestade de Aço quebram o equilíbrio do Ato 1.
- Se a Carga Arcana compete bem com o Combo, ou se o jogador sempre escolhe um só arquétipo.
- Custo e efeito de Eclipse (20+ de dano a 3 de energia).
- Retrato, ícone e arte das cartas: aguardando a entrega do ChatGPT.

## Rebalanceamento do Espadachim Arcano e da Bruxa Astral (4 de dezembro de 2026)

Aplicado em `data/cards.json` (os valores das tabelas de cada classe acima já são os novos; entre parênteses, a versão melhorada).

| Classe | Carta | Antes | Depois |
|---|---|---|---|
| Espadachim | Corte Arcano | 8 de dano (11) | 7 (10) |
| Espadachim | Postura Arcana | 8 de bloqueio (11) | 7 (10) |
| Espadachim | Investida Etérea | 14 de dano (18) | 11 (14); a próxima carta continua custando 0 |
| Espadachim | Tempestade de Aço | 3 de dano por carta (4) | 2 (3), contando no máximo 10 cartas |
| Bruxa | Lua Eterna | custo 2 (1) | custo 3 (2) |
| Bruxa | Singularidade | custo 2 | custo 1 |
| Bruxa | Constelação | custo 2 (1) | custo 1 (0) |
| Bruxa | Fenda no Tempo | melhorada: 1 de energia, sem Exaurir | melhorada: 2 de energia, avança a fase, Exaurir |
| Bruxa | Poeira Cósmica (`poeira-cosmica`) | substituída por **Lua Nova** (`lua-nova`): habilidade comum, custo 0, 4 de bloqueio (6); Crescente: ganhe 1 de energia | |
| Bruxa | Maré Noturna (`mare-noturna`) | substituída por **Maré Crescente** (`mare-crescente`): habilidade incomum, custo 1, 6 de bloqueio (8), Reter; Crescente: compre 2 cartas | |

Saves antigos: um id antigo no baralho (ou em recompensas e lojas) vira a carta nova correspondente ao carregar, depois de conferida a assinatura do save (`CARTAS_RENOMEADAS` em `src/engine/save.ts`).

Resultado do robô (300 runs por herói, as mesmas sementes antes e depois; só Espadachim e Bruxa mudaram):

| Herói | | Vence o Ato 1 | Chega ao Ato 3 | Chega ao chefe final | Vence a run | Vida média ao entrar no chefe do Ato 1 |
|---|---|---|---|---|---|---|
| Espadachim | antes | 92,0% | 11,0% | 2,3% | 0,7% | 85% |
| Espadachim | depois | 90,7% | 9,0% | 1,7% | 0,7% | 85% |
| Bruxa Astral | antes | 84,0% | 2,0% | 1,0% | 0,0% | 85% |
| Bruxa Astral | depois | 89,3% | 4,0% | 1,7% | 0,0% | 86% |

Ficou como está, sem outros ajustes: o Guerreiro (93,7% no Ato 1) e o Espadachim (90,7%) seguem bem acima do Mago (57,0%) e da Elfa (58,7%); a Bruxa (89,3%) subiu para perto do grupo de cima. Nenhuma classe vence a run completa com frequência.

## Pendências guardadas de balanceamento

Estado em 3 de dezembro de 2026, depois de 6 rodadas com o robô de simulação (`npm run sim`). Nada disto altera `data/` ainda.

**Rework do Espadachim Arcano (a fazer)**

A classe está forte demais e quase unidimensional. Com 500 runs: 90,8% a 92,5% de vitória no Ato 1 e 11,4% de chegada ao Ato 3 (a melhor entre as quatro). O robô escolhe quase só o arquétipo de Carga (Contra-Ataque 92%, Dança das Lâminas 82%, Aura Turquesa 78%, Ressonância 74%) e ignora o de Combo (Combo Fluido 1,3%, Tempestade de Aço 2,8%, Reflexo 2,5%, Corte em Arco 3,2%, Estocada Rápida 3,6%). O rework deve:

- enfraquecer o motor de Carga (candidatos: Contra-Ataque 8 de bloqueio e 4 de dano para 7 e 3; Dança das Lâminas de 5 para 4; revisar Aura Turquesa e Ressonância);
- dar força de verdade ao arquétipo de Combo (Combo Fluido a custo 1 com 5 de dano duas vezes; Tempestade de Aço com 4 de dano por carta; revisar Mestre de Combos e Sequência Perfeita);
- manter a identidade: Combo (contador do turno) e Carga Arcana (status permanente);
- ser decidido com dados de run completa (Atos 2 e 3), não só do Ato 1.

**Resultados até aqui (500 runs, Ato 1, valores atuais)**

| Classe | Vitória no Ato 1 | Chega ao Ato 3 | Vence a run |
| --- | --- | --- | --- |
| Guerreiro | 92,0% | 2,2% | 0,0% |
| Espadachim | 90,8% | 11,4% | 0,6% |
| Elfa | 59,2% | 0,0% | 0,0% |
| Mago | 57,6% | 1,6% | 0,0% |

- O Ato 1 é fácil e o Ato 2 é uma parede: a maioria das mortes do Ato 2 é em combates comuns e elites nos andares 2 a 8, não no chefe. Pode ser a escala dos inimigos ou o robô (foi calibrado só no Ato 1, limita o baralho a 18 cartas e descansa só abaixo de 70% de vida).
- O Mago e a Elfa chegam ao chefe do Ato 1 com 10 a 15 pontos de vida a menos que as outras classes. Quase todas as mortes deles são no Rei Ogro.
- Pacote já medido para o Ato 1 (aplicar só depois de definir o Ato 2): Mago com 70 de vida, Elfa com 72 e fogueira do Ato 1 de 30% para 40%. Dá cerca de 70% de vitória para as duas no Ato 1.
- Usar só a vida para chegar a 75% inverteria as identidades (Mago com 78 e Guerreiro com 60). Descartado.
- Metas provisórias para o robô: chegar ao Ato 3 em 40 a 60% das runs e vencer a run em 10 a 20%. Para o Ato 1, aproximar as classes (no máximo 10 a 15 pontos de diferença) elevando as fracas; nerf só depois, com dados dos três atos.
- Cartas quase nunca escolhidas, para revisar depois: Mago (Combustão e Escudo de Mana 0%, Dissipar, Pulso Arcano, Geada Profunda e Mestre dos Elementos de 1 a 3%); Elfa (Paciência e Chuva de Flechas 0%, Caçada 0,5%, Tiro Ricocheteante 3%).

**Prompt guardado: rodada 6 (diagnóstico do Ato 2)**

```
Balanceamento, rodada 6: diagnóstico do Ato 2. Nada em data/ nem no GAME_DESIGN.md muda.

1. Escala: mostre os multiplicadores e a fórmula de escala por ato dos dados (vida
   e dano dos inimigos no Ato 2 contra o Ato 1). Para os combates comuns do Ato 2
   (andares 1 a 8), mostre a vida e o dano por turno médios, ao lado dos comuns do
   Ato 1 (7,6 por turno), e a razão entre os dois.

2. Poder do jogador: ao entrar no Ato 2, para cada classe, mostre o tamanho médio
   do baralho, o dano causado por turno, a vida e as relíquias. Compare com o fim
   do Ato 1.

3. Sensibilidade (500 runs, run completa, 4 classes): multiplique a vida e o dano dos
   inimigos do Ato 2 por 1,0 (atual), 0,9, 0,8 e 0,7, e mostre em uma tabela
   "chega ao Ato 3" e "vence a run" por classe.

4. Limites do robô (Espadachim e Mago, 500 runs, valores atuais): teste, um de cada
   vez, (a) teto de baralho de 18 para 25, (b) descansar abaixo de 85% da
   vida em vez de 70%, (c) o robô compra e usa poções e relíquias na loja, se ele ainda não
   faz. Mostre o efeito de cada um em "chega ao Ato 3".

Se algum item não for possível de medir, diga qual e pare. Tabelas curtas. Rode build e
testes. Commit no final, sem push.
```

## Pipeline de arte de personagem (ficha de produção)

Fluxo validado com o Espadachim Arcano. Cada personagem novo repete os mesmos passos, na mesma ordem. Todo arquivo do ChatGPT passa pelo validador antes de entrar no jogo.

**Passos**

1. **Prancha de conceito.** Uma imagem única com o personagem em pé, turnaround, detalhes, expressões, paleta, sprites de combate, efeitos, arma e ícones. É a referência de tudo: anexar a prancha em todo pedido seguinte, senão o ChatGPT inventa outro personagem.
2. **Folha de combate (160x160 por quadro).** Animações: parado (6), atacar (8), dano (3), morrer (8), defesa (6), vitória (6), habilidade (8). Total de 45 quadros, 7200x160 px. Pedir em duas levas (primeiro parado, atacar, dano e morrer; depois defesa, vitória e habilidade, mantendo os quadros antigos intactos).
3. **Efeitos (192x192 por quadro).** Corte, impacto, redemoinho e estocada, em folhas separadas, mais o escudo (160x160). Paleta própria de até 16 cores.
4. **Retratos.** Pedir uma ilustração em pé a partir da prancha; o card de seleção (272x470), as expressões do rosto (3 quadros, neutro, dano e vitória, 96x96 e 48x48) e o ícone (48 e 32) são convertidos para a grade de pixels a partir dessa ilustração.
5. **Integração.** Arquivos em `public/assets/sprites/herois/<personagem>/`, o JSON da folha e o catálogo (`src/render/catalogo.ts`) apontam para eles; efeitos em `efeitos/`, retratos em `retratos/`.

**Regras de arquivo da folha de combate**

- PNG RGBA, quadros de 160x160, tamanho exato, sem semitransparência e sem antialiasing.
- No máximo 64 cores (a paleta do personagem inteira).
- Âncora (80, 152): os pés ficam na mesma linha em todos os quadros.
- O herói olha para a direita (inimigos são espelhados no código).
- Todos os quadros de uma animação devem ser diferentes entre si; "dano" com pelo menos 2 quadros distintos.
- A silhueta não pode ter fenda horizontal: nada de empurrar a parte de cima do corpo para cima e deixar um espaço vazio na cintura (aconteceu na v3 do Espadachim).
- JSON em português: `frame {largura, altura}`, `ancora {x, y}`, `animacoes {parado, atacar, dano, morrer, defesa, vitoria, habilidade}` com `quadros`, `fps`, `loop`, e `efeito_escudo {arquivo, quadros, fps, loop}`.

**Erros já vistos (lista de verificação)**

- Tamanho diferente do pedido (a folha de 64 px quando pediam 160, o card de 953x1650).
- Imagem grande reduzida: milhares de cores e nenhum bloco de pixel real. Pedir sempre "desenhado direto na grade" e conferir.
- Fenda na cintura no idle.
- Fundo removido com sobra quadriculada nas bordas.
- Quadros repetidos nas animações (idle e dano).
- Efeito pequeno demais, com 3 cores.
- Um arquivo da pasta do jogo sobrescrito por uma cópia antiga. Conferir o conteúdo no próprio jogo.

**Validador:** `python3 validar_sprites.py PASTA --perfil heroi` (cores, semitransparência, quadros, pés, quadros ampliados, quadro vazio ou cortado, fenda horizontal).

### Padrão de escala dos heróis (decidido em 11/12/2026)

O elenco foi desenhado em duas escalas: Guerreiro, Arcano e Assassino com a cabeça ~1,5x maior que Maga, Elfa, Necromante e Bruxa (Alquimista e Guardião no meio). **O padrão do jogo é a cabeça maior**, porque deixa os detalhes legíveis. Referência: Guerreiro v1 (mais forte e um pouco mais baixo, mesma proporção), Arcano v9 e Assassino v2 em 100%; imagem `relatorios/referencia/escala_padrao_herois.png`.

**Medidas no quadro de entrega (224x224, pés em (112, 212), virado para a direita):**
- Cabeça (topo do cabelo/capuz até o queixo): 28 a 32 px (vira 20 a 23 px no jogo).
- Corpo em pé: 6 a 6,5 cabeças, ou seja, 180 a 190 px dos pés ao topo da cabeça (topo em y ≈ 24 a 32). Ombros com cerca de 2 cabeças de largura.
- Chapéu, capuz alto, cajado ou arma podem passar da cabeça, mas nada acima de y = 6 nem fora das laterais.
- A pose de parado pode ser de guarda (levemente agachada); a escala da cabeça não muda com a pose.
- Personagem "alto" (Bruxa) ou "baixo e largo" (Guerreiro) muda a proporção do corpo, nunca o tamanho da cabeça.

**Bloco obrigatório em todo prompt de sprite de herói para o GPT:**
> ESCALA PADRÃO DO JOGO: quadro 224x224, pés em (112,212). Cabeça com 28 a 32 px de altura; corpo em pé com 6 a 6,5 cabeças (topo da cabeça em y≈24 a 32). Mesma escala do Arcano e do Assassino (anexar um quadro de parado de cada como referência de tamanho). Não desenhar com proporções esguias de 8 a 10 cabeças.

**Situação atual (paliativo):** as folhas Arcano v10, Assassino v3 e Guerreiro v2 (80%) e Alquimista v3 e Guardião v2 (90%) foram reduzidas para igualar ao grupo esguio enquanto ele não é redesenhado. Quando Maga, Elfa, Necromante e Bruxa forem refeitos no padrão, voltar Arcano v9, Assassino v2, Guerreiro v1 e refazer Alquimista e Guardião no padrão (as folhas originais ficam guardadas na pasta de cada herói).

## Conta e save na nuvem (etapa 13) e co-op (etapa 14)

**Decisões da etapa 13**

- Serviço: Supabase (Postgres, login e regras de segurança por usuário). O jogo continua estático na Vercel e fala direto com o Supabase pelo navegador.
- Login opcional para jogar sozinho (sem conta, o save fica no navegador). **Co-op exige conta**, com apelido único.
- Dados: `perfis` (user\_id, apelido único, criado\_em) e `saves` (user\_id, dados do perfil, dados da run em andamento, versão, atualizado\_em). Cada usuário só lê e grava o próprio registro (Row Level Security).
- Conflito entre save local e da nuvem: mostrar as duas datas e deixar o jogador escolher; nunca sobrescrever em silêncio.
- Chaves: a chave "anon" fica no jogo (`.env`); a `service_role` nunca.
- Privacidade (LGPD): consentimento ao criar a conta, política curta e botão de apagar conta e dados.
- Plano gratuito: 50 mil usuários ativos por mês e 500 MB de banco, mas o projeto pausa após 1 semana sem uso. Para abrir ao público, usar plano pago.

**Preparação para o co-op (feita já na etapa 13)**

- Identidade pública separada do save privado: o apelido fica em `perfis`, para depois aparecer na sala e na lista de amigos sem expor o save.
- Função pura de **hash do estado do jogo** e teste de determinismo (mesma semente e mesma lista de ações dão o mesmo hash em dezenas de runs). É a base para detectar dessincronização entre jogadores.
- Auditoria do motor (sem refatorar): onde ele supõe um único jogador, se há `Math.random` ou relógio dentro da lógica, se as ações são comandos serializáveis e se um combate pode ser refeito a partir da semente e das ações.

**Co-op (etapa 14, a projetar)**

Direção proposta: partidas privadas entre amigos (código de sala), sem matchmaking e sem ranking. Todos os clientes rodam o mesmo motor determinístico com a mesma semente e trocam só as ações dos jogadores (lockstep), por um canal em tempo real (Supabase Realtime), com um jogador como anfitrião que ordena as ações e o hash do estado para conferir a sincronia. Como cada jogador usa uma conexão em tempo real e o plano gratuito permite 200 simultâneas, isso comporta cerca de 100 salas de 2 jogadores no teste.

Decisões em aberto:

- Número de jogadores (2, ou até 3 ou 4).
- Mapa compartilhado (todos andam juntos) ou caminhos separados que se encontram nos combates.
- Vida: cada um com a sua ou uma reserva compartilhada.
- Inimigos: vida e dano escalam com o número de jogadores; quem alvo os inimigos mira.
- Turno: todos jogam ao mesmo tempo e o turno acaba quando todos confirmam, ou um de cada vez.
- Loja, fogueira, eventos e recompensas por jogador.
- Cartas de apoio entre jogadores (curar, dar bloqueio ao aliado) para cada classe.
- O que acontece se um jogador cai da conexão (esperar, passar a vez, bot).

## Bruxa Astral (5ª classe)

Classe de magia e controle. Dobra o tempo por meio das fases da lua e usa o cosmos para atingir vários inimigos, enfraquecê-los e planejar o turno. Fica ao lado do Guerreiro (tanque), do Mago (elementos), da Elfa (Marca) e do Espadachim (Combo e Carga). Proposta de projeto: valores iniciais, para balancear com o robô depois de implementada.

### Visão geral

| Item | Valor |
| --- | --- |
| Vida inicial | 70 |
| Energia por turno | 3 |
| Cartas por turno | 5 |
| Deck inicial | 10 cartas: 4 Projétil Estelar, 4 Véu Estelar, 1 Pulso Lunar, 1 Girar Astros |
| Pool total | 30 cartas (4 iniciais + 26 de recompensa) |
| Relíquia inicial | Astrolábio de Prata: a primeira vez em cada combate que a fase mudar para Lua Cheia, ganhe 1 de energia |
| Desbloqueio | Liberada por padrão desde o início, como o Espadachim (regra de desbloqueio a definir depois) |
| Sprite | 160x160, âncora (80,152), 45 quadros, voltada para a direita |

### Mecânica própria: Fases da Lua

O combate começa na Lua Crescente. No início de cada turno seguinte, a fase avança sozinha para a próxima, em ciclo: Crescente, Cheia, Minguante, Crescente... Cartas podem avançar a fase na hora ("Avance a fase"). A fase atual vale para o jogador inteiro e aparece num indicador de 3 luas no HUD.

| Fase | Bônus passivo | Quando vale |
| --- | --- | --- |
| Lua Crescente | Compre 1 carta extra | No início do turno em que a fase for Crescente |
| Lua Cheia | Seus ataques causam +3 de dano | Enquanto a fase for Cheia |
| Lua Minguante | Ganhe 5 de bloqueio | Ao encerrar o turno em Minguante |

Palavras de carta: "Crescente:", "Cheia:" e "Minguante:" dão um efeito extra se a fase atual for aquela, conferida antes da carta fazer qualquer coisa. "Avance a fase" move uma fase para a frente e os bônus passivos da nova fase valem na hora (o de Crescente, que é de início de turno, só vale no início do turno). "Avance a fase 2 vezes" pula uma fase. A fase persiste só até o fim do combate.

Por que funciona: o ciclo de 3 turnos ensina o ritmo (preparar, atacar, proteger), e as cartas de "avançar" dão controle do tempo, que é a fantasia da classe. Usa regras que o motor já tem (comprar, dano, bloqueio, Vulnerável, Fraco, Atordoado) mais um contador novo.

### Arquétipos

- **Lua Cheia (explosão):** avança a fase até a Cheia e joga ataques fortes na janela de dano. Cometa, Supernova, Chuva de Meteoros, Colapso Astral.
- **Lua Crescente (fluxo):** compra de cartas e preparação, com cartas baratas que avançam a fase. Alinhamento, Constelação, Fulgor, Órbita Veloz.
- **Lua Minguante (controle):** debuffs e bloqueio na fase defensiva. Singularidade, Gravidade, Escudo de Cristal, Buraco Negro.

### Cartas (30)

Legenda: C = comum, I = incomum, R = rara, P = poder. "Avance a fase" move Crescente para Cheia, Cheia para Minguante e Minguante para Crescente.

| # | Carta | Tipo | Raridade | Custo | Efeito |
| --- | --- | --- | --- | --- | --- |
| 1 | Projétil Estelar | Ataque | Inicial | 1 | Cause 6 de dano. |
| 2 | Véu Estelar | Habilidade | Inicial | 1 | Ganhe 5 de bloqueio. |
| 3 | Pulso Lunar | Ataque | Inicial | 1 | Cause 5 de dano. Cheia: cause 9. |
| 4 | Girar Astros | Habilidade | Inicial | 1 | Avance a fase. Compre 1 carta. |
| 5 | Orvalho Estelar | Habilidade | C | 0 | Ganhe 3 de bloqueio. Crescente: compre 1 carta. |
| 6 | Alinhamento | Habilidade | C | 1 | Compre 2 cartas. Avance a fase. |
| 7 | Cometa | Ataque | C | 1 | Cause 7 de dano. Cheia: cause 12. |
| 8 | Chuva de Meteoros | Ataque | C | 2 | Cause 5 de dano a todos os inimigos. Cheia: cause 9. |
| 9 | Lança Celeste | Ataque | C | 1 | Cause 8 de dano. Avance a fase. |
| 10 | Fulgor | Habilidade | C | 0 | Ganhe 3 de bloqueio. Avance a fase. |
| 11 | Escudo de Cristal | Habilidade | C | 1 | Ganhe 7 de bloqueio. Minguante: ganhe 11. |
| 12 | Eclipse Parcial | Habilidade | C | 1 | Aplique 2 Fraco. Minguante: aplique também 2 Vulnerável. |
| 13 | Lua Nova | Habilidade | C | 0 | Ganhe 4 de bloqueio. Crescente: ganhe 1 de energia. |
| 14 | Raio Lunar | Ataque | C | 1 | Cause 6 de dano. Crescente: compre 1 carta. |
| 15 | Fragmento Estelar | Ataque | C | 1 | Cause 4 de dano 2 vezes. Cheia: 3 vezes. |
| 16 | Singularidade | Habilidade | I | 1 | Aplique 2 Vulnerável. Minguante: aplique 3. |
| 17 | Constelação | Habilidade | I | 1 | Compre 2 cartas. Avance a fase 2 vezes. |
| 18 | Supernova | Ataque | I | 2 | Cause 12 de dano. Cheia: cause 20. |
| 19 | Maré Crescente | Habilidade | I | 1 | Ganhe 6 de bloqueio. Reter. Crescente: compre 2 cartas. |
| 20 | Gravidade | Habilidade | I | 1 | Aplique 1 Vulnerável a todos os inimigos. Minguante: aplique 2. |
| 21 | Fenda no Tempo | Habilidade | I | 0 | Ganhe 1 de energia. Avance a fase. Exaurir. |
| 22 | Maré Lunar | Poder | I | 1 | Sempre que a fase avançar, ganhe 2 de bloqueio. |
| 23 | Órbita Veloz | Poder | I | 1 | Sempre que a fase avançar, compre 1 carta (1 vez por turno). |
| 24 | Aurora | Ataque | I | 2 | Cause 8 de dano a todos os inimigos. Ganhe 6 de bloqueio. |
| 25 | Colapso Astral | Ataque | R | 3 | Cause 18 de dano a todos os inimigos. Exaurir. |
| 26 | Buraco Negro | Habilidade | R | 3 | Atordoe 1 inimigo e aplique 3 Vulnerável a ele. Exaurir. |
| 27 | Eclipse Total | Poder | R | 3 | Os bônus das três fases ficam ativos ao mesmo tempo. |
| 28 | Lua Eterna | Poder | R | 3 | A fase não avança mais sozinha no início do turno (só por cartas). |
| 29 | Chuva de Estrelas | Ataque | R | 2 | Cause 4 de dano 5 vezes a inimigos aleatórios. |
| 30 | Mestra do Cosmos | Poder | R | 2 | Sempre que a fase mudar para Lua Cheia, cause 6 de dano a todos os inimigos. |

Cartas da prancha de conceito ajustadas: Projétil Estelar (cause 6) e Singularidade (2 Vulnerável) ficaram como no desenho, Colapso Astral manteve 18 de dano a todos. Constelação mudou de "compre 2 e ganhe 2 de Poder Mágico" para "compre 2 e avance a fase 2 vezes", porque Poder Mágico seria uma cópia da Força e da Carga Arcana; a mecânica das fases cumpre esse papel.

### Para o motor

- Contador de fase do jogador (0 a 2), com início em Crescente e avanço no início de cada turno a partir do 2º, exceto com Lua Eterna.
- Efeito "Avance a fase" (N vezes) e gancho "ao avançar a fase" e "ao mudar para Lua Cheia".
- Condição de carta "Crescente/Cheia/Minguante:" avaliada antes do efeito da carta.
- Bônus passivos: compra extra no início do turno (Crescente), +3 de dano em ataques (Cheia), bloqueio ao encerrar o turno (Minguante). Eclipse Total liga os três.
- Reaproveita: Vulnerável, Fraco, Atordoado, Reter, Exaurir, dano a inimigos aleatórios e a todos.
- HUD: indicador de 3 luas com a fase atual destacada, mais um aviso curto quando a fase mudar.
- Os dados entram nos mesmos arquivos de cartas e personagens; o motor não pode assumir fase fora da Bruxa (outras classes ignoram o contador).

### Sprites e efeitos

Segue o pipeline do Espadachim: quadros 160x160, âncora (80,152), PNG RGBA com até 64 cores, sem semitransparência, personagem voltada para a direita. A prancha de conceito trouxe 64x64, que não usamos; o conceito serve só de referência de visual.

| Animação | Quadros | FPS | Loop |
| --- | --- | --- | --- |
| parado | 6 | 6 | sim |
| atacar | 8 | 12 | não |
| dano | 3 | 10 | não |
| morrer | 8 | 8 | não |
| defesa | 6 | 10 | não |
| vitoria | 6 | 8 | não |
| habilidade | 8 | 12 | não |

Total: 45 quadros, uma faixa de 7200x160. Efeitos em quadros de 192x192:

| Efeito | Usado por | Quadros |
| --- | --- | --- |
| projetil\_estelar | Projétil Estelar, Lança Celeste, Raio Lunar | 6 |
| cometa | Cometa, Supernova, Chuva de Meteoros | 8 |
| singularidade | Singularidade, Gravidade, Buraco Negro (redemoinho) | 8, em loop |
| constelacao | Constelação, Alinhamento, Girar Astros | 8 |
| colapso\_astral | Colapso Astral, Aurora | 8 |
| escudo\_astral | Véu Estelar, Escudo de Cristal e demais bloqueios (efeito\_escudo) | 6 |

Além disso: 3 ícones de lua (Crescente, Cheia, Minguante) em 24x24 para o HUD, retrato de seleção (card), rosto com 3 expressões (neutro, dano, vitória) em 48 e ícone 32, como nos outros heróis.

### Pontos a confirmar

- Buraco Negro não atordoa chefes (decidido); ele ainda aplica os 3 de Vulnerável. Elites: a confirmar.
- Valores do bônus de fase (+3 de dano, 5 de bloqueio) e do Colapso Astral: balancear com o robô; risco de a Lua Cheia ficar forte demais com Mestra do Cosmos e Eclipse Total.
- Como a fase é mostrada ao co-op (etapa 14): é estado do jogador, então cada pessoa tem a sua.
- Melhorias das cartas (carta melhorada) ainda a definir; sugestão: +30% nos números ou custo menor nos poderes.

## Fontes e pontos a confirmar

Este resumo vem de guias e notícias sobre o acesso antecipado (lançado em 5 de março de 2026), que ainda recebe patches. Números podem mudar.

- [allthings.how: guia do acesso antecipado](https://allthings.how/?p=1864): personagens, vida inicial, relíquias (mais de 250), desbloqueio e Épocas.
- Guias da PC Gamer, Mobalytics, Bloxodes, gamer-guides e Destructoid, além da Neowsletter da Mega Crit: estrutura de atos, palavras-chave, encantamentos, Ancestrais e co-op.

**A confirmar antes de fixar no seu projeto:** relíquia inicial do Defect, número de espaços de poção e limite de cartas na mão no II, e custo de vida das cartas Corrompidas. Como o seu jogo será próprio, use estes valores só como ponto de partida e ajuste no balanceamento.


## Alquimista Errante (6ª classe)

Pesquisador itinerante que combina alquimia, poções, venenos e reações explosivas. Função: controle e dano em área. Dificuldade média.

**Base.** 68 de vida, 3 de energia, 5 cartas por turno. Baralho inicial: 4 Frasco Arremessado, 4 Capa de Viajante, 1 Gota Ácida e 1 Estabilizar. Relíquia inicial: **Cinto de Frascos** (começa cada combate com 2 de Instabilidade).

**Instabilidade e Detonação.** O Alquimista tem um contador de Instabilidade de 0 a 5. Toda carta com a palavra **Poção** soma +1 ao ser jogada. Ao chegar a 5, ele **Detona** sozinho: causa 10 de dano a todos os inimigos e a Instabilidade volta a 0. Cartas com **Volátil:** ganham o bônus se a Instabilidade estiver em 3 ou mais. Algumas cartas gastam a Instabilidade para defesa ou para uma explosão maior.

**Veneno (status novo).** No início do turno do inimigo, ele perde vida igual ao Veneno, ignorando o bloqueio, e o Veneno cai 1. O Veneno é exclusivo do Alquimista; o Assassino usará Sangramento.

| # | Carta | Tipo, raridade e custo | Efeito |
| --- | --- | --- | --- |
| 1 | Frasco Arremessado | Ataque, inicial, 1 | Cause 6 de dano. Poção. |
| 2 | Capa de Viajante | Habilidade, inicial, 1 | Ganhe 5 de bloqueio. |
| 3 | Gota Ácida | Ataque, inicial, 1 | Cause 3 de dano. Aplique 6 Sublimação (upgrade: 4 de dano, 9 Sublimação). Poção. |
| 4 | Estabilizar | Habilidade, inicial, 1 | Gaste toda a Instabilidade: ganhe 3 de bloqueio por ponto. |
| 5 | Poção Ácida | Ataque, comum, 1 | Cause 6 de dano e aplique 2 Veneno. Poção. |
| 6 | Frasco Gélido | Ataque, comum, 1 | Cause 5 de dano. Aplique 1 Fraco. Poção. |
| 7 | Garrafa Incendiária | Ataque, comum, 2 | Cause 7 de dano a todos os inimigos. Poção. |
| 8 | Névoa Tóxica | Habilidade, comum, 1 | Aplique 4 Sublimação a todos os inimigos (upgrade: 6). Poção. |
| 9 | Bancada Portátil | Habilidade, comum, 1 | Ganhe 7 de bloqueio. Volátil: compre 1 carta. |
| 10 | Destilar | Habilidade, comum, 0 | Ganhe 1 de Instabilidade. Compre 1 carta. |
| 11 | Pó de Faísca | Ataque, comum, 0 | Cause 3 de dano. Volátil: cause 3 a todos os inimigos. |
| 12 | Frasco de Fumaça | Habilidade, comum, 1 | Ganhe 6 de bloqueio. Aplique 1 Fraco a todos. Poção. |
| 13 | Folhear o Livro | Habilidade, comum, 1 | Compre 2 cartas. Descarte 1. |
| 14 | Ácido Corrosivo | Ataque, comum, 1 | Cause 5 de dano. Se o alvo tiver Sublimação, aplique +5 Sublimação (upgrade: 7 de dano, +7). |
| 15 | Resíduo | Habilidade, comum, 1 | Ganhe 7 de bloqueio. Ganhe 1 de Instabilidade. |
| 16 | Reação Instável | Ataque, incomum, 2 | Cause 12 de dano a todos os inimigos. Ganhe 2 de Instabilidade. |
| 17 | Mistura Curativa | Habilidade, incomum, 2 | Cure 8 de vida. Remova 1 efeito negativo. Exaurir. |
| 18 | Detonador | Habilidade, incomum, 1 | Detone agora: cause 3 de dano a todos por ponto de Instabilidade. |
| 19 | Vapor Concentrado | Habilidade, incomum, 1 | Dobre a Sublimação de um inimigo. Exaurir. |
| 20 | Frasco Explosivo | Ataque, incomum, 1 | Cause 8 de dano. Ganhe +1 de Instabilidade extra. Poção. |
| 21 | Elixir de Ferro | Habilidade, incomum, 1 | Ganhe 10 de bloqueio. Poção. |
| 22 | Transmutar | Habilidade, incomum, 0 | Adicione 1 Poção Ácida à mão. Ela custa 0 neste turno. Exaurir. |
| 23 | Laboratório Ambulante | Poder, incomum, 1 | Sempre que Detonar, ganhe 8 de bloqueio. |
| 24 | Toxina Lenta | Poder, incomum, 1 | No fim do seu turno, aplique 1 Sublimação a todos os inimigos (upgrade: custo 0, aplica 2). |
| 25 | Catalisador | Poder, rara, 3 | A primeira Poção de cada turno tem o efeito dobrado. |
| 26 | Grande Explosão | Ataque, rara, 3 | Cause 20 de dano a todos. Gaste toda a Instabilidade: +4 de dano por ponto. Exaurir. |
| 27 | Pedra Filosofal | Poder, rara, 2 | A Detonação acontece com 4 de Instabilidade e causa +5 de dano. |
| 28 | Praga | Habilidade, rara, 2 | Aplique 8 Sublimação a todos os inimigos (upgrade: 10). Exaurir. |
| 29 | Reação em Cadeia | Ataque, rara, 2 | Cause 10 de dano. Se o alvo morrer, cause 10 a todos os outros. |
| 30 | Alquimia Proibida | Poder, rara, 2 | Sempre que aplicar Veneno, aplique +1. |

**Talentos.** Pele Curtida (2 níveis, +4 de vida); Mira Firme (Frasco Arremessado inicial causa +1 de dano); Capa Reforçada (Capa de Viajante inicial dá +1 de bloqueio); Cinto Extra (o Cinto de Frascos dá +1 de Instabilidade, 3 no total); Primeira Mistura (a primeira Poção de cada combate aplica +1 Veneno); Herança Alquímica (escolhe 1 entre 3 cartas incomuns no início da run).

**Cartas melhoradas.** Regra provisória: +30% nos números (arredondando) e Poderes custando 1 a menos (mínimo 0), como na Bruxa.

**Ideia guardada (não usar agora).** A Detonação poderia também ferir o próprio Alquimista (por exemplo, 3 de vida), para dar risco ao "imprevisível". Avaliar depois, com o simulador.

### Alquimista Errante — notas de implementação

- **Instabilidade** (`state.instabilidade`, `null` nas outras classes; `src/engine/alquimia.ts`): carta com a palavra-chave Poção soma +1 depois do efeito. Em 5 (4 com a Pedra Filosofal) Detona sozinha: 10 de dano em todos os inimigos (+5 com a Pedra, dano direto, sem Força/Fraqueza) e volta a 0. O excedente de um efeito que passa do limite se perde (zera).
- **Volátil** = condição `instability` (≥3), avaliada antes do efeito da carta. "Gaste toda a Instabilidade" = `spendInstability`; "Detone agora" = `detonate` (2 de dano a todos por ponto, zera).
- **Veneno** reaproveita o status `poison` existente (ícone e dica já existiam). Alquimia Proibida soma +1 a cada Veneno aplicado; Toxina Lenta aplica 1 a todos no fim do turno; Catalisador dobra a primeira Poção do turno; Reação em Cadeia usa `onKillOthers`.
- **Combate não é salvo** (só a run), então "salvar a Instabilidade" = campo no estado + `estadoHash`; saves antigos assumem o padrão.
- **HUD**: 5 frascos no lugar das luas (só no Alquimista), aviso "Detonação!", linhas "Volátil:" em destaque quando ativas. Sem sprite nem ilustração (visual provisório).
- **Melhorias (regra provisória)**: números ×1,3 arredondados; Poderes custam 1 a menos; Destilar+ compra 2; Detonador+ 4 por ponto; Resíduo+ 9 de bloqueio; Vapor Concentrado+ custa 0; Transmutar+ perde Exaurir.

### Tela de escolha de personagem (9 heróis)

Grade 3x3 de retratos à esquerda (rosto de combate, ou quadrado com a inicial na cor da classe; bloqueado = escurecido com cadeado) e painel do selecionado à direita (card grande 1x, nome inteiro, função, dificuldade em losangos, PV/energia, relíquia, mecânica, baralho, nível e talentos). Clique, teclas 1-9 e setas só selecionam; Enter ou o botão "Jogar" começam a run. Ascensão passa a ser só nas teclas -/+ e nos botões. Dados novos em `characters.json`: `funcao`, `dificuldade` (1-3), `cor`, `description` (mecânica).


## Sistema de Aliados (Guardião Silvestre e, depois, Necromante)

Aliados invocados ficam ao lado do herói, com vida e ataque próprios. No fim do turno do jogador, cada aliado ataca o primeiro inimigo vivo com o seu ataque. Cada ataque inimigo de alvo único **sorteia o alvo quando a intenção é anunciada** (início do turno do jogador): 50% o herói e 50% divididos igualmente entre os aliados vivos (sem aliados, sempre o herói). Se algum aliado tiver **Provocação**, o golpe vai nele, por cima do sorteio. Se o alvo sorteado morrer antes do ataque, o golpe vai no herói (ou no aliado com Provocação); em ataques de vários golpes, todos vão no alvo sorteado enquanto ele estiver vivo. Ataques "a todos" acertam o herói e todos os aliados. O aliado morre ao chegar a 0 de vida, e todos somem no fim do combate. O bloqueio do herói não protege os aliados. O sistema é geral: o Guardião usa aliados resistentes que crescem; o Necromante usará mortos-vivos frágeis e descartáveis, que ele sacrifica.

## Guardião Silvestre (7ª classe)

Guardião da natureza que caminha entre florestas e fungos, invoca aliados naturais e transforma o campo de batalha num ecossistema vivo. Função: defesa, suporte e invocação. Arma: cajado de fungos. Dificuldade média.

**Base.** 72 de vida, 3 de energia, 5 cartas por turno. Baralho inicial: 4 Golpe de Cajado, 4 Casca, 1 Lanças de Raiz e 1 Esporos Aliados. Relíquia inicial: **Semente Ancestral** (começa cada combate com um Cogumelo Aliado em campo).

**Aliados que crescem.** Até 3 aliados em campo. Com o campo cheio, invocar fortalece o aliado mais fraco (+3 de vida e +1 de ataque). No início de cada turno, todo aliado cresce: +2 de vida (máxima e atual) e +1 de ataque, até 3 vezes (depois é Adulto).

| Aliado | Vida | Ataque | Especial |
| --- | --- | --- | --- |
| Cogumelo Aliado | 8 | 3 | Nenhum |
| Guardião de Musgo | 14 | 1 | Provocação |
| Raiz Espinhosa | 6 | 4 | Espinhos 2 (quem atacá-la leva 2 de dano) |

**Enraizamento (status novo).** O próximo ataque do inimigo causa metade do dano. Cada ponto vale para um ataque.

| # | Carta | Tipo, raridade e custo | Efeito |
| --- | --- | --- | --- |
| 1 | Golpe de Cajado | Ataque, inicial, 1 | Cause 6 de dano. |
| 2 | Casca | Habilidade, inicial, 1 | Ganhe 5 de bloqueio. |
| 3 | Lanças de Raiz | Ataque, inicial, 1 | Cause 6 de dano. Aplique 1 Enraizamento. |
| 4 | Esporos Aliados | Habilidade, inicial, 2 | Invoque um Cogumelo Aliado. |
| 5 | Barreira Viva | Habilidade, comum, 2 | Ganhe 12 de bloqueio. |
| 6 | Brotar | Habilidade, comum, 1 | Invoque uma Raiz Espinhosa. |
| 7 | Seiva Fortalecedora | Habilidade, comum, 1 | Seus aliados ganham +4 de vida e +1 de ataque. |
| 8 | Chicote de Vinha | Ataque, comum, 1 | Cause 5 de dano, +2 por aliado em campo. |
| 9 | Adubo | Habilidade, comum, 0 | Um aliado cresce agora. Compre 1 carta. |
| 10 | Pele de Musgo | Habilidade, comum, 1 | Ganhe 8 de bloqueio. |
| 11 | Ordem da Floresta | Habilidade, comum, 1 | Seus aliados atacam agora. |
| 12 | Raízes Presas | Habilidade, comum, 1 | Aplique 2 Enraizamento. |
| 13 | Chuva de Folhas | Ataque, comum, 1 | Cause 4 de dano a todos os inimigos. |
| 14 | Orvalho da Manhã | Habilidade, comum, 1 | Compre 2 cartas. Cure 3 de vida de cada aliado. |
| 15 | Escudo de Espinhos | Habilidade, comum, 1 | Ganhe 4 de bloqueio e 3 Espinhos. |
| 16 | Guardião de Musgo | Habilidade, incomum, 2 | Invoque um Guardião de Musgo. |
| 17 | Ciclo Natural | Habilidade, incomum, 3 | Cure 10 de vida (você e seus aliados). Remova 1 efeito negativo. Exaurir. |
| 18 | Fúria da Floresta | Ataque, incomum, 2 | Cause 8 de dano, +4 por aliado em campo. |
| 19 | Esporos Paralisantes | Habilidade, incomum, 1 | Aplique 1 Fraco e 1 Enraizamento a todos os inimigos. |
| 20 | Crescimento Rápido | Habilidade, incomum, 1 | Todos os aliados crescem agora. Exaurir. |
| 21 | Raízes Profundas | Habilidade, incomum, 2 | Ganhe 6 de bloqueio por aliado (mínimo 6). |
| 22 | Simbiose | Poder, incomum, 1 | Sempre que um aliado levar dano, ganhe 2 de bloqueio. |
| 23 | Floresta Raivosa | Poder, incomum, 1 | Seus aliados ganham +1 de ataque. |
| 24 | Semeadura Eterna | Poder, incomum, 2 | No início do turno, se houver espaço, invoque um Cogumelo Aliado. |
| 25 | Árvore-Mãe | Poder, rara, 3 | Seus aliados já surgem Adultos. |
| 26 | Despertar da Floresta | Habilidade, rara, 3 | Invoque um aliado de cada tipo. Exaurir. |
| 27 | Floresta Antiga | Poder, rara, 2 | Você pode ter até 4 aliados em campo. |
| 28 | Raízes Eternas | Habilidade, rara, 2 | Ganhe 12 de bloqueio. Seu bloqueio não some no próximo turno. |
| 29 | Ira do Guardião | Ataque, rara, 2 | Cause a todos os inimigos o dobro da soma do ataque dos seus aliados. Exaurir. |
| 30 | Coração da Floresta | Poder, rara, 2 | No fim do turno, cure 2 de vida de cada aliado e ganhe 1 de bloqueio por aliado. |

**Talentos.** Pele de Casca (2 níveis, +4 de vida); Cajado Firme (Golpe de Cajado inicial causa +1 de dano); Casca Grossa (Casca inicial dá +1 de bloqueio); Semente Forte (o Cogumelo da Semente Ancestral surge com +4 de vida); Primeiro Broto (o primeiro aliado invocado em cada combate cresce na hora); Herança Silvestre (escolhe 1 entre 3 cartas incomuns no início da run).

**Cartas melhoradas.** Regra provisória: +30% nos números (arredondando) e Poderes custando 1 a menos (mínimo 0).

### Aliados e Guardião Silvestre: como ficou no código

- **Dados.** Tipos de aliado em `data/allies.json` (vida, ataque, `taunt`, `thorns`, `cor`); o estado do combate tem `allies` (uid, tipo, vida, vida máxima, ataque, estágio de crescimento 0–3, Provocação, Espinhos, status próprios). Estados sem a lista (saves e estados antigos) entram como vazio. As regras ficam em `src/engine/aliados.ts`.
- **Efeitos novos de carta/relíquia:** `summonAlly` (aliado, quantidade, vida extra, só se houver espaço), `buffAllies`, `growAllies` (um ou todos), `healAllies`, `alliesAttack`; `damage.perAlly` e `damage.perAllyAttack`; `block.per: "ally"` (por aliado, no mínimo 1). Melhorias entre runs novas: `firstAllyGrowth` (Primeiro Broto); a Semente Forte usa `relicAmount` com `effect: "summonAlly"` (o bônus vira vida a mais).
- **Fluxo do turno.** No início do turno do jogador, todo aliado cresce (+2 de vida máxima e atual, +1 de ataque, até 3 vezes). No fim, depois dos efeitos de fim de turno e antes dos inimigos, cada aliado ataca o primeiro inimigo vivo (bloqueio e Vulnerável do inimigo valem; Marca e Choque não são gastos).
- **Quem leva o golpe.** O alvo do ataque de alvo único é sorteado na ação `escolherAlvos`, enfileirada por último no início de cada turno do jogador (e na hora, quando um inimigo muda de fase ou é invocado no meio do turno): um único sorteio do gerador do combate (determinístico pela semente; sem aliados nada é sorteado e o gerador não é gasto), 50% herói e 50% repartidos entre os aliados vivos. O resultado fica em `alvoAliado` (uid) no estado do inimigo e entra no hash. Na hora do ataque vale o primeiro aliado com Provocação; senão o sorteado (se ainda vive); senão o herói. Cada golpe é checado na hora (golpes marcados `escolhido` caem no herói ou na Provocação se o aliado morreu no meio do ataque múltiplo). A intenção (`getIntent`: `alvo`, `allyUid`) mostra o alvo desde o anúncio, com a seta pontilhada e a dica ("ataca Cogumelo Aliado por 6", "ataca você por 6" quando há aliados em campo). Ataques "a todos" (`area: true` na ação do inimigo) acertam o herói e todos os aliados, sem Provocação: hoje são o sopro e o sopro infernal do Dragão do Cume, o esmagar do Golem de Pedra, o relâmpago do Arauto da Tempestade e a pisada do Ogro Ancestral. O bloqueio do herói não protege aliados. Efeitos que não são dano (Fraco, Veneno, cartas ruins) continuam no herói. Espinhos do herói (Escudo de Espinhos, Contra-Ataque) não disparam quando o golpe foi para um aliado; Espinhos do aliado ferem quem o atacou.
- **Enraizamento** (`rooted`): o primeiro ataque do inimigo que causa dano gasta 1 ponto e causa metade do dano (para baixo, em cada golpe); defender, buffar ou ser atordoado não gasta. A intenção anunciada já mostra a metade.
- **Intenção.** `getIntent` devolve `alvo` (`heroi`, `aliado` ou `todos`) e `allyUid`; a tela desenha uma seta pontilhada do inimigo ao alvo e marca o aliado visado.
- **Campo.** Até 3 aliados (4 com a Floresta Antiga). Campo cheio: invocar fortalece o aliado de menor vida máxima + ataque (+3 de vida, +1 de ataque).
- **Melhorias provisórias (+30% arredondado, Poderes −1 de custo).** Invocações: o aliado vem com +30% de vida (Esporos Aliados+ +2, Brotar+ +2, Guardião de Musgo+ +4, Despertar+ +2/+4/+2). Cartas sem número: Ordem da Floresta+ e Crescimento Rápido+ custam 0. Onde o arredondamento não muda o número (Esporos Paralisantes, Seiva): Fraco 1→2 e vida +4→+5; Adubo+ compra 2; Ira do Guardião+ causa o triplo.
- **Aliados na tela** (sem arte): fila de 2 colunas entre o herói e os inimigos (até 4), com vida, ataque, três pontos de crescimento, escudo de Provocação e pontas de Espinhos; dica ao passar o mouse; recuo ao atacar, tremor ao ser ferido e fade ao morrer.

**Balanceamento: progressão, Elfa e Mago (rodada de ajuste).**
- **Progressão.** Todo talento de vida dá +3 por nível (era +4); Corpo Forte dá +2 por nível (era +3); Segunda Chance volta com 10% (era 20%) e custa 600 (era 400); o limite dos bônus de vida cai de 30% para 20% da vida inicial.
- **Elfa (72 de vida).** A Marca causa 5 de dano a mais por golpe (era 4). Aljava Antiga agora aplica 1 Marca a todos os inimigos no início do combate (gancho `combatStart`); o talento Aljava Maior virou "+1 Marca" na Aljava (`relicAmount` com `effect: applyStatus`), equivalente ao "+1 carta" de antes. Detonar Marca 6 por Marca (8 melhorada); Paciência 4 por carta (5); Mira Calma dá 3 de bloqueio por carta retida (a melhorada dá 4 e custa 0 — o status `calmAim` passou a valer 1 de bloqueio por carta por ponto, e a carta aplica 3 ou 4 pontos).
- **Mago (70 de vida).** Sopro Ardente virou ataque: 4 de dano e 5 Queimar (melhorado: 6 de dano e 7 Queimar). Geada Profunda custa 0; a melhorada, que antes só reduzia o custo, agora também aplica 2 Gelado antes de dobrar.

**Elfa: Marca por carta (rodada de ajuste).** A Marca deixou de ser cobrada por golpe: cada carta de ataque que atinge um alvo marcado gasta 1 Marca dele e todos os golpes dessa carta nele recebem +5 (cartas de vários alvos gastam 1 de cada alvo). Implementação: o dano das cartas leva a marca `card` e o status `mark` tem `damageTakenPerCard`; o contexto guarda os alvos já cobrados da carta em jogo.


## Necromante (8ª classe)

Erudito das artes funerárias que domina a vida após a morte: evoca, comanda e vincula espíritos, manipulando restos mortais e pactos do além. Função: controle e invocação. Arma: cajado ritual. Dificuldade média. Usa o Sistema de Aliados, mas ao contrário do Guardião: muitos aliados frágeis e descartáveis, que ele sacrifica.

**Base.** 72 de vida, 3 de energia, 5 cartas por turno. Baralho inicial: 3 Toque Sombrio, 4 Manto de Ossos, 2 Erguer Esqueleto e 1 Sacrifício. Relíquia inicial: **Lanterna Fantasma** (começa cada combate com 1 Esqueleto em campo e 2 Almas).

**Almas e Sacrifício.** O Necromante tem um contador de **Almas**: ganha 1 quando um aliado dele morre ou é sacrificado, e 2 quando um inimigo morre. Cartas com **Almas X:** gastam X Almas para um efeito extra. **Sacrificar** remove um aliado seu (que vira 1 Alma) em troca de um efeito. Algumas cartas cobram vida além da energia (**Sangue**). Campo de até 5 aliados (7 com Senhor dos Mortos). Os aliados do Necromante não crescem.

| Aliado | Vida | Ataque | Especial |
| --- | --- | --- | --- |
| Esqueleto | 5 | 3 | Nenhum |
| Cavaleiro Ossudo | 10 | 4 | Nenhum |
| Espírito do Véu | 3 | 4 | O ataque ignora bloqueio; some depois de 3 turnos |

| # | Carta | Tipo, raridade e custo | Efeito |
| --- | --- | --- | --- |
| 1 | Toque Sombrio | Ataque, inicial, 1 | Cause 6 de dano. |
| 2 | Manto de Ossos | Habilidade, inicial, 1 | Ganhe 5 de bloqueio. |
| 3 | Erguer Esqueleto | Habilidade, inicial, 1 | Invoque um Esqueleto. |
| 4 | Sacrifício | Habilidade, inicial, 0 | Sacrifique um aliado: ganhe 2 de energia. |
| 5 | Toque Espectral | Ataque, comum, 1 | Cause 6 de dano. Aplique 1 Vulnerável. |
| 6 | Muralha de Ossos | Habilidade, comum, 2 | Ganhe 12 de bloqueio. |
| 7 | Horda | Habilidade, comum, 2 | Invoque 2 Esqueletos. |
| 8 | Dreno de Vida | Ataque, comum, 1 | Cause 6 de dano. Almas 1: cure 4 de vida. |
| 9 | Explosão de Ossos | Habilidade, comum, 1 | Sacrifique um aliado: cause 8 de dano a todos os inimigos. |
| 10 | Lâmina de Sangue | Ataque, comum, 1 | Perca 3 de vida. Cause 12 de dano. |
| 11 | Marcha dos Mortos | Habilidade, comum, 1 | Seus aliados atacam agora. |
| 12 | Ceifar | Ataque, comum, 2 | Cause 7 de dano a todos os inimigos. Almas 2: cause 11. |
| 13 | Colher Alma | Ataque, comum, 1 | Cause 5 de dano. Se o alvo morrer, ganhe 2 Almas extras. |
| 14 | Ritual Proibido | Habilidade, comum, 0 | Perca 4 de vida. Ganhe 2 Almas e compre 1 carta. |
| 15 | Ossos Afiados | Habilidade, comum, 1 | Seus aliados ganham +2 de ataque neste turno. |
| 16 | Pacto Funerário | Habilidade, incomum, 2 | Perca 8 de vida. Invoque um Cavaleiro Ossudo. |
| 17 | Chamar Espírito | Habilidade, incomum, 1 | Almas 2: invoque um Espírito do Véu. |
| 18 | Pacto de Sangue | Habilidade, incomum, 1 | Perca 6 de vida. Ganhe 2 de energia e compre 2 cartas. |
| 19 | Ceifador | Ataque, incomum, 2 | Cause 4 de dano por aliado em campo a um inimigo. |
| 20 | Devorar Alma | Habilidade, incomum, 1 | Gaste todas as Almas: cure 3 de vida por Alma. Exaurir. |
| 21 | Corrente Sombria | Habilidade, incomum, 2 | Sacrifique todos os aliados: ganhe 6 de bloqueio por aliado. |
| 22 | Exército Eterno | Poder, incomum, 2 | No fim do turno, se houver espaço, invoque um Esqueleto. |
| 23 | Coleta de Almas | Poder, incomum, 1 | Sempre que um aliado morrer, ganhe 1 Alma extra. |
| 24 | Ossos Endurecidos | Poder, incomum, 1 | Seus aliados surgem com +3 de vida. |
| 25 | Senhor dos Mortos | Poder, rara, 3 | Você pode ter até 7 aliados. Eles ganham +1 de ataque. |
| 26 | Apocalipse | Ataque, rara, 3 | Gaste todas as Almas: cause 4 de dano a todos os inimigos por Alma. Exaurir. |
| 27 | Ressurreição | Habilidade, rara, 2 | Invoque um aliado de cada tipo. Exaurir. |
| 28 | Coroa Ceifadora | Poder, rara, 2 | Sempre que sacrificar um aliado, cause 5 de dano a todos os inimigos. |
| 29 | Imortalidade | Poder, rara, 3 | Uma vez por combate, ao chegar a 0 de vida, volte com 1 e sacrifique todos os aliados. |
| 30 | Legião do Véu | Habilidade, rara, 3 | Invoque 3 Espíritos do Véu. |

**Talentos.** Pele Pálida (2 níveis, +3 de vida); Toque Firme (Toque Sombrio inicial causa +1 de dano); Ossos Grossos (Manto de Ossos inicial dá +1 de bloqueio); Lanterna Viva (a Lanterna Fantasma dá +1 Alma); Primeiro Ritual (o primeiro sacrifício de cada combate também compra 1 carta); Herança Sombria (escolhe 1 entre 3 cartas incomuns no início da run).

**Cartas melhoradas.** Regra provisória: +30% nos números (arredondando) e Poderes custando 1 a menos (mínimo 0). Cartas de Sangue melhoradas cobram 1 de vida a menos.

### Níveis de 0 a 25, curva de XP e teto de nível por Ascensão

Valem estas regras (elas substituem os números de nível e XP acima e na seção de progressão do herói; a curva e a tabela de tetos ficam em `data/progression.json`: `levelXp` e `ascensionLevelCap`).

- **Níveis e pontos.** O herói vai do nível 0 ao 25 e cada nível dá 1 Ponto de Talento (25 no total). O perfil guarda o XP total do herói e o nível sai dele.
- **Curva de XP.** O nível 1 custa 180 de XP e cada nível seguinte custa 20 a mais (180, 200, 220, … , 660 no nível 25): 10.500 de XP até o nível 25. O XP da run (tabela acima) e o multiplicador de Ascensão (1 + 0,1 × Ascensão) não mudaram.
- **Teto de nível por Ascensão.** O XP só leva o herói até um nível máximo que depende da Ascensão da run **jogada** (não da maior liberada). O jogador continua livre para escolher qualquer Ascensão liberada.

| Ascensão | A0 | A1 | A2 | A3 | A4 | A5 | A6 | A7 | A8 |
|---|---|---|---|---|---|---|---|---|---|
| Nível máximo por XP | 3 | 6 | 9 | 13 | 16 | 19 | 22 | 25 | 25 |

  - O XP que passaria do teto se perde, sem guardar nada: o herói fica exatamente no nível do teto, com 0 de XP dentro do nível.
  - Herói que já está no teto ou acima (por exemplo, nível 20 jogando no A0) não ganha XP, mantém o nível e os talentos, e nunca perde nível.
  - No A7 e no A8 o teto é o nível máximo (25) e não há aviso; o XP além do nível 25 é descartado ali e em qualquer Ascensão (não vira moeda nenhuma: a Essência foi removida).
  - O Modo Equilibrado continua sem render XP nem aviso.
- **Aviso.** No resumo da run aparece "O XP máximo para essa ascensão foi alcançado" quando o teto foi atingido ou já estava atingido naquela run (e o teto é menor que o nível máximo).
- **Perfis antigos (versão 6 para 7).** A curva nova é mais cara, então o XP total guardado equivaleria a menos níveis. Ao carregar um perfil da versão 6 ou anterior, o XP de cada herói é convertido: ele mantém o nível que tinha na curva antiga (180 + 5 por nível, 6.000 no total) e a mesma fração já percorrida dentro do nível; no nível 25 fica em 10.500. Ninguém perde nível ou ponto de talento, e perfis acima do teto da Ascensão não são rebaixados.
- **Perfis antigos (versão 7 para 8).** O perfil deixa de guardar Essência: ao carregar um perfil da versão 7 ou anterior, o campo é descartado. XP, níveis, talentos e níveis do Santuário não mudam.
- **Perfis antigos (versão 8 para 9).** As melhorias do Santuário passam a poder ser desligadas: o perfil guarda a lista de melhorias desligadas, que começa vazia (tudo ligado, como antes). O resto do perfil não muda.

### Necromante: como ficou no código

- **Almas** (`state.almas`, só existe no Necromante; entra no save e no `estadoHash`): +1 quando um aliado morre ou é sacrificado (mais a Coleta de Almas), +2 quando um inimigo morre. "Almas X:" gasta X só se houver; sem Almas suficientes, a carta faz apenas o efeito base. "Gaste todas as Almas" zera o contador.
- **Sacrificar** tira o aliado escolhido (ou todos) do campo, conta como morte para as Almas e dispara os ganchos "ao sacrificar" (Coroa Ceifadora, Primeiro Ritual). Sem aliado em campo a carta de Sacrifício não pode ser jogada; com mais de um, o jogador escolhe (clique ou teclado) e a ação `playCard` leva `sacrificeUid`.
- **Sangue** é perda de vida (não é dano): ignora bloqueio, não ativa efeitos de dano recebido, e a carta só pode ser jogada se o herói ficar com 1 ou mais.
- **Espírito do Véu** é temporário (3 turnos, perde 1 no fim de cada turno do herói), não dá Alma ao expirar e o ataque ignora bloqueio. Os aliados do Necromante não crescem. Campo: 5 (7 com Senhor dos Mortos). Imortalidade: uma vez por combate, volta com 1 de vida e sacrifica todos.
- **Melhorias escolhidas** (regra do documento: +30% arredondado, Poderes −1 de custo, Sangue −1): Toque Sombrio 8; Manto de Ossos 7; Muralha 16; Dreno 8/cura 5; Explosão 10; Lâmina de Sangue perde 2 e causa 16; Ceifar 9/14; Colher Alma 7 e 3 Almas; Ritual Proibido perde 3, 3 Almas; Pacto Funerário perde 7 e o Cavaleiro nasce com +3 de vida; Pacto de Sangue perde 5, +3 energia, compra 3; Ceifador 5 por aliado; Devorar Alma cura 4 por Alma; Corrente Sombria 8 por aliado; Apocalipse 5 por Alma; Ossos Afiados +3; Ossos Endurecidos e Ressurreição (+30% de vida) e os Poderes com custo −1 quando possível; aliados invocados por carta ganham +1 de vida quando a carta ensina "com +1 de vida".
- **Robôs:** o genérico dá 1,2 ponto por Alma, desconta do Sacrifício o que o aliado ainda renderia (escolhe sozinho o mais barato de perder) e pesa o Sangue mais quando a vida está baixa; o especialista soma Almas à nota do estado quando há cartas que as gastam e olha os turnos que restam ao Espírito.
- **Ajuste 1 de balanceamento** (a 1ª rodada deu 41% no chefe do Ato 1 com o genérico no perfil novo): Esqueleto de 4/2 para 5/3; baralho inicial troca 1 Toque Sombrio por 1 Erguer Esqueleto (3 Toque Sombrio, 4 Manto de Ossos, 2 Erguer Esqueleto, 1 Sacrifício).
- **Ajuste 2 de balanceamento:** vida inicial de 66 para 72 (genérico no perfil novo: 73% no chefe do Ato 1, contra 61% com 66). A variante de 2 Esqueletos na Lanterna foi testada e descartada (67%).


## Árvores de talentos (sistema novo)

**Regras.** Nível máximo 30 (29 Pontos de Talento, 1 por nível acima do 1º). Curva de XP: primeiros níveis rápidos, nível 30 em cerca de 50 a 60 runs do personagem. Depois do 30 os pontos param e a XP extra é descartada. Cada personagem tem um **tronco** e **3 ramos** de **7 andares**. Custos por andar: 1 a 3 custam 1 ponto, 4 a 6 custam 2, o andar 7 (talento final) custa 3; 12 por ramo. O andar 1 é fixo; do 2 ao 6 o jogador escolhe 1 entre 2 (pegar um bloqueia o outro); para comprar um andar é preciso ter o anterior do mesmo ramo. **Só 1 talento final pode ser comprado** entre os 3 ramos. A árvore inteira custa 40 pontos (tronco 4 + 3×12), então no nível 30 o jogador fecha 1 ramo, quase todo o segundo e a parte barata do terceiro. Refazer a árvore é grátis no Santuário. Números provisórios: os talentos devem ser mais escolhas e variações que força bruta; a força no nível 30 fica pouco acima da antiga no nível 10. Personagens ainda sem árvore nova mantêm os 6 talentos antigos até receberem a sua.

### Necromante

**Tronco (4 pontos):** Pele Pálida (+3 de vida máxima por nível, 3 níveis) e Herança Sombria (escolhe 1 entre 3 cartas incomuns no início da run).

| Andar (custo) | Ossário (exército) | Ceifador (Almas e sacrifício) | Sangue (vida como recurso) |
| --- | --- | --- | --- |
| 1 (1), fixo | Medula Densa: Esqueletos surgem com +1 de vida | Primeiro Ritual: o 1º sacrifício de cada combate compra 1 carta | Sangue Frio: cartas de Sangue custam 1 de vida a menos |
| 2 (1) | Lanterna Cheia: a Lanterna Fantasma invoca +1 Esqueleto **ou** Ossos Afiados: Esqueletos com +1 de ataque | Colheita: inimigo morto dá +1 Alma **ou** Pacto Leve: o 1º sacrifício de cada turno dá 3 de bloqueio | Sanguessuga: Toque Sombrio e Dreno de Vida curam 1 **ou** Pele de Cera: 4 de bloqueio no início do turno se a vida estiver abaixo da metade |
| 3 (1) | Vanguarda: no 1º turno, os aliados também atacam no início do turno **ou** Medula Firme: o 1º aliado que morreria em cada combate fica com 1 de vida | Almas Famintas: começa o combate com +1 Alma **ou** Eco do Sacrifício: sacrificar causa 3 de dano a um inimigo aleatório | Toque Firme: Toque Sombrio com +1 de dano **ou** Manto Grosso: Manto de Ossos com +1 de bloqueio |
| 4 (2) | Cavaleiro Jurado: o 1º Cavaleiro Ossudo de cada combate surge com Provocação **ou** Ossada Barata: o 1º Erguer Esqueleto de cada combate custa 0 | Lanterna Viva: a Lanterna Fantasma dá +1 Alma **ou** Faca Ritual: a carta Sacrifício dá +1 Alma | Pacto Antigo: Pacto Funerário e Pacto de Sangue compram +1 carta **ou** Vigor Profano: cura 5 de vida no fim de cada combate |
| 5 (2) | Marcha Incessante: Marcha dos Mortos compra 1 carta **ou** Ossada Reforçada: aliados surgem com +2 de vida | Fome do Véu: 1 vez por turno, uma carta "Almas X" custa 1 Alma a menos **ou** Reserva de Almas: Almas que sobram no fim do combate curam 1 de vida cada (até 5) | Lâmina Faminta: Lâmina de Sangue com +3 de dano **ou** Transfusão: perder vida por Sangue dá +2 de ataque a um aliado aleatório neste turno |
| 6 (2) | Exército em Fúria: ao invocar o 4º aliado de um combate, ganha 1 de energia **ou** Ossos Protetores: um Esqueleto que morre dá 2 de bloqueio ao herói | Sacrifício Digno: sacrificar um Cavaleiro Ossudo dá +1 de energia **ou** Colheita Farta: Colher Alma e Ceifar com +2 de dano | Limiar: abaixo da metade da vida, seus ataques causam +2 de dano **ou** Primeiro Corte: a 1ª carta de Sangue de cada combate não custa vida |
| 7 (3), final | **Rei dos Ossos:** campo +1 aliado (6, ou 8 com Senhor dos Mortos) e invocar um Esqueleto dá 2 de bloqueio | **Ceifa Eterna:** a cada 4 Almas gastas, ganha 1 de energia | **Coração Negro:** a vida perdida por Sangue vira bloqueio, até 10 por turno |

### Guardião Silvestre

Aprovado por enquanto. Como o Guardião já é a classe mais forte nas simulações, a árvore dele prioriza escolhas e variações, com talentos finais de força moderada.

**Tronco (4 pontos):** Pele de Casca (+3 de vida máxima por nível, 3 níveis) e Herança Silvestre (escolhe 1 entre 3 cartas incomuns no início da run).

| Andar (custo) | Bosque (crescimento dos aliados) | Casca (bloqueio e Espinhos) | Raízes (controle e fúria) |
| --- | --- | --- | --- |
| 1 (1), fixo | Semente Forte: o Cogumelo da Semente Ancestral surge com +4 de vida | Casca Grossa: Casca inicial dá +1 de bloqueio | Cajado Firme: Golpe de Cajado causa +1 de dano |
| 2 (1) | Primeiro Broto: o 1º aliado invocado em cada combate cresce na hora **ou** Raiz Funda: Raiz Espinhosa surge com +1 Espinho | Musgo Denso: Pele de Musgo dá +2 de bloqueio **ou** Espinhos Afiados: Escudo de Espinhos dá +1 Espinho | Lanças Profundas: Lanças de Raiz causa +1 de dano **ou** Chicote Longo: Chicote de Vinha causa +1 de dano por aliado |
| 3 (1) | Adubo Rico: Adubo também cura 3 de vida de cada aliado **ou** Seiva Doce: Seiva Fortalecedora dá +2 de vida a mais | Casca Antiga: começa cada combate com 3 de bloqueio **ou** Seiva Protetora: aliados com Provocação recebem 1 de dano a menos por golpe | Terra Viva: a 1ª carta que aplica Enraizamento em cada combate compra 1 carta **ou** Chuva Densa: Chuva de Folhas causa +2 de dano |
| 4 (2) | Musgo Leal: Guardião de Musgo surge com +2 de vida **ou** Esporos Rápidos: o 1º Esporos Aliados de cada combate custa 1 a menos | Barreira Firme: a 1ª Barreira Viva de cada combate custa 1 a menos **ou** Espinheiro: Raiz Espinhosa surge com +2 Espinhos | Esporos Densos: Esporos Paralisantes aplica +1 Fraco **ou** Ordem Feroz: na Ordem da Floresta, os aliados atacam com +2 de ataque |
| 5 (2) | Raízes Compartilhadas: quando um aliado vira Adulto, ganhe 1 de bloqueio **ou** Polinização: quando um aliado cresce, cure 1 de vida (até 3 por turno) | Raízes Seguras: Raízes Profundas dá no mínimo 9 de bloqueio **ou** Simbiose Forte: Simbiose dá +1 de bloqueio | Raízes Famintas: inimigos enraizados recebem +1 de dano dos aliados **ou** Vinha Cortante: Fúria da Floresta causa +2 de dano por aliado |
| 6 (2) | Bosque Denso: com o campo cheio, invocar fortalece o aliado mais fraco em +4 de vida (em vez de +3) **ou** Renovo: o 1º aliado que morre em cada combate volta como Cogumelo Aliado no turno seguinte | Tronco Firme: o bloqueio do 1º turno não some no turno seguinte **ou** Retribuição: sempre que Espinhos causar dano, ganhe 1 de bloqueio | Prisão Verde: Raízes Presas aplica +1 Enraizamento **ou** Grito da Mata: quando um inimigo morre, seus aliados ganham +1 de ataque até o fim do combate |
| 7 (3), final | **Floresta Plena:** com a Floresta Antiga, você pode ter até 5 aliados | **Coração de Carvalho:** no fim do turno, até 2 de bloqueio passa para o turno seguinte | **Raiz do Mundo:** sempre que você aplica Enraizamento a um inimigo, causa 3 de dano a ele |


## Assassino (9ª classe)

Rápido e frágil: muitas cartas baratas, golpes múltiplos e um grande golpe preparado nas sombras. Função: dano e velocidade. Arma: adagas. Dificuldade 3 (a mais difícil). Defende-se principalmente esquivando, não bloqueando.

**Base.** 64 de vida, 3 de energia, 5 cartas por turno. Baralho inicial: 4 Golpe de Adaga, 4 Esquiva, 1 Corte Profundo e 1 Sumir nas Sombras. Relíquia inicial: **Capa da Meia-Noite** (começa cada combate com 1 Sombra).

**Sangramento (status de inimigo).** O PRIMEIRO golpe de ataque de cada carta que o inimigo recebe (em cada alvo, nas cartas "a todos") faz ele perder também vida igual ao seu Sangramento (ignora bloqueio); os golpes seguintes da mesma carta não cobram. No fim do turno do inimigo, o Sangramento cai 1. Diferente do Veneno do Alquimista (que tira vida por turno), o Sangramento pune cada carta: combina com muitas cartas baratas. (Ajuste final: antes cobrava a cada golpe e deixava a classe com 92% de vitória no genérico máximo.)

**Sombra (status do herói, máximo 3).** Ao jogar um ataque com Sombra, ele consome 1 Sombra e causa +50% de dano (arredondado para cima). Cartas com **Emboscada:** ganham um efeito extra quando consomem Sombra. A Sombra não some no fim do turno.

**Esquiva (status do herói).** Cada golpe de ataque recebido consome 1 Esquiva e erra por completo, qualquer que seja o dano. Ataques "a todos" contam como 1 golpe. Não evita dano que não é ataque (Veneno, Queimadura, perda de vida). A Esquiva que sobra some no início do próximo turno do jogador, como o bloqueio. **Cada esquiva bem-sucedida dá 1 Sombra** (regra do Assassino). Bloqueio e Esquiva se completam: o bloqueio absorve quantidade (bom contra muitos golpes pequenos); a Esquiva anula golpes (boa contra golpes grandes). Sem aleatoriedade.

| # | Carta | Tipo, raridade e custo | Efeito |
| --- | --- | --- | --- |
| 1 | Golpe de Adaga | Ataque, inicial, 1 | Cause 3 de dano 2 vezes. |
| 2 | Esquiva | Habilidade, inicial, 1 | Ganhe 1 Esquiva. |
| 3 | Corte Profundo | Ataque, inicial, 1 | Cause 4 de dano. Aplique 3 Sangramento. |
| 4 | Sumir nas Sombras | Habilidade, inicial, 1 | Ganhe 1 Sombra. Compre 1 carta. |
| 5 | Adaga Arremessada | Ataque, comum, 0 | Cause 4 de dano. |
| 6 | Estocada Rápida | Ataque, comum, 1 | Cause 2 de dano 3 vezes. |
| 7 | Ferida Aberta | Ataque, comum, 1 | Cause 5 de dano. Aplique 2 Sangramento (4 se o alvo já tinha Sangramento). |
| 8 | Passo Sombrio | Habilidade, comum, 1 | Ganhe 1 Esquiva e 1 Sombra. |
| 9 | Lâmina Serrilhada | Ataque, comum, 1 | Duas vezes: cause 3 de dano e aplique 1 Sangramento. |
| 10 | Bomba de Fumaça | Habilidade, comum, 1 | Ganhe 1 Esquiva. Aplique 1 Fraco a todos os inimigos. |
| 11 | Golpe Traiçoeiro | Ataque, comum, 2 | Cause 9 de dano. Emboscada: aplique 4 Sangramento. |
| 12 | Preparação | Habilidade, comum, 0 | Compre 2 cartas, descarte 1. |
| 13 | Sangria | Habilidade, comum, 1 | Todos os inimigos perdem vida igual ao próprio Sangramento agora. |
| 14 | Corte em Leque | Ataque, comum, 1 | Cause 4 de dano a todos os inimigos. |
| 15 | Rolamento | Habilidade, comum, 1 | Ganhe 8 de bloqueio. |
| 16 | Mil Cortes | Ataque, incomum, 2 | Cause 2 de dano 5 vezes. |
| 17 | Hemorragia | Habilidade, incomum, 1 | Dobre o Sangramento de um inimigo. Exaurir. |
| 18 | Manto da Noite | Habilidade, incomum, 2 | Ganhe 2 Esquiva. |
| 19 | Marca da Morte | Habilidade, incomum, 1 | Aplique 2 Vulnerável. |
| 20 | Dança das Lâminas | Poder, incomum, 1 | No início do turno, receba uma Adaga na mão (custo 0: cause 3 de dano; Exaurir). |
| 21 | Sede de Sangue | Poder, incomum, 1 | Sempre que um inimigo perder vida por Sangramento, cure 1 (até 4 por turno). |
| 22 | Assassinato | Ataque, incomum, 2 | Cause 12 de dano; 24 se o alvo estiver abaixo da metade da vida. |
| 23 | Desaparecer | Habilidade, incomum, 0 | Ganhe 2 Sombra. Exaurir. |
| 24 | Contra-Ataque | Habilidade, incomum, 1 | Ganhe 1 Esquiva. Ao esquivar neste turno, cause 6 de dano ao atacante e aplique 2 Sangramento. |
| 25 | Veias Abertas | Poder, rara, 2 | O Sangramento dos inimigos não diminui. |
| 26 | Execução | Ataque, rara, 3 | Cause 20 de dano. Se matar, ganhe 2 de energia. |
| 27 | Tempestade de Aço | Ataque, rara, 2 | Cause 3 de dano 3 vezes a todos os inimigos. |
| 28 | Sombra Viva | Poder, rara, 3 | No início do turno, ganhe 1 Sombra. |
| 29 | Banho de Sangue | Habilidade, rara, 2 | Aplique 6 Sangramento a todos os inimigos. Exaurir. |
| 30 | Golpe Final | Ataque, rara, 1 | Cause dano igual a 3x o Sangramento do alvo. Exaurir. |

**Cartas melhoradas.** Regra provisória: +30% nos números (arredondando), Poderes custam 1 a menos (mínimo 0), cartas de Esquiva dão +1 Esquiva só se custarem 2 ou mais (as de 1 Esquiva ganham +3 de bloqueio).

### Assassino (árvore de talentos)

Rascunho; números provisórios. Seguindo a lição do Guardião, nenhum talento dá Sangramento, Sombra ou Esquiva de graça no início do combate.

**Tronco (4 pontos):** Pele Ágil (+3 de vida máxima por nível, 3 níveis) e Herança das Sombras (escolhe 1 entre 3 cartas incomuns no início da run).

| Andar (custo) | Sangria (Sangramento) | Sombra (Emboscadas e Esquiva) | Lâminas (golpes múltiplos e custo 0) |
| --- | --- | --- | --- |
| 1 (1), fixo | Corte Firme: Corte Profundo aplica +1 Sangramento | Olhos na Escuridão: Sombra máxima 4 | Fio Afiado: Golpe de Adaga causa +2 de dano por golpe |
| 2 (1) | Lâmina Suja: Lâmina Serrilhada aplica +1 Sangramento por golpe **ou** Ferida Funda: Ferida Aberta causa +2 de dano | Passo Leve: o 1º Passo Sombrio de cada combate custa 0 **ou** Emboscada Rápida: Golpe Traiçoeiro causa +3 de dano | Mão Rápida: Adaga Arremessada causa +2 de dano **ou** Bolso Fundo: Preparação compra +1 carta |
| 3 (1) | Sangue Quente: Sangria compra 1 carta **ou** Ferida Fresca: o 1º Sangramento que você aplica em cada combate tem +2 | Reflexo: a 1ª esquiva de cada turno dá 2 Sombra (em vez de 1) **ou** Fumaça Densa: Bomba de Fumaça aplica +1 Fraco | Estocada Precisa: Estocada Rápida causa +1 de dano por golpe **ou** Leque Largo: Corte em Leque causa +2 de dano |
| 4 (2) | Sanguessuga: Sede de Sangue cura até 6 por turno (era 4) **ou** Corte Duplo: o segundo golpe do Golpe de Adaga aplica 1 Sangramento | Golpe pelas Costas: ataques com Sombra causam +75% (em vez de +50%) **ou** Sombra Protetora: ao consumir Sombra, ganhe 4 de bloqueio | Mil Cortes Afiados: Mil Cortes causa +2 de dano por golpe **ou** Arsenal: a Dança das Lâminas dá 1 Adaga extra no 1º turno |
| 5 (2) | Veia Exposta: inimigos com Sangramento recebem +1 de dano de ataques **ou** Sangue no Chão: quando um inimigo com Sangramento morre, metade do Sangramento passa para outro inimigo | Manto Longo: Manto da Noite dá +1 Sombra **ou** Contra-Golpe: Contra-Ataque causa +3 de dano | Ritmo: o 2º ataque de cada turno compra 1 carta **ou** Lâmina Leve: o 1º ataque de custo 0 de cada turno causa +3 de dano |
| 6 (2) | Fúria Sangrenta: aplicar 3 ou mais Sangramento de uma vez dá 2 de bloqueio (uma vez por turno) **ou** Coágulo Lento: o Sangramento de inimigos com 10 ou mais não diminui | Silêncio: Emboscadas também compram 1 carta **ou** Esquiva Dupla: a 1ª carta de Esquiva de cada turno dá +1 Esquiva | Tempestade Afiada: Tempestade de Aço golpeia 4 vezes **ou** Execução Rápida: Execução custa 2 |
| 7 (3), final | **Rio de Sangue:** inimigos com 9 ou mais Sangramento também ficam Fracos | **Senhor da Noite:** o 1º ataque com Sombra de cada turno não consome a Sombra e aplica 2 Sangramento no alvo | **Mil Lâminas:** a cada 3 ataques jogados no turno, ganhe 1 de energia (no máximo 1 por turno) |

### Assassino (balanceamento e melhorias)

**Melhorias escolhidas** (além do +30% arredondado): cartas que dão só 1 Esquiva ganham +3 de bloqueio (Esquiva, Passo Sombrio, Bomba de Fumaça, Contra-Ataque); Sumir nas Sombras compra 2; Sangria passa a custar 0; Hemorragia perde Exaurir; Poderes custam 1 a menos (Dança das Lâminas, Sede de Sangue e Veias Abertas em 0, Sombra Viva em 2); Execução 26 de dano e 3 de energia; Assassinato 16 (31 abaixo da metade).

**Ajuste final (genérico, 300 runs, vitória na run).** Sondas: Sangramento a cada golpe dava 92% no perfil máximo e 30% no novo; só no primeiro golpe da carta, 81% e 10%. Entre os talentos, a Fúria Sangrenta pesava 12 pontos e a Veia Exposta 7. Aplicado: Sangramento só no 1º golpe de cada carta, Fúria Sangrenta uma vez por turno e Rio de Sangue com limiar 9 (6 dava +18 pontos só no talento final; 8, +16; 9, +13).

| Perfil | Vitória |
| --- | --- |
| Novo (sem talentos) | 10% (Guardião 18%, Necromante 0%, Elfa 0%) |
| Máximo, tronco + Sangria completa (1ª opção de cada andar) | 68% |
| Máximo, tronco + Sombra completa | 71% (ajustada: 45% antes) |
| Máximo, tronco + Lâminas completa | 65% (ajustada: 44% antes) |

Vitória acumulada por andar (tronco + ramo até o andar): Sangria 32, 34, 35, 35, 45, 55, 68; Sombra 32, 35, 36, 38, 38, 38, 45; Lâminas 37, 37, 37, 37, 38, 40, 44. Pendente: Sombra e Lâminas ficaram abaixo da faixa de 62 a 72%, e o talento final da Sangria soma mais que os +2 a +6 pretendidos.

**Ajuste dos ramos fracos (1 rodada, genérico, 300 runs).** Sombra: Golpe pelas Costas +75%, Sombra Protetora 4 de bloqueio, Reflexo na 1ª esquiva de cada turno e Senhor da Noite aplica 2 Sangramento. Lâminas: Fio Afiado e Mil Cortes Afiados +2 por golpe, Ritmo no 2º ataque, Mil Lâminas a cada 3 ataques. Vitória acumulada por andar: Sombra 32, 35, 36, 46, 47, 48, 71; Lâminas 38, 38, 38, 39, 46, 46, 65 (Sangria segue em 68%).


## Guerreiro (rework: tanque)

Substitui o Guerreiro antigo (bloqueio + Força, parecido demais com o personagem inicial de Slay the Spire). Continua sendo o personagem de entrada (dificuldade 1), agora com identidade própria: **aguenta os golpes e devolve**. O Guardião protege com aliados, o Assassino desvia; o Guerreiro absorve e transforma o dano absorvido em força de ataque.

**Base.** 92 de vida, 3 de energia, 5 cartas por turno. Baralho inicial: 4 Golpe, 4 Defesa, 1 Erguer Escudo e 1 Golpe de Fúria. Relíquia inicial: **Ombreira do Veterano** (começa cada combate com 3 de Armadura). Substitui a Medalha de Ferro, que vira relíquia comum para todos.

**Fúria (status do herói, máximo 10).** Cada 3 de dano de ataque que o bloqueio ou a Armadura do Guerreiro absorvem viram 1 de Fúria (o resto acumula entre golpes, dentro do combate). Não some no fim do turno; zera no fim do combate. Cartas com **Fúria X:** gastam X de Fúria para um efeito extra; algumas gastam toda a Fúria.

**Armadura (status do herói, máximo 8).** Reduz em X o dano de cada golpe de ataque recebido (mínimo 0), antes do bloqueio. A Armadura diminui em 1 por turno inimigo em que o herói for atingido (o 1º golpe do turno desgasta; os outros, não). Não some no fim do turno. Diferente do bloqueio (que absorve uma quantidade e some): a Armadura dura a luta, é ótima contra golpes médios e se desgasta aos poucos.

| # | Carta | Tipo, raridade e custo | Efeito |
| --- | --- | --- | --- |
| 1 | Golpe | Ataque, inicial, 1 | Cause 6 de dano. |
| 2 | Defesa | Habilidade, inicial, 1 | Ganhe 5 de bloqueio. |
| 3 | Erguer Escudo | Habilidade, inicial, 1 | Ganhe 2 de Armadura. |
| 4 | Golpe de Fúria | Ataque, inicial, 1 | Cause 6 de dano. Fúria 2: cause +7. |
| 5 | Escudada | Ataque, comum, 1 | Cause dano igual ao seu bloqueio atual. |
| 6 | Muralha de Ferro | Habilidade, comum, 2 | Ganhe 12 de bloqueio. |
| 7 | Aparar | Habilidade, comum, 1 | Ganhe 6 de bloqueio. Compre 1 carta. |
| 8 | Placa de Aço | Habilidade, comum, 1 | Ganhe 3 de Armadura. |
| 9 | Grito de Guerra | Habilidade, comum, 0 | Ganhe 2 de Fúria. Exaurir. |
| 10 | Retaliar | Ataque, comum, 1 | Cause 8 de dano. Se o alvo pretende atacar, ganhe 4 de bloqueio. |
| 11 | Pancada | Ataque, comum, 2 | Cause 14 de dano. |
| 12 | Provocação | Habilidade, comum, 1 | Ganhe 4 de bloqueio. Aplique 2 Vulnerável. |
| 13 | Golpe Pesado | Ataque, comum, 2 | Cause 10 de dano. Fúria 3: o dano dobra. |
| 14 | Postura Firme | Habilidade, comum, 1 | Ganhe 7 de bloqueio. Reter. |
| 15 | Contragolpe | Ataque, comum, 1 | Cause dano igual a 2x a sua Fúria (não gasta). |
| 16 | Ira Contida | Habilidade, incomum, 1 | Ganhe 8 de bloqueio e 1 de Fúria. |
| 17 | Couraça de Espinhos | Poder, incomum, 1 | Ganhe 3 de Espinhos. |
| 18 | Fortaleza | Habilidade, incomum, 2 | Ganhe 4 de Armadura e 6 de bloqueio. |
| 19 | Explosão de Fúria | Ataque, incomum, 1 | Gaste toda a Fúria: cause 6 de dano por Fúria a um inimigo. |
| 20 | Pele de Ferro | Poder, incomum, 1 | Sempre que perder Armadura, ganhe 2 de bloqueio. |
| 21 | Desarmar | Ataque, incomum, 1 | Cause 7 de dano. Aplique 2 Fraco. |
| 22 | Brado | Habilidade, incomum, 1 | Aplique 1 Fraco a todos os inimigos. Ganhe 2 de Fúria. |
| 23 | Investida | Ataque, incomum, 2 | Cause 8 de dano. Ganhe bloqueio igual ao dano causado. |
| 24 | Sangue Fervendo | Poder, incomum, 1 | No início do turno, se tiver 5 ou mais de Fúria, ganhe 1 de energia. |
| 25 | Baluarte | Poder, rara, 2 | Seu bloqueio não some no início do turno. |
| 26 | Inabalável | Poder, rara, 2 | Sua Armadura só cai a cada 2 turnos inimigos em que você for atingido. |
| 27 | Esmagar Bastião | Ataque, rara, 3 | Cause dano igual a 2x o seu bloqueio atual. Exaurir. |
| 28 | Vingança | Ataque, rara, 2 | Cause dano igual a 2x o dano que você absorveu e recebeu no último turno inimigo. |
| 29 | Fúria Final | Ataque, rara, 2 | Gaste toda a Fúria: cause 8 de dano por Fúria a todos os inimigos. Exaurir. |
| 30 | Último Bastião | Habilidade, rara, 2 | Ganhe bloqueio igual a 3x a sua Armadura. |

**Cartas melhoradas.** Regra provisória: +30% nos números (arredondando), Poderes custam 1 a menos (mínimo 1 para Baluarte e Inabalável), cartas de Fúria X exigem 1 de Fúria a menos.

### Guerreiro (árvore de talentos)

Rascunho; números provisórios. Segue as lições do Guardião e do Assassino: nada de status grátis forte no início do combate, e a força espalhada pelos andares, não concentrada no talento final.

**Tronco (4 pontos):** Pele Grossa (+3 de vida máxima por nível, 3 níveis) e Herança de Guerra (escolhe 1 entre 3 cartas incomuns no início da run).

| Andar (custo) | Muralha (bloqueio) | Aço (Armadura) | Fúria (devolver o dano) |
| --- | --- | --- | --- |
| 1 (1), fixo | Escudo Treinado: Defesa dá +1 de bloqueio | Ombreira Reforçada: Erguer Escudo dá +1 de Armadura | Sangue Quente: Golpe de Fúria causa +1 de dano |
| 2 (1) | Aparar Ágil: Aparar compra +1 carta **ou** Muralha Sólida: Muralha de Ferro dá +3 | Placa Dupla: Placa de Aço dá +1 de Armadura **ou** Forja Rápida: a 1ª Fortaleza de cada combate custa 1 a menos | Raiva Rápida: Grito de Guerra dá +1 de Fúria **ou** Contragolpe Duro: Contragolpe causa 3x a Fúria |
| 3 (1) | Postura Veterana: Postura Firme dá +2 **ou** Escudada Afiada: Escudada causa +3 | Rebites Firmes: a 1ª vez em cada turno que ganhar Armadura, ganhe 1 de bloqueio **ou** Liga Resistente: Armadura máxima 9 | Grito Ameaçador: Brado aplica +1 Fraco **ou** Raiva Contida: Ira Contida dá +1 de Fúria |
| 4 (2) | Bloqueio Firme: a 1ª carta de bloqueio de cada turno dá +2 **ou** Retaliação: Retaliar dá +3 de bloqueio | Couraça Viva: Pele de Ferro dá +1 de bloqueio **ou** Espinhos de Aço: com 4 ou mais de Armadura, você tem +1 Espinho | Golpe Furioso: Golpe Pesado dobra com Fúria 2 **ou** Explosão Cruel: Explosão de Fúria causa +1 de dano por Fúria |
| 5 (2) | Peso do Escudo: Escudada também aplica 1 Fraco **ou** Muralha Viva: no fim do turno, com 15 ou mais de bloqueio, ganhe 1 de Fúria | Rebites: a cada 6 golpes recebidos, ganhe 1 de Armadura **ou** Bastião Leve: Último Bastião custa 1 | Fúria Duradoura: no fim do combate, cure 1 por Fúria não gasta (até 2) **ou** Dor Fortalece: perder vida dá 1 de Fúria (1 vez por turno) |
| 6 (2) | Guarda Alta: com 20 ou mais de bloqueio, ganhe 1 Espinho **ou** Reflexo de Escudo: o 1º golpe de cada turno inimigo causa 2 a menos | Martelo e Bigorna: seus ataques causam +1 de dano a cada 3 de Armadura (até +1) **ou** Placas Soltas: ao perder Armadura, cause 1 de dano ao atacante | Rancor: cada 2 de dano absorvido vira 1 de Fúria (em vez de 3) **ou** Fervor: Sangue Fervendo ativa com 4 de Fúria |
| 7 (3), final | **Fortaleza Viva:** no fim do turno, até 3 de bloqueio passa para o turno seguinte | **Colosso:** Armadura máxima 10 e, no início do combate, 1 de Armadura por 10% de vida máxima que falta (até 1) | **Berserker:** o 1º ataque que gasta Fúria em cada turno custa 1 a menos |

**Ajuste da base (genérico, 300 runs, vitória na run; dados em `relatorios/guerreiro/ajuste1` a `ajuste5`).** Mudanças pedidas: Fúria a cada 3 de dano absorvido (era 5), Armadura perde 1 por turno inimigo em que o herói é atingido (era por golpe), Explosão de Fúria 6 por Fúria, Fúria Final 8 por Fúria, Rancor 1 a cada 2 e novo Colosso; o Inabalável passou a poupar a Armadura em 1 de cada 2 turnos atingidos (o antigo "1 por turno" virou a regra base). Rodadas (perfil novo; vitória acumulada do ramo completo, andar 7):
1. Só as mudanças pedidas: novo 5%; Muralha 61, Aço 86, Fúria 69.
2. Vida 80→90: novo 9%; Muralha 68, Aço 90, Fúria 74.
3. Vida 95, Ombreira com 3 de Armadura, Rebites a cada 4 golpes, Colosso com até 2: novo 18%; Muralha 76, Aço 90, Fúria 82.
4. Vida 92; Rebites a cada 5, Colosso máx. 11, Martelo e Bigorna até +2, Fortaleza Viva 3, Sangue Quente +1, Fúria Duradoura até 4, Golpe de Fúria +7/+9: novo 16%; Muralha 68, Aço 86, Fúria 79.
5. Liga Resistente 9, Rebites a cada 6, Martelo a cada 3 de Armadura, Colosso máx. 10 e até 1, Placas Soltas 1 de dano, Fúria Duradoura até 3, Dor Fortalece 1 vez por turno: novo 16%; Muralha 68, Aço 75, Fúria 78.
Resultado após a rodada 5: novo 16% (meta 15–25), Muralha 68 (meta 62–72); Aço 75 e Fúria 78 acima de 72.
6. (rodada extra pedida) Só Aço e Fúria: Berserker passa a reduzir o custo em 1 (em vez de 0), Fúria Duradoura até 2, Martelo e Bigorna até +1, Rebites Firmes 1 de bloqueio: novo 16%; Muralha 68, Aço 74, Fúria 75 (ainda 2–3 pontos acima de 72).


## Elfa (revisão: a arqueira paciente)

Substitui a Elfa antiga, que tinha três estilos soltos (Marca, flechas aleatórias e Reter) e uma Marca fraca demais (parecida com Vulnerável, sumindo a cada golpe). Agora ela **marca o alvo, segura a mão e solta um tiro enorme**. Dificuldade 2. Difere do Guerreiro (aguenta e devolve) e do Assassino (rápido, muitos golpes).

**Base.** 72 de vida, 3 de energia, 5 cartas por turno. Baralho inicial: 4 Flecha, 3 Salto para Trás, 1 Arco Tenso, 1 Marcar Alvo e 1 Tiro Rápido. Relíquia inicial: **Aljava Antiga** (no início de cada combate, 1 Marca em todos os inimigos), mantida.

**Marca (status de inimigo, até 10).** Não some sozinha nem a cada golpe: dura até ser detonada ou até o fim do combate. Cada carta de ataque que atinge um alvo marcado causa +1 de dano por Marca (uma vez por carta, no primeiro golpe). Cartas de "detonar" gastam a Marca para efeitos fortes. Ataques "aleatórios" da Elfa escolhem primeiro o inimigo com mais Marca.

**Mira (status da heroína, até 10).** No fim do turno, cada carta com **Reter** que ficou na mão dá 1 de Mira; algumas cartas dão Mira direto. O próximo ataque gasta toda a Mira e causa +3 de dano por Mira (no primeiro golpe). A Mira dura entre turnos, dentro do combate. Une o estilo "Reter" ao tiro grande: ela troca agir agora por um disparo devastador depois.

**Limpeza.** A carta inicial "Esquiva" (bloqueio) vira **Salto para Trás**, para não confundir com a Esquiva do Assassino. Flecha Envenenada (Veneno é do Alquimista) vira **Flecha Marcante**. "Execução" da Elfa vira **Tiro de Misericórdia** (o Assassino tem uma Execução). Saem Rajada e Aljava Cheia; Flechas Gêmeas e Tiro Ricocheteante passam a usar a Marca.

| # | Carta | Tipo, raridade e custo | Efeito |
| --- | --- | --- | --- |
| 1 | Flecha | Ataque, inicial, 1 | Cause 6 de dano. |
| 2 | Salto para Trás | Habilidade, inicial, 1 | Ganhe 5 de bloqueio. |
| 3 | Arco Tenso | Habilidade, inicial, 1 | Ganhe 4 de bloqueio. Reter. |
| 4 | Marcar Alvo | Habilidade, inicial, 1 | Aplique 2 Marca. |
| 5 | Tiro Rápido | Ataque, inicial, 0 | Cause 3 de dano. Aplique 1 Marca. |
| 6 | Tiro Certeiro | Ataque, comum, 1 | Cause 9 de dano. Reter. |
| 7 | Retirada | Habilidade, comum, 1 | Ganhe 8 de bloqueio. Reter. |
| 8 | Flecha Perfurante | Ataque, comum, 1 | Cause 6 de dano. Aplique 2 Marca. |
| 9 | Caçada | Ataque, comum, 1 | Cause 5 de dano. Se o alvo tem Marca, compre 1 carta. |
| 10 | Disparo Pesado | Ataque, comum, 2 | Cause 15 de dano. Reter. |
| 11 | Chuva de Flechas | Ataque, comum, 2 | Cause 5 de dano a todos os inimigos e aplique 1 Marca em cada. |
| 12 | Flechas Gêmeas | Ataque, comum, 1 | Duas vezes: cause 4 de dano ao inimigo com mais Marca. |
| 13 | Respirar Fundo | Habilidade, comum, 0 | Compre 2 cartas, descarte 1. |
| 14 | Concentração | Habilidade, comum, 1 | Ganhe 2 de Mira. Reter. |
| 15 | Passo Lateral | Habilidade, comum, 1 | Ganhe 7 de bloqueio. Compre 1 carta. |
| 16 | Recuo Ágil | Habilidade, comum, 0 | Ganhe 4 de bloqueio. Reter. |
| 17 | Detonar Marca | Ataque, incomum, 1 | Cause 6 de dano por Marca do alvo e remova todas. |
| 18 | Instinto Caçador | Poder, incomum, 1 | No início do seu turno, aplique 1 Marca ao inimigo com mais vida. |
| 19 | Flecha Marcante | Ataque, incomum, 1 | Cause 5 de dano. Dobre a Marca do alvo. |
| 20 | Tiro Ricocheteante | Ataque, incomum, 1 | Cause 8 de dano ao alvo e metade a cada outro inimigo marcado. |
| 21 | Paciência | Habilidade, incomum, 1 | Ganhe 4 de bloqueio por carta com Reter na sua mão. |
| 22 | Mira Calma | Poder, incomum, 1 | No fim do turno, cada carta retida na mão dá 3 de bloqueio. |
| 23 | Camuflagem | Habilidade, incomum, 2 | Ganhe 14 de bloqueio e aplique 1 Fraco a todos os inimigos. |
| 24 | Olho Treinado | Poder, incomum, 1 | Sempre que gastar Mira, aplique 1 Marca ao alvo a cada 2 de Mira gasta. |
| 25 | Foco | Habilidade, incomum, 0 | Ganhe 1 de energia e 1 de Mira. Exaurir. |
| 26 | Tiro de Misericórdia | Ataque, rara, 2 | Cause 12 de dano; o triplo se o alvo tiver 3 ou mais Marca. |
| 27 | Sombra da Floresta | Poder, rara, 2 | Você não descarta a mão no fim do turno. |
| 28 | Flecha do Destino | Ataque, rara, 2 | Cause 20 de dano e aplique 3 Marca a todos os outros inimigos. |
| 29 | Olhos da Águia | Habilidade, rara, 1 | Aplique 2 Marca a todos os inimigos. Exaurir. |
| 30 | Tempestade de Flechas | Ataque, rara, 3 | Cause 5 de dano a todos os inimigos 4 vezes. Exaurir. |

**Cartas melhoradas.** Regra provisória: +30% nos números (arredondando), Poderes custam 1 a menos (mínimo 0), cartas de Mira dão +1 de Mira.

### Elfa (árvore de talentos)

Rascunho; números provisórios. Mesmas lições: nada de status grátis forte no início do combate (a Aljava já dá 1 Marca), força espalhada pelos andares.

**Tronco (4 pontos):** Pele de Floresta (+3 de vida máxima por nível, 3 níveis) e Herança da Caça (escolhe 1 entre 3 cartas incomuns no início da run).

| Andar (custo) | Caçadora (Marca) | Atiradora (Mira e Reter) | Chuva (flechas em área) |
| --- | --- | --- | --- |
| 1 (1), fixo | Marca Funda: Marcar Alvo aplica +1 Marca | Respiração: Arco Tenso dá +2 de bloqueio | Gêmeas Afiadas: Flechas Gêmeas causam +1 por flecha |
| 2 (1) | Rastro: Caçada compra +1 carta **ou** Flecha Firme: Flecha Perfurante aplica +1 Marca | Foco Firme: Concentração dá +1 de Mira **ou** Tiro Paciente: Tiro Certeiro causa +3 | Chuva Densa: Chuva de Flechas causa +2 **ou** Tiro Ligeiro: Tiro Rápido aplica +1 Marca |
| 3 (1) | Detonação Forte: Detonar Marca causa +1 por Marca **ou** Marca Duradoura: a 1ª detonação de cada combate deixa 2 Marca no alvo | Postura: Retirada dá +2 de bloqueio **ou** Mira Rápida: Foco dá +1 de Mira | Ricochete Firme: Tiro Ricocheteante causa o dano inteiro nos outros marcados **ou** Camuflagem Densa: Camuflagem aplica +1 Fraco |
| 4 (2) | Instinto Afiado: Instinto Caçador aplica 2 Marca **ou** Golpe na Presa: ataques contra o inimigo com mais Marca causam +2 | Pontaria: a Mira dá +4 por Mira (em vez de 3) **ou** Disparo Medido: Disparo Pesado causa +4 | Tempestade Leve: Tempestade de Flechas custa 2 **ou** Ventos Favoráveis: ataques em área aplicam +1 Marca |
| 5 (2) | Flecha Ágil: a 1ª Flecha Marcante de cada turno custa 0 **ou** Rastreadora: ao matar um inimigo marcado, metade da Marca dele passa a outro inimigo | Paciência Longa: Paciência dá +1 por carta **ou** Respiração Lenta: Mira Calma dá +1 de bloqueio por carta | Nuvem de Flechas: ao jogar o 3º ataque no turno, cause 3 de dano a todos **ou** Destino Selado: Flecha do Destino aplica +2 Marca |
| 6 (2) | Ferida Exposta: o 1º ataque de cada turno ganha +1 de dano extra por Marca **ou** Detonação em Cadeia: Detonar Marca causa 2 de dano por Marca a todos os outros marcados | Mira Máxima: Mira máxima 15 **ou** Tiro Duplo: o ataque que gasta 6 ou mais de Mira acerta mais uma vez (sem bônus) | Céu Aberto: Olhos da Águia aplica +1 Marca **ou** Flechas Leves: Chuva de Flechas custa 1 |
| 7 (3), final | **Sentença:** Detonar Marca deixa 1 Marca no alvo | **Olho de Falcão:** depois de gastar Mira, mantenha um terço dela (para baixo) | **Céu de Flechas:** no fim do turno, se jogou 3 ou mais ataques, cause 4 de dano a todos os inimigos |

### Elfa: implementação e balanceamento (revisão)

**Números finais (mudaram em relação ao rascunho acima, depois da simulação).** 84 de vida (era 72). Flecha 7 e Salto para Trás 6. A **Marca dá +2 de dano por ponto** (não +1), uma vez por carta, no primeiro golpe; máximo 10; não se gasta. A **Mira dá +5 de dano por ponto** (não +3); máximo 10 (15 com Mira Máxima). Mira entra no motor como `mira` no personagem e no combate; Marca por carta e alvo por Marca (`porMarca`, `outrosMarcados`) são campos de dados. Cartas removidas (Marca Mortal, Rajada, Aljava Cheia) e renomeadas entram nos saves antigos pelo mapa de renomeação; os talentos antigos viram pontos.

**Talentos ajustados.** Tiro Paciente +7, Disparo Medido +8, Respiração +3, Postura +3, Foco Firme +2 de Mira, Mira Rápida +2 de Mira, Chuva Densa +3, Gêmeas Afiadas +2, Paciência Longa +2, Respiração Lenta +2, Pontaria +8 por Mira, Tiro Duplo com 5 ou mais de Mira, Olho de Falcão mantém metade, Nuvem de Flechas 5 de dano, Céu de Flechas 6 de dano.

**Simulação (genérico, 300 runs, Ascensão 0).** Rodada 0 (números do rascunho): novo 0% de run, ramos no andar 7 entre 7 e 20%. Rodada 1 (Marca +2, 84 de vida, Flecha 7): novo 12%; Caçadora 65, Atiradora 33, Chuva 50. Rodadas 2 a 5 (só robô e talentos): novo 14% (meta 10 a 25); Caçadora 72, Chuva 65 (meta 62 a 72); **Atiradora 58, abaixo da meta**. O robô genérico acumula pouca Mira (só 1 carta com Reter no baralho inicial), então os talentos desse ramo rendem menos do que renderiam a um jogador; ficou como pendência para uma próxima rodada.

### Elfa — conferência do ramo Atiradora com o robô especialista

Especialista, perfil máximo, só o ramo Atiradora (tronco + ramo até o andar k, 100 runs): vitória no Ato 3 de 92/96/96/97/97/97/100% nos andares 1 a 7 (Atos 1 e 2: 100%). O genérico dava 58% no andar 7. Conclusão: a Atiradora depende de juntar Mira (cartas com Reter na mão no fim do turno) e o robô genérico, que gasta a Mira cedo, subestima o ramo. Números mantidos. Resultados em `relatorios/elfa/esp_atiradora.txt`.


## Maga (revisão: monta e detona)

A personagem passa a ser feminina: **a Maga** (id `mago` mantido nos dados e saves; só o nome e os textos mudam). Substitui o desenho da etapa 8. Mantém a identidade (três elementos e reações, que nenhum outro herói tem), mas corrige os problemas medidos: reação com dano fixo que punia quem acumulava elemento, nome "Queimar" confundido com a carta de status Queimadura, baralho inicial sem Raio (reação quase nunca no começo), cartas mortas (Combustão e Escudo de Mana 0%, Dissipar, Pulso Arcano, Geada Profunda e Mestre dos Elementos de 1 a 3%) e a árvore antiga de 6 talentos. A descrição antiga citava "Carga Arcana", que é do Espadachim.

**Base.** 78 de vida (teto: ela não pode ser mais resistente que o Guerreiro, 92), 3 de energia, 5 cartas por turno, dificuldade 2. Relíquia inicial mantida: **Cristal Arcano** (a primeira reação de cada combate compra 2 cartas e dá 8 de bloqueio). Baralho inicial (10): 2 Centelha, 5 Barreira Arcana, 1 Chama, 1 Brisa Gélida e 1 Faísca. Descrição na seleção: "Elementos e reações: acumule Brasa, Gelo e Choque no alvo e detone tudo de uma vez."

**Elementos (status nos inimigos).**

| Status | Efeito |
| --- | --- |
| Brasa N (era Queimar; id `burn` mantido) | No fim do turno do inimigo, sofre N de dano (ignora Força e Vulnerável); N cai 1 |
| Gelado N | Os ataques do inimigo causam N a menos; N cai 1 por turno. **Congelado:** ao chegar a 5 ou mais (9 ou mais em chefes), o inimigo perde a próxima ação (a intenção é cancelada) e o Gelado zera |
| Choque N | O próximo dano de carta que o alvo receber causa N a mais, e o Choque some |

Ordem: se o alvo já tem outro elemento, a reação dispara antes; o Congelado só acontece em alvo sem outro elemento.

**Reações (proporcionais).** Aplicar um elemento a um alvo que tem outro dispara a reação, que consome os dois. O dano passa a ser base + a soma dos dois contadores consumidos (dano direto). Acumular antes de detonar vira a jogada certa.

| Combinação | Reação | Efeito |
| --- | --- | --- |
| Brasa + Gelado | Vapor | 8 + soma de dano ao alvo |
| Brasa + Choque | Explosão | 4 + soma de dano a todos os inimigos |
| Gelado + Choque | Estilhaço | 8 + soma de dano ao alvo e 2 Vulnerável |

**Ressonância (status do herói, máximo 10).** Cada reação dá 3 de Ressonância. Não some no fim do turno; zera no fim do combate. Cartas com **Ressonância X:** gastam X para o efeito extra (mesmo padrão de "Fúria X:" do Guerreiro). Contador ao lado da barra do herói.

| # | Carta | Tipo, raridade e custo | Efeito | Melhorada |
| --- | --- | --- | --- | --- |
| 1 | Centelha | Ataque, inicial, 1 | Cause 7 de dano. | 9 |
| 2 | Barreira Arcana | Habilidade, inicial, 1 | Ganhe 9 de bloqueio. | 12 |
| 3 | Chama | Ataque, inicial, 1 | Cause 5 de dano e aplique 5 Brasa. | 6 e 6 |
| 4 | Brisa Gélida | Ataque, inicial, 1 | Cause 5 de dano e aplique 4 Gelado. | 6 e 5 |
| 5 | Faísca | Ataque, inicial, 0 | Cause 4 de dano e aplique 1 Choque. | 5 e 2 |
| 6 | Pulso Arcano | Ataque, comum, 1 | Cause 7 de dano. Ressonância 2: +7 de dano e compre 1. | 9, +9 |
| 7 | Escudo de Mana | Habilidade, comum, 1 | Ganhe 9 de bloqueio. Ressonância 2: +9 de bloqueio. | 11, +11 |
| 8 | Concentração | Habilidade, comum, 0 | Compre 2 cartas e descarte 1. | Compre 3 |
| 9 | Canalizar (era Dissipar) | Habilidade, incomum, 1 | Ganhe 3 de Ressonância. Exaurir. | Custa 0 |
| 10 | Explosão de Mana | Ataque, incomum, 2 | Cause 10 de dano a todos. Ressonância 4: +10 a todos. | 13, +13 |
| 11 | Bola de Fogo | Ataque, comum, 2 | Cause 12 de dano e aplique 5 Brasa. | 16 e 7 |
| 12 | Labareda | Ataque, comum, 1 | Cause 7 de dano a todos e aplique 2 Brasa a todos. | 8 e 3 |
| 13 | Sopro Ardente | Ataque, comum, 1 | Cause 5 de dano e aplique 6 Brasa. | 7 e 8 |
| 14 | Combustão | Ataque, incomum, 1 | Cause dano igual a 3x a Brasa do alvo (não remove). | 4x |
| 15 | Aura Flamejante | Poder, incomum, 1 | Sempre que aplicar Brasa, aplique 1 a mais. | Custa 0 |
| 16 | Inferno | Ataque, rara, 3 | Cause 7 de dano 3 vezes a todos e aplique 2 Brasa a todos. Exaurir. | 9 |
| 17 | Lança de Gelo | Ataque, comum, 1 | Cause 8 de dano e aplique 4 Gelado. | 10 e 5 |
| 18 | Armadura de Gelo | Habilidade, comum, 1 | Ganhe 11 de bloqueio e aplique 3 Gelado a todos. | 14 |
| 19 | Nevasca | Ataque, comum, 2 | Cause 6 de dano a todos e aplique 4 Gelado a todos. | 8 e 5 |
| 20 | Geada Profunda | Habilidade, incomum, 0 | Dobre o Gelado do alvo. | Aplique 2 Gelado e dobre |
| 21 | Muro de Gelo | Habilidade, incomum, 2 | Ganhe 16 de bloqueio. Reter. | 20 |
| 22 | Era Glacial | Habilidade, rara, 3 | Aplique 6 Gelado a todos (congela todos) e ganhe 18 de bloqueio. Exaurir. | Custa 2 |
| 23 | Raio Condutor (nova) | Ataque, comum, 1 | Cause 6 de dano. Se o alvo tem Choque, cause o mesmo dano a outro inimigo aleatório. | 9 |
| 24 | Cadeia de Raios | Ataque, comum, 1 | Cause 6 de dano a um inimigo aleatório, 2 vezes; cada golpe aplica 1 Choque. | 8 |
| 25 | Carga Estática | Habilidade, comum, 1 | Aplique 4 Choque. | 6 |
| 26 | Trovão | Ataque, incomum, 2 | Cause 14 de dano e aplique 3 Choque. | 18 |
| 27 | Sobrecarga | Poder, incomum, 1 | No início do turno, aplique 1 Choque a todos os inimigos. | Custa 0 |
| 28 | Tempestade | Ataque, rara, 3 | Cause 8 de dano a todos 2 vezes e aplique 1 Choque a todos. | 12 |
| 29 | Convergência (era Ressonância) | Habilidade, rara, 1 | Aplique 2 Brasa, 2 Gelado e 2 Choque ao alvo (dispara as reações). Exaurir. | Custa 0 |
| 30 | Mestre dos Elementos | Poder, rara, 2 | Suas reações causam 50% a mais de dano, compram 1 carta e dão +1 de Ressonância. | Custa 1 |

Saem: Meditar (saves antigos: vira Escudo de Mana) e Dissipar (vira Canalizar); a carta Ressonância vira Convergência. Faísca deixa as comuns e vai para o baralho inicial.

### Maga (árvore de talentos)

Números finais depois do balanceamento (abaixo). Mesmo formato dos outros (tronco 4 + 3 ramos de 7 andares, custos 1/1/1/2/2/2/3; andares 2 a 6 escolhem 1 de 2; só 1 final). Substitui os 6 talentos antigos (pontos devolvidos nos saves). Força espalhada pelos andares, sem status grátis forte no início do combate.

**Tronco (4 pontos):** Pele Arcana (+2 de vida máxima por nível, 3 níveis) e Herança Arcana (escolhe 1 entre 3 cartas incomuns no início da run).

| Andar (custo) | Piromante (Fogo) | Criomante (Gelo) | Tempestade (Raio) |
| --- | --- | --- | --- |
| 1 (1), fixo | Chama Viva: Chama aplica +1 Brasa | Frio Cortante: Brisa Gélida aplica +1 Gelado | Estalo: Faísca aplica +1 Choque |
| 2 (1) | Sopro Quente: Sopro Ardente aplica +1 Brasa **ou** Labareda Larga: Labareda causa +3 de dano | Lança Afiada: Lança de Gelo causa +2 **ou** Muro Espesso: Muro de Gelo dá +6 | Cadeia Longa: Cadeia de Raios golpeia +1 vez **ou** Carga Maior: Carga Estática aplica +2 |
| 3 (1) | Brasa Insistente: a 1ª vez em cada turno que aplicar Brasa, +1 **ou** Bola Maior: Bola de Fogo causa +5 | Armadura Fria: Armadura de Gelo dá +2 **ou** Nevasca Densa: Nevasca aplica +2 Gelado | Condutor: Raio Condutor causa +1 **ou** Estático: a 1ª carta de custo 0 de cada turno aplica 1 Choque ao alvo |
| 4 (2) | Combustão Plena: Combustão 4x (melhorada 5x) **ou** Vapor Fervente: Vapor causa +4 | Congelar Cedo: Congelado com 4 (chefes 8) **ou** Estilhaço Afiado: Estilhaço causa +4 | Sobretensão: o Choque soma +1 quando consumido **ou** Explosão Elétrica: Explosão causa +3 |
| 5 (2) | Cinzas: no fim do turno, ganhe 2 de bloqueio por inimigo com Brasa (até 6) **ou** Pavio Curto: a 1ª reação de cada turno dá +1 de Ressonância | Gelo Protetor: ao Congelar um inimigo, ganhe 3 de bloqueio **ou** Inverno Longo: o Gelado só cai a cada 2 turnos | Correntes: ao consumir Choque, aplique 1 Choque a outro inimigo aleatório **ou** Trovão Ressoante: Trovão dá 1 de Ressonância |
| 6 (2) | Contágio: ao morrer com Brasa, o inimigo passa metade dela a outro inimigo **ou** Calor Intenso: a Brasa causa +1 de dano por turno | Quebra-Gelo: ataques em inimigo Congelado causam +1 **ou** Pele Glacial: no início do turno, com 2 ou mais inimigos com Gelado, ganhe 4 de bloqueio | Rapidez: a 1ª carta de Raio de custo 3 de cada turno custa 1 a menos **ou** Campo Elétrico: Sobrecarga aplica +1 |
| 7 (3), final | **Coração de Fogo:** a Brasa não cai no fim do turno do inimigo em que você aplicou Brasa nele | **Zero Absoluto:** Congelar um inimigo dá 1 de energia (1 vez por turno ímpar) | **Tempestade Viva:** o primeiro Choque consumido em cada turno não some |

**Balanceamento.** Robô genérico, 300 runs, um ramo isolado por vez, vitória acumulada por andar. Metas: perfil novo 15–25%, cada ramo 62–72%. O robô precisa entender reação proporcional (esperar acumular antes de detonar), Congelado e Ressonância.

**Balanceamento (genérico, 300 runs, Ascensão 0; dados em `relatorios/mago/`).** "Novo" é a vitória na run com o perfil novo; os ramos são a vitória acumulada com tronco + ramo até o andar 7, sempre a 1ª opção de cada andar. Os robôs passaram a entender reação proporcional (o genérico espera acumular quando há carta na mão que soma ao alvo; a reação vale base + contadores + Ressonância), Congelado (vale o ataque que o inimigo perde) e Ressonância (2,5 por ponto; cartas "Ressonância X" contam o bônus). O especialista só ganhou os pesos novos (Congelado como Atordoado, Ressonância no herói).

| Rodada | Mudança | Novo | Piromante | Criomante | Tempestade |
| --- | --- | --- | --- | --- | --- |
| 1 (`r1`) | Números do doc, 70 de vida | 0 | 2 | 3 | 19 |
| 2 (`r2`) | 90 de vida | 0 | 13 | 13 | 39 |
| 3 (`r3`) | Robô valoriza cartas de Ressonância | 0 | 10 | 10 | 42 |
| 4 (`r4`) | 100 de vida; reações 6/3/6 (base); talentos de dano e bloqueio maiores | 3 | 38 | 36 | 59 |
| 5 (`r5`) | Cartas iniciais e comuns +1 a +2 de dano (Centelha 6, Chama 4/4, Bola de Fogo 12/5, Trovão 16...) | 4 | 57 | 40 | 64 |
| 6 (`r6`) | 110 de vida | 7 | 62 | 56 | 74 |
| 7 (`r7`) | Gelado das cartas de Gelo +1 (Brisa e Lança 3, Armadura e Nevasca 3, Era Glacial 6): chegar a Congelado fica ao alcance de 2 cartas | 18 | 76 | 74 | 79 |
| 8 (`r8`) | Brasa Insistente +1 (era +2 no teste), Sobretensão +1, Explosão Elétrica +3, Trovão Ressoante 1, Frio Cortante +1 | 18 | 72 | 70 | 79 |
| 9 (`r9`) | Rapidez só vale em Raio de custo 2 ou mais | 18 | 72 | 70 | 72 |
| 10 a 12 (`r10`, `r11`, `final`) | Sopro Quente +2 | **18** | **71** | **70** | **72** |

Dentro das metas (novo 15–25, ramos 62–72). Mudanças em relação ao rascunho acima: vida de 70 para 110; reações de 4/2/4 para 6/3/6; cartas iniciais e comuns com +1 ou +2 (tabela atualizada), Gelado das cartas de Gelo +1; números dos talentos como na tabela da árvore; Rapidez restrita a Raio de custo 2 ou mais. Mecânica, as 30 cartas e a árvore (tronco + 3 ramos) ficaram como no desenho.

### Maga, 2ª rodada de balanceamento (teto de 78 de vida)

A vida de 110 deixava a Maga mais resistente que o Guerreiro (92), o tanque. Teto: **78 de vida**. Mesmas metas e método (genérico, 300 runs, ramo isolado, vitória acumulada até o andar 7; dados em `relatorios/mago/s0` a `s_final`). A compensação foi pela ordem pedida: 1) defesa pelo Gelo, 2) dano das reações, 3) Cristal Arcano, 4) Barreira Arcana no baralho inicial.

| Rodada | Mudança | Novo | Piromante | Criomante | Tempestade |
| --- | --- | --- | --- | --- | --- |
| s0 | 78 de vida, nada mais | 2 | 31 | 34 | 42 |
| s1 | 1) Congelado com 5 (chefes 9); Barreira Arcana 7, Armadura de Gelo 11; Brisa Gélida com 4 Gelado | 3 | 42 | 52 | 51 |
| s2 | 2) Reações 8/4/8 (o teto) e Ressonância +3 por reação | 7 | 54 | 57 | 58 |
| s3 | 3) Cristal Arcano também dá 6 de bloqueio | 5 | 57 | 61 | 64 |
| s4 | 4) 1 Barreira Arcana no lugar de 1 Centelha | 8 | 62 | 61 | 64 |
| s5 | Mais defesa de Gelo: Muro 16, Escudo de Mana 9, Era Glacial 18 de bloqueio, Lança e Nevasca com 4 Gelado | 13 | 69 | 75 | 69 |
| s6 a s11 | Barreira 8, Centelha 7, Chama e Brisa com 5 de dano, Cristal com 8 de bloqueio, Trovão 14 e Tempestade 8; talentos mais fracos (Vapor e Estilhaço +4, Cinzas 2/6, Calor Intenso +1, Quebra-Gelo +1, Pele Arcana +2) | 14 | 68 | 77 | 74 |
| s12 | Barreira Arcana 9; talentos de Gelo, Fogo e Raio menores (Lança +2, Armadura Fria +2, Condutor +1, Chama Viva e Sopro Quente +1, Gelo Protetor 3) | 18 | 70 | 75 | 74 |
| s13 | Rapidez só em Raio de custo 3 | 18 | 70 | 74 | 67 |
| s_final | Zero Absoluto só em turno ímpar | **18** | **70** | **70** | **67** |

Dentro das metas. O teto de 78 foi respeitado e a mecânica não mudou (as exceções são restrições de números de talentos: Rapidez e Zero Absoluto). O Rei Ogro (Ato 1) nunca foi o problema.

**Onde ela morre (novo, 78 de vida, 300 runs).** Com só o teto (s0): 166 mortes no Dragão do Cume (Ato 3, andar 15), 50 no Senhor da Cripta (Ato 2, andar 14), 47 em lutas normais do Ato 3 (Gárgula 10, Rato e Aranha 9, Cavaleiro de Fogo 8, Cavaleiro Caído 6), 21 em normais do Ato 2 (Zumbi e Cavaleiro 10, Gárgula 4), 6 em elites do Ato 3 e 3 no chefe do Ato 1. Depois das mudanças (s_final): 233 no Dragão do Cume, 4 no Senhor da Cripta e 10 em lutas normais e elites; Ato 1 e Ato 2 deixaram de ser problema. O gargalo é o chefe do Ato 3: a defesa pelo Gelo resolveu os Atos 1 e 2, e o Dragão (300 de vida) decide a run.

Mudanças em relação à 1ª rodada: vida 110 para 78; Congelado 6/10 para 5/9; reações 6/3/6 para 8/4/8; Ressonância +3 por reação; Cristal Arcano ganha 8 de bloqueio; baralho inicial 2 Centelha e 5 Barreira Arcana; números das cartas e talentos nas tabelas acima.

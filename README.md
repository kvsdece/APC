# ✨ CultoBuilder (APC)

**Construtor e Operador de Programação de Culto com Projeção em Segundo Monitor**

![Licença](https://img.shields.io/badge/Licen%C3%A7a-Apache%202.0-blue.svg)
![Plataforma](https://img.shields.io/badge/Plataforma-Windows%20(PowerShell%20%2B%20Navegador)-informational)
![Tecnologia](https://img.shields.io/badge/Stack-HTML5%20%7C%20CSS3%20%7C%20JS%20ES%20Modules-f7df1e)
![Projeção](https://img.shields.io/badge/Proje%C3%A7%C3%A3o-Dual%20Monitor%2016%3A9-e02b6c)

O **CultoBuilder** é um sistema web leve, executável localmente sem precisar instalar banco de dados ou dependências pesadas, desenvolvido para montar a ordem do culto em formato de blocos visuais (inspirado no fluxo de editores como o Elementor) e operar toda a projeção ao vivo no **Monitor 2 (telão)** a partir de um painel dedicado no **Monitor 1 (operador)**.

---

## 📋 Sumário

- [Visão Geral](#-visão-geral)
- [Principais Funcionalidades](#-principais-funcionalidades)
- [Tipos de Blocos Disponíveis](#-tipos-de-blocos-disponíveis)
- [Letras Personalizadas com Transição](#-letras-personalizadas-com-transição)
- [Estrutura de Arquivos](#-estrutura-de-arquivos)
- [Requisitos](#-requisitos)
- [Como Iniciar no PC da Igreja](#-como-iniciar-no-pc-da-igreja)
- [Guia Rápido de Uso](#-guia-rápido-de-uso)
- [Atalhos de Teclado (Modo Ao Vivo)](#-atalhos-de-teclado-modo-ao-vivo)
- [Modelos, Backup e Migração entre PCs](#-modelos-backup-e-migração-entre-pcs)
- [Arquitetura Técnica](#-arquitetura-técnica)
- [Solução de Problemas (FAQ)](#-solução-de-problemas-faq)
- [Roadmap](#-roadmap)
- [Licença](#-licença)

---

## 🎯 Visão Geral

Em muitas igrejas, a equipe de mídia precisa alternar entre abas do navegador (YouTube), players de vídeo locais e apresentações de slides — correndo o risco de mostrar a barra de tarefas, propagandas ou controles do mouse para a congregação.

O **CultoBuilder** resolve isso separando completamente as duas telas:
1. **Monitor 1 (Operador — `index.html`):** onde a programação é montada, cronometrada, pré-visualizada em 16:9 e operada ao vivo com segurança.
2. **Monitor 2 (Telão — `projector.html`):** janela limpa em tela cheia, sem barras ou controles visíveis, recebendo comandos em tempo real do operador.

---

## 🚀 Principais Funcionalidades

### 🛠️ Modo Edição (Construtor de Roteiro)
- **Organização por blocos arrastáveis:** arraste itens da barra lateral para o roteiro (ou clique para adicionar ao final) e reordene com *drag-and-drop* ou setas.
- **Cálculo automático de horários:** defina o horário de início do culto e a duração estimada de cada momento; o sistema calcula automaticamente o horário de entrada/saída de cada bloco e o horário final do programa.
- **Prévia 16:9 em tempo real:** visualize exatamente como o slide, letra ou vídeo ficará no telão antes mesmo de abrir o projetor.
- **Notas internas do operador:** adicione lembretes técnicos por bloco (ex.: *"ligar lapela 2"*, *"entrar só após a oração"*) visíveis apenas no Monitor 1.
- **Autossalvamento local:** tudo é salvo automaticamente no navegador (`IndexedDB`) a cada alteração.

### 📡 Modo Ao Vivo (Console de Operação)
- **Trava de segurança:** bloqueia edições acidentais, oculta botões de exclusão/arraste e transforma cada bloco em um disparador rápido (**Projetar** / duplo clique).
- **Espelho "NO AR AGORA":** miniatura ao vivo mostrando exatamente o que está sendo exibido no Monitor 2.
- **Controle remoto completo de YouTube e Vídeos Locais:** Play/Pause, Reiniciar, Barra de Progresso (*seek*), Volume, Mudo e exibição de erros sem precisar encostar o mouse no Monitor 2.
- **Botões de emergência:**
  - **Tela Preta (`B`):** corta imediatamente para preto absoluto.
  - **Tela de Descanso (`D`):** exibe uma tela configurável (boas-vindas, versículo, logo da igreja ou imagem de fundo) antes/depois do culto ou em pausas.
- **Cronômetro de momento/sermão:** contagem regressiva baseada na duração do bloco, com alerta visual nos últimos 5 minutos (amarelo) e indicação de tempo excedido (vermelho/negativo).

---

## 🧩 Tipos de Blocos Disponíveis

| Categoria | Bloco | Recursos Principais |
| :--- | :--- | :--- |
| **Vídeos (YouTube)** | **Música com Letra** | Link ou ID do YouTube, corte de início/fim (`mm:ss`), autoplay configurável |
| **Vídeos (YouTube)** | **Hinário** | Campo dedicado para número do hino, início/fim opcional e miniatura no roteiro |
| **Vídeos (YouTube)** | **Provai e Vede** | Bloco específico para momento de mordomia com link do YouTube |
| **Vídeos (YouTube)** | **Vídeo Geral** | Qualquer vídeo público incorporável do YouTube |
| **Vídeos do Computador** | **Vídeo Local** | Envio direto do PC para a pasta `media/`, streaming estável com *seek* e controle remoto no Monitor 1 |
| **Momentos e Telas** | **Letra Personalizada** | Múltiplas estrofes, slide de título opcional, transições suaves e botão *Ocultar Texto* |
| **Momentos e Telas** | **Momento de Oração** | Slide customizável (fundo, cor, imagem, alinhamento, texto/versículo) |
| **Momentos e Telas** | **Mensagem / Sermão** | Slide com tema/pregador, versículo base e opção de disparar o cronômetro ao projetar |
| **Momentos e Telas** | **Boas-vindas / Aviso** | Slide rápido para recepção, comunicados e encerramento |

---

## 🎶 Letras Personalizadas com Transição

Pensado para louvores congregacionais sem depender de vídeos do YouTube ou arquivos PowerPoint externos:

- **Quebra automática por estrofes:** cole ou digite a letra inteira no editor separando cada slide com uma linha em branco (`Enter` duas vezes).
- **Slide de abertura opcional:** ative *"Exibir slide de título antes da 1ª estrofe"* para mostrar o nome da música e intérprete/número do hinário antes da letra começar.
- **Transição em camada dupla (Buffer A/B):** no projetor, o fundo (imagem, gradiente ou cor) permanece fixo sem piscar enquanto apenas o texto entra e sai suavemente.
- **5 efeitos de transição:**
  - `Crossfade (Suave)`
  - `Deslizar de Baixo`
  - `Deslizar Lateral`
  - `Zoom Suave`
  - `Corte Seco`
- **3 velocidades:** Rápida (`0,25s`), Suave (`0,45s`) e Lenta (`0,70s`).
- **Legibilidade no telão:** opção de converter automaticamente para **MAIÚSCULAS**, ativar **sombra forte** sobre fotos e ajustar escurecimento (*overlay* de `0%` a `85%`).
- **Grade de estrofes ao vivo:** pule para qualquer estrofe ou refrão com 1 clique, acompanhe o selo **`PRÓX`** indicando a estrofe seguinte e use **Ocultar Texto (`C`)** para manter apenas o fundo bonito na tela durante o instrumental.

---

## 📁 Estrutura de Arquivos

```text
APC/
├── index.html             # Interface principal do operador (Construtor + Console Ao Vivo)
├── projector.html         # Janela de projeção para o Monitor 2 (Telão)
├── iniciar-local.bat      # Atalho Windows para iniciar o servidor local
├── server.ps1             # Servidor HTTP local em PowerShell (arquivos, upload e streaming)
├── LICENSE                # Licença Apache 2.0
├── README.md              # Documentação do projeto
├── css/
│   ├── theme.css          # Variáveis de cores, tema escuro e scrollbar
│   ├── builder.css        # Layout do construtor, inspetor, modais e console ao vivo
│   └── projector.css      # Camadas do telão, tipografia responsiva e slots A/B
├── js/
│   ├── app.js             # Estado do construtor, canvas, inspetor, prévia 16:9 e modais
│   ├── blocks.js          # Definições dos blocos, parsers e formulários do inspetor
│   ├── dragdrop.js        # Integração com SortableJS para arrastar e reordenar blocos
│   ├── live.js            # Controlador do Modo Ao Vivo, cronômetro, espelho e tela de descanso
│   ├── projector.js       # Motor de projeção, transições A/B, YouTube API e <video> local
│   ├── storage.js         # Persistência em IndexedDB, modelos, compressão de imagem e JSON
│   └── sync.js            # Canal BroadcastChannel, formatação de tempo e parser de letras
└── media/
    └── LEIA-ME.txt        # Pasta onde os vídeos locais enviados ficam armazenados
```

---

## 💻 Requisitos

- **Sistema Operacional:** Windows 10 ou Windows 11 (com PowerShell nativo).
- **Navegador moderno:** Google Chrome, Microsoft Edge ou Mozilla Firefox.
- **Conexão com a internet:** necessária para carregar ícones (`Lucide`), drag-and-drop (`SortableJS`) via CDN e para reproduzir vídeos do **YouTube**.
- **Telas:** configurado para área de trabalho estendida (`Win + P` → **Estender**) ao usar um projetor ou TV como Monitor 2.

---

## ▶️ Como Iniciar no PC da Igreja

1. Baixe o projeto (clique em **Code** → **Download ZIP** no GitHub e extraia a pasta em um local fixo, como `Documentos\CultoBuilder`).
2. Dê um duplo clique no arquivo **`iniciar-local.bat`**.
3. Uma janela do PowerShell será aberta informando a URL local (por padrão `http://localhost:8080/`, buscando automaticamente portas livres entre `8080` e `8090`) e o navegador abrirá sozinho.

> ⚠️ **Importante:** **não feche** a janela preta/azul do servidor (`server.ps1`) enquanto estiver usando o sistema — ela é responsável por servir as páginas e fornecer os vídeos locais da pasta `media/`.

---

## 📖 Guia Rápido de Uso

### 1. Antes do Culto (Montagem)
1. Defina o **Nome da Programação**, **Tipo de Culto** e **Horário de Início** na barra superior.
2. Arraste os blocos da esquerda para o roteiro central (ou clique em **Modelos** para carregar um roteiro pronto, ou **Carregar Exemplo** para testar).
3. Clique em cada bloco para preencher links do YouTube, enviar vídeos do computador, editar textos ou colar letras de louvor e personalizar o visual.
   - *Dica para vídeos locais:* prefira arquivos **`.mp4` (codec de vídeo H.264 e áudio AAC)** para máxima compatibilidade com navegadores. Formatos aceitos: `.mp4`, `.m4v`, `.webm`, `.ogv`, `.ogg` e `.mov`.
   - *Dica para imagens de fundo:* ao enviar imagens do PC, o sistema redimensiona e comprime automaticamente (até `1920×1080` em WebP/JPEG) para manter o projeto leve.
4. Configure a **Tela de Descanso** (ícone de ajustes ao lado do botão *Descanso*) com a mensagem ou logo da igreja.

### 2. Preparando o Monitor 2 (Projetor)
1. Clique em **Abrir Projetor** na barra superior.
2. Arraste a janela que abriu para a tela do projetor/telão (Monitor 2).
3. Lá na janela do Monitor 2, clique em **"Ativar Áudio e Tela Cheia"** (esse único clique libera a política de áudio automático do navegador para todos os vídeos do culto).
4. Caso saia da tela cheia pressionando `ESC`, basta mover o mouse sobre a tela do projetor e clicar no botão discreto **Tela Cheia** no canto inferior direito.

### 3. Durante o Culto (Operação)
1. No Monitor 1, clique em **Modo Ao Vivo**.
2. Dê um duplo clique em um bloco (ou clique em **Projetar**) para enviá-lo ao telão.
3. Use os controles do console à direita ou os atalhos de teclado abaixo.

---

## ⌨️ Atalhos de Teclado (Modo Ao Vivo)

*(Funcionam sempre que o cursor não estiver digitando dentro de um campo de texto.)*

| Atalho | Ação |
| :--- | :--- |
| `←` / `→` *(ou `PageUp` / `PageDown`)* | Navegar para o bloco anterior / próximo bloco do roteiro |
| `↑` / `↓` | Estrofe anterior / próxima estrofe *(em blocos de Letra Personalizada)* |
| `Espaço` | **Play/Pause** *(em vídeos YouTube/Local)* ou **Próxima estrofe** *(em Letras)* |
| `C` | Ocultar / Mostrar texto mantendo o fundo *(em Letras)* |
| `B` | Ativar / Desativar **Tela Preta (Blackout)** |
| `D` | Ativar / Desativar **Tela de Descanso** |

---

## 💾 Modelos, Backup e Migração entre PCs

- **Modelos salvos no navegador:** clique em **Modelos** no topo para salvar o roteiro atual como template por categoria (*Culto Divino*, *Culto de Quarta*, *Culto Jovem*, *Escola Sabatina*, *Programa Especial*). O sistema já inicia com dois modelos padrão de exemplo.
- **Levar a programação para outro computador:**
  1. Clique em **Exportar** para baixar o arquivo `.json` da programação.
  2. Se a programação tiver blocos de **Vídeo Local**, copie também a pasta **`media/`** inteira junto com os arquivos do sistema para o outro computador.
  3. No outro computador, clique em **Importar** e selecione o arquivo `.json`.

---

## ⚙️ Arquitetura Técnica

- **Comunicação entre janelas:** utiliza `BroadcastChannel` (`cultobuilder_sync_v1`) para sincronização instantânea entre `index.html` e `projector.html` com *handshake* (`PING`/`PONG`/`PROJECTOR_HELLO`), recuperando automaticamente o estado atual (inclusive a estrofe exata da música) se o projetor for reaberto.
- **Persistência no cliente:** usa `IndexedDB` (`CultoBuilderDB`) com *stores* para programação atual (`current_schedule`), tela de descanso (`idle_settings`) e modelos (`templates`).
- **Servidor local (`server.ps1`):**
  - Baseado em `System.Net.HttpListener` escutando apenas em `localhost` (`8080–8090`).
  - Endpoint `POST /api/upload?name=...` grava vídeos locais na pasta `media/` com identificadores únicos (`GUID`).
  - Suporte completo a cabeçalhos `Range` (`206 Partial Content` e `Accept-Ranges: bytes`) para leitura sob demanda e *seek* instantâneo em `<video>`.
  - Proteção contra *path traversal* validando o caminho absoluto dentro da pasta raiz do projeto.

---

## 🔧 Solução de Problemas (FAQ)

<details>
<summary><strong>1. Cliquei em "Abrir Projetor" e nada aconteceu</strong></summary>

O navegador bloqueou o pop-up. Clique no ícone de **Pop-up bloqueado** na barra de endereços do navegador, escolha *"Sempre permitir pop-ups de http://localhost:..."* e clique em **Abrir Projetor** novamente.
</details>

<details>
<summary><strong>2. O vídeo do YouTube não reproduz ou dá Erro 101 / 150 / 153</strong></summary>

Esse código é enviado pelo próprio YouTube quando o dono do canal bloqueou a incorporação do vídeo fora do site do YouTube (ou quando a página foi aberta diretamente via `file://` em vez do `localhost`).
- Certifique-se de estar acessando pelo `http://localhost:8080/` (via `iniciar-local.bat`).
- Se o erro persistir, escolha outro vídeo da mesma música no YouTube, baixe o vídeo e use o bloco **Vídeo Local**, ou utilize o bloco **Letra Personalizada**.
</details>

<details>
<summary><strong>3. O vídeo iniciou mudo ou travado no Monitor 2</strong></summary>

Navegadores modernos bloqueiam som automático antes de interação do usuário. Clique no botão **"Ativar Áudio e Tela Cheia"** na própria janela do Monitor 2; os vídeos pendentes iniciarão automaticamente com áudio logo após o clique.
</details>

<details>
<summary><strong>4. O vídeo local não aparece após importar o JSON em outro PC</strong></summary>

O arquivo `.json` guarda apenas a referência (`/media/<id>.ext`) para não ficar gigante. Copie a pasta `media/` do computador original para dentro da pasta do sistema no computador novo.
</details>

<details>
<summary><strong>5. O servidor informa que não conseguiu iniciar nas portas 8080–8090</strong></summary>

Verifique se já existe outra janela do PowerShell do CultoBuilder aberta em segundo plano e feche-a antes de iniciar novamente.
</details>

---

## 🗺️ Roadmap

- [ ] Suprimir legendas automáticas (CC) persistentes no player incorporado do YouTube.
- [ ] Empacotar bibliotecas `SortableJS` e `Lucide` localmente no projeto para operação 100% offline (slides, letras e vídeos locais sem depender de internet).
- [ ] Ferramenta para limpeza automática de arquivos órfãos na pasta `media/`.

---

## 📄 Licença

Este projeto é distribuído sob a licença **Apache License 2.0**. Consulte o arquivo [`LICENSE`](./LICENSE) para mais detalhes.

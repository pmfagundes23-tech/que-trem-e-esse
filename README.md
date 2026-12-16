# Que Trem É Esse?!

Microjogo cooperativo de futuros para 2 a 5 arqueólogos do ano 3000, jogado online pelo mesmo link.
React + Vite + TypeScript, Firebase Realtime Database com login anônimo, publicado na Vercel.

## Como o professor começa uma expedição
1. Abra o link do jogo, toque em **Criar expedição** e digite o nome. Aparecem o código da sala, um QR code e o link.
2. A turma aponta a câmera para o QR code ou abre o link `link/?sala=CÓDIGO`: só precisa digitar o nome.
3. Com 2 a 5 arqueólogos, toque em **Começar a expedição**. Daí em diante não há turnos: qualquer um pode tocar em **Avançar**, escolher a camada, cavar, datar e montar o museu.

## Fluxo (versão 2)
Regras em 3 telas → corte do solo com as camadas 2100, 2200, 2300 e 2500 (8 achados cada, embaralhados) → o grupo escolhe a camada e vira 5 achados; cada ficha abre para todos, o jogo sorteia quem lê em voz alta, e o botão **Mandar pro laboratório (C14)** revela o sinal de hoje com a fonte → 5 perguntas para imaginar o futuro (conversa por voz, sem digitar) → museu: arrastar (ou tocar) cada achado para **Futuro desejado**, **Futuro a evitar** ou **Em disputa**, e escrever a placa de inauguração (obrigatória) → exposição final com relatório para copiar. Música ambiente e efeitos gerados no navegador, com botão ♪ para desligar.
As fichas estão em `src/data/cards.json`; as fotos entram em `public/cards/NNN.jpg` (sem a foto, aparece uma imagem provisória).

## Modo de teste com robôs
Abra `link/?teste=1`, crie a expedição e toque em **+ Adicionar robô** (até 4). Quando ninguém mexe por 5 segundos, um robô faz uma coisa: escolhe camada, cava ou põe um achado no museu. Robôs nunca datam nem fecham uma ficha: quem lê decide. Os robôs não avançam de tela. Sem o `?teste=1`, o botão não aparece.

## Firebase (uma vez só)
- Authentication → Método de login → **Anônimo** ligado.
- Realtime Database (europe-west1) → Regras → colar `database.rules.json` → Publicar.

## Imagens
As fotos das cartas ficam em `public/cards/001.jpg` a `032.jpg`. Sem elas, o jogo mostra uma ilustração provisória.

## Rodar localmente
```
npm install
npm run dev
```
Para testar sem a nuvem, com os emuladores do Firebase: `firebase emulators:start --only auth,database` e `VITE_USE_EMULATOR=1 npm run dev`.

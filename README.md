# Que Trem É Esse?!

Microjogo cooperativo de futuros para 2 a 5 arqueólogos do ano 3000, jogado online pelo mesmo link.
React + Vite + TypeScript, Firebase Realtime Database com login anônimo, publicado na Vercel.

## Como o professor começa uma sala
1. Abra o link do jogo, toque em **Criar sala** e digite o nome. Aparece um código de 4 números.
2. A turma abre o mesmo link (ou `link/?sala=CÓDIGO`), toca em **Entrar com código** e digita código e nome.
3. Com todo mundo na sala, toque em **Começar**. O anfitrião joga também e tem o botão **Avançar** para pular cronômetros ou destravar o jogo.

## Modo de teste com robôs
Abra `link/?teste=1`, crie a sala e toque em **+ Adicionar robô** (até 4). Os robôs escolhem camada, escavam, às vezes aprontam, votam e escrevem o primeiro passo sozinhos. Sem o `?teste=1`, o botão não aparece.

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

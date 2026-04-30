# GOAT Render Server Railway

Servidor Node.js com FFmpeg para converter/renderizar vídeos em MP4.

## Arquivos
- package.json
- server.js
- Dockerfile

## Endpoints
- GET /health
- POST /render
  - form-data:
    - video: arquivo de vídeo

## Deploy sem GitHub via Railway CLI

1. Instalar Railway CLI:
   npm install -g @railway/cli

2. Fazer login:
   railway login

3. Entrar na pasta do projeto:
   cd goat-render-server-railway

4. Criar/linkar projeto:
   railway init

5. Subir:
   railway up

Depois pegue o domínio público em Railway > Settings > Networking > Generate Domain.

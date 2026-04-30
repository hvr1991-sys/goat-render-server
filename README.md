# GOAT Render Server - Whisper

Servidor Railway com:
- POST /render: recebe WEBM do preview e devolve MP4
- POST /transcribe: recebe vídeo, extrai áudio e transcreve com OpenAI Whisper

## Variável obrigatória no Railway
OPENAI_API_KEY

## Teste
GET /health

## Upload
Campo form-data:
video

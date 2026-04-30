const express = require("express");
const cors = require("cors");
const multer = require("multer");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const FormData = require("form-data");
const fs = require("fs");
const path = require("path");

ffmpeg.setFfmpegPath(ffmpegPath);

const app = express();

const upload = multer({
  dest: "uploads/",
  limits: {
    fileSize: 1024 * 1024 * 500 // 500MB
  }
});

app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true }));

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.warn("Failed to delete file:", filePath, err.message);
  }
}

function runFfmpegToMp3(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        "-vn",
        "-acodec libmp3lame",
        "-ar 16000",
        "-ac 1",
        "-b:a 64k"
      ])
      .format("mp3")
      .on("start", (cmd) => console.log("Audio extract command:", cmd))
      .on("error", reject)
      .on("end", resolve)
      .save(outputPath);
  });
}

app.get("/", (req, res) => {
  res.json({
    ok: true,
    service: "GOAT Render Server",
    version: "1.1.0-whisper",
    endpoints: ["GET /health", "POST /render", "POST /transcribe"]
  });
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    message: "GOAT Render Server online",
    ffmpeg: !!ffmpegPath,
    transcription: !!process.env.OPENAI_API_KEY,
    mode: "railway-render-whisper"
  });
});

app.post("/render", upload.single("video"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      ok: false,
      error: "Nenhum arquivo de vídeo recebido no campo 'video'."
    });
  }

  const inputPath = req.file.path;
  const outputPath = path.join("uploads", `goat-render-${Date.now()}.mp4`);

  console.log("Render started:", {
    originalname: req.file.originalname,
    mimetype: req.file.mimetype,
    size: req.file.size
  });

  ffmpeg(inputPath)
    .inputOptions([
      "-fflags +genpts"
    ])
    .videoFilters([
      "fps=30",
      "scale=720:1280:flags=lanczos"
    ])
    .outputOptions([
      "-c:v libx264",
      "-preset ultrafast",
      "-crf 23",
      "-pix_fmt yuv420p",
      "-movflags +faststart",
      "-threads 1",
      "-vsync 1",
      "-r 30",
      "-c:a aac",
      "-b:a 128k",
      "-ac 2"
    ])
    .format("mp4")
    .on("start", (cmd) => console.log("FFmpeg command:", cmd))
    .on("stderr", (line) => console.log("FFmpeg:", line))
    .on("error", (err) => {
      console.error("FFmpeg error:", err.message);
      safeUnlink(inputPath);
      safeUnlink(outputPath);

      if (!res.headersSent) {
        res.status(500).json({
          ok: false,
          error: "Erro ao renderizar/converter o vídeo.",
          detail: err.message
        });
      }
    })
    .on("end", () => {
      console.log("Render finished:", outputPath);

      res.download(outputPath, "corte-goat.mp4", (err) => {
        if (err) console.error("Download error:", err.message);
        safeUnlink(inputPath);
        safeUnlink(outputPath);
      });
    })
    .save(outputPath);
});

app.post("/transcribe", upload.single("video"), async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({
      ok: false,
      error: "OPENAI_API_KEY não configurada no Railway."
    });
  }

  if (!req.file) {
    return res.status(400).json({
      ok: false,
      error: "Nenhum vídeo recebido no campo 'video'."
    });
  }

  const inputPath = req.file.path;
  const audioPath = path.join("uploads", `audio-${Date.now()}.mp3`);

  try {
    console.log("Transcription started:", {
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size
    });

    await runFfmpegToMp3(inputPath, audioPath);

    const form = new FormData();
    form.append("file", fs.createReadStream(audioPath), {
      filename: "audio.mp3",
      contentType: "audio/mpeg"
    });
    form.append("model", "whisper-1");
    form.append("language", "pt");
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "segment");

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        ...form.getHeaders()
      },
      body: form
    });

    const data = await response.json().catch(async () => ({ raw: await response.text() }));

    if (!response.ok) {
      console.error("OpenAI transcription error:", data);
      return res.status(response.status).json({
        ok: false,
        error: "Erro na transcrição OpenAI.",
        detail: data
      });
    }

    const segments = Array.isArray(data.segments)
      ? data.segments.map((s, index) => ({
          id: String(index + 1),
          start: Number(s.start || 0),
          end: Number(s.end || 0),
          text: String(s.text || "").trim()
        })).filter(s => s.text)
      : [];

    res.json({
      ok: true,
      text: data.text || "",
      segments,
      raw: data
    });

  } catch (err) {
    console.error("Transcription server error:", err);
    res.status(500).json({
      ok: false,
      error: "Erro ao transcrever vídeo.",
      detail: err.message
    });
  } finally {
    safeUnlink(inputPath);
    safeUnlink(audioPath);
  }
});

const port = process.env.PORT || 8080;

app.listen(port, () => {
  console.log(`GOAT Render Server running on port ${port}`);
});

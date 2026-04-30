const express = require("express");
const cors = require("cors");
const multer = require("multer");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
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

app.get("/", (req, res) => {
  res.json({
    ok: true,
    service: "GOAT Render Server",
    version: "1.0.3-audio-stable",
    endpoints: ["GET /health", "POST /render"]
  });
});

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    message: "GOAT Render Server online",
    ffmpeg: !!ffmpegPath,
    mode: "audio-stable"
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
    .on("start", (cmd) => {
      console.log("FFmpeg command:", cmd);
    })
    .on("stderr", (line) => {
      console.log("FFmpeg:", line);
    })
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

const port = process.env.PORT || 8080;

app.listen(port, () => {
  console.log(`GOAT Render Server running on port ${port}`);
});

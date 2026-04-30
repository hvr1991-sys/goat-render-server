const express = require("express");
const cors = require("cors");
const multer = require("multer");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");
const fs = require("fs");
const path = require("path");

ffmpeg.setFfmpegPath(ffmpegPath);

const app = express();

const upload = multer({ dest: "uploads/" });

app.use(cors());

app.get("/health", (req, res) => {
  res.json({ ok: true, message: "GOAT Render Server online", ffmpeg: true });
});

app.post("/render", upload.single("video"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ ok: false, error: "No file" });
  }

  const inputPath = req.file.path;
  const outputPath = path.join("uploads", `output-${Date.now()}.mp4`);

  ffmpeg(inputPath)
    .videoFilters(["fps=30", "scale=720:1280"])
    .outputOptions([
      "-c:v libx264",
      "-preset ultrafast",
      "-crf 28",
      "-pix_fmt yuv420p",
      "-movflags +faststart",
      "-threads 1",

      "-c:a aac",
      "-b:a 96k",
      "-ac 2"
    ])
    .on("end", () => {
      res.download(outputPath, "corte-goat.mp4", () => {
        fs.unlinkSync(inputPath);
        fs.unlinkSync(outputPath);
      });
    })
    .on("error", (err) => {
      console.error(err);
      res.status(500).json({ ok: false, error: err.message });
    })
    .save(outputPath);
});

const port = process.env.PORT || 8080;
app.listen(port, () => console.log("Running on " + port));

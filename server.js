import express from "express";
import multer from "multer";
import archiver from "archiver";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Dossier de stockage des fichiers. En production, pointez-le vers un volume
// persistant (ex. UPLOAD_DIR=/data/uploads sur Railway, Fly.io, un VPS…).
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "uploads");
const PORT = process.env.PORT || 3000;

// Taille maximale par fichier (en Mo) — relevée pour accepter les vidéos.
const MAX_FILE_MB = Number(process.env.MAX_FILE_MB) || 1024;

// Nom de l'événement (modifiable via variable d'environnement)
const EVENT_NAME = process.env.EVENT_NAME || "THE SHIELD";

// Mot de passe administrateur (à changer en production via la variable d'env)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin1234";

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();

// ---------- Configuration de l'upload ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024 }, // taille max par fichier
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype) || /^video\//.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Seules les images et vidéos sont autorisées."));
    }
  },
});

// ---------- Middlewares ----------
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR));

// Vérifie le mot de passe admin (envoyé dans l'en-tête x-admin-password)
function requireAdmin(req, res, next) {
  const pwd = req.get("x-admin-password");
  if (pwd && pwd === ADMIN_PASSWORD) return next();
  res.status(401).json({ error: "Accès administrateur refusé." });
}

// ---------- API ----------

// Infos de l'événement
app.get("/api/event", (req, res) => {
  res.json({ name: EVENT_NAME });
});

// Liste des médias
app.get("/api/photos", (req, res) => {
  const files = fs
    .readdirSync(UPLOAD_DIR)
    .filter((f) => !f.startsWith("."))
    .map((f) => {
      const stat = fs.statSync(path.join(UPLOAD_DIR, f));
      return {
        name: f,
        url: `/uploads/${encodeURIComponent(f)}`,
        size: stat.size,
        uploadedAt: stat.mtimeMs,
        type: /\.(mp4|webm|mov|ogg)$/i.test(f) ? "video" : "image",
      };
    })
    .sort((a, b) => b.uploadedAt - a.uploadedAt);
  res.json(files);
});

// Upload de plusieurs fichiers
app.post("/api/upload", (req, res) => {
  upload.array("photos", 30)(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const count = (req.files || []).length;
    res.json({ ok: true, count });
  });
});

// Connexion admin : valide le mot de passe
app.post("/api/admin/verify", (req, res) => {
  const { password } = req.body || {};
  if (password === ADMIN_PASSWORD) return res.json({ ok: true });
  res.status(401).json({ error: "Mot de passe incorrect." });
});

// Supprimer une photo (réservé à l'admin)
app.delete("/api/photos/:name", requireAdmin, (req, res) => {
  const filePath = path.join(UPLOAD_DIR, path.basename(req.params.name));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Introuvable" });
  fs.unlinkSync(filePath);
  res.json({ ok: true });
});

// Télécharger un fichier précis
app.get("/api/download/:name", (req, res) => {
  const filePath = path.join(UPLOAD_DIR, path.basename(req.params.name));
  if (!fs.existsSync(filePath)) return res.status(404).send("Introuvable");
  res.download(filePath);
});

// Télécharger toutes les photos en ZIP
app.get("/api/download-all", (req, res) => {
  const files = fs.readdirSync(UPLOAD_DIR).filter((f) => !f.startsWith("."));
  if (files.length === 0) return res.status(404).send("Aucune photo");

  res.attachment(`${EVENT_NAME.replace(/[^a-z0-9]/gi, "_")}_photos.zip`);
  const archive = archiver("zip", { zlib: { level: 9 } });
  archive.on("error", (err) => res.status(500).send(err.message));
  archive.pipe(res);
  files.forEach((f) => archive.file(path.join(UPLOAD_DIR, f), { name: f }));
  archive.finalize();
});

// Télécharger une sélection de photos en ZIP
app.post("/api/download-selected", (req, res) => {
  const names = Array.isArray(req.body?.names) ? req.body.names : [];
  const files = names
    .map((n) => path.basename(String(n)))
    .filter((n) => n && !n.startsWith(".") && fs.existsSync(path.join(UPLOAD_DIR, n)));
  if (files.length === 0) return res.status(404).send("Aucune photo sélectionnée");

  res.attachment(`${EVENT_NAME.replace(/[^a-z0-9]/gi, "_")}_selection.zip`);
  const archive = archiver("zip", { zlib: { level: 9 } });
  archive.on("error", (err) => res.status(500).send(err.message));
  archive.pipe(res);
  files.forEach((f) => archive.file(path.join(UPLOAD_DIR, f), { name: f }));
  archive.finalize();
});

// QR code pointant vers le site (pour partager aux invités)
app.get("/api/qrcode", async (req, res) => {
  const url = `${req.protocol}://${req.get("host")}/`;
  try {
    const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 1 });
    res.json({ url, qr: dataUrl });
  } catch {
    res.status(500).json({ error: "Erreur QR code" });
  }
});

app.listen(PORT, () => {
  console.log(`\n  ${EVENT_NAME}`);
  console.log(`  http://localhost:${PORT}\n`);
});

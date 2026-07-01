# Event Photos — Galerie collaborative d'événement

Un site comme **Story / InviteMe Event** : tous les invités peuvent **uploader leurs photos/vidéos** et **les télécharger** (une par une ou tout en ZIP). Idéal pour un mariage, un anniversaire ou une soirée.

## Fonctionnalités
- Upload multiple par glisser-déposer (**photos et vidéos**, jusqu'à 1 Go/fichier par défaut)
- Galerie en grille avec aperçu plein écran (lightbox)
- Téléchargement d'une photo ou de **toutes en ZIP**
- QR code à faire scanner aux invités pour partager le lien
- Rafraîchissement automatique (on voit les photos des autres en direct)
- **Espace admin protégé par mot de passe** : seul l'admin peut **supprimer** des photos (modération)

## Lancer le site
```bash
cd event-photos
npm install
npm start
```
Puis ouvre **http://localhost:3000**

### Personnaliser le nom de l'événement et le mot de passe admin
```bash
# Windows (PowerShell)
$env:EVENT_NAME="Mariage de Léa & Paul"; $env:ADMIN_PASSWORD="monMotDePasse"; npm start

# macOS / Linux
EVENT_NAME="Mariage de Léa & Paul" ADMIN_PASSWORD="monMotDePasse" npm start
```

> Mot de passe admin par défaut : **`admin1234`** — **à changer** via `ADMIN_PASSWORD`.
> Pour se connecter : bouton **« Admin »** en haut de la page. Une fois connecté,
> une corbeille apparaît sur chaque photo. Le bouton devient **« Déconnexion »**.

## Variables d'environnement
| Variable | Rôle | Défaut |
|---|---|---|
| `EVENT_NAME` | Nom de l'événement affiché | `THE SHIELD` |
| `ADMIN_PASSWORD` | Mot de passe de l'espace admin | `admin1234` |
| `UPLOAD_DIR` | Dossier de stockage des fichiers | `./uploads` |
| `MAX_FILE_MB` | Taille max par fichier (Mo) | `1024` |
| `PORT` | Port d'écoute | `3000` |

> **Important** : en ligne, faites pointer `UPLOAD_DIR` vers un **volume persistant**,
> sinon les fichiers sont perdus à chaque redéploiement.

## Déployer en ligne (~5 €/mois)

L'app écrit les fichiers sur disque : il suffit d'un hébergeur Node avec un **volume
persistant**. Un `Dockerfile` est fourni (fonctionne partout).

### Option recommandée — Railway (~5 €/mois, simple)
1. Pousser ce dossier sur un dépôt GitHub.
2. Sur [railway.app](https://railway.app) : **New Project → Deploy from GitHub repo**.
   Railway détecte le `Dockerfile` automatiquement.
3. **Ajouter un volume** (onglet du service → *Volumes* → *Add Volume*),
   point de montage : **`/data`**.
4. **Variables** (onglet *Variables*) :
   - `UPLOAD_DIR` = `/data/uploads`
   - `EVENT_NAME` = le nom de votre événement
   - `ADMIN_PASSWORD` = votre mot de passe
5. Déployer, puis générer un domaine public (*Settings → Networking → Generate Domain*).

### Alternatives équivalentes
- **Fly.io** : `fly launch` (détecte le Dockerfile), puis `fly volumes create data` monté sur `/data`, et `UPLOAD_DIR=/data/uploads`.
- **Render** : *New → Web Service*, runtime Docker, ajouter un *Disk* monté sur `/data`, `UPLOAD_DIR=/data/uploads`.
- **VPS** (Hetzner, etc., dès ~4 €/mois) : `docker build -t event-photos . && docker run -d -p 80:3000 -v /srv/photos:/data -e UPLOAD_DIR=/data/uploads -e ADMIN_PASSWORD=… event-photos`

> Le volume persistant garantit que les photos/vidéos restent même après un redémarrage
> ou une mise à jour. Prévoyez sa taille selon le volume attendu (ex. 20–50 Go).

## Partager aux invités
Une fois en ligne, partagez l'URL du site (ou le **QR code** via le bouton « Partager »).
En local sur le même Wi-Fi : `http://VOTRE-IP-LOCALE:3000`.

## Structure
```
event-photos/
├── server.js          # API Express (upload, liste, download, ZIP, QR)
├── Dockerfile         # Image de déploiement (Railway, Fly, Render, VPS)
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
└── uploads/           # Photos (en prod : volume monté sur UPLOAD_DIR)
```

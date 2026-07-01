const $ = (id) => document.getElementById(id);

const gallery = $("gallery");
const fileInput = $("file-input");
const dropzone = $("dropzone");
const progress = $("progress");
const progressBar = $("progress-bar");

// ---------- État admin ----------
let adminPassword = sessionStorage.getItem("adminPassword") || null;
const isAdmin = () => !!adminPassword;

function updateAdminButton() {
  $("admin-btn").textContent = isAdmin() ? "Déconnexion" : "Admin";
}

// Icônes SVG sobres (pas d'emoji)
const ICON_DL = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
const ICON_DEL = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
const ICON_CHECK = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

// ---------- État sélection multiple ----------
let selectMode = false;
const selected = new Set();

// ---------- Chargement initial ----------
async function loadEvent() {
  try {
    const r = await fetch("/api/event");
    const { name } = await r.json();
    $("event-name").textContent = name;
    document.title = name + " · Galerie";
  } catch {}
}

async function loadPhotos() {
  const r = await fetch("/api/photos");
  const photos = await r.json();

  $("count").textContent = `${photos.length} ${photos.length > 1 ? "souvenirs" : "souvenir"}`;
  $("empty").hidden = photos.length > 0;
  gallery.innerHTML = "";

  for (const p of photos) {
    const tile = document.createElement("div");
    tile.className = "tile" + (selected.has(p.name) ? " selected" : "");

    const media =
      p.type === "video"
        ? `<video src="${p.url}" muted></video><span class="badge-video">Vidéo</span>`
        : `<img src="${p.url}" loading="lazy" alt="" />`;

    const deleteBtn = isAdmin()
      ? `<button class="del" title="Supprimer" data-name="${encodeURIComponent(p.name)}">${ICON_DEL}</button>`
      : "";

    tile.innerHTML = `
      ${media}
      <span class="check">${ICON_CHECK}</span>
      <div class="overlay">
        ${deleteBtn}
        <a class="dl" href="/api/download/${encodeURIComponent(p.name)}" title="Télécharger" onclick="event.stopPropagation()">${ICON_DL}</a>
      </div>`;

    const del = tile.querySelector(".del");
    if (del) {
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deletePhoto(p.name);
      });
    }

    tile.addEventListener("click", () => {
      if (selectMode) toggleSelect(p.name, tile);
      else openLightbox(p);
    });
    gallery.appendChild(tile);
  }

  // Réapplique l'état du mode sélection après un rafraîchissement
  gallery.classList.toggle("selecting", selectMode);
  pruneSelection(photos);
}

// ---------- Sélection multiple ----------
function toggleSelect(name, tile) {
  if (selected.has(name)) {
    selected.delete(name);
    tile.classList.remove("selected");
  } else {
    selected.add(name);
    tile.classList.add("selected");
  }
  updateSelectionUI();
}

// Retire de la sélection les photos qui n'existent plus
function pruneSelection(photos) {
  const names = new Set(photos.map((p) => p.name));
  for (const n of [...selected]) if (!names.has(n)) selected.delete(n);
  updateSelectionUI();
}

function updateSelectionUI() {
  const btn = $("download-selected");
  btn.hidden = !selectMode || selected.size === 0;
  btn.textContent = `Télécharger (${selected.size})`;
}

function setSelectMode(on) {
  selectMode = on;
  if (!on) {
    selected.clear();
    document.querySelectorAll(".tile.selected").forEach((t) => t.classList.remove("selected"));
  }
  gallery.classList.toggle("selecting", selectMode);
  $("select-toggle").textContent = selectMode ? "Annuler" : "Sélectionner";
  $("select-toggle").classList.toggle("btn-secondary", !selectMode);
  $("select-toggle").classList.toggle("btn-outline", selectMode);
  updateSelectionUI();
}

$("select-toggle").addEventListener("click", () => setSelectMode(!selectMode));

$("download-selected").addEventListener("click", async () => {
  const names = [...selected];
  if (names.length === 0) return;
  try {
    const r = await fetch("/api/download-selected", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names }),
    });
    if (!r.ok) return toast("Téléchargement impossible");
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "selection_photos.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    toast(`${names.length} photo${names.length > 1 ? "s" : ""} téléchargée${names.length > 1 ? "s" : ""}`);
  } catch {
    toast("Erreur réseau");
  }
});

// ---------- Upload ----------
function uploadFiles(files) {
  if (!files || files.length === 0) return;
  const form = new FormData();
  for (const f of files) form.append("photos", f);

  const xhr = new XMLHttpRequest();
  xhr.open("POST", "/api/upload");

  progress.hidden = false;
  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) {
      progressBar.style.width = `${Math.round((e.loaded / e.total) * 100)}%`;
    }
  };

  xhr.onload = () => {
    progress.hidden = true;
    progressBar.style.width = "0%";
    if (xhr.status === 200) {
      const { count } = JSON.parse(xhr.responseText);
      toast(`${count} photo${count > 1 ? "s" : ""} ajoutée${count > 1 ? "s" : ""}`);
      loadPhotos();
    } else {
      try { toast(JSON.parse(xhr.responseText).error); }
      catch { toast("Erreur lors de l'envoi"); }
    }
  };
  xhr.onerror = () => { progress.hidden = true; toast("Erreur réseau"); };
  xhr.send(form);
}

fileInput.addEventListener("change", () => uploadFiles(fileInput.files));
$("open-upload").addEventListener("click", () => fileInput.click());
dropzone.addEventListener("click", () => fileInput.click());

["dragenter", "dragover"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add("drag"); })
);
["dragleave", "drop"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove("drag"); })
);
dropzone.addEventListener("drop", (e) => uploadFiles(e.dataTransfer.files));

// ---------- Téléchargement global ----------
$("download-all").addEventListener("click", () => {
  window.location.href = "/api/download-all";
});

// ---------- Lightbox ----------
function openLightbox(p) {
  const content = $("lightbox-content");
  content.innerHTML =
    p.type === "video"
      ? `<video src="${p.url}" controls autoplay></video>`
      : `<img src="${p.url}" alt="" />`;
  $("lightbox-download").href = `/api/download/${encodeURIComponent(p.name)}`;
  $("lightbox").hidden = false;
}
$("lightbox-close").addEventListener("click", () => ($("lightbox").hidden = true));
$("lightbox").addEventListener("click", (e) => {
  if (e.target.id === "lightbox") $("lightbox").hidden = true;
});

// ---------- QR code ----------
$("show-qr").addEventListener("click", async () => {
  const r = await fetch("/api/qrcode");
  const { url, qr } = await r.json();
  $("qr-img").src = qr;
  $("qr-link").href = url;
  $("qr-link").textContent = url;
  $("qr-modal").hidden = false;
});
$("qr-close").addEventListener("click", () => ($("qr-modal").hidden = true));
$("qr-modal").addEventListener("click", (e) => {
  if (e.target.id === "qr-modal") $("qr-modal").hidden = true;
});

// ---------- Admin : suppression ----------
async function deletePhoto(name) {
  if (!confirm("Supprimer définitivement cette photo ?")) return;
  const r = await fetch(`/api/photos/${encodeURIComponent(name)}`, {
    method: "DELETE",
    headers: { "x-admin-password": adminPassword },
  });
  if (r.ok) {
    toast("Photo supprimée");
    loadPhotos();
  } else if (r.status === 401) {
    toast("Session expirée, reconnectez-vous");
    logoutAdmin();
  } else {
    toast("Suppression impossible");
  }
}

// ---------- Admin : connexion / déconnexion ----------
function logoutAdmin() {
  adminPassword = null;
  sessionStorage.removeItem("adminPassword");
  updateAdminButton();
  loadPhotos();
}

$("admin-btn").addEventListener("click", () => {
  if (isAdmin()) {
    logoutAdmin();
    toast("Déconnecté");
  } else {
    $("admin-error").hidden = true;
    $("admin-pwd").value = "";
    $("admin-modal").hidden = false;
    $("admin-pwd").focus();
  }
});

async function doAdminLogin() {
  const password = $("admin-pwd").value;
  const r = await fetch("/api/admin/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (r.ok) {
    adminPassword = password;
    sessionStorage.setItem("adminPassword", password);
    $("admin-modal").hidden = true;
    updateAdminButton();
    toast("Connecté en admin");
    loadPhotos();
  } else {
    $("admin-error").hidden = false;
  }
}

$("admin-login").addEventListener("click", doAdminLogin);
$("admin-pwd").addEventListener("keydown", (e) => {
  if (e.key === "Enter") doAdminLogin();
});
$("admin-close").addEventListener("click", () => ($("admin-modal").hidden = true));
$("admin-modal").addEventListener("click", (e) => {
  if (e.target.id === "admin-modal") $("admin-modal").hidden = true;
});

// ---------- Toast ----------
let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3000);
}

// ---------- Init ----------
updateAdminButton();
loadEvent();
loadPhotos();
setInterval(loadPhotos, 15000); // rafraîchit pour voir les photos des autres

/* =================================================
   MONITORING BBM KRP - REALTIME ENGINE (FIXED)
   Login via Google Apps Script
================================================= */

/* ===============================
   GUARD (ANTI DOUBLE LOAD)
================================ */
if (window.__REALTIME_LOADED__) {
  console.warn("Realtime.js already loaded");
}
window.__REALTIME_LOADED__ = true;

/* ===============================
   GLOBAL CONSTANTS (single source)
================================ */
const scriptURL =
  "https://script.google.com/macros/s/AKfycbwjtytxeYgaHbdowGoX7FpgBHheFt5jM-jP5N71CUdFgK74PoY68gepkZQx2rvHnRiNUw/exec";

const LOGIN_API_URL = scriptURL;
const BIODATA_API_URL = scriptURL;

/* ===============================
   GLOBAL STATE
================================ */
var currentUserEmail = null;
var heartbeatTimer = null;
var lastChecksum = "";
var noteTargetEmail = null;
var lastNoteText = "";
var loggedUser = localStorage.getItem("loggedUser") || null;
var editRowIndex = null;
var unupdatedDataList = [];
var databaseBiodata = [];

var submitPhotoKMBase64 = "";
var submitPhotoKMLink = "";
var submitPhotoBuktiBase64 = "";
var submitPhotoBuktiLink = "";
var updatedPhotoKMBase64 = "";
var updatedPhotoKMLink = "";
var updatedPhotoBase64 = "";
var updatedPhotoLink = "";

/* =================================================
   RESET UI BLOCKER
================================================= */
function resetUIBlocker() {
  const loader = document.getElementById("loader");
  if (loader) { loader.style.display = "none"; loader.style.pointerEvents = "none"; }

  const logoutLoader = document.getElementById("logoutLoader");
  if (logoutLoader) {
    logoutLoader.style.display = "none";
    logoutLoader.style.pointerEvents = "none";
  }

  document.body.style.pointerEvents = "auto";
  document.body.style.overflow = "auto";

  [".sidebar", "#sidebar", ".main", ".frame-left", ".center-column"].forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) {
      el.style.opacity = "1";
      el.style.pointerEvents = "auto";
      el.style.filter = "none";
    }
  });
}

/* =================================================
   HEARTBEAT (ONLINE STATUS)
================================================= */
function startHeartbeat(email) {
  console.log("❤️ START HEARTBEAT:", email);
  if (window.heartbeatTimer) clearInterval(window.heartbeatTimer);
  window.heartbeatTimer = setInterval(() => {
    fetch(`${scriptURL}?action=heartbeat&email=${encodeURIComponent(email)}`)
      .then((r) => r.json())
      .then((d) => console.log("❤️ HEARTBEAT:", d))
      .catch((e) => console.error("Heartbeat error:", e));
  }, 30000);
}

/* =================================================
   REALTIME ONLINE USERS
================================================= */
async function fetchOnlineUsers() {
  try {
    const res = await fetch(`${scriptURL}?action=getonlineusers`);
    const data = await res.json();
    console.log("ONLINE USERS RAW:", data);

    if (!data || !Array.isArray(data.users)) {
      console.warn("Format data online users salah / kosong:", data);
      return;
    }
    if (data.checksum && data.checksum === lastChecksum) return;
    lastChecksum = data.checksum || "";

    renderOnlineUsers(data.users);
  } catch (e) {
    console.error("Fetch online users error FULL:", e);
  }
}

function renderOnlineUsers(users = []) {
  const container = document.getElementById("onlineUsers");
  if (!container) return;

  if (users.length === 0) {
    container.innerHTML = `<div class="user empty">Tidak ada user online</div>`;
    return;
  }

  container.innerHTML = users.map((u) => {
    const noteRaw = u.note || u.pesan || u.message || u.status || "";
    const note = noteRaw.trim();
    const hasNote = note !== "";
    const isOwner = u.email === loggedUser;
    const safeNote = encodeURIComponent(note);
    const safeName = (u.nama || "-").replace(/'/g, "\\'");
    const safeEmail = (u.email || "").replace(/'/g, "\\'");

    return `
      <div class="user-online"
        ${isOwner ? `onclick="openNote('${safeEmail}','${safeName}','${safeEmail}',decodeURIComponent('${safeNote}'))"` : ""}
        style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px;cursor:${isOwner ? "pointer" : "default"};opacity:${isOwner ? "1" : "0.9"};">
        <img src="${u.foto || 'default.png'}"
             onerror="this.src='default.png'"
             style="width:44px;height:44px;border-radius:50%;object-fit:cover;flex-shrink:0;">
        <div style="line-height:1.3;max-width:200px;">
          <div style="font-size:13px;font-weight:600;color:#fff;">${u.nama || "-"}</div>
          ${hasNote
            ? `<div style="font-size:12.5px;line-height:1.4;background:#f1f1f1;padding:8px 10px;border-radius:10px;margin-top:6px;color:#333;word-break:break-word;">💬 ${note}</div>`
            : `<div style="font-size:11px;color:#4caf50;margin-top:4px;">🟢 online</div>`}
        </div>
      </div>
    `;
  }).join("");
}

/* =================================================
   NOTES
================================================= */
function openNote(email, name, owner, note = "") {
  const box = document.getElementById("noteBox");
  const title = document.getElementById("noteTargetName");
  const btnDelete = document.getElementById("btnDeleteNote");

  noteTargetEmail = email;
  lastNoteText = note || "";

  if (title) title.innerText = "💬 Kirim pesan ke " + name;
  const input = document.getElementById("noteInput");
  if (input) input.value = lastNoteText;

  if (box) box.style.display = "block";

  const isOwner = owner === loggedUser && lastNoteText.trim() !== "";
  if (btnDelete) btnDelete.style.display = isOwner ? "inline-block" : "none";
}

function sendNote() {
  const input = document.getElementById("noteInput");
  if (!input) return;
  const text = input.value.trim();
  if (!text || !noteTargetEmail) return;

  fetch(scriptURL, {
    method: "POST",
    body: new URLSearchParams({
      action: "setnote",
      email: noteTargetEmail,
      note: text,
      sender: loggedUser
    })
  })
    .then((res) => res.json())
    .then((r) => {
      if (!r.success) { alert(r.message || "Gagal mengirim pesan"); return; }
      cancelNote();
    })
    .catch((e) => alert("Error: " + e.message));
}

function cancelNote() {
  const input = document.getElementById("noteInput");
  const box = document.getElementById("noteBox");
  if (input) input.value = "";
  if (box) box.style.display = "none";
  noteTargetEmail = null;
}

function deleteNote() {
  if (!noteTargetEmail) return;
  if (!confirm("Yakin hapus pesan ini?")) return;

  fetch(scriptURL, {
    method: "POST",
    body: new URLSearchParams({
      action: "clearnote",
      email: noteTargetEmail,
      sender: loggedUser
    })
  })
    .then((res) => res.json())
    .then((r) => {
      if (!r.success) { alert(r.message); return; }
      cancelNote();
    })
    .catch((e) => alert("Error: " + e.message));
}

/* =================================================
   SHOW DASHBOARD
================================================= */
function showDashboard(user) {
  const loginPage = document.getElementById("loginPage");
  if (loginPage) loginPage.classList.add("hidden");

  const email = user.email || "";
  const nama = user.nama || user.name || email.split("@")[0];

  currentUserEmail = email;
  loggedUser = email;

  localStorage.setItem("loggedUser", email);
  localStorage.setItem("reservationName", nama);
  localStorage.setItem("currentEditor", nama);
  localStorage.setItem("createReservation", nama);
  localStorage.setItem("userPhoto", user.foto || "");
  localStorage.setItem("userRole", user.role || "user");

  const reservationInput = document.getElementById("createReservation");
  if (reservationInput) reservationInput.value = nama;

  const userLabel = document.getElementById("loggedInUser");
  if (userLabel) userLabel.textContent = nama;

  const userImg =
    document.getElementById("userPhoto") ||
    document.querySelector(".user-info img");
  if (userImg) {
    userImg.src = user.foto || "https://cdn-icons-png.flaticon.com/512/149/149071.png";
  }

  resetUIBlocker();
  startHeartbeat(email);
  fetchOnlineUsers();

  console.log("Login berhasil:", nama);
}

/* =================================================
   PROSES LOGIN (FIXED - HANDLE 404)
================================================= */
async function prosesLogin(event) {
  if (event && event.preventDefault) event.preventDefault();

  const emailInput = document.getElementById("loginEmail");
  const passwordInput = document.getElementById("loginPassword");
  const errorBox = document.getElementById("loginError");
  const loginBtn = document.getElementById("loginBtn");
  const loginBtnText = document.getElementById("loginBtnText");

  const email = emailInput ? emailInput.value.trim() : "";
  const password = passwordInput ? passwordInput.value.trim() : "";

  if (errorBox) errorBox.textContent = "";

  if (!email || !password) {
    if (errorBox) errorBox.textContent = "Email dan password wajib diisi.";
    return;
  }

  if (loginBtn) loginBtn.disabled = true;
  if (loginBtnText) loginBtnText.textContent = "MEMERIKSA LOGIN...";

  try {
    const response = await fetch(LOGIN_API_URL, {
      method: "POST",
      body: new URLSearchParams({
        action: "login",
        email: email,
        password: password
      })
    });

    if (response.status === 404) {
      throw new Error("URL Google Apps Script tidak ditemukan (404). Periksa ulang URL deployment.");
    }
    if (!response.ok) {
      throw new Error("Server error: HTTP " + response.status);
    }

    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      console.error("Respon bukan JSON:", text.substring(0, 300));
      throw new Error("Respon server tidak valid. Cek Apps Script.");
    }

    console.log("LOGIN RESPONSE:", result);

    if (!result.success || !result.user) {
      throw new Error(result.message || "Email atau password salah.");
    }

    showDashboard(result.user);
    if (passwordInput) passwordInput.value = "";

  } catch (error) {
    console.error("Login error:", error);
    if (errorBox) errorBox.textContent = error.message || "Login gagal.";
  } finally {
    if (loginBtn) loginBtn.disabled = false;
    if (loginBtnText) loginBtnText.textContent = "LOGIN DASHBOARD";
  }
}



/* =================================================
   1. CEK STATUS SAAT HALAMAN DIMUAT
================================================= */

document.addEventListener("DOMContentLoaded", () => {

  const wrapper = document.getElementById("dashboardWrapper");
  const loginPage = document.getElementById("loginPage");

  const isLoggedIn =
    localStorage.getItem("loggedUser") ||
    localStorage.getItem("reservationName");

  if (isLoggedIn) {

    if (loginPage) loginPage.classList.add("hidden");

    if (wrapper) {
      wrapper.classList.remove("closed");
    }

  } else {

    if (loginPage) loginPage.classList.remove("hidden");

    if (wrapper) {
      wrapper.classList.add("closed");
    }

  }

});


/* =================================================
   2. PROSES LOGIN - BUKA BUKU 3 DETIK
================================================= */

const loginForm = document.getElementById("loginForm");

if (loginForm) {

  loginForm.addEventListener("submit", function(e) {

    e.preventDefault();

    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {

      document.getElementById("loginError").innerText =
        "Email dan Password wajib diisi!";

      return;
    }

    const loginBtn = document.getElementById("loginBtn");
    const loginBtnText = document.getElementById("loginBtnText");

    if (loginBtn) loginBtn.disabled = true;

    if (loginBtnText) {
      loginBtnText.innerText = "MEMPROSES...";
    }

    setTimeout(() => {

      const loginPage = document.getElementById("loginPage");
      const wrapper = document.getElementById("dashboardWrapper");

      if (loginPage) loginPage.classList.add("hidden");

      if (wrapper) {

        // Tutup terlebih dahulu
        wrapper.classList.add("closed");

        // Paksa browser membaca posisi awal
        void wrapper.offsetWidth;

        // Buka buku setelah frame siap
        setTimeout(() => {

          wrapper.classList.remove("closed");

        }, 100);

      }

      if (loginBtn) loginBtn.disabled = false;

      if (loginBtnText) {
        loginBtnText.innerText = "LOGIN DASHBOARD";
      }

    }, 500);

  });

}


/* =====================================================
   HITUNG SKALA PENUTUP BUKU OTOMATIS
===================================================== */

function prepareBookClosing() {

  const wrapper = document.getElementById("dashboardWrapper");
  const left = wrapper?.querySelector(".frame-left");
  const right = wrapper?.querySelector(".frame-right");

  if (!wrapper || !left || !right) return;

  const halfWidth = wrapper.clientWidth / 2;

  const leftWidth = left.offsetWidth;
  const rightWidth = right.offsetWidth;

  if (!leftWidth || !rightWidth) return;

  const leftScale = halfWidth / leftWidth;
  const rightScale = halfWidth / rightWidth;

  wrapper.style.setProperty(
    "--close-left-scale",
    leftScale
  );

  wrapper.style.setProperty(
    "--close-right-scale",
    rightScale
  );
}

// Hitung saat halaman dimuat
window.addEventListener("load", prepareBookClosing);

// Hitung ulang saat ukuran layar berubah
window.addEventListener("resize", prepareBookClosing);


/* =================================================
   3. PROSES LOGOUT
   LOADING 3 DETIK + MENUTUP BUKU 3 DETIK
================================================= */

let isLoggingOut = false;

function logout() {

  if (isLoggingOut) return;

  if (!confirm("Apakah Anda yakin ingin keluar?")) return;

  isLoggingOut = true;

  // BUAT CSS LOADING
  if (!document.getElementById("logoutLoadingStyle")) {

    const style = document.createElement("style");

    style.id = "logoutLoadingStyle";

    style.textContent = `

      #logoutLoading {
        position: fixed;
        inset: 0;
        z-index: 999999;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(3,12,25,0.90);
        backdrop-filter: blur(9px);
      }

      .logout-loading-box {
        width: 280px;
        padding: 30px 25px;
        text-align: center;
        color: #eaf6ff;
        background: linear-gradient(
          145deg,
          #263e55,
          #10243a,
          #071525
        );
        border: 1px solid rgba(160,220,255,0.8);
        border-radius: 18px;
        box-shadow:
          inset 0 0 20px rgba(100,190,255,0.12),
          0 0 25px rgba(60,180,255,0.35),
          0 15px 35px rgba(0,0,0,0.6);
      }

      .logout-spinner {
        width: 48px;
        height: 48px;
        margin: 0 auto 18px;
        border: 4px solid rgba(255,255,255,0.15);
        border-top: 4px solid #38c5ff;
        border-right: 4px solid #38c5ff;
        border-radius: 50%;
        animation: logoutSpin 0.8s linear infinite;
      }

      @keyframes logoutSpin {
        to { transform: rotate(360deg); }
      }

      .logout-loading-title {
        font-size: 17px;
        font-weight: 900;
        letter-spacing: 2px;
        color: #8edcff;
      }

      .logout-loading-text {
        margin-top: 10px;
        font-size: 12px;
        color: #c5d9eb;
      }

      .logout-loading-progress {
        height: 7px;
        margin-top: 22px;
        overflow: hidden;
        background: #07111e;
        border-radius: 20px;
      }

      .logout-progress-bar {
        width: 0%;
        height: 100%;
        background: linear-gradient(
          90deg,
          #078bff,
          #4eeaff
        );
        animation: logoutProgress 3s linear forwards;
      }

      @keyframes logoutProgress {
        to { width: 100%; }
      }

      .logout-countdown {
        margin-top: 12px;
        font-size: 10px;
        color: #8daac3;
        letter-spacing: 1px;
      }

    `;

    document.head.appendChild(style);
  }


  // TAMPILKAN LOADING
  const loading = document.createElement("div");

  loading.id = "logoutLoading";

  loading.innerHTML = `

    <div class="logout-loading-box">

      <div class="logout-spinner"></div>

      <div class="logout-loading-title">
        LOGGING OUT
      </div>

      <div class="logout-loading-text">
        Sedang keluar dari aplikasi...
      </div>

      <div class="logout-loading-progress">
        <div class="logout-progress-bar"></div>
      </div>

      <div class="logout-countdown">
        Mohon tunggu 3 detik
      </div>

    </div>

  `;

  document.body.appendChild(loading);


  // HENTIKAN HEARTBEAT
  if (window.heartbeatTimer) {

    clearInterval(window.heartbeatTimer);

    window.heartbeatTimer = null;

  }


  // TUNGGU LOADING 3 DETIK
  setTimeout(() => {

    loading.remove();

    const dashboardWrapper =
      document.getElementById("dashboardWrapper");


    // MULAI ANIMASI MENUTUP BUKU
    if (dashboardWrapper) {

      dashboardWrapper.classList.add("closed");

    }


    // TUNGGU ANIMASI 3 DETIK SELESAI
    setTimeout(() => {


      // HAPUS SESSION
      localStorage.removeItem("loggedUser");
      localStorage.removeItem("reservationName");
      localStorage.removeItem("currentEditor");
      localStorage.removeItem("createReservation");
      localStorage.removeItem("userPhoto");
      localStorage.removeItem("userRole");

      currentUserEmail = null;
      loggedUser = null;


      // TAMPILKAN LOGIN
      const loginPage =
        document.getElementById("loginPage");

      if (loginPage) {
        loginPage.classList.remove("hidden");
      }


      // RESET FORM LOGIN
      const emailEl =
        document.getElementById("loginEmail");

      const passEl =
        document.getElementById("loginPassword");

      const errorEl =
        document.getElementById("loginError");

      const loginBtn =
        document.getElementById("loginBtn");

      const loginBtnText =
        document.getElementById("loginBtnText");


      if (emailEl) emailEl.value = "";

      if (passEl) passEl.value = "";

      if (errorEl) errorEl.textContent = "";

      if (loginBtn) loginBtn.disabled = false;

      if (loginBtnText) {
        loginBtnText.innerText = "LOGIN DASHBOARD";
      }


      isLoggingOut = false;

      console.log("Pengguna telah logout.");

    }, 3000);

  }, 3000);

}

/* =================================================
   COMPAT: ALIAS LAMA
================================================= */

function showAppForUserFromSheet(user) {
  showDashboard(user);
}


/* =================================================
   TOGGLE & NAV
================================================= */

function toggleMessagePanel() {

  const panel = document.getElementById("messagePanel");

  if (panel) {
    panel.classList.toggle("hidden");
  }

}


function toggleSidebar() {

  const sidebar =
    document.querySelector(".sidebar") ||
    document.getElementById("sidebar");

  const icon = document.getElementById("toggleIcon");

  if (!sidebar) return;

  sidebar.classList.toggle("collapsed");

  if (icon) {

    icon.style.transform =
      sidebar.classList.contains("collapsed")
        ? "rotate(180deg)"
        : "rotate(0deg)";

  }

}


function showSection(sectionId) {

  const target = document.getElementById(sectionId);

  if (target) {

    target.style.display = "block";

    target.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    return;
  }

  console.warn("Section belum tersedia:", sectionId);

}


/* =================================================
   NOTIF: DATA BELUM UPDATE
================================================= */

function checkUnupdatedData() {

  fetch(scriptURL + "?action=getAllData")

    .then((res) => res.json())

    .then((data) => {

      unupdatedDataList = [];

      if (!Array.isArray(data)) return;

      data.forEach((row) => {

        const jamUpdate = row["Jam update data"];
        const driver = row["Driver"];
        const kendaraan = row["KRP-Nopol"];
        const tanggal = row["Date"];

        if (!jamUpdate || String(jamUpdate).trim() === "") {

          unupdatedDataList.push({

            driver: driver || "Tidak diketahui",
            kendaraan: kendaraan || "-",
            tanggal: tanggal || "-"

          });

        }

      });

      updateNotifUI();

    })

    .catch((err) => {
      console.error("Gagal memuat data:", err);
    });

}

function updateNotifUI() {
  const badge = document.getElementById("notifBadge");
  const messageList = document.getElementById("messageList");
  if (!badge || !messageList) return;

  if (unupdatedDataList.length > 0) {
    badge.style.display = "inline-block";
    badge.textContent = unupdatedDataList.length;
    messageList.innerHTML = unupdatedDataList
      .map((item) => `<li style="margin-bottom:5px;">🚨 <b>${item.driver}</b> (${item.kendaraan}) - ${formatDateTime(item.tanggal)}</li>`)
      .join("");
  } else {
    badge.style.display = "none";
    messageList.innerHTML = "<li>✅ Semua data sudah diperbarui.</li>";
  }
}

/* =================================================
   FORMAT UTILITIES
================================================= */
function formatDateForInput(dt) {
  if (!dt) return "";
  let d = new Date(dt);
  if (isNaN(d)) return "";
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function formatTime(dt) {
  if (!dt) return "";
  let d = new Date(dt);
  if (isNaN(d)) return "";
  return d.toLocaleTimeString("id-ID", { hour12: false });
}

function formatDateTime(dt) {
  if (!dt) return "";
  let d = new Date(dt);
  if (isNaN(d)) return dt;
  const tgl = d.getDate().toString().padStart(2, "0");
  const bln = (d.getMonth() + 1).toString().padStart(2, "0");
  const thn = d.getFullYear();
  const jam = d.getHours().toString().padStart(2, "0");
  const menit = d.getMinutes().toString().padStart(2, "0");
  return `${tgl}-${bln}-${thn} ${jam}:${menit}`;
}

/* =================================================
   HITUNG BBM
================================================= */
function hitungBBM() {
  const kmAwalEl = document.getElementById("kmAwal");
  const kmAkhirEl = document.getElementById("kmAkhir");
  const qtyEl = document.querySelector('input[name="QTY (L)"]');
  if (!kmAwalEl || !kmAkhirEl || !qtyEl) return;

  const kmAwal = parseFloat(kmAwalEl.value) || 0;
  const kmAkhir = parseFloat(kmAkhirEl.value) || 0;
  const qty = parseFloat(qtyEl.value) || 0;

  const real = Math.max(0, kmAkhir - kmAwal);
  const realEl = document.getElementById("realPerjalanan");
  if (realEl) realEl.value = real.toFixed(2);

  const rasioBBM = real / 8;
  const rasioEl = document.getElementById("rasioBBM");
  if (rasioEl) rasioEl.value = rasioBBM.toFixed(2);

  const rasioTerinput = qty > 0 ? real / qty : 0;
  const rtiEl = document.querySelector('input[name="Rasio BBM terinput"]');
  if (rtiEl) rtiEl.value = Math.round(rasioTerinput);

  const rasioDisplay = document.getElementById("rasioDisplay");
  if (rasioDisplay) {
    rasioDisplay.textContent = (qty > 0 && real > 0)
      ? `1:${rasioTerinput.toFixed(1)}`
      : "1:0";
  }

  updateRasioPembagi(real);
}

function updateRasioPembagi(real) {
  [7, 8, 9, 10, 11, 12, 13].forEach((val) => {
    const cell = document.getElementById(`rasioCalc_${val}`);
    if (cell) cell.textContent = (real / val).toFixed(1);
  });
}

/* =================================================
   IMAGE COMPRESSION
================================================= */
async function compressImage(file, maxWidth = 1280, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round(height * (maxWidth / width));
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* =================================================
   BIODATA
================================================= */
function normalisasiBiodata(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function tampilkanFotoBiodata(id, url) {
  const img = document.getElementById(id);
  if (!img) return;
  const placeholder = img.parentElement?.querySelector(".photo-placeholder");
  img.style.display = "none";
  if (placeholder) placeholder.style.display = "flex";
  img.onload = function () {
    img.style.display = "block";
    if (placeholder) placeholder.style.display = "none";
  };
  img.onerror = function () {
    img.style.display = "none";
    if (placeholder) placeholder.style.display = "flex";
  };
  if (url) img.src = url;
  else img.removeAttribute("src");
}

function tampilkanDriver(data) {
  tampilkanFotoBiodata("driverPhoto", data.photoDriver);
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set("driverName", data.namaDriver || "-");
  set("driverBadge", data.departement || "-");
  set("driverFunction", data.lokasi || "-");
  set("driverStatus", data.scedul || "-");
}

function tampilkanKendaraan(data) {
  tampilkanFotoBiodata("vehiclePhoto", data.photoKendaraan);
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set("vehicleNumber", data.fleetCode || "-");
  set("vehiclePlate", data.jenisKendaraan || "-");
  set("vehicleType", data.kapasitasTanki || "-");
}

function resetDriverBiodata() {
  tampilkanDriver({ namaDriver: "-", photoDriver: "", departement: "-", lokasi: "-", scedul: "-" });
}

function resetKendaraanBiodata() {
  tampilkanKendaraan({ fleetCode: "-", photoKendaraan: "", jenisKendaraan: "-", kapasitasTanki: "-" });
}

function cariDriverBiodata(nama) {
  const hasil = databaseBiodata.find((item) =>
    normalisasiBiodata(item.namaDriver) === normalisasiBiodata(nama)
  );
  hasil ? tampilkanDriver(hasil) : resetDriverBiodata();
}

function cariKendaraanBiodata(nopol) {
  const pilihan = normalisasiBiodata(nopol);
  const hasil = databaseBiodata.find((item) => {
    const fleet = normalisasiBiodata(item.fleetCode);
    return fleet && (pilihan === fleet || pilihan.startsWith(fleet + " "));
  });
  hasil ? tampilkanKendaraan(hasil) : resetKendaraanBiodata();
}

function sinkronisasiBiodataForm() {
  const driverSelect = document.querySelector('#myForm select[name="Driver"]');
  const nopolSelect = document.querySelector('#myForm select[name="KRP-Nopol"]');
  if (driverSelect) cariDriverBiodata(driverSelect.value);
  if (nopolSelect) cariKendaraanBiodata(nopolSelect.value);
}

function refreshBiodataSetelahEdit() {
  if (!databaseBiodata || databaseBiodata.length === 0) return;
  sinkronisasiBiodataForm();
}

async function muatBiodataBBM() {
  try {
    const response = await fetch(BIODATA_API_URL + "?action=readBiodata", { cache: "no-store" });
    if (!response.ok) throw new Error("Gagal mengambil Biodata");
    const result = await response.json();
    if (!result.success) throw new Error(result.message || "Biodata gagal dibaca");

    databaseBiodata = result.data || [];
    console.log("Biodata berhasil dimuat:", databaseBiodata.length);

    const driverSelect = document.querySelector('#myForm select[name="Driver"]');
    const nopolSelect = document.querySelector('#myForm select[name="KRP-Nopol"]');
    if (driverSelect) driverSelect.addEventListener("change", sinkronisasiBiodataForm);
    if (nopolSelect) nopolSelect.addEventListener("change", sinkronisasiBiodataForm);

    sinkronisasiBiodataForm();
  } catch (error) {
    console.error("Gagal memuat Biodata:", error);
  }
}

/* =================================================
   EDIT RESERVATION HELPERS
================================================= */
function onEditReservation(recordId) {
  const currentEditor =
    localStorage.getItem("currentEditor") ||
    (currentUserEmail ? currentUserEmail.split("@")[0] : "Unknown");
  const cr = document.getElementById("createReservation");
  if (cr) {
    cr.value = currentEditor;
    cr.setAttribute("data-locked", "true");
  }
  console.log(`✏️ Data ID ${recordId} diedit oleh: ${currentEditor}`);
}

function updateReservation(recordId, data) {
  console.log(`Data ${recordId} diperbarui oleh ${data.editedBy}`);
}

/* =================================================
   INIT (SEMUA DIPANGGIL SETELAH DOM READY)
================================================= */
document.addEventListener("DOMContentLoaded", () => {
  /* ---------- AUTO LOGIN / RESTORE SESSION ---------- */
  const savedEmail = localStorage.getItem("loggedUser");
  const savedName = localStorage.getItem("reservationName");

  if (savedEmail) {
    showDashboard({
      email: savedEmail,
      nama: savedName || savedEmail.split("@")[0],
      foto: localStorage.getItem("userPhoto") || "",
      role: localStorage.getItem("userRole") || "user"
    });
  } else {
    const loginPage = document.getElementById("loginPage");
    if (loginPage) loginPage.classList.remove("hidden");
  }

  /* ---------- LOGIN FORM (HANYA SATU LISTENER) ---------- */
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", prosesLogin);
  }

  /* ---------- TOGGLE PASSWORD ---------- */
  const togglePassword = document.getElementById("togglePassword");
  if (togglePassword) {
    togglePassword.addEventListener("click", () => {
      const password = document.getElementById("loginPassword");
      if (password) {
        password.type = password.type === "password" ? "text" : "password";
      }
    });
  }

  /* ---------- HITUNG BBM LISTENER ---------- */
  const kmAwal = document.getElementById("kmAwal");
  const kmAkhir = document.getElementById("kmAkhir");
  const qtyL = document.querySelector('input[name="QTY (L)"]');
  if (kmAwal) kmAwal.addEventListener("input", hitungBBM);
  if (kmAkhir) kmAkhir.addEventListener("input", hitungBBM);
  if (qtyL) qtyL.addEventListener("input", hitungBBM);

  /* ---------- WHATSAPP LINK REWRITE ---------- */
  document.querySelectorAll(".header-whatsapp a").forEach((link) => {
    const number = link.href.replace("https://wa.me/", "");
    link.href = `whatsapp://send?phone=${number}`;
    link.target = "_blank";
  });

  /* ---------- PHOTO KM & BUKTI ---------- */
  const inputKM = document.getElementById("updatePhotoKM");
  const inputBukti = document.getElementById("updatePhotoBukti");
  const linkKM = document.getElementById("linkPhotoKM");
  const linkBukti = document.getElementById("linkPhotoBukti");
  const previewKM = document.getElementById("previewKM");
  const previewBukti = document.getElementById("previewBukti");
  const containerKM = document.getElementById("previewKMContainer");
  const containerBukti = document.getElementById("previewBuktiContainer");

  let activeTarget = null;

  document.querySelector(".foto-km")?.addEventListener("click", () => { activeTarget = "km"; });
  document.querySelector(".foto-bukti")?.addEventListener("click", () => { activeTarget = "bukti"; });

  function tampilkanFoto(base64, target) {
    if (target === "km" && previewKM && containerKM) {
      previewKM.src = base64;
      containerKM.style.display = "block";
    }
    if (target === "bukti" && previewBukti && containerBukti) {
      previewBukti.src = base64;
      containerBukti.style.display = "block";
    }
  }

  function simpanFotoKM(base64) {
    submitPhotoKMBase64 = base64;
    submitPhotoKMLink = "";
    updatedPhotoKMBase64 = base64;
    updatedPhotoKMLink = "";
    tampilkanFoto(base64, "km");
  }

  function simpanFotoBukti(base64) {
    submitPhotoBuktiBase64 = base64;
    submitPhotoBuktiLink = "";
    updatedPhotoBase64 = base64;
    updatedPhotoLink = "";
    tampilkanFoto(base64, "bukti");
  }

  function bacaFoto(file, target) {
    if (!file || !file.type.startsWith("image/")) {
      alert("File harus berupa gambar!");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      target === "km" ? simpanFotoKM(e.target.result) : simpanFotoBukti(e.target.result);
    };
    reader.onerror = () => alert("Gagal membaca foto.");
    reader.readAsDataURL(file);
  }

  inputKM?.addEventListener("change", function () {
    if (this.files.length > 0) { activeTarget = "km"; bacaFoto(this.files[0], "km"); }
  });
  inputBukti?.addEventListener("change", function () {
    if (this.files.length > 0) { activeTarget = "bukti"; bacaFoto(this.files[0], "bukti"); }
  });

  linkKM?.addEventListener("input", function () {
    const url = this.value.trim();
    submitPhotoKMLink = url; submitPhotoKMBase64 = "";
    updatedPhotoKMLink = url; updatedPhotoKMBase64 = "";
    if (url) { previewKM.src = url; containerKM.style.display = "block"; }
    else { previewKM.removeAttribute("src"); containerKM.style.display = "none"; }
  });

  linkBukti?.addEventListener("input", function () {
    const url = this.value.trim();
    submitPhotoBuktiLink = url; submitPhotoBuktiBase64 = "";
    updatedPhotoLink = url; updatedPhotoBase64 = "";
    if (url) { previewBukti.src = url; containerBukti.style.display = "block"; }
    else { previewBukti.removeAttribute("src"); containerBukti.style.display = "none"; }
  });

  document.addEventListener("paste", function (event) {
    const items = event.clipboardData?.items;
    if (!items) return;
    const area = event.target.closest?.(".foto-km, .foto-bukti");
    if (area?.classList.contains("foto-km")) activeTarget = "km";
    if (area?.classList.contains("foto-bukti")) activeTarget = "bukti";
    if (!activeTarget) return;
    for (const item of items) {
      if (!item.type.startsWith("image/")) continue;
      const file = item.getAsFile();
      if (!file) continue;
      event.preventDefault();
      bacaFoto(file, activeTarget);
      break;
    }
  });

  /* ---------- SUBMIT FORM ---------- */
  const myForm = document.getElementById("myForm");
  if (myForm) {
    myForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById("submitBtn");
      const loading = document.getElementById("loading");

      if (submitBtn) { submitBtn.disabled = true; submitBtn.style.opacity = "0.6"; }
      if (loading) loading.style.display = "flex";
      await new Promise((r) => requestAnimationFrame(r));

      try {
        const hasPhotoKM = submitPhotoKMBase64 || submitPhotoKMLink ||
          (previewKM && previewKM.src);
        if (!hasPhotoKM) throw new Error("📷 Foto KM wajib diupload.");

        const krpNopol = document.querySelector('[name="KRP-Nopol"]')?.value.trim();
        const kmAwalVal = document.querySelector('[name="KM awal"]')?.value.trim();
        if (!krpNopol || !kmAwalVal) throw new Error("⚠️ KRP-Nopol dan KM Awal wajib diisi.");

        const formData = new FormData(e.target);
        formData.set("action", "submit");

        const now = new Date();
        formData.set("Date", formData.get("Date") || now.toISOString().split("T")[0]);
        formData.set("Jam submit", now.toLocaleString("id-ID", { hour12: false }));
        formData.set("Jam update", "");

        if (submitPhotoKMLink) formData.set("Foto KM", submitPhotoKMLink);
        else if (submitPhotoKMBase64) formData.set("Foto KM", submitPhotoKMBase64);
        else if (previewKM?.src) formData.set("Foto KM", previewKM.src);

        if (submitPhotoBuktiLink) formData.set("Foto Bukti", submitPhotoBuktiLink);
        else if (submitPhotoBuktiBase64) formData.set("Foto Bukti", submitPhotoBuktiBase64);

        const response = await fetch(scriptURL, { method: "POST", body: formData });
        const msg = await response.text();
        const statusEl = document.getElementById("status");
        if (statusEl) statusEl.innerHTML = msg;

        const savedName = localStorage.getItem("reservationName") || "";
        e.target.reset();
        const cr = document.getElementById("createReservation");
        if (cr) cr.value = savedName;

        editRowIndex = null;
        submitPhotoKMBase64 = ""; submitPhotoKMLink = "";
        submitPhotoBuktiBase64 = ""; submitPhotoBuktiLink = "";
        updatedPhotoKMBase64 = ""; updatedPhotoKMLink = "";
        updatedPhotoBase64 = ""; updatedPhotoLink = "";

        if (previewKM) previewKM.src = "";
        if (previewBukti) previewBukti.src = "";
        if (containerKM) containerKM.style.display = "none";
        if (containerBukti) containerBukti.style.display = "none";

      } catch (err) {
        alert(err.message);
      } finally {
        if (loading) loading.style.display = "none";
        if (submitBtn) { submitBtn.disabled = false; submitBtn.style.opacity = "1"; }
      }
    });
  }

  /* ---------- EDIT BUTTON ---------- */
  const editBtn = document.getElementById("editBtn");
  if (editBtn) {
    editBtn.addEventListener("click", () => {
      const nopol = document.querySelector('select[name="KRP-Nopol"]')?.value;
      if (!nopol) { alert("Pilih KRP-Nopol dulu!"); return; }

      const loading = document.getElementById("loading");
      if (loading) loading.style.display = "flex";

      fetch(`${scriptURL}?KRP-Nopol=${encodeURIComponent(nopol)}`)
        .then((res) => res.json())
        .then((res) => {
          if (!res.success) { alert("❌ " + res.message); return; }

          const data = res.data;
          editRowIndex = data.rowIndex;

          const form = document.getElementById("myForm")?.elements;
          if (!form) return;

          const currentEditor = localStorage.getItem("currentEditor") || "Unknown";
          for (const key in data) {
            if (form[key]) {
              if (key === "CreateReservation" || key === "createReservation") continue;
              form[key].value = key === "Date" ? formatDateForInput(data[key]) : data[key];
            }
          }
          if (form["CreateReservation"]) form["CreateReservation"].value = currentEditor;
          if (form["createReservation"]) form["createReservation"].value = currentEditor;

         setTimeout(() => {
  if (typeof sinkronisasiBiodataForm === "function") {
    sinkronisasiBiodataForm();
  }

  if (typeof hitungBBM === "function") {
    hitungBBM();
  }

  // Muat analisa riwayat kendaraan yang sedang diedit
  if (typeof muatAnalisaBBMKendaraan === "function") {
    muatAnalisaBBMKendaraan(nopol);
  }

}, 300);

          alert(`✅ Data KRP ${nopol} dimuat (baris ${editRowIndex})`);
        })
        .catch((err) => alert("❌ Gagal ambil data: " + err.message))
        .finally(() => { if (loading) loading.style.display = "none"; });
    });
  }

  
// ==========================================
// MUAT RIWAYAT ANALISA BBM PER KENDARAAN
// ==========================================
function muatAnalisaBBMKendaraan(nopol) {

  if (!nopol) return;

  const drawer = document.getElementById("bbmAnalysisDrawer");

  if (drawer) {
    drawer.classList.add("active");
  }

  fetch(
    `${scriptURL}?action=getvehiclehistory&KRP-Nopol=${encodeURIComponent(nopol)}`
  )
    .then(res => res.json())
    .then(res => {

      if (!res.success) {
        console.error("Gagal mengambil riwayat:", res.message);
        return;
      }

      console.log("Riwayat BBM kendaraan:", res);

      // Data ini akan digunakan untuk:
      // 1. Daftar riwayat pengisian
      // 2. KPI kendaraan
      // 3. Grafik analisa BBM

      if (typeof renderAnalisaBBMKendaraan === "function") {
        renderAnalisaBBMKendaraan(res.data, res);
      }

    })
    .catch(err => {
      console.error("Gagal memuat analisa BBM:", err);
    });
}

  
  /* ---------- UPDATE BUTTON ---------- */
  const updateBtn = document.getElementById("updateBtn");
  if (updateBtn) {
    updateBtn.addEventListener("click", () => {
      if (!editRowIndex) { alert("Silakan tekan tombol Edit dulu!"); return; }

      const form = document.getElementById("myForm");
      if (!form) return;
      const formData = new FormData(form);

      formData.set("action", "update");
      formData.set("rowIndex", editRowIndex);
      formData.set("Jam update", new Date().toLocaleString("id-ID", { hour12: false }));

      if (updatedPhotoKMLink) formData.set("Foto KM", updatedPhotoKMLink);
      else if (updatedPhotoKMBase64) formData.set("Foto KM", updatedPhotoKMBase64);

      if (updatedPhotoLink) formData.set("Foto Bukti", updatedPhotoLink);
      else if (updatedPhotoBase64) formData.set("Foto Bukti", updatedPhotoBase64);

      const savedName = localStorage.getItem("reservationName") || "Unknown";
      formData.set("CreateReservation", savedName);

      const loading = document.getElementById("loading");
      if (loading) loading.style.display = "flex";

      fetch(scriptURL, { method: "POST", body: formData })
        .then((res) => res.text())
        .then((msg) => {
          const statusEl = document.getElementById("status");
          if (statusEl) statusEl.innerHTML = msg;

          form.reset();
          const cr = document.getElementById("createReservation");
          if (cr) cr.value = savedName;

          updatedPhotoKMBase64 = ""; updatedPhotoKMLink = "";
          updatedPhotoBase64 = ""; updatedPhotoLink = "";
          submitPhotoKMBase64 = ""; submitPhotoKMLink = "";
          submitPhotoBuktiBase64 = ""; submitPhotoBuktiLink = "";
          editRowIndex = null;

          const fileBukti = document.getElementById("updatePhotoBukti");
          const linkBuktiEl = document.getElementById("linkPhotoBukti");
          if (fileBukti) fileBukti.value = "";
          if (linkBuktiEl) linkBuktiEl.value = "";
          if (previewBukti) previewBukti.src = "";
          if (containerBukti) containerBukti.style.display = "none";

          const fileKM = document.getElementById("updatePhotoKM");
          const linkKMEl = document.getElementById("linkPhotoKM");
          if (fileKM) fileKM.value = "";
          if (linkKMEl) linkKMEl.value = "";
          if (previewKM) previewKM.src = "";
          if (containerKM) containerKM.style.display = "none";
        })
        .catch((err) => {
          const statusEl = document.getElementById("status");
          if (statusEl) statusEl.innerHTML = "❌ Gagal update: " + err.message;
        })
        .finally(() => { if (loading) loading.style.display = "none"; });
    });
  }

 
/* ---------- MULAI POLLING ONLINE USERS ---------- */
fetchOnlineUsers();

setInterval(() => {
  if (!document.hidden) {
    fetchOnlineUsers();
  }
}, 15000);


  /* ---------- MULAI CEK DATA BELUM UPDATE ---------- */
  checkUnupdatedData();
  setInterval(checkUnupdatedData, 15000);

  /* ---------- MUAT BIODATA ---------- */
  muatBiodataBBM();
});


/* =====================================================
   RENDER ANALISA BBM PER KENDARAAN
   Data: Database + Biodata
===================================================== */

// Format angka Indonesia
function formatAngkaAnalisa(value, decimal = 0) {
  const number = Number(value) || 0;

  return number.toLocaleString("id-ID", {
    minimumFractionDigits: decimal,
    maximumFractionDigits: decimal
  });
}

// Konversi nilai angka dari data Sheet
function angkaAnalisa(value) {
  if (typeof value === "number") return value;

  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const cleaned = String(value)
    .trim()
    .replace(/\s/g, "")
    .replace(/[^\d,.-]/g, "");

  // Menangani angka desimal format Indonesia
  if (cleaned.includes(",") && cleaned.includes(".")) {
    return Number(cleaned.replace(/\./g, "").replace(",", ".")) || 0;
  }

  if (cleaned.includes(",")) {
    return Number(cleaned.replace(",", ".")) || 0;
  }

  return Number(cleaned) || 0;
}

// Pengaman teks sebelum dimasukkan ke HTML
function escapeAnalisaHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// Fungsi utama render
function renderAnalisaBBMKendaraan(data, response) {

  const history = Array.isArray(data) ? data : [];

  const totalPengisian = history.length;

  const totalBBM = history.reduce(
    (total, item) => total + angkaAnalisa(item["QTY (L)"]),
    0
  );

  const totalKM = history.reduce(
    (total, item) => total + angkaAnalisa(item["Real perjalanan"]),
    0
  );

  // Rasio agregat: total perjalanan / total liter
  const rasio = totalBBM > 0
    ? totalKM / totalBBM
    : 0;

  // ==============================
  // UPDATE KPI
  // ==============================
  const elPengisian = document.getElementById("analysisTotalPengisian");
  const elBBM = document.getElementById("analysisTotalBBM");
  const elKM = document.getElementById("analysisTotalKM");
  const elRasio = document.getElementById("analysisRasioBBM");

  if (elPengisian) {
    elPengisian.textContent = formatAngkaAnalisa(totalPengisian);
  }

  if (elBBM) {
    elBBM.textContent = formatAngkaAnalisa(totalBBM, 2);
  }

  if (elKM) {
    elKM.textContent = formatAngkaAnalisa(totalKM, 2);
  }

  if (elRasio) {
    elRasio.textContent = rasio > 0
      ? "1:" + formatAngkaAnalisa(rasio, 2)
      : "0";
  }

  // ==============================
  // UPDATE SUBTITLE PERIODE
  // ==============================
  const welcome = document.querySelector(
    "#bbmAnalysisContent .analysis-welcome"
  );

  if (welcome) {
    const nopol = response?.nopol || "-";
    const periode = response?.periode || "-";

    welcome.innerHTML = `
      <h3>ANALISA PENGISIAN BBM - ${escapeAnalisaHTML(nopol)}</h3>
      <p>
        Riwayat pengisian kendaraan bulan
        <strong>${escapeAnalisaHTML(periode)}</strong>.
        Total ${totalPengisian} transaksi.
      </p>
    `;
  }

  // ==============================
  // UPDATE TABEL
  // ==============================
  const tbody = document.querySelector(
    "#analysisDriverTable tbody"
  );

  if (tbody) {

    if (history.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9">
            Tidak ada riwayat pengisian untuk kendaraan ini
            pada bulan berjalan.
          </td>
        </tr>
      `;
    } else {

      // Terbaru ditampilkan paling atas
      const sortedHistory = [...history].reverse();

      tbody.innerHTML = sortedHistory.map(item => {

        const foto = item["Foto Driver"] || "";
        const nama = item["Driver"] || "-";

        const fotoHTML = foto
          ? `<img
               src="${escapeAnalisaHTML(foto)}"
               alt="Foto ${escapeAnalisaHTML(nama)}"
               class="analysis-driver-photo"
               onerror="this.style.display='none';"
             >`
          : `<div class="analysis-no-photo">No Photo</div>`;

        return `
          <tr>
            <td>${fotoHTML}</td>
            <td>${escapeAnalisaHTML(item["Date"] || "-")}</td>
            <td>${escapeAnalisaHTML(nama)}</td>
            <td>${escapeAnalisaHTML(item["KRP-Nopol"] || "-")}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["KM awal"]))}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["KM akhir"]))}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["Real perjalanan"]))}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["QTY (L)"]), 2)}</td>
            <td>${escapeAnalisaHTML(item["Rasio BBM terinput"] || "-")}</td>
          </tr>
        `;
      }).join("");
    }
  }

  // ==============================
  // UPDATE GRAFIK
  // Grafik jumlah BBM per transaksi
  // ==============================
  renderGrafikAnalisaBBM(history);

}



// =====================================================
// PROFESSIONAL LINE CHART - ANALISA BBM
// SVG Native - Tanpa Library Tambahan
// =====================================================
function renderGrafikAnalisaBBM(history) {
  const container = document.getElementById("analysisChartContainer");
  if (!container) return;

  if (!Array.isArray(history) || history.length === 0) {
    container.innerHTML = `
      <div class="analysis-chart-empty">
        Belum ada data pengisian BBM untuk ditampilkan.
      </div>
    `;
    return;
  }

  // Urutkan berdasarkan tanggal, lalu ambil 12 transaksi terbaru
  const chartData = [...history]
    .sort((a, b) => String(a["Date"] || "").localeCompare(String(b["Date"] || "")))
    .slice(-12);

  const values = chartData.map(item => angkaAnalisa(item["QTY (L)"]));
  
  // --- UPGRADE: Skala Y-Axis Dinamis yang lebih rapi ---
  const maxBBM = Math.max(...values, 1);
  // Membulatkan ke atas ke kelipatan 10 terdekat agar angka rapi (misal 56 -> 60)
  const yMax = Math.ceil(maxBBM / 10) * 10 || 10; 
  const yMin = 0;

  // Dimensi SVG
  const width = 900;
  const height = 320;
  const left = 65;  // Padding kiri untuk sumbu Y
  const right = 30; // Padding kanan
  const top = 30;
  const bottom = 60; // Padding bawah untuk tanggal

  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;

  // Posisi titik grafik
  const points = chartData.map((item, index) => {
    // Jika hanya 1 data, posisikan di tengah
    const x = chartData.length === 1
      ? left + chartWidth / 2
      : left + (index / (chartData.length - 1)) * chartWidth;

    const qty = angkaAnalisa(item["QTY (L)"]);
    const y = top + chartHeight - ((qty - yMin) / (yMax - yMin)) * chartHeight;

    return {
      x, y, qty,
      date: item["Date"] || "-",
      driver: item["Driver"] || "-",
      nopol: item["KRP-Nopol"] || "-"
    };
  });

  // Garis path
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${top + chartHeight} L ${points[0].x} ${top + chartHeight} Z`;

  // --- UPGRADE: Grid Horizontal & Vertikal ---
  let gridHTML = "";
  // Horizontal Lines & Y-Axis Labels
  for (let i = 0; i <= 4; i++) {
    const y = top + (chartHeight / 4) * i;
    const value = yMax - (yMax / 4) * i;
    gridHTML += `
      <line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="line-chart-grid" />
      <text x="${left - 15}" y="${y + 4}" text-anchor="end" class="line-chart-axis-text">${formatAngkaAnalisa(value, 0)}</text>
    `;
  }
  // Vertical Lines (Mengikuti titik X)
  points.forEach(p => {
    gridHTML += `<line x1="${p.x}" y1="${top}" x2="${p.x}" y2="${top + chartHeight}" class="line-chart-grid-vertical" />`;
  });

  // --- UPGRADE: Titik dengan data-attribute untuk Tooltip ---
  const circlesHTML = points.map(p => `
    <g class="line-chart-point-group">
      <circle cx="${p.x}" cy="${p.y}" r="11" class="line-chart-point-glow" />
      <circle 
        cx="${p.x}" 
        cy="${p.y}" 
        r="5" 
        class="line-chart-point"
        data-date="${escapeAnalisaHTML(p.date)}"
        data-qty="${formatAngkaAnalisa(p.qty, 2)}"
        data-driver="${escapeAnalisaHTML(p.driver)}"
        data-nopol="${escapeAnalisaHTML(p.nopol)}"
      />
    </g>
  `).join("");

  // --- UPGRADE: Anti Tumpukan Label Tanggal ---
  // Jika data > 7, tampilkan tanggal selang-seling
  const labelInterval = chartData.length > 7 ? 2 : 1; 
  const labelsHTML = points.map((p, i) => {
    if (i % labelInterval !== 0 && i !== points.length - 1) return ""; 
    return `
      <text x="${p.x}" y="${height - 25}" text-anchor="middle" class="line-chart-date">
        ${escapeAnalisaHTML(String(p.date).slice(5))}
      </text>
    `;
  }).join("");

  const lastPoint = points[points.length - 1];

  // --- RENDER HTML ---
  container.innerHTML = `
    <div class="professional-line-chart">
      
      <!-- Custom Tooltip HTML -->
      <div class="chart-tooltip" id="chartTooltip">
        <div class="tooltip-date">Tanggal</div>
        <div class="tooltip-val">0 <span>Liter</span></div>
        <div class="tooltip-info">
          <div class="t-driver">Driver: -</div>
          <div class="t-nopol">Nopol: -</div>
        </div>
      </div>

      <div class="line-chart-heading">
        <div>
          <span class="line-chart-label">KONSUMSI BBM PER TRANSAKSI</span>
          <div class="line-chart-latest">
            ${formatAngkaAnalisa(lastPoint.qty, 2)} <span>Liter</span>
          </div>
        </div>
        <div class="line-chart-period">
          <span class="line-chart-status-dot"></span>
          ${chartData.length} TRANSAKSI TERBARU
        </div>
      </div>

      <div class="line-chart-canvas">
        <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Grafik konsumsi BBM">
          <defs>
            <linearGradient id="fuelAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#31d5ff" stop-opacity="0.3" />
              <stop offset="100%" stop-color="#1684df" stop-opacity="0.0" />
            </linearGradient>
            <filter id="fuelLineGlow">
              <feGaussianBlur stdDeviation="4" result="blur"/>
              <feMerge>
                <feMergeNode in="blur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
          </defs>

          ${gridHTML}
          
          <path d="${areaPath}" class="line-chart-area" />
          <path d="${linePath}" class="line-chart-line-glow" />
          <path d="${linePath}" class="line-chart-line" />
          
          ${circlesHTML}
          ${labelsHTML}

          <text x="${left}" y="15" class="line-chart-unit">LITER (L)</text>
        </svg>
      </div>

      <div class="line-chart-legend">
        <span class="line-chart-legend-line"></span>
        Jumlah BBM setiap transaksi
      </div>
    </div>
  `;

  // --- LOGIKA INTERAKSI TOOLTIP ---
  const tooltip = container.querySelector("#chartTooltip");
  const chartBox = container.querySelector(".professional-line-chart");
  const pointsList = container.querySelectorAll(".line-chart-point");

  pointsList.forEach(point => {
    // Saat mouse masuk
    point.addEventListener("mouseenter", (e) => {
      const date = point.getAttribute("data-date");
      const qty = point.getAttribute("data-qty");
      const driver = point.getAttribute("data-driver");
      const nopol = point.getAttribute("data-nopol");

      // Isi konten tooltip
      tooltip.querySelector(".tooltip-date").textContent = date;
      tooltip.querySelector(".tooltip-val").innerHTML = `${qty} <span>Liter</span>`;
      tooltip.querySelector(".t-driver").textContent = `👤 ${driver}`;
      tooltip.querySelector(".t-nopol").textContent = `🚗 ${nopol}`;

      // Hitung posisi tooltip relatif terhadap container chart
      const rect = point.getBoundingClientRect();
      const chartRect = chartBox.getBoundingClientRect();

      // Posisi X & Y di dalam chart
      let tooltipX = rect.left - chartRect.left + (rect.width / 2);
      let tooltipY = rect.top - chartRect.top;

      // Cegah tooltip keluar dari sisi kiri/kanan
      if (tooltipX < 70) tooltipX = 70;
      if (tooltipX > chartRect.width - 70) tooltipX = chartRect.width - 70;

      tooltip.style.left = `${tooltipX}px`;
      tooltip.style.top = `${tooltipY}px`;
      tooltip.style.opacity = "1";
      tooltip.style.transform = "translate(-50%, -100%) translateY(-10px)";
    });

    // Saat mouse keluar
    point.addEventListener("mouseleave", () => {
      tooltip.style.opacity = "0";
      tooltip.style.transform = "translate(-50%, -100%) translateY(-5px)";
    });
  });
}


function toggleBBMAnalysis() {

  const drawer = document.getElementById("bbmAnalysisDrawer");
  const button = document.getElementById("bbmAnalysisToggle");

  if (!drawer || !button) return;

  drawer.classList.toggle("is-open");

  const isOpen = drawer.classList.contains("is-open");

  button.setAttribute("aria-expanded", isOpen);

  button.title = isOpen
    ? "Tutup Analisa Pengisian BBM"
    : "Buka Analisa Pengisian BBM";

}



function prepareBookClosing() {
  const wrapper = document.querySelector(".dashboard-wrapper");
  if (!wrapper) return;

  const left = wrapper.querySelector(".frame-left");
  const right = wrapper.querySelector(".frame-right");
  const center = wrapper.querySelector(".center-column");

  if (!left || !right || !center) return;

  const centerX =
    center.offsetLeft + center.offsetWidth / 2;

  const leftHinge =
    left.offsetLeft + left.offsetWidth;

  const rightHinge =
    right.offsetLeft;

  const leftWidth = left.offsetWidth;
  const rightWidth = right.offsetWidth;

  if (
    !leftWidth ||
    !rightWidth ||
    centerX <= leftHinge ||
    centerX >= rightHinge
  ) return;

  const angle = 165 * Math.PI / 180;
  const projection = Math.abs(Math.cos(angle));

  const leftDistance = centerX - leftHinge;
  const rightDistance = rightHinge - centerX;

  const leftScale =
    leftDistance / (leftWidth * projection);

  const rightScale =
    rightDistance / (rightWidth * projection);

  wrapper.style.setProperty(
    "--close-left-scale",
    leftScale
  );

  wrapper.style.setProperty(
    "--close-right-scale",
    rightScale
  );
}

window.addEventListener("load", prepareBookClosing);
window.addEventListener("resize", prepareBookClosing);
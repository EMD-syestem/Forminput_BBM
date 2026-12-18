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

const API_UPLOAD_PHOTO_BBM =
  "https://script.google.com/macros/s/AKfycbxos5m-urCokOpHRVdwaWtYie5EDklQmbY_2rQ9-jXrtAg7geK3eF60sB2XBrfDVQoMHg/exec";

const LOGIN_API_URL = scriptURL;
const BIODATA_API_URL = scriptURL;

/* =================================================
   FORMAT WAKTU INDONESIA BARAT (WIB)
================================================= */

function getWIBTimestamp() {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);

  return now.toISOString().slice(0, 19).replace("T", " ");
}

/* ===============================
   SUPABASE CLIENT
================================ */

const SUPABASE_URL = "https://nwtwluzbgsjdobjywest.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_Xtwe8a9UKmcNNTfZin1-rw_eSU39rEY";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

console.log("Supabase Client aktif:", !!supabaseClient);

/* ===============================
   GLOBAL STATE
================================ */
var currentUserEmail = null;
var heartbeatTimer = null;
var lastChecksum = "";
var noteTargetEmail = null;
var lastNoteText = "";
var loggedUser = localStorage.getItem("loggedUser") || null;
// STATE EDIT TRANSAKSI SUPABASE
var editSupabaseId = null;
var editSupabaseData = null;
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
  if (loader) {
    loader.style.display = "none";
    loader.style.pointerEvents = "none";
  }

  const logoutLoader = document.getElementById("logoutLoader");
  if (logoutLoader) {
    logoutLoader.style.display = "none";
    logoutLoader.style.pointerEvents = "none";
  }

  document.body.style.pointerEvents = "auto";
  document.body.style.overflow = "auto";

  [".sidebar", "#sidebar", ".main", ".frame-left", ".center-column"].forEach(
    (sel) => {
      const el = document.querySelector(sel);
      if (el) {
        el.style.opacity = "1";
        el.style.pointerEvents = "auto";
        el.style.filter = "none";
      }
    }
  );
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

  container.innerHTML = users
    .map((u) => {
      const noteRaw = u.note || u.pesan || u.message || u.status || "";
      const note = noteRaw.trim();
      const hasNote = note !== "";
      const isOwner = u.email === loggedUser;
      const safeNote = encodeURIComponent(note);
      const safeName = (u.nama || "-").replace(/'/g, "\\'");
      const safeEmail = (u.email || "").replace(/'/g, "\\'");

      return `
      <div class="user-online"
        ${
          isOwner
            ? `onclick="openNote('${safeEmail}','${safeName}','${safeEmail}',decodeURIComponent('${safeNote}'))"`
            : ""
        }
        style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px;cursor:${
          isOwner ? "pointer" : "default"
        };opacity:${isOwner ? "1" : "0.9"};">
        <img src="${u.foto || "default.png"}"
             onerror="this.src='default.png'"
             style="width:44px;height:44px;border-radius:50%;object-fit:cover;flex-shrink:0;">
        <div style="line-height:1.3;max-width:200px;">
          <div style="font-size:13px;font-weight:600;color:#fff;">${
            u.nama || "-"
          }</div>
          ${
            hasNote
              ? `<div style="font-size:12.5px;line-height:1.4;background:#f1f1f1;padding:8px 10px;border-radius:10px;margin-top:6px;color:#333;word-break:break-word;">💬 ${note}</div>`
              : `<div style="font-size:11px;color:#4caf50;margin-top:4px;">🟢 online</div>`
          }
        </div>
      </div>
    `;
    })
    .join("");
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
      if (!r.success) {
        alert(r.message || "Gagal mengirim pesan");
        return;
      }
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
      if (!r.success) {
        alert(r.message);
        return;
      }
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
    userImg.src =
      user.foto || "https://cdn-icons-png.flaticon.com/512/149/149071.png";
  }

  resetUIBlocker();
  startHeartbeat(email);
  fetchOnlineUsers();

  console.log("Login berhasil:", nama);
}

/* =================================================
   PROSES LOGIN - SUPABASE AUTH
================================================= */
async function prosesLogin(event) {
  if (event) event.preventDefault();

  const emailInput = document.getElementById("loginEmail");
  const passwordInput = document.getElementById("loginPassword");
  const errorBox = document.getElementById("loginError");
  const loginBtn = document.getElementById("loginBtn");
  const loginBtnText = document.getElementById("loginBtnText");

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (errorBox) errorBox.textContent = "";

  if (!email || !password) {
    if (errorBox) {
      errorBox.textContent = "Email dan password wajib diisi.";
    }
    return;
  }

  if (loginBtn) loginBtn.disabled = true;
  if (loginBtnText) {
    loginBtnText.textContent = "MEMERIKSA LOGIN...";
  }

  try {
    // 1. Pastikan Supabase Client tersedia
    if (
      typeof supabaseClient === "undefined" ||
      !supabaseClient.auth ||
      typeof supabaseClient.from !== "function"
    ) {
      throw new Error(
        "Supabase Client belum siap. Periksa konfigurasi Supabase."
      );
    }

    // 2. Verifikasi akun melalui Supabase Auth
    const { data: authData, error: authError } =
      await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
      });

    if (authError) throw authError;

    // 3. Ambil profil berdasarkan ID Auth
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("*")
      .eq("id", authData.user.id)
      .single();

    if (profileError) {
      await supabaseClient.auth.signOut();

      throw new Error(
        "Profil pengguna tidak ditemukan: " + profileError.message
      );
    }

    // 4. Siapkan data pengguna
    const user = {
      email: authData.user.email,
      nama: profile.nama || authData.user.email.split("@")[0],
      foto: profile.foto || "",
      role: profile.role || "user"
    };

    // 5. Buka dashboard
    showDashboard(user);

    // 6. Jalankan animasi buka dashboard
    setTimeout(() => {
      const loginPage = document.getElementById("loginPage");
      const wrapper = document.getElementById("dashboardWrapper");

      if (loginPage) {
        loginPage.classList.add("hidden");
      }

      if (wrapper) {
        prepareBookClosing();

        wrapper.classList.add("closed");

        void wrapper.offsetWidth;

        setTimeout(() => {
          wrapper.classList.remove("closed");
        }, 100);
      }
    }, 500);

    // 7. Kosongkan password
    if (passwordInput) {
      passwordInput.value = "";
    }
  } catch (error) {
    console.error("Login Supabase error detail:", error);
    console.error("Nama error:", error?.name);
    console.error("Pesan error:", error?.message);
    console.error("Stack error:", error?.stack);

    if (errorBox) {
      errorBox.textContent =
        error?.message || "Terjadi kesalahan saat login Supabase.";
    }
  } finally {
    if (loginBtn) loginBtn.disabled = false;

    if (loginBtnText) {
      loginBtnText.textContent = "LOGIN DASHBOARD";
    }
  }
}

/* =================================================
   CEK SESSION SUPABASE SAAT HALAMAN DIMUAT
================================================= */

document.addEventListener("DOMContentLoaded", async () => {
  const wrapper = document.getElementById("dashboardWrapper");
  const loginPage = document.getElementById("loginPage");

  try {
    // 1. Pastikan Supabase Client tersedia
    if (
      typeof supabaseClient === "undefined" ||
      !supabaseClient.auth ||
      typeof supabaseClient.from !== "function"
    ) {
      throw new Error("Supabase Client belum siap.");
    }

    // 2. Periksa session login
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    const session = data.session;

    if (session) {
      console.log("SESSION USER ID:", session.user.id);
      console.log("SESSION EMAIL:", session.user.email);

      // 3. Ambil profil berdasarkan ID Auth
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();

      // 4. Tampilkan hasil pemeriksaan
      console.log("SESSION PROFILE DATA:", profile);
      console.log("SESSION PROFILE ERROR:", profileError);

      if (profileError) {
        throw new Error(
          "Gagal mengambil profil pengguna: " + profileError.message
        );
      }

      if (!profile) {
        throw new Error("Profil pengguna tidak ditemukan.");
      }

      // 5. Siapkan data pengguna
      const user = {
        email: session.user.email,
        nama: profile.nama || session.user.email.split("@")[0],
        foto: profile.foto || "",
        role: profile.role || "user"
      };

      // 6. Buka dashboard
      showDashboard(user);

      if (wrapper) {
        wrapper.classList.remove("closed");
      }

      if (loginPage) {
        loginPage.classList.add("hidden");
      }
    } else {
      // 7. Jika belum login, tampilkan halaman login
      if (loginPage) {
        loginPage.classList.remove("hidden");
      }

      if (wrapper) {
        wrapper.classList.add("closed");
      }
    }
  } catch (error) {
    console.error("Pemeriksaan session gagal:", error);
    console.error("Nama error:", error?.name);
    console.error("Pesan error:", error?.message);

    // 8. Hapus session jika pemeriksaan gagal
    try {
      await supabaseClient.auth.signOut();
    } catch (signOutError) {
      console.error("Gagal menghapus session:", signOutError);
    }

    if (loginPage) {
      loginPage.classList.remove("hidden");
    }

    if (wrapper) {
      wrapper.classList.add("closed");
    }
  }
});

/* =================================================
   ANIMASI BUKA DASHBOARD
================================================= */
function prepareBookClosing() {
  const wrapper = document.getElementById("dashboardWrapper");
  const left = wrapper?.querySelector(".frame-left");
  const right = wrapper?.querySelector(".frame-right");

  if (!wrapper) return;

  // Menghitung skala frame kiri dan kanan
  // Tambahkan perhitungan skala frame di sini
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

  wrapper.style.setProperty("--close-left-scale", leftScale);

  wrapper.style.setProperty("--close-right-scale", rightScale);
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

    const dashboardWrapper = document.getElementById("dashboardWrapper");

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
      const loginPage = document.getElementById("loginPage");

      if (loginPage) {
        loginPage.classList.remove("hidden");
      }

      // RESET FORM LOGIN
      const emailEl = document.getElementById("loginEmail");

      const passEl = document.getElementById("loginPassword");

      const errorEl = document.getElementById("loginError");

      const loginBtn = document.getElementById("loginBtn");

      const loginBtnText = document.getElementById("loginBtnText");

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
    document.querySelector(".sidebar") || document.getElementById("sidebar");

  const icon = document.getElementById("toggleIcon");

  if (!sidebar) return;

  sidebar.classList.toggle("collapsed");

  if (icon) {
    icon.style.transform = sidebar.classList.contains("collapsed")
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
   NOTIF: DATA BELUM UPDATE - SUPABASE
================================================= */

async function checkUnupdatedData() {
  try {
    console.log("Memeriksa transaksi BBM yang belum di-update...");

    const { data, error } = await supabaseClient
      .from("transaksi_bbm")
      .select("id, tanggal, driver, krp_nopol, jam_update_data")
      .is("jam_update_data", null)
      .order("tanggal", { ascending: false });

    if (error) {
      console.error("ERROR SUPABASE:", {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint
      });
      return;
    }

    unupdatedDataList = (data || []).map((row) => ({
      id: row.id,
      driver: row.driver || "Tidak diketahui",
      kendaraan: row.krp_nopol || "-",
      tanggal: row.tanggal || "-",
      jamUpdate: row.jam_update_data
    }));

    console.log("TOTAL BELUM UPDATE:", unupdatedDataList.length);
    console.table(unupdatedDataList);

    updateNotifUI();
  } catch (err) {
    console.error("ERROR PROSES NOTIFIKASI:", err);
    console.error("PESAN ERROR:", err?.message);
    console.error("STACK ERROR:", err?.stack);
  }
}

function updateNotifUI() {
  const badge = document.getElementById("notifBadge");
  const messageList = document.getElementById("messageList");

  if (!badge || !messageList) return;

  if (unupdatedDataList.length > 0) {
    badge.style.display = "inline-block";
    badge.textContent = unupdatedDataList.length;

    messageList.innerHTML = unupdatedDataList
      .map(
        (item) => `
        <li style="
          margin-bottom:10px;
          padding:10px;
          border-bottom:1px solid rgba(255,255,255,0.12);
        ">
          🚨 <b>${escapeHTML(item.driver)}</b>
          <br>
          🚘 ${escapeHTML(item.kendaraan)}
          <br>
          📅 ${escapeHTML(formatDateTime(item.tanggal))}
          <br>
          <span style="color:#ff6b6b;">
            Belum diperbarui
          </span>
        </li>
      `
      )
      .join("");
  } else {
    badge.style.display = "none";

    messageList.innerHTML = `
      <li>✅ Semua data sudah diperbarui.</li>
    `;
  }
}
document.addEventListener("DOMContentLoaded", () => {
  checkUnupdatedData();

  setInterval(() => {
    checkUnupdatedData();
  }, 30000);
});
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
   SECURITY: ESCAPE HTML NOTIFICATION
================================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, function (char) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char];
  });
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
    rasioDisplay.textContent =
      qty > 0 && real > 0 ? `1:${rasioTerinput.toFixed(1)}` : "1:0";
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
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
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

/* =========================================================
   SUPABASE DATABASE DRIVER & KENDARAAN
   BBM KRP - PERTAMINA JAMBI
========================================================= */

var databaseBiodata = [];
var databaseKendaraan = [];

// =========================================================
// NORMALISASI DATA
// =========================================================

function normalisasiBiodata(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// =========================================================
// TAMPILKAN FOTO
// =========================================================

function tampilkanFotoBiodata(id, url) {
  const img = document.getElementById(id);
  if (!img) return;

  const container = img.parentElement;
  const placeholder = container
    ? container.querySelector(".photo-placeholder")
    : null;

  if (url && String(url).trim()) {
    img.src = String(url).trim();
    img.style.display = "block";

    if (placeholder) placeholder.style.display = "none";

    img.onerror = function () {
      img.style.display = "none";
      if (placeholder) placeholder.style.display = "flex";
    };
  } else {
    img.removeAttribute("src");
    img.style.display = "none";

    if (placeholder) placeholder.style.display = "flex";
  }
}

// =========================================================
// FRAME DRIVER
// =========================================================

function tampilkanDriver(data) {
  tampilkanFotoBiodata("driverPhoto", data.photoDriver);

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || "-";
  };

  set("driverName", data.namaDriver);
  set("driverBadge", data.departement);
  set("driverFunction", data.lokasi);
  set("driverStatus", data.scedul);
}

// =========================================================
// FRAME KENDARAAN
// =========================================================

function tampilkanKendaraan(data) {
  tampilkanFotoBiodata("vehiclePhoto", data.photoKendaraan);

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val || "-";
  };

  set("vehicleNumber", data.fleetCode);
  set("vehiclePlate", data.jenisKendaraan);
  set("vehicleType", data.kapasitasTanki);
}

// =========================================================
// RESET FRAME
// =========================================================

function resetDriverBiodata() {
  tampilkanDriver({
    namaDriver: "-",
    photoDriver: "",
    departement: "-",
    lokasi: "-",
    scedul: "-"
  });
}

function resetKendaraanBiodata() {
  tampilkanKendaraan({
    fleetCode: "-",
    photoKendaraan: "",
    jenisKendaraan: "-",
    kapasitasTanki: "-"
  });
}

// =========================================================
// CARI DRIVER DARI SUPABASE
// =========================================================

function cariDriverBiodata(nama) {
  const pilihan = normalisasiBiodata(nama);

  const hasil = databaseBiodata.find(
    (item) => normalisasiBiodata(item.namaDriver) === pilihan
  );

  if (hasil) {
    tampilkanDriver(hasil);
  } else {
    resetDriverBiodata();
  }
}

// =========================================================
// CARI KENDARAAN DARI SUPABASE
// fleet_code = KRP-Nopol
// =========================================================

function cariKendaraanBiodata(nopol) {
  const pilihan = normalisasiBiodata(nopol);

  const hasil = databaseKendaraan.find(
    (item) => normalisasiBiodata(item.fleetCode) === pilihan
  );

  if (hasil) {
    tampilkanKendaraan(hasil);
  } else {
    resetKendaraanBiodata();
  }
}

// =========================================================
// SINKRONISASI DRIVER & KENDARAAN
// =========================================================

function sinkronisasiBiodataForm() {
  const driverSelect = document.querySelector('#myForm select[name="Driver"]');

  const nopolSelect = document.querySelector(
    '#myForm select[name="KRP-Nopol"]'
  );

  if (driverSelect) {
    cariDriverBiodata(driverSelect.value);
  }

  if (nopolSelect) {
    cariKendaraanBiodata(nopolSelect.value);
  }
}

// =========================================================
// REFRESH SETELAH EDIT
// =========================================================

function refreshBiodataSetelahEdit() {
  if (databaseBiodata.length === 0 && databaseKendaraan.length === 0) return;

  sinkronisasiBiodataForm();
}

// =========================================================
// LOAD DRIVER & KENDARAAN DARI SUPABASE
// =========================================================

async function muatBiodataBBM() {
  try {
    console.log("Menghubungkan database Supabase...");

    const [driverResult, kendaraanResult] = await Promise.all([
      supabaseClient
        .from("driver")
        .select("*")
        .order("nama_driver", { ascending: true }),

      supabaseClient
        .from("kendaraan")
        .select("*")
        .order("fleet_code", { ascending: true })
    ]);

    if (driverResult.error) {
      throw driverResult.error;
    }

    if (kendaraanResult.error) {
      throw kendaraanResult.error;
    }

    // Mapping tabel DRIVER
    databaseBiodata = (driverResult.data || []).map((item) => ({
      id: item.id,
      namaDriver: item.nama_driver || "",
      photoDriver: item.photo_driver || "",
      fleetCode: item.fleet_code || "",
      departement: item.departement || "",
      lokasi: item.lokasi || "",
      scedul: item.schedule || ""
    }));

    // Mapping tabel KENDARAAN
    databaseKendaraan = (kendaraanResult.data || []).map((item) => ({
      id: item.id,
      photoKendaraan: item.photo_kendaraan || "",
      jenisKendaraan: item.jenis_kendaraan || "",
      kapasitasTanki: item.kapasitas_tanki_bbm || "",
      tipeKendaraan: item.tipe_kendaraan || "",
      lokasiKerja: item.lokasi_kerja || "",
      fleetCode: item.fleet_code || ""
    }));

    console.log("DATABASE DRIVER:", databaseBiodata.length, "data");

    console.log("DATABASE KENDARAAN:", databaseKendaraan.length, "data");

    // Pasang event listener satu kali per elemen
    const driverSelect = document.querySelector(
      '#myForm select[name="Driver"]'
    );

    const nopolSelect = document.querySelector(
      '#myForm select[name="KRP-Nopol"]'
    );

    if (driverSelect && !driverSelect.dataset.biodataListener) {
      driverSelect.addEventListener("change", sinkronisasiBiodataForm);
      driverSelect.dataset.biodataListener = "true";
    }

    if (nopolSelect && !nopolSelect.dataset.biodataListener) {
      nopolSelect.addEventListener("change", sinkronisasiBiodataForm);
      nopolSelect.dataset.biodataListener = "true";
    }

    // Tampilkan data sesuai pilihan form
    sinkronisasiBiodataForm();

    console.log("Driver dan kendaraan berhasil disinkronkan dari Supabase.");

    return true;
  } catch (error) {
    console.error(
      "Gagal memuat database Driver/Kendaraan:",
      error.message || error
    );

    return false;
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

  document.querySelector(".foto-km")?.addEventListener("click", () => {
    activeTarget = "km";
  });
  document.querySelector(".foto-bukti")?.addEventListener("click", () => {
    activeTarget = "bukti";
  });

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
      target === "km"
        ? simpanFotoKM(e.target.result)
        : simpanFotoBukti(e.target.result);
    };
    reader.onerror = () => alert("Gagal membaca foto.");
    reader.readAsDataURL(file);
  }

  inputKM?.addEventListener("change", function () {
    if (this.files.length > 0) {
      activeTarget = "km";
      bacaFoto(this.files[0], "km");
    }
  });
  inputBukti?.addEventListener("change", function () {
    if (this.files.length > 0) {
      activeTarget = "bukti";
      bacaFoto(this.files[0], "bukti");
    }
  });

  linkKM?.addEventListener("input", function () {
    const url = this.value.trim();
    submitPhotoKMLink = url;
    submitPhotoKMBase64 = "";
    updatedPhotoKMLink = url;
    updatedPhotoKMBase64 = "";
    if (url) {
      previewKM.src = url;
      containerKM.style.display = "block";
    } else {
      previewKM.removeAttribute("src");
      containerKM.style.display = "none";
    }
  });

  linkBukti?.addEventListener("input", function () {
    const url = this.value.trim();
    submitPhotoBuktiLink = url;
    submitPhotoBuktiBase64 = "";
    updatedPhotoLink = url;
    updatedPhotoBase64 = "";
    if (url) {
      previewBukti.src = url;
      containerBukti.style.display = "block";
    } else {
      previewBukti.removeAttribute("src");
      containerBukti.style.display = "none";
    }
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

  /* =========================================================
   SUBMIT FORM: SUPABASE + GOOGLE DRIVE
   DATA TRANSAKSI : SUPABASE
   FOTO KM        : GOOGLE DRIVE
   FOTO BBM       : GOOGLE DRIVE
========================================================= */

  const myForm = document.getElementById("myForm");

  if (myForm) {
    myForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      // CATAT WAKTU TEPAT SAAT TOMBOL SUBMIT DITEKAN
      const submitTimeWIB = getWIBTimestamp();

      console.log("WAKTU SUBMIT WIB:", submitTimeWIB);

      const submitBtn = document.getElementById("submitBtn");
      const loading = document.getElementById("loading");
      const statusEl = document.getElementById("status");

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.style.opacity = "0.6";
      }

      if (loading) loading.style.display = "flex";

      await new Promise((r) => requestAnimationFrame(r));

      try {
        // =====================================
        // 1. VALIDASI FORM
        // =====================================

        if (!supabaseClient) {
          throw new Error("Koneksi Supabase belum tersedia.");
        }

        if (!API_UPLOAD_PHOTO_BBM) {
          throw new Error("API Upload Foto belum tersedia.");
        }

        const formData = new FormData(e.target);

        const krpNopol = String(formData.get("KRP-Nopol") || "").trim();

        const kmAwalVal = String(formData.get("KM awal") || "").trim();

        if (!krpNopol || !kmAwalVal) {
          throw new Error("KRP-Nopol dan KM Awal wajib diisi.");
        }

        const kmAwalNumber = Number(kmAwalVal);

        if (!Number.isFinite(kmAwalNumber)) {
          throw new Error("KM Awal harus berupa angka.");
        }

        const hasPhotoKM =
          submitPhotoKMBase64 ||
          submitPhotoKMLink ||
          (previewKM &&
            previewKM.src &&
            previewKM.src !== window.location.href);

        if (!hasPhotoKM) {
          throw new Error("📷 Foto KM wajib diupload.");
        }

        // =====================================
        // 2. CEK DATA DUPLIKAT DI SUPABASE
        // =====================================

        const { data: duplicate, error: duplicateError } = await supabaseClient
          .from("transaksi_bbm")
          .select("id")
          .eq("krp_nopol", krpNopol)
          .eq("km_awal", kmAwalNumber)
          .limit(1);

        if (duplicateError) {
          throw new Error(
            "Gagal memeriksa data duplikat: " + duplicateError.message
          );
        }

        if (duplicate && duplicate.length > 0) {
          throw new Error(
            "❌ Data sudah pernah disubmit! KRP-Nopol dan KM Awal sudah terdaftar."
          );
        }

        // =====================================
        // 3. SIAPKAN FOTO
        // =====================================

        let fotoKM = submitPhotoKMLink || "";
        let fotoBukti = submitPhotoBuktiLink || "";

        if (!fotoKM) {
          fotoKM = submitPhotoKMBase64 || previewKM?.src || "";
        }

        if (!fotoBukti) {
          fotoBukti = submitPhotoBuktiBase64 || "";
        }

        // =====================================
        // 4. UPLOAD FOTO KE GOOGLE DRIVE
        // =====================================

        const photoForm = new FormData();

        photoForm.set("action", "uploadphotos");
        photoForm.set("KRP-Nopol", krpNopol);
        photoForm.set("Foto KM", fotoKM);
        photoForm.set("Foto Bukti", fotoBukti);

        console.log("1. Mulai upload foto ke Google Drive...");
        console.log("Endpoint:", API_UPLOAD_PHOTO_BBM);

        let photoResponse;

        try {
          photoResponse = await fetch(API_UPLOAD_PHOTO_BBM, {
            method: "POST",
            body: photoForm
          });

          console.log("2. Respons upload foto:", photoResponse.status);
        } catch (error) {
          console.error("GAGAL PADA UPLOAD GOOGLE DRIVE:", error);
          throw new Error(
            "Koneksi upload foto Google Drive gagal. Periksa CORS atau URL Web App."
          );
        }

        if (!photoResponse.ok) {
          throw new Error("Gagal menghubungi server upload foto Google Drive.");
        }

        const responseText = await photoResponse.text();

        console.log("RESPONS ASLI APPS SCRIPT:", responseText);

        let photoResult;

        try {
          photoResult = JSON.parse(responseText);
        } catch (error) {
          throw new Error(
            "Respons Apps Script bukan JSON: " + responseText.substring(0, 500)
          );
        }

        console.log("HASIL UPLOAD FOTO:", photoResult);

        if (!photoResult.success) {
          throw new Error(
            photoResult.message || "Gagal mengupload foto ke Google Drive."
          );
        }

        fotoKM = photoResult.fotoKM || "";
        fotoBukti = photoResult.fotoBukti || "";

        if (!fotoKM) {
          throw new Error("URL Foto KM dari Google Drive tidak ditemukan.");
        }

        // =====================================
        // 5. SIAPKAN DATA TRANSAKSI
        // =====================================

        const now = new Date();

        const pad = (n) => String(n).padStart(2, "0");

        const tanggal =
          formData.get("Date") ||
          `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
            now.getDate()
          )}`;

        const toNumber = (value) => {
          if (
            value === null ||
            value === undefined ||
            String(value).trim() === ""
          ) {
            return null;
          }

          const number = Number(value);

          return Number.isFinite(number) ? number : null;
        };

        const transaksi = {
          tanggal: tanggal,

          fungsi: formData.get("Fungsi") || "",

          wkp: formData.get("WKP") || "",

          discription: formData.get("Discription") || "",

          driver: formData.get("Driver") || "",

          krp_nopol: krpNopol,

          km_awal: kmAwalNumber,

          km_akhir: toNumber(formData.get("KM akhir")),

          real_perjalanan: toNumber(formData.get("Real perjalanan")),

          rasio_bbm: toNumber(formData.get("Rasio BBM (L)")),

          qty: toNumber(formData.get("QTY (L)")),

          create_reservation: formData.get("Create reservation") || "",

          rasio_bbm_terinput: formData.get("Rasio BBM terinput") || "",

          jam_submit_data: submitTimeWIB,

          jam_update_data: null,

          tempat_pengisian: formData.get("Tempat Pengisian") || "",

          foto_km: fotoKM,

          foto_bukti: fotoBukti || null
        };

        // =====================================
        // 6. SIMPAN TRANSAKSI KE SUPABASE
        // =====================================

        console.log("DATA YANG AKAN DIKIRIM KE SUPABASE:", transaksi);

        const { data: savedData, error: saveError } = await supabaseClient
          .from("transaksi_bbm")
          .insert([transaksi])
          .select();

        console.log("HASIL INSERT SUPABASE:", savedData);
        console.log("ERROR INSERT SUPABASE:", saveError);

        if (saveError) {
          throw new Error(
            "Gagal menyimpan transaksi Supabase: " +
              saveError.message +
              " | Code: " +
              saveError.code +
              " | Details: " +
              saveError.details +
              " | Hint: " +
              saveError.hint
          );
        }

        if (!savedData || savedData.length === 0) {
          throw new Error("Supabase tidak mengembalikan data transaksi.");
        }

        // =====================================
        // 7. NOTIFIKASI BERHASIL
        // =====================================

        if (statusEl) {
          statusEl.textContent =
            "✅ Submit sukses! Data tersimpan di Supabase dan foto di Google Drive.";
        }

        // =====================================
        // 8. RESET FORM
        // =====================================

        const savedName = localStorage.getItem("reservationName") || "";

        e.target.reset();

        const cr = document.getElementById("createReservation");

        if (cr) cr.value = savedName;

        editSupabaseId = null;
        editSupabaseData = null;

        submitPhotoKMBase64 = "";
        submitPhotoKMLink = "";

        submitPhotoBuktiBase64 = "";
        submitPhotoBuktiLink = "";

        updatedPhotoKMBase64 = "";
        updatedPhotoKMLink = "";

        updatedPhotoBase64 = "";
        updatedPhotoLink = "";

        if (previewKM) previewKM.src = "";
        if (previewBukti) previewBukti.src = "";

        if (containerKM) containerKM.style.display = "none";
        if (containerBukti) containerBukti.style.display = "none";
      } catch (err) {
        console.error("Submit BBM Error:", err);

        if (statusEl) {
          statusEl.textContent = "❌ " + err.message;
        }

        alert(err.message);
      } finally {
        if (loading) loading.style.display = "none";

        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.style.opacity = "1";
        }
      }
    });
  }

  /* =====================================================
   EDIT BUTTON - AMBIL TRANSAKSI TERAKHIR SUPABASE
===================================================== */

  const editBtn = document.getElementById("editBtn");

  if (editBtn) {
    editBtn.addEventListener("click", async () => {
      const nopol = document.querySelector(
        '#myForm select[name="KRP-Nopol"]'
      )?.value;

      if (!nopol) {
        alert("Pilih KRP-Nopol terlebih dahulu!");
        return;
      }

      const loading = document.getElementById("loading");
      const statusEl = document.getElementById("status");

      try {
        if (loading) loading.style.display = "flex";

        // Pastikan sesi Supabase masih aktif
        const { data: sessionData, error: sessionError } =
          await supabaseClient.auth.getSession();

        if (sessionError) throw sessionError;

        if (!sessionData.session) {
          throw new Error(
            "Sesi login Supabase tidak ditemukan. Silakan login kembali."
          );
        }

        // Ambil transaksi terbaru berdasarkan kendaraan
        const { data, error } = await supabaseClient
          .from("transaksi_bbm")
          .select("*")
          .eq("krp_nopol", nopol)
          .order("jam_submit_data", { ascending: false })
          .order("id", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          alert("Belum ada transaksi untuk kendaraan " + nopol);
          return;
        }

        // Simpan ID dan seluruh data transaksi
        editSupabaseId = data.id;
        editSupabaseData = data;

        // Reset status foto agar tidak membawa foto dari edit sebelumnya
        submitPhotoKMBase64 = "";
        submitPhotoBuktiBase64 = "";
        updatedPhotoKMBase64 = "";
        updatedPhotoBase64 = "";

        submitPhotoKMLink = data.foto_km || "";
        submitPhotoBuktiLink = data.foto_bukti || "";

        updatedPhotoKMLink = "";
        updatedPhotoLink = "";

        const form = document.getElementById("myForm");

        if (!form) return;

        // Pemetaan kolom Supabase ke nama field form
        const fieldMap = {
          tanggal: "Date",
          fungsi: "Fungsi",
          wkp: "WKP",
          discription: "Discription",
          driver: "Driver",
          krp_nopol: "KRP-Nopol",
          km_awal: "KM awal",
          km_akhir: "KM akhir",
          real_perjalanan: "Real perjalanan",
          rasio_bbm: "Rasio BBM (L)",
          qty: "QTY (L)",
          create_reservation: "Create reservation",
          rasio_bbm_terinput: "Rasio BBM terinput",
          tempat_pengisian: "Tempat Pengisian"
        };

        Object.entries(fieldMap).forEach(([column, fieldName]) => {
          const element = form.elements.namedItem(fieldName);

          if (!element || data[column] == null) return;

          element.value =
            column === "tanggal"
              ? String(data[column]).slice(0, 10)
              : data[column];

          element.dispatchEvent(new Event("change", { bubbles: true }));
        });

        // Gunakan nama pengguna yang sedang login
        const currentEditor =
          localStorage.getItem("currentEditor") || "Unknown";

        const reservation = form.elements.namedItem("Create reservation");

        if (reservation) {
          reservation.value = currentEditor;
        }

        // =====================================
        // TAMPILKAN FOTO KM LAMA
        // =====================================

        const previewKM = document.getElementById("previewKM");
        const containerKM = document.getElementById("previewKMContainer");

        if (data.foto_km) {
          if (previewKM) previewKM.src = data.foto_km;
          if (containerKM) containerKM.style.display = "block";
        } else {
          if (previewKM) previewKM.removeAttribute("src");
          if (containerKM) containerKM.style.display = "none";
        }

        // =====================================
        // TAMPILKAN FOTO BUKTI LAMA
        // =====================================

        const previewBukti = document.getElementById("previewBukti");
        const containerBukti = document.getElementById("previewBuktiContainer");

        if (data.foto_bukti) {
          if (previewBukti) previewBukti.src = data.foto_bukti;
          if (containerBukti) containerBukti.style.display = "block";
        } else {
          if (previewBukti) previewBukti.removeAttribute("src");
          if (containerBukti) containerBukti.style.display = "none";
        }

        // Bersihkan input file/link sebelumnya
        const fileKM = document.getElementById("updatePhotoKM");
        const fileBukti = document.getElementById("updatePhotoBukti");
        const linkKM = document.getElementById("linkPhotoKM");
        const linkBukti = document.getElementById("linkPhotoBukti");

        if (fileKM) fileKM.value = "";
        if (fileBukti) fileBukti.value = "";
        if (linkKM) linkKM.value = "";
        if (linkBukti) linkBukti.value = "";

        // Sinkronisasi ulang form dan analisa
        setTimeout(() => {
          if (typeof sinkronisasiBiodataForm === "function") {
            sinkronisasiBiodataForm();
          }

          if (typeof hitungBBM === "function") {
            hitungBBM();
          }

          if (typeof muatAnalisaBBMKendaraan === "function") {
            muatAnalisaBBMKendaraan(nopol);
          }
        }, 300);

        if (statusEl) {
          statusEl.textContent =
            "Data transaksi berhasil dimuat dari Supabase. ID: " + data.id;
        }

        alert(
          "Data terakhir kendaraan " +
            nopol +
            " berhasil dimuat!\nID transaksi: " +
            data.id
        );
      } catch (err) {
        console.error("Gagal mengambil transaksi Supabase:", err);

        alert("Gagal mengambil data: " + err.message);
      } finally {
        if (loading) loading.style.display = "none";
      }
    });
  }

  /* =====================================================
   RIWAYAT ANALISA BBM KENDARAAN - SUPABASE
   HANYA BULAN BERJALAN
   REKAP SATU BARIS PER TANGGAL
===================================================== */

  async function muatAnalisaBBMKendaraan(nopol) {
    if (!nopol) return;

    const drawer = document.getElementById("bbmAnalysisDrawer");
    const tbody = document.querySelector("#analysisDriverTable tbody");

    if (drawer) drawer.classList.add("active");

    if (tbody) {
      tbody.innerHTML = `
      <tr>
        <td colspan="9">Mengambil riwayat pengisian dari Supabase...</td>
      </tr>
    `;
    }

    try {
      // Periode bulan berjalan berdasarkan WIB
      const sekarang = new Date(
        new Date().toLocaleString("en-US", {
          timeZone: "Asia/Jakarta"
        })
      );

      const tahun = sekarang.getFullYear();
      const bulan = sekarang.getMonth();

      const awalBulan = new Date(tahun, bulan, 1);
      const awalBulanBerikutnya = new Date(tahun, bulan + 1, 1);

      const formatTanggal = (tanggal) => {
        const y = tanggal.getFullYear();
        const m = String(tanggal.getMonth() + 1).padStart(2, "0");
        const d = String(tanggal.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      };

      const tanggalAwal = formatTanggal(awalBulan);
      const tanggalAkhir = formatTanggal(awalBulanBerikutnya);

      // Ambil seluruh transaksi kendaraan bulan berjalan
      const { data, error } = await supabaseClient
        .from("transaksi_bbm")
        .select("*")
        .eq("krp_nopol", nopol)
        .gte("tanggal", tanggalAwal)
        .lt("tanggal", tanggalAkhir)
        .order("tanggal", { ascending: true })
        .order("jam_submit_data", { ascending: true });

      if (error) throw error;

      // =====================================================
      // KELOMPOKKAN TRANSAKSI BERDASARKAN TANGGAL
      // SATU TANGGAL HANYA SATU BARIS
      // =====================================================

      const transaksiHarian = new Map();

      (data || []).forEach((item) => {
        const tanggal = String(item.tanggal || "").substring(0, 10);

        if (!tanggal) return;

        if (!transaksiHarian.has(tanggal)) {
          transaksiHarian.set(tanggal, {
            Tanggal: tanggal,
            Driver: item.driver || "-",
            "KRP-Nopol": item.krp_nopol || "-",
            "KM awal": Number(item.km_awal) || 0,
            "KM akhir": Number(item.km_akhir) || 0,
            "Real perjalanan": 0,
            "QTY (L)": 0,
            "Rasio BBM terinput": [],
            "Foto Driver": ""
          });
        }

        const rekap = transaksiHarian.get(tanggal);

        // Jumlahkan transaksi pada tanggal yang sama
        rekap["Real perjalanan"] += Number(item.real_perjalanan) || 0;
        rekap["QTY (L)"] += Number(item.qty) || 0;

        // KM awal: ambil nilai terkecil
        const kmAwal = Number(item.km_awal) || 0;

        if (kmAwal && (!rekap["KM awal"] || kmAwal < rekap["KM awal"])) {
          rekap["KM awal"] = kmAwal;
        }

        // KM akhir: ambil nilai terbesar
        const kmAkhir = Number(item.km_akhir) || 0;

        if (kmAkhir > rekap["KM akhir"]) {
          rekap["KM akhir"] = kmAkhir;
        }

        // Simpan rasio BBM tanpa duplikasi
        if (
          item.rasio_bbm_terinput &&
          !rekap["Rasio BBM terinput"].includes(item.rasio_bbm_terinput)
        ) {
          rekap["Rasio BBM terinput"].push(item.rasio_bbm_terinput);
        }
      });

      // =====================================================
      // KONVERSI HASIL REKAP KE FORMAT TABEL
      // =====================================================

      const history = Array.from(transaksiHarian.values())
        .sort((a, b) => a["Tanggal"].localeCompare(b["Tanggal"]))
        .map((item) => {
          const biodata = (databaseBiodata || []).find(
            (driver) =>
              normalisasiBiodata(driver.namaDriver) ===
              normalisasiBiodata(item["Driver"])
          );

          return {
            ...item,
            "Rasio BBM terinput": item["Rasio BBM terinput"].join(" / ") || "-",
            "Foto Driver": biodata?.photoDriver || ""
          };
        });

      // Nama bulan Indonesia
      const namaBulan = new Intl.DateTimeFormat("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta"
      }).format(sekarang);

      // Render tabel dan KPI yang sudah tersedia
      if (typeof renderAnalisaBBMKendaraan === "function") {
        renderAnalisaBBMKendaraan(history, {
          nopol: nopol,
          periode: namaBulan
        });
      }

      console.log("Riwayat BBM Supabase:", {
        nopol,
        periode: namaBulan,
        totalTransaksi: (data || []).length,
        totalTanggal: history.length,
        data: history
      });
    } catch (err) {
      console.error("Gagal mengambil riwayat BBM Supabase:", err);

      if (tbody) {
        tbody.innerHTML = `
        <tr>
          <td colspan="9">
            Gagal mengambil riwayat: ${err.message}
          </td>
        </tr>
      `;
      }
    }
  }

  /* =====================================================
   UPDATE BUTTON - SUPABASE + GOOGLE DRIVE
   DATA TRANSAKSI : SUPABASE
   FOTO KM        : GOOGLE DRIVE
   FOTO BUKTI     : GOOGLE DRIVE
===================================================== */

  const updateBtn = document.getElementById("updateBtn");

  if (updateBtn) {
    updateBtn.addEventListener("click", async () => {
      // =====================================
      // 1. VALIDASI DATA EDIT
      // =====================================

      if (!editSupabaseId || !editSupabaseData) {
        alert("Silakan tekan tombol Edit terlebih dahulu!");
        return;
      }

      const form = document.getElementById("myForm");
      if (!form) return;

      const loading = document.getElementById("loading");
      const statusEl = document.getElementById("status");

      try {
        if (loading) loading.style.display = "flex";

        // =====================================
        // 2. CEK SESSION SUPABASE
        // =====================================

        const { data: sessionData, error: sessionError } =
          await supabaseClient.auth.getSession();

        if (sessionError) throw sessionError;

        if (!sessionData.session) {
          throw new Error(
            "Sesi Supabase tidak ditemukan. Silakan login kembali."
          );
        }

        // =====================================
        // 3. AMBIL DATA FORM
        // =====================================

        const formData = new FormData(form);

        const getField = (name) => String(formData.get(name) ?? "").trim();

        const toNumber = (value) => {
          if (
            value === null ||
            value === undefined ||
            String(value).trim() === ""
          ) {
            return null;
          }

          const number = Number(value);
          return Number.isFinite(number) ? number : null;
        };

        const savedName =
          localStorage.getItem("currentEditor") ||
          localStorage.getItem("reservationName") ||
          "Unknown";

        // =====================================
        // 4. PERTAHANKAN FOTO LAMA
        // =====================================

        let fotoKM = editSupabaseData.foto_km || "";
        let fotoBukti = editSupabaseData.foto_bukti || "";

        const fotoKMBaru = updatedPhotoKMBase64 || updatedPhotoKMLink || "";

        const fotoBuktiBaru = updatedPhotoBase64 || updatedPhotoLink || "";

        // =====================================
        // 5. UPLOAD FOTO BARU KE GOOGLE DRIVE
        // =====================================

        if (fotoKMBaru || fotoBuktiBaru) {
          const photoForm = new FormData();

          photoForm.set("action", "uploadphotos");
          photoForm.set("KRP-Nopol", getField("KRP-Nopol"));

          if (fotoKMBaru) {
            photoForm.set("Foto KM", fotoKMBaru);
          }

          if (fotoBuktiBaru) {
            photoForm.set("Foto Bukti", fotoBuktiBaru);
          }

          console.log("UPLOAD FOTO UPDATE KE GOOGLE DRIVE");
          console.log("Endpoint:", API_UPLOAD_PHOTO_BBM);

          const photoResponse = await fetch(API_UPLOAD_PHOTO_BBM, {
            method: "POST",
            body: photoForm
          });

          if (!photoResponse.ok) {
            throw new Error("Server Google Drive gagal menerima foto.");
          }

          const responseText = await photoResponse.text();

          console.log("RESPONS APPS SCRIPT:", responseText);

          let photoResult;

          try {
            photoResult = JSON.parse(responseText);
          } catch (error) {
            throw new Error("Respons upload foto bukan JSON yang valid.");
          }

          if (!photoResult.success) {
            throw new Error(
              photoResult.message || "Upload foto ke Google Drive gagal."
            );
          }

          // Ganti URL foto hanya jika foto baru berhasil diupload.
          if (fotoKMBaru) {
            if (!photoResult.fotoKM) {
              throw new Error("URL Foto KM baru tidak ditemukan.");
            }
            fotoKM = photoResult.fotoKM;
          }

          if (fotoBuktiBaru) {
            if (!photoResult.fotoBukti) {
              throw new Error("URL Foto Bukti baru tidak ditemukan.");
            }
            fotoBukti = photoResult.fotoBukti;
          }

          console.log("FOTO KM TERBARU:", fotoKM);
          console.log("FOTO BUKTI TERBARU:", fotoBukti);
        }

        // =====================================
        // 6. SIAPKAN DATA UNTUK SUPABASE
        // =====================================

        const now = new Date();

        const transaksiUpdate = {
          tanggal: getField("Date"),

          fungsi: getField("Fungsi"),

          wkp: getField("WKP"),

          discription: getField("Discription"),

          driver: getField("Driver"),

          krp_nopol: getField("KRP-Nopol"),

          km_awal: toNumber(getField("KM awal")),

          km_akhir: toNumber(getField("KM akhir")),

          real_perjalanan: toNumber(getField("Real perjalanan")),

          rasio_bbm: toNumber(getField("Rasio BBM (L)")),

          qty: toNumber(getField("QTY (L)")),

          create_reservation: savedName,

          rasio_bbm_terinput: getField("Rasio BBM terinput"),

          tempat_pengisian: getField("Tempat Pengisian"),

          foto_km: fotoKM,

          foto_bukti: fotoBukti || null,

          jam_update_data: getWIBTimestamp(),

          updated_at: now.toISOString()
        };

        // =====================================
        // 7. UPDATE BARIS TRANSAKSI YANG SAMA
        // =====================================

        console.log("ID TRANSAKSI YANG DIUPDATE:", editSupabaseId);
        console.log("DATA UPDATE SUPABASE:", transaksiUpdate);

        const { data: updatedData, error: updateError } = await supabaseClient
          .from("transaksi_bbm")
          .update(transaksiUpdate)
          .eq("id", editSupabaseId)
          .select()
          .maybeSingle();

        if (updateError) {
          throw new Error("Gagal memperbarui Supabase: " + updateError.message);
        }

        if (!updatedData) {
          throw new Error(
            "Transaksi tidak ditemukan atau tidak berhasil diperbarui."
          );
        }

        console.log("UPDATE SUPABASE BERHASIL:", updatedData);

        // =====================================
        // 8. NOTIFIKASI BERHASIL
        // =====================================

        if (statusEl) {
          statusEl.textContent =
            "✅ Update berhasil! Data Supabase dan foto Google Drive telah diperbarui.";
        }

        // =====================================
        // 9. RESET FORM DAN STATUS EDIT
        // =====================================

        form.reset();

        const cr = document.getElementById("createReservation");
        if (cr) cr.value = savedName;

        updatedPhotoKMBase64 = "";
        updatedPhotoKMLink = "";

        updatedPhotoBase64 = "";
        updatedPhotoLink = "";

        submitPhotoKMBase64 = "";
        submitPhotoKMLink = "";

        submitPhotoBuktiBase64 = "";
        submitPhotoBuktiLink = "";

        editSupabaseId = null;
        editSupabaseData = null;

        // =====================================
        // 10. BERSIHKAN INPUT FOTO DAN PREVIEW
        // =====================================

        const fileKM = document.getElementById("updatePhotoKM");
        const fileBukti = document.getElementById("updatePhotoBukti");

        const linkKM = document.getElementById("linkPhotoKM");
        const linkBukti = document.getElementById("linkPhotoBukti");

        if (fileKM) fileKM.value = "";
        if (fileBukti) fileBukti.value = "";

        if (linkKM) linkKM.value = "";
        if (linkBukti) linkBukti.value = "";

        if (previewKM) previewKM.removeAttribute("src");
        if (previewBukti) previewBukti.removeAttribute("src");

        if (containerKM) containerKM.style.display = "none";
        if (containerBukti) containerBukti.style.display = "none";

        alert("✅ Data berhasil diperbarui di Supabase!");
      } catch (err) {
        console.error("UPDATE BBM ERROR:", err);

        if (statusEl) {
          statusEl.textContent = "❌ Gagal update: " + err.message;
        }

        alert("Gagal update: " + err.message);
      } finally {
        if (loading) loading.style.display = "none";
      }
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
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      }[char])
  );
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
  const rasio = totalBBM > 0 ? totalKM / totalBBM : 0;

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
    elRasio.textContent = rasio > 0 ? "1:" + formatAngkaAnalisa(rasio, 2) : "0";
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
  const tbody = document.querySelector("#analysisDriverTable tbody");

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

      tbody.innerHTML = sortedHistory
        .map((item) => {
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
            <td>${escapeAnalisaHTML(item["Tanggal"] || "-")}</td>
            <td>${escapeAnalisaHTML(nama)}</td>
            <td>${escapeAnalisaHTML(item["KRP-Nopol"] || "-")}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["KM awal"]))}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["KM akhir"]))}</td>
            <td>${formatAngkaAnalisa(
              angkaAnalisa(item["Real perjalanan"])
            )}</td>
            <td>${formatAngkaAnalisa(angkaAnalisa(item["QTY (L)"]), 2)}</td>
            <td>${escapeAnalisaHTML(item["Rasio BBM terinput"] || "-")}</td>
          </tr>
        `;
        })
        .join("");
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
    .sort((a, b) =>
      String(a["Tanggal"] || "").localeCompare(String(b["Tanggal"] || ""))
    )
    .slice(-12);

  const values = chartData.map((item) => angkaAnalisa(item["QTY (L)"]));

  // --- UPGRADE: Skala Y-Axis Dinamis yang lebih rapi ---
  const maxBBM = Math.max(...values, 1);
  // Membulatkan ke atas ke kelipatan 10 terdekat agar angka rapi (misal 56 -> 60)
  const yMax = Math.ceil(maxBBM / 10) * 10 || 10;
  const yMin = 0;

  // Dimensi SVG
  const width = 900;
  const height = 320;
  const left = 65; // Padding kiri untuk sumbu Y
  const right = 30; // Padding kanan
  const top = 30;
  const bottom = 60; // Padding bawah untuk tanggal

  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;

  // Posisi titik grafik
  const points = chartData.map((item, index) => {
    // Jika hanya 1 data, posisikan di tengah
    const x =
      chartData.length === 1
        ? left + chartWidth / 2
        : left + (index / (chartData.length - 1)) * chartWidth;

    const qty = angkaAnalisa(item["QTY (L)"]);
    const y = top + chartHeight - ((qty - yMin) / (yMax - yMin)) * chartHeight;

    return {
      x,
      y,
      qty,
      date: item["Tanggal"] || "-",
      driver: item["Driver"] || "-",
      nopol: item["KRP-Nopol"] || "-"
    };
  });

  // Garis path
  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${
    top + chartHeight
  } L ${points[0].x} ${top + chartHeight} Z`;

  // --- UPGRADE: Grid Horizontal & Vertikal ---
  let gridHTML = "";
  // Horizontal Lines & Y-Axis Labels
  for (let i = 0; i <= 4; i++) {
    const y = top + (chartHeight / 4) * i;
    const value = yMax - (yMax / 4) * i;
    gridHTML += `
      <line x1="${left}" y1="${y}" x2="${
      width - right
    }" y2="${y}" class="line-chart-grid" />
      <text x="${left - 15}" y="${
      y + 4
    }" text-anchor="end" class="line-chart-axis-text">${formatAngkaAnalisa(
      value,
      0
    )}</text>
    `;
  }
  // Vertical Lines (Mengikuti titik X)
  points.forEach((p) => {
    gridHTML += `<line x1="${p.x}" y1="${top}" x2="${p.x}" y2="${
      top + chartHeight
    }" class="line-chart-grid-vertical" />`;
  });

  // --- UPGRADE: Titik dengan data-attribute untuk Tooltip ---
  const circlesHTML = points
    .map(
      (p) => `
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
  `
    )
    .join("");

  // --- UPGRADE: Anti Tumpukan Label Tanggal ---
  // Jika data > 7, tampilkan tanggal selang-seling
  const labelInterval = chartData.length > 7 ? 2 : 1;
  const labelsHTML = points
    .map((p, i) => {
      if (i % labelInterval !== 0 && i !== points.length - 1) return "";
      return `
      <text x="${p.x}" y="${
        height - 25
      }" text-anchor="middle" class="line-chart-date">
        ${escapeAnalisaHTML(String(p.date).slice(5))}
      </text>
    `;
    })
    .join("");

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

  pointsList.forEach((point) => {
    // Saat mouse masuk
    point.addEventListener("mouseenter", (e) => {
      const date = point.getAttribute("data-date");
      const qty = point.getAttribute("data-qty");
      const driver = point.getAttribute("data-driver");
      const nopol = point.getAttribute("data-nopol");

      // Isi konten tooltip
      tooltip.querySelector(".tooltip-date").textContent = date;
      tooltip.querySelector(
        ".tooltip-val"
      ).innerHTML = `${qty} <span>Liter</span>`;
      tooltip.querySelector(".t-driver").textContent = `👤 ${driver}`;
      tooltip.querySelector(".t-nopol").textContent = `🚗 ${nopol}`;

      // Hitung posisi tooltip relatif terhadap container chart
      const rect = point.getBoundingClientRect();
      const chartRect = chartBox.getBoundingClientRect();

      // Posisi X & Y di dalam chart
      let tooltipX = rect.left - chartRect.left + rect.width / 2;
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

  const centerX = center.offsetLeft + center.offsetWidth / 2;

  const leftHinge = left.offsetLeft + left.offsetWidth;

  const rightHinge = right.offsetLeft;

  const leftWidth = left.offsetWidth;
  const rightWidth = right.offsetWidth;

  if (
    !leftWidth ||
    !rightWidth ||
    centerX <= leftHinge ||
    centerX >= rightHinge
  )
    return;

  const angle = (165 * Math.PI) / 180;
  const projection = Math.abs(Math.cos(angle));

  const leftDistance = centerX - leftHinge;
  const rightDistance = rightHinge - centerX;

  const leftScale = leftDistance / (leftWidth * projection);

  const rightScale = rightDistance / (rightWidth * projection);

  wrapper.style.setProperty("--close-left-scale", leftScale);

  wrapper.style.setProperty("--close-right-scale", rightScale);
}

window.addEventListener("load", prepareBookClosing);
window.addEventListener("resize", prepareBookClosing);

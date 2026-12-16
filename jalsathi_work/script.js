import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  query,
  limit
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

// Set 12-digit WhatsApp number with country code (e.g., "919876543210").
// Leave blank ("") if you want WhatsApp to open with the pre-filled message so you can pick any contact/group.
const OFFICIAL_WHATSAPP = "";

const firebaseConfig = {
  apiKey: "AIzaSyB7Aft3LCpLYBa0fZhHqphZXAKNGpdugtw",
  authDomain: "jalsathi-db7a9.firebaseapp.com",
  projectId: "jalsathi-db7a9",
  storageBucket: "jalsathi-db7a9.firebasestorage.app",
  messagingSenderId: "258097464478",
  appId: "1:258097464478:web:ab41a30327a1142dfd278f",
  measurementId: "G-X25386BCH5"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const complaintsCol = collection(db, "complaints");

const THEME_KEY = "jalsathi_theme_v1";

const DEFAULT_COMPLAINTS = [
  {
    id: "JS-2026-1012",
    userName: "Arjun Nair",
    userEmail: "arjun.nair@example.org",
    userPhone: "+91 98470 11223",
    category: "Water leakage",
    location: "Market Road Junction, Ward 4",
    description: "Pressurized water leaking from an exposed joint near the bus shelter.",
    reportDate: "2026-12-06",
    status: "In Progress",
    photoName: "",
    photoDataUrl: "",
    createdAt: 1733443200000
  },
  {
    id: "JS-2026-1019",
    userName: "Fathima Zahra",
    userEmail: "fathima.z@example.org",
    userPhone: "",
    category: "Dirty water supply",
    location: "Green Valley Lane, Block B",
    description: "Tap water appeared slightly muddy during morning supply hours.",
    reportDate: "2026-12-07",
    status: "Pending",
    photoName: "",
    photoDataUrl: "",
    createdAt: 1733529600000
  },
  {
    id: "JS-2026-1025",
    userName: "Rohan Menon",
    userEmail: "rohan.menon@example.org",
    userPhone: "+91 94460 55890",
    category: "Damaged public tap",
    location: "Community Park Gate",
    description: "Valve handle broken and tap running continuously.",
    reportDate: "2026-12-05",
    status: "Resolved",
    photoName: "",
    photoDataUrl: "",
    createdAt: 1733356800000
  }
];

let complaints = [];
let currentPhotoDataUrl = "";
let currentPhotoFileName = "";
let hasSeededDefaults = false;

function generateComplaintId() {
  const year = new Date().getFullYear();
  let code = "";
  let exists = true;
  while (exists) {
    const num = Math.floor(1000 + Math.random() * 9000);
    code = `JS-${year}-${num}`;
    exists = complaints.some((item) => item.id === code);
  }
  return code;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text == null ? "" : String(text);
  return div.innerHTML;
}

function getProgressPercent(status) {
  if (status === "Resolved") return 100;
  if (status === "In Progress") return 55;
  return 20;
}

function sortComplaintsList(list) {
  return [...list].sort((a, b) => {
    const tA = Number(a.createdAt || 0);
    const tB = Number(b.createdAt || 0);
    if (tB !== tA) return tB - tA;
    return String(b.id || "").localeCompare(String(a.id || ""));
  });
}

function hasValidImage(item) {
  return typeof item.photoDataUrl === "string" && item.photoDataUrl.startsWith("data:image/");
}

function renderStatsAndChart() {
  const total = complaints.length;
  const pending = complaints.filter((c) => c.status === "Pending").length;
  const inProgress = complaints.filter((c) => c.status === "In Progress").length;
  const resolved = complaints.filter((c) => c.status === "Resolved").length;

  document.getElementById("statTotal").textContent = total;
  document.getElementById("statPending").textContent = pending;
  document.getElementById("statProgress").textContent = inProgress;
  document.getElementById("statResolved").textContent = resolved;

  const pct = (count) => (total === 0 ? 0 : Math.round((count / total) * 100));

  document.getElementById("statusChart").innerHTML = `
    <div class="bar-row">
      <div class="bar-label-line"><span>Pending</span><span>${pending} (${pct(pending)}%)</span></div>
      <div class="bar-track"><div class="bar-fill pending" style="width:${pct(pending)}%"></div></div>
    </div>
    <div class="bar-row">
      <div class="bar-label-line"><span>In Progress</span><span>${inProgress} (${pct(inProgress)}%)</span></div>
      <div class="bar-track"><div class="bar-fill progress" style="width:${pct(inProgress)}%"></div></div>
    </div>
    <div class="bar-row">
      <div class="bar-label-line"><span>Resolved</span><span>${resolved} (${pct(resolved)}%)</span></div>
      <div class="bar-track"><div class="bar-fill resolved" style="width:${pct(resolved)}%"></div></div>
    </div>
  `;
}

function renderRecentFeed() {
  const feedEl = document.getElementById("recentFeed");
  const recent = complaints.slice(0, 4);

  if (recent.length === 0) {
    feedEl.innerHTML = `<li class="recent-item"><span>No complaints logged yet.</span></li>`;
    return;
  }

  feedEl.innerHTML = recent
    .map(
      (item) => `
      <li class="recent-item">
        <div>
          <button type="button" class="btn-link recent-id-btn" data-id="${escapeHtml(item.id)}">
            ${escapeHtml(item.id)}
          </button>
          <span class="muted-sm">• ${escapeHtml(item.category)} (${escapeHtml(item.location)})</span>
        </div>
        <span class="badge badge-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
      </li>
    `
    )
    .join("");

  feedEl.querySelectorAll(".recent-id-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      document.getElementById("trackInput").value = id;
      renderTrackResult(id);
      document.getElementById("track").scrollIntoView({ behavior: "smooth" });
    });
  });
}

function renderTable() {
  const tbody = document.getElementById("complaintsTableBody");
  const queryText = document.getElementById("searchInput").value.trim().toLowerCase();
  const catFilter = document.getElementById("filterCategory").value;
  const statusFilter = document.getElementById("filterStatus").value;

  const filtered = complaints.filter((item) => {
    const matchesCat = catFilter === "ALL" || item.category === catFilter;
    const matchesStatus = statusFilter === "ALL" || item.status === statusFilter;
    const matchesQuery =
      !queryText ||
      String(item.id || "").toLowerCase().includes(queryText) ||
      String(item.location || "").toLowerCase().includes(queryText) ||
      String(item.description || "").toLowerCase().includes(queryText) ||
      String(item.userName || "").toLowerCase().includes(queryText) ||
      String(item.category || "").toLowerCase().includes(queryText);
    return matchesCat && matchesStatus && matchesQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="muted-sm">No matching complaints found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const hasImg = hasValidImage(item);
      const photoCell = hasImg
        ? `<img src="${escapeHtml(item.photoDataUrl)}" alt="${escapeHtml(item.photoName || "Photo")}" class="table-thumb" />`
        : `<span class="muted-sm">No photo</span>`;

      return `
      <tr>
        <td><strong>${escapeHtml(item.id)}</strong></td>
        <td>${photoCell}</td>
        <td>${escapeHtml(item.category)}</td>
        <td>
          <div class="detail-cell">
            <strong>Location:</strong> ${escapeHtml(item.location)}<br/>
            <span class="muted-sm"><strong>Problem:</strong> ${escapeHtml(item.description)}</span>
          </div>
        </td>
        <td>${escapeHtml(item.reportDate)}</td>
        <td><span class="badge badge-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></td>
        <td>
          <select class="status-select" data-id="${escapeHtml(item.id)}" aria-label="Status for ${escapeHtml(item.id)}">
            <option value="Pending" ${item.status === "Pending" ? "selected" : ""}>Pending</option>
            <option value="In Progress" ${item.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option value="Resolved" ${item.status === "Resolved" ? "selected" : ""}>Resolved</option>
          </select>
        </td>
        <td>
          <div class="action-btns">
            <button type="button" class="btn-sm view-btn" data-id="${escapeHtml(item.id)}">View</button>
            <button type="button" class="btn-sm danger del-btn" data-id="${escapeHtml(item.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");

  tbody.querySelectorAll(".status-select").forEach((sel) => {
    sel.addEventListener("change", async () => {
      const id = sel.getAttribute("data-id");
      const newStatus = sel.value;
      try {
        await updateDoc(doc(db, "complaints", id), { status: newStatus });
      } catch (err) {
        console.error("Failed to update status in Firestore:", err);
        alert("Could not update status in cloud database. Please check connection.");
      }
    });
  });

  tbody.querySelectorAll(".view-btn").forEach((btn) => {
    btn.addEventListener("click", () => openDetailModal(btn.getAttribute("data-id")));
  });

  tbody.querySelectorAll(".del-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      if (!window.confirm(`Delete complaint ${id}?`)) return;
      try {
        await deleteDoc(doc(db, "complaints", id));
      } catch (err) {
        console.error("Failed to delete complaint from Firestore:", err);
        alert("Could not delete complaint from cloud database.");
      }
    });
  });
}

function openDetailModal(id) {
  const item = complaints.find((c) => c.id === id);
  if (!item) return;

  const hasPhotoData = hasValidImage(item);
  const waUrl = buildWhatsAppUrl(item);

  document.getElementById("modalTitle").textContent = `Complaint ${item.id}`;
  document.getElementById("modalBody").innerHTML = `
    <p><strong>Status:</strong> <span class="badge badge-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span></p>
    <p><strong>Category:</strong> ${escapeHtml(item.category)}</p>
    <p><strong>Location:</strong> ${escapeHtml(item.location)}</p>
    <p><strong>Date Reported:</strong> ${escapeHtml(item.reportDate)}</p>
    <p><strong>Reported By:</strong> ${escapeHtml(item.userName)} (${escapeHtml(item.userEmail)})</p>
    <p><strong>Phone:</strong> ${escapeHtml(item.userPhone || "Not provided")}</p>
    <p><strong>Problem Description:</strong><br/>${escapeHtml(item.description)}</p>
    ${
      hasPhotoData
        ? `
          <p><strong>Uploaded Photo:</strong> ${escapeHtml(item.photoName || "Attached image")}</p>
          <div style="margin-top:10px;">
            <img src="${escapeHtml(item.photoDataUrl)}" alt="${escapeHtml(item.photoName || "Complaint photo")}" style="max-width:100%;max-height:280px;border-radius:8px;display:block;border:1px solid var(--border);" />
          </div>
        `
        : `<p><strong>Photo:</strong> No photo attached</p>`
    }
    <div style="margin-top:16px;">
      <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Send on WhatsApp →</a>
    </div>
  `;
  document.getElementById("detailModal").hidden = false;
}

function renderTrackResult(rawId) {
  const resultEl = document.getElementById("trackResult");
  const cleanId = (rawId || "").trim().toUpperCase();

  if (!cleanId) {
    resultEl.innerHTML = `<p class="error-msg">Please enter a Complaint ID to track.</p>`;
    return;
  }

  const found = complaints.find((c) => String(c.id || "").toUpperCase() === cleanId);
  if (!found) {
    resultEl.innerHTML = `
      <div class="submission-banner warn">
        <strong>No complaint found for ID "${escapeHtml(cleanId)}".</strong>
        <p style="margin:6px 0 0;">Check the ID spelling or submit a new report above.</p>
      </div>
    `;
    return;
  }

  const pct = getProgressPercent(found.status);
  const photoHtml = hasValidImage(found)
    ? `<div style="margin-top:12px;"><img src="${escapeHtml(found.photoDataUrl)}" alt="${escapeHtml(found.photoName || "Complaint photo")}" style="max-width:220px;max-height:160px;border-radius:8px;border:1px solid var(--border);display:block;" /></div>`
    : "";

  resultEl.innerHTML = `
    <div class="track-summary">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <h3 style="margin:0;">ID: ${escapeHtml(found.id)}</h3>
        <span class="badge badge-${escapeHtml(found.status)}">${escapeHtml(found.status)}</span>
      </div>
      <div class="track-meta">
        <div><strong>Category:</strong> ${escapeHtml(found.category)}</div>
        <div><strong>Date Submitted:</strong> ${escapeHtml(found.reportDate)}</div>
        <div><strong>Location:</strong> ${escapeHtml(found.location)}</div>
        <div><strong>Reporter:</strong> ${escapeHtml(found.userName)}</div>
      </div>
      <p style="margin:8px 0 0;"><strong>Description:</strong> ${escapeHtml(found.description)}</p>
      ${photoHtml}
      <div class="progress-track" aria-label="Progress: ${pct}%">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>
    </div>
  `;
}

function setFieldError(fieldName, message) {
  const el = document.getElementById(`err-${fieldName}`);
  if (el) el.textContent = message || "";
}

function validateForm(data) {
  let valid = true;
  ["userName", "userEmail", "userPhone", "category", "location", "description", "reportDate", "photo"].forEach((k) =>
    setFieldError(k, "")
  );

  if (!data.userName.trim()) {
    setFieldError("userName", "Please enter your full name.");
    valid = false;
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!data.userEmail.trim() || !emailPattern.test(data.userEmail.trim())) {
    setFieldError("userEmail", "Please enter a valid email address.");
    valid = false;
  }

  if (!data.category) {
    setFieldError("category", "Please select a problem category.");
    valid = false;
  }

  if (!data.location.trim()) {
    setFieldError("location", "Please enter the location or landmark.");
    valid = false;
  }

  if (!data.description.trim() || data.description.trim().length < 10) {
    setFieldError("description", "Please provide at least 10 characters describing the issue.");
    valid = false;
  }

  if (!data.reportDate) {
    setFieldError("reportDate", "Please select the reporting date.");
    valid = false;
  }

  return valid;
}

function buildWhatsAppUrl(complaint) {
  const waText = [
    "*JalSathi Official Water Complaint*",
    `ID: ${complaint.id}`,
    `Category: ${complaint.category}`,
    `Location: ${complaint.location}`,
    `Date: ${complaint.reportDate}`,
    `Name: ${complaint.userName}`,
    `Email: ${complaint.userEmail}`,
    `Phone: ${complaint.userPhone || "Not provided"}`,
    `Problem: ${complaint.description}`,
    complaint.photoName ? `Photo: ${complaint.photoName} (attach image in WhatsApp)` : "Photo: None"
  ].join("\n");

  const digitsOnly = String(OFFICIAL_WHATSAPP || "").replace(/\D/g, "");
  const encodedText = encodeURIComponent(waText);

  if (digitsOnly.length >= 10 && digitsOnly.length <= 15) {
    return `https://wa.me/${digitsOnly}?text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?text=${encodedText}`;
}

function triggerAutomaticWhatsApp(complaint) {
  const waUrl = buildWhatsAppUrl(complaint);
  const opened = window.open(waUrl, "_blank", "noopener,noreferrer");
  if (!opened) {
    window.location.href = waUrl;
  }
  return waUrl;
}

function setSubmittingState(isSubmitting) {
  const btn = document.getElementById("submitBtn");
  const btnText = document.getElementById("submitBtnText");
  const spinner = document.getElementById("submitSpinner");
  btn.disabled = isSubmitting;
  spinner.hidden = !isSubmitting;
  btnText.textContent = isSubmitting ? "Submitting..." : "Submit Complaint & Alert Team →";
}

function refreshAllViews() {
  renderStatsAndChart();
  renderRecentFeed();
  renderTable();

  const currentTrackId = document.getElementById("trackInput").value.trim();
  if (currentTrackId) {
    renderTrackResult(currentTrackId);
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const isDark = saved === "dark";
  document.body.classList.toggle("dark-mode", isDark);
  updateThemeButton(isDark);
}

function updateThemeButton(isDark) {
  document.getElementById("themeIcon").textContent = isDark ? "☀️" : "🌙";
  document.getElementById("themeLabel").textContent = isDark ? "Light" : "Dark";
}

function initIntroScreen() {
  const introEl = document.getElementById("introScreen");
  const startBtn = document.getElementById("startBtn");
  if (!introEl || !startBtn) return;

  document.body.classList.add("intro-open");

  startBtn.addEventListener("click", () => {
    introEl.classList.add("is-hidden");
    document.body.classList.remove("intro-open");
    setTimeout(() => {
      introEl.hidden = true;
    }, 300);
  });
}

async function seedDefaultComplaintsIfEmpty() {
  if (hasSeededDefaults) return;
  hasSeededDefaults = true;
  try {
    const snap = await getDocs(query(complaintsCol, limit(1)));
    if (snap.empty) {
      for (const item of DEFAULT_COMPLAINTS) {
        await setDoc(doc(db, "complaints", item.id), item);
      }
    }
  } catch (err) {
    console.error("Failed to seed initial complaints:", err);
  }
}

function startRealtimeComplaintsListener() {
  onSnapshot(
    complaintsCol,
    (snapshot) => {
      const items = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        items.push({
          ...data,
          id: data.id || docSnap.id
        });
      });
      complaints = sortComplaintsList(items);
      refreshAllViews();
    },
    (err) => {
      console.error("Firestore realtime listener error:", err);
    }
  );
}

function setupApp() {
  initTheme();
  initIntroScreen();
  refreshAllViews();
  startRealtimeComplaintsListener();
  seedDefaultComplaintsIfEmpty();

  const dateInput = document.getElementById("reportDate");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split("T")[0];
  }

  const navToggle = document.getElementById("navToggle");
  const mainNav = document.getElementById("mainNav");
  navToggle.addEventListener("click", () => {
    const open = mainNav.classList.toggle("open");
    navToggle.setAttribute("aria-expanded", String(open));
  });
  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("open");
      navToggle.setAttribute("aria-expanded", "false");
    });
  });

  document.getElementById("themeToggle").addEventListener("click", () => {
    const nextDark = !document.body.classList.contains("dark-mode");
    document.body.classList.toggle("dark-mode", nextDark);
    localStorage.setItem(THEME_KEY, nextDark ? "dark" : "light");
    updateThemeButton(nextDark);
  });

  const photoInput = document.getElementById("photo");
  const previewWrap = document.getElementById("photoPreviewWrap");
  const previewImg = document.getElementById("photoPreview");
  const removePhotoBtn = document.getElementById("removePhotoBtn");

  photoInput.addEventListener("change", () => {
    setFieldError("photo", "");
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;

    if (file.size > 750 * 1024) {
      setFieldError("photo", "Image must be 750 KB or smaller for dashboard saving.");
      photoInput.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      currentPhotoDataUrl = String(reader.result || "");
      currentPhotoFileName = file.name;
      previewImg.src = currentPhotoDataUrl;
      previewWrap.hidden = false;
    };
    reader.readAsDataURL(file);
  });

  removePhotoBtn.addEventListener("click", () => {
    photoInput.value = "";
    currentPhotoDataUrl = "";
    currentPhotoFileName = "";
    previewImg.src = "";
    previewWrap.hidden = true;
  });

  const form = document.getElementById("complaintForm");
  const banner = document.getElementById("submissionBanner");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const formData = {
      userName: document.getElementById("userName").value,
      userEmail: document.getElementById("userEmail").value,
      userPhone: document.getElementById("userPhone").value,
      category: document.getElementById("category").value,
      location: document.getElementById("location").value,
      description: document.getElementById("description").value,
      reportDate: document.getElementById("reportDate").value
    };

    if (!validateForm(formData)) return;

    const newComplaint = {
      id: generateComplaintId(),
      userName: formData.userName.trim(),
      userEmail: formData.userEmail.trim(),
      userPhone: formData.userPhone.trim(),
      category: formData.category,
      location: formData.location.trim(),
      description: formData.description.trim(),
      reportDate: formData.reportDate,
      status: "Pending",
      photoName: currentPhotoFileName,
      photoDataUrl: currentPhotoDataUrl,
      createdAt: Date.now()
    };

    setSubmittingState(true);
    banner.hidden = true;

    let savedToCloud = false;
    try {
      await setDoc(doc(db, "complaints", newComplaint.id), newComplaint);
      savedToCloud = true;
    } catch (cloudErr) {
      console.error("Firestore save error:", cloudErr);
    }

    const waUrl = buildWhatsAppUrl(newComplaint);
    const waLinkHtml = `<p style="margin:8px 0 0;"><a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn-link">Open WhatsApp Alert →</a></p>`;
    const photoNoteHtml = newComplaint.photoName
      ? `<p style="margin:6px 0 0;">Selected photo: <strong>${escapeHtml(newComplaint.photoName)}</strong>. Shown in Dashboard alongside all complaint details.</p>`
      : "";

    banner.className = savedToCloud ? "submission-banner" : "submission-banner warn";
    banner.innerHTML = savedToCloud
      ? `
        <strong>Complaint Submitted &amp; Saved to Cloud!</strong>
        <p style="margin:6px 0 0;">
          Your tracking ID is <code>${escapeHtml(newComplaint.id)}</code>. Opening WhatsApp with your report message...
        </p>
        ${photoNoteHtml}
        ${waLinkHtml}
      `
      : `
        <strong>Complaint ID <code>${escapeHtml(newComplaint.id)}</code> logged, but Cloud save needs attention.</strong>
        <p style="margin:6px 0 0;">Check Firestore rules or network connection. Opening WhatsApp with your report message...</p>
        ${photoNoteHtml}
        ${waLinkHtml}
      `;
    banner.hidden = false;

    form.reset();
    dateInput.value = new Date().toISOString().split("T")[0];
    currentPhotoDataUrl = "";
    currentPhotoFileName = "";
    previewImg.src = "";
    previewWrap.hidden = true;

    setSubmittingState(false);
    triggerAutomaticWhatsApp(newComplaint);
  });

  document.getElementById("trackForm").addEventListener("submit", (e) => {
    e.preventDefault();
    renderTrackResult(document.getElementById("trackInput").value);
  });

  document.getElementById("searchInput").addEventListener("input", renderTable);
  document.getElementById("filterCategory").addEventListener("change", renderTable);
  document.getElementById("filterStatus").addEventListener("change", renderTable);

  const modal = document.getElementById("detailModal");
  document.getElementById("closeModalBtn").addEventListener("click", () => {
    modal.hidden = true;
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.hidden = true;
  });

  document.querySelectorAll(".faq-question").forEach((btn) => {
    btn.addEventListener("click", () => {
      const expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!expanded));
      const answer = btn.nextElementSibling;
      if (answer) answer.hidden = expanded;
      const plus = btn.querySelector(".faq-plus");
      if (plus) plus.textContent = expanded ? "+" : "−";
    });
  });

  const backBtn = document.getElementById("backToTop");
  window.addEventListener("scroll", () => {
    backBtn.classList.toggle("visible", window.scrollY > 360);
  });
  backBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupApp);
} else {
  setupApp();
}
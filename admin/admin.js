/**
 * সুযোগ বার্তা — Admin Panel JS
 * Worker API-র সাথে কথা বলে। Token শুধু localStorage-এ থাকে।
 */
"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => { const d = document.createElement("div"); d.textContent = s ?? ""; return d.innerHTML; };
let API = localStorage.getItem("sb_api") || "";
let TOKEN = localStorage.getItem("sb_token") || "";

async function api(path, opts = {}) {
  const r = await fetch(API.replace(/\/$/, "") + path, {
    ...opts,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + TOKEN, ...(opts.headers || {}) },
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}
function showPanel() { $("#login").classList.add("hidden"); $("#panel").classList.remove("hidden"); $("#logout").classList.remove("hidden"); loadStats(); loadSettings(); }
$("#loginBtn").onclick = async () => {
  API = $("#apiUrl").value.trim(); TOKEN = $("#token").value.trim();
  try { await api("/api/admin/stats"); localStorage.setItem("sb_api", API); localStorage.setItem("sb_token", TOKEN); showPanel(); }
  catch (e) { $("#loginMsg").textContent = "❌ " + e.message + " — Worker URL / Token চেক করো"; }
};
$("#logout").onclick = () => { localStorage.removeItem("sb_token"); location.reload(); };
if (API) $("#apiUrl").value = API;
if (API && TOKEN) api("/api/admin/stats").then(showPanel).catch(() => {});

// Tabs
document.querySelectorAll("nav.tabs button").forEach((b) => b.onclick = () => {
  document.querySelectorAll("nav.tabs button").forEach((x) => x.classList.remove("active")); b.classList.add("active");
  ["dash", "comments", "tickets", "settings", "subs"].forEach((t) => $("#tab-" + t).classList.toggle("hidden", t !== b.dataset.tab));
  if (b.dataset.tab === "comments") loadComments();
  if (b.dataset.tab === "tickets") loadTickets();
  if (b.dataset.tab === "subs") loadSubs();
});

async function loadStats() {
  const { stats } = await api("/api/admin/stats");
  const labels = { pending_comments: "Pending কমেন্ট", total_comments: "মোট কমেন্ট", open_tickets: "Open টিকেট", total_tickets: "মোট টিকেট", subscribers: "সাবস্ক্রাইবার", reactions: "রিঅ্যাকশন" };
  $("#stats").innerHTML = Object.entries(stats).map(([k, v]) => `<div class="stat"><b>${v}</b>${labels[k] || k}</div>`).join("");
}

// Comments moderation
$("#commentStatus").onchange = loadComments;
async function loadComments() {
  const { comments } = await api("/api/admin/comments?status=" + $("#commentStatus").value);
  $("#commentList").innerHTML = comments.length ? comments.map((c) => `
    <div class="item"><b>${esc(c.name)}</b> <span class="meta">${esc(c.post_url)} · ${esc(c.created_at)}</span>
    <div>${esc(c.body)}</div>
    <button onclick="mod(${c.id},'approve')">Approve</button><button class="secondary" onclick="mod(${c.id},'hide')">Hide</button>
    <button class="secondary" onclick="mod(${c.id},'spam')">Spam</button><button class="danger" onclick="delComment(${c.id})">Delete</button>
    <button class="secondary" onclick="replyComment(${c.id})">↩ Admin Reply</button></div>`).join("") : "<p>কিছু নেই।</p>";
}
window.mod = async (id, action) => { await api("/api/admin/comments", { method: "PATCH", body: JSON.stringify({ id, action }) }); loadComments(); loadStats(); };
window.delComment = async (id) => { if (confirm("Delete করবে?")) { await api("/api/admin/comments/delete", { method: "POST", body: JSON.stringify({ id }) }); loadComments(); } };
window.replyComment = async (id) => { const body = prompt("Admin reply লেখো:"); if (body) { await api("/api/admin/comments", { method: "PATCH", body: JSON.stringify({ id, action: "reply", body }) }); alert("Reply প্রকাশিত হয়েছে (Approved হিসেবে)"); } };

// Support tickets
$("#ticketStatus").onchange = loadTickets;
async function loadTickets() {
  const { tickets } = await api("/api/admin/tickets?status=" + $("#ticketStatus").value);
  $("#ticketList").innerHTML = tickets.length ? tickets.map((t) => `
    <div class="item"><b>#${t.id} — ${esc(t.user_name)}</b> <span class="meta">${esc(t.contact || "")} · ${esc(t.post_url || "")} · ${esc(t.created_at)}</span>
    <div><b>${esc(t.subject || "")}</b> ${esc(t.question)}</div>
    <button onclick="replyTicket(${t.id})">↩ উত্তর দাও</button>
    <button class="secondary" onclick="ticketStatus(${t.id},'closed')">Close</button>
    <button class="secondary" onclick="viewThread(${t.id})">থ্রেড দেখো</button><div id="thread-${t.id}"></div></div>`).join("") : "<p>কিছু নেই।</p>";
}
window.replyTicket = async (id) => { const body = prompt("উত্তর লেখো:"); if (body) { await api("/api/admin/tickets/reply", { method: "POST", body: JSON.stringify({ ticket_id: id, body }) }); loadTickets(); } };
window.ticketStatus = async (id, status) => { await api("/api/admin/tickets/status", { method: "POST", body: JSON.stringify({ ticket_id: id, status }) }); loadTickets(); };
window.viewThread = async (id) => { const d = await api("/api/support/thread?ticket_id=" + id); $("#thread-" + id).innerHTML = d.replies.map((r) => `<div class="meta"><b>${esc(r.author)}:</b> ${esc(r.body)}</div>`).join(""); };

// Settings
const FIELDS = [["site_name","সাইটের নাম"],["tagline","ট্যাগলাইন"],["logo_url","লোগো URL"],["contact_email","যোগাযোগ ইমেইল"],["facebook_url","Facebook"],["youtube_url","YouTube"],["telegram_url","Telegram"],["breaking_text","ব্রেকিং টিকার টেক্সট"],["ga4_id","GA4 ID (G-...)"],["adsense_id","AdSense ID"],["comments_auto_approve","কমেন্ট Auto-approve (1=হ্যাঁ, 0=না)"],["support_faq","Support FAQ (JSON)"]];
async function loadSettings() {
  const { settings } = await api("/api/admin/settings");
  $("#settingsForm").innerHTML = FIELDS.map(([k, label]) => `<label>${label}</label>${k === "support_faq" || k === "tagline" ? `<textarea data-k="${k}" rows="3">${esc(settings[k] || "")}</textarea>` : `<input data-k="${k}" value="${esc(settings[k] || "")}">`}`).join("");
}
$("#saveSettings").onclick = async () => {
  const settings = {}; document.querySelectorAll("#settingsForm [data-k]").forEach((el) => settings[el.dataset.k] = el.value);
  await api("/api/admin/settings", { method: "PATCH", body: JSON.stringify({ settings }) });
  $("#settingsMsg").textContent = "✅ সেভ হয়েছে";
};

async function loadSubs() {
  const { subscribers } = await api("/api/admin/subscribers");
  $("#subList").innerHTML = subscribers.length ? subscribers.map((s) => `<div class="item">${esc(s.email)} <span class="meta">${esc(s.created_at)}</span></div>`).join("") : "<p>কেউ নেই।</p>";
}

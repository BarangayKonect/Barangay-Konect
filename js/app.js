// ======================================
// BARANGAY KONECT - MAIN APP (Supabase database)
// ======================================
let me;                                   // the signed-in person
let facilities = [], reservations = [], history = [], allUsers = [];

const $ = id => document.getElementById(id);
const isResident = () => me.role === "resident";
const canManageBookings = () => me.role !== "resident";
const ROLE_LABEL = { admin: "Administrator", staff: "Staff", resident: "Resident" };

const normReservation = r => ({
    ...r,
    code: "BK-" + (1000 + r.id),
    facilityId: r.facility_id,
    startTime: r.start_time.slice(0, 5),
    endTime: r.end_time.slice(0, 5),
    createdAt: new Date(r.created_at).getTime()
});

// ---------- data structures (DSAA) ----------
const reservationTable = new HashTable();   // Hash Table: booking id -> reservation, O(1) lookup
let pendingQueue = new Queue();             // Queue (FIFO): pending requests, oldest first
let slotIndex = new Map();                  // "facility|date" -> active bookings sorted by start time

function rebuildStructures() {
    reservationTable.clear();
    reservations.forEach(r => reservationTable.set(r.id, r));

    pendingQueue = new Queue();
    reservations
        .filter(r => r.status === "Pending")
        .sort((a, b) => a.createdAt - b.createdAt)
        .forEach(r => pendingQueue.enqueue(r));

    slotIndex = new Map();
    reservations
        .filter(r => ["Pending", "Approved"].includes(r.status))
        .forEach(r => {
            const key = r.facilityId + "|" + r.date;
            if (!slotIndex.has(key)) slotIndex.set(key, []);
            slotIndex.get(key).push(r);
        });
    slotIndex.forEach((list, key) => slotIndex.set(key, mergeSort(list, "startTime")));   // Merge Sort
}

// Conflict detection in O(log n): binary search finds where the new booking fits
// in the sorted list, then only its two neighbours can overlap with it.
function hasTimeConflict(facilityId, date, start, end) {
    const list = slotIndex.get(facilityId + "|" + date) || [];
    const i = upperBound(list, start, "startTime");     // first booking that starts AFTER `start`
    const before = list[i - 1], after = list[i];
    return Boolean((before && before.endTime > start) || (after && end > after.startTime));
}

// The database (row level security) already limits residents to their own reservations.
function visibleReservations() { return reservations; }

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, c =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
}

function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function formatDate(date) {
    if (!date) return "-";
    const parsed = new Date(date + "T00:00:00");
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

function getTodayString() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const getFacilityName = id => facilities.find(f => f.id === id)?.name || "Facility Removed";
const statusBadge = s => `<span class="status ${escapeHTML(s)}">${escapeHTML(s)}</span>`;

// Records who did what (shown in Activity History)
function logActivity(message) {
    db.from("activity").insert({ message: `[${me.username}] ${message}`, actor: me.username })
        .then(({ error }) => { if (error) console.error("Activity log failed:", error.message); });
}

// ---------- load everything from the database ----------
async function loadAll() {
    const jobs = [
        db.from("facilities").select("*").order("name"),
        db.from("reservations").select("*").order("created_at", { ascending: false })
    ];
    if (canManageBookings()) jobs.push(db.from("activity").select("*").order("created_at", { ascending: false }).limit(100));
    if (me.role === "admin") jobs.push(db.from("profiles").select("*").order("created_at"));

    const res = await Promise.all(jobs);
    if (res.some(r => r.error)) showToast("Could not reach the database. Check your connection.");

    facilities = res[0].data || [];
    reservations = (res[1].data || []).map(normReservation);
    let i = 2;
    if (canManageBookings()) history = res[i++].data || [];
    if (me.role === "admin") allUsers = res[i].data || [];
    rebuildStructures();
}

// ---------- navigation ----------
const TITLES = {
    dashboard: "Dashboard", reservations: "Reservations", "new-booking": "New Reservation",
    facilities: "Facilities", history: "Activity History", users: "User Accounts"
};

async function navigate(pageName) {
    if (!$(pageName)) return;
    if (!Auth.canAccess(pageName)) {
        showToast("You don't have permission to open that page.");
        return;
    }
    document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === pageName));
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.page === pageName));
    if (pageName === "new-booking") prefillBookingForm();
    $("page-title").textContent = isResident() && pageName === "reservations"
        ? "My Reservations" : (TITLES[pageName] || "Barangay Konect");

    renderAll();            // show what we already have
    await loadAll();        // then refresh from the database
    renderAll();
}

function renderAll() {
    renderDashboard();
    renderReservations();
    renderFacilityOptions();
    renderFacilities();
    renderHistory();
    if (typeof renderUsers === "function") renderUsers();
}

// ---------- dashboard ----------
function renderDashboard() {
    const mine = visibleReservations();
    $("total-count").textContent = mine.length;
    $("pending-count").textContent = mine.filter(r => r.status === "Pending").length;
    $("approved-count").textContent = mine.filter(r => r.status === "Approved").length;
    $("facility-count").textContent = facilities.length;

    const recent = [...mine].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
    $("dashboard-table").innerHTML = recent.length ? recent.map(r => `
        <tr>
            <td>${escapeHTML(r.code)}</td>
            <td>${escapeHTML(r.resident)}</td>
            <td>${escapeHTML(getFacilityName(r.facilityId))}</td>
            <td>${formatDate(r.date)}</td>
            <td>${statusBadge(r.status)}</td>
        </tr>`).join("")
        : `<tr><td colspan="5" class="empty">No reservations have been submitted yet.</td></tr>`;
}

// ---------- new reservation ----------
function prefillBookingForm() {
    if (!me || me.role !== "resident") return;
    const fill = (id, value) => { const el = $(id); if (el && !el.value) el.value = value || ""; };
    fill("resident-name", me.name);
    fill("contact-number", me.contact);
    fill("contact-email", me.email);
}

function renderFacilityOptions() {
    const select = $("facility-select");
    const current = select.value;
    select.innerHTML = facilities.length
        ? `<option value="">Select a facility</option>` + facilities.map(f =>
            `<option value="${escapeHTML(f.id)}">${escapeHTML(f.name)}</option>`).join("")
        : `<option value="">No facilities available</option>`;
    if (facilities.some(f => f.id === current)) select.value = current;
}

async function createBooking(event) {
    event.preventDefault();
    const v = id => $(id).value.trim();
    const resident = v("resident-name"), contact = v("contact-number"), email = v("contact-email");
    const facilityId = $("facility-select").value, date = $("booking-date").value;
    const startTime = $("start-time").value, endTime = $("end-time").value, purpose = v("booking-purpose");

    if (!resident || !contact || !facilityId || !date || !startTime || !endTime || !purpose)
        return showToast("Please complete all required fields.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showToast("Enter a valid email address.");
    if (date < getTodayString()) return showToast("Please select today or a future date.");
    if (startTime >= endTime) return showToast("End time must be later than start time.");

    // Admin/staff can book on behalf of a resident who has an account
    let ownerId = me.id;
    const forUser = $("booking-for-user")?.value.trim().toLowerCase();
    if (forUser && canManageBookings()) {
        const { data: owner } = await db.from("profiles").select("id")
            .eq("username", forUser).eq("role", "resident").eq("status", "active").maybeSingle();
        if (!owner) return showToast("No active resident account with that username.");
        ownerId = owner.id;
    }

    if (hasTimeConflict(facilityId, date, startTime, endTime))
        return showToast("This facility already has a booking during that time.");

    const button = event.submitter;
    if (button) button.disabled = true;
    const { data, error } = await db.from("reservations").insert({
        user_id: ownerId, resident, contact, email, facility_id: facilityId,
        date, start_time: startTime, end_time: endTime, purpose
    }).select().single();
    if (button) button.disabled = false;

    if (error) {
        return showToast(error.code === "23P01"
            ? "This facility already has a booking during that time."
            : "Could not submit: " + error.message);
    }

    const code = "BK-" + (1000 + data.id);
    logActivity(`New reservation submitted: ${code}`);
    $("booking-form").reset();
    prefillBookingForm();
    await loadAll();
    renderAll();
    showToast(`Reservation ${code} submitted successfully.`);
    navigate("reservations");
}

// ---------- reservations ----------
function renderReservations() {
    const search = $("search-bookings").value.toLowerCase().trim();
    const sortMode = $("sort-bookings").value;
    const filterStatus = $("filter-status").value;

    let records = visibleReservations().filter(r =>
        (r.code.toLowerCase().includes(search) || r.resident.toLowerCase().includes(search) ||
         getFacilityName(r.facilityId).toLowerCase().includes(search)) &&
        (filterStatus === "all" || r.status === filterStatus));

    if (sortMode === "newest") records.sort((a, b) => b.createdAt - a.createdAt);
    else if (sortMode === "oldest") records.sort((a, b) => a.createdAt - b.createdAt);
    else if (sortMode === "date-asc") records = mergeSort(records, "date");
    else if (sortMode === "date-desc") records = mergeSort(records, "date").reverse();

    $("reservation-table").innerHTML = records.length ? records.map(r => `
        <tr>
            <td>${escapeHTML(r.code)}</td>
            <td>${escapeHTML(r.resident)}</td>
            <td>${escapeHTML(getFacilityName(r.facilityId))}</td>
            <td>${formatDate(r.date)}</td>
            <td>${escapeHTML(r.startTime)} - ${escapeHTML(r.endTime)}</td>
            <td>${statusBadge(r.status)}</td>
            <td><div class="action-buttons">
                ${r.status === "Pending" && canManageBookings() ? `
                    <button class="success-btn" data-action="approve" data-id="${r.id}">Approve</button>
                    <button class="danger-btn" data-action="reject" data-id="${r.id}">Reject</button>` : ""}
                ${(isResident() && ["Pending", "Approved"].includes(r.status)) ||
                  (canManageBookings() && r.status === "Approved") ? `
                    <button class="danger-btn" data-action="cancel" data-id="${r.id}">Cancel</button>` : ""}
                ${r.status === "Approved" ? `<button class="success-btn" data-action="pass" data-id="${r.id}">Download Pass</button>` : ""}
                <button class="secondary-btn" data-action="details" data-id="${r.id}">View</button>
            </div></td>
        </tr>`).join("")
        : `<tr><td colspan="7" class="empty">No matching reservations found.</td></tr>`;
}

async function updateReservationStatus(id, status) {
    if (!canManageBookings()) return showToast("Only staff or the administrator can approve or reject requests.");
    const r = reservationTable.get(id);
    if (!r) return showToast("Reservation not found.");

    const { data, error } = await db.from("reservations").update({ status })
        .eq("id", id).eq("status", "Pending").select();
    if (error || !data?.length) return showToast("This reservation has already been processed.");

    logActivity(`Reservation ${r.code} was ${status.toLowerCase()}.`);
    sendStatusEmail({ ...normReservation(data[0]), id: r.code });   // email.js
    await loadAll();
    renderAll();
    showToast(`Reservation ${r.code} ${status.toLowerCase()}.`);
}

// Styled replacement for the browser's confirm() box. Use: if (!(await confirmDialog("..."))) return;
function confirmDialog(message, options = {}) {
    const { title = "Please confirm", okText = "Confirm", cancelText = "Cancel", danger = false } = options;

    return new Promise(resolve => {
        const modal = $("confirm-modal"), okBtn = $("confirm-ok"), cancelBtn = $("confirm-cancel");
        if (!modal || !okBtn || !cancelBtn) { resolve(window.confirm(message)); return; }

        $("confirm-title").textContent = title;
        $("confirm-message").textContent = message;
        okBtn.textContent = okText;
        cancelBtn.textContent = cancelText;
        okBtn.className = danger ? "danger-btn solid" : "primary-btn";

        const onOk = () => finish(true);
        const onCancel = () => finish(false);
        const onBackdrop = e => { if (e.target === modal) finish(false); };
        const onKey = e => { if (e.key === "Escape") finish(false); };

        function finish(result) {
            modal.hidden = true;
            okBtn.removeEventListener("click", onOk);
            cancelBtn.removeEventListener("click", onCancel);
            modal.removeEventListener("click", onBackdrop);
            document.removeEventListener("keydown", onKey);
            resolve(result);
        }

        okBtn.addEventListener("click", onOk);
        cancelBtn.addEventListener("click", onCancel);
        modal.addEventListener("click", onBackdrop);
        document.addEventListener("keydown", onKey);
        modal.hidden = false;
        (danger ? cancelBtn : okBtn).focus();
    });
}

async function cancelReservation(id) {
    const r = reservationTable.get(id);
    if (!r) return;
    const manager = canManageBookings();

    // Residents: Pending or Approved. Admin/staff: Approved (Pending ones use Reject).
    const allowed = manager ? ["Approved"] : ["Pending", "Approved"];
    if (!allowed.includes(r.status)) {
        return showToast(manager
            ? "Only approved reservations can be cancelled. Use Reject for pending ones."
            : "Only pending or approved reservations can be cancelled.");
    }
    if (!manager && r.date < getTodayString()) return showToast("This reservation date has already passed.");

    const message = manager
        ? `Cancel reservation ${r.code} for ${r.resident}? Use this when the resident did not attend or can no longer use the slot. The time slot will be released and this will be recorded in Activity History.`
        : r.status === "Approved"
            ? `Reservation ${r.code} was already approved. Cancel it anyway? The time slot will be released for other residents.`
            : `Cancel reservation ${r.code}? This cannot be undone.`;

    const sure = await confirmDialog(message, {
        title: "Cancel reservation", okText: "Yes, cancel it", cancelText: "Keep it", danger: true
    });
    if (!sure) return;

    const { data, error } = await db.from("reservations").update({ status: "Cancelled" })
        .eq("id", id).in("status", allowed).select();
    if (error || !data?.length) return showToast("Could not cancel this reservation.");

    logActivity(`Reservation ${r.code} (was ${r.status}) was cancelled by ${manager ? me.role : "the resident"}` +
        `${manager ? " (resident did not attend / slot released)" : ""}.`);
    await loadAll();
    renderAll();
    showToast(`Reservation ${r.code} cancelled.`);
}

function showReservationDetails(id) {
    const r = reservationTable.get(id);
    if (!r) return;
    const rows = [
        ["Booking ID", escapeHTML(r.code)], ["Status", statusBadge(r.status)],
        ["Resident", escapeHTML(r.resident)], ["Contact", escapeHTML(r.contact)],
        ["Email", escapeHTML(r.email || "-")], ["Facility", escapeHTML(getFacilityName(r.facilityId))],
        ["Date", escapeHTML(formatDate(r.date))], ["Time", `${escapeHTML(r.startTime)} - ${escapeHTML(r.endTime)}`],
        ["Purpose", escapeHTML(r.purpose)], ["Submitted", escapeHTML(new Date(r.createdAt).toLocaleString("en-PH"))]
    ];
    $("modal-body").innerHTML = rows.map(([label, value]) => `
        <div class="detail-row${label === "Purpose" ? " detail-wide" : ""}"><dt>${label}</dt><dd>${value}</dd></div>`).join("");
    $("modal").hidden = false;
    $("modal-ok").focus();
}

function closeModal() { $("modal").hidden = true; }

// ---------- facilities (admin) ----------
function renderFacilities() {
    const box = $("facility-list");
    box.innerHTML = facilities.length ? facilities.map(f => `
        <div class="facility-card">
            <h3>${escapeHTML(f.name)}</h3>
            <p>Location: ${escapeHTML(f.location)}</p>
            <p>Capacity: ${escapeHTML(f.capacity)} people</p>
            <button class="danger-btn" data-action="delete-facility" data-id="${escapeHTML(f.id)}">Remove Facility</button>
        </div>`).join("")
        : `<p class="empty">No facilities added yet.</p>`;
}

async function addFacility(event) {
    event.preventDefault();
    const name = $("facility-name").value.trim(), location = $("facility-location").value.trim();
    const capacity = Number($("facility-capacity").value);
    if (!name || !location || !Number.isInteger(capacity) || capacity < 1)
        return showToast("Enter valid facility information.");

    const { error } = await db.from("facilities").insert({ name, location, capacity });
    if (error) return showToast(error.code === "23505" ? "This facility already exists." : "Could not add: " + error.message);

    logActivity(`New facility added: ${name}`);
    $("facility-form").reset();
    await loadAll();
    renderAll();
    showToast("Facility added successfully.");
}

async function deleteFacility(id) {
    const f = facilities.find(x => x.id === id);
    if (!f) return;
    if (reservations.some(r => r.facilityId === id && ["Pending", "Approved"].includes(r.status)))
        return showToast("Cannot remove a facility with pending or approved bookings.");

    const sure = await confirmDialog(`Remove ${f.name}?`, { title: "Remove facility", okText: "Remove", danger: true });
    if (!sure) return;

    const { error } = await db.from("facilities").delete().eq("id", id);
    if (error) return showToast("Could not remove this facility.");
    logActivity(`Facility removed: ${f.name}`);
    await loadAll();
    renderAll();
    showToast("Facility removed.");
}

// ---------- activity history ----------
function renderHistory() {
    const box = $("history-list");
    if (!box) return;
    // Stack (LIFO): push oldest first, pop newest first
    const stack = new Stack();
    [...history].reverse().forEach(h => stack.push(h));
    const entries = [];
    while (!stack.isEmpty()) entries.push(stack.pop());

    box.innerHTML = entries.length ? entries.map(h => `
        <div class="history-entry">${escapeHTML(h.message)}
        <small>${escapeHTML(new Date(h.created_at).toLocaleString())}</small></div>`).join("")
        : `<p class="empty">No activity recorded yet.</p>`;
}

async function clearHistory() {
    const sure = await confirmDialog("Clear all activity history?", { title: "Clear history", okText: "Clear", danger: true });
    if (!sure) return;
    const { error } = await db.from("activity").delete().gte("id", 0);
    if (error) return showToast("Could not clear the history.");
    await loadAll();
    renderHistory();
    showToast("Activity history cleared.");
}

// ---------- start ----------
window.appReady = (async () => {
    me = await Auth.requireLogin();
    if (!me) return new Promise(() => {});          // redirected to the login page

    $("user-name").textContent = `${me.name} · ${ROLE_LABEL[me.role]}`;
    document.querySelectorAll("[data-roles]").forEach(el => {
        if (!el.dataset.roles.split(",").includes(me.role)) el.remove();
    });

    const on = (id, evt, fn) => $(id)?.addEventListener(evt, fn);
    document.querySelectorAll(".nav-btn").forEach(b => b.addEventListener("click", () => navigate(b.dataset.page)));
    on("logout-btn", "click", async () => {
        const sure = await confirmDialog("Are you sure you want to log out of Barangay Konect?",
            { title: "Log out", okText: "Log out" });
        if (sure) Auth.logout();
    });
    on("booking-form", "submit", createBooking);
    on("facility-form", "submit", addFacility);
    on("search-bookings", "input", renderReservations);
    on("sort-bookings", "change", renderReservations);
    on("filter-status", "change", renderReservations);
    on("clear-history", "click", clearHistory);
    on("modal-close", "click", closeModal);
    on("modal-ok", "click", closeModal);
    on("modal", "click", e => { if (e.target === $("modal")) closeModal(); });

    on("reservation-table", "click", e => {
        const b = e.target.closest("button[data-action]");
        if (!b) return;
        const id = Number(b.dataset.id);
        if (b.dataset.action === "approve") updateReservationStatus(id, "Approved");
        if (b.dataset.action === "reject") updateReservationStatus(id, "Rejected");
        if (b.dataset.action === "cancel") cancelReservation(id);
        if (b.dataset.action === "details") showReservationDetails(id);
        if (b.dataset.action === "pass") downloadReservationPass(id);
    });
    on("facility-list", "click", e => {
        const b = e.target.closest('button[data-action="delete-facility"]');
        if (b) deleteFacility(b.dataset.id);
    });

    await loadAll();
    prefillBookingForm();
    renderAll();
    return me;
})();
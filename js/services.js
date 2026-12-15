// ======================================================
// COMMUNITY SERVICES (Supabase database):
// Announcements, Document Requests, Complaints and Concerns.
// Load LAST (after app.js and users.js, with defer).
// ======================================================
(async () => {
    await window.appReady;
    if (!me) return;

    const isStaff = () => me.role !== "resident";
    const isAdmin = () => me.role === "admin";
    const esc = v => escapeHTML(v);
    const toast = m => showToast(m);
    const cls = s => String(s).replace(/\s+/g, "");
    const badge = s => `<span class="status ${cls(s)}">${esc(s)}</span>`;
    const fmt = ts => new Date(ts).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
    const fmtFull = ts => new Date(ts).toLocaleString("en-PH");
    const log = msg => logActivity(msg);

    // ---------- data (read from the database) ----------
    let store = { announcements: [], documents: [], complaints: [] };
    const stamp = (r, prefix) => ({ ...r, code: prefix ? `${prefix}-${1000 + r.id}` : r.id, createdAt: new Date(r.created_at).getTime() });

    async function refresh() {
        const [a, d, c] = await Promise.all([
            db.from("announcements").select("*"),
            db.from("document_requests").select("*"),
            db.from("complaints").select("*")
        ]);
        if (a.error || d.error || c.error) toast("Could not load community services.");
        store.announcements = (a.data || []).map(r => stamp(r, ""));
        store.documents = (d.data || []).map(r => stamp(r, "DOC"));
        store.complaints = (c.data || []).map(r => stamp(r, "CMP"));
    }

    // ---------- settings ----------
    const DOC_TYPES = ["Barangay Clearance", "Certificate of Residency", "Certificate of Indigency", "Business Clearance", "Barangay ID"];
    const COMPLAINT_CATS = ["Noise", "Garbage / Sanitation", "Street Light / Road", "Flooding / Drainage", "Peace and Order / Dispute", "Other"];
    const ANN_CATS = ["General", "Event", "Health", "Emergency"];

    const KINDS = {
        documents: {
            table: "document_requests", title: "Document Request", first: "Pending", canCancel: true,
            statuses: ["Pending", "Processing", "Ready for pickup", "Rejected", "Cancelled"],
            heads: ["Request ID", "Resident", "Document", "Requested", "Status"],
            cells: r => [esc(r.code), esc(r.resident), esc(r.type), fmt(r.createdAt), badge(r.status)],
            fields: r => [["Request ID", r.code], ["Resident", r.resident], ["Contact", r.contact], ["Document", r.type],
                ["Purpose", r.purpose, 1], ["Preferred pickup", r.pickup ? fmt(r.pickup + "T00:00:00") : "-"],
                ["Requested", fmtFull(r.createdAt)], ["Status", r.status]]
        },
        complaints: {
            table: "complaints", title: "Complaint", first: "Received", canCancel: false,
            statuses: ["Received", "In Progress", "Resolved", "Rejected"],
            heads: ["Report ID", "Resident", "Category", "Location", "Filed", "Status"],
            cells: r => [esc(r.code), esc(r.resident), esc(r.category), esc(r.location), fmt(r.createdAt), badge(r.status)],
            fields: r => [["Report ID", r.code], ["Resident", r.resident], ["Contact", r.contact], ["Category", r.category],
                ["Location", r.location, 1], ["Details", r.description, 1], ["Filed", fmtFull(r.createdAt)], ["Status", r.status]]
        }
    };

    // ---------- inject styles ----------
    const style = document.createElement("style");
    style.textContent = `
    .svc-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:17px;margin-bottom:23px}
    .svc-card{background:var(--card-bg);border:1px solid var(--card-border);border-radius:12px;padding:20px;text-align:left;display:grid;gap:6px;transition:.2s}
    .svc-card:hover{transform:translateY(-2px);box-shadow:0 6px 18px #14243b22}
    .svc-card .ico{font-size:26px}.svc-card b{font-size:15px;color:var(--text)}.svc-card small{font-size:12px;color:var(--text)}
    .ann-card{padding:16px;border:1px solid var(--card-border);border-left:4px solid var(--primary);border-radius:10px;background:var(--card-bg);margin-bottom:12px}
    .ann-card.Emergency{border-left-color:var(--accent);background:#fff5f5}
    .ann-card h4{font-size:15px;margin-bottom:6px}.ann-card p{font-size:13px;line-height:1.5;white-space:pre-wrap}
    .ann-meta{font-size:11px;margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
    .ann-meta button{padding:6px 10px;font-size:11px}
    .pin{background:var(--highlight);padding:2px 8px;border-radius:20px;font-size:10px;font-weight:bold}
    .status.Processing,.status.InProgress{background:#dbeafe;color:#1e4fa3}
    .status.Readyforpickup,.status.Resolved{background:#dcf6e8;color:#167b47}
    .status.Received{background:#edf0f5;color:#46566c}
    .check-row{display:flex;align-items:center;gap:8px;font-size:13px}.check-row input{width:auto}
    @media(max-width:1100px){.svc-grid{grid-template-columns:repeat(2,1fr)}}
    @media(max-width:750px){.svc-grid{grid-template-columns:1fr}}`;
    document.head.appendChild(style);

    // ---------- sidebar buttons and rebrand ----------
    const SVC_TITLES = { announcements: "Announcements", documents: "Document Requests", complaints: "Complaints & Concerns" };
    document.querySelector('.nav-btn[data-page="new-booking"]').insertAdjacentHTML("afterend", `
        <button class="nav-btn" data-page="announcements">✦ Announcements</button>
        <button class="nav-btn" data-page="documents">▤ Document Requests</button>
        <button class="nav-btn" data-page="complaints">⚑ Complaints</button>`);
    Object.keys(SVC_TITLES).forEach(p => document.querySelector(`.nav-btn[data-page="${p}"]`)
        .addEventListener("click", () => navigate(p)));

    document.title = "Barangay Konect | Community Services";
    const sub = document.querySelector(".brand small"); if (sub) sub.textContent = "Community Services";
    const tp = document.querySelector(".topbar p"); if (tp) tp.textContent = "Barangay community services portal";
    const wp = document.querySelector(".welcome p");
    if (wp) wp.textContent = "Reserve facilities, request documents, report concerns, and stay informed.";

    // ---------- inject pages ----------
    const opts = arr => arr.map(o => `<option>${o}</option>`).join("");
    const listPanel = kind => {
        const K = KINDS[kind];
        return `<div class="panel">
            <div class="panel-heading"><div><h3 id="${kind}-title"></h3><p id="${kind}-sub"></p></div></div>
            <div class="toolbar">
                <input type="search" id="${kind}-search" placeholder="Search...">
                <select id="${kind}-filter"><option value="all">All Statuses</option>${opts(K.statuses)}</select>
            </div>
            <div class="table-wrap"><table>
                <thead><tr>${K.heads.concat("Actions").map(h => `<th>${h}</th>`).join("")}</tr></thead>
                <tbody id="${kind}-body"></tbody></table></div></div>`;
    };

    $("dashboard").querySelector(".welcome").insertAdjacentHTML("afterend", `<div id="svc-dashboard"></div>`);

    document.querySelector("main footer").insertAdjacentHTML("beforebegin", `
    <section class="page" id="announcements">
        <div class="panel form-panel" id="ann-form-panel" hidden>
            <div class="panel-heading"><div><h3>Post an Announcement</h3><p>Visible to every resident and staff member.</p></div></div>
            <form id="ann-form"><div class="form-grid">
                <div class="form-group"><label>Title</label><input type="text" id="ann-title" required></div>
                <div class="form-group"><label>Category</label><select id="ann-cat">${opts(ANN_CATS)}</select></div>
                <div class="form-group full-width"><label>Message</label><textarea id="ann-body" rows="4" required></textarea></div>
                <label class="check-row full-width"><input type="checkbox" id="ann-pin"> Pin to the top</label>
            </div><div class="form-actions"><button type="submit" class="primary-btn">Post Announcement</button></div></form>
        </div>
        <div class="panel"><div class="panel-heading"><div><h3>Barangay Announcements</h3>
            <p>News, events, health notices, and emergency alerts.</p></div></div><div id="ann-list"></div></div>
    </section>

    <section class="page" id="documents">
        <div class="panel form-panel" id="documents-form-panel" hidden>
            <div class="panel-heading"><div><h3>Request a Document</h3><p>Choose the document you need. Barangay staff will process it.</p></div></div>
            <form id="documents-form"><div class="form-grid">
                <div class="form-group"><label>Document Type</label><select id="doc-type" required>${opts(DOC_TYPES)}</select></div>
                <div class="form-group"><label>Contact Number</label><input type="tel" id="doc-contact" required></div>
                <div class="form-group"><label>Preferred Pickup Date (optional)</label><input type="date" id="doc-pickup"></div>
                <div class="form-group full-width"><label>Purpose</label>
                    <textarea id="doc-purpose" rows="3" placeholder="Example: job application, school enrollment, scholarship" required></textarea></div>
            </div><div class="form-actions"><button type="submit" class="primary-btn">Submit Request</button></div></form>
        </div>
        ${listPanel("documents")}
    </section>

    <section class="page" id="complaints">
        <div class="panel form-panel" id="complaints-form-panel" hidden>
            <div class="panel-heading"><div><h3>Report a Concern</h3><p>Tell the barangay about a problem in your community.</p></div></div>
            <form id="complaints-form"><div class="form-grid">
                <div class="form-group"><label>Category</label><select id="cmp-cat" required>${opts(COMPLAINT_CATS)}</select></div>
                <div class="form-group"><label>Contact Number</label><input type="tel" id="cmp-contact" required></div>
                <div class="form-group full-width"><label>Location</label>
                    <input type="text" id="cmp-location" placeholder="Street, purok, or landmark" required></div>
                <div class="form-group full-width"><label>Details</label>
                    <textarea id="cmp-desc" rows="4" placeholder="Describe what happened or what needs fixing" required></textarea></div>
            </div><div class="form-actions"><button type="submit" class="primary-btn">Submit Report</button></div></form>
        </div>
        ${listPanel("complaints")}
    </section>`);

    // ---------- details popup ----------
    const modal = document.createElement("div");
    modal.className = "modal"; modal.hidden = true;
    modal.innerHTML = `<div class="modal-card">
        <div class="modal-head"><div><h3 id="svc-m-title"></h3><p id="svc-m-sub"></p></div>
        <button class="modal-x" data-close aria-label="Close">×</button></div>
        <dl class="detail-list" id="svc-m-list"></dl><div id="svc-m-actions"></div></div>`;
    document.body.appendChild(modal);
    let current = null;
    const closeSvcModal = () => { modal.hidden = true; current = null; };

    function openDetail(kind, id) {
        const K = KINDS[kind], r = store[kind].find(x => x.id === id);
        if (!r) return;
        current = { kind, id };
        $("svc-m-title").textContent = `${K.title} ${r.code}`;
        $("svc-m-sub").innerHTML = badge(r.status);
        $("svc-m-list").innerHTML = K.fields(r).concat([["Staff note", r.note || "-", 1]]).map(([k, v, wide]) =>
            `<div class="detail-row ${wide ? "detail-wide" : ""}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");

        let actions = `<div class="form-actions"><button class="secondary-btn" data-close>Close</button></div>`;
        if (isStaff() && r.status !== "Cancelled") {
            actions = `<div class="form-group" style="margin-top:18px"><label>Update status</label>
                <select id="svc-m-status">${K.statuses.filter(s => s !== "Cancelled").map(s =>
                    `<option ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
                <div class="form-group" style="margin-top:12px"><label>Note to the resident (optional)</label>
                <textarea id="svc-m-note" rows="3">${esc(r.note || "")}</textarea></div>
                <div class="form-actions"><button class="secondary-btn" data-close>Close</button>
                <button class="primary-btn" data-save>Save</button></div>`;
        } else if (!isStaff() && K.canCancel && r.status === K.first) {
            actions = `<div class="form-actions"><button class="secondary-btn" data-close>Close</button>
                <button class="danger-btn" data-cancel>Cancel request</button></div>`;
        }
        $("svc-m-actions").innerHTML = actions;
        modal.hidden = false;
    }

    async function afterChange() { await refresh(); renderServices(); }

    modal.addEventListener("click", async e => {
        if (e.target === modal || e.target.closest("[data-close]")) return closeSvcModal();
        if (!current) return;
        const K = KINDS[current.kind], r = store[current.kind].find(x => x.id === current.id);

        if (e.target.closest("[data-save]")) {
            const status = $("svc-m-status").value, note = $("svc-m-note").value.trim();
            if (status !== r.status || note !== (r.note || "")) {
                const { error } = await db.from(K.table)
                    .update({ status, note, updated_at: new Date().toISOString() }).eq("id", r.id);
                if (error) return toast("Could not save the update.");
                log(`${K.title} ${r.code} marked ${status.toLowerCase()}.`);
                toast(`${r.code} updated.`);
            }
            closeSvcModal(); await afterChange();
        }
        if (e.target.closest("[data-cancel]")) {
            const sure = await confirmDialog("Cancel this request?", { title: "Cancel request", okText: "Cancel request", danger: true });
            if (!sure) return;
            const { error } = await db.from(K.table)
                .update({ status: "Cancelled", updated_at: new Date().toISOString() }).eq("id", r.id).eq("status", "Pending");
            if (error) return toast("Could not cancel this request.");
            log(`${K.title} ${r.code} was cancelled by the resident.`);
            toast(`${r.code} cancelled.`); closeSvcModal(); await afterChange();
        }
    });

    // ---------- rendering ----------
    const sortedAnn = () => [...store.announcements].sort((a, b) => (b.pinned - a.pinned) || (b.createdAt - a.createdAt));

    const annCard = (a, actions) => `<article class="ann-card ${esc(a.category)}">
        <h4>${a.pinned ? '<span class="pin">PINNED</span> ' : ""}${esc(a.title)}</h4><p>${esc(a.body)}</p>
        <div class="ann-meta"><span>${esc(a.category)}</span><span>${fmt(a.createdAt)}</span><span>by ${esc(a.author)}</span>
        ${actions && isAdmin() ? `<button class="secondary-btn" data-ann="pin" data-id="${a.id}">${a.pinned ? "Unpin" : "Pin"}</button>
        <button class="danger-btn" data-ann="del" data-id="${a.id}">Delete</button>` : ""}</div></article>`;

    function renderDashboardExtras() {
        const host = $("svc-dashboard");
        if (!host) return;
        const label = n => isStaff() ? `${n} waiting` : `${n} active`;
        const res = visibleReservations().filter(r => r.status === "Pending").length;
        const docs = store.documents.filter(r => r.status === "Pending").length;
        const cmp = store.complaints.filter(r => ["Received", "In Progress"].includes(r.status)).length;
        const cards = [
            ["new-booking", "▤", "Reserve a Facility", label(res)],
            ["documents", "✎", "Request a Document", label(docs)],
            ["complaints", "⚑", "Report a Concern", label(cmp)],
            ["announcements", "✦", "Announcements", `${store.announcements.length} posted`]
        ];
        host.innerHTML = `<div class="svc-grid">${cards.map(([go, ico, t, s]) =>
            `<button class="svc-card" data-go="${go}"><span class="ico">${ico}</span><b>${t}</b><small>${s}</small></button>`).join("")}</div>
            <div class="panel"><div class="panel-heading"><div><h3>Latest Announcements</h3><p>Stay informed about your barangay.</p></div>
            <button class="secondary-btn" data-go="announcements">View All</button></div>
            ${sortedAnn().slice(0, 3).map(a => annCard(a, false)).join("") || `<p class="empty">No announcements yet.</p>`}</div>`;
    }

    function renderTable(kind) {
        const K = KINDS[kind];
        $(`${kind}-form-panel`).hidden = isStaff();
        $(`${kind}-title`).textContent = isStaff() ? `All ${K.title}s` : `My ${K.title}s`;
        $(`${kind}-sub`).textContent = isStaff() ? "Review each one and update its status." : "Track the status of what you submitted.";
        const q = $(`${kind}-search`).value.toLowerCase().trim(), f = $(`${kind}-filter`).value;
        const rows = store[kind]
            .filter(r => (f === "all" || r.status === f) && Object.values(r).join(" ").toLowerCase().includes(q))
            .sort((a, b) => b.createdAt - a.createdAt);
        $(`${kind}-body`).innerHTML = rows.length ? rows.map(r => `<tr>${K.cells(r).map(c => `<td>${c}</td>`).join("")}
            <td><button class="secondary-btn" data-kind="${kind}" data-id="${r.id}">${isStaff() ? "Manage" : "View"}</button></td></tr>`).join("")
            : `<tr><td colspan="${K.heads.length + 1}" class="empty">Nothing here yet.</td></tr>`;
    }

    function renderServices() {
        renderDashboardExtras();
        $("ann-form-panel").hidden = !isAdmin();
        $("ann-list").innerHTML = sortedAnn().map(a => annCard(a, true)).join("") || `<p class="empty">No announcements yet.</p>`;
        renderTable("documents");
        renderTable("complaints");
        if (!isStaff()) {
            if (!$("doc-contact").value) $("doc-contact").value = me.contact || "";
            if (!$("cmp-contact").value) $("cmp-contact").value = me.contact || "";
        }
    }

    // ---------- actions ----------
    document.addEventListener("click", e => {
        const go = e.target.closest("[data-go]");
        if (go) navigate(go.dataset.go);
        const row = e.target.closest("button[data-kind]");
        if (row) openDetail(row.dataset.kind, Number(row.dataset.id));
    });
    ["documents", "complaints"].forEach(k => {
        $(`${k}-search`).addEventListener("input", () => renderTable(k));
        $(`${k}-filter`).addEventListener("change", () => renderTable(k));
    });

    async function submitRequest(kind, e) {
        e.preventDefault();
        if (isStaff()) return;
        const K = KINDS[kind];
        let rec;
        if (kind === "documents") {
            rec = { type: $("doc-type").value, contact: $("doc-contact").value.trim(),
                pickup: $("doc-pickup").value || null, purpose: $("doc-purpose").value.trim() };
            if (!rec.contact || !rec.purpose) return toast("Please complete all required fields.");
            if (rec.pickup && rec.pickup < getTodayString()) return toast("Pickup date must be today or later.");
        } else {
            rec = { category: $("cmp-cat").value, contact: $("cmp-contact").value.trim(),
                location: $("cmp-location").value.trim(), description: $("cmp-desc").value.trim() };
            if (!rec.contact || !rec.location || !rec.description) return toast("Please complete all required fields.");
        }
        rec.resident = me.name;
        const button = e.submitter; if (button) button.disabled = true;
        const { data, error } = await db.from(K.table).insert(rec).select().single();
        if (button) button.disabled = false;
        if (error) return toast("Could not submit: " + error.message);

        const code = `${kind === "documents" ? "DOC" : "CMP"}-${1000 + data.id}`;
        log(`New ${K.title.toLowerCase()} submitted: ${code}`);
        e.target.reset(); await afterChange();
        toast(`${code} submitted successfully.`);
    }
    $("documents-form").addEventListener("submit", e => submitRequest("documents", e));
    $("complaints-form").addEventListener("submit", e => submitRequest("complaints", e));

    $("ann-form").addEventListener("submit", async e => {
        e.preventDefault();
        if (!isAdmin()) return;
        const a = { title: $("ann-title").value.trim(), category: $("ann-cat").value,
            body: $("ann-body").value.trim(), pinned: $("ann-pin").checked, author: me.name };
        if (!a.title || !a.body) return toast("Please enter a title and message.");
        const { error } = await db.from("announcements").insert(a);
        if (error) return toast("Could not post: " + error.message);
        log(`Announcement posted: ${a.title}`);
        e.target.reset(); await afterChange(); toast("Announcement posted.");
    });

    $("ann-list").addEventListener("click", async e => {
        const b = e.target.closest("button[data-ann]");
        if (!b || !isAdmin()) return;
        const a = store.announcements.find(x => x.id === Number(b.dataset.id));
        if (!a) return;
        if (b.dataset.ann === "pin") {
            await db.from("announcements").update({ pinned: !a.pinned }).eq("id", a.id);
            return afterChange();
        }
        const sure = await confirmDialog(`Delete "${a.title}"?`, { title: "Delete announcement", okText: "Delete", danger: true });
        if (!sure) return;
        const { error } = await db.from("announcements").delete().eq("id", a.id);
        if (error) return toast("Could not delete the announcement.");
        log(`Announcement deleted: ${a.title}`);
        await afterChange(); toast("Announcement deleted.");
    });

    // ---------- hook into the existing navigation ----------
    const baseNavigate = window.navigate;
    window.navigate = async function (page) {
        const base = baseNavigate(page);
        if (SVC_TITLES[page]) $("page-title").textContent = SVC_TITLES[page];
        await refresh();
        renderServices();
        await base;
    };

    await refresh();
    renderServices();
})();
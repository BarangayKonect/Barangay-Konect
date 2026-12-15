// ======================================
// USER ACCOUNTS PAGE (administrator only)
// Load AFTER app.js (with defer).
// ======================================
(async () => {
    await window.appReady;
    if (!me || me.role !== "admin") return;

    window.renderUsers = function () {
        const tbody = $("user-table");
        if (!tbody) return;
        tbody.innerHTML = allUsers.map(u => {
            const self = u.id === me.id;
            const badge = { active: "Approved", pending: "Pending", disabled: "Rejected" }[u.status];
            const id = escapeHTML(u.id);
            const roleCell = self ? ROLE_LABEL[u.role] : `<select data-role-for="${id}">
                ${["resident", "staff", "admin"].map(r =>
                    `<option value="${r}" ${u.role === r ? "selected" : ""}>${ROLE_LABEL[r]}</option>`).join("")}</select>`;
            const actions = self ? "<em>You</em>" : `
                ${u.status === "pending" ? `<button class="success-btn" data-act="active" data-id="${id}">Approve</button>
                    <button class="danger-btn" data-act="disabled" data-id="${id}">Reject</button>` : ""}
                ${u.status === "active" ? `<button class="secondary-btn" data-act="disabled" data-id="${id}">Disable</button>` : ""}
                ${u.status === "disabled" ? `<button class="success-btn" data-act="active" data-id="${id}">Enable</button>` : ""}`;
            return `<tr>
                <td>${escapeHTML(u.full_name)}</td><td>${escapeHTML(u.username)}</td><td>${escapeHTML(u.email)}</td>
                <td>${roleCell}</td>
                <td><span class="status ${badge}">${escapeHTML(u.status)}</span></td>
                <td><div class="action-buttons">${actions}</div></td></tr>`;
        }).join("");
    };

    async function updateUser(id, changes, message) {
        const target = allUsers.find(u => u.id === id);
        if (!target || id === me.id) return showToast("You cannot change your own account.");
        const { error } = await db.from("profiles").update(changes).eq("id", id);
        if (error) return showToast("Could not update the account.");
        logActivity(`${message} (${target.username}).`);
        await loadAll();
        renderUsers();
        showToast("Account updated.");
    }

    $("user-table").addEventListener("click", e => {
        const b = e.target.closest("button[data-act]");
        if (!b) return;
        const word = { active: "Account approved/enabled", disabled: "Account disabled/rejected" }[b.dataset.act];
        updateUser(b.dataset.id, { status: b.dataset.act }, word);
    });

    $("user-table").addEventListener("change", e => {
        const s = e.target.closest("select[data-role-for]");
        if (s) updateUser(s.dataset.roleFor, { role: s.value }, `Role changed to ${s.value}`);
    });

    renderUsers();
})();
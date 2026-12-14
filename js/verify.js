// ======================================
// VERIFY RESERVATION (staff and administrator only)
// Type a booking code or scan the QR code on a resident's pass.
// Load AFTER app.js (with defer).
// ======================================
(async () => {
    await window.appReady;
    if (!me || me.role === "resident") return;

    TITLES.verify = "Verify Reservation";

    // ---------- menu button + page ----------
    document.querySelector('.nav-btn[data-page="reservations"]').insertAdjacentHTML("afterend",
        `<button class="nav-btn" data-page="verify">✔ Verify Reservation</button>`);
    document.querySelector('.nav-btn[data-page="verify"]')
        .addEventListener("click", () => navigate("verify"));

    document.querySelector("main").insertAdjacentHTML("beforeend", `
        <section class="page" id="verify">
            <div class="panel form-panel">
                <div class="panel-heading">
                    <div>
                        <h3>Verify Reservation</h3>
                        <p>Type the booking code from the resident's pass, or scan its QR code.</p>
                    </div>
                </div>
                <form id="verify-form" class="toolbar">
                    <input id="verify-code" placeholder="Booking code (example: BK-1001)" autocomplete="off">
                    <button type="submit" class="primary-btn">Verify</button>
                    <button type="button" class="secondary-btn" id="verify-scan">Scan QR</button>
                </form>
                <div id="verify-reader" hidden style="max-width:340px;margin-bottom:18px"></div>
                <div id="verify-result"></div>
            </div>
        </section>`);

    const result = document.getElementById("verify-result");
    const input = document.getElementById("verify-code");
    const scanBtn = document.getElementById("verify-scan");
    const reader = document.getElementById("verify-reader");

    // "1001", "bk1001" or a whole scanned QR text -> "BK-1001"
    function toCode(text) {
        const m = String(text || "").match(/(?:BK-?)?(\d{4,})/i);
        return m ? "BK-" + m[1] : null;
    }

    function show(kind, title, message, r) {
        const colors = {
            ok:   ["#dcf6e8", "#167b47", "✔"],
            warn: ["#fff2d7", "#a66c08", "!"],
            bad:  ["#ffe2e2", "#b33333", "✖"]
        }[kind];
        const row = (label, value) =>
            `<div class="detail-row"><dt>${label}</dt><dd>${escapeHTML(value || "-")}</dd></div>`;
        result.innerHTML = `
            <div style="background:${colors[0]};color:${colors[1]};border-radius:10px;padding:18px;margin-bottom:16px">
                <div style="font-size:20px;font-weight:bold">${colors[2]} ${escapeHTML(title)}</div>
                <div style="font-size:13px;margin-top:6px">${escapeHTML(message)}</div>
            </div>
            ${r ? `<dl class="detail-list">
                ${row("Booking code", r.code)}
                ${row("Status", r.status)}
                ${row("Resident", r.resident)}
                ${row("Contact", r.contact)}
                ${row("Facility", getFacilityName(r.facilityId))}
                ${row("Date", formatDate(r.date))}
                ${row("Time", r.startTime + " - " + r.endTime)}
                ${row("Purpose", r.purpose)}
            </dl>` : ""}`;
    }

    async function verify(text) {
        const code = toCode(text);
        if (!code) return show("bad", "Enter a booking code", "Example: BK-1001");
        input.value = code;
        show("warn", "Checking...", "Looking up " + code);
        await loadAll();                                   // get the latest data first
        const r = reservations.find(x => x.code === code);

        if (!r) return show("bad", "Not found", `No reservation exists with the code ${code}.`);
        if (r.status === "Approved") {
            return r.date < getTodayString()
                ? show("warn", "Approved, but the date has passed",
                    "This reservation was approved, but its date is already over.", r)
                : show("ok", "VALID - Approved", "This reservation is approved.", r);
        }
        if (r.status === "Pending")
            return show("bad", "Not valid yet", "This reservation is still waiting for approval.", r);
        show("bad", "Not valid", `This reservation was ${r.status.toLowerCase()}.`, r);
    }

    document.getElementById("verify-form").addEventListener("submit", e => {
        e.preventDefault();
        verify(input.value);
    });

    // ---------- QR scanner (library loads only when "Scan QR" is clicked) ----------
    let scanner = null;

    function loadScannerLib() {
        if (window.Html5Qrcode) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js";
            s.onload = resolve;
            s.onerror = () => reject(new Error("load failed"));
            document.head.appendChild(s);
        });
    }

    async function stopScan() {
        reader.hidden = true;
        scanBtn.textContent = "Scan QR";
        if (scanner) {
            try { await scanner.stop(); scanner.clear(); } catch (e) { /* already stopped */ }
            scanner = null;
        }
    }

    scanBtn.addEventListener("click", async () => {
        if (scanner) return stopScan();
        try {
            await loadScannerLib();
            reader.hidden = false;
            scanBtn.textContent = "Stop scanning";
            scanner = new Html5Qrcode("verify-reader");
            await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 },
                async text => { await stopScan(); verify(text); }, () => {});
        } catch (error) {
            console.error("Scanner error:", error);
            await stopScan();
            showToast("Could not start the camera. Allow camera access, or type the code instead.");
        }
    });

    // stop the camera when leaving the page
    document.querySelectorAll(".nav-btn").forEach(b =>
        b.addEventListener("click", () => { if (b.dataset.page !== "verify") stopScan(); }));
})();
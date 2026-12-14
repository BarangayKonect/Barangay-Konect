// ======================================
// RESERVATION PASS (downloadable PDF with QR code)
// Needs jsPDF + qrcode-generator (loaded in dashboard.html).
// ======================================
function downloadReservationPass(id) {
    const r = reservationTable.get(id);
    if (!r) return showToast("Reservation not found.");
    if (r.status !== "Approved") return showToast("Only approved reservations have a pass.");
    if (!window.jspdf || !window.qrcode)
        return showToast("PDF tools did not load. Check your internet and refresh the page.");

    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    const W = 210, M = 20;
    const facility = getFacilityName(r.facilityId);
    const date = formatDate(r.date);
    const time = `${r.startTime} - ${r.endTime}`;

    // header
    doc.setFillColor(14, 59, 116);  doc.rect(0, 0, W, 38, "F");
    doc.setFillColor(228, 12, 12);  doc.rect(0, 38, W / 2, 2.5, "F");
    doc.setFillColor(230, 208, 0);  doc.rect(W / 2, 38, W / 2, 2.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");  doc.setFontSize(22);
    doc.text("BARANGAY KONECT", M, 18);
    doc.setFont("helvetica", "normal"); doc.setFontSize(12);
    doc.text("Facility Reservation Pass", M, 27);

    // status + code
    doc.setTextColor(22, 123, 71);
    doc.setFont("helvetica", "bold"); doc.setFontSize(18);
    doc.text("APPROVED", M, 58);
    doc.setTextColor(0, 0, 0); doc.setFontSize(26);
    doc.text(r.code, W - M, 58, { align: "right" });
    doc.setDrawColor(200, 205, 215); doc.line(M, 65, W - M, 65);

    // details
    const rows = [
        ["Resident", r.resident], ["Facility", facility], ["Date", date], ["Time", time],
        ["Purpose", r.purpose || "-"], ["Contact", r.contact || "-"], ["Email", r.email || "-"]
    ];
    let y = 78;
    rows.forEach(([label, value]) => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(90, 100, 115);
        doc.text(label.toUpperCase(), M, y);
        doc.setFont("helvetica", "normal"); doc.setFontSize(13); doc.setTextColor(0, 0, 0);
        const lines = doc.splitTextToSize(String(value), 120);
        doc.text(lines, M + 40, y);
        y += Math.max(1, lines.length) * 6.5 + 4;
    });

    // QR code (drawn as vector squares, so it stays sharp)
    const qr = window.qrcode(0, "M");
    qr.addData([r.code, facility, date, time, r.resident].join("\n"));
    qr.make();
    const n = qr.getModuleCount(), size = 62, cell = size / n;
    const qx = (W - size) / 2, qy = Math.max(y + 8, 150);
    doc.setFillColor(0, 0, 0);
    for (let row = 0; row < n; row++)
        for (let col = 0; col < n; col++)
            if (qr.isDark(row, col)) doc.rect(qx + col * cell, qy + row * cell, cell + 0.05, cell + 0.05, "F");

    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(0, 0, 0);
    doc.text(r.code, W / 2, qy + size + 9, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(90, 100, 115);
    doc.text("Show this pass (printed or on your phone) at the barangay as proof of your reservation.",
        W / 2, qy + size + 17, { align: "center", maxWidth: W - 2 * M });
    doc.text("Generated " + new Date().toLocaleString("en-PH"), W / 2, 285, { align: "center" });

    doc.save(`Reservation-${r.code}.pdf`);
}
// ======================================
// EMAIL NOTIFICATIONS (EmailJS)
// Paste your three EmailJS values below.
// ======================================
const EMAIL_CONFIG = {
    serviceId: "YOUR_SERVICE_ID",
    templateId: "YOUR_TEMPLATE_ID",
    publicKey: "YOUR_PUBLIC_KEY"
};

async function sendStatusEmail(reservation) {
    if (!reservation.email) {
        showToast("No email saved for this booking, so no email was sent.");
        return;
    }
    if (EMAIL_CONFIG.serviceId.startsWith("YOUR_")) {
        showToast("Email is not set up yet. Add your EmailJS keys in js/email.js.");
        return;
    }

    const approved = reservation.status === "Approved";

    try {
        const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                service_id: EMAIL_CONFIG.serviceId,
                template_id: EMAIL_CONFIG.templateId,
                user_id: EMAIL_CONFIG.publicKey,
                template_params: {
                    to_email: reservation.email,
                    resident_name: reservation.resident,
                    booking_id: reservation.id,
                    status: reservation.status,
                    facility: getFacilityName(reservation.facilityId),
                    date: formatDate(reservation.date),
                    time: `${reservation.startTime} - ${reservation.endTime}`,
                    message: approved
                        ? "Your reservation has been approved. Please show this email as proof of your reservation."
                        : "Sorry, your reservation request was not approved. You may submit a new request for another date or time."
                }
            })
        });

        if (!response.ok) throw new Error(await response.text());
        showToast(`Email sent to ${reservation.email}.`);
    } catch (error) {
        console.error("Email failed:", error);
        showToast("Reservation updated, but the email could not be sent.");
    }
}
// Only the server config chooses the recipient. Never forward the invitation URL.
export async function notifyActivation(email, acceptedAt) {
  const recipient = process.env.ADMIN_NOTIFY_EMAIL?.trim();
  if (!recipient || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(recipient) ||
      !process.env.RESEND_API_KEY || !process.env.MAIL_FROM) {
    console.warn("Publisher notice skipped. Check ADMIN_NOTIFY_EMAIL and mail settings.");
    return;
  }
  try {
    const time = new Intl.DateTimeFormat("en-CA", {
      dateStyle: "medium", timeStyle: "long", timeZone: "America/Vancouver",
    }).format(acceptedAt);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [recipient],
        subject: "BrushTime Stories | Publisher invitation accepted",
        text: [
          "A publisher has accepted your invitation and set up their account.",
          "", "Publisher: " + email, "Status: Active", "Accepted: " + time,
          "", "You can now assign books to this publisher in Story Management.",
        ].join("\n"),
      }),
    });
    if (!response.ok) console.warn("Publisher notice rejected by mail provider", response.status);
  } catch {
    console.warn("Publisher notice delivery failed. Check the publisher activity panel.");
  }
}

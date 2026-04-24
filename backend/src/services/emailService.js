import nodemailer from "nodemailer";

let transporterPromise = null;

async function getTransporter() {
    if (transporterPromise) return transporterPromise;

    transporterPromise = (async () => {
        if (process.env.SMTP_URL) {
            return nodemailer.createTransport(process.env.SMTP_URL);
        }

        if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
            return nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: Number(process.env.SMTP_PORT || 587),
                secure: String(process.env.SMTP_SECURE || "false") === "true",
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASS,
                },
            });
        }

        const acc = await nodemailer.createTestAccount();
        return nodemailer.createTransport({
            host: acc.smtp.host,
            port: acc.smtp.port,
            secure: acc.smtp.secure,
            auth: { user: acc.user, pass: acc.pass },
        });
    })();

    return transporterPromise;
}

function getFromAddress() {
    return process.env.SMTP_FROM || "Sellify <no-reply@sellify.local>";
}

export async function sendEmail({ to, subject, text, html }) {
    const transporter = await getTransporter();
    const info = await transporter.sendMail({
        from: getFromAddress(),
        to,
        subject,
        text,
        html,
    });

    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) console.log("[email] preview:", preview);

    return { messageId: info.messageId, previewUrl: preview || null };
}

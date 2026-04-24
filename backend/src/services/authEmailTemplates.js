function escapeHtml(s) {
    return String(s ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function safeUrl(base, path) {
    const b = String(base || "").trim().replace(/\/+$/, "");
    const p = String(path || "").trim();
    if (!b) return p;
    if (p.startsWith("/")) return `${b}${p}`;
    return `${b}/${p}`;
}

export function passwordResetRequestEmail({ appUrl, token, email }) {
    const subject = "Sellify: запит на скидання пароля";
    const link = safeUrl(appUrl, `/reset-password?token=${encodeURIComponent(token)}`);

    const text = [
        "Ви (або хтось інший) запросили скидання пароля для Sellify.",
        "",
        `Email: ${email}`,
        "",
        "Щоб встановити новий пароль, відкрийте посилання:",
        link,
        "",
        "Якщо ви не робили цей запит — просто проігноруйте цей лист.",
    ].join("\n");

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.5">
        <h3>Запит на скидання пароля</h3>
        <p>Ви (або хтось інший) запросили скидання пароля для Sellify.</p>
        <p><b>Email:</b> ${escapeHtml(email)}</p>
        <p>Щоб встановити новий пароль, відкрийте посилання:</p>
        <p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
        <p style="color:#555">Якщо ви не робили цей запит — просто проігноруйте цей лист.</p>
      </div>
    `.trim();

    return { subject, text, html };
}

export function passwordChangedConfirmationEmail({ email }) {
    const subject = "Sellify: пароль змінено";

    const text = [
        "Ваш пароль у Sellify було змінено.",
        "",
        `Email: ${email}`,
        "",
        "Якщо це були не ви — негайно зверніться до підтримки / адміністратора.",
    ].join("\n");

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.5">
        <h3>Пароль змінено</h3>
        <p>Ваш пароль у Sellify було змінено.</p>
        <p><b>Email:</b> ${escapeHtml(email)}</p>
        <p style="color:#555">Якщо це були не ви — негайно зверніться до підтримки / адміністратора.</p>
      </div>
    `.trim();

    return { subject, text, html };
}
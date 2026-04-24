function fmtMoneyUAH(x) {
    const n = Number(x);
    if (!Number.isFinite(n)) return String(x);
    return `${n.toFixed(2)} грн`;
}

function escapeHtml(s) {
    return String(s ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function renderDelivery(order) {
    if (order.deliveryType === "NP") {
        const city = order.npCityName || "";
        const wh = order.npWarehouseAddress || "";
        return `Нова Пошта: ${city}, ${wh}`.trim();
    }
    return `Адреса: ${order.manualAddress || ""}`.trim();
}

export function newOrderEmail({ storeName, order, items }) {
    const subject = `Sellify: нове замовлення ${order.id}`;
    const lines = items
        .map((it) => {
            const sum = Number(it.priceUahAtPurchase) * Number(it.qty);
            return `- ${it.productName} x${it.qty} = ${fmtMoneyUAH(sum)}`;
        })
        .join("\n");

    const text = [
        storeName ? `Магазин: ${storeName}` : null,
        `Замовлення: ${order.id}`,
        "",
        "Склад:",
        lines,
        "",
        `Разом: ${fmtMoneyUAH(order.totalUah)}`,
        renderDelivery(order),
        order.comment ? `Коментар: ${order.comment}` : null,
    ]
        .filter(Boolean)
        .join("\n");

    const htmlLines = items
        .map((it) => {
            const sum = Number(it.priceUahAtPurchase) * Number(it.qty);
            return `<li>${escapeHtml(it.productName)} x${it.qty} = <b>${escapeHtml(
                fmtMoneyUAH(sum)
            )}</b></li>`;
        })
        .join("");

    const html = `
      <div style="font-family: Arial, sans-serif">
        ${storeName ? `<div><b>Магазин:</b> ${escapeHtml(storeName)}</div>` : ""}
        <div><b>Замовлення:</b> ${escapeHtml(order.id)}</div>
        <h3>Склад</h3>
        <ul>${htmlLines}</ul>
        <div><b>Разом:</b> ${escapeHtml(fmtMoneyUAH(order.totalUah))}</div>
        <div><b>Доставка:</b> ${escapeHtml(renderDelivery(order))}</div>
        ${order.comment ? `<div><b>Коментар:</b> ${escapeHtml(order.comment)}</div>` : ""}
      </div>
    `.trim();

    return { subject, text, html };
}

export function newOrderForMerchantEmail({ storeName, order, items }) {
    const subject = storeName
        ? `Sellify: нове замовлення у магазині ${storeName}`
        : `Sellify: нове замовлення ${order.id}`;

    const customerLine = [
        order.customerName ? String(order.customerName) : null,
        order.customerPhone ? String(order.customerPhone) : null,
        order.customerEmail ? String(order.customerEmail) : null,
    ]
        .filter(Boolean)
        .join(" / ");

    const lines = items
        .map((it) => {
            const name = it.product?.name ?? it.productName ?? "Товар";
            const sum = Number(it.priceUahAtPurchase) * Number(it.qty);
            return `- ${name} x${it.qty} = ${fmtMoneyUAH(sum)}`;
        })
        .join("\n");

    const text = [
        storeName ? `Магазин: ${storeName}` : null,
        `Замовлення: ${order.id}`,
        customerLine ? `Клієнт: ${customerLine}` : null,
        "",
        "Доставка:",
        renderDelivery(order),
        "",
        "Склад:",
        lines,
        "",
        `Разом: ${fmtMoneyUAH(order.totalUah)}`,
        order.comment ? `Коментар: ${order.comment}` : null,
    ]
        .filter(Boolean)
        .join("\n");

    const htmlCustomer = customerLine ? `<div><b>Клієнт:</b> ${escapeHtml(customerLine)}</div>` : "";

    const htmlLines = items
        .map((it) => {
            const name = it.product?.name ?? it.productName ?? "Товар";
            const sum = Number(it.priceUahAtPurchase) * Number(it.qty);
            return `<li>${escapeHtml(name)} x${it.qty} = <b>${escapeHtml(fmtMoneyUAH(sum))}</b></li>`;
        })
        .join("");

    const html = `
      <div style="font-family: Arial, sans-serif">
        ${storeName ? `<div><b>Магазин:</b> ${escapeHtml(storeName)}</div>` : ""}
        <div><b>Замовлення:</b> ${escapeHtml(order.id)}</div>
        ${htmlCustomer}
        <div><b>Доставка:</b> ${escapeHtml(renderDelivery(order))}</div>
        <h3>Склад</h3>
        <ul>${htmlLines}</ul>
        <div><b>Разом:</b> ${escapeHtml(fmtMoneyUAH(order.totalUah))}</div>
        ${order.comment ? `<div><b>Коментар:</b> ${escapeHtml(order.comment)}</div>` : ""}
      </div>
    `.trim();

    return { subject, text, html };
}

export function statusChangedEmail({ storeName, order, items, prevStatus }) {
    const subject = `Sellify: статус замовлення ${order.id} змінено на ${order.status}`;

    const lines = items
        .map((it) => {
            const sum = Number(it.priceUahAtPurchase) * Number(it.qty);
            return `- ${it.product?.name ?? it.productName ?? "Товар"} x${it.qty} = ${fmtMoneyUAH(sum)}`;
        })
        .join("\n");

    const text = [
        storeName ? `Магазин: ${storeName}` : null,
        `Замовлення: ${order.id}`,
        `Статус: ${prevStatus} -> ${order.status}`,
        "",
        "Склад:",
        lines,
        "",
        `Разом: ${fmtMoneyUAH(order.totalUah)}`,
        renderDelivery(order),
    ]
        .filter(Boolean)
        .join("\n");

    const htmlLines = items
        .map((it) => {
            const name = it.product?.name ?? it.productName ?? "Товар";
            const sum = Number(it.priceUahAtPurchase) * Number(it.qty);
            return `<li>${escapeHtml(name)} x${it.qty} = <b>${escapeHtml(fmtMoneyUAH(sum))}</b></li>`;
        })
        .join("");

    const html = `
      <div style="font-family: Arial, sans-serif">
        ${storeName ? `<div><b>Магазин:</b> ${escapeHtml(storeName)}</div>` : ""}
        <div><b>Замовлення:</b> ${escapeHtml(order.id)}</div>
        <div><b>Статус:</b> ${escapeHtml(prevStatus)} -> <b>${escapeHtml(order.status)}</b></div>
        <h3>Склад</h3>
        <ul>${htmlLines}</ul>
        <div><b>Разом:</b> ${escapeHtml(fmtMoneyUAH(order.totalUah))}</div>
        <div><b>Доставка:</b> ${escapeHtml(renderDelivery(order))}</div>
      </div>
    `.trim();

    return { subject, text, html };
}
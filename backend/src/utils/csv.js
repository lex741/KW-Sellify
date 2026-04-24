
function normalizeCell(value) {
    if (value === null || value === undefined) return "";
    if (value instanceof Date) return value.toISOString();

    if (typeof value === "object" && typeof value.toString === "function") return value.toString();
    return String(value);
}

export function escapeCsvCell(value, { delimiter = "," } = {}) {
    const s = normalizeCell(value);


    const v = s.replaceAll("\r\n", "\n").replaceAll("\r", "\n");

    const needsQuotes = v.includes("\n") || v.includes("\"") || v.includes(delimiter);
    if (!needsQuotes) return v;


    const escaped = v.replaceAll('"', '""');
    return `"${escaped}"`;
}

export function buildCsv(headers, rows, { delimiter = ",", bom = true } = {}) {
    const lines = [];

    lines.push(headers.map((h) => escapeCsvCell(h, { delimiter })).join(delimiter));
    for (const row of rows) {
        lines.push(row.map((c) => escapeCsvCell(c, { delimiter })).join(delimiter));
    }

    const body = lines.join("\r\n") + "\r\n";
    return (bom ? "\ufeff" : "") + body;
}
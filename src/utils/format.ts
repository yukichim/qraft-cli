export function formatTable(headers: string[], rows: string[][]): string {
  const columnWidths = headers.map((header, i) => {
    const maxDataWidth = rows.reduce(
      (max, row) => Math.max(max, (row[i] ?? "").length),
      0,
    );
    return Math.max(header.length, maxDataWidth);
  });

  const separator = columnWidths.map((w) => "─".repeat(w + 2)).join("┼");
  const formatRow = (row: string[]): string =>
    row.map((cell, i) => ` ${(cell ?? "").padEnd(columnWidths[i]!)} `).join("│");

  const lines: string[] = [];
  lines.push(formatRow(headers));
  lines.push(separator);
  for (const row of rows) {
    lines.push(formatRow(row));
  }
  return lines.join("\n");
}

export function formatList(
  items: { label: string; value: string }[],
): string {
  return items.map((item) => `  • ${item.label}: ${item.value}`).join("\n");
}

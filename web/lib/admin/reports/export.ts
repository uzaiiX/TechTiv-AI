import ExcelJS from "exceljs";
import type { ReportColumn, ReportRow } from "@/lib/admin/reports/types";

function cellString(value: string | number | null | undefined): string {
  if (value == null) return "";
  return String(value);
}

/** RFC-4180 CSV with BOM so Excel opens UTF-8 cleanly. */
export function toCsv(columns: ReportColumn[], rows: ReportRow[]): string {
  const escape = (raw: string) => {
    if (/[",\n\r]/.test(raw)) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  };

  const header = columns.map((col) => escape(col.label)).join(",");
  const body = rows.map((row) =>
    columns.map((col) => escape(cellString(row[col.key]))).join(","),
  );
  return `\uFEFF${[header, ...body].join("\n")}`;
}

export async function toXlsx(
  columns: ReportColumn[],
  rows: ReportRow[],
  sheetName = "Report",
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TechTivAI";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31) || "Report");

  sheet.addRow(columns.map((col) => col.label));
  const header = sheet.getRow(1);
  header.font = { bold: true };

  for (const row of rows) {
    sheet.addRow(columns.map((col) => cellString(row[col.key])));
  }

  columns.forEach((col, index) => {
    const values = [
      col.label,
      ...rows.map((row) => cellString(row[col.key])),
    ];
    const maxLen = values.reduce((max, v) => Math.max(max, v.length), 8);
    sheet.getColumn(index + 1).width = Math.min(48, maxLen + 2);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function reportFilename(
  slug: string,
  format: "csv" | "xlsx",
  when = new Date(),
): string {
  const stamp = when.toISOString().slice(0, 10);
  return `${slug}-${stamp}.${format}`;
}

import { describe, expect, it } from "vitest";
import { reportFilename, toCsv, toXlsx } from "@/lib/admin/reports/export";
import type { ReportColumn, ReportRow } from "@/lib/admin/reports/types";

const columns: ReportColumn[] = [
  { key: "name", label: "Name" },
  { key: "note", label: "Note" },
  { key: "amount", label: "Amount" },
];

describe("report export", () => {
  it("escapes commas quotes and newlines in CSV", () => {
    const rows: ReportRow[] = [
      { name: "Acme, Inc", note: 'He said "hi"', amount: 12.5 },
      { name: "Line\nBreak", note: null, amount: 0 },
    ];
    const csv = toCsv(columns, rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Acme, Inc"');
    expect(csv).toContain('"He said ""hi"""');
    expect(csv).toContain('"Line\nBreak"');
  });

  it("handles empty rows", () => {
    const csv = toCsv(columns, []);
    expect(csv).toBe("\uFEFFName,Note,Amount");
  });

  it("builds dated filenames", () => {
    const when = new Date("2026-11-28T12:00:00.000Z");
    expect(reportFilename("revenue", "csv", when)).toBe("revenue-2026-11-28.csv");
    expect(reportFilename("invoices", "xlsx", when)).toBe(
      "invoices-2026-11-28.xlsx",
    );
  });

  it("writes an xlsx buffer", async () => {
    const rows: ReportRow[] = [{ name: "A", note: "B", amount: 1 }];
    const buffer = await toXlsx(columns, rows, "Revenue");
    expect(buffer.byteLength).toBeGreaterThan(100);
    // ZIP/XLSX signature
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
  });
});

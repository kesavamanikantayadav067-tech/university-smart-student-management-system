"use client";

import * as React from "react";
import Link from "next/link";
import Papa from "papaparse";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, Eye, FileSpreadsheet, Upload, UserPlus } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface StudentRow {
  id: string;
  name: string;
  email: string;
  photoUrl?: string | null;
  enrollmentNo: string;
  apaarAbcId: string;
  programCode: string;
  semester: number;
  sectionName: string;
  cgpa: number;
  activeBacklogs: number;
  attendancePct: number;
  status: string;
}

export function StudentsClient({
  rows,
  canAdmit,
}: {
  rows: StudentRow[];
  canAdmit: boolean;
}) {
  const [importOpen, setImportOpen] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<{
    createdCount: number;
    errors: { row: number; message: string }[];
  } | null>(null);

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        setImporting(true);
        setImportResult(null);
        try {
          const res = await fetch("/api/students/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rows: results.data }),
          });
          const data = await res.json();
          if (!res.ok) {
            toast.error(data.error || "Import failed");
          } else {
            setImportResult(data);
            toast.success(`Imported ${data.createdCount} student(s)`);
          }
        } catch {
          toast.error("CSV import request failed");
        } finally {
          setImporting(false);
        }
      },
    });
  };

  const columns: ColumnDef<StudentRow>[] = [
    {
      accessorKey: "enrollmentNo",
      header: "Enrollment ID",
      cell: ({ row }) => (
        <div>
          <span className="font-mono text-xs font-semibold">{row.original.enrollmentNo}</span>
          <p className="text-[11px] font-mono text-muted-foreground">ABC: {row.original.apaarAbcId}</p>
        </div>
      ),
    },
    {
      accessorKey: "name",
      header: "Student",
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          {row.original.photoUrl ? (
            <img
              src={row.original.photoUrl}
              alt={row.original.name}
              className="h-9 w-9 rounded-lg object-cover border border-border shrink-0"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary text-xs font-bold">
              {row.original.name
                .split(" ")
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
          )}
          <div>
            <Link href={`/students/${row.original.id}`} className="font-medium hover:text-primary hover:underline">
              {row.original.name}
            </Link>
            <p className="text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        </div>
      ),
    },
    {
      accessorKey: "programCode",
      header: "Program / Sem",
      cell: ({ row }) => (
        <span className="text-xs font-mono">
          {row.original.programCode} • Sem {row.original.semester} ({row.original.sectionName})
        </span>
      ),
    },
    {
      accessorKey: "cgpa",
      header: "CGPA",
      cell: ({ row }) => (
        <div className="font-mono text-xs">
          <span className="font-semibold">{row.original.cgpa.toFixed(2)}</span>
          {row.original.activeBacklogs > 0 && (
            <Badge variant="destructive" className="ml-1.5 text-[10px]">
              {row.original.activeBacklogs} BL
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "attendancePct",
      header: "Attendance",
      cell: ({ row }) => (
        <Badge variant={row.original.attendancePct < 75 ? "destructive" : "success"} className="font-mono">
          {row.original.attendancePct}%
        </Badge>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.status === "ACTIVE" ? "outline" : "secondary"} className="text-[10px]">
          {row.original.status}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Profile & ID",
      cell: ({ row }) => (
        <Button asChild size="sm" variant="outline">
          <Link href={`/students/${row.original.id}`}>
            <Eye className="h-3.5 w-3.5 mr-1" /> Profile &amp; ID
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Student Directory</h1>
          <p className="text-sm text-muted-foreground">
            {rows.length} enrolled student(s) inside this university environment
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <a href="/api/students/export">
              <Download className="h-4 w-4 mr-1.5" /> Export CSV
            </a>
          </Button>
          {canAdmit && (
            <>
              <Dialog open={importOpen} onOpenChange={setImportOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline">
                    <Upload className="h-4 w-4 mr-1.5" /> Bulk CSV Import
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Bulk CSV Student Import</DialogTitle>
                    <DialogDescription>
                      Upload a CSV with headers: name, email, phone, gender, guardianName, guardianPhone, guardianEmail, programCode
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-6 cursor-pointer hover:border-primary/50">
                      <FileSpreadsheet className="h-8 w-8 text-muted-foreground mb-2" />
                      <span className="text-sm font-medium">
                        {importing ? "Validating & importing..." : "Select CSV file to import"}
                      </span>
                      <input type="file" accept=".csv" className="hidden" onChange={handleCsvUpload} disabled={importing} />
                    </label>

                    {importResult && (
                      <div className="space-y-2 text-xs">
                        <p className="font-semibold text-emerald-600">
                          Created {importResult.createdCount} student(s).
                        </p>
                        {importResult.errors.length > 0 && (
                          <div className="max-h-40 overflow-y-auto rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 space-y-1">
                            <p className="font-semibold text-destructive">Row Validation Errors:</p>
                            {importResult.errors.map((err) => (
                              <p key={err.row} className="font-mono">
                                Row {err.row}: {err.message}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </DialogContent>
              </Dialog>

              <Button asChild size="sm">
                <Link href="/students/new">
                  <UserPlus className="h-4 w-4 mr-1.5" /> New Admission
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="Filter by enrollment ID, name, APAAR ABC ID, or program..."
      />
    </div>
  );
}

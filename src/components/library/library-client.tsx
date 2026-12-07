"use client";

import * as React from "react";
import { toast } from "sonner";
import { BookPlus, Library, RotateCcw } from "lucide-react";
import {
  addLibraryBookAction,
  approveBookRenewalAction,
  issueBookAction,
  requestBookRenewalAction,
  returnBookAction,
} from "@/actions/campus";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface LibraryData {
  canManage: boolean;
  books: {
    id: string;
    isbn: string;
    title: string;
    author: string;
    category: string;
    shelfCode: string;
    totalCopies: number;
    availableCopies: number;
  }[];
  loans: {
    id: string;
    bookTitle: string;
    isbn: string;
    studentName: string;
    enrollmentNo: string;
    issuedAt: string;
    dueDate: string;
    status: string;
    fineAmount: number;
    renewalRequested: boolean;
    renewedCount: number;
  }[];
  students: { id: string; name: string; enrollmentNo: string }[];
}

export function LibraryClient({ data }: { data: LibraryData }) {
  const [bookOpen, setBookOpen] = React.useState(false);
  const [issueOpen, setIssueOpen] = React.useState(false);

  const [bookForm, setBookForm] = React.useState({
    isbn: "",
    title: "",
    author: "",
    publisher: "O'Reilly",
    category: "Computer Science",
    shelfCode: "CS-F1",
    totalCopies: 5,
  });

  const [issueForm, setIssueForm] = React.useState({
    bookId: data.books.find((b) => b.availableCopies > 0)?.id ?? "",
    studentId: data.students[0]?.id ?? "",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Library Circulation &amp; Digital Catalog</h1>
          <p className="text-sm text-muted-foreground">
            ISBN inventory, issue/return tracking &amp; automated overdue fines synced to Fee Ledger
          </p>
        </div>
        {data.canManage && (
          <div className="flex gap-2">
            <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
              <DialogTrigger asChild>
                <Button size="sm"><Library className="h-4 w-4 mr-1.5" /> Issue Book</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Issue Book to Student</DialogTitle></DialogHeader>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await issueBookAction(issueForm);
                      toast.success("Book issued for 14-day loan.");
                      setIssueOpen(false);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed");
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Book</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={issueForm.bookId} onChange={(e) => setIssueForm({ ...issueForm, bookId: e.target.value })}>
                      {data.books.filter((b) => b.availableCopies > 0).map((b) => (
                        <option key={b.id} value={b.id}>{b.title} ({b.availableCopies} avail)</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label>Student</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={issueForm.studentId} onChange={(e) => setIssueForm({ ...issueForm, studentId: e.target.value })}>
                      {data.students.map((s) => <option key={s.id} value={s.id}>{s.enrollmentNo} — {s.name}</option>)}
                    </select>
                  </div>
                  <Button type="submit" className="w-full">Confirm Issue</Button>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={bookOpen} onOpenChange={setBookOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><BookPlus className="h-4 w-4 mr-1.5" /> Add Catalog Book</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add Book to Catalog</DialogTitle></DialogHeader>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await addLibraryBookAction(bookForm);
                    toast.success("Book added to catalog.");
                    setBookOpen(false);
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>ISBN</Label><Input required value={bookForm.isbn} onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })} /></div>
                    <div><Label>Shelf Code</Label><Input required value={bookForm.shelfCode} onChange={(e) => setBookForm({ ...bookForm, shelfCode: e.target.value })} /></div>
                  </div>
                  <div><Label>Title</Label><Input required value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} /></div>
                  <div><Label>Author</Label><Input required value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} /></div>
                  <div><Label>Copies</Label><Input type="number" min={1} value={bookForm.totalCopies} onChange={(e) => setBookForm({ ...bookForm, totalCopies: Number(e.target.value) })} /></div>
                  <Button type="submit" className="w-full">Save Book</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      <Tabs defaultValue="catalog">
        <TabsList>
          <TabsTrigger value="catalog">Book Catalog ({data.books.length})</TabsTrigger>
          <TabsTrigger value="loans">Circulation &amp; Overdue ({data.loans.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="catalog" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">ISBN / Shelf</th>
                    <th className="px-4 py-3 text-left">Title &amp; Author</th>
                    <th className="px-4 py-3 text-left">Category</th>
                    <th className="px-4 py-3 text-right">Available</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.books.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-mono text-xs">{b.isbn}<span className="block text-muted-foreground">Shelf {b.shelfCode}</span></td>
                      <td className="px-4 py-3"><span className="font-medium">{b.title}</span><span className="block text-xs text-muted-foreground">{b.author}</span></td>
                      <td className="px-4 py-3"><Badge variant="secondary">{b.category}</Badge></td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{b.availableCopies} / {b.totalCopies}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="loans" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Book</th>
                    <th className="px-4 py-3 text-left">Student</th>
                    <th className="px-4 py-3 text-left">Due Date</th>
                    <th className="px-4 py-3 text-left">Status &amp; Fine</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.loans.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3"><span className="font-medium">{l.bookTitle}</span><span className="block text-xs font-mono text-muted-foreground">{l.isbn}</span></td>
                      <td className="px-4 py-3 text-xs">{l.studentName} <span className="font-mono text-muted-foreground">({l.enrollmentNo})</span></td>
                      <td className="px-4 py-3 text-xs">{formatDate(l.dueDate)} {l.renewedCount > 0 && <span className="font-mono text-[10px] text-primary">(+{l.renewedCount}x)</span>}</td>
                      <td className="px-4 py-3">
                        <Badge variant={l.status === "OVERDUE" ? "destructive" : l.status === "RETURNED" ? "success" : "info"}>
                          {l.status}
                        </Badge>
                        {l.renewalRequested && <Badge variant="warning" className="ml-1 text-[10px]">RENEW REQ</Badge>}
                        {l.fineAmount > 0 && <span className="ml-2 font-mono text-xs text-rose-600">{formatCurrency(l.fineAmount)}</span>}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        {!data.canManage && l.status === "ISSUED" && !l.renewalRequested && (
                          <Button size="sm" variant="outline" onClick={() => requestBookRenewalAction(l.id).then(() => toast.success("Renewal requested"))}>
                            Request Renewal
                          </Button>
                        )}
                        {data.canManage && l.renewalRequested && (
                          <Button size="sm" variant="outline" onClick={() => approveBookRenewalAction(l.id).then(() => toast.success("Extended +14 days"))}>
                            Approve Renewal
                          </Button>
                        )}
                        {data.canManage && l.status !== "RETURNED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => returnBookAction(l.id).then(() => toast.success("Book returned & overdue fines synced!"))}
                          >
                            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Return
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

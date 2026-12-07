"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, CreditCard, Download, Landmark, Receipt, ShieldCheck, Wallet } from "lucide-react";
import {
  applyFeeWaiverAction,
  issueRefundAction,
  recordOfflinePaymentAction,
  sendFeeRemindersAction,
} from "@/actions/fees";
import { exportRowsToCsv, formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  enrollmentNo: string;
  semesterNumber: number;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: string;
  notes: string | null;
}

export interface PaymentRow {
  id: string;
  receiptNumber: string | null;
  invoiceNumber: string;
  studentName: string;
  enrollmentNo: string;
  amountInr: number;
  gatewayProvider: string;
  method: string | null;
  paidAt: string | null;
  signatureVerified: boolean;
}

export function FeesClient({
  role,
  invoices,
  payments,
}: {
  role: string;
  invoices: InvoiceRow[];
  payments: PaymentRow[];
}) {
  const router = useRouter();
  const isFinance = role === "SUPER_ADMIN" || role === "FINANCE_OFFICER";

  // Online Razorpay Checkout Modal State
  const [checkoutInvoice, setCheckoutInvoice] = React.useState<InvoiceRow | null>(null);
  const [payAmount, setPayAmount] = React.useState(0);
  const [payMethod, setPayMethod] = React.useState<"UPI" | "CARD" | "NETBANKING">("UPI");
  const [orderState, setOrderState] = React.useState<{
    gatewayOrderId: string;
    amountInPaise: number;
    sandboxPaymentId: string | null;
    sandboxSignature: string | null;
  } | null>(null);
  const [processing, setProcessing] = React.useState(false);

  // Offline / Waiver Modal State
  const [offlineInvoice, setOfflineInvoice] = React.useState<InvoiceRow | null>(null);
  const [offlineMethod, setOfflineMethod] = React.useState<"NEFT" | "DD" | "CASH">("NEFT");
  const [offlineRef, setOfflineRef] = React.useState("UTR-2026-998811");
  const [waiverInvoice, setWaiverInvoice] = React.useState<InvoiceRow | null>(null);
  const [waiverAmt, setWaiverAmt] = React.useState(5000);
  const [waiverReason, setWaiverReason] = React.useState("Merit / Hardship Concession");

  const startOnlineCheckout = async (inv: InvoiceRow) => {
    const balance = Math.max(0, inv.totalAmount - inv.paidAmount);
    setCheckoutInvoice(inv);
    setPayAmount(balance);
    setOrderState(null);
  };

  const createGatewayOrder = async () => {
    if (!checkoutInvoice) return;
    setProcessing(true);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: checkoutInvoice.id,
          amountInr: payAmount,
          provider: "RAZORPAY",
          method: payMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Order creation failed");
      setOrderState({
        gatewayOrderId: data.gatewayOrderId,
        amountInPaise: data.amountInPaise,
        sandboxPaymentId: data.sandboxPaymentId,
        sandboxSignature: data.sandboxSignature,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to initialize Razorpay order");
    } finally {
      setProcessing(false);
    }
  };

  const completeAndVerifyPayment = async () => {
    if (!orderState) return;
    setProcessing(true);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gatewayOrderId: orderState.gatewayOrderId,
          gatewayPaymentId: orderState.sandboxPaymentId || `pay_${Date.now()}`,
          signature: orderState.sandboxSignature || "",
          method: payMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Signature verification failed");
      toast.success(`Payment verified via HMAC-SHA256! Receipt ${data.receiptNumber} issued.`);
      setCheckoutInvoice(null);
      setOrderState(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment verification failed");
    } finally {
      setProcessing(false);
    }
  };

  const exportLedgerCsv = () => {
    exportRowsToCsv(
      "vanguard-gst-fee-ledger.csv",
      ["InvoiceNo", "EnrollmentNo", "Student", "Semester", "TotalINR", "PaidINR", "BalanceINR", "Status", "GSTNote"],
      invoices.map((i) => [
        i.invoiceNumber,
        i.enrollmentNo,
        i.studentName,
        i.semesterNumber,
        i.totalAmount,
        i.paidAmount,
        Math.max(0, i.totalAmount - i.paidAmount),
        i.status,
        "GST Exempt - Higher Ed SAC 999293",
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fee Gateway, Installments &amp; Financial Ledger</h1>
          <p className="text-sm text-muted-foreground">
            Razorpay/Stripe server-side order creation in paise, HMAC-SHA256 verification &amp; PDF receipts
          </p>
        </div>
        {isFinance && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                sendFeeRemindersAction().then((r) =>
                  toast.success(`Triggered ${r.sent} WhatsApp/Email fee reminder(s)`)
                )
              }
            >
              <Bell className="h-4 w-4 mr-1.5" /> Send Due Reminders
            </Button>
            <Button size="sm" onClick={exportLedgerCsv}>
              <Download className="h-4 w-4 mr-1.5" /> Export GST Ledger CSV
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Semester Fee Invoices</CardTitle>
          <CardDescription>Full or partial online installments supported via UPI, Card &amp; NetBanking</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Invoice #</th>
                <th className="px-4 py-3 text-left">Student</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((inv) => {
                const balance = Math.max(0, inv.totalAmount - inv.paidAmount);
                return (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium">{inv.studentName}</span>
                      <span className="block text-xs font-mono text-muted-foreground">{inv.enrollmentNo} • Sem {inv.semesterNumber}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{formatCurrency(inv.totalAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-600">{formatCurrency(inv.paidAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatCurrency(balance)}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          inv.status === "PAID"
                            ? "success"
                            : inv.status === "OVERDUE"
                            ? "destructive"
                            : inv.status === "REFUNDED"
                            ? "secondary"
                            : "warning"
                        }
                      >
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {balance > 0 && inv.status !== "REFUNDED" && (
                        <Button size="sm" onClick={() => startOnlineCheckout(inv)}>
                          <CreditCard className="h-3.5 w-3.5 mr-1" /> Pay Online
                        </Button>
                      )}
                      {isFinance && balance > 0 && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setOfflineInvoice(inv)}>
                            DD/NEFT
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setWaiverInvoice(inv)}>
                            Waiver
                          </Button>
                        </>
                      )}
                      {isFinance && inv.paidAmount > 0 && inv.status !== "REFUNDED" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            issueRefundAction(inv.id, "Semester withdrawal / excess adjustment")
                              .then(() => { toast.success("Refund recorded"); router.refresh(); })
                          }
                        >
                          Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" /> Captured Receipts &amp; Cryptographic Ledger
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Receipt #</th>
                <th className="px-4 py-3 text-left">Student</th>
                <th className="px-4 py-3 text-left">Gateway / Method</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-primary">{p.receiptNumber}</td>
                  <td className="px-4 py-3">{p.studentName} <span className="text-xs font-mono text-muted-foreground">({p.enrollmentNo})</span></td>
                  <td className="px-4 py-3 text-xs font-mono">
                    {p.gatewayProvider} / {p.method}
                    {p.signatureVerified && <Badge variant="success" className="ml-2 text-[10px]">HMAC OK</Badge>}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{formatCurrency(p.amountInr)}</td>
                  <td className="px-4 py-3 text-xs">{formatDate(p.paidAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <Button asChild size="sm" variant="outline">
                      <a href={`/api/pdf/receipt/${p.id}`} target="_blank" rel="noreferrer">
                        <Download className="h-3.5 w-3.5 mr-1" /> Receipt PDF
                      </a>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Razorpay Cryptographic Checkout Modal */}
      <Dialog open={Boolean(checkoutInvoice)} onOpenChange={(o) => !o && setCheckoutInvoice(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5 text-primary" /> Razorpay University Checkout
            </DialogTitle>
            <DialogDescription>
              Invoice {checkoutInvoice?.invoiceNumber} • Server-side order creation in paise + HMAC-SHA256 verification
            </DialogDescription>
          </DialogHeader>
          {checkoutInvoice && (
            <div className="space-y-4">
              {!orderState ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Installment Amount (INR)</Label>
                    <Input
                      type="number"
                      min={100}
                      max={checkoutInvoice.totalAmount - checkoutInvoice.paidAmount}
                      value={payAmount}
                      onChange={(e) => setPayAmount(Number(e.target.value))}
                      className="font-mono text-base font-bold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Payment Instrument</Label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["UPI", "CARD", "NETBANKING"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPayMethod(m)}
                          className={`rounded-lg border p-2.5 text-xs font-semibold cursor-pointer ${
                            payMethod === m ? "border-primary bg-primary/10 text-primary" : "border-border"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Button className="w-full" onClick={createGatewayOrder} disabled={processing || payAmount <= 0}>
                    {processing ? "Creating Razorpay Order..." : `Proceed to Pay ${formatCurrency(payAmount)}`}
                  </Button>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs space-y-1">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4" /> Gateway Order Initialized
                    </p>
                    <p className="font-mono">Order ID: {orderState.gatewayOrderId}</p>
                    <p className="font-mono">Amount (Paise): {orderState.amountInPaise}</p>
                    <p className="font-mono truncate">HMAC Digest: {orderState.sandboxSignature}</p>
                  </div>
                  <Button className="w-full" onClick={completeAndVerifyPayment} disabled={processing}>
                    {processing ? "Verifying Signature..." : `Authorize ${payMethod} Payment & Issue Receipt`}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Offline Payment Dialog */}
      <Dialog open={Boolean(offlineInvoice)} onOpenChange={(o) => !o && setOfflineInvoice(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Landmark className="h-4 w-4" /> Verify Offline Payment</DialogTitle>
          </DialogHeader>
          {offlineInvoice && (
            <div className="space-y-3">
              <div>
                <Label>Mode</Label>
                <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={offlineMethod} onChange={(e) => setOfflineMethod(e.target.value as "NEFT" | "DD" | "CASH")}>
                  <option value="NEFT">NEFT / RTGS</option>
                  <option value="DD">Demand Draft (DD)</option>
                  <option value="CASH">Accounts Counter Cash</option>
                </select>
              </div>
              <div>
                <Label>UTR / DD Reference Number</Label>
                <Input value={offlineRef} onChange={(e) => setOfflineRef(e.target.value)} />
              </div>
              <Button
                className="w-full"
                onClick={() =>
                  recordOfflinePaymentAction({
                    invoiceId: offlineInvoice.id,
                    amountInr: offlineInvoice.totalAmount - offlineInvoice.paidAmount,
                    method: offlineMethod,
                    referenceNo: offlineRef,
                  }).then(() => {
                    toast.success("Offline payment verified & receipt issued.");
                    setOfflineInvoice(null);
                    router.refresh();
                  })
                }
              >
                Verify &amp; Capture Full Balance
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Waiver Dialog */}
      <Dialog open={Boolean(waiverInvoice)} onOpenChange={(o) => !o && setWaiverInvoice(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Approve Scholarship / Fee Waiver</DialogTitle></DialogHeader>
          {waiverInvoice && (
            <div className="space-y-3">
              <div><Label>Waiver Amount (INR)</Label><Input type="number" value={waiverAmt} onChange={(e) => setWaiverAmt(Number(e.target.value))} /></div>
              <div><Label>Audit Justification</Label><Input value={waiverReason} onChange={(e) => setWaiverReason(e.target.value)} /></div>
              <Button
                className="w-full"
                onClick={() =>
                  applyFeeWaiverAction({
                    invoiceId: waiverInvoice.id,
                    waiverAmount: waiverAmt,
                    reason: waiverReason,
                  }).then(() => {
                    toast.success("Waiver applied & logged in AuditLog.");
                    setWaiverInvoice(null);
                    router.refresh();
                  })
                }
              >
                Approve Waiver
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

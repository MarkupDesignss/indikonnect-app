"use client";

import {
  X,
  Package,
  MapPin,
  Receipt,
  RotateCcw,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { useMemo } from "react";
import Image from "next/image";
import { LuReceiptIndianRupee } from "react-icons/lu";
import {
  BreakupModalProps,
  ModalShell,
  OrderLineItem,
  ReturnRecord,
  formatCurrency,
  formatDate,
  formatStatusLabel,
  hasAmount,
  isPaymentFailed,
  moneyValue,
  normalizeStatus,
} from "@/features/distributor/routes/order-history/OrderHistory.parts/support";

/* ---------- small UI helpers ---------- */

const SectionTitle = ({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
}) => (
  <div className="mb-4 flex items-center gap-3">
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#EEF3FA] to-[#E2EBF6] text-[#315B87] shadow-sm">
      {icon}
    </div>
    <div>
      <h4 className="text-[14px] font-bold tracking-[-0.01em] text-[#182137]">
        {title}
      </h4>
      {subtitle && (
        <p className="text-[11px] leading-4 text-[#8992A2]">{subtitle}</p>
      )}
    </div>
  </div>
);

const Stat = ({
  label,
  value,
  tone = "normal",
  icon,
}: {
  label: string;
  value: string;
  tone?: "normal" | "green" | "red";
  icon?: React.ReactNode;
}) => (
  <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-[#E5EAF0] bg-white p-4 transition-all hover:border-[#D0DAE8] hover:shadow-md">
    <div className="flex items-start justify-between gap-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#8992A2]">
        {label}
      </p>
      {icon && (
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F4F7FB] text-[#7A8BA1]">
          {icon}
        </span>
      )}
    </div>
    <p
      className={`mt-2 break-words text-[16px] font-bold tracking-[-0.02em] sm:text-[18px] ${
        tone === "green"
          ? "text-[#23775A]"
          : tone === "red"
            ? "text-[#BE4A4A]"
            : "text-[#182137]"
      }`}
    >
      {value}
    </p>
  </div>
);

const InfoBlock = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[#8C96A5]">
      {label}
    </p>
    <p className="mt-1 break-words text-[12px] leading-5 text-[#263247]">
      {value}
    </p>
  </div>
);

const Card = ({ children }: { children: React.ReactNode }) => (
  <section className="rounded-2xl border border-[#E8ECF2] bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
    {children}
  </section>
);

/* ---------- main component ---------- */

export const OrderBreakupModal = ({
  isOpen,
  onClose,
  order,
  allOrders = [],
}: BreakupModalProps) => {
  const orderLines = useMemo(() => {
    if (!order) return [];
    const matches = allOrders.filter(
      (line) => Number(line.order_id) === Number(order.order_id),
    );
    return (matches.length ? matches : [order])
      .slice()
      .sort((a, b) => Number(a.line_id) - Number(b.line_id));
  }, [allOrders, order]);

  if (!isOpen || !order) return null;

  const summary: any = orderLines[0] || order;
  const taxSummary = summary.tax_breakdown?.summary;

  const grandTotal = hasAmount(taxSummary?.grand_total)
    ? moneyValue(taxSummary.grand_total)
    : hasAmount(summary.total_payable)
      ? moneyValue(summary.total_payable)
      : 0;

  const uniqueReturns = Array.from(
    new Map(
      orderLines
        .flatMap((l) => l.returns || [])
        .map((r: ReturnRecord) => [r.id, r]),
    ).values(),
  );

  const creditNotes: any[] = Array.from(
    new Map(
      orderLines
        .flatMap((l) => l.credit_notes || [])
        .map((c: any) => [c.id, c]),
    ).values(),
  );

  const paymentCompleted = normalizeStatus(summary.payment_status) === "paid";
  const paymentFailed = isPaymentFailed(summary);

  const rowTax = (line: OrderLineItem): any =>
    Array.isArray(line.tax_breakdown?.items)
      ? line.tax_breakdown.items.find(
          (v: any) => Number(v.product_id) === Number(line.product_id),
        )
      : null;

  const timelineLabels: Array<[string, string]> = [
    ["order_placed", "Order placed"],
    ["order_confirmed", "Order confirmed"],
    ["dispatched_at", "Dispatched"],
    ["shipped_at", "Shipped"],
    ["delivered_at", "Delivered"],
    ["cancelled_at", "Cancelled"],
    ["return_requested_at", "Return requested"],
    ["return_approved_at", "Return approved"],
    ["return_rejected_at", "Return rejected"],
    ["return_completed_at", "Return completed"],
    ["buyback_requested_at", "Buyback requested"],
    ["buyback_approved_at", "Buyback approved"],
    ["buyback_rejected_at", "Buyback rejected"],
    ["buyback_refunded_at", "Buyback refunded"],
  ];

  const timeline = timelineLabels
    .map(([key, label]) => ({ label, value: summary[key] }))
    .filter((t) => !!t.value);

  const totalItems = orderLines.reduce((n, l) => n + moneyValue(l.quantity), 0);

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl">
      {/* ---------- Header ---------- */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E8EBF0] bg-gradient-to-r from-white to-[#F8FAFD] px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#DDE7F4] bg-gradient-to-br from-[#F1F6FC] to-[#E4EEFA] text-[#315B87] shadow-sm">
            <LuReceiptIndianRupee size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#161E2E] sm:text-[19px]">
              Order details
            </h3>
            <p className="mt-0.5 break-all text-[11px] text-[#858FA0]">
              {order.order_reference} · {orderLines.length} product
              {orderLines.length === 1 ? "" : "s"} ·{" "}
              {formatDate(order.order_date)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close order details"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E4E8EF] bg-white text-[#677286] transition hover:bg-[#F5F7FA] hover:text-[#182137]"
        >
          <X size={17} />
        </button>
      </div>

      {/* ---------- Body ---------- */}
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#F7F9FC] p-4 sm:p-6">
        {/* KPI strip */}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat
            label="Order total"
            value={formatCurrency(grandTotal)}
            icon={<Receipt size={13} />}
          />
          <Stat
            label="Amount paid"
            value={formatCurrency(summary.amount_paid)}
            tone={paymentCompleted ? "green" : "normal"}
            icon={<CheckCircle2 size={13} />}
          />
          <Stat
            label="Items"
            value={String(totalItems)}
            icon={<Package size={13} />}
          />
          <Stat
            label="Payment status"
            value={formatStatusLabel(summary.payment_status)}
            tone={paymentCompleted ? "green" : paymentFailed ? "red" : "normal"}
            icon={<Clock size={13} />}
          />
        </div>

        <div className="space-y-4">
          {/* Products */}
          <Card>
            <SectionTitle
              icon={<Package size={17} />}
              title="Products & price breakdown"
              subtitle="Unit price, taxable value, GST and delivery for every product"
            />
            <div className="divide-y divide-[#EEF1F4]">
              {orderLines.map((line) => {
                const tax = rowTax(line);
                const taxable =
                  moneyValue(line.unit_price) * moneyValue(line.quantity);
                const gst = moneyValue(line.gst_amount);
                const delivery = moneyValue(
                  line.delivery_charges ?? tax?.shipping_charge,
                );
                const itemTotal = hasAmount(line.final_amount)
                  ? moneyValue(line.final_amount)
                  : moneyValue(line.line_total) + delivery;

                return (
                  <div
                    key={line.line_id}
                    className="py-4 first:pt-0 last:pb-0"
                  >
                    <div className="mb-3 flex items-start gap-3">
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E9ECF2] bg-[#FAFBFC]">
                        {line.primary_image ? (
                          <Image
                            src={line.primary_image}
                            alt={line.product_name}
                            fill
                            sizes="64px"
                            className="object-contain p-1.5"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Package size={20} className="text-[#A7B0BD]" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h5 className="text-[13px] font-semibold leading-5 text-[#202B3E]">
                          {line.product_name}
                        </h5>
                        <p className="mt-0.5 break-all text-[10.5px] text-[#939CAC]">
                          {line.product_code} ·{" "}
                          {line.item_reference_id ?? `Line #${line.line_id}`}
                        </p>
                        <span className="mt-1.5 inline-flex rounded-md bg-[#F0F4FA] px-2 py-0.5 text-[10px] font-semibold text-[#45627E]">
                          {formatStatusLabel(line.delivery_status)}
                        </span>
                      </div>
                      <span className="shrink-0 text-right text-[14px] font-bold text-[#1B2C42]">
                        {formatCurrency(itemTotal)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 rounded-xl bg-[#F9FAFC] p-3.5 sm:grid-cols-4">
                      {[
                        ["Unit price", formatCurrency(line.unit_price)],
                        ["Quantity", String(line.quantity)],
                        ["Taxable amount", formatCurrency(taxable)],
                        ["GST rate", `${line.gst_rate ?? 0}%`],
                        ["GST amount", formatCurrency(gst)],
                        ["After GST", formatCurrency(line.line_total)],
                        ["Shipping", formatCurrency(delivery)],
                        ["Item payable", formatCurrency(itemTotal)],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <p className="text-[10px] text-[#8B94A4]">{label}</p>
                          <p className="mt-0.5 break-words text-[11.5px] font-semibold tabular-nums text-[#27364C]">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>

                    {tax && (
                      <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
                        {[
                          ["CGST", tax.cgst_amount],
                          ["SGST", tax.sgst_amount],
                          ["IGST", tax.igst_amount],
                        ].map(([k, v]) => (
                          <span
                            key={k as string}
                            className="rounded-md border border-[#E8ECF2] bg-white px-2 py-0.5 text-[#667286]"
                          >
                            {k}:{" "}
                            <b className="font-semibold text-[#27364C]">
                              {formatCurrency(v)}
                            </b>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Address & delivery */}
          <Card>
            <SectionTitle
              icon={<MapPin size={17} />}
              title="Addresses & delivery"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <InfoBlock
                label="Delivery address"
                value={summary.delivery_address?.full_address || "Not available"}
              />
              <InfoBlock
                label="Billing address"
                value={summary.billing_address?.full_address || "Not available"}
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[#F0F2F5] pt-4 sm:grid-cols-4">
              <InfoBlock
                label="Supplier state"
                value={summary.tax_breakdown?.supplier_state || "—"}
              />
              <InfoBlock
                label="Delivery state"
                value={summary.tax_breakdown?.delivery_state || "—"}
              />
              <InfoBlock
                label="Shipping method"
                value={summary.shipping_method || "Not specified"}
              />
              <InfoBlock
                label="Return method"
                value={summary.return_method || "Not specified"}
              />
            </div>
          </Card>

          {/* Returns & credit notes */}
          {(uniqueReturns.length > 0 || creditNotes.length > 0) && (
            <Card>
              <SectionTitle
                icon={<RotateCcw size={17} />}
                title="Returns & credit notes"
              />
              <div className="space-y-2">
                {uniqueReturns.map((r: any) => (
                  <div
                    key={`ret-${r.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#F9FAFC] px-3.5 py-3 text-[12px]"
                  >
                    <span className="font-semibold text-[#27364C]">
                      Return #{r.id}
                    </span>
                    <span className="text-[#667286]">
                      {formatStatusLabel(r.status)}
                    </span>
                  </div>
                ))}
                {creditNotes.map((c: any) => (
                  <div
                    key={`cn-${c.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#F9FAFC] px-3.5 py-3 text-[12px]"
                  >
                    <span className="font-semibold text-[#27364C]">
                      Credit note {c.credit_note_number ?? `#${c.id}`}
                    </span>
                    <span className="tabular-nums text-[#667286]">
                      {hasAmount(c.amount) ? formatCurrency(c.amount) : "—"}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Timeline */}
          {timeline.length > 0 && (
            <Card>
              <SectionTitle icon={<Clock size={17} />} title="Order timeline" />
              <ol className="relative ml-2 space-y-4 border-l border-[#E1E7EF] pl-5">
                {timeline.map((t) => (
                  <li key={t.label} className="relative">
                    <span className="absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[#23775A]">
                      <CheckCircle2 size={15} />
                    </span>
                    <p className="text-[12.5px] font-semibold text-[#27364C]">
                      {t.label}
                    </p>
                    <p className="text-[11px] text-[#8992A2]">
                      {formatDate(t.value)}
                    </p>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </ModalShell>
  );
};
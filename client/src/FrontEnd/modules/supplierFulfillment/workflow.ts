import type { DraftLineItem } from "../purchasing/requestCreation/types";
import type { PurchaseOrderDraft } from "../purchasing/purchaseOrder/types";
import { getCompanyAddress, getCompanyLogo, getCompanyName, getSupplierCompanyAddress, getSupplierCompanyLogo, getSupplierCompanyName } from "../settings/companyAddress";
import { sortWorkflowRowsByStatusAndDate } from "../../shared/utils/workflowSorting";
import {
  fetchWorkflowRows,
  fetchWorkflowRowsForRecovery,
  getPendingWorkflowRows,
  isWorkflowSyncEnabled,
  queueWorkflowRowsSave,
} from "../../shared/api/workflowStorage";
import { loadSupplierFinanceInvoices, loadSupplierFinancePayments } from "../../shared/api/supplierFinance";
import { computeTaxBreakdown } from "../purchasing/requestCreation/constants";

export type OrderAcknowledgementStatus =
  | "PENDING_ORDER_ACKNOWLEDGE"
  | "APPROVED"
  | "REJECTED";

export type DeliveryStatus = "PENDING_DELIVERY" | "DELIVERED";

// RECEIVED is the canonical terminal GRN status. COMPLETED remains accepted
// when reading older records that were saved before the status was renamed.
export type GrnStatus = "PENDING_GRN" | "RECEIVED" | "DISCREPANCY" | "COMPLETED";

// A discrepancy is retained as the original receiving record for audit purposes.
// Its resolution state tracks the subsequent redelivery workflow separately.
export type DiscrepancyResolutionStatus = "OPEN" | "REDELIVERY_IN_PROGRESS" | "RESOLVED";

export function isGrnReceived(status: GrnStatus | string | undefined): boolean {
  return status === "RECEIVED" || status === "COMPLETED";
}

export function isOpenGrnDiscrepancy(
  row: Pick<SupplierGrnRecord, "status" | "discrepancyResolutionStatus">,
): boolean {
  return row.status === "DISCREPANCY" &&
    (!row.discrepancyResolutionStatus || row.discrepancyResolutionStatus === "OPEN");
}

export type SupplierInvoiceStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
export type SupplierPaymentStatus = "PENDING_PAYMENT" | "PROCESSING" | "PAID" | "FAILED";

export interface SupplierOrderAcknowledgementRecord {
  localId: string;
  poLocalId: string;
  poNumber: string;
  sourcePrNumber: string;
  sourceRequester?: string;
  createdDate: string;
  createdBy: string;
  department?: string;
  currency: string;
  paymentTerms?: string;
  subtotal?: number;
  supplierTaxApplies?: boolean;
  supplierTaxType?: string;
  supplierTaxRate?: number;
  supplierTaxRules?: Array<{ taxType: string; taxRate: number }>;
  taxAmount?: number;
  amountAfterTax?: number;
  companyName?: string;
  companyLogo?: string;
  companyAddress: string;
  supplierId?: number;
  supplierName?: string;
  supplierCompanyName?: string;
  supplierLogo?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  status: OrderAcknowledgementStatus;
  rejectionReason?: string;
  rejectedBy?: string;
  items: DraftLineItem[];
}

export interface SupplierDeliveryRecord {
  localId: string;
  deliveryNo?: string;
  originalOrderNo?: string;
  acknowledgementLocalId: string;
  poLocalId: string;
  poNumber: string;
  sourcePrNumber: string;
  sourceRequester?: string;
  createdDate: string;
  createdBy: string;
  department?: string;
  currency: string;
  paymentTerms?: string;
  subtotal?: number;
  supplierTaxApplies?: boolean;
  supplierTaxType?: string;
  supplierTaxRate?: number;
  supplierTaxRules?: Array<{ taxType: string; taxRate: number }>;
  taxAmount?: number;
  amountAfterTax?: number;
  companyName?: string;
  companyLogo?: string;
  companyAddress: string;
  supplierId?: number;
  supplierName?: string;
  supplierCompanyName?: string;
  supplierLogo?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  status: DeliveryStatus;
  items: DraftLineItem[];
  deliveredDate?: string;
  // Set only for a replacement delivery created from a discrepancy GRN.
  sourceDiscrepancyGrnLocalId?: string;
}

export interface SupplierGrnRecord {
  localId: string;
  deliveryNo?: string;
  originalOrderNo?: string;
  deliveryLocalId: string;
  poLocalId: string;
  poNumber: string;
  sourcePrNumber: string;
  sourceRequester?: string;
  createdDate: string;
  createdBy: string;
  department?: string;
  currency: string;
  paymentTerms?: string;
  subtotal?: number;
  supplierTaxApplies?: boolean;
  supplierTaxType?: string;
  supplierTaxRate?: number;
  supplierTaxRules?: Array<{ taxType: string; taxRate: number }>;
  taxAmount?: number;
  amountAfterTax?: number;
  companyName?: string;
  companyLogo?: string;
  companyAddress: string;
  supplierId?: number;
  supplierName?: string;
  supplierCompanyName?: string;
  supplierLogo?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  status: GrnStatus;
  items: DraftLineItem[];
  completedDate?: string;
  discrepancyReason?: string;
  discrepancyResolutionStatus?: DiscrepancyResolutionStatus;
  redeliveryDeliveryLocalId?: string;
  sourceDiscrepancyGrnLocalId?: string;
  resolvedByGrnLocalId?: string;
  resolvedDate?: string;
}

export interface SupplierInvoiceRecord {
  localId: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  grnLocalId: string;
  /** The received GRN and, for redeliveries, its resolved source GRN. */
  relatedGrnLocalIds?: string[];
  deliveryNo?: string;
  poLocalId: string;
  poNumber: string;
  sourcePrNumber: string;
  sourceRequester?: string;
  createdDate: string;
  supplierId?: number;
  supplierName?: string;
  supplierCompanyName?: string;
  supplierLogo?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  currency: string;
  paymentTerms?: string;
  supplierTaxApplies?: boolean;
  supplierTaxType?: string;
  supplierTaxRate?: number;
  supplierTaxRules?: Array<{ taxType: string; taxRate: number }>;
  taxAmount?: number;
  amountAfterTax?: number;
  companyName?: string;
  companyLogo?: string;
  companyAddress: string;
  status: SupplierInvoiceStatus;
  items: DraftLineItem[];
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  attachmentName?: string;
  attachmentDataUrl?: string;
  notes?: string;
  submittedDate?: string;
  reviewedDate?: string;
  reviewedBy?: string;
  rejectionReason?: string;
  rejectedDate?: string;
  rejectedBy?: string;
  approvedDate?: string;
  approvedBy?: string;
  bankDetails?: { bankName?: string; accountName?: string; accountNumber?: string };
  approvalHistory?: Array<{ action: string; by: string; role?: string; date: string; reason?: string }>;
  invoicePdf?: { filename: string; path: string };
}

export interface SupplierPaymentRecord {
  localId: string;
  paymentNumber: string;
  invoiceLocalId: string;
  invoiceNumber?: string;
  poNumber?: string;
  grnNumber?: string;
  supplierId?: number;
  supplierName?: string;
  supplierEmail?: string;
  sourceRequester?: string;
  amount: number;
  currency: string;
  paymentTerms?: string;
  invoiceDate?: string;
  createdDate: string;
  status: SupplierPaymentStatus;
  paymentMethod?: string;
  paidDate?: string;
  processedBy?: string;
  transactionReference?: string;
  remarks?: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentDataUrl?: string;
  bankDetails?: { bankName?: string; accountName?: string; accountNumber?: string };
  paymentHistory?: Array<{ action: string; by: string; date: string; transactionReference?: string }>;
  paymentAdvicePdf?: { filename: string; path: string };
}

const ORDER_ACKS_KEY = "erp_supplier_order_acks_v1";
const DELIVERIES_KEY = "erp_supplier_deliveries_v1";
const GRNS_KEY = "erp_supplier_grns_v1";
const INVOICES_KEY = "erp_supplier_invoices_v1";
const PAYMENTS_KEY = "erp_supplier_payments_v1";
const ORDER_ACKS_STORE = "supplier-order-acks";
const DELIVERIES_STORE = "deliveries";
const GRNS_STORE = "grns";
let supplierOrderAcknowledgementCache: SupplierOrderAcknowledgementRecord[] = [];
let supplierDeliveryCache: SupplierDeliveryRecord[] = [];
let supplierGrnCache: SupplierGrnRecord[] = [];
let supplierInvoiceCache: SupplierInvoiceRecord[] = [];
let supplierPaymentCache: SupplierPaymentRecord[] = [];

export { sortWorkflowRowsByStatusAndDate };

function mergeByLocalId<T extends { localId: string }>(localRows: T[], remoteRows: T[]): T[] {
  if (!localRows.length) return [...remoteRows];
  if (!remoteRows.length) return [...localRows];

  const merged = new Map<string, T>();
  for (const row of remoteRows) {
    merged.set(row.localId, row);
  }
  // Keep local rows as source of truth to avoid stale server overwrite.
  for (const row of localRows) {
    merged.set(row.localId, row);
  }
  return Array.from(merged.values());
}

// Payment status is changed transactionally on the server. Prefer that value
// during hydration so an old localStorage snapshot cannot move a paid payment
// back into the pending list. Local-only rows are retained for first sync.
function mergePaymentsByLocalId(
  localRows: SupplierPaymentRecord[],
  remoteRows: SupplierPaymentRecord[],
): SupplierPaymentRecord[] {
  if (!localRows.length) return [...remoteRows];
  if (!remoteRows.length) return [...localRows];

  const merged = new Map<string, SupplierPaymentRecord>();
  for (const row of localRows) merged.set(row.localId, row);
  for (const row of remoteRows) merged.set(row.localId, row);
  return Array.from(merged.values());
}

// Invoice approval is performed transactionally on the server. Prefer the
// server row during hydration so an old localStorage snapshot cannot show an
// already-approved invoice as SUBMITTED and offer a duplicate approval.
function mergeInvoicesByLocalId(
  localRows: SupplierInvoiceRecord[],
  remoteRows: SupplierInvoiceRecord[],
): SupplierInvoiceRecord[] {
  if (!localRows.length) return [...remoteRows];
  if (!remoteRows.length) return [...localRows];

  const merged = new Map<string, SupplierInvoiceRecord>();
  for (const row of localRows) merged.set(row.localId, row);
  for (const row of remoteRows) merged.set(row.localId, row);
  return Array.from(merged.values());
}

function hydrateCompanyLogo<T extends { localId: string; companyLogo?: string }>(
  rows: T[],
): T[] {
  const companyLogo = getCompanyLogo();
  if (!companyLogo || !rows.some((row) => !row.companyLogo)) return rows;

  // The workflow API deliberately omits base64 logos from GET responses.
  // Restoring the logo is a display/cache concern, not a workflow update.
  // Queuing a save here used to resend the same logo in every record on each
  // page load, causing large, redundant PUT requests and 500 retry loops.
  return rows.map((row) =>
    row.companyLogo ? row : { ...row, companyLogo },
  );
}

function readLocalRows<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function newTempId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `tmp-${Date.now()}`;
}

function generateInvoiceNumber(): string {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `INV-${date}-${suffix}`;
}

function generateDeliveryNo(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `DLV-${y}${m}${day}-${rand}`;
}

type SupplierBucket = {
  supplierId?: number;
  supplierName?: string;
  supplierEmail?: string;
  items: DraftLineItem[];
};

function makeSupplierKey(item: DraftLineItem): string | null {
  if (item.supplierId != null) return `id:${item.supplierId}`;
  if (item.supplierEmail) return `email:${item.supplierEmail.toLowerCase()}`;
  if (item.supplierName) return `name:${item.supplierName.toLowerCase()}`;
  return null;
}

function groupPurchaseOrderItemsBySupplier(
  order: PurchaseOrderDraft,
): SupplierBucket[] {
  const buckets = new Map<string, SupplierBucket>();

  order.lineItems.forEach((item) => {
    const key = makeSupplierKey(item);
    if (!key) return;

    const existing = buckets.get(key);
    if (existing) {
      existing.items.push({ ...item });
      return;
    }

    buckets.set(key, {
      supplierId: item.supplierId,
      supplierName: item.supplierName || (item.supplierId != null ? getSupplierCompanyName(item.supplierId) : undefined),
      supplierEmail: item.supplierEmail,
      items: [{ ...item }],
    });
  });

  return Array.from(buckets.values());
}

function parseStoredArray<T>(key: string): T[] {
  if (key === ORDER_ACKS_KEY) {
    if (!supplierOrderAcknowledgementCache.length) {
      supplierOrderAcknowledgementCache = readLocalRows<SupplierOrderAcknowledgementRecord>(key);
    }
    return [...supplierOrderAcknowledgementCache] as T[];
  }
  if (key === DELIVERIES_KEY) {
    if (!supplierDeliveryCache.length) {
      supplierDeliveryCache = readLocalRows<SupplierDeliveryRecord>(key);
    }
    return [...supplierDeliveryCache] as T[];
  }
  if (key === GRNS_KEY) {
    if (!supplierGrnCache.length) {
      supplierGrnCache = readLocalRows<SupplierGrnRecord>(key);
    }
    return [...supplierGrnCache] as T[];
  }
  if (key === INVOICES_KEY) {
    if (!supplierInvoiceCache.length) {
      supplierInvoiceCache = readLocalRows<SupplierInvoiceRecord>(key);
    }
    return [...supplierInvoiceCache] as T[];
  }
  if (key === PAYMENTS_KEY) {
    if (!supplierPaymentCache.length) {
      supplierPaymentCache = readLocalRows<SupplierPaymentRecord>(key);
    }
    return [...supplierPaymentCache] as T[];
  }
  return [];
}

function saveStoredArray<T>(key: string, eventName: string, rows: T[]): void {
  if (key === ORDER_ACKS_KEY) {
    supplierOrderAcknowledgementCache = [...(rows as SupplierOrderAcknowledgementRecord[])];
  } else if (key === DELIVERIES_KEY) {
    supplierDeliveryCache = [...(rows as SupplierDeliveryRecord[])];
  } else if (key === GRNS_KEY) {
    supplierGrnCache = [...(rows as SupplierGrnRecord[])];
  } else if (key === INVOICES_KEY) {
    supplierInvoiceCache = [...(rows as SupplierInvoiceRecord[])];
  } else if (key === PAYMENTS_KEY) {
    supplierPaymentCache = [...(rows as SupplierPaymentRecord[])];
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    // Ignore local persistence errors to keep UI usable.
  }
  window.dispatchEvent(new Event(eventName));
}

export function loadSupplierOrderAcknowledgements(): SupplierOrderAcknowledgementRecord[] {
  return parseStoredArray<SupplierOrderAcknowledgementRecord>(ORDER_ACKS_KEY);
}

export function saveSupplierOrderAcknowledgements(
  rows: SupplierOrderAcknowledgementRecord[],
): void {
  saveStoredArray(ORDER_ACKS_KEY, "erp-supplier-order-acks", rows);
  queueWorkflowRowsSave(ORDER_ACKS_STORE, rows, () => {
    window.dispatchEvent(
      new CustomEvent("erp-workflow-sync-error", {
        detail: { store: ORDER_ACKS_STORE },
      }),
    );
  });
}

export function appendSupplierOrderAcknowledgements(
  rows: SupplierOrderAcknowledgementRecord[],
): void {
  saveSupplierOrderAcknowledgements([
    ...loadSupplierOrderAcknowledgements(),
    ...rows,
  ]);
}

export function updateSupplierOrderAcknowledgement(
  localId: string,
  updater: (
    row: SupplierOrderAcknowledgementRecord,
  ) => SupplierOrderAcknowledgementRecord,
): void {
  saveSupplierOrderAcknowledgements(
    loadSupplierOrderAcknowledgements().map((row) =>
      row.localId === localId ? updater(row) : row,
    ),
  );
}

export function loadSupplierDeliveries(): SupplierDeliveryRecord[] {
  return parseStoredArray<SupplierDeliveryRecord>(DELIVERIES_KEY);
}

export function saveSupplierDeliveries(rows: SupplierDeliveryRecord[]): void {
  saveStoredArray(DELIVERIES_KEY, "erp-supplier-deliveries", rows);
  queueWorkflowRowsSave(DELIVERIES_STORE, rows, () => {
    window.dispatchEvent(
      new CustomEvent("erp-workflow-sync-error", {
        detail: { store: DELIVERIES_STORE },
      }),
    );
  });
}

export function appendSupplierDelivery(row: SupplierDeliveryRecord): void {
  saveSupplierDeliveries([...loadSupplierDeliveries(), row]);
}

export function updateSupplierDelivery(
  localId: string,
  updater: (row: SupplierDeliveryRecord) => SupplierDeliveryRecord,
): void {
  saveSupplierDeliveries(
    loadSupplierDeliveries().map((row) =>
      row.localId === localId ? updater(row) : row,
    ),
  );
}

export function loadSupplierGrns(): SupplierGrnRecord[] {
  return parseStoredArray<SupplierGrnRecord>(GRNS_KEY);
}

export function saveSupplierGrns(rows: SupplierGrnRecord[]): void {
  saveStoredArray(GRNS_KEY, "erp-supplier-grns", rows);
  queueWorkflowRowsSave(GRNS_STORE, rows, () => {
    window.dispatchEvent(
      new CustomEvent("erp-workflow-sync-error", {
        detail: { store: GRNS_STORE },
      }),
    );
  });
}

export function appendSupplierGrn(row: SupplierGrnRecord): void {
  const existing = loadSupplierGrns();
  // A delivery can be completed from two open tabs. The delivery link is
  // stable, so use it as the idempotency key for GRN creation.
  if (existing.some((item) => item.deliveryLocalId === row.deliveryLocalId)) return;
  saveSupplierGrns([...existing, row]);
}

export function updateSupplierGrn(
  localId: string,
  updater: (row: SupplierGrnRecord) => SupplierGrnRecord,
): void {
  saveSupplierGrns(
    loadSupplierGrns().map((row) => (row.localId === localId ? updater(row) : row)),
  );
}

/**
 * Backfills the relationship for redeliveries that were created before
 * sourceDiscrepancyGrnLocalId was introduced. The legacy redelivery creator
 * stored the source GRN's delivery ID in acknowledgementLocalId, which gives
 * us a safe, deterministic link without deleting or rewriting any GRN.
 */
export function reconcileLegacyDiscrepancyResolutions(): boolean {
  const grns = loadSupplierGrns();
  const deliveries = loadSupplierDeliveries();
  let deliveriesChanged = false;
  const reconciledDeliveries = deliveries.map((delivery) => {
    if (delivery.sourceDiscrepancyGrnLocalId) return delivery;
    const source = grns.find((grn) =>
      isOpenGrnDiscrepancy(grn) && grn.deliveryLocalId === delivery.acknowledgementLocalId,
    );
    if (!source) return delivery;
    deliveriesChanged = true;
    return { ...delivery, sourceDiscrepancyGrnLocalId: source.localId };
  });

  const reconciledGrns = grns.map((grn) => {
    if (!isOpenGrnDiscrepancy(grn)) return grn;
    const redelivery = reconciledDeliveries.find(
      (delivery) => delivery.sourceDiscrepancyGrnLocalId === grn.localId,
    );
    if (!redelivery) return grn;
    const replacementGrn = grns.find((candidate) => candidate.deliveryLocalId === redelivery.localId);
    if (replacementGrn && isGrnReceived(replacementGrn.status)) {
      return {
        ...grn,
        discrepancyResolutionStatus: "RESOLVED",
        redeliveryDeliveryLocalId: redelivery.localId,
        resolvedByGrnLocalId: replacementGrn.localId,
        resolvedDate: replacementGrn.completedDate,
      };
    }
    return {
      ...grn,
      discrepancyResolutionStatus: "REDELIVERY_IN_PROGRESS",
      redeliveryDeliveryLocalId: redelivery.localId,
    };
  });

  const grnsChanged = reconciledGrns.some((row, index) => row !== grns[index]);
  if (deliveriesChanged) saveSupplierDeliveries(reconciledDeliveries);
  if (grnsChanged) saveSupplierGrns(reconciledGrns);
  return deliveriesChanged || grnsChanged;
}

export function loadSupplierInvoices(): SupplierInvoiceRecord[] {
  return parseStoredArray<SupplierInvoiceRecord>(INVOICES_KEY);
}

export function saveSupplierInvoices(rows: SupplierInvoiceRecord[]): void {
  saveStoredArray(INVOICES_KEY, "erp-supplier-invoices", rows);
}

export function appendSupplierInvoice(row: SupplierInvoiceRecord): void {
  const existing = loadSupplierInvoices();
  // One received GRN must produce exactly one supplier invoice draft.
  if (existing.some((item) => item.grnLocalId === row.grnLocalId)) return;
  saveSupplierInvoices([...existing, row]);
}

export function updateSupplierInvoice(
  localId: string,
  updater: (row: SupplierInvoiceRecord) => SupplierInvoiceRecord,
): void {
  saveSupplierInvoices(loadSupplierInvoices().map((row) => row.localId === localId ? updater(row) : row));
}

export function loadSupplierPayments(): SupplierPaymentRecord[] {
  return parseStoredArray<SupplierPaymentRecord>(PAYMENTS_KEY);
}

export function saveSupplierPayments(rows: SupplierPaymentRecord[]): void {
  saveStoredArray(PAYMENTS_KEY, "erp-supplier-payments", rows);
}

export function updateSupplierPayment(
  localId: string,
  updater: (row: SupplierPaymentRecord) => SupplierPaymentRecord,
): void {
  saveSupplierPayments(loadSupplierPayments().map((row) => row.localId === localId ? updater(row) : row));
}

function invoiceTotals(items: DraftLineItem[], orderTax?: { supplierTaxApplies?: boolean; supplierTaxType?: string; supplierTaxRate?: number; supplierTaxRules?: Array<{ taxType: string; taxRate: number }> }): { subtotal: number; taxTotal: number; grandTotal: number } {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const legacyRules = Number.isFinite(Number(orderTax?.supplierTaxRate))
    ? [{ taxType: String(orderTax?.supplierTaxType ?? "TAX"), taxRate: Number(orderTax?.supplierTaxRate ?? 0) }]
    : [];
  const orderRules = orderTax?.supplierTaxRules?.length ? orderTax.supplierTaxRules : legacyRules;
  const taxTotal = orderTax?.supplierTaxApplies && orderRules.length
    ? computeTaxBreakdown(subtotal, orderRules).total
    : items.reduce((sum, item) => sum + (item.taxAmount ?? item.quantity * item.unitPrice * (item.taxRate ?? 0) / 100), 0);
  const roundedSubtotal = Math.round(subtotal * 100) / 100;
  const roundedTax = Math.round(taxTotal * 100) / 100;
  return { subtotal: roundedSubtotal, taxTotal: roundedTax, grandTotal: Math.round((roundedSubtotal + roundedTax) * 100) / 100 };
}

export function createSupplierInvoiceFromGrn(row: SupplierGrnRecord): SupplierInvoiceRecord {
  const totals = invoiceTotals(row.items, row);
  return {
    localId: newTempId(),
    invoiceNumber: generateInvoiceNumber(),
    invoiceDate: row.completedDate ?? row.createdDate,
    grnLocalId: row.localId,
    relatedGrnLocalIds: [row.localId, row.sourceDiscrepancyGrnLocalId].filter((localId): localId is string => Boolean(localId)),
    deliveryNo: row.deliveryNo,
    poLocalId: row.poLocalId,
    poNumber: row.poNumber,
    sourcePrNumber: row.sourcePrNumber,
    sourceRequester: row.sourceRequester,
    createdDate: row.completedDate ?? row.createdDate,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    supplierCompanyName: row.supplierCompanyName,
    supplierLogo: row.supplierLogo,
    supplierEmail: row.supplierEmail,
    supplierAddress: row.supplierAddress,
    currency: row.currency,
    paymentTerms: row.paymentTerms,
    supplierTaxApplies: row.supplierTaxApplies,
    supplierTaxType: row.supplierTaxType,
    supplierTaxRate: row.supplierTaxRate,
    supplierTaxRules: row.supplierTaxRules,
    taxAmount: row.taxAmount,
    amountAfterTax: row.amountAfterTax,
    companyName: row.companyName,
    companyLogo: row.companyLogo,
    companyAddress: row.companyAddress,
    status: "DRAFT",
    items: row.items.map((item) => ({ ...item })),
    ...totals,
  };
}

export function createOrderAcknowledgementRecordsFromPurchaseOrder(
  order: PurchaseOrderDraft,
): SupplierOrderAcknowledgementRecord[] {
  const companyAddress = getCompanyAddress();

  return groupPurchaseOrderItemsBySupplier(order).map((bucket) => ({
    localId: newTempId(),
    poLocalId: order.localId,
    poNumber: order.poNumber,
    sourcePrNumber: order.sourcePrNumber,
    sourceRequester: order.sourceRequester,
    createdDate: order.createdDate,
    createdBy: order.createdBy,
    department: order.department,
    currency: order.currency,
    paymentTerms: order.paymentTerms,
    subtotal: order.subtotal,
    supplierTaxApplies: order.supplierTaxApplies,
    supplierTaxType: order.supplierTaxType,
    supplierTaxRate: order.supplierTaxRate,
    supplierTaxRules: order.supplierTaxRules,
    taxAmount: order.taxAmount,
    amountAfterTax: order.amountAfterTax,
    companyName: getCompanyName(),
    companyLogo: getCompanyLogo(),
    companyAddress,
    supplierId: bucket.supplierId,
    supplierName: bucket.supplierName,
    supplierCompanyName: bucket.supplierId != null ? getSupplierCompanyName(bucket.supplierId) || undefined : undefined,
    supplierLogo: bucket.supplierId != null ? getSupplierCompanyLogo(bucket.supplierId) || undefined : undefined,
    supplierEmail: bucket.supplierEmail,
    supplierAddress: bucket.supplierId != null ? getSupplierCompanyAddress(bucket.supplierId) : undefined,
    status: "PENDING_ORDER_ACKNOWLEDGE",
    items: bucket.items,
  }));
}

export function createDeliveryFromAcknowledgement(
  row: SupplierOrderAcknowledgementRecord,
): SupplierDeliveryRecord {
  return {
    localId: newTempId(),
    deliveryNo: generateDeliveryNo(),
    originalOrderNo: row.poNumber,
    acknowledgementLocalId: row.localId,
    poLocalId: row.poLocalId,
    poNumber: row.poNumber,
    sourcePrNumber: row.sourcePrNumber,
    sourceRequester: row.sourceRequester,
    createdDate: row.createdDate,
    createdBy: row.createdBy,
    department: row.department,
    currency: row.currency,
    paymentTerms: row.paymentTerms,
    subtotal: row.subtotal,
    supplierTaxApplies: row.supplierTaxApplies,
    supplierTaxType: row.supplierTaxType,
    supplierTaxRate: row.supplierTaxRate,
    supplierTaxRules: row.supplierTaxRules,
    taxAmount: row.taxAmount,
    amountAfterTax: row.amountAfterTax,
    companyName: row.companyName,
    companyLogo: row.companyLogo,
    companyAddress: row.companyAddress,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    supplierCompanyName: row.supplierCompanyName,
    supplierLogo: row.supplierLogo,
    supplierEmail: row.supplierEmail,
    supplierAddress: row.supplierAddress,
    status: "PENDING_DELIVERY",
    items: row.items.map((item) => ({ ...item })),
  };
}

export function createGrnFromDelivery(
  row: SupplierDeliveryRecord,
): SupplierGrnRecord {
  return {
    localId: newTempId(),
    deliveryNo: row.deliveryNo || row.poNumber,
    originalOrderNo: row.originalOrderNo || row.poNumber,
    deliveryLocalId: row.localId,
    poLocalId: row.poLocalId,
    poNumber: row.poNumber,
    sourcePrNumber: row.sourcePrNumber,
    sourceRequester: row.sourceRequester,
    createdDate: row.deliveredDate ?? row.createdDate,
    createdBy: row.createdBy,
    department: row.department,
    currency: row.currency,
    paymentTerms: row.paymentTerms,
    subtotal: row.subtotal,
    supplierTaxApplies: row.supplierTaxApplies,
    supplierTaxType: row.supplierTaxType,
    supplierTaxRate: row.supplierTaxRate,
    supplierTaxRules: row.supplierTaxRules,
    taxAmount: row.taxAmount,
    amountAfterTax: row.amountAfterTax,
    companyName: row.companyName,
    companyLogo: row.companyLogo,
    companyAddress: row.companyAddress,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    supplierCompanyName: row.supplierCompanyName,
    supplierLogo: row.supplierLogo,
    supplierEmail: row.supplierEmail,
    supplierAddress: row.supplierAddress,
    status: "PENDING_GRN",
    items: row.items.map((item) => ({ ...item })),
    sourceDiscrepancyGrnLocalId: row.sourceDiscrepancyGrnLocalId,
  };
}

export function createDeliveryFromGrnDiscrepancy(
  row: SupplierGrnRecord,
  deliveryNo?: string,
): SupplierDeliveryRecord {
  return {
    localId: newTempId(),
    deliveryNo: deliveryNo || generateDeliveryNo(),
    originalOrderNo: row.poNumber,
    acknowledgementLocalId: row.deliveryLocalId,
    poLocalId: row.poLocalId,
    poNumber: row.poNumber,
    sourcePrNumber: row.sourcePrNumber,
    sourceRequester: row.sourceRequester,
    createdDate: row.createdDate,
    createdBy: row.createdBy,
    department: row.department,
    currency: row.currency,
    paymentTerms: row.paymentTerms,
    subtotal: row.subtotal,
    supplierTaxApplies: row.supplierTaxApplies,
    supplierTaxType: row.supplierTaxType,
    supplierTaxRate: row.supplierTaxRate,
    supplierTaxRules: row.supplierTaxRules,
    taxAmount: row.taxAmount,
    amountAfterTax: row.amountAfterTax,
    companyName: row.companyName,
    companyLogo: row.companyLogo,
    companyAddress: row.companyAddress,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    supplierCompanyName: row.supplierCompanyName,
    supplierLogo: row.supplierLogo,
    supplierEmail: row.supplierEmail,
    supplierAddress: row.supplierAddress,
    status: "PENDING_DELIVERY",
    items: row.items.map((item) => ({ ...item })),
    sourceDiscrepancyGrnLocalId: row.localId,
  };
}

export async function hydrateSupplierOrderAcknowledgements(): Promise<
  SupplierOrderAcknowledgementRecord[]
> {
  const localRows = readLocalRows<SupplierOrderAcknowledgementRecord>(ORDER_ACKS_KEY);
  if (localRows.length) {
    supplierOrderAcknowledgementCache = [...localRows];
  }
  try {
    const remoteRows = localRows.length
      ? await fetchWorkflowRows<SupplierOrderAcknowledgementRecord>(ORDER_ACKS_STORE, 200)
      : await fetchWorkflowRowsForRecovery<SupplierOrderAcknowledgementRecord>(ORDER_ACKS_STORE);
    const pendingRows = getPendingWorkflowRows<SupplierOrderAcknowledgementRecord>(ORDER_ACKS_STORE);
    const rows = pendingRows ?? (isWorkflowSyncEnabled()
      ? remoteRows
      : mergeByLocalId(localRows, remoteRows));
    const hydratedRows = hydrateCompanyLogo(rows);
    supplierOrderAcknowledgementCache = hydratedRows;
    try {
      window.localStorage.setItem(ORDER_ACKS_KEY, JSON.stringify(hydratedRows));
    } catch {
      // Ignore local persistence errors to keep UI usable.
    }
    return hydratedRows;
  } catch {
    return loadSupplierOrderAcknowledgements();
  }
}

export async function hydrateSupplierDeliveries(): Promise<SupplierDeliveryRecord[]> {
  const localRows = readLocalRows<SupplierDeliveryRecord>(DELIVERIES_KEY);
  if (localRows.length) {
    supplierDeliveryCache = [...localRows];
  }
  try {
    const remoteRows = localRows.length
      ? await fetchWorkflowRows<SupplierDeliveryRecord>(DELIVERIES_STORE, 200)
      : await fetchWorkflowRowsForRecovery<SupplierDeliveryRecord>(DELIVERIES_STORE);
    const pendingRows = getPendingWorkflowRows<SupplierDeliveryRecord>(DELIVERIES_STORE);
    const rows = pendingRows ?? (isWorkflowSyncEnabled()
      ? remoteRows
      : mergeByLocalId(localRows, remoteRows));
    const hydratedRows = hydrateCompanyLogo(rows);
    supplierDeliveryCache = hydratedRows;
    try {
      window.localStorage.setItem(DELIVERIES_KEY, JSON.stringify(hydratedRows));
    } catch {
      // Ignore local persistence errors to keep UI usable.
    }
    return hydratedRows;
  } catch {
    return loadSupplierDeliveries();
  }
}

export async function hydrateSupplierGrns(): Promise<SupplierGrnRecord[]> {
  const localRows = readLocalRows<SupplierGrnRecord>(GRNS_KEY);
  if (localRows.length) {
    supplierGrnCache = [...localRows];
  }
  try {
    const remoteRows = localRows.length
      ? await fetchWorkflowRows<SupplierGrnRecord>(GRNS_STORE, 200)
      : await fetchWorkflowRowsForRecovery<SupplierGrnRecord>(GRNS_STORE);
    const pendingRows = getPendingWorkflowRows<SupplierGrnRecord>(GRNS_STORE);
    const rows = pendingRows ?? (isWorkflowSyncEnabled()
      ? remoteRows
      : mergeByLocalId(localRows, remoteRows));
    const hydratedRows = hydrateCompanyLogo(rows);
    supplierGrnCache = hydratedRows;
    try {
      window.localStorage.setItem(GRNS_KEY, JSON.stringify(hydratedRows));
    } catch {
      // Ignore local persistence errors to keep UI usable.
    }
    return hydratedRows;
  } catch {
    return loadSupplierGrns();
  }
}

export async function hydrateSupplierInvoices(): Promise<SupplierInvoiceRecord[]> {
  const localRows = readLocalRows<SupplierInvoiceRecord>(INVOICES_KEY);
  if (localRows.length) supplierInvoiceCache = [...localRows];
  try {
    const remoteRows = await loadSupplierFinanceInvoices();
    const rows = mergeInvoicesByLocalId(localRows, remoteRows);
    supplierInvoiceCache = rows;
    try { window.localStorage.setItem(INVOICES_KEY, JSON.stringify(rows)); } catch { /* best effort */ }
    return rows;
  } catch {
    return loadSupplierInvoices();
  }
}

export async function hydrateSupplierPayments(): Promise<SupplierPaymentRecord[]> {
  const localRows = readLocalRows<SupplierPaymentRecord>(PAYMENTS_KEY);
  if (localRows.length) supplierPaymentCache = [...localRows];
  try {
    const remoteRows = await loadSupplierFinancePayments();
    const rows = mergePaymentsByLocalId(localRows, remoteRows);
    supplierPaymentCache = rows;
    try { window.localStorage.setItem(PAYMENTS_KEY, JSON.stringify(rows)); } catch { /* best effort */ }
    return rows;
  } catch {
    return loadSupplierPayments();
  }
}

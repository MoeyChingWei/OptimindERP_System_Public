// Real, database-backed purchasing E2E test for the designated demo accounts.
// It creates an explicitly labelled TEST record and intentionally preserves it
// as an auditable demo trail. It does not call a real banking provider.
import "dotenv/config";

import prisma from "../config/prisma.js";
import { readLiveTestEmails } from "./live-test-emails.js";

const baseUrl = process.env.E2E_BASE_URL || "http://localhost:4000";
const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
const testId = `E2E-LIVE-${stamp}`;
const date = new Date().toISOString().slice(0, 10);

const accountSpecs = [
  ["employee", "Employee"],
  ["executive", "Department Executive"],
  ["manager", "Manager"],
  ["supplier", "Supplier"],
  ["finance", "Treasury / Finance Officer"],
  ["payment", "Payment Team"],
  ["admin", "Admin"],
];

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${options.method || "GET"} ${path}: ${payload.message || response.statusText}`);
  return payload;
}

async function readStore(store) {
  const first = await request(`/api/workflow/${store}?limit=500&offset=0`);
  const rows = [...(first.rows || [])];
  for (let offset = rows.length; offset < Number(first.total || 0); offset += 500) {
    const page = await request(`/api/workflow/${store}?limit=500&offset=${offset}`);
    rows.push(...(page.rows || []));
  }
  return rows;
}

async function putStore(store, rows, baseLocalIds) {
  return request(`/api/workflow/${store}`, {
    method: "PUT",
    body: JSON.stringify({ rows, baseLocalIds }),
  });
}

async function createWorkflowRow(store, row) {
  const rows = await readStore(store);
  if (rows.some((item) => item.localId === row.localId)) throw new Error(`Test ID collision in ${store}`);
  await putStore(store, [...rows, row], rows.map((item) => item.localId));
}

async function transitionWorkflowRow(store, localId, patch) {
  const rows = await readStore(store);
  const original = rows.find((item) => item.localId === localId);
  if (!original) throw new Error(`${store}/${localId} was not found`);
  const next = { ...original, ...patch };
  await putStore(store, rows.map((item) => item.localId === localId ? next : item), rows.map((item) => item.localId));
  const persisted = (await readStore(store)).find((item) => item.localId === localId);
  if (!persisted || persisted.status !== next.status) throw new Error(`${store}/${localId} did not persist ${next.status}`);
  return persisted;
}

function actor(user) {
  return { userId: user.id, email: user.email };
}

function invoicePayload(path, user, body = {}) {
  return request(path, { method: "POST", body: JSON.stringify({ ...actor(user), ...body }) });
}

const emails = readLiveTestEmails(...accountSpecs.map(([key]) => key));
const accounts = {};
for (const [key, role] of accountSpecs) {
  const email = emails[key];
  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" }, isActive: true }, select: { id: true, email: true, role: true, name: true } });
  if (!user || user.role !== role) throw new Error(`Account validation failed for ${email}; expected ${role}, found ${user?.role || "missing"}`);
  accounts[key] = user;
}

const item = {
  tempId: `item-${testId}`,
  itemName: `E2E workflow item ${testId}`,
  itemDescription: `Real E2E test record — ${testId}`,
  itemCategory: "IT Equipment",
  quantity: 1,
  unitPrice: 1,
  taxRate: 0,
  unitOfMeasurement: "unit",
  supplierId: accounts.supplier.id,
  supplierName: accounts.supplier.name || "Ah Wei (Supplier)",
  supplierEmail: accounts.supplier.email,
};
const common = {
  poLocalId: `po-${testId}`,
  poNumber: `PO-${testId}`,
  sourcePrNumber: `PR-${testId}`,
  sourceRequester: accounts.employee.name || accounts.employee.email,
  createdBy: accounts.employee.email,
  createdDate: date,
  requestDate: date,
  department: "IT",
  currency: "MYR",
  paymentTerms: "Within 7 days",
  supplierId: accounts.supplier.id,
  supplierName: accounts.supplier.name || "Ah Wei (Supplier)",
  supplierEmail: accounts.supplier.email,
  companyName: "FYP Company Sdn Bhd",
  companyAddress: "E2E test record only",
  items: [item],
};

const ids = {
  pr: `pr-${testId}`,
  po: common.poLocalId,
  acknowledgement: `ack-${testId}`,
  originalDelivery: `delivery-original-${testId}`,
  redelivery: `delivery-redelivery-${testId}`,
  originalGrn: `grn-original-${testId}`,
  replacementGrn: `grn-replacement-${testId}`,
};

try {
  await createWorkflowRow("purchase-requests", {
    localId: ids.pr,
    prNumber: common.sourcePrNumber,
    status: "DRAFT",
    createdByUserId: accounts.employee.id,
    createdByEmail: accounts.employee.email,
    requesterRole: accounts.employee.role,
    ...common,
  });
  await transitionWorkflowRow("purchase-requests", ids.pr, { status: "SUBMITTED", submittedBy: accounts.employee.email });
  await transitionWorkflowRow("purchase-requests", ids.pr, { status: "APPROVED", approvedBy: accounts.executive.email, approvedDate: date });

  await createWorkflowRow("purchase-orders", { localId: ids.po, status: "DRAFT", ...common });
  await transitionWorkflowRow("purchase-orders", ids.po, { status: "SUBMITTED", submittedBy: accounts.executive.email });
  await transitionWorkflowRow("purchase-orders", ids.po, { status: "APPROVED", approvedBy: accounts.manager.email, approvedDate: date });

  await createWorkflowRow("supplier-order-acks", { localId: ids.acknowledgement, status: "PENDING_ORDER_ACKNOWLEDGE", acknowledgementNo: `ACK-${testId}`, ...common });
  await transitionWorkflowRow("supplier-order-acks", ids.acknowledgement, { status: "APPROVED", acknowledgedBy: accounts.supplier.email, acknowledgedDate: date });

  await createWorkflowRow("deliveries", { localId: ids.originalDelivery, deliveryNo: `DLV-ORIGINAL-${testId}`, acknowledgementLocalId: ids.acknowledgement, status: "PENDING_DELIVERY", ...common });
  await transitionWorkflowRow("deliveries", ids.originalDelivery, { status: "DELIVERED", deliveredBy: accounts.supplier.email, deliveredDate: date });

  await createWorkflowRow("grns", { localId: ids.originalGrn, deliveryLocalId: ids.originalDelivery, deliveryNo: `DLV-ORIGINAL-${testId}`, status: "PENDING_GRN", ...common });
  await transitionWorkflowRow("grns", ids.originalGrn, { status: "DISCREPANCY", discrepancyReason: `E2E redelivery test — ${testId}` });

  await createWorkflowRow("deliveries", { localId: ids.redelivery, deliveryNo: `DLV-REDELIVERY-${testId}`, acknowledgementLocalId: ids.originalDelivery, sourceDiscrepancyGrnLocalId: ids.originalGrn, status: "PENDING_DELIVERY", ...common });
  await transitionWorkflowRow("deliveries", ids.redelivery, { status: "DELIVERED", deliveredBy: accounts.supplier.email, deliveredDate: date });

  await createWorkflowRow("grns", { localId: ids.replacementGrn, deliveryLocalId: ids.redelivery, deliveryNo: `DLV-REDELIVERY-${testId}`, sourceDiscrepancyGrnLocalId: ids.originalGrn, status: "PENDING_GRN", ...common });
  const receivedGrn = await transitionWorkflowRow("grns", ids.replacementGrn, { status: "RECEIVED", completedDate: date });
  await transitionWorkflowRow("grns", ids.originalGrn, { discrepancyResolutionStatus: "RESOLVED", resolvedByGrnLocalId: ids.replacementGrn, resolvedDate: date });

  const invoiceCreation = await invoicePayload("/api/supplier-finance/invoices/from-grn", accounts.employee, { grn: receivedGrn });
  const invoice = invoiceCreation.invoice;
  if (!Array.isArray(invoice.relatedGrnLocalIds) || !invoice.relatedGrnLocalIds.includes(ids.originalGrn) || !invoice.relatedGrnLocalIds.includes(ids.replacementGrn)) {
    throw new Error("The generated invoice is not linked to both GRNs in the redelivery chain");
  }
  const submitted = await invoicePayload(`/api/supplier-finance/invoices/${encodeURIComponent(invoice.localId)}/submit`, accounts.supplier);
  const approved = await invoicePayload(`/api/supplier-finance/invoices/${encodeURIComponent(invoice.localId)}/approve`, accounts.finance);
  const proof = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL5xQAAAABJRU5ErkJggg==";
  const paid = await invoicePayload(`/api/supplier-finance/payments/${encodeURIComponent(approved.payment.localId)}/process`, accounts.payment, {
    paymentMethod: "E2E test transfer",
    paidDate: date,
    transactionReference: `TX-${testId}`,
    remarks: `Real system E2E test — ${testId}`,
    attachment: { attachmentName: `payment-proof-${testId}.png`, attachmentType: "image/png", attachmentDataUrl: proof },
  });
  if (submitted.invoice.status !== "SUBMITTED" || approved.invoice.status !== "APPROVED" || paid.payment.status !== "PAID") {
    throw new Error("Supplier finance lifecycle did not reach SUBMITTED → APPROVED → PAID");
  }

  const adminInvoices = await request(`/api/supplier-finance/invoices?userId=${accounts.admin.id}&email=${encodeURIComponent(accounts.admin.email)}`);
  if (!adminInvoices.invoices?.some((row) => row.localId === invoice.localId)) throw new Error("Admin account cannot read the completed E2E invoice");

  await new Promise((resolve) => setTimeout(resolve, 2500));
  const notificationRefs = [ids.pr, ids.po, ids.acknowledgement, ids.originalDelivery, ids.redelivery, ids.originalGrn, ids.replacementGrn, invoice.localId, approved.payment.localId];
  const notifications = await prisma.notification.findMany({ where: { refId: { in: notificationRefs } }, select: { title: true, refId: true, userId: true }, orderBy: { createdAt: "asc" } });

  console.log(JSON.stringify({
    ok: true,
    testId,
    accounts: Object.fromEntries(Object.entries(accounts).map(([key, user]) => [key, { id: user.id, email: user.email, role: user.role }])),
    states: {
      purchaseRequest: "APPROVED",
      purchaseOrder: "APPROVED",
      acknowledgement: "APPROVED",
      originalGrn: "DISCREPANCY / RESOLVED",
      replacementGrn: "RECEIVED",
      invoice: approved.invoice.status,
      payment: paid.payment.status,
    },
    invoice: { localId: invoice.localId, invoiceNumber: invoice.invoiceNumber, linkedGrnLocalIds: invoice.relatedGrnLocalIds },
    payment: { localId: paid.payment.localId, paymentNumber: paid.payment.paymentNumber, status: paid.payment.status },
    notificationCount: notifications.length,
    notificationTitles: [...new Set(notifications.map((notification) => notification.title))],
  }, null, 2));
} finally {
  await prisma.$disconnect();
}

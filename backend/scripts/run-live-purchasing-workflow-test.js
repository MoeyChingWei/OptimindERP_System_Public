// Controlled live notification-flow verification for the designated accounts.
// It runs the real workflow state-transition code with in-memory workflow
// fixtures, so it sends real SMTP email without changing production records.
import 'dotenv/config';
import { readLiveTestEmails } from './live-test-emails.js';

if (process.env.EMAIL_DRY_RUN === 'true') {
  throw new Error('EMAIL_DRY_RUN is enabled. Refusing to run a live workflow email test.');
}

const prisma = (await import('../config/prisma.js')).default;
const { ROLES } = await import('../constants/roles.js');
const { processWorkflowNotifications } = await import('../services/notifications.js');

const emails = readLiveTestEmails('employee', 'executive', 'manager', 'supplier', 'finance', 'payment');
const users = [
  { id: 8, email: emails.employee, role: ROLES.EMPLOYEE, department: 'IT', isActive: true },
  { id: 4, email: emails.executive, role: ROLES.DEPARTMENT_EXECUTIVE, department: 'IT', isActive: true },
  { id: 9, email: emails.manager, role: ROLES.MANAGER, department: 'IT', isActive: true },
  { id: 6, email: emails.supplier, role: ROLES.SUPPLIER, isActive: true },
  { id: 203, email: emails.finance, role: ROLES.TREASURY_FINANCE_OFFICER, department: 'Finance', isActive: true },
  { id: 204, email: emails.payment, role: ROLES.PAYMENT_TEAM, department: 'Finance', isActive: true },
];
const notifications = [];
const payments = new Map();
const testId = `AUTOMATION-TEST-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;
const requesterPr = { localId: `pr-${testId}`, prNumber: `PR-${testId}`, createdByEmail: users[0].email };

// Scope role resolution to the explicit accounts provided by the user. These
// stubs avoid production database writes while retaining actual email delivery.
prisma.user.findMany = async ({ where = {} } = {}) => users.filter((user) => {
  const roles = where.role?.in;
  const department = where.department?.equals;
  return (!roles || roles.includes(user.role)) && (!department || user.department === department) && user.isActive;
});
prisma.user.findFirst = async ({ where = {} } = {}) => {
  const email = String(where.email?.equals || '').toLowerCase();
  return users.find((user) => user.email === email && user.isActive) || null;
};
prisma.notification.createMany = async ({ data }) => {
  notifications.push(...data);
  return { count: data.length };
};
prisma.purchaseRequestRecord.findMany = async () => [{ payload: requesterPr }];
prisma.supplierPaymentRecordStore.findUnique = async ({ where }) => payments.get(where.localId) || null;
prisma.supplierPaymentRecordStore.create = async ({ data }) => {
  const record = { payload: data.payload };
  payments.set(data.localId, record);
  return record;
};

const rows = (payload) => [{ localId: payload.localId, payload }];
const pr = {
  ...requesterPr,
  status: 'SUBMITTED',
  requesterRole: ROLES.EMPLOYEE,
  requesterName: 'Automation Test Employee',
  department: 'IT',
  requestDate: new Date().toISOString().slice(0, 10),
  currency: 'MYR',
  paymentTerms: '30 days',
  items: [{ itemName: 'Automation workflow test item', itemDescription: 'No order or database record is created', quantity: 1, unit: 'unit', unitPrice: 1, taxRate: 0 }],
};
const po = {
  ...pr,
  localId: `po-${testId}`,
  poNumber: `PO-${testId}`,
  sourcePrNumber: pr.prNumber,
  sourceRequester: pr.requesterName,
  createdDate: pr.requestDate,
  supplierEmail: users[3].email,
  supplierName: 'Automation Test Supplier',
  supplierCompanyName: 'Automation Test Supplier Sdn Bhd',
  supplierAddress: 'Test address only',
  companyAddress: 'OptiMind test environment',
};

async function transition(name, store, previous, next, expectedTitles) {
  const start = notifications.length;
  await processWorkflowNotifications(store, previous, next);
  const titles = notifications.slice(start).map((notification) => notification.title);
  for (const title of expectedTitles) {
    if (!titles.includes(title)) throw new Error(`${name}: missing "${title}" notification.`);
  }
  return { transition: name, notifications: titles.join(' | ') };
}

const results = [];
results.push(await transition('PR submitted', 'purchase-requests', [], rows(pr), ['Purchase Request Generated', 'New Purchase Request Approval']));
results.push(await transition('PR change requested', 'purchase-requests', rows(pr), rows({ ...pr, status: 'REQUEST_CHANGE' }), ['Purchase Request - Changes Requested']));
results.push(await transition('PR rejected', 'purchase-requests', rows(pr), rows({ ...pr, status: 'REJECTED', rejectedBy: 'Automation Test Executive', rejectionReason: `Automation test only (${testId})` }), ['Purchase Request Rejected']));
results.push(await transition('PO submitted', 'purchase-orders', [], rows({ ...po, status: 'SUBMITTED' }), ['New Purchase Order Approval']));
results.push(await transition('PO approved', 'purchase-orders', rows({ ...po, status: 'SUBMITTED' }), rows({ ...po, status: 'APPROVED' }), ['Purchase Order Approved']));
results.push(await transition('PO rejected', 'purchase-orders', rows({ ...po, status: 'SUBMITTED' }), rows({ ...po, status: 'REJECTED', rejectedBy: 'Automation Test Manager', rejectionReason: `Automation test only (${testId})` }), ['Purchase Order Rejected']));
const acknowledgement = { ...po, localId: `ack-${testId}`, status: 'PENDING_ORDER_ACKNOWLEDGE' };
results.push(await transition('Supplier acknowledgement requested', 'supplier-order-acks', [], rows(acknowledgement), ['New Order Acknowledge Request']));
results.push(await transition('Supplier acknowledgement approved', 'supplier-order-acks', rows(acknowledgement), rows({ ...acknowledgement, status: 'APPROVED' }), ['Order Acknowledged By Supplier']));
results.push(await transition('Supplier acknowledgement rejected', 'supplier-order-acks', rows(acknowledgement), rows({ ...acknowledgement, status: 'REJECTED', rejectedBy: 'Automation Test Supplier', rejectionReason: `Automation test only (${testId})` }), ['Supplier Rejected Acknowledgement']));
const delivery = { ...po, localId: `delivery-${testId}`, deliveryNo: `DEL-${testId}`, status: 'PENDING_DELIVERY' };
results.push(await transition('Delivery pending', 'deliveries', [], rows(delivery), ['Supplier Started New Delivery']));
results.push(await transition('Delivery delivered', 'deliveries', rows(delivery), rows({ ...delivery, status: 'DELIVERED' }), ['Order Delivered']));
const grn = { ...po, localId: `grn-${testId}`, deliveryNo: `GRN-${testId}`, status: 'PENDING' };
results.push(await transition('GRN received', 'grns', rows(grn), rows({ ...grn, status: 'RECEIVED' }), ['Order Completed', 'Item Completed']));
results.push(await transition('GRN discrepancy', 'grns', rows(grn), rows({ ...grn, status: 'DISCREPANCY', discrepancyReason: `Automation test only (${testId})` }), ['Discrepancy Reported', 'GRN Discrepancy Detected']));
const invoice = { ...po, localId: `invoice-submitted-${testId}`, invoiceNumber: `INV-${testId}`, grandTotal: 1, status: 'SUBMITTED' };
results.push(await transition('Supplier invoice submitted', 'supplier-invoices', [], rows(invoice), ['Supplier Invoice Pending Approval']));
const approvedInvoice = { ...po, localId: `invoice-approved-${testId}`, invoiceNumber: `INV-APPROVED-${testId}`, grandTotal: 1, status: 'APPROVED' };
results.push(await transition('Supplier invoice approved', 'supplier-invoices', rows({ ...approvedInvoice, status: 'SUBMITTED' }), rows(approvedInvoice), ['Payment Pending Processing', 'Supplier Invoice Approved']));
const rejectedInvoice = { ...po, localId: `invoice-rejected-${testId}`, invoiceNumber: `INV-REJECTED-${testId}`, grandTotal: 1, status: 'REJECTED', rejectionReason: `Automation test only (${testId})` };
results.push(await transition('Supplier invoice rejected', 'supplier-invoices', rows({ ...rejectedInvoice, status: 'SUBMITTED' }), rows(rejectedInvoice), ['Supplier Invoice Rejected']));
const payment = { ...po, localId: `payment-${testId}`, paymentNumber: `PAY-${testId}`, invoiceNumber: approvedInvoice.invoiceNumber, status: 'PAID', transactionReference: `TX-${testId}` };
results.push(await transition('Supplier payment paid', 'supplier-payments', rows({ ...payment, status: 'PENDING_PAYMENT' }), rows(payment), ['Supplier Payment Completed']));

console.table(results);
console.log(`Live workflow test completed: ${results.length} transitions and ${notifications.length} in-app notifications. Test ID: ${testId}`);

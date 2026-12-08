// Controlled live SMTP verification for the designated OptiMind test accounts.
// This sends real email but does not create or update workflow database rows.
import 'dotenv/config';
import { readLiveTestEmails } from './live-test-emails.js';

if (process.env.EMAIL_DRY_RUN === 'true') {
  throw new Error('EMAIL_DRY_RUN is enabled. Refusing to run a live email test.');
}

const {
  sendDetailedSupplierDiscrepancyEmail,
  sendDetailedSupplierPendingOrderEmail,
  sendPurchaseOrderWorkflowEmail,
  sendPurchaseRequestWorkflowEmail,
} = await import('../services/emailNotifications.js');
const {
  emailBudgetAdjustmentRequested,
  emailBudgetAdjustmentReviewed,
  emailNextMonthBudgetReviewed,
  emailNextMonthBudgetSubmitted,
} = await import('../services/notification-service.js');

const recipients = readLiveTestEmails('employee', 'executive', 'manager', 'supplier', 'finance');
const testId = `AUTOMATION-TEST-${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}`;
const pr = {
  prNumber: `PR-${testId}`,
  requesterName: 'Automation Test Employee',
  createdByEmail: recipients.employee,
  department: 'IT',
  requestDate: new Date().toISOString().slice(0, 10),
  currency: 'MYR',
  paymentTerms: '30 days',
  rejectionReason: `Automation test rejection (${testId})`,
  items: [{ itemName: 'Automation email test item', itemDescription: 'No order will be created', quantity: 1, unit: 'unit', unitPrice: 1, taxRate: 0 }],
};
const po = {
  ...pr,
  poNumber: `PO-${testId}`,
  sourcePrNumber: pr.prNumber,
  sourceRequester: pr.requesterName,
  createdDate: pr.requestDate,
  supplierName: 'Automation Test Supplier',
  supplierCompanyName: 'Automation Test Supplier Sdn Bhd',
  supplierEmail: recipients.supplier,
  supplierAddress: 'Test address only',
  companyAddress: 'OptiMind test environment',
};

const checks = [
  ['PR submitted → Department Executive', () => sendPurchaseRequestWorkflowEmail({ event: 'SUBMITTED', record: pr, recipients: [recipients.executive] })],
  ['PR approved → Employee', () => sendPurchaseRequestWorkflowEmail({ event: 'APPROVED', record: pr, recipients: [recipients.employee] })],
  ['PR rejected → Employee', () => sendPurchaseRequestWorkflowEmail({ event: 'REJECTED', record: pr, recipients: [recipients.employee] })],
  ['PO submitted → Manager', () => sendPurchaseOrderWorkflowEmail({ event: 'SUBMITTED', record: po, recipients: [recipients.manager] })],
  ['PO approved → Employee', () => sendPurchaseOrderWorkflowEmail({ event: 'APPROVED', record: po, recipients: [recipients.employee] })],
  ['PO rejected → Employee', () => sendPurchaseOrderWorkflowEmail({ event: 'REJECTED', record: po, recipients: [recipients.employee] })],
  ['PO acknowledgement → Supplier', () => sendDetailedSupplierPendingOrderEmail({ supplierEmail: recipients.supplier, supplierName: po.supplierName, orderNo: po.poNumber, record: po })],
  ['GRN discrepancy → Supplier', () => sendDetailedSupplierDiscrepancyEmail({ supplierEmail: recipients.supplier, supplierName: po.supplierName, orderNo: po.poNumber, discrepancyReason: `Automation test only (${testId})`, record: po })],
  ['Budget adjustment submitted → Finance', () => emailBudgetAdjustmentRequested({ recipientEmail: recipients.finance, departmentName: 'IT', year: 2026, month: 9, requestedAmount: 1, reason: `Automation test only (${testId})` })],
  ['Budget adjustment approved → Employee', () => emailBudgetAdjustmentReviewed({ recipientEmail: recipients.employee, recipientName: pr.requesterName, departmentName: 'IT', year: 2026, month: 9, requestedAmount: 1, newTotal: 100001, status: 'approved', reviewComment: `Automation test only (${testId})` })],
  ['Budget adjustment rejected → Employee', () => emailBudgetAdjustmentReviewed({ recipientEmail: recipients.employee, recipientName: pr.requesterName, departmentName: 'IT', year: 2026, month: 9, requestedAmount: 1, status: 'rejected', reviewComment: `Automation test only (${testId})` })],
  ['Next-month budget submitted → Finance', () => emailNextMonthBudgetSubmitted(recipients.finance, 'IT', 2026, 10, 100000, 100001, `Automation test only (${testId})`)],
  ['Next-month budget approved → Employee', () => emailNextMonthBudgetReviewed({ recipientEmail: recipients.employee, recipientName: pr.requesterName, departmentName: 'IT', year: 2026, month: 10, proposedAmount: 100001, status: 'approved', reviewComment: `Automation test only (${testId})` })],
];

const results = [];
for (const [name, send] of checks) {
  try {
    const result = await send();
    results.push({ name, sent: Boolean(result?.sent), accepted: (result?.accepted || []).join(', '), rejected: (result?.rejected || []).join(', '), error: result?.reason || '' });
  } catch (error) {
    results.push({ name, sent: false, accepted: '', rejected: '', error: error?.message || String(error) });
  }
}

console.table(results);
const failures = results.filter((result) => !result.sent || result.rejected || result.error);
if (failures.length) {
  throw new Error(`${failures.length} live automation email check(s) did not receive SMTP acceptance.`);
}
console.log(`Live automation email test completed: ${results.length} messages accepted by SMTP. Test ID: ${testId}`);

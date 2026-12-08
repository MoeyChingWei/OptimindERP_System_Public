// Safe regression check for all purchasing and budget email templates.
// It intentionally never contacts SMTP: EMAIL_DRY_RUN is set before imports.
process.env.EMAIL_DRY_RUN = 'true';

const {
  sendDetailedSupplierDiscrepancyEmail,
  sendDetailedSupplierPendingOrderEmail,
  sendSupplierAcknowledgementRejectedEmail,
  sendPurchaseOrderWorkflowEmail,
  sendPurchaseRequestWorkflowEmail,
} = await import('../services/emailNotifications.js');
const {
  emailBudgetAdjustmentRequested,
  emailBudgetAdjustmentReviewed,
  emailNextMonthBudgetReviewed,
  emailNextMonthBudgetSubmitted,
} = await import('../services/notification-service.js');

const requesterEmail = 'requester@example.test';
const approverEmail = 'approver@example.test';
const supplierEmail = 'supplier@example.test';
const purchaseRequest = {
  prNumber: 'PR-EMAIL-TEST-001',
  requesterName: 'Workflow Requester',
  createdByEmail: requesterEmail,
  department: 'IT',
  requestDate: '2026-09-12',
  currency: 'MYR',
  paymentTerms: '30 days',
  rejectionReason: 'Insufficient justification',
  rejectedBy: 'Workflow Approver',
  items: [{ itemName: 'Test laptop', itemDescription: 'Automation email fixture', quantity: 1, unit: 'unit', unitPrice: 2500, taxRate: 6 }],
};
const purchaseOrder = {
  ...purchaseRequest,
  poNumber: 'PO-EMAIL-TEST-001',
  sourcePrNumber: purchaseRequest.prNumber,
  sourceRequester: 'Workflow Requester',
  createdDate: '2026-09-12',
  supplierName: 'Workflow Supplier',
  supplierCompanyName: 'Workflow Supplier Sdn Bhd',
  supplierEmail,
  supplierAddress: 'Kuala Lumpur',
  companyAddress: 'Kampar, Perak',
};

const checks = [
  ['PR submitted', () => sendPurchaseRequestWorkflowEmail({ event: 'SUBMITTED', record: purchaseRequest, recipients: [approverEmail] })],
  ['PR approved', () => sendPurchaseRequestWorkflowEmail({ event: 'APPROVED', record: purchaseRequest, recipients: [requesterEmail] })],
  ['PR rejected', () => sendPurchaseRequestWorkflowEmail({ event: 'REJECTED', record: purchaseRequest, recipients: [requesterEmail] })],
  ['PO submitted', () => sendPurchaseOrderWorkflowEmail({ event: 'SUBMITTED', record: purchaseOrder, recipients: [approverEmail] })],
  ['PO approved', () => sendPurchaseOrderWorkflowEmail({ event: 'APPROVED', record: purchaseOrder, recipients: [requesterEmail] })],
  ['PO rejected', () => sendPurchaseOrderWorkflowEmail({ event: 'REJECTED', record: purchaseOrder, recipients: [requesterEmail] })],
  ['Supplier acknowledgement rejected', () => sendSupplierAcknowledgementRejectedEmail({ record: purchaseOrder, recipients: [requesterEmail] })],
  ['Supplier acknowledgement requested', () => sendDetailedSupplierPendingOrderEmail({ supplierEmail, supplierName: purchaseOrder.supplierName, orderNo: purchaseOrder.poNumber, record: purchaseOrder })],
  ['Supplier discrepancy reported', () => sendDetailedSupplierDiscrepancyEmail({ supplierEmail, supplierName: purchaseOrder.supplierName, orderNo: purchaseOrder.poNumber, discrepancyReason: 'Quantity mismatch', record: purchaseOrder })],
  ['Budget adjustment submitted', () => emailBudgetAdjustmentRequested({ recipientEmail: approverEmail, departmentName: 'IT', year: 2026, month: 9, requestedAmount: 5000, reason: 'Urgent equipment replacement' })],
  ['Budget adjustment approved', () => emailBudgetAdjustmentReviewed({ recipientEmail: requesterEmail, recipientName: 'Workflow Requester', departmentName: 'IT', year: 2026, month: 9, requestedAmount: 5000, newTotal: 105000, status: 'approved', reviewComment: 'Approved for urgent replacement' })],
  ['Budget adjustment rejected', () => emailBudgetAdjustmentReviewed({ recipientEmail: requesterEmail, recipientName: 'Workflow Requester', departmentName: 'IT', year: 2026, month: 9, requestedAmount: 5000, status: 'rejected', rejectedBy: 'Workflow Finance Reviewer', requestReason: 'Urgent equipment replacement', submittedAt: '2026-09-12', reviewedAt: '2026-09-13', reviewComment: 'Please provide a quotation' })],
  ['Next-month budget submitted', () => emailNextMonthBudgetSubmitted(approverEmail, 'IT', 2026, 10, 95000, 100000, 'Forecast adjustment')],
  ['Next-month budget approved', () => emailNextMonthBudgetReviewed({ recipientEmail: requesterEmail, recipientName: 'Workflow Requester', departmentName: 'IT', year: 2026, month: 10, proposedAmount: 100000, status: 'approved', reviewComment: 'Approved' })],
  ['Next-month budget rejected', () => emailNextMonthBudgetReviewed({ recipientEmail: requesterEmail, recipientName: 'Workflow Requester', departmentName: 'IT', year: 2026, month: 10, proposedAmount: 100000, status: 'rejected', rejectedBy: 'Workflow Finance Reviewer', requestReason: 'Forecast adjustment', submittedAt: '2026-09-12', reviewedAt: '2026-09-13', reviewComment: 'Please revise the forecast' })],
];

const results = await Promise.all(checks.map(async ([name, send]) => {
  const result = await send();
  if (!result?.dryRun || !Array.isArray(result.accepted) || result.accepted.length === 0) {
    throw new Error(`${name}: expected a rendered dry-run email result`);
  }
  return { name, recipients: result.accepted.join(', ') };
}));

console.table(results);
console.log(`Verified ${results.length} automation email paths in dry-run mode. No email was sent.`);

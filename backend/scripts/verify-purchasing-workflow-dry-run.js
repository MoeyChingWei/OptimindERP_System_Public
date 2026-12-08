// End-to-end notification regression for the purchasing state machine.
// It replaces Prisma delegates with local fixtures and enables email dry-run,
// so it exercises workflow transitions without modifying a real database or
// delivering email to real users.
process.env.EMAIL_DRY_RUN = 'true';

const prisma = (await import('../config/prisma.js')).default;
const { ROLES } = await import('../constants/roles.js');
const { processWorkflowNotifications } = await import('../services/notifications.js');

const users = [
  { id: 1, email: 'requester@example.test', role: ROLES.EMPLOYEE, department: 'IT', isActive: true },
  { id: 2, email: 'executive@example.test', role: ROLES.DEPARTMENT_EXECUTIVE, department: 'IT', isActive: true },
  { id: 3, email: 'manager@example.test', role: ROLES.MANAGER, department: 'IT', isActive: true },
  { id: 4, email: 'supplier@example.test', role: ROLES.SUPPLIER, isActive: true },
  { id: 5, email: 'finance@example.test', role: ROLES.TREASURY_FINANCE_OFFICER, isActive: true },
  { id: 6, email: 'payment@example.test', role: ROLES.PAYMENT_TEAM, isActive: true },
];
const notifications = [];
const payments = new Map();
const requesterPr = { localId: 'pr-workflow-001', prNumber: 'PR-WORKFLOW-001', createdByEmail: users[0].email };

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
const base = {
  ...requesterPr,
  requesterRole: ROLES.EMPLOYEE,
  requesterName: 'Workflow Requester',
  department: 'IT',
  currency: 'MYR',
  paymentTerms: '30 days',
  items: [{ itemName: 'Workflow fixture', quantity: 1, unit: 'unit', unitPrice: 100 }],
};
const po = {
  ...base,
  localId: 'po-workflow-001',
  poNumber: 'PO-WORKFLOW-001',
  sourcePrNumber: requesterPr.prNumber,
  sourceRequester: 'Workflow Requester',
  supplierEmail: users[3].email,
  supplierName: 'Workflow Supplier',
  supplierCompanyName: 'Workflow Supplier Sdn Bhd',
  createdDate: '2026-09-12',
};

async function verify(name, store, previous, next, expectedTitles) {
  const start = notifications.length;
  await processWorkflowNotifications(store, previous, next);
  const actualTitles = notifications.slice(start).map((notification) => notification.title);
  for (const title of expectedTitles) {
    if (!actualTitles.includes(title)) {
      throw new Error(`${name}: missing notification "${title}". Received: ${actualTitles.join(', ') || '(none)'}`);
    }
  }
  return { name, notifications: actualTitles.join(' | ') };
}

const results = [];
results.push(await verify('PR submitted', 'purchase-requests', [], rows({ ...base, status: 'SUBMITTED' }), ['Purchase Request Generated', 'New Purchase Request Approval']));
results.push(await verify('PR change requested', 'purchase-requests', rows({ ...base, status: 'SUBMITTED' }), rows({ ...base, status: 'REQUEST_CHANGE' }), ['Purchase Request - Changes Requested']));
results.push(await verify('PR rejected', 'purchase-requests', rows({ ...base, status: 'SUBMITTED' }), rows({ ...base, status: 'REJECTED', rejectedBy: 'Department Executive', rejectionReason: 'Please revise' }), ['Purchase Request Rejected']));
results.push(await verify('PO submitted', 'purchase-orders', [], rows({ ...po, status: 'SUBMITTED' }), ['New Purchase Order Approval']));
results.push(await verify('PO approved', 'purchase-orders', rows({ ...po, status: 'SUBMITTED' }), rows({ ...po, status: 'APPROVED' }), ['Purchase Order Approved']));
results.push(await verify('PO rejected', 'purchase-orders', rows({ ...po, status: 'SUBMITTED' }), rows({ ...po, status: 'REJECTED', rejectedBy: 'Manager', rejectionReason: 'Incorrect supplier' }), ['Purchase Order Rejected']));
results.push(await verify('Supplier acknowledgement requested', 'supplier-order-acks', [], rows({ ...po, localId: 'ack-workflow-001', status: 'PENDING_ORDER_ACKNOWLEDGE' }), ['New Order Acknowledge Request']));
results.push(await verify('Supplier acknowledgement approved', 'supplier-order-acks', rows({ ...po, localId: 'ack-workflow-001', status: 'PENDING_ORDER_ACKNOWLEDGE' }), rows({ ...po, localId: 'ack-workflow-001', status: 'APPROVED' }), ['Order Acknowledged By Supplier']));
results.push(await verify('Supplier acknowledgement rejected', 'supplier-order-acks', rows({ ...po, localId: 'ack-workflow-001', status: 'PENDING_ORDER_ACKNOWLEDGE' }), rows({ ...po, localId: 'ack-workflow-001', status: 'REJECTED', rejectedBy: 'Supplier', rejectionReason: 'Out of stock' }), ['Supplier Rejected Acknowledgement']));
results.push(await verify('Delivery pending', 'deliveries', [], rows({ ...po, localId: 'delivery-workflow-001', deliveryNo: 'DEL-WORKFLOW-001', status: 'PENDING_DELIVERY' }), ['Supplier Started New Delivery']));
results.push(await verify('Delivery completed', 'deliveries', rows({ ...po, localId: 'delivery-workflow-001', deliveryNo: 'DEL-WORKFLOW-001', status: 'PENDING_DELIVERY' }), rows({ ...po, localId: 'delivery-workflow-001', deliveryNo: 'DEL-WORKFLOW-001', status: 'DELIVERED' }), ['Order Delivered']));
results.push(await verify('GRN received', 'grns', rows({ ...po, localId: 'grn-workflow-001', status: 'PENDING' }), rows({ ...po, localId: 'grn-workflow-001', status: 'RECEIVED' }), ['Order Completed', 'Item Completed']));
results.push(await verify('GRN discrepancy', 'grns', rows({ ...po, localId: 'grn-workflow-001', status: 'PENDING' }), rows({ ...po, localId: 'grn-workflow-001', status: 'DISCREPANCY', discrepancyReason: 'Quantity mismatch' }), ['Discrepancy Reported', 'GRN Discrepancy Detected']));
results.push(await verify('Supplier invoice submitted', 'supplier-invoices', [], rows({ ...po, localId: 'invoice-workflow-001', invoiceNumber: 'INV-WORKFLOW-001', grandTotal: 106, status: 'SUBMITTED' }), ['Supplier Invoice Pending Approval']));
results.push(await verify('Supplier invoice approved', 'supplier-invoices', rows({ ...po, localId: 'invoice-workflow-002', invoiceNumber: 'INV-WORKFLOW-002', grandTotal: 106, status: 'SUBMITTED' }), rows({ ...po, localId: 'invoice-workflow-002', invoiceNumber: 'INV-WORKFLOW-002', grandTotal: 106, status: 'APPROVED' }), ['Payment Pending Processing', 'Supplier Invoice Approved']));
results.push(await verify('Supplier invoice rejected', 'supplier-invoices', rows({ ...po, localId: 'invoice-workflow-003', invoiceNumber: 'INV-WORKFLOW-003', grandTotal: 106, status: 'SUBMITTED' }), rows({ ...po, localId: 'invoice-workflow-003', invoiceNumber: 'INV-WORKFLOW-003', grandTotal: 106, status: 'REJECTED', rejectionReason: 'Missing delivery note' }), ['Supplier Invoice Rejected']));
results.push(await verify('Supplier payment completed', 'supplier-payments', rows({ ...po, localId: 'payment-workflow-001', paymentNumber: 'PAY-WORKFLOW-001', invoiceNumber: 'INV-WORKFLOW-002', status: 'PENDING_PAYMENT' }), rows({ ...po, localId: 'payment-workflow-001', paymentNumber: 'PAY-WORKFLOW-001', invoiceNumber: 'INV-WORKFLOW-002', status: 'PAID', transactionReference: 'TX-WORKFLOW-001' }), ['Supplier Payment Completed']));

console.table(results);
console.log(`Verified ${results.length} purchasing workflow transitions in dry-run mode. No database record or email was created.`);

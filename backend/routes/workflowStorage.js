import express from "express";

import prisma from "../config/prisma.js";
import { processWorkflowNotifications } from "../services/notifications.js";
import { addDebugLog } from "./debug-logs.js";

console.log("🟢 [INIT] workflowStorage.js module loaded at", new Date().toISOString());

const router = express.Router();

const STORES = {
  "purchase-requests": {
    model: prisma.purchaseRequestRecord,
    field: "localId",
  },
  "purchase-orders": {
    model: prisma.purchaseOrderRecord,
    field: "localId",
  },
  "supplier-order-acks": {
    model: prisma.supplierOrderAcknowledgementRecord,
    field: "localId",
  },
  deliveries: {
    model: prisma.supplierDeliveryRecordStore,
    field: "localId",
  },
  grns: {
    model: prisma.supplierGrnRecordStore,
    field: "localId",
  },
  "supplier-invoices": {
    model: prisma.supplierInvoiceRecordStore,
    field: "localId",
  },
  "supplier-payments": {
    model: prisma.supplierPaymentRecordStore,
    field: "localId",
  },
};

function getStoreConfig(key) {
  return STORES[key] ?? null;
}

// These records contain protected finance state and must use the role-checked
// supplier-finance API rather than the generic snapshot store.
function isSupplierFinanceStore(store) {
  return store === "supplier-invoices" || store === "supplier-payments";
}

// A base64 logo is part of the immutable document branding snapshot.  Keep it
// in the database so background jobs (notably email PDF generation) do not
// depend on a particular browser's localStorage.  It is deliberately omitted
// from normal workflow-list responses to keep those payloads small.
function withoutEmbeddedCompanyLogo(row) {
  if (!row || typeof row !== "object") return row;
  if (typeof row.companyLogo !== "string" || !row.companyLogo.startsWith("data:")) {
    return row;
  }
  const { companyLogo: _companyLogo, ...rowWithoutLogo } = row;
  return rowWithoutLogo;
}

router.get("/:store", async (req, res) => {
  if (isSupplierFinanceStore(req.params.store)) {
    return res.status(410).json({ success: false, message: "Use the supplier finance API for this store" });
  }
  console.log(`🔵 [DEBUG] GET /api/workflow/${req.params.store} - request received`);

  const config = getStoreConfig(req.params.store);
  if (!config) {
    return res.status(404).json({ success: false, message: "Store not found" });
  }

  // Add pagination support
  const limit = parseInt(req.query.limit) || 200;
  const offset = parseInt(req.query.offset) || 0;
  const maxLimit = 500; // Safety limit
  const safeLimit = Math.min(Math.max(limit, 1), maxLimit);

  try {
    const rows = await config.model.findMany({
      orderBy: { updatedAt: "desc" },
      take: safeLimit,
      skip: offset,
      select: {
        [config.field]: true,
        payload: true,
      },
    });

    return res.json({
      success: true,
      rows: rows.map((row) => withoutEmbeddedCompanyLogo(row.payload)),
      total: await config.model.count(),
    });
  } catch (err) {
    console.error(`GET /api/workflow/${req.params.store} error:`, err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

router.put("/:store", async (req, res) => {
  if (isSupplierFinanceStore(req.params.store)) {
    return res.status(410).json({ success: false, message: "Use the supplier finance API for this store" });
  }
  console.log(`🔵 [DEBUG] PUT /api/workflow/${req.params.store} - received request with ${req.body?.rows?.length ?? 0} rows`);
  addDebugLog("WORKFLOW", `PUT request received for store: ${req.params.store}`, {
    rowCount: req.body?.rows?.length ?? 0,
  });

  const config = getStoreConfig(req.params.store);
  if (!config) {
    console.error(`❌ [DEBUG] Store not found: ${req.params.store}`);
    addDebugLog("WORKFLOW-ERROR", `Store not found: ${req.params.store}`, null);
    return res.status(404).json({ success: false, message: "Store not found" });
  }

  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
  if (!rows) {
    console.error(`❌ [DEBUG] Invalid request body - rows is not an array`);
    addDebugLog("WORKFLOW-ERROR", "Invalid request body - rows is not an array", null);
    return res.status(400).json({ success: false, message: "rows must be an array" });
  }

  console.log(`✅ [DEBUG] Request validated - processing ${rows.length} rows for store: ${req.params.store}`);
  addDebugLog("WORKFLOW", `Request validated - processing ${rows.length} rows`, {
    store: req.params.store,
  });

  const invalidRow = rows.find(
    (row) => !row || typeof row !== "object" || typeof row.localId !== "string",
  );
  if (invalidRow) {
    return res.status(400).json({
      success: false,
      message: "Each row must be an object with localId",
    });
  }

  // A client sends the IDs from its last GET. IDs created by another client
  // after that snapshot must not be interpreted as deletions from this stale
  // full-snapshot PUT. Older clients omit this field and retain legacy
  // replacement behaviour.
  const hasBaseSnapshot = Array.isArray(req.body?.baseLocalIds);
  const baseLocalIds = hasBaseSnapshot
    ? new Set(req.body.baseLocalIds.filter((id) => typeof id === "string"))
    : null;

  try {
    console.log(`📊 [DEBUG] Fetching previousRows from database...`);
    const previousRows = await config.model.findMany({
      select: {
        [config.field]: true,
        payload: true,
      },
    });
    console.log(`📊 [DEBUG] Found ${previousRows.length} previous rows`);

    // Persist the full document snapshot, including company branding.  Email
    // attachment generation happens on the server and cannot read browser
    // localStorage, so stripping the logo here made every purchasing PDF lose
    // its company branding.  A GET response intentionally hides the base64
    // logo, so retain the existing snapshot if that same row is later written
    // back as part of a status-only update.
    const previousById = new Map(previousRows.map((row) => [row[config.field], row.payload]));
    const rowsToStore = rows.map((row) => {
      const previous = previousById.get(row.localId);
      if (!previous || typeof previous !== "object") return row;
      return {
        ...row,
        ...(row.companyName ? {} : { companyName: previous.companyName }),
        ...(row.companyAddress ? {} : { companyAddress: previous.companyAddress }),
        ...(row.companyLogo ? {} : { companyLogo: previous.companyLogo }),
      };
    });
    const incomingIds = new Set(rowsToStore.map((row) => row.localId));
    const previousIds = previousRows.map((row) => row[config.field]);
    const idsToDelete = previousIds.filter((id) =>
      !incomingIds.has(id) && (!baseLocalIds || baseLocalIds.has(id)),
    );
    const concurrentRows = baseLocalIds
      ? previousRows.filter((row) => !incomingIds.has(row[config.field]) && !baseLocalIds.has(row[config.field]))
      : [];
    const rowsToPersist = [
      ...rowsToStore,
      ...concurrentRows.map((row) => row.payload),
    ];
    const updatedAt = new Date();

    console.log(`💾 [DEBUG] Starting database transaction - deleting ${idsToDelete.length} rows, upserting ${rowsToPersist.length} rows`);
    await prisma.$transaction([
      ...idsToDelete.map((id) =>
        config.model.delete({
          where: { [config.field]: id },
        }),
      ),
      ...rowsToPersist.map((row) =>
        config.model.upsert({
          where: { [config.field]: row.localId },
          update: { payload: row, updatedAt },
          create: {
            [config.field]: row.localId,
            payload: row,
            updatedAt,
          },
        }),
      ),
    ]);
    console.log(`✅ [DEBUG] Database transaction completed successfully`);
    addDebugLog("WORKFLOW", "Database transaction completed successfully", {
      store: req.params.store,
      deletedCount: idsToDelete.length,
      upsertedCount: rowsToPersist.length,
    });

    const nextRows = rowsToPersist.map((row) => ({
      localId: row.localId,
      payload: row,
    }));

    console.log(`🚀 [DEBUG] Triggering processWorkflowNotifications for store: ${req.params.store}, rows: ${rowsToPersist.length}`);
    addDebugLog("WORKFLOW", "Triggering processWorkflowNotifications", {
      store: req.params.store,
      rowCount: rowsToPersist.length,
    });

    setImmediate(() => {
      console.log(`⏱️ [DEBUG] setImmediate callback executing - calling processWorkflowNotifications`);
      addDebugLog("WORKFLOW", "setImmediate callback executing", {
        store: req.params.store,
      });
      processWorkflowNotifications(req.params.store, previousRows, nextRows).catch((err) => {
        console.error(`❌ [ERROR] processWorkflowNotifications ${req.params.store} error:`, err);
        addDebugLog("WORKFLOW-ERROR", "processWorkflowNotifications error", {
          store: req.params.store,
          error: err.message,
          stack: err.stack,
        });
      });
    });

    console.log(`📤 [DEBUG] Sending success response to client`);
    addDebugLog("WORKFLOW", "Sending success response to client", {
      store: req.params.store,
      count: rowsToPersist.length,
    });
    return res.json({ success: true, count: rowsToPersist.length });
  } catch (err) {
    console.error(`❌ [ERROR] PUT /api/workflow/${req.params.store} error:`, err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
});

export default router;

import fs from "fs/promises";
import path from "path";

import prisma from "../config/prisma.js";
import { hydrateWorkflowCompanyLogo, workflowHtml } from "../routes/export.js";
import { PDFGenerator } from "../services/pdf-generator.js";

const outputPath = path.join(process.cwd(), "tmp", "pdfs", "email-pdf-branding-qa.pdf");

try {
  // Use a real persisted finance branding snapshot and a PR-like legacy record.
  // This validates the same fallback used by email attachments without creating
  // a workflow row or sending an email.
  const source = await prisma.supplierInvoiceRecordStore.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { payload: true },
  });
  if (!source?.payload?.companyLogo) {
    throw new Error("No persisted company logo is available for PDF branding verification");
  }

  const record = await hydrateWorkflowCompanyLogo({
    localId: "PDF-BRANDING-QA",
    prNumber: "PR-BRANDING-QA",
    requestBy: "Email PDF verification",
    requestDate: "2026-09-12",
    department: "IT",
    status: "SUBMITTED",
    currency: "MYR",
    lineItems: [{
      itemName: "Branding verification item",
      itemDescription: "Verifies company identity in an automated email PDF",
      quantity: 1,
      unitOfMeasurement: "unit",
      unitPrice: 1,
    }],
  });

  if (!record.companyLogo || !record.companyName || !record.companyAddress) {
    throw new Error("Company branding hydration did not produce logo, name, and address");
  }

  const generator = new PDFGenerator();
  try {
    await generator.generatePDF(workflowHtml("purchase-request", record), outputPath);
  } finally {
    await generator.close();
  }

  console.log(JSON.stringify({
    outputPath,
    companyName: record.companyName,
    companyAddress: record.companyAddress,
    logoBytes: record.companyLogo.length,
  }));
} finally {
  await prisma.$disconnect();
}

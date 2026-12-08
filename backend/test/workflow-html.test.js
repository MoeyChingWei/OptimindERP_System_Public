import { describe, expect, it } from "vitest";

import { workflowHtml } from "../routes/export.js";

const record = {
  companyName: "Our Company Sdn Bhd",
  companyAddress: "Our Company Address",
  sourceRequester: "Our Company Contact",
  supplierCompanyName: "Supplier Sdn Bhd",
  supplierEmail: "supplier@example.com",
  supplierAddress: "Supplier Address",
};

function partyCard(html, title) {
  const start = html.indexOf(`<h3>${title}</h3>`);
  const end = html.indexOf("</div></div>", start);
  return html.slice(start, end);
}

describe("workflow party direction", () => {
  it("renders supplier invoices from the supplier to our company", () => {
    const html = workflowHtml("supplier-invoice", { ...record, invoiceNumber: "INV-1" });

    expect(partyCard(html, "Sender")).toContain("Supplier Sdn Bhd");
    expect(partyCard(html, "Sender")).toContain("Supplier Address");
    expect(partyCard(html, "Receiver")).toContain("Our Company Sdn Bhd");
    expect(partyCard(html, "Receiver")).toContain("Our Company Address");
  });

  it("renders the supplier logo in the invoice sender card", () => {
    const html = workflowHtml("supplier-invoice", {
      ...record,
      invoiceNumber: "INV-1",
      supplierLogo: "data:image/png;base64,AA==",
    });

    expect(html).toContain('alt="Sender logo"');
    expect(html).toContain("data:image/png;base64,AA==");
  });

  it("renders the company logo in a purchasing document header", () => {
    const html = workflowHtml("purchase-request", {
      ...record,
      prNumber: "PR-1",
      companyLogo: "data:image/png;base64,AA==",
    });

    expect(html).toContain('alt="Company logo"');
    expect(html).toContain("data:image/png;base64,AA==");
    expect(html).toContain("Our Company Sdn Bhd");
    expect(html).toContain("Our Company Address");
  });

  it("keeps payment advice directed from our company to the supplier", () => {
    const html = workflowHtml("payment-advice", { ...record, paymentNumber: "PAY-1", companyLogo: "data:image/png;base64,AA==" });

    expect(partyCard(html, "Sender")).toContain("Our Company Sdn Bhd");
    expect(partyCard(html, "Sender")).toContain("Our Company Contact");
    expect(html).toContain('alt="Sender logo"');
    expect(partyCard(html, "Receiver")).toContain("Supplier Sdn Bhd");
  });

  it("embeds an image payment proof for paid payment advice", () => {
    const html = workflowHtml("payment-advice", {
      ...record,
      paymentNumber: "PAY-1",
      status: "PAID",
      attachmentName: "proof.png",
      attachmentDataUrl: "data:image/png;base64,AA==",
    });

    expect(html).toContain('class="payment-proof-image"');
    expect(html).toContain('src="data:image/png;base64,AA=="');
  });

  it("does not embed a payment proof for unpaid payment advice", () => {
    const html = workflowHtml("payment-advice", {
      ...record,
      paymentNumber: "PAY-1",
      status: "PENDING_PAYMENT",
      attachmentName: "proof.png",
      attachmentDataUrl: "data:image/png;base64,AA==",
    });

    expect(html).not.toContain('class="payment-proof-image"');
  });

  it("shows the complete bank account number on finance documents", () => {
    const html = workflowHtml("supplier-invoice", {
      ...record,
      invoiceNumber: "INV-1",
      bankDetails: { bankName: "Public Bank", accountNumber: "1234567890" },
    });

    expect(html).toContain("1234567890");
    expect(html).not.toContain("****7890");
  });

  it("shows the organisation-configured payment term on a purchase order", () => {
    const html = workflowHtml("purchase-order", {
      ...record,
      poNumber: "PO-1",
      paymentTerms: "Payment within 14 working days",
    });

    expect(html).toContain("Payment terms");
    expect(html).toContain("Payment within 14 working days");
  });

  it("shows the selected payment term on a purchase request", () => {
    const html = workflowHtml("purchase-request", {
      ...record,
      prNumber: "PR-1",
      paymentTerms: "NET_30",
    });

    expect(html).toContain("Payment terms");
    expect(html).toContain("Within 30 days");
  });

  it("shows the selected payment term on an order acknowledgement", () => {
    const html = workflowHtml("acknowledgement", {
      ...record,
      poNumber: "PO-1",
      sourcePrNumber: "PR-1",
      paymentTerms: "NET_7",
    });

    expect(html).toContain("Payment terms");
    expect(html).toContain("Within 7 days");
  });

  it("renders legacy payment-term codes as formal within-days labels", () => {
    const html = workflowHtml("purchase-order", {
      ...record,
      poNumber: "PO-1",
      paymentTerms: "NET_30",
    });

    expect(html).toContain("Within 30 days");
    expect(html).not.toContain("NET_30");
  });
});

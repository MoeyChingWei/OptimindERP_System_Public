import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Input,
  Modal,
  Tag,
  Typography,
  message,
} from "antd";
import {
  ArrowLeftOutlined,
  CheckOutlined,
  CloseOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { todayIsoDate } from "../../modules/purchasing/requestCreation/constants";
import {
  loadSupplierGrns,
  appendSupplierInvoice,
  createSupplierInvoiceFromGrn,
  isOpenGrnDiscrepancy,
  loadSupplierInvoices,
  type SupplierGrnRecord,
  updateSupplierGrn,
} from "../../modules/supplierFulfillment/workflow";
import { createSupplierInvoiceFromReceivedGrn } from "../../shared/api/supplierFinance";
import type { DraftLineItem } from "../../modules/purchasing/requestCreation/types";
import { workflowLineTax, workflowTaxRules, workflowTaxSummary } from "../../shared/utils/workflowTax";

import styles from "./ApprovalDetailSubmodule.module.css";
import WorkflowDocumentActions from "../../components/shared/WorkflowDocumentActions";

const { Paragraph, Title } = Typography;

function currencyLabel(currency: string, amount: number): string {
  return `${currency === "MYR" ? "RM" : currency} ${amount.toFixed(2)}`;
}

function statusColor(row: SupplierGrnRecord): string {
  if (row.status === "DISCREPANCY" && !isOpenGrnDiscrepancy(row)) {
    return row.discrepancyResolutionStatus === "RESOLVED" ? "green" : "blue";
  }
  switch (row.status) {
    case "PENDING_GRN":
      return "orange";
    case "RECEIVED":
    case "COMPLETED":
      return "green";
    case "DISCREPANCY":
      return "red";
    default:
      return "default";
  }
}

function statusText(row: SupplierGrnRecord, t: any): string {
  if (row.status === "DISCREPANCY" && !isOpenGrnDiscrepancy(row)) {
    return row.discrepancyResolutionStatus === "RESOLVED"
      ? t('grn.list.status.resolvedAfterRedelivery')
      : t('grn.list.status.redeliveryInProgress');
  }
  switch (row.status) {
    case "PENDING_GRN":
      return t('grn.list.status.pendingGrn');
    case "RECEIVED":
    case "COMPLETED":
      return t('grn.list.status.received');
    case "DISCREPANCY":
      return t('grn.list.status.discrepancy');
    default:
      return row.status;
  }
}

function displayDeliveryNo(row: SupplierGrnRecord): string {
  return row.deliveryNo || row.poNumber;
}

function ItemDetailCard({
  item,
  currency,
  index,
  t,
  fallbackRules,
}: {
  item: DraftLineItem;
  currency: string;
  index: number;
  t: any;
  fallbackRules: ReturnType<typeof workflowTaxRules>;
}): React.ReactElement {
  const line = workflowLineTax(item, fallbackRules);

  return (
    <div className={styles.itemCard}>
      <div className={styles.itemHeader}>
        <div>
          <div className={styles.itemIndex}>{t('purchaseOrder.detail.items.item', { index: index + 1 })}</div>
          <h4 className={styles.itemTitle}>{item.itemName}</h4>
        </div>
        <Tag>{item.itemCategory || t('common.uncategorized')}</Tag>
      </div>
      <div className={styles.itemGrid}>
        <div className={`${styles.detailBlock} ${styles.detailWide}`}>
          <span className={styles.detailLabel}>{t('purchaseRequest.detail.items.fields.description')}</span>
          <div className={styles.detailValue}>
            {item.itemDescription || t('purchaseRequest.detail.items.fields.noDescription')}
          </div>
        </div>
        <div className={styles.detailBlock}>
          <span className={styles.detailLabel}>{t('purchaseRequest.detail.items.fields.quantity')}</span>
          <div className={styles.detailValue}>{item.quantity}</div>
        </div>
        <div className={styles.detailBlock}>
          <span className={styles.detailLabel}>{t('purchaseRequest.detail.items.fields.unit')}</span>
          <div className={styles.detailValue}>{item.unitOfMeasurement || "-"}</div>
        </div>
        <div className={styles.detailBlock}>
          <span className={styles.detailLabel}>{t('purchaseRequest.detail.items.fields.unitPrice')}</span>
          <div className={styles.detailValue}>{currencyLabel(currency, item.unitPrice)}</div>
        </div>
        <div className={styles.detailBlock}>
          <span className={styles.detailLabel}>Amount after tax</span>
          <div className={styles.detailValue}>{currencyLabel(currency, line.amountAfterTax)}</div>
        </div>
        <div className={styles.detailBlock}>
          <span className={styles.detailLabel}>Tax</span>
          <div className={styles.detailValue}>
            {line.label}
          </div>
        </div>
        <div className={styles.detailBlock}>
          <span className={styles.detailLabel}>Tax amount</span>
          <div className={styles.detailValue}>{currencyLabel(currency, line.taxAmount)}</div>
        </div>
        <div className={`${styles.detailBlock} ${styles.detailWide}`}>
          <span className={styles.detailLabel}>{t('purchaseRequest.detail.items.fields.assignedSupplier')}</span>
          <div className={styles.detailValue}>
            {item.supplierName || item.supplierEmail || t('purchaseRequest.detail.items.fields.noSupplier')}
          </div>
        </div>
        <div className={`${styles.detailBlock} ${styles.detailWide}`}>
          <span className={styles.detailLabel}>{t('purchaseRequest.detail.items.fields.supplierEmail')}</span>
          <div className={styles.detailValue}>{item.supplierEmail || "-"}</div>
        </div>
      </div>
    </div>
  );
}

export default function GoodsReceivedNoteDetailSubmodule(): React.ReactElement {
  const { t: tMsg } = useTranslation('messages');

  const { t } = useTranslation('purchasing');
  const navigate = useNavigate();
  const { localId } = useParams();
  const [rows, setRows] = useState<SupplierGrnRecord[]>([]);
  const [discrepancyModalOpen, setDiscrepancyModalOpen] = useState(false);
  const [discrepancyReason, setDiscrepancyReason] = useState("");

  useEffect(() => {
    const sync = (): void => {
      setRows(loadSupplierGrns());
    };
    const handleSync = (): void => {
      sync();
    };
    sync();
    window.addEventListener("storage", handleSync);
    window.addEventListener("erp-supplier-grns", handleSync);

    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("erp-supplier-grns", handleSync);
    };
  }, []);

  const row = useMemo(() => rows.find((item) => item.localId === localId), [localId, rows]);

  const onReceived = async (): Promise<void> => {
    if (!row) return;
    if (row.status !== "PENDING_GRN") return;
    if (!row.poNumber || !row.deliveryLocalId || !row.items.length) {
      message.error("This GRN is missing the purchase order, delivery link or received items");
      return;
    }
    const completedRow: SupplierGrnRecord = {
      ...row,
      status: "RECEIVED",
      completedDate: todayIsoDate(),
      discrepancyReason: undefined,
    };
    const ensureInvoice = async (invoiceGrn: SupplierGrnRecord): Promise<void> => {
      if (loadSupplierInvoices().some((invoice) => invoice.grnLocalId === invoiceGrn.localId)) return;
      try {
        appendSupplierInvoice(await createSupplierInvoiceFromReceivedGrn(invoiceGrn));
      } catch (error) {
        // Retain the offline workflow fallback; the server-side GRN-derived ID
        // makes a later retry idempotent.
        appendSupplierInvoice(createSupplierInvoiceFromGrn(invoiceGrn));
        message.warning(error instanceof Error ? `${error.message}. The draft will sync when the server is available.` : "The invoice draft will sync when the server is available.");
      }
    };

    await ensureInvoice(completedRow);
    updateSupplierGrn(row.localId, (draft) => ({
      ...completedRow,
    }));
    // A received redelivery produces one invoice that is linked to both the
    // replacement GRN and its resolved original discrepancy.
    const sourceDiscrepancy = completedRow.sourceDiscrepancyGrnLocalId
      ? rows.find((candidate) => candidate.localId === completedRow.sourceDiscrepancyGrnLocalId)
      : undefined;
    if (sourceDiscrepancy) {
      const resolvedSource: SupplierGrnRecord = {
        ...sourceDiscrepancy,
        discrepancyResolutionStatus: "RESOLVED",
        resolvedByGrnLocalId: completedRow.localId,
        resolvedDate: completedRow.completedDate,
      };
      updateSupplierGrn(sourceDiscrepancy.localId, () => resolvedSource);
    }
    message.success(t('grn.detail.messages.received', { poNumber: row.poNumber }));
    navigate("/purchasing/goods-received-note");
  };

  const onDiscrepancy = (): void => {
    if (!row) return;
    setDiscrepancyModalOpen(true);
  };

  const onConfirmDiscrepancy = (): void => {
    if (!row) return;
    const reason = discrepancyReason.trim();
    if (!reason) {
      message.warning(t('grn.detail.messages.discrepancyReasonRequired'));
      return;
    }

    updateSupplierGrn(row.localId, (draft) => ({
      ...draft,
      status: "DISCREPANCY",
      discrepancyReason: reason,
    }));
    message.success(t('grn.detail.messages.discrepancyUpdated', { poNumber: row.poNumber }));
    setDiscrepancyReason("");
    setDiscrepancyModalOpen(false);
    navigate("/purchasing/goods-received-note");
  };

  if (!row) {
    return (
      <Card>
        <Empty description={t('grn.detail.messages.notFound')} />
      </Card>
    );
  }

  const taxSummary = workflowTaxSummary(row);
  const taxRules = workflowTaxRules(row);

  return (
    <Card>
      <div className={styles.page}>
        <div className={styles.header}>
          <Flex align="center" gap={8}>
            <Button
              type="text"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate("/purchasing/goods-received-note")}
              style={{ paddingInline: 0 }}
              aria-label={t('grn.detail.actions.back')}
            />
            <Title level={3} style={{ margin: 0 }}>
              {t('grn.detail.title')}
            </Title>
          </Flex>
          <Flex align="center" gap={8} wrap="wrap">
            <WorkflowDocumentActions workflowType="grn" record={row} filenamePrefix="grn" />
            <Tag color={statusColor(row)}>{statusText(row, t)}</Tag>
          </Flex>
        </div>

        <div className={styles.summaryGrid}>
          <div className={styles.summaryCard}>
            <div className={styles.summaryLabel}>{t('grn.detail.summary.orderNumber')}</div>
            <div className={styles.summaryValue}>{displayDeliveryNo(row)}</div>
          </div>
          <div className={styles.summaryCard}>
            <div className={styles.summaryLabel}>{t('grn.detail.summary.createdDate')}</div>
            <div className={styles.summaryValue}>{row.createdDate}</div>
          </div>
          <div className={styles.summaryCard}>
            <div className={styles.summaryLabel}>{t('grn.detail.summary.items')}</div>
            <div className={styles.summaryValue}>{row.items.length}</div>
          </div>
          <div className={styles.summaryCard}>
            <div className={styles.summaryLabel}>{t('grn.detail.summary.total')}</div>
            <div className={styles.summaryValue}>{currencyLabel(row.currency, taxSummary.total)}</div>
          </div>
        </div>

        <div className={styles.sectionCard}>
          <h3 className={styles.sectionTitle}>{t('grn.detail.info.title')}</h3>
          <Descriptions column={2} bordered size="middle">
            <Descriptions.Item label={t('grn.detail.info.sourcePr')}>{row.sourcePrNumber}</Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.originalOrderNo')}>
              {row.originalOrderNo || row.poNumber}
            </Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.purchaseRequester')}>
              {row.sourceRequester || "-"}
            </Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.createdBy')}>{row.createdBy}</Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.supplier')}>
              {row.supplierName || row.supplierEmail || "-"}
            </Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.supplierEmail')}>{row.supplierEmail || "-"}</Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.department')}>{row.department || "-"}</Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.currentStatus')}>{statusText(row, t)}</Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.companyAddress')} span={2}>
              {row.companyAddress}
            </Descriptions.Item>
            <Descriptions.Item label={t('grn.detail.info.discrepancyReason')} span={2}>
              {row.discrepancyReason || "-"}
            </Descriptions.Item>
          </Descriptions>
        </div>

        <div className={styles.itemsCard}>
          <h3 className={styles.sectionTitle}>{t('grn.detail.items.title')}</h3>
          <Paragraph type="secondary">
            {t('grn.detail.items.description')}
          </Paragraph>
          <div className={styles.itemList}>
            {row.items.map((item, index) => (
              <ItemDetailCard key={item.tempId} item={item} currency={row.currency} index={index} t={t} fallbackRules={taxRules} />
            ))}
          </div>
        </div>

        <div className={styles.sectionCard}>
          <h3 className={styles.sectionTitle}>Calculation summary</h3>
          <Descriptions column={1} bordered size="middle">
            <Descriptions.Item label="Items subtotal">{currencyLabel(row.currency, taxSummary.subtotal)}</Descriptions.Item>
            {taxSummary.taxBreakdown.map((tax, index) => (
              <Descriptions.Item key={`${tax.label}-${index}`} label={`${tax.label}${tax.rate !== undefined ? ` (${tax.rate.toFixed(2)}%)` : ""}`}>
                {currencyLabel(row.currency, tax.amount)}
              </Descriptions.Item>
            ))}
            {!taxSummary.taxBreakdown.length ? <Descriptions.Item label="Tax">{currencyLabel(row.currency, 0)}</Descriptions.Item> : null}
            <Descriptions.Item label="Total payable">{currencyLabel(row.currency, taxSummary.total)}</Descriptions.Item>
          </Descriptions>
        </div>

        {row.status === "PENDING_GRN" ? (
          <div className={styles.actionRow}>
            <Button danger icon={<CloseOutlined />} onClick={onDiscrepancy}>
              {t('grn.detail.actions.discrepancy')}
            </Button>
            <Button type="primary" icon={<CheckOutlined />} onClick={() => void onReceived()}>
              {t('grn.detail.actions.received')}
            </Button>
          </div>
        ) : null}
      </div>
      <Modal
        open={discrepancyModalOpen}
        title={t('grn.detail.modal.discrepancyTitle')}
        okText={t('grn.detail.modal.submitDiscrepancy')}
        okButtonProps={{ danger: true, disabled: !discrepancyReason.trim() }}
        onCancel={() => {
          setDiscrepancyModalOpen(false);
          setDiscrepancyReason("");
        }}
        onOk={onConfirmDiscrepancy}
        destroyOnHidden
      >
        <Input.TextArea
          autoSize={{ minRows: 4, maxRows: 7 }}
          placeholder={t('grn.detail.modal.discrepancyPlaceholder')}
          value={discrepancyReason}
          onChange={(event) => setDiscrepancyReason(event.target.value)}
        />
      </Modal>
    </Card>
  );
}

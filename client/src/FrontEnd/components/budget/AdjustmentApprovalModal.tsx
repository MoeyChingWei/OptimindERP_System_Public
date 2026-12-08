import React from "react";
import { Modal, Descriptions, Form, Input, Button, Space, Tag, message } from "antd";
import { CheckOutlined, CloseOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { toBudgetNumber } from "../../shared/api/departmentBudget";

interface AdjustmentRequest {
  id: number;
  departmentId: number;
  targetYear: number;
  targetMonth: number;
  requestType: string;
  requestedAmount: number;
  reason: string;
  status: string;
  requestedBy: number;
  requestedAt: string;
  department?: { name: string; code: string };
  requester?: { name: string; email: string };
}

interface AdjustmentApprovalModalProps {
  visible: boolean;
  request: AdjustmentRequest | null;
  onApprove: (id: number, comment: string) => Promise<void>;
  onReject: (id: number, comment: string) => Promise<void>;
  onCancel: () => void;
  loading?: boolean;
}

export const AdjustmentApprovalModal: React.FC<AdjustmentApprovalModalProps> = ({
  visible,
  request,
  onApprove,
  onReject,
  onCancel,
  loading
}) => {
  const { t } = useTranslation("budgetManagement");
  const [form] = Form.useForm();
  const [isProcessing, setIsProcessing] = React.useState(false);

  if (!request) return null;

  const handleApprove = async () => {
    try {
      setIsProcessing(true);
      const values = await form.validateFields();
      const comment = values.reviewComment?.trim() || t("adjustment.approved");
      await onApprove(request.id, comment);
      // Only reset if modal is still open (component still mounted)
      if (visible) {
        form.resetFields();
      }
    } catch (error: unknown) {
      // Surface validation errors to users
      if (error && typeof error === 'object' && 'errorFields' in error) {
        message.error(t("adjustment.formErrors"));
      } else {
        console.error("Approval error:", error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    try {
      setIsProcessing(true);
      const values = await form.validateFields();
      const comment = values.reviewComment?.trim();
      if (!comment || comment.length < 10) {
        message.error(t("adjustment.rejectionMinLength"));
        return;
      }
      await onReject(request.id, comment);
      // Only reset if modal is still open (component still mounted)
      if (visible) {
        form.resetFields();
      }
    } catch (error: unknown) {
      // Surface validation errors to users
      if (error && typeof error === 'object' && 'errorFields' in error) {
        message.error(t("adjustment.formErrors"));
      } else {
        console.error("Rejection error:", error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal
      title={t("adjustment.reviewTitle")}
      open={visible}
      onCancel={onCancel}
      width={700}
      footer={null}
    >
      <Descriptions bordered column={2} size="small" style={{ marginBottom: 24 }}>
        <Descriptions.Item label={t("department")} span={2}>
          {request.department?.name} ({request.department?.code})
        </Descriptions.Item>
        <Descriptions.Item label={t("adjustment.requestedBy")} span={2}>
          {request.requester?.name} ({request.requester?.email})
        </Descriptions.Item>
        <Descriptions.Item label={t("adjustment.targetPeriod")}>
          {request.targetYear}-{String(request.targetMonth).padStart(2, "0")}
        </Descriptions.Item>
        <Descriptions.Item label={t("adjustment.requestType")}>
          <Tag color={request.requestType === "increase" ? "blue" : "cyan"}>
            {request.requestType === "increase" ? t("adjustment.oneTimeIncrease") : t("adjustment.additionalRequest")}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label={t("adjustment.requestedAmount")} span={2}>
          <span style={{ fontSize: 18, fontWeight: 600, color: "#1890ff" }}>
            ${toBudgetNumber(request.requestedAmount).toFixed(2)}
          </span>
        </Descriptions.Item>
        <Descriptions.Item label={t("adjustment.reason")} span={2}>
          <div style={{ whiteSpace: "pre-wrap" }}>{request.reason}</div>
        </Descriptions.Item>
        <Descriptions.Item label={t("adjustment.submittedAt")} span={2}>
          {new Date(request.requestedAt).toLocaleString()}
        </Descriptions.Item>
      </Descriptions>

      <Form form={form} layout="vertical">
        <Form.Item
          name="reviewComment"
          label={t("adjustment.reviewComment")}
        >
          <Input.TextArea
            rows={4}
            placeholder={t("adjustment.reviewCommentPlaceholder")}
            maxLength={500}
            showCount
          />
        </Form.Item>

        <Form.Item>
          <Space>
            <Button
              type="primary"
              icon={<CheckOutlined />}
              onClick={handleApprove}
              loading={loading || isProcessing}
            >
              {t("adjustment.approve")}
            </Button>
            <Button
              danger
              icon={<CloseOutlined />}
              onClick={handleReject}
              loading={loading || isProcessing}
            >
              {t("adjustment.reject")}
            </Button>
            <Button onClick={onCancel}>{t("adjustment.cancel")}</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default AdjustmentApprovalModal;

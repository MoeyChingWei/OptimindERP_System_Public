import React from "react";
import { Form, Input, InputNumber, Select, Button, Space, Card } from "antd";
import { useTranslation } from "react-i18next";
import type { Department } from "../../shared/api/departmentBudget";

interface AdjustmentRequestFormProps {
  departments: Department[];
  onSubmit: (values: AdjustmentFormValues) => Promise<void>;
  loading?: boolean;
  initialDepartmentId?: number;
}

export interface AdjustmentFormValues {
  departmentId: number;
  targetYear: number;
  targetMonth: number;
  requestType: "increase" | "additional";
  requestedAmount: number;
  reason: string;
}

export const AdjustmentRequestForm: React.FC<AdjustmentRequestFormProps> = ({
  departments,
  onSubmit,
  loading,
  initialDepartmentId
}) => {
  const { t } = useTranslation("budgetManagement");
  const [form] = Form.useForm();

  const handleSubmit = async (values: AdjustmentFormValues) => {
    await onSubmit(values);
    form.resetFields();
  };

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  return (
    <Card title={t("adjustment.submitTitle")}>
      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        initialValues={{
          departmentId: initialDepartmentId,
          targetYear: currentYear,
          targetMonth: currentMonth,
          requestType: "increase"
        }}
      >
        <Form.Item
          name="departmentId"
          label={t("department")}
          rules={[{ required: true, message: t("adjustment.departmentRequired") }]}
        >
          <Select placeholder={t("adjustment.selectDepartment")}>
            {departments.map(d => (
              <Select.Option key={d.id} value={d.id}>
                {d.name}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>

        <Form.Item label={t("adjustment.targetPeriod")}>
          <Space>
            <Form.Item
              name="targetYear"
              noStyle
              rules={[{ required: true }]}
            >
              <Select style={{ width: 100 }}>
                {[currentYear, currentYear + 1, currentYear + 2].map(y => (
                  <Select.Option key={y} value={y}>{y}</Select.Option>
                ))}
              </Select>
            </Form.Item>
            <Form.Item
              name="targetMonth"
              noStyle
              rules={[{ required: true }]}
            >
              <Select style={{ width: 100 }}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                  <Select.Option key={m} value={m}>
                    {String(m).padStart(2, "0")}
                  </Select.Option>
                ))}
              </Select>
            </Form.Item>
          </Space>
        </Form.Item>

        <Form.Item
          name="requestType"
          label={t("adjustment.requestType")}
          rules={[{ required: true }]}
        >
          <Select>
            <Select.Option value="increase">{t("adjustment.oneTimeIncrease")}</Select.Option>
            <Select.Option value="additional">{t("adjustment.additionalRequest")}</Select.Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="requestedAmount"
          label={t("adjustment.requestedAmount")}
          rules={[
            { required: true, message: t("adjustment.amountRequired") },
            { type: "number", min: 0.01, message: t("adjustment.amountPositive") }
          ]}
        >
          <InputNumber
            style={{ width: "100%" }}
            prefix="$"
            precision={2}
            min={0.01}
            step={100}
            placeholder="0.00"
          />
        </Form.Item>

        <Form.Item
          name="reason"
          label={t("adjustment.reason")}
          rules={[
            { required: true, message: t("adjustment.reasonRequired") },
            { min: 20, message: t("adjustment.reasonMinLength") }
          ]}
        >
          <Input.TextArea
            rows={4}
            placeholder={t("adjustment.reasonPlaceholder")}
            maxLength={500}
            showCount
          />
        </Form.Item>

        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={loading}>
              {t("adjustment.submit")}
            </Button>
            <Button onClick={() => form.resetFields()}>
              {t("adjustment.reset")}
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </Card>
  );
};

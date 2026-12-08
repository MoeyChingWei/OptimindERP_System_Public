import React from "react";
import { ArrowLeftOutlined } from "@ant-design/icons";
import { Button, Tabs, Typography } from "antd";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import ApprovalSubmodule from "./ApprovalSubmodule";
import PurchaseOrderApproval from "./PurchaseOrderApproval";

const { Title, Text } = Typography;

export default function ApprovalCentre(): React.ReactElement {
  const navigate = useNavigate();
  const { t } = useTranslation("purchasing");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate("/purchasing")}
          style={{ paddingInline: 0 }}
        >
          {t("approvalCentre.back")}
        </Button>
        <Title level={2} style={{ margin: "4px 0" }}>{t("approvalCentre.title")}</Title>
        <Text type="secondary">{t("approvalCentre.description")}</Text>
      </div>
      <Tabs
        defaultActiveKey="purchase-requests"
        items={[
          {
            key: "purchase-requests",
            label: t("approvalCentre.purchaseRequestApprovals"),
            children: <ApprovalSubmodule embedded departmentScope />,
          },
          {
            key: "purchase-orders",
            label: t("approvalCentre.purchaseOrderApprovals"),
            children: <PurchaseOrderApproval embedded departmentScope />,
          },
        ]}
      />
    </div>
  );
}

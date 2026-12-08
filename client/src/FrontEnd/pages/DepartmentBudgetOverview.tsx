import React, { useEffect, useState } from "react";
import { Card, Row, Col, Select, Button, Space, Typography, message, Spin, Table, Tag, Segmented, Dropdown, Modal, Form, Input, InputNumber } from "antd";
import { ArrowLeftOutlined, ReloadOutlined, ThunderboltOutlined, FormOutlined, AuditOutlined, CalendarOutlined, MoreOutlined, BellOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { BudgetUsageCard } from "../components/budget/BudgetUsageCard";
import { PredictionCard } from "../components/budget/PredictionCard";
import { BudgetUsageChart } from "../components/budget/BudgetUsageChart";
import {
  getHistoricalComparison,
  getOwnBudgetHistory,
  getPredictions,
  getUpcomingForecastEvents,
  createUpcomingForecastEvent,
  cancelUpcomingForecastEvent,
  type BudgetUsageSummary,
  type BudgetPrediction,
  type HistoricalComparison,
  type NextMonthApprovedBudget,
  type OwnBudgetHistoryRow,
  type UpcomingForecastEvent
} from "../shared/api/departmentBudget";
import { API_ROOT } from "../shared/api/base";
import { getSessionUser } from "../shared/auth/session";
import { UserRole } from "../shared/types/roles";
import styles from "./DepartmentBudgetOverview.module.css";

const { Title } = Typography;

interface ForecastDepartment {
  id: number;
  code: string;
  name: string;
}

interface ForecastResponse {
  success: boolean;
  data: {
    historical: Array<{ period: string; totalAmount: number; requestCount: number }>;
    forecast: Array<{ period: string; forecastAmount: number; confidence: "high" | "medium" | "low" }>;
    summary: { avgPerPeriod: number };
  };
}

function matchesDepartment(department: ForecastDepartment, userDepartment?: string | null): boolean {
  const normalizedUserDepartment = String(userDepartment ?? "").trim().toLowerCase();
  return Boolean(normalizedUserDepartment) && (
    department.code.trim().toLowerCase() === normalizedUserDepartment ||
    department.name.trim().toLowerCase() === normalizedUserDepartment
  );
}

function canSwitchBudgetDepartment(user: ReturnType<typeof getSessionUser>): boolean {
  if (user?.role === UserRole.ADMIN) return true;

  const department = String(user?.department ?? "").trim().toLowerCase();
  return ["administration", "admin", "finance", "fin"].includes(department);
}

function formatForecastPeriod(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export const DepartmentBudgetOverview: React.FC = () => {
  const navigate = useNavigate();
  const [sessionUser] = useState(() => getSessionUser());
  const [departments, setDepartments] = useState<ForecastDepartment[]>([]);
  const [selectedDepartmentCode, setSelectedDepartmentCode] = useState<string | null>(null);
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth() + 1;

  const [usage, setUsage] = useState<BudgetUsageSummary | null>(null);
  const [predictions, setPredictions] = useState<BudgetPrediction[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingForecastEvent[]>([]);
  const [historical, setHistorical] = useState<HistoricalComparison | null>(null);
  const [ownBudgetHistory, setOwnBudgetHistory] = useState<OwnBudgetHistoryRow[]>([]);
  const [nextMonthBudget, setNextMonthBudget] = useState<NextMonthApprovedBudget | null>(null);
  const [ownDepartmentName, setOwnDepartmentName] = useState("");
  const [loadingOwnHistory, setLoadingOwnHistory] = useState(false);
  const [historyMonths, setHistoryMonths] = useState(3);
  const [historyStatus, setHistoryStatus] = useState<string>("all");
  const [activeView, setActiveView] = useState<"history" | "prediction" | "trend">("history");

  const [loadingUsage, setLoadingUsage] = useState(false);
  const [loadingPredictions, setLoadingPredictions] = useState(false);
  const [loadingHistorical, setLoadingHistorical] = useState(false);
  const [triggeringPrediction, setTriggeringPrediction] = useState(false);
  const [sendingBudgetReminder, setSendingBudgetReminder] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventForm] = Form.useForm();

  const canViewAllDepartments = canSwitchBudgetDepartment(sessionUser);
  const canGeneratePrediction = Boolean(
    sessionUser?.role && sessionUser.role !== UserRole.EMPLOYEE
  );
  const canManageUpcomingEvents = [UserRole.ADMIN, UserRole.MANAGER, UserRole.DEPARTMENT_EXECUTIVE]
    .includes(sessionUser?.role as UserRole);

  useEffect(() => {
    loadDepartments();
    loadOwnBudgetHistory();
  }, []);

  const loadOwnBudgetHistory = async () => {
    setLoadingOwnHistory(true);
    const result = await getOwnBudgetHistory();
    setOwnBudgetHistory(result?.rows ?? []);
    setNextMonthBudget(result?.nextMonthBudget ?? null);
    setOwnDepartmentName(result?.department?.name ?? sessionUser?.department ?? "My Department");
    setLoadingOwnHistory(false);
  };

  useEffect(() => {
    if (selectedDepartmentCode) {
      loadBudgetData();
    }
  }, [selectedDepartmentCode]);

  const loadDepartments = async () => {
    try {
      const params = new URLSearchParams({
        userId: String(sessionUser?.id ?? ""),
        email: String(sessionUser?.email ?? ""),
      });
      const response = await fetch(`${API_ROOT}/department-budget/departments?${params}`);
      const result = await response.json();
      const allDepartments: ForecastDepartment[] = result.success ? result.data ?? [] : [];
      const availableDepartments = canViewAllDepartments
        ? allDepartments
        : allDepartments.filter((department) => matchesDepartment(department, sessionUser?.department));

      setDepartments(availableDepartments);
      if (availableDepartments.length === 0) {
        setSelectedDepartmentCode(null);
        message.warning("No purchasing forecast data is available for your department");
        return;
      }

      const ownDepartment = availableDepartments.find((department) =>
        matchesDepartment(department, sessionUser?.department)
      );
      if (!selectedDepartmentCode || !availableDepartments.some(
        (department) => department.code === selectedDepartmentCode || department.name === selectedDepartmentCode
      )) {
        setSelectedDepartmentCode(ownDepartment?.name ?? availableDepartments[0].name);
      }
    } catch (error) {
      console.error("Load purchasing departments error:", error);
      message.error("Failed to load departments");
    }
  };

  const loadBudgetData = async () => {
    if (!selectedDepartmentCode) return;

    setLoadingUsage(true);
    setLoadingPredictions(true);
    setLoadingHistorical(true);

    try {
      const forecastParams = new URLSearchParams({
        period: "monthly",
        departmentCode: selectedDepartmentCode,
      });
      const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
      const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear;
      const department = departments.find((dept) =>
        dept.code === selectedDepartmentCode || dept.name === selectedDepartmentCode
      );
      const forecastResponse = await fetch(`${API_ROOT}/budget/forecast?${forecastParams}`);
      const result: ForecastResponse = await forecastResponse.json();
      if (!result.success) throw new Error("Forecast request failed");

      const selectedPeriod = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;
      const currentPeriodData = result.data.historical.find((item) => item.period === selectedPeriod);
      const averageAmount = result.data.summary.avgPerPeriod;
      let budgetUsage: BudgetUsageSummary | null = null;
      if (department?.id && sessionUser?.id && sessionUser.email) {
        const usageParams = new URLSearchParams({
          userId: String(sessionUser.id),
          email: sessionUser.email,
          year: String(currentYear),
          month: String(currentMonth),
        });
        const usageResponse = await fetch(
          `${API_ROOT}/department-budget/usage/${department.id}?${usageParams}`
        );
        const usageResult = await usageResponse.json();
        if (usageResult.success) budgetUsage = usageResult.data;
      }

      const allocatedAmount = budgetUsage?.allocatedAmount ?? averageAmount;
      const spentAmount = budgetUsage?.spentAmount ?? currentPeriodData?.totalAmount ?? 0;
      const reservedAmount = budgetUsage?.reservedAmount ?? 0;
      const remainingAmount = budgetUsage?.remainingAmount ?? allocatedAmount - spentAmount;
      const usagePercentage = budgetUsage?.usagePercentage ?? (
        allocatedAmount > 0 ? (spentAmount / allocatedAmount) * 100 : 0
      );

      setUsage({
        budgetId: budgetUsage?.budgetId ?? 0,
        department: budgetUsage?.department ?? {
          id: department?.id ?? 0,
          code: department?.code ?? selectedDepartmentCode,
          name: department?.name ?? selectedDepartmentCode,
        },
        year: currentYear,
        month: currentMonth,
        allocatedAmount,
        spentAmount,
        reservedAmount,
        remainingAmount,
        usagePercentage,
        status: usagePercentage > 100 ? "exceeded" : usagePercentage >= 80 ? "warning" : "normal",
      });

      const storedPredictions = department?.id && sessionUser?.id && sessionUser.email
        ? await getPredictions(department.id, { year: nextYear, month: nextMonth, limit: 1 })
        : [];
      setPredictions(storedPredictions);

      const events = department?.id
        ? await getUpcomingForecastEvents(department.id, nextYear, nextMonth)
        : [];
      setUpcomingEvents(events);

      const historicalComparison = department?.id
        ? await getHistoricalComparison(department.id, { preset: "last-6-months" })
        : null;
      setHistorical(historicalComparison);
    } catch (error) {
      console.error("Load budget data error:", error);
      message.error("Failed to load budget data");
    } finally {
      setLoadingUsage(false);
      setLoadingPredictions(false);
      setLoadingHistorical(false);
    }
  };

  const handleTriggerPrediction = async () => {
    if (!selectedDepartmentCode || !sessionUser?.id || !sessionUser.email) return;

    setTriggeringPrediction(true);
    message.loading({
      key: "generate-prediction",
      content: "AI Agent is analyzing purchasing history...",
      duration: 0,
    });
    try {
      const department = departments.find((dept) =>
        dept.code === selectedDepartmentCode || dept.name === selectedDepartmentCode
      );
      if (!department) throw new Error("Department not found");

      const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
      const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear;
      const response = await fetch(`${API_ROOT}/department-budget/predict/manual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentCode: department.name,
          targetYear: nextYear,
          targetMonth: nextMonth,
          userId: sessionUser.id,
          email: sessionUser.email,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to generate prediction");
      }
      await loadBudgetData();
      const usedFallback = Boolean(result.data?.comparisonData?.usedFallback);
      message[usedFallback ? "warning" : "success"]({
        key: "generate-prediction",
        content: usedFallback
          ? `System fallback prediction generated for ${nextYear}-${String(nextMonth).padStart(2, "0")}`
          : `AI prediction generated for ${nextYear}-${String(nextMonth).padStart(2, "0")}`,
      });
    } catch (error: any) {
      console.error("Trigger prediction error:", error);
      message.error({
        key: "generate-prediction",
        content: error.message || "Failed to generate prediction",
      });
    } finally {
      setTriggeringPrediction(false);
    }
  };

  const handleSendBudgetReminderTest = async () => {
    if (!selectedDepartmentCode || !sessionUser?.id || !sessionUser.email) return;

    setSendingBudgetReminder(true);
    try {
      const response = await fetch(`${API_ROOT}/department-budget/reminders/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departmentCode: selectedDepartmentCode,
          userId: sessionUser.id,
          email: sessionUser.email,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to send budget setup reminder");
      }
      message.success(result.message || "Test budget setup reminder sent");
    } catch (error: any) {
      console.error("Send budget setup reminder test error:", error);
      message.error(error.message || "Failed to send budget setup reminder");
    } finally {
      setSendingBudgetReminder(false);
    }
  };

  const handleCreateUpcomingEvent = async (values: { title: string; estimatedImpact: number; likelihood: "low" | "medium" | "high"; notes?: string }) => {
    const department = departments.find((dept) => dept.code === selectedDepartmentCode || dept.name === selectedDepartmentCode);
    if (!department) return;
    const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
    const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear;
    setSavingEvent(true);
    const created = await createUpcomingForecastEvent({
      departmentId: department.id,
      title: values.title,
      targetYear: nextYear,
      targetMonth: nextMonth,
      estimatedImpact: values.estimatedImpact,
      likelihood: values.likelihood,
      notes: values.notes,
    });
    setSavingEvent(false);
    if (!created) {
      message.error("Unable to save the planned procurement need");
      return;
    }
    eventForm.resetFields();
    setEventModalOpen(false);
    message.success("Planned procurement need added to the forecast");
    await loadBudgetData();
  };

  const handleCancelUpcomingEvent = (event: UpcomingForecastEvent) => {
    Modal.confirm({
      title: "Remove planned procurement need?",
      content: `“${event.title}” will no longer be included in future forecasts.`,
      okText: "Remove",
      okButtonProps: { danger: true },
      onOk: async () => {
        const success = await cancelUpcomingForecastEvent(event.id);
        if (!success) {
          message.error("Unable to remove the planned procurement need");
          return;
        }
        message.success("Planned procurement need removed");
        await loadBudgetData();
      },
    });
  };

  const filteredBudgetHistory = ownBudgetHistory
    .slice(0, historyMonths)
    .filter((row) => historyStatus === "all" || row.status === historyStatus);

  return (
    <div className={styles.page}>
      <div className={styles.backRow}>
        <Button
          type="link"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate("/budget-management")}
          className={styles.backButton}
        >
          Back
        </Button>
      </div>
      <div className={styles.toolbar}>
        <div className={styles.headingBlock}>
          <div className={styles.eyebrow}>Budget Management</div>
          <Title level={2} className={styles.title}>Department Budget Forecasting</Title>
          <div className={styles.subtitle}>Review current usage and prepare the next monthly allocation.</div>
        </div>
        <div className={styles.controls}>
          <Space wrap size={[8, 8]}>
            <Select
              className={styles.departmentSelect}
              value={selectedDepartmentCode}
              onChange={setSelectedDepartmentCode}
              placeholder="Select Department"
              disabled={!canViewAllDepartments}
              options={departments.map((department) => ({ value: department.name, label: department.name }))}
            />
            <Button icon={<ReloadOutlined />} onClick={() => { void loadBudgetData(); void loadOwnBudgetHistory(); }}>Refresh</Button>
            {canGeneratePrediction && (
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                onClick={handleTriggerPrediction}
                loading={triggeringPrediction}
                disabled={!selectedDepartmentCode}
              >
                {triggeringPrediction ? "Generating..." : "Generate Prediction"}
              </Button>
            )}
            <Button
              icon={<CalendarOutlined />}
              onClick={() => navigate("/budget/next-month-submission")}
            >
              Submit Next Month Budget
            </Button>
              <Dropdown menu={{ items: [
                { key: "adjustment", icon: <FormOutlined />, label: "Request Adjustment", onClick: () => navigate("/budget/adjustment-request") },
                ...(canManageUpcomingEvents ? [{
                  key: "budget-setup-reminder-test",
                  icon: <BellOutlined />,
                  label: sendingBudgetReminder ? "Sending reminder..." : "Send Budget Setup Reminder (Test)",
                  disabled: sendingBudgetReminder || !selectedDepartmentCode,
                  onClick: handleSendBudgetReminderTest,
                }] : []),
                ...(canViewAllDepartments ? [{ key: "approval", icon: <AuditOutlined />, label: "Approval Queue", onClick: () => navigate("/budget/approval-queue") }] : []),
              ] }}>
              <Button icon={<MoreOutlined />}>More actions</Button>
            </Dropdown>
          </Space>
        </div>
      </div>

      <Row gutter={[16, 16]}>
        <Col span={24}>
          {loadingUsage ? (
            <Card><Spin /></Card>
          ) : usage ? (
            <BudgetUsageCard usage={usage} />
          ) : (
            <Card>No budget data for selected period</Card>
          )}
        </Col>
        {nextMonthBudget && (
          <Col span={24}>
            <Card className={styles.nextMonthBudgetCard}>
              <div className={styles.nextMonthBudgetContent}>
                <div>
                  <div className={styles.sectionEyebrow}>Approved allocation</div>
                  <div className={styles.nextMonthBudgetTitle}>Next Month Budget</div>
                  <div className={styles.nextMonthBudgetPeriod}>{nextMonthBudget.period}</div>
                </div>
                <div className={styles.nextMonthBudgetAmount}>
                  RM {nextMonthBudget.allocatedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <Tag color="green">Approved by Finance</Tag>
              </div>
            </Card>
          </Col>
        )}
        <Col span={24}>
          <div className={styles.viewBar}>
            <div>
              <div className={styles.sectionEyebrow}>Department workspace</div>
              <div className={styles.sectionTitle}>
                {activeView === "history" ? "Budget history" : activeView === "prediction" ? "AI forecast" : "Spending trend"}
              </div>
            </div>
            <Segmented
              value={activeView}
              onChange={(value) => setActiveView(value as "history" | "prediction" | "trend")}
              options={[
                { label: "Budget history", value: "history" },
                { label: "AI forecast", value: "prediction" },
                { label: "Spending trend", value: "trend" },
              ]}
            />
          </div>

          {activeView === "history" && (
            <Card
              title={`Budget History - ${ownDepartmentName || "My Department"}`}
              extra={(
                <Space wrap>
                  <Select value={historyMonths} onChange={setHistoryMonths} style={{ width: 140 }} options={[
                    { value: 3, label: "Last 3 months" },
                    { value: 6, label: "Last 6 months" },
                    { value: 12, label: "Last 12 months" },
                  ]} />
                  <Select value={historyStatus} onChange={setHistoryStatus} style={{ width: 150 }} options={[
                    { value: "all", label: "All statuses" },
                    { value: "approved", label: "Approved" },
                    { value: "ai_auto_generated", label: "AI auto-generated" },
                    { value: "pending", label: "Pending approval" },
                    { value: "rejected", label: "Rejected" },
                    { value: "not_set", label: "No budget set" },
                  ]} />
                  <Button icon={<ReloadOutlined />} onClick={loadOwnBudgetHistory} loading={loadingOwnHistory}>Refresh</Button>
                </Space>
              )}
              loading={loadingOwnHistory}
            >
              <Table rowKey="period" dataSource={filteredBudgetHistory} pagination={false} columns={[
                { title: "Month", dataIndex: "period" },
                { title: "Budget Amount", dataIndex: "allocatedAmount", render: (value: number | null) => value == null ? <span className={styles.mutedValue}>No budget set</span> : `RM ${value.toFixed(2)}` },
                { title: "Status", dataIndex: "status", render: (value: OwnBudgetHistoryRow["status"]) => {
                  const config = { approved: ["green", "Approved"], ai_auto_generated: ["blue", "AI auto-generated"], pending: ["orange", "Pending approval"], rejected: ["red", "Rejected"], not_set: ["default", "No budget set"] }[value] || ["default", "No budget set"];
                  return <Tag color={config[0]}>{config[1]}</Tag>;
                } },
                { title: "Source", dataIndex: "source", render: (value: string | null) => value || "-" },
                { title: "Spent", dataIndex: "spentAmount", render: (value: number | null) => value == null ? "-" : `RM ${value.toFixed(2)}` },
              ]} />
            </Card>
          )}

          {activeView === "prediction" && (
            <Card
              title="AI Budget Predictions"
              loading={loadingPredictions}
              extra={canManageUpcomingEvents ? <Button onClick={() => setEventModalOpen(true)}>Add planned procurement need</Button> : undefined}
            >
              {upcomingEvents.length > 0 && (
                <div className={styles.upcomingEvents}>
                  <div className={styles.upcomingEventsTitle}>Known planned procurement needs for the next forecast</div>
                  {upcomingEvents.map((event) => (
                    <div className={styles.upcomingEvent} key={event.id}>
                      <span><strong>{event.title}</strong> · RM {event.estimatedImpact.toLocaleString(undefined, { minimumFractionDigits: 2 })} · {event.likelihood} likelihood</span>
                      {canManageUpcomingEvents && <Button type="link" danger size="small" onClick={() => handleCancelUpcomingEvent(event)}>Remove</Button>}
                    </div>
                  ))}
                </div>
              )}
              {predictions.length > 0 ? <div className={styles.predictionGrid}>{predictions.map(p => <PredictionCard key={p.id} prediction={p} />)}</div> : <div className={styles.emptyState}>No predictions available. Generate a prediction to create one.</div>}
            </Card>
          )}

          {activeView === "trend" && historical && (
            <BudgetUsageChart data={historical.historicalData} loading={loadingHistorical} summary={historical.summary} title="Historical Budget vs Actual Purchasing Spend" />
          )}
        </Col>
      </Row>
      <Modal
        title="Add planned procurement need"
        open={eventModalOpen}
        onCancel={() => setEventModalOpen(false)}
        onOk={() => eventForm.submit()}
        confirmLoading={savingEvent}
        okText="Add to forecast"
      >
        <p className={styles.modalHint}>Add a known procurement need that is not yet included in an actual spend or purchase request. This will be included in the {formatForecastPeriod(currentMonth === 12 ? currentYear + 1 : currentYear, currentMonth === 12 ? 1 : currentMonth)} forecast.</p>
        <Form form={eventForm} layout="vertical" onFinish={handleCreateUpcomingEvent} initialValues={{ likelihood: "medium" }}>
          <Form.Item name="title" label="Procurement need" rules={[{ required: true, message: "Enter a procurement need" }]}>
            <Input maxLength={160} placeholder="e.g. Annual server maintenance" />
          </Form.Item>
          <Form.Item name="estimatedImpact" label="Estimated impact (RM)" rules={[{ required: true, message: "Enter a positive estimated impact" }]}>
            <InputNumber min={0.01} precision={2} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="likelihood" label="Likelihood" rules={[{ required: true }]}>
            <Select options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }]} />
          </Form.Item>
          <Form.Item name="notes" label="Notes (optional)">
            <Input.TextArea rows={3} maxLength={500} placeholder="Short context for the forecast review" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default DepartmentBudgetOverview;

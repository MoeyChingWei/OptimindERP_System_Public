import React, { useEffect, useMemo, useState } from "react";
import {
  BellOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CreditCardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  DeleteOutlined,
  InboxOutlined,
  ShopOutlined,
  TruckOutlined,
  QuestionCircleOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { Button, Card, Empty, Flex, Popconfirm, Tabs, Tag, Typography, message } from "antd";
import { useTranslation } from "react-i18next";
import { getSessionUser } from "../../shared/auth/session";
import { UserRole } from "../../shared/types/roles";
import {
  deleteNotification,
  deleteReadNotifications,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRow,
} from "../../shared/api/notifications";
import {
  hydrateSupplierDeliveries,
  hydrateSupplierGrns,
  hydrateSupplierOrderAcknowledgements,
  loadSupplierDeliveries,
  loadSupplierGrns,
  isGrnReceived,
  isOpenGrnDiscrepancy,
  loadSupplierOrderAcknowledgements,
} from "../../modules/supplierFulfillment/workflow";

import styles from "./SupplierFulfillmentHome.module.css";
import { resolveNotificationRoute } from "../../shared/notifications/notificationRoutes";
import UserGuideModal from "../../components/UserGuide/UserGuideModal";

const { Text, Title } = Typography;

type NotificationType = "info" | "success" | "warning";
type NotificationItem = {
  id: number;
  title: string;
  when: string;
  type: NotificationType;
  message: string;
  refType?: string | null;
  refId?: string | null;
  rawType?: string;
};

type StatusCard = {
  label: string;
  value: number;
  accent: string;
  icon: React.ReactNode;
  route: string;
};

type ModuleCard = {
  title: string;
  hint: string;
  icon: React.ReactNode;
  route: string;
};

export default function SupplierFulfillmentHome(): React.ReactElement {
  const { t: tMsg } = useTranslation('messages');

  const { t, i18n } = useTranslation("supplier");
  const navigate = useNavigate();
  const [activeNotifTab, setActiveNotifTab] = useState<"latest" | "history">("latest");
  const [orderAcks, setOrderAcks] = useState(() => loadSupplierOrderAcknowledgements());
  const [deliveries, setDeliveries] = useState(() => loadSupplierDeliveries());
  const [grns, setGrns] = useState(() => loadSupplierGrns());
  const sessionUser = useMemo(() => getSessionUser(), []);
  const [userGuideVisible, setUserGuideVisible] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const isAdmin = sessionUser?.role === UserRole.ADMIN;

  const moduleCards: ModuleCard[] = useMemo(
    () => [
      {
        title: t("modules.orderAcknowledge.title"),
        hint: t("modules.orderAcknowledge.hint"),
        icon: <CheckCircleOutlined style={{ fontSize: 28 }} />,
        route: "/supplier-overview/order-acknowledgement",
      },
      {
        title: t("modules.delivery.title"),
        hint: t("modules.delivery.hint"),
        icon: <TruckOutlined style={{ fontSize: 28 }} />,
        route: "/supplier-overview/delivery",
      },
      {
        title: t("modules.grn.title"),
        hint: t("modules.grn.hint"),
        icon: <InboxOutlined style={{ fontSize: 28 }} />,
        route: "/supplier-overview/grn-status",
      },
      {
        title: t("modules.inventory.title", { defaultValue: "Inventory" }),
        hint: t("modules.inventory.hint", { defaultValue: "Manage your available stock and reorder levels" }),
        icon: <DatabaseOutlined style={{ fontSize: 28 }} />,
        route: "/supplier-overview/inventory",
      },
      {
        title: t("modules.invoice.title"),
        hint: t("modules.invoice.hint"),
        icon: <FileTextOutlined style={{ fontSize: 28 }} />,
        route: "/supplier-overview/invoice",
      },
      {
        title: t("modules.payment.title", { defaultValue: "Supplier Payment" }),
        hint: t("modules.payment.hint", { defaultValue: "View payment processing status and payment history" }),
        icon: <CreditCardOutlined style={{ fontSize: 28 }} />,
        route: "/supplier-overview/payment",
      },
    ],
    [t],
  );

  useEffect(() => {
    const sync = async (): Promise<void> => {
      await Promise.all([
        hydrateSupplierOrderAcknowledgements(),
        hydrateSupplierDeliveries(),
        hydrateSupplierGrns(),
      ]);
      setOrderAcks(loadSupplierOrderAcknowledgements());
      setDeliveries(loadSupplierDeliveries());
      setGrns(loadSupplierGrns());
    };
    const handleSync = (): void => {
      void sync();
    };

    void sync();
    window.addEventListener("storage", handleSync);
    window.addEventListener("erp-supplier-order-acks", handleSync);
    window.addEventListener("erp-supplier-deliveries", handleSync);
    window.addEventListener("erp-supplier-grns", handleSync);

    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("erp-supplier-order-acks", handleSync);
      window.removeEventListener("erp-supplier-deliveries", handleSync);
      window.removeEventListener("erp-supplier-grns", handleSync);
    };
  }, []);

  const loadNotifications = async () => {
    if (!sessionUser?.id) return;
    try {
      const rows = await fetchNotifications(sessionUser.id);
      setNotifications(rows);
    } catch (err: any) {
      message.error(err?.message ?? t("notifications.messages.noNotifications"));
    }
  };

  useEffect(() => {
    if (isAdmin) {
      setNotifications([]);
      return;
    }
    void loadNotifications();
  }, [isAdmin, sessionUser?.id]);

  const mapNotification = (n: NotificationRow): NotificationItem => {
    const when = new Date(n.createdAt).toLocaleString();
    const rawType = String(n.type || "").toUpperCase();
    const visualType: NotificationType =
      rawType.includes("REJECT") ? "warning" : rawType.includes("APPROV") || rawType.includes("CREATED") ? "success" : "info";

    return {
      id: n.id,
      title: n.title,
      when,
      type: visualType,
      message: n.message,
      refType: n.refType,
      refId: n.refId,
      rawType: n.type,
    };
  };

  const latestNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead).map(mapNotification),
    [notifications],
  );

  const historyNotifications = useMemo(
    () => notifications.filter((n) => n.isRead).map(mapNotification),
    [notifications],
  );
  const unreadNotificationCount = latestNotifications.length;

  const openNotification = async (n: NotificationItem): Promise<void> => {
    try {
      await markNotificationRead(n.id);
      await loadNotifications();
    } catch {
      // Keep navigation responsive even if mark-read fails.
    }
    navigate(resolveNotificationRoute(n, sessionUser?.role));
  };

  const supplierFilter = <T extends { supplierId?: number; supplierEmail?: string }>(
    row: T,
  ): boolean => {
    if (!sessionUser) return false;
    if (sessionUser.role !== UserRole.SUPPLIER) return true;
    if (row.supplierId && row.supplierId === sessionUser.id) return true;
    if (row.supplierEmail && row.supplierEmail === sessionUser.email) return true;
    return false;
  };

  const visibleOrderAcks = useMemo(
    () => orderAcks.filter((row) => supplierFilter(row)),
    [orderAcks, sessionUser],
  );
  const visibleDeliveries = useMemo(
    () => deliveries.filter((row) => supplierFilter(row)),
    [deliveries, sessionUser],
  );
  const visibleGrns = useMemo(
    () => grns.filter((row) => supplierFilter(row)),
    [grns, sessionUser],
  );

  const statusCards: StatusCard[] = useMemo(
    () => [
      {
        label: t("statusCards.pendingOrderAcknowledge"),
        value: visibleOrderAcks.filter((row) => row.status === "PENDING_ORDER_ACKNOWLEDGE")
          .length,
        accent: "#f59e0b",
        icon: <ClockCircleOutlined />,
        route: "/supplier-overview/order-acknowledgement",
      },
      {
        label: t("statusCards.pendingDelivery"),
        value: visibleDeliveries.filter((row) => row.status === "PENDING_DELIVERY").length,
        accent: "#fb7185",
        icon: <TruckOutlined />,
        route: "/supplier-overview/delivery",
      },
      {
        label: t("statusCards.pendingGrn"),
        value: visibleGrns.filter((row) => row.status === "PENDING_GRN").length,
        accent: "#0ea5e9",
        icon: <InboxOutlined />,
        route: "/supplier-overview/grn-status?status=PENDING_GRN",
      },
      {
        label: t("statusCards.discrepancy"),
        value: visibleGrns.filter(isOpenGrnDiscrepancy).length,
        accent: "#ef4444",
        icon: <WarningOutlined />,
        route: "/supplier-overview/grn-status?status=DISCREPANCY",
      },
      {
        label: t("statusCards.received"),
        value: visibleGrns.filter((row) => isGrnReceived(row.status)).length,
        accent: "#14b8a6",
        icon: <CheckCircleOutlined />,
        route: "/supplier-overview/grn-status?status=RECEIVED",
      },
    ],
    [visibleDeliveries, visibleGrns, visibleOrderAcks, t],
  );

  function markAllRead(): void {
    if (!sessionUser?.id || latestNotifications.length === 0) return;
    void (async () => {
      try {
        await markAllNotificationsRead(sessionUser.id);
        await loadNotifications();
      } catch (err: any) {
        message.error(err?.message ?? tMsg('error.operationFailed'));
      }
    })();
  }

  function deleteAllHistory(): void {
    if (!sessionUser?.id || historyNotifications.length === 0) return;
    void (async () => {
      try {
        await deleteReadNotifications(sessionUser.id);
        await loadNotifications();
        message.success(t("notifications.messages.historyDeleted"));
      } catch (err: any) {
        message.error(err?.message ?? tMsg('error.operationFailed'));
      }
    })();
  }

  function deleteOneFromHistory(id: number): void {
    if (!sessionUser?.id) return;
    void (async () => {
      try {
        await deleteNotification(id, sessionUser.id);
        await loadNotifications();
        message.success(t("notifications.messages.deleted"));
      } catch (err: any) {
        message.error(err?.message ?? tMsg('error.operationFailed'));
      }
    })();
  }

  function renderNotificationList(items: NotificationItem[]): React.ReactNode {
    if (items.length === 0) {
      return (
        <div className={styles.emptyWrap}>
          <Empty description={t("notifications.messages.noNotifications")} />
        </div>
      );
    }

    return (
      <ul className={styles.notificationList}>
        {items.map((n) => (
          <li key={n.id} className={`${styles.notificationItem} ${styles.notificationUnread}`}>
            <Flex vertical gap={6} style={{ width: "100%" }}>
              <Flex justify="space-between" align="center" gap={12}>
                <Button
                  type="link"
                  className={styles.notificationTitle}
                  onClick={() => void openNotification(n)}
                >
                  {n.title}
                </Button>
                <Tag
                  color={
                    n.type === "success"
                      ? "green"
                      : n.type === "warning"
                        ? "orange"
                        : "blue"
                  }
                >
                  {t(`notifications.type.${n.type}`)}
                </Tag>
              </Flex>
              <Text type="secondary" className={styles.notificationMessage}>
                {n.message}
              </Text>
              <Text type="secondary" className={styles.notificationTime}>{n.when}</Text>
            </Flex>
          </li>
        ))}
      </ul>
    );
  }

  function renderHistoryList(items: NotificationItem[]): React.ReactNode {
    if (items.length === 0) {
      return (
        <div className={styles.emptyWrap}>
          <Empty description={t("notifications.messages.noHistory")} />
        </div>
      );
    }

    return (
      <ul className={styles.notificationList}>
        {items.map((n) => (
          <li key={n.id} className={`${styles.notificationItem} ${styles.notificationRead}`}>
            <Flex vertical gap={6} style={{ width: "100%" }}>
              <Flex justify="space-between" align="center" gap={12}>
                <Button
                  type="link"
                  className={styles.notificationTitle}
                  onClick={() => void openNotification(n)}
                >
                  {n.title}
                </Button>
                <Tag
                  color={
                    n.type === "success"
                      ? "green"
                      : n.type === "warning"
                        ? "orange"
                        : "blue"
                  }
                >
                  {t(`notifications.type.${n.type}`)}
                </Tag>
              </Flex>
              <Text type="secondary" className={styles.notificationMessage}>
                {n.message}
              </Text>
              <Text type="secondary" className={styles.notificationTime}>{n.when}</Text>
            </Flex>
            <div className={styles.notificationExtra}>
              <Popconfirm
                title={t("notifications.deleteOneConfirm")}
                okText={t("common.delete")}
                okButtonProps={{ danger: true }}
                cancelText={t("common.cancel")}
                onConfirm={() => deleteOneFromHistory(n.id)}
              >
                <Button
                  type="text"
                  size="small"
                  aria-label="Delete notification"
                  icon={<DeleteOutlined />}
                />
              </Popconfirm>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div>
          <div className={styles.heroEyebrow}>{t("overview.workspace")}</div>
          <Title level={2} className={styles.heroTitle}>{t("moduleTitle")}</Title>
          <Text className={styles.heroWelcome}>
            {t("overview.welcome", { name: sessionUser?.name || sessionUser?.email || t("overview.role") })}
          </Text>
          <Text className={styles.heroSubtitle}>
            {t("overview.subtitle")}
          </Text>
        </div>
        <Flex vertical align="flex-end" gap={14} className={styles.heroActions}>
          <Flex align="center" gap={8}>
            <Tag color="cyan" className={styles.roleTag}>{t("overview.role")}</Tag>
            <Button
              type="default"
              icon={<QuestionCircleOutlined />}
              onClick={() => setUserGuideVisible(true)}
            >
              {t("userGuide", { defaultValue: "User Guide" })}
            </Button>
          </Flex>
          <div className={styles.datePill}>
            <CalendarOutlined /> {new Intl.DateTimeFormat(i18n.language, { weekday: "long", day: "numeric", month: "short" }).format(new Date())}
          </div>
        </Flex>
      </section>

      <button
        type="button"
        className={styles.notificationSummary}
        onClick={() => navigate("/notifications")}
        aria-label={t("overview.viewNotifications")}
      >
        <span className={styles.notificationSummaryIcon}><BellOutlined /></span>
        <span>
          <span className={styles.notificationSummaryLabel}>{t("overview.notifications")}</span>
          <span className={styles.notificationSummaryValue}>
            {t("overview.unreadUpdates", { count: unreadNotificationCount })}
          </span>
        </span>
      </button>

      <div className={styles.content}>
        <div className={styles.mainColumn}>
          <div className={styles.statusGrid}>
            {statusCards.map((item) => (
              <Card
                key={item.label}
                className={styles.statusCard}
                variant="borderless"
                hoverable
                onClick={() => navigate(item.route)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    navigate(item.route);
                  }
                }}
                role="link"
                tabIndex={0}
                aria-label={item.label}
                styles={{ body: { padding: 16 } }}
              >
                <div className={styles.statusHeader}>
                  <div className={styles.statusIcon} style={{ color: item.accent, background: `${item.accent}18` }}>
                    {item.icon}
                  </div>
                  <div className={styles.statusLabel}>{item.label}</div>
                </div>
                <div className={styles.statusValue}>{item.value}</div>
                <div
                  className={styles.statusAccent}
                  style={{ background: item.accent }}
                />
              </Card>
            ))}
          </div>

          <div className={styles.moduleGrid}>
            {moduleCards.map((item) => (
              <Card
                key={item.route}
                className={styles.tile}
                variant="borderless"
                hoverable
                onClick={() => navigate(item.route)}
                styles={{ body: { padding: 0 } }}
              >
                <div className={styles.tileInner}>
                  <div className={styles.iconWrap}>
                    {item.icon}
                  </div>
                  <div className={styles.moduleCopy}>
                    <div className={styles.label}>{item.title}</div>
                    <div className={styles.hint}>{item.hint}</div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

        </div>
      </div>

      <UserGuideModal
        visible={userGuideVisible}
        onClose={() => setUserGuideVisible(false)}
        userRole={sessionUser?.role}
      />
    </div>
  );
}

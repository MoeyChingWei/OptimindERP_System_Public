import React from "react";
import { Card, Tag, Statistic, Space, Tooltip, Collapse, Descriptions } from "antd";
import { RobotOutlined, ThunderboltOutlined, ClockCircleOutlined, LineChartOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { BudgetPrediction } from "../../shared/api/departmentBudget";
import styles from "./PredictionCard.module.css";

interface PredictionCardProps {
  prediction: BudgetPrediction;
  loading?: boolean;
  onSelect?: (prediction: BudgetPrediction) => void;
}

const formatPeriod = (year: number, month: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" }).format(new Date(year, month - 1));

export const PredictionCard: React.FC<PredictionCardProps> = ({ prediction, loading, onSelect }) => {
  const { t, i18n } = useTranslation("budgetManagement");
  const getConfidenceColor = () => {
    if (prediction.confidence === "very_high") return "green";
    if (prediction.confidence === "high") return "green";
    if (prediction.confidence === "medium") return "orange";
    return "red";
  };

  const comparison = prediction.comparisonData;
  const algorithm = prediction.algorithm || prediction.metadata?.algorithm;
  const isFallback = Boolean(
    comparison?.usedFallback ||
    algorithm === "default" ||
    algorithm === "similar_department" ||
    algorithm === "moving_average_fallback"
  );
  const interval = comparison?.predictionInterval;
  const modelBreakdown = comparison?.modelBreakdown;
  const categoryBreakdown = prediction.categoryBreakdown;
  const numericCategoryBreakdown = Object.entries(categoryBreakdown ?? {})
    .filter(([, value]) => Number.isFinite(Number(value)));
  const riskAdjustment = comparison?.riskAdjustment;
  const formatAmount = (value?: number) =>
    typeof value === "number"
      ? `RM ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : "-";

  const technicalDetailItems = [
    {
      key: "technical-details",
      label: t("prediction.calculationDetails"),
      children: (
        <Space orientation="vertical" style={{ width: "100%" }} size="small">
          {prediction.aiInsights && (
            <div className={styles.technicalNote}>{prediction.aiInsights}</div>
          )}
          <Descriptions size="small" column={1} bordered>
            {comparison?.historicalPeriods !== undefined && (
              <Descriptions.Item label={t("prediction.historicalData")}>
                {t("prediction.months", { count: comparison.historicalPeriods })}
              </Descriptions.Item>
            )}
            {comparison?.similarDepartment && (
              <Descriptions.Item label={t("prediction.referenceDepartment")}>
                {comparison.similarDepartment}
                {comparison.similarity !== undefined &&
                  ` (${t("prediction.similarity", { value: Math.round(comparison.similarity * 100) })})`}
              </Descriptions.Item>
            )}
            {comparison?.referenceMonths !== undefined && (
              <Descriptions.Item label={t("prediction.referenceHistory")}>
                {t("prediction.months", { count: comparison.referenceMonths })}
              </Descriptions.Item>
            )}
            {comparison?.lastMonthAmount !== undefined && (
              <Descriptions.Item label={t("prediction.lastMonth")}>
                {formatAmount(comparison.lastMonthAmount)}
              </Descriptions.Item>
            )}
            {comparison?.avgAmount !== undefined && (
              <Descriptions.Item label={t("prediction.historicalAverage")}>
                {formatAmount(comparison.avgAmount)}
              </Descriptions.Item>
            )}
            {comparison?.trend && (
              <Descriptions.Item label={t("prediction.spendingTrend")}>
                {comparison.trend}
              </Descriptions.Item>
            )}
            {(interval?.lower !== undefined || interval?.upper !== undefined) && (
              <Descriptions.Item label={t("prediction.predictionRange")}>
                {formatAmount(interval?.lower)} - {formatAmount(interval?.upper)}
              </Descriptions.Item>
            )}
            {modelBreakdown && Object.keys(modelBreakdown).length > 0 && (
              <Descriptions.Item label={t("prediction.modelResults")}>
                <Space orientation="vertical" size={0}>
                  {Object.entries(modelBreakdown).map(([model, value]) => (
                    <span key={model}>{model}: {formatAmount(Number(value))}</span>
                  ))}
                </Space>
              </Descriptions.Item>
            )}
            {numericCategoryBreakdown.length > 0 && (
              <Descriptions.Item label={t("categoryBreakdown")}>
                <Space orientation="vertical" size={0}>
                  {numericCategoryBreakdown.map(([category, value]) => (
                    <span key={category}>{category}: {formatAmount(Number(value))}</span>
                  ))}
                </Space>
              </Descriptions.Item>
            )}
            {riskAdjustment && (
              <>
                <Descriptions.Item label={t("prediction.contingencyReserve")}>
                  {formatAmount(riskAdjustment.contingencyReserve)} ({riskAdjustment.reserveRate}%)
                </Descriptions.Item>
                <Descriptions.Item label={t("prediction.plannedNeeds")}>
                  {formatAmount(riskAdjustment.expectedEventImpact)}
                </Descriptions.Item>
                <Descriptions.Item label={t("prediction.recommendedAllocation")}>
                  <strong>{formatAmount(riskAdjustment.scenarios.recommended)}</strong>
                </Descriptions.Item>
                <Descriptions.Item label={t("prediction.budgetScenarios")}>
                  <Space orientation="vertical" size={0}>
                    <span>{t("prediction.conservative")}: {formatAmount(riskAdjustment.scenarios.conservative)}</span>
                    <span>{t("prediction.recommended")}: {formatAmount(riskAdjustment.scenarios.recommended)}</span>
                    <span>{t("prediction.highRisk")}: {formatAmount(riskAdjustment.scenarios.highRisk)}</span>
                  </Space>
                </Descriptions.Item>
                {riskAdjustment.contributors.length > 0 && (
                  <Descriptions.Item label={t("prediction.riskContributors")}>
                    <Space orientation="vertical" size={0}>
                      {riskAdjustment.contributors.map((contributor, index) => (
                        <span key={`${contributor.type}-${contributor.label}-${index}`}>
                          {contributor.label}
                          {contributor.amount !== undefined && `: ${formatAmount(contributor.amount)}`}
                          {contributor.likelihood && ` (${contributor.likelihood})`}
                        </span>
                      ))}
                    </Space>
                  </Descriptions.Item>
                )}
              </>
            )}
          </Descriptions>
        </Space>
      )
    }
  ];

  const riskReasons = riskAdjustment?.contributors
    .filter((contributor) => contributor.type !== "upcoming_event")
    .map((contributor) => {
      if (contributor.type === "volatility") return t("prediction.reasonVolatility");
      if (contributor.type === "growth") return t("prediction.reasonGrowth");
      if (contributor.type === "request_signals") return t("prediction.reasonRequests");
      return contributor.label;
    }) ?? [];
  const plannedNeeds = riskAdjustment?.contributors.filter((contributor) => contributor.type === "upcoming_event") ?? [];

  const getTriggerIcon = () => {
    return prediction.triggerType === "automatic" ? <ClockCircleOutlined /> : <ThunderboltOutlined />;
  };

  return (
    <Card
      hoverable={!!onSelect}
      onClick={() => onSelect?.(prediction)}
      loading={loading}
      className={styles.card}
      styles={{ body: { padding: 0 } }}
    >
      <div className={styles.header}>
        <div>
          <div className={styles.department}>
            {prediction.department?.name || `Dept ${prediction.departmentId}`}
          </div>
          <div className={styles.period}>{formatPeriod(prediction.targetYear, prediction.targetMonth, i18n.language)}</div>
        </div>
        <div className={styles.aiMark} aria-hidden="true"><RobotOutlined /></div>
      </div>

      <div className={styles.body}>
        <div className={styles.summary}>
          <Statistic
            title={t("prediction.predictedBudget")}
            value={prediction.predictedAmount}
            precision={2}
            prefix="RM "
            styles={{ content: { fontSize: 28, fontWeight: 650, color: "#0f172a" } }}
          />

          <div className={styles.tags}>
            <Tooltip title={t("prediction.confidence")}>
              <Tag color={getConfidenceColor()}>{prediction.confidence.toUpperCase()}</Tag>
            </Tooltip>
            <Tooltip title={t("prediction.triggerType")}>
              <Tag icon={getTriggerIcon()}>{prediction.triggerType}</Tag>
            </Tooltip>
            <Tag color={isFallback ? "orange" : "blue"} icon={isFallback ? <LineChartOutlined /> : <RobotOutlined />}>
              {algorithm === "similar_department" ? t("prediction.similarDepartment") : algorithm === "default" ? t("prediction.systemDefault") : isFallback ? t("prediction.systemFallback") : t("prediction.aiAnalysis")}
            </Tag>
          </div>

          {algorithm && (
            <div className={styles.metadata}>
              {t("prediction.algorithm")}: {algorithm}
              {prediction.metadata?.basedOnMonths && ` (${t("prediction.monthHistory", { count: prediction.metadata.basedOnMonths })})`}
            </div>
          )}
          {riskAdjustment && (
            <div className={styles.recommendedBudget}>
              {t("prediction.recommendedBudget")}: {formatAmount(riskAdjustment.scenarios.recommended)}
            </div>
          )}
          <div className={styles.created}>{t("prediction.created")}: {new Date(prediction.createdAt).toLocaleDateString(i18n.language)}</div>
        </div>

        <div className={styles.analysis}>
          {riskAdjustment ? (
            <>
              <div className={styles.analysisHeading}>{t("prediction.whyBudget")}</div>
              <div className={styles.recommendationLead}>
                <div className={styles.recommendationLabel}>{t("prediction.nextMonthBudget")}</div>
                <div className={styles.recommendationAmount}>{formatAmount(riskAdjustment.scenarios.recommended)}</div>
                <div className={styles.recommendationCopy}>
                  {t("prediction.recommendationCopy")}
                </div>
              </div>
              <div className={styles.explanationRows}>
                <div><span>{t("prediction.normalForecast")}</span><strong>{formatAmount(riskAdjustment.baseForecast)}</strong></div>
                <div><span>{t("prediction.riskReserve")}</span><strong>{formatAmount(riskAdjustment.contingencyReserve)}</strong></div>
                {riskAdjustment.expectedEventImpact > 0 && <div><span>{t("prediction.plannedNeeds")}</span><strong>{formatAmount(riskAdjustment.expectedEventImpact)}</strong></div>}
              </div>
              <div className={styles.reasonList}>
                {riskReasons.map((reason) => <div key={reason}>• {reason}</div>)}
                {plannedNeeds.map((need) => <div key={need.label}>• {t("prediction.includedAt", { label: need.label, amount: formatAmount(need.amount) })}</div>)}
                <div>• {t("prediction.confidenceBasedOn", { confidence: prediction.confidence.replace("_", " "), count: comparison?.historicalPeriods ?? t("prediction.available") })}</div>
              </div>
            </>
          ) : (
            <div className={styles.noRiskSummary}>{t("prediction.noRiskSummary")}</div>
          )}
          <div className={styles.detailsHeading}>{t("prediction.technicalDetails")}</div>
          <Collapse ghost items={technicalDetailItems} />
        </div>
      </div>
    </Card>
  );
};

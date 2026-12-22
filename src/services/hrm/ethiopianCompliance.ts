import { HrmComplianceRuleRecord } from "../../types";

/**
 * Default baseline Ethiopian HR Compliance configuration template.
 * IMPORTANT: These values are editable starting templates ONLY and must be
 * reviewed and verified against current Ethiopian Labor Proclamation (No. 1156/2019),
 * Income Tax Proclamation, and Pension Proclamation by qualified legal/HR counsel
 * before production use. All calculations read from active effective-dated Firestore rules.
 */
export function buildDefaultEthiopianComplianceTemplate(
  actorName = "System Template",
  actorUid = "system"
): HrmComplianceRuleRecord {
  const now = new Date().toISOString();
  return {
    id: "ETH-COMPLIANCE-2025",
    ruleName: "Ethiopia Baseline Employment & Payroll Compliance Template",
    effectiveFrom: "2025-01-01",
    verifiedForProduction: false,
    legalVerificationNotes:
      "Review and verify all statutory tax brackets, pension percentages, overtime rates, leave entitlements, and severance formulas with Ethiopian legal counsel before production payroll.",
    workingHoursPerDay: 8,
    workingHoursPerWeek: 48,
    probationMaxDays: 60,
    noticePeriodDays: 30,
    retirementAgeYears: 60,
    otWeekdayMultiplier: 1.5,
    otNightMultiplier: 1.75,
    otRestDayMultiplier: 2.0,
    otPublicHolidayMultiplier: 2.5,
    annualLeaveBaseDays: 16,
    annualLeaveIncrementPerYears: 2,
    sickLeavePaidDays: 30,
    maternityLeaveDays: 120,
    paternityLeaveDays: 3,
    severanceFirstYearDays: 30,
    severanceAdditionalYearDays: 10,
    severanceMaxMonthsCap: 12,
    employeePensionPercent: 7,
    employerPensionPercent: 11,
    taxBrackets: [
      { minAmount: 0, maxAmount: 600, ratePercent: 0, deductionAmount: 0 },
      { minAmount: 600.01, maxAmount: 1650, ratePercent: 10, deductionAmount: 60 },
      { minAmount: 1650.01, maxAmount: 3200, ratePercent: 15, deductionAmount: 142.5 },
      { minAmount: 3200.01, maxAmount: 5250, ratePercent: 20, deductionAmount: 302.5 },
      { minAmount: 5250.01, maxAmount: 7800, ratePercent: 25, deductionAmount: 565 },
      { minAmount: 7800.01, maxAmount: 10900, ratePercent: 30, deductionAmount: 955 },
      { minAmount: 10900.01, maxAmount: null, ratePercent: 35, deductionAmount: 1500 },
    ],
    publicHolidays: [
      { date: "2026-01-07", name: "Ethiopian Christmas (Genna)", nameAm: "ገና" },
      { date: "2026-01-19", name: "Epiphany (Timkat)", nameAm: "ጥምቀት" },
      { date: "2026-03-02", name: "Adwa Victory Day", nameAm: "የአድዋ ድል በዓል" },
      { date: "2026-05-01", name: "International Labour Day", nameAm: "የዓለም የሠራተኞች ቀን" },
      { date: "2026-05-05", name: "Ethiopian Patriots Victory Day", nameAm: "የአርበኞች ቀን" },
      { date: "2026-09-11", name: "Ethiopian New Year (Enkutatash)", nameAm: "እንቁጣጣሽ" },
      { date: "2026-09-27", name: "Finding of the True Cross (Meskel)", nameAm: "መስቀል" },
    ],
    active: true,
    updatedBy: actorName,
    updatedByUid: actorUid,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Selects the active compliance rule effective on the specified YYYY-MM-DD date.
 */
export function resolveActiveComplianceRule(
  rules: HrmComplianceRuleRecord[],
  asOfDate: string = new Date().toISOString().slice(0, 10)
): HrmComplianceRuleRecord {
  const candidates = (rules || [])
    .filter((r) => r.active && r.effectiveFrom <= asOfDate && (!r.effectiveTo || r.effectiveTo >= asOfDate))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  if (candidates.length > 0) return candidates[0];
  return buildDefaultEthiopianComplianceTemplate();
}

const round2 = (n: number) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

/**
 * Calculates applicable severance amount using the active configurable rule.
 * Always verify formula parameters against current labor law before final payout.
 */
export function calculateConfigurableSeverance(params: {
  basicMonthlySalary: number;
  yearsOfService: number;
  exitType: "Resignation" | "Retirement" | "Contract Expiration" | "Termination";
  rule: HrmComplianceRuleRecord;
}): number {
  const salary = Math.max(0, Number(params.basicMonthlySalary || 0));
  const years = Math.max(0, Number(params.yearsOfService || 0));
  if (salary === 0 || years === 0) return 0;
  // Voluntary resignation does not typically carry statutory severance under standard rules
  if (params.exitType === "Resignation") return 0;

  const dailyRate = salary / 30;
  const firstYearDays = Math.max(0, params.rule.severanceFirstYearDays);
  const additionalDays = Math.max(0, params.rule.severanceAdditionalYearDays);
  const maxCap = Math.max(0, params.rule.severanceMaxMonthsCap) * salary;

  let totalDays = 0;
  if (years >= 1) {
    totalDays = firstYearDays + (years - 1) * additionalDays;
  } else {
    totalDays = firstYearDays * years;
  }
  return round2(Math.min(dailyRate * totalDays, maxCap));
}

export function calculateExitFinalSettlement(params: {
  basicMonthlySalary: number;
  yearsOfService: number;
  unusedAnnualLeaveDays: number;
  pendingSalaryAmount: number;
  outstandingLoanBalance: number;
  assetDeductionAmount: number;
  exitType: "Resignation" | "Retirement" | "Contract Expiration" | "Termination";
  rule: HrmComplianceRuleRecord;
}) {
  const dailyRate = Math.max(0, params.basicMonthlySalary || 0) / 30;
  const leaveEncashmentAmount = round2(dailyRate * Math.max(0, params.unusedAnnualLeaveDays || 0));
  const severanceAmount = calculateConfigurableSeverance({
    basicMonthlySalary: params.basicMonthlySalary,
    yearsOfService: params.yearsOfService,
    exitType: params.exitType,
    rule: params.rule,
  });
  const pendingSalaryAmount = round2(Math.max(0, params.pendingSalaryAmount || 0));
  const outstandingLoanBalance = round2(Math.max(0, params.outstandingLoanBalance || 0));
  const assetDeductionAmount = round2(Math.max(0, params.assetDeductionAmount || 0));
  const finalNetSettlement = round2(
    pendingSalaryAmount + leaveEncashmentAmount + severanceAmount - outstandingLoanBalance - assetDeductionAmount
  );
  return {
    leaveEncashmentAmount,
    severanceAmount,
    pendingSalaryAmount,
    outstandingLoanBalance,
    assetDeductionAmount,
    finalNetSettlement,
  };
}

export function calculateAnnualLeaveEntitlement(
  yearsOfService: number,
  rule: HrmComplianceRuleRecord
): number {
  const base = Math.max(0, rule.annualLeaveBaseDays);
  const incEvery = Math.max(1, rule.annualLeaveIncrementPerYears);
  const completedYears = Math.max(0, Math.floor(yearsOfService));
  if (completedYears <= 1) return base;
  return base + Math.floor((completedYears - 1) / incEvery);
}

export function calculateOvertimePay(params: {
  basicMonthlySalary: number;
  hours: number;
  type: "weekday" | "night" | "restDay" | "publicHoliday";
  rule: HrmComplianceRuleRecord;
}): number {
  const monthlyHours = Math.max(1, params.rule.workingHoursPerWeek * 4.3333);
  const hourlyRate = Math.max(0, params.basicMonthlySalary || 0) / monthlyHours;
  const multiplier =
    params.type === "night"
      ? params.rule.otNightMultiplier
      : params.type === "restDay"
      ? params.rule.otRestDayMultiplier
      : params.type === "publicHoliday"
      ? params.rule.otPublicHolidayMultiplier
      : params.rule.otWeekdayMultiplier;
  return round2(hourlyRate * Math.max(0, params.hours || 0) * multiplier);
}

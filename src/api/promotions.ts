import type { Dayjs } from 'dayjs';
import apiClient from './client';
import { download } from './core';
import dayjs from 'dayjs';
const CAMPAIGN_ENDPOINT = '/campaigns';
const CAMPAIGN_ANALYTICS_ENDPOINT = `${CAMPAIGN_ENDPOINT}/analytics`;
const PROMOTIONS_ENDPOINT = '/promotions';
const PROMOTION_ANALYTICS_ENDPOINT = `${PROMOTIONS_ENDPOINT}/analytics`;
const VOUCHERS_ENDPOINT = '/vouchers';
const VOUCHER_TEMPLATES_ENDPOINT = `/quests`;
const QUEST_MINI_GAMES_ENDPOINT = '/quests/mini-games';
const VOUCHER_DETAILS_ENDPOINT = `${VOUCHERS_ENDPOINT}/voucher-detail`;
const VOUCHER_BUNDLES_ENDPOINT = `${VOUCHERS_ENDPOINT}/voucher-bundles`;
const VOUCHER_ANALYTICS_ENDPOINT = `${VOUCHERS_ENDPOINT}/analytics`;
export type PromotionScope = 'ORDER' | 'COFFEE';
export type PromotionStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED';
export type PromotionType = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'SPECIAL';
export type AutoActivationStatus = 'ENABLED' | 'DISABLED';
export type VoucherScope = 'ALL' | 'COFFEE' | 'PAYMENT' | 'FREE_SHIP';
export type CoffeeScopeType = 'PRODUCTS' | 'CATEGORIES';
export type PaymentScopeType = 'CASH' | 'BANK_TRANSFER' | 'E_WALLET' | 'CARD';
export type VoucherType = 'PERCENTAGE' | 'FIXED_AMOUNT';
export type VoucherTypeStatus = 'DRAFT' | 'ACTIVE' | 'ENDED';
export type VoucherStatus = 'UNISSUED' | 'ISSUED' | 'USED' | 'EXPIRED' | 'REVOKED' | 'ENDED';
export type VoucherSourceType = 'COMPENSATION' | 'GIFTED' | 'ISSUED' | 'REDEEMED' | 'MINI_GAME';
export type VoucherRecipientType = 'CUSTOMERS' | 'CUSTOMER_GROUP';
export type CustomerGroupStatus = 'ALL' | 'CUSTOMER_GROUP';
export type VoucherExportFormat = 'excel' | 'word';
export type VoucherTemplateCustomerType = 'ALL' | 'CUSTOMER_GROUP';
export type VoucherTemplateOrderType = 'ALL' | 'COUNT' | 'AMOUNT' | 'COUNT_AMOUNT';
export type VoucherTemplateStatus = 'DRAFT' | 'ACTIVE' | 'ENDED';
export type CampaignScopeStatus = 'PROMOTION' | 'VOUCHER';
export type RewardType = 'POINTS' | 'VOUCHER' | 'NONE';
export type GameType = 'LUCKY_WHEEL' | 'FLIP_CARD';

export interface MiniGameItemRequest { miniGameId: number; name: string; rewardType: RewardType; pointsAmount?: number | null; voucherId?: number | null; quantity: number; weight: number; displayOrder: number; colorHex: string; active: boolean; }
export interface MiniGameItemResponse { id: number; miniGameId: number; name: string; rewardType: RewardType; pointsAmount?: number | null; voucherId?: number | null; voucherCode?: string | null; quantity: number; weight: number; displayOrder: number; colorHex: string; active: boolean; }
export interface MiniGameRequest { code: string; name: string; gameType: GameType; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number | null; maxPlaysPerUser?: number | null; quantity?: number | null; maxQuantity: number; startDate: string; endDate: string; items?: MiniGameItemRequest[]; }
export interface MiniGameResponse { id: number; code: string; name: string; gameType: GameType; status: PromotionStatus; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number | null; maxPlaysPerUser: number; remainingUserPlays?: number | null; quantity: number; maxQuantity: number; startDate: string; endDate: string; items: MiniGameItemResponse[]; }
export interface MiniGamePlayResponse { itemId: number; label: string; rewardType: RewardType; pointsAmount?: number | null; voucherCode?: string | null; remainingPoints: number; }
export interface VoucherOption { id: number; code?: string; name?: string; }
export interface PageResponse<T> { content: T[]; totalElements?: number; totalPages?: number; }
export interface QuestItem { id: number; name: string; description?: string | null; customerType: VoucherTemplateCustomerType; customerGroupId?: number | null; customerGroupName?: string | null; orderType: VoucherTemplateOrderType; completedOrderCount?: number | null; minOrderAmount?: number | null; rewardPoints: number; maxClaimsPerCustomer?: number | null; claimedCount?: number; startDate: string; endDate: string; status: 'DRAFT' | 'ACTIVE' | 'ENDED'; }
export interface QuestPayload { name: string; description?: string | null; customerType: VoucherTemplateCustomerType; customerGroupId?: number | null; orderType: VoucherTemplateOrderType; completedOrderCount?: number | null; minOrderAmount?: number | null; rewardPoints: number; maxClaimsPerCustomer?: number | null; startDate: string; endDate: string; }
export interface CampaignItem { id: number; campaignId: number; campaignCode: string; campaignName: string; campaignScopeStatus: CampaignScopeStatus; promotionId?: number; promotionCode?: string; promotionName?: string; voucherId?: number; voucherCode?: string; voucherName?: string; discountType: PromotionType; discountPercent: number; startDate: string; endDate: string; status: PromotionStatus; autoActivationStatus: AutoActivationStatus; sortOrder: number; isFeatured: boolean; note: string; }
export interface Campaign { id: number; code: string; name: string; description: string; status: PromotionStatus | string; startDate: string; endDate: string; autoActivationStatus: AutoActivationStatus; items: CampaignItem[]; }
/** Chiến dịch đang chạy, trả cho cả khách chưa đăng nhập. */
export interface ActiveCampaign { id: number; code: string; name: string; description?: string; status: string; startDate: string; endDate: string; featuredCount: number; }
export interface CampaignItemRequest { campaign?: number; campaignScopeStatus: CampaignScopeStatus; promotion?: number; voucher?: number; sortOrder?: number; isFeatured?: boolean; note?: string; }
export interface CampaignRequest { code?: string; name: string; description?: string; startDate: string; endDate: string; status: AutoActivationStatus; campaignItems: CampaignItemRequest[]; }
export interface CampaignItemPayload { id?: number; campaignScopeStatus: CampaignScopeStatus; promotion?: number | null; voucher?: number | null; sortOrder?: number; isFeatured?: boolean; note?: string | null; }
export interface CampaignPayload { code?: string; name: string; description?: string | null; startDate: string; endDate: string; status?: AutoActivationStatus; campaignItems?: CampaignItemPayload[]; }
export interface CampaignResponse { id: number; code: string; name: string; description?: string | null; startDate: string; endDate: string; status: PromotionStatus; autoActivationStatus: AutoActivationStatus; campaignItems?: CampaignItemPayload[]; }
export interface CampaignAnalyticsSummary { totalCampaigns: number; activeCampaigns: number; pausedCampaigns: number; draftCampaigns: number; endedCampaigns: number; autoActivationEnabledCount: number; activeRatePct: number; autoActivationRatePct: number; totalItems: number; promotionItems: number; voucherItems: number; featuredItems: number; }
export interface CampaignAnalyticsReport { title: string; fromDate: string; toDate: string; activeCampaigns: number; totalCampaigns: number; highlight: string; }
export interface CampaignMetricRow { id?: number; code: string; name: string; status?: PromotionStatus; autoActivationStatus?: AutoActivationStatus; startDate?: string; endDate?: string; promotionCount: number; voucherCount: number; featuredCount: number; totalItems: number; }
export interface CampaignPromotionMetricRow { promotionId?: number; code: string; name: string; status?: PromotionStatus; autoActivationStatus?: AutoActivationStatus; discountType?: PromotionType; discountValue?: number; startDate?: string; endDate?: string; campaignCount: number; featured: boolean; usageCount: number; orderCount: number; discountCost: number; netRevenue: number; }
export interface CampaignPromotionOverview { totalLinkedPromotions: number; distinctPromotions: number; featuredPromotionItems: number; activePromotions: number; pausedPromotions: number; draftPromotions: number; endedPromotions: number; usageCount: number; orderCount: number; discountCost: number; netRevenue: number; items: CampaignPromotionMetricRow[]; }
export interface CampaignVoucherMetricRow { voucherId?: number; code: string; name: string; status?: PromotionStatus; autoActivationStatus?: AutoActivationStatus; voucherScope?: VoucherScope; discountType?: PromotionType; discountValue?: number; startDate?: string; endDate?: string; campaignCount: number; featured: boolean; issuedCount: number; redeemedCount: number; conversionRatePct: number; discountCost: number; netRevenue: number; estimatedMaxExposure: number; }
export interface CampaignVoucherOverview { totalLinkedVouchers: number; distinctVouchers: number; featuredVoucherItems: number; issuedCount: number; redeemedCount: number; conversionRatePct: number; discountCost: number; netRevenue: number; estimatedMaxExposure: number; items: CampaignVoucherMetricRow[]; }
export interface CampaignAnalyticsOverview { summary: CampaignAnalyticsSummary; report: CampaignAnalyticsReport; campaigns: CampaignMetricRow[]; promotions?: CampaignPromotionOverview; vouchers?: CampaignVoucherOverview; }
export interface CampaignAnalyticsParams { from?: string; to?: string; fromDate?: string; toDate?: string; campaignId?: number; status?: PromotionStatus; }
export interface PromotionItem { coffeeId: number; coffeeName: string; customDiscount: number; salePrice?: number; soldQuantity?: number; maxQuantity?: number; }
export interface Promotion { id?: number; code: string; name: string; description?: string; applyScope: PromotionScope; discountType: PromotionType; discountPercent?: number; discountAmount?: number; quantity: number; maxQuantity: number; minOrderAmount?: number; maxOrderAmount?: number; startDate: string; endDate: string; status: PromotionStatus | string; autoActivationStatus: AutoActivationStatus; items?: PromotionItem[]; }
export type PromotionActionOp = 'active' | 'pause' | 'end' | 'clone' | 'remove' | 'autoActivation';
export interface PromotionAutoActivationPayload { id: number; enabled: boolean; }
export interface Voucher { id?: number; code: string; name: string; discountType?: PromotionType; discountValue: number; minOrderValue: number; maxOrderValue: number; quantity: number; maxQuantity: number; validDays: number; customerGroupStatus: CustomerGroupStatus; customerGroupId: number | null; customerGroupName: string; voucherScope: VoucherScope; coffeeScopeType: CoffeeScopeType; categoryId: number | null; coffeeId: number | null; paymentScopeType: PaymentScopeType | null; startDate: string; endDate: string; status: PromotionStatus; autoActivationStatus?: AutoActivationStatus; autoIssueEnabled?: boolean; autoIssueIntervalHours?: number | null; items?: VoucherDetail[]; }
export interface PromotionExportParams { applyScope?: PromotionScope; discountType?: PromotionType; status?: PromotionStatus; startDate?: string; endDate?: string; q?: string; }
export interface PromotionCampaignMetric { id: number; code: string; name: string; status: string; usageCount: number; orders: number; revenue: number; discountCost: number; avgOrderValue: number; roi: number; }
export interface PromotionAnalyticsOverview {
  fromDate: string;
  toDate: string;
  summary: { usageCount: number; revenue: number; orderCount: number; avgOrderValue: number; nonPromoAov: number; conversionRate: number; discountCost: number; roi: number; };
  comparison: { baselineOrders: number; orderGrowthPercent: number; baselineRevenue: number; revenueGrowthPercent: number; aovDiff: number; };
  feedback: { participatingCustomers: number; repeatCustomers: number; repeatRate: number; note?: string; };
  campaigns: PromotionCampaignMetric[];
  report: { title: string; totalCampaigns: number; activeCampaigns: number; netContribution: number; highlight?: string; };
}
export interface VoucherDetail { id: number; voucherId?: number; voucherName?: string; voucherCode?: string; orderId?: number; orderCode?: string; customerId: number; customerName: string; customerPhone: string; voucherSourceType?: VoucherSourceType; giftedBy: number; voucherTemplateId: number; code: string; status: VoucherStatus; issuedAt: string; expiresAt: string; }
export interface VoucherBundleItem { id?: number; voucherId: number; voucherCode?: string; voucherName?: string; voucherDiscountValue?: number; voucherMaxOrderValue?: number; voucherBundleId?: number; voucherBundleCode?: string; voucherBundleName?: string; quantityPerBundle: number; bundleItemValue?: number; quantity?: number; maxQuantity?: number; soldQuantity?: number; sortOrder?: number; }
export interface VoucherBundle { id?: number; code: string; name: string; price: number; bundleValue: number; validDays: number; quantity: number; maxQuantity: number; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number | null; status: PromotionStatus; voucherBundleItem?: VoucherBundleItem[]; voucherBundleItems?: VoucherBundleItem[]; }
export type VoucherBundleActionOp = 'active' | 'pause' | 'end' | 'clone' | 'remove';
export interface VoucherBundleItemPayload { id?: number; voucherId: number; quantityPerBundle: number; }
export interface VoucherBundleSavePayload { id?: number; code?: string; name: string; price: number; validDays: number; maxQuantity: number; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number | null; items: VoucherBundleItemPayload[]; }
export interface VoucherTemplates { id: number; name: string; voucherId?: number; voucherCode?: string; voucherName?: string; voucherStatus?: string; customerType?: VoucherTemplateCustomerType; customerGroupId?: number | null; customerGroupName?: string | null; orderType: VoucherTemplateOrderType; completedOrderCount?: number | null; minOrderAmount?: number | null; requiredPoints: number; maxQuantity: number; redeemedQuantity?: number | null; voucherQuantity?: number; voucherMaxQuantity?: number; startDate: string; endDate: string; status?: VoucherTemplateStatus | string; }
export interface VoucherDetailPage { content: VoucherDetail[]; totalElements: number; totalPages: number; size: number; number: number; first: boolean; last: boolean; }
export interface PromotionAnalyticsResponse {
  vouchers: { issued: number; used: number; usageRate: number; discountTotal: number };
  baseline: { avgOrderValue: number };
  promotions: Array<{ id: number; name: string; status: PromotionStatus | string; orders: number; revenue: number; discountTotal: number; avgOrderValue: number; roi?: number | null }>;
}
export interface VoucherAnalyticsSummary { issuedCount: number; redeemedCount: number; conversionRatePct: number; ordersWithoutVoucher: number; grossRevenueWithoutVoucher: number; discountCost: number; netRevenueWithVoucher: number; bundleSoldCount: number; bundleRevenue: number; totalRevenue: number; avgOrderValueWithVoucher: number; avgOrderValueWithoutVoucher: number; aovLiftPct: number; estimatedMaxExposure: number; }
export interface VoucherTimeSeriesPoint { date: string; issuedCount: number; redeemedCount: number; conversionRatePct: number; discountCost: number; netRevenue: number; bundleRevenue: number; totalRevenue: number; }
export interface VoucherCampaignRow { voucherId: number; code: string; name: string; status: PromotionStatus; voucherScope: VoucherScope; discountType: PromotionType; discountValue: number; customerGroupName?: string | null; issuedCount: number; redeemedCount: number; conversionRatePct: number; discountCost: number; netRevenue: number; avgOrderValue: number; estimatedMaxExposure: number; dailySeries?: VoucherTimeSeriesPoint[]; }
export interface VoucherAnalyticsResponse { summary: VoucherAnalyticsSummary; campaigns: VoucherCampaignRow[]; timeSeries: VoucherTimeSeriesPoint[]; }
export interface VoucherCompareDayPoint { dayIndex: number; dayLabel: string; date: string; issuedCount: number; redeemedCount: number; conversionRatePct: number; discountCost: number; netRevenue: number; }
export interface VoucherDailyCompare { voucherId: number; code: string; name: string; status: PromotionStatus; totalNetRevenue: number; totalDiscountCost: number; avgConversionRatePct: number; dailyPoints: VoucherCompareDayPoint[]; }
export interface VoucherCompareResponse { fromDate: string; toDate: string; totalDays: number; dayLabels: string[]; vouchers: VoucherDailyCompare[]; }
export interface VoucherFormValues { code: string; name: string; discountType: PromotionType; discountValue?: number; minOrderValue: number; maxOrderValue: number; maxQuantity: number; validDays: number; customerGroupStatus: CustomerGroupStatus; customerGroupId?: number; voucherScope: VoucherScope; coffeeScopeType: CoffeeScopeType; categoryId?: number; coffeeId?: number; paymentScopeType: PaymentScopeType; autoActivationEnabled: boolean; autoIssueEnabled: boolean; autoIssueIntervalHours?: number; dates: [Dayjs, Dayjs]; }
export type PromotionSavePayload = Omit<Promotion, 'status'> & { status?: PromotionStatus | string };
export type VoucherPayload = Omit<Voucher, 'id' | 'status' | 'quantity' | 'items' | 'customerGroupName'>;
export type VoucherSavePayload = VoucherPayload & { id?: number };
export type VoucherTemplatePayload = Omit<VoucherTemplates, 'id' | 'voucherCode' | 'voucherName' | 'voucherStatus' | 'customerGroupName' | 'status' | 'redeemedQuantity' | 'voucherQuantity' | 'voucherMaxQuantity'>;
export interface VoucherDetailsQueryParams { voucherId?: number; page?: number; size?: number; sort?: string; }
export interface VoucherDetailRequest { customerId: number; orderId?: number; incidentId?: number; code?: string; status?: VoucherStatus; issuedAt?: string; expiresAt?: string; }
export interface VoucherDetailIssueResponse { customerId: number; status: VoucherStatus; }
export interface VoucherIssueRequest { recipientType: VoucherRecipientType; customerIds?: number[]; customerGroupId?: number; quantityPerCustomer: number; }
export interface ExportVouchersParams { voucherScope?: VoucherScope; discountType?: PromotionType; customerGroupStatus?: CustomerGroupStatus; customerGroupId?: number; startDate?: string; endDate?: string; }
export interface ExportVoucherDetailsParams { voucherId?: number; customerId?: number; customerGroupStatus?: CustomerGroupStatus; customerGroupId?: number; voucherSourceType?: VoucherSourceType; startDate?: string; endDate?: string; }
export interface VoucherAnalyticsParams { from?: string; to?: string; voucherScope?: VoucherScope; discountType?: PromotionType; customerGroupId?: number; }
export interface VoucherAnalyticsExportParams extends VoucherAnalyticsParams { from: string; to: string; }
export interface VoucherCompareParams { voucherIds: number[]; fromDate?: string; toDate?: string; }
type RawVoucherDetailPage = VoucherDetailPage & { page?: { size?: number; number?: number; totalElements?: number; totalPages?: number } };
type VoucherResponseDto = Omit<Voucher, 'coffeeId' | 'categoryId'> & { coffeeId?: number | string | null; categoryId?: number | string | null; coffee?: number | string | null; category?: number | string | null };
type RawVoucherBundleItem = VoucherBundleItem & { voucher_id?: number | string; quantity_per_bundle?: number; bundle_item_value?: number };
type VoucherBundleResponseDto = Omit<VoucherBundle, 'voucherBundleItem' | 'voucherBundleItems'> & { voucherBundleItem?: RawVoucherBundleItem[]; voucherBundleItems?: RawVoucherBundleItem[]; items?: RawVoucherBundleItem[]; bundleItems?: RawVoucherBundleItem[]; voucherBundleItemResponses?: RawVoucherBundleItem[]; bundleItemList?: RawVoucherBundleItem[]; data?: VoucherBundleResponseDto; };
async function downloadXlsx(endpoint: string, params: Record<string, unknown>, fallbackName: string): Promise<void> {
  const response = await apiClient.get<Blob>(endpoint, { params, responseType: 'blob', });
  const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fallbackName}_${dayjs().format('YYYYMMDD_HHmm')}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
function normalizeId(value: number | string | null | undefined): number | null { if (value == null || value === '') return null; const id = Number(value); return Number.isSafeInteger(id) && id > 0 ? id : null; }
function normalizeVoucher({ coffee, category, ...voucher }: VoucherResponseDto): Voucher { return { ...voucher, coffeeId: normalizeId(voucher.coffeeId ?? coffee), categoryId: normalizeId(voucher.categoryId ?? category) }; }
function normalizeVoucherBundle(raw: VoucherBundleResponseDto): VoucherBundle {
  const unwrapped = raw.data && typeof raw.data === 'object' && 'code' in raw.data ? { ...raw, ...raw.data } : raw;
  const { voucherBundleItem, voucherBundleItems, items, bundleItems, voucherBundleItemResponses, bundleItemList, data: _data, ...bundle } = unwrapped;
  const rawItems = voucherBundleItem ?? voucherBundleItems ?? items ?? bundleItems ?? voucherBundleItemResponses ?? bundleItemList ?? [];
  const normalizedItems = rawItems.map(item => ({ ...item, voucherId: normalizeId(item.voucherId ?? item.voucher_id) ?? Number(item.voucherId ?? item.voucher_id ?? 0), quantityPerBundle: item.quantityPerBundle ?? item.quantity_per_bundle ?? 0, bundleItemValue: item.bundleItemValue ?? item.bundle_item_value ?? 0, }));
  return { ...bundle, quantity: bundle.quantity ?? 0, bundleValue: bundle.bundleValue ?? 0, customerGroupId: normalizeId(bundle.customerGroupId), voucherBundleItem: normalizedItems, voucherBundleItems: normalizedItems };
}
function validatePositiveInt(value: number, message: string): void { if (!Number.isSafeInteger(value) || value <= 0) { throw new Error(message); } }
async function fetchVoucherDetailsPage({ voucherId, page = 0, size = 20, sort = 'issuedAt,desc' }: VoucherDetailsQueryParams = {}): Promise<VoucherDetailPage> {
  if (voucherId !== undefined) { validatePositiveInt(voucherId, 'ID voucher không hợp lệ'); }
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size <= 0) { throw new Error('Thông tin phân trang voucher không hợp lệ'); }
  const { data } = await apiClient.get<RawVoucherDetailPage>(VOUCHER_DETAILS_ENDPOINT, { params: { ...(voucherId !== undefined ? { voucherId } : {}), page, size, sort } });
  const resolvedSize = data.page?.size ?? data.size ?? size;
  const resolvedNumber = data.page?.number ?? data.number ?? page;
  const resolvedTotalElements = data.page?.totalElements ?? data.totalElements ?? 0;
  const resolvedTotalPages = data.page?.totalPages ?? data.totalPages ?? (resolvedSize > 0 ? Math.ceil(resolvedTotalElements / resolvedSize) : 0);
  return { content: data.content ?? [], size: resolvedSize, number: resolvedNumber, totalElements: resolvedTotalElements, totalPages: resolvedTotalPages, first: data.first ?? resolvedNumber === 0, last: data.last ?? (resolvedTotalPages === 0 || resolvedNumber >= resolvedTotalPages - 1), };
}
function extractFileNameFromDisposition(contentDisposition?: string, fallback?: string): string { const utf8Match = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i); const plainMatch = contentDisposition?.match(/filename="?([^";]+)"?/i); const rawFileName = utf8Match?.[1] ? decodeURIComponent(utf8Match[1]) : plainMatch?.[1]; return (rawFileName || fallback || `export-${new Date().toISOString().slice(0, 10)}`).trim(); }
function triggerBlobDownload(data: BlobPart, mimeType: string, extension: string, contentDisposition?: string, fallbackBaseName?: string): void {
  const rawName = extractFileNameFromDisposition(contentDisposition, `${fallbackBaseName ?? 'bao-cao'}.${extension}`);
  const fileName = rawName.toLowerCase().endsWith(`.${extension}`) ? rawName : `${rawName}.${extension}`;
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
function triggerExcelDownload(data: BlobPart, contentDisposition?: string): void { triggerBlobDownload(data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx', contentDisposition, `danh-sach-chi-tiet-voucher-${new Date().toISOString().slice(0, 10)}`); }
async function downloadVoucherAnalyticsReport(format: VoucherExportFormat, params: VoucherAnalyticsExportParams): Promise<void> {
  const path = format === 'excel' ? 'export/excel' : 'export/word';
  const extension = format === 'excel' ? 'xlsx' : 'docx';
  const mimeType = format === 'excel' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const response = await apiClient.get<Blob>(`${VOUCHER_ANALYTICS_ENDPOINT}/${path}`, { params, responseType: 'blob' });
  triggerBlobDownload(response.data, mimeType, extension, response.headers?.['content-disposition'] as string | undefined, `thong-ke-voucher-${params.from}-den-${params.to}`);
}

export const promotionsApi = {
  // Admin / Quản lý
  listMinigames: async (): Promise<MiniGameResponse[]> => { const { data } = await apiClient.get<MiniGameResponse[]>(QUEST_MINI_GAMES_ENDPOINT); return data; },
  createMinigame: async (payload: MiniGameRequest): Promise<MiniGameResponse> => { const { data } = await apiClient.post<MiniGameResponse>(QUEST_MINI_GAMES_ENDPOINT, payload); return data; },
  updateMinigame: async (id: number, payload: MiniGameRequest): Promise<MiniGameResponse> => { const { data } = await apiClient.put<MiniGameResponse>(`${QUEST_MINI_GAMES_ENDPOINT}/${id}`, payload); return data; },
  deleteDraftMinigame: async (id: number): Promise<void> => { await apiClient.delete(`${QUEST_MINI_GAMES_ENDPOINT}/${id}`); },
  activateMinigame: async (id: number): Promise<void> => { await apiClient.post(`${QUEST_MINI_GAMES_ENDPOINT}/${id}/activate`); },
  pauseMinigame: async (id: number): Promise<void> => { await apiClient.post(`${QUEST_MINI_GAMES_ENDPOINT}/${id}/pause`); },
  endMinigame: async (id: number): Promise<void> => { await apiClient.post(`${QUEST_MINI_GAMES_ENDPOINT}/${id}/end`); },
  // Khách hàng
  availableMinigames: async (): Promise<MiniGameResponse[]> => { const { data } = await apiClient.get<MiniGameResponse[]>(`${QUEST_MINI_GAMES_ENDPOINT}/available`); return data; },
  listMinigameItems: async (minigameId: number): Promise<MiniGameItemResponse[]> => { const { data } = await apiClient.get<MiniGameItemResponse[]>(`${QUEST_MINI_GAMES_ENDPOINT}/${minigameId}/items`); return data; },
  playMinigame: async (minigameId: number): Promise<MiniGamePlayResponse> => { const { data } = await apiClient.post<MiniGamePlayResponse>(`${QUEST_MINI_GAMES_ENDPOINT}/${minigameId}/play`); return data; },
  // CAMPAIGN
  campaigns: () => apiClient.get<Campaign[]>(CAMPAIGN_ENDPOINT).then(r => r.data),
  activeCampaigns: () => apiClient.get<ActiveCampaign[]>(`${CAMPAIGN_ENDPOINT}/active`).then(r => r.data),
  createCampaign: (payload: CampaignRequest) => apiClient.post<Campaign>(CAMPAIGN_ENDPOINT, payload).then(r => r.data),
  updateCampaign: (id: number, payload: CampaignRequest) => apiClient.put<Campaign>(`${CAMPAIGN_ENDPOINT}/${id}`, payload).then(r => r.data),
  deleteCampaign: (id: number) => apiClient.delete<void>(`${CAMPAIGN_ENDPOINT}/${id}`).then(r => r.data),
  activateCampaign: (id: number): Promise<CampaignResponse> => apiClient.patch<CampaignResponse>(`${CAMPAIGN_ENDPOINT}/${id}/activate`).then(r => r.data),
  pauseCampaign: async (id: number): Promise<CampaignResponse> => { const res = await apiClient.patch<CampaignResponse>(`${CAMPAIGN_ENDPOINT}/${id}/pause`); return res.data; },
  endCampaign: async (id: number): Promise<CampaignResponse> => { const res = await apiClient.patch<CampaignResponse>(`${CAMPAIGN_ENDPOINT}/${id}/end`); return res.data; },
  setAutoActivationCampaign: async (id: number, enabled: boolean): Promise<CampaignResponse> => { const res = await apiClient.patch<CampaignResponse>(`${CAMPAIGN_ENDPOINT}/${id}/auto-activation`, null, { params: { enabled } }); return res.data; },
  exportCampaignsExcel: (params?: { fromDate?: string; toDate?: string; status?: PromotionStatus }) => apiClient.get<Blob>('/campaigns/export/excel', { params, responseType: 'blob' }).then(r => r.data),
  overviewCampaign: (params?: CampaignAnalyticsParams) => apiClient.get<CampaignAnalyticsOverview>(`${CAMPAIGN_ANALYTICS_ENDPOINT}`, { params }).then(r => r.data),
  exportExcelCampaign: (params?: CampaignAnalyticsParams) => apiClient.get<Blob>(`${CAMPAIGN_ANALYTICS_ENDPOINT}/export/excel`, { params, responseType: 'blob' }).then(r => r.data),
  // --- Promotions ---
  list: () => apiClient.get<Promotion[]>(PROMOTIONS_ENDPOINT).then(r => r.data),
  getById: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.get<Promotion>(`${PROMOTIONS_ENDPOINT}/${id}`).then(r => r.data); },
  save: ({ id, ...payload }: PromotionSavePayload) => { if (id !== undefined) validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); const request = id ? apiClient.put<Promotion>(`${PROMOTIONS_ENDPOINT}/${id}`, payload) : apiClient.post<Promotion>(PROMOTIONS_ENDPOINT, payload); return request.then(r => r.data); },
  active: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.post(`${PROMOTIONS_ENDPOINT}/${id}/active`).then(r => r.data); },
  pause: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.post(`${PROMOTIONS_ENDPOINT}/${id}/pause`).then(r => r.data); },
  end: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.post(`${PROMOTIONS_ENDPOINT}/${id}/end`).then(r => r.data); },
  clone: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.post<Promotion>(`${PROMOTIONS_ENDPOINT}/${id}/clone`).then(r => r.data); },
  remove: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.delete(`${PROMOTIONS_ENDPOINT}/${id}/remove`).then(r => r.data); },
  delete: (id: number) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient.delete(`${PROMOTIONS_ENDPOINT}/${id}`).then(r => r.data); },
  setPromotionAutoActivation: async (id: number, enabled: boolean): Promise<Promotion> => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); const res = await apiClient.patch<Promotion>(`${PROMOTIONS_ENDPOINT}/${id}/auto-activation`, null, { params: { enabled }, }); return res.data; },
  setAutoActivationPromotion: (id: number, enabled: boolean) => { validatePositiveInt(id, 'ID đợt giảm giá không hợp lệ'); return apiClient .patch<Promotion>(`${PROMOTIONS_ENDPOINT}/${id}/auto-activation`, null, { params: { enabled }, }) .then(r => r.data); },
  exportPromotions: (params: PromotionExportParams = {}): Promise<void> => downloadXlsx(`${PROMOTIONS_ENDPOINT}/export`, { ...params }, 'promotions'),
    analyticsOverview: (
    params: {
      from?: string;
      to?: string;
      promotionId?: number;
    } = {},
  ): Promise<PromotionAnalyticsOverview> => apiClient.get<PromotionAnalyticsOverview>(`${PROMOTION_ANALYTICS_ENDPOINT}`, { params }).then(r => r.data),
  voucherAnalytics: (params: VoucherAnalyticsParams) =>
    apiClient.get<VoucherAnalyticsResponse>(VOUCHER_ANALYTICS_ENDPOINT, { params }).then(r => {
      const data = r.data;
      const summary = data.summary;
      const netWithVoucher = summary.netRevenueWithVoucher ?? 0;
      const grossWithoutVoucher = summary.grossRevenueWithoutVoucher ?? 0;
      const bundleRevenue = summary.bundleRevenue ?? 0;

      return {
        ...data,
        summary: {
          ...summary,
          bundleSoldCount: summary.bundleSoldCount ?? 0,
          bundleRevenue,
          totalRevenue: summary.totalRevenue ?? netWithVoucher + bundleRevenue,
        },
        timeSeries: (data.timeSeries ?? []).map(pt => {
          const net = pt.netRevenue ?? 0;
          const bundle = pt.bundleRevenue ?? 0;
          return {
            ...pt,
            bundleRevenue: bundle,
            totalRevenue: pt.totalRevenue ?? net + bundle,
          };
        }),
      };
    }),
  compareVouchersByDay: (params: VoucherCompareParams) => {
    const cleanIds = Array.from(new Set(params.voucherIds.filter(id => Number.isSafeInteger(id) && id > 0)));
    if (cleanIds.length === 0) {
      return Promise.reject(new Error('Vui lòng chọn ít nhất 1 voucher hợp lệ để so sánh'));
    }
    return apiClient
      .get<VoucherCompareResponse>(`${VOUCHER_ANALYTICS_ENDPOINT}/compare`, {
        params: { voucherIds: cleanIds.join(','), ...(params.fromDate ? { fromDate: params.fromDate } : {}), ...(params.toDate ? { toDate: params.toDate } : {}) },
      })
      .then(r => r.data);
  },
  exportVoucherAnalytics: (format: VoucherExportFormat, params: VoucherAnalyticsExportParams): Promise<void> => downloadVoucherAnalyticsReport(format, params),
  vouchers: () => apiClient.get<VoucherResponseDto[]>(VOUCHERS_ENDPOINT).then(r => r.data.map(normalizeVoucher)),
  saveVoucher: ({ id, ...payload }: VoucherSavePayload) => {
    if (id !== undefined) validatePositiveInt(id, 'ID voucher không hợp lệ');
    const request = id ? apiClient.put<VoucherResponseDto>(`${VOUCHERS_ENDPOINT}/${id}`, payload) : apiClient.post<VoucherResponseDto>(VOUCHERS_ENDPOINT, payload);
    return request.then(r => normalizeVoucher(r.data));
  },
  removeVoucher: (id: number) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.delete(`${VOUCHERS_ENDPOINT}/${id}`).then(r => r.data);
  },
  cloneVoucher: (id: number) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.post<VoucherResponseDto>(`${VOUCHERS_ENDPOINT}/${id}/clone`).then(r => normalizeVoucher(r.data));
  },
  activeVoucher: (id: number) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.post(`${VOUCHERS_ENDPOINT}/${id}/active`).then(r => r.data);
  },
  pauseVoucher: (id: number) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.post(`${VOUCHERS_ENDPOINT}/${id}/pause`).then(r => r.data);
  },
  endVoucher: (id: number) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.post(`${VOUCHERS_ENDPOINT}/${id}/end`).then(r => r.data);
  },
  setAutoActivation: (id: number, enabled: boolean) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.put<VoucherResponseDto>(`${VOUCHERS_ENDPOINT}/${id}/auto-activation`, null, { params: { enabled } }).then(r => normalizeVoucher(r.data));
  },
  setAutoIssue: (id: number, enabled: boolean, intervalHours?: number) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.put<VoucherResponseDto>(`${VOUCHERS_ENDPOINT}/${id}/auto-issue`, null, { params: { enabled, intervalHours } }).then(r => normalizeVoucher(r.data));
  },
  issueVoucher: (id: number, request: VoucherIssueRequest) => {
    validatePositiveInt(id, 'ID voucher không hợp lệ');
    return apiClient.post<VoucherDetail[]>(`${VOUCHERS_ENDPOINT}/${id}/issue`, request).then(r => r.data);
  },
  voucherDetailsPage: (params: VoucherDetailsQueryParams = {}) => fetchVoucherDetailsPage(params),
  voucherDetails: async (voucherId?: number, size = 100): Promise<VoucherDetail[]> => {
    const items: VoucherDetail[] = [];
    let currentPage = 0;
    let totalPages = 1;
    do {
      const result = await fetchVoucherDetailsPage({ voucherId, page: currentPage, size, sort: 'issuedAt,desc' });
      items.push(...(result.content ?? []));
      totalPages = result.totalPages ?? 0;
      currentPage += 1;
    } while (currentPage < totalPages);
    return items;
  },
  revokeVoucher: (id: number) => {
    validatePositiveInt(id, 'ID voucher detail không hợp lệ');
    return apiClient.post(`${VOUCHER_DETAILS_ENDPOINT}/${id}/revoke`).then(r => r.data);
  },
  voucherBundles: () => apiClient.get<VoucherBundleResponseDto[]>(VOUCHER_BUNDLES_ENDPOINT).then(r => r.data.map(normalizeVoucherBundle)),
  availableVoucherBundles: () => apiClient.get<VoucherBundleResponseDto[]>(`${VOUCHER_BUNDLES_ENDPOINT}/available`).then(r => r.data.map(normalizeVoucherBundle)),
  registerVoucherBundle: (id: number, customerId?: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.post<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}/register`, customerId === undefined ? undefined : { customerId }).then(r => normalizeVoucherBundle(r.data));
  },
  voucherBundleDetail: (id: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.get<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}`).then(r => normalizeVoucherBundle(r.data));
  },
  saveVoucherBundle: ({ id, ...payload }: VoucherBundleSavePayload) => {
    if (id !== undefined) validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    const cleanPayload: Omit<VoucherBundleSavePayload, 'id'> = {
      ...(payload.code !== undefined ? { code: payload.code.trim() } : {}),
      name: payload.name.trim(),
      price: payload.price,
      validDays: payload.validDays,
      maxQuantity: payload.maxQuantity,
      customerGroupStatus: payload.customerGroupStatus,
      customerGroupId: payload.customerGroupId ?? null,
      items: payload.items.map(item => ({ ...(item.id !== undefined ? { id: item.id } : {}), voucherId: item.voucherId, quantityPerBundle: item.quantityPerBundle })),
    };
    const request = id ? apiClient.put<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}`, cleanPayload) : apiClient.post<VoucherBundleResponseDto>(VOUCHER_BUNDLES_ENDPOINT, cleanPayload);
    return request.then(r => normalizeVoucherBundle(r.data));
  },
  removeVoucherBundle: (id: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.delete(`${VOUCHER_BUNDLES_ENDPOINT}/${id}`).then(r => r.data);
  },
  activateVoucherBundle: (id: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.patch<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}/activate`).then(r => normalizeVoucherBundle(r.data));
  },
  pauseVoucherBundle: (id: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.patch<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}/pause`).then(r => normalizeVoucherBundle(r.data));
  },
  endVoucherBundle: (id: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.patch<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}/end`).then(r => normalizeVoucherBundle(r.data));
  },
  cloneVoucherBundle: (id: number) => {
    validatePositiveInt(id, 'ID gói voucher không hợp lệ');
    return apiClient.post<VoucherBundleResponseDto>(`${VOUCHER_BUNDLES_ENDPOINT}/${id}/clone`).then(r => normalizeVoucherBundle(r.data));
  },

  exportVouchers: (params?: ExportVouchersParams) => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          query.set(key, String(value));
        }
      });
    }
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return download(`${VOUCHERS_ENDPOINT}/export.xlsx${suffix}`);
  },
  exportVoucherDetails: async (params: ExportVoucherDetailsParams): Promise<void> => {
    const response = await apiClient.get<Blob>(`${VOUCHER_DETAILS_ENDPOINT}/export.xlsx`, { params, responseType: 'blob' });
    triggerExcelDownload(response.data, response.headers?.['content-disposition'] as string | undefined);
  },
  // --- Khách hàng ---
  availableVoucherTemplates: () => apiClient.get<VoucherTemplates[]>(`${VOUCHER_TEMPLATES_ENDPOINT}/available`).then(res => res.data),

  redeemVoucherTemplate: (templateId: number) => {
    validatePositiveInt(templateId, 'ID nhiệm vụ voucher không hợp lệ');
    return apiClient.post<VoucherDetail>(`${VOUCHER_TEMPLATES_ENDPOINT}/${templateId}/redeem`).then(res => res.data);
  },

  // --- Quản trị ---
  listVoucherTemplates: () => apiClient.get<VoucherTemplates[]>(VOUCHER_TEMPLATES_ENDPOINT).then(res => res.data),

  createVoucherTemplate: (payload: VoucherTemplatePayload) => apiClient.post<VoucherTemplates>(VOUCHER_TEMPLATES_ENDPOINT, payload).then(res => res.data),

  updateVoucherTemplate: (templateId: number, payload: VoucherTemplatePayload) => {
    validatePositiveInt(templateId, 'ID nhiệm vụ voucher không hợp lệ');
    return apiClient.put<VoucherTemplates>(`${VOUCHER_TEMPLATES_ENDPOINT}/${templateId}`, payload).then(res => res.data);
  },

  activateVoucherTemplate: (templateId: number) => {
    validatePositiveInt(templateId, 'ID nhiệm vụ voucher không hợp lệ');
    return apiClient.post<void>(`${VOUCHER_TEMPLATES_ENDPOINT}/${templateId}/activate`).then(res => res.data);
  },

  endVoucherTemplate: (templateId: number) => {
    validatePositiveInt(templateId, 'ID nhiệm vụ voucher không hợp lệ');
    return apiClient.post<void>(`${VOUCHER_TEMPLATES_ENDPOINT}/${templateId}/end`).then(res => res.data);
  },

  cloneVoucherTemplate: (templateId: number) => {
    validatePositiveInt(templateId, 'ID nhiệm vụ voucher không hợp lệ');
    return apiClient.post<VoucherTemplates>(`${VOUCHER_TEMPLATES_ENDPOINT}/${templateId}/clone`).then(res => res.data);
  },

  deleteVoucherTemplate: (templateId: number) => {
    validatePositiveInt(templateId, 'ID nhiệm vụ voucher không hợp lệ');
    return apiClient.delete<void>(`${VOUCHER_TEMPLATES_ENDPOINT}/${templateId}`).then(res => res.data);
  },
};

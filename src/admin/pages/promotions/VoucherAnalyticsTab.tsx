import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, DatePicker, Drawer, message, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { Column, Line } from '@ant-design/charts';
import { EyeOutlined, FileExcelOutlined, FileWordOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { promotionsApi, type PromotionType, type VoucherCampaignRow, type VoucherExportFormat, type VoucherScope, type VoucherTimeSeriesPoint } from '@/api/promotions';
import { crmApi } from '@/api/crm';
import { money } from '@/lib/format';
import { ServiceGate } from '../../components/ServiceGate';
import { PROMOTION_STATUS } from './Promotion';

const MAX_COMPARE_DAYS = 31;
const MIN_EXPORT_DAYS = 30;
const MAX_EXPORT_DAYS = 90;
const MAX_COMPARE_VOUCHERS = 6;
const REVENUE_AXIS_MAX = 100_000_000;
const QUANTITY_AXIS_MAX = 10_000;
const CONVERSION_TICKS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const VOUCHER_SCOPE_OPTIONS: Array<{ value: VoucherScope; label: string }> = [ { value: 'ALL', label: 'Toàn đơn' }, { value: 'COFFEE', label: 'Cà phê' }, { value: 'PAYMENT', label: 'Thanh toán' }, { value: 'FREE_SHIP', label: 'Miễn phí ship' }, ];
const VOUCHER_TYPE_OPTIONS: Array<{ value: Extract<PromotionType, 'PERCENTAGE' | 'FIXED_AMOUNT'>; label: string }> = [ { value: 'PERCENTAGE', label: 'Phần trăm (%)' }, { value: 'FIXED_AMOUNT', label: 'Số tiền cố định' }, ];

type CompareMetric = 'netRevenue' | 'discountCost' | 'conversionRatePct' | 'issuedCount' | 'redeemedCount';
type CompareChartMode = 'both' | 'column' | 'line';
type NormalizedDailyPoint = { date: string; dayLabel: string; issuedCount: number; redeemedCount: number; conversionRatePct: number; discountCost: number; netRevenue: number; };
type TimeSeriesChartRow = { date: string; rangeLabel: string; metric: string; value: number; };
type CompareLineChartRow = { date: string; dayLabel: string; voucherLabel: string; value: number; };
const COMPARE_METRIC_OPTIONS: Array<{ value: CompareMetric; label: string }> = [ { value: 'netRevenue', label: 'Doanh thu thuần' }, { value: 'discountCost', label: 'Chi phí giảm' }, { value: 'conversionRatePct', label: 'Tỷ lệ sử dụng (%)' }, { value: 'issuedCount', label: 'Số lượng phát' }, { value: 'redeemedCount', label: 'Số lượng dùng' }, ];
function formatLiftTag(val?: number | null) { const n = Number(val ?? 0); const color = n > 0 ? 'green' : n < 0 ? 'red' : 'default'; const prefix = n > 0 ? '+' : ''; return <Tag color={color}>{`${prefix}${n.toFixed(1)}%`}</Tag>; }
function getPointMetricValue(pt: Partial<VoucherTimeSeriesPoint>, metric: CompareMetric): number { switch (metric) { case 'discountCost': return Number(pt.discountCost ?? 0); case 'conversionRatePct': return Number(pt.conversionRatePct ?? 0); case 'issuedCount': return Number(pt.issuedCount ?? 0); case 'redeemedCount': return Number(pt.redeemedCount ?? 0); case 'netRevenue': default: return Number(pt.netRevenue ?? 0); } }
function getYAxisConfig(kind: 'revenue' | CompareMetric, maxValue = 0) {
  if (kind === 'conversionRatePct') { return { scale: { y: { domain: [0, 100] } }, axis: { y: { tickMethod: () => CONVERSION_TICKS, labelFormatter: (v: number) => `${Math.round(Number(v ?? 0))}%`, }, }, }; }
  if (kind === 'revenue' || kind === 'netRevenue' || kind === 'discountCost') { if (maxValue <= 0) { return { scale: { y: { domain: [0, 1_000_000] } }, axis: { y: { tickCount: 5, labelFormatter: (v: number) => money(Math.round(Number(v ?? 0))) } }, }; } const useFixedScale = maxValue >= REVENUE_AXIS_MAX; return { scale: useFixedScale ? { y: { domain: [0, REVENUE_AXIS_MAX] } } : { y: { domainMin: 0, nice: true } }, axis: { y: { tickCount: useFixedScale ? 11 : 6, labelFormatter: (v: number) => money(Math.round(Number(v ?? 0))) } }, }; }
  if (kind === 'issuedCount' || kind === 'redeemedCount') { if (maxValue <= 0) { return { scale: { y: { domain: [0, 10] } }, axis: { y: { tickCount: 6, labelFormatter: (v: number) => String(Math.round(Number(v ?? 0))) } }, }; } const useFixedScale = maxValue >= QUANTITY_AXIS_MAX; return { scale: useFixedScale ? { y: { domain: [0, QUANTITY_AXIS_MAX] } } : { y: { domainMin: 0, nice: true } }, axis: { y: { tickCount: useFixedScale ? 11 : 6, labelFormatter: (v: number) => String(Math.round(Number(v ?? 0))) } }, }; }
  return { scale: { y: { nice: true } }, axis: { y: { labelFormatter: (v: number) => String(Math.round(Number(v ?? 0))) } }, };
}
function buildDateAxis(fromDate: Dayjs, totalDays: number): string[] { return Array.from({ length: totalDays }, (_, i) => fromDate.add(i, 'day').format('YYYY-MM-DD')); }
function bucketDailyPoints(points: NormalizedDailyPoint[], bucketSize: number): NormalizedDailyPoint[] {
  if (points.length === 0) return [];
  if (bucketSize <= 1) return points.slice(0, MAX_COMPARE_DAYS);
  const buckets: NormalizedDailyPoint[] = [];
  for (let i = 0; i < points.length && buckets.length < MAX_COMPARE_DAYS; i += bucketSize) { const representative = points[i]; if (!representative) continue; buckets.push({ ...representative, date: representative.date, dayLabel: representative.date }); }
  return buckets;
}
function buildTimeSeriesChartData( points: VoucherTimeSeriesPoint[], bucketSize: number, includeBundle = false, ): TimeSeriesChartRow[] {
  if (points.length === 0) return [];
  const rows: TimeSeriesChartRow[] = [];
  const seriesPerBucket = includeBundle ? 3 : 2;
  const limit = bucketSize <= 1 ? points.length : Math.min(points.length, MAX_COMPARE_DAYS * bucketSize);
  for (let i = 0; i < limit && rows.length / seriesPerBucket < MAX_COMPARE_DAYS; i += bucketSize) {
    const chunk = points.slice(i, i + bucketSize);
    if (chunk.length === 0) continue;
    const firstDate = chunk[0]?.date ?? '';
    const lastDate = chunk[chunk.length - 1]?.date ?? firstDate;
    const rangeLabel = bucketSize <= 1 || firstDate === lastDate ? firstDate : `${firstDate} → ${lastDate} (đại diện ${firstDate})`;
    const netRevenue = chunk.reduce((sum, pt) => sum + Number(pt.netRevenue ?? 0), 0);
    const discountCost = chunk.reduce((sum, pt) => sum + Number(pt.discountCost ?? 0), 0);
    rows.push( { date: firstDate, rangeLabel, metric: 'Doanh thu thuần Voucher', value: netRevenue }, { date: firstDate, rangeLabel, metric: 'Chi phí giảm', value: discountCost }, );
    if (includeBundle) { const bundleRevenue = chunk.reduce((sum, pt) => sum + Number(pt.bundleRevenue ?? 0), 0); rows.push({ date: firstDate, rangeLabel, metric: 'Doanh thu gói voucher', value: bundleRevenue }); }
  }
  return rows;
}

export function VoucherAnalyticsTab() {
  const analyticsRootRef = useRef<HTMLDivElement | null>(null);
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(29, 'day'), dayjs()]);
  const [voucherScope, setVoucherScope] = useState<VoucherScope>();
  const [discountType, setDiscountType] = useState<Extract<PromotionType, 'PERCENTAGE' | 'FIXED_AMOUNT'>>();
  const [customerGroupId, setCustomerGroupId] = useState<number>();
  const [selectedCampaign, setSelectedCampaign] = useState<VoucherCampaignRow | null>(null);
  const [compareVoucherIds, setCompareVoucherIds] = useState<number[]>([]);
  const [compareMetric, setCompareMetric] = useState<CompareMetric>('netRevenue');
  const [compareMode, setCompareMode] = useState<CompareChartMode>('both');
  const [exportingFormat, setExportingFormat] = useState<VoucherExportFormat | null>(null);
  const from = range[0].format('YYYY-MM-DD');
  const to = range[1].format('YYYY-MM-DD');
  const rangeDays = Math.max(1, range[1].diff(range[0], 'day') + 1);
  const bucketSize = rangeDays <= MAX_COMPARE_DAYS ? 1 : Math.ceil(rangeDays / MAX_COMPARE_DAYS);
  const axisDates = useMemo(() => buildDateAxis(range[0], rangeDays), [range, rangeDays]);
  const voucherQuery = useQuery({ queryKey: ['voucher-analytics', from, to, voucherScope, discountType, customerGroupId], queryFn: () => promotionsApi.voucherAnalytics({ from, to, voucherScope, discountType, customerGroupId }), retry: false, });
  const groupsQuery = useQuery({ queryKey: ['crm-groups'], queryFn: crmApi.groups, retry: false });
  const compareQuery = useQuery({ queryKey: ['voucher-analytics-compare', compareVoucherIds, from, to], queryFn: () => promotionsApi.compareVouchersByDay({ voucherIds: compareVoucherIds, fromDate: from, toDate: to }), enabled: compareVoucherIds.length > 0 && rangeDays <= MAX_COMPARE_DAYS, retry: false, });

  useEffect(() => {
    const el = analyticsRootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const observer = new ResizeObserver(() => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); }); });
    observer.observe(el);
    return () => { cancelAnimationFrame(rafId); observer.disconnect(); };
  }, []);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); });
    return () => cancelAnimationFrame(rafId);
  }, [from, to, voucherScope, discountType, customerGroupId, compareMode, compareVoucherIds.length, voucherQuery.isSuccess]);

  const summary = voucherQuery.data?.summary;
  const campaigns = voucherQuery.data?.campaigns ?? [];
const revenueChartData = useMemo( () => buildTimeSeriesChartData(voucherQuery.data?.timeSeries ?? [], bucketSize, true), [voucherQuery.data?.timeSeries, bucketSize], );

  const selectedSeries = useMemo<VoucherTimeSeriesPoint[]>(() => {
    if (!selectedCampaign) return [];
    if (selectedCampaign.dailySeries && selectedCampaign.dailySeries.length > 0) { return selectedCampaign.dailySeries; }
    return (voucherQuery.data?.timeSeries ?? []).map(pt => ({ ...pt, issuedCount: 0, redeemedCount: 0, conversionRatePct: 0, discountCost: 0, netRevenue: 0, bundleRevenue: 0, totalRevenue: 0, }));
  }, [selectedCampaign, voucherQuery.data?.timeSeries]);

  const selectedChartData = useMemo( () => buildTimeSeriesChartData(selectedSeries, bucketSize, false), [selectedSeries, bucketSize], );

  const normalizedCompareVouchers = useMemo(() => {
    const apiVouchers = compareQuery.data?.vouchers ?? [];
    const useApiData = rangeDays <= MAX_COMPARE_DAYS && apiVouchers.length > 0;
    const useCampaignFallback = rangeDays > MAX_COMPARE_DAYS || compareQuery.isError;
    const mapPointsToAxis = ( rawPoints: Array<{ date?: string; dayLabel?: string; issuedCount?: number; redeemedCount?: number; conversionRatePct?: number; discountCost?: number; netRevenue?: number; }>, ): NormalizedDailyPoint[] => {
      const byDate = new Map<string, NormalizedDailyPoint>();
      rawPoints.forEach((pt, idx) => {
        const resolvedDate = pt.date && dayjs(pt.date).isValid() ? dayjs(pt.date).format('YYYY-MM-DD') : (axisDates[idx] ?? range[0].add(idx, 'day').format('YYYY-MM-DD'));
        const issuedCount = Number(pt.issuedCount ?? 0);
        const redeemedCount = Number(pt.redeemedCount ?? 0);
        const discountCost = Number(pt.discountCost ?? 0);
        const netRevenue = Number(pt.netRevenue ?? 0);
        const conversionRatePct = Number(pt.conversionRatePct ?? 0);
        const current = byDate.get(resolvedDate);
        if (current) { current.issuedCount += issuedCount; current.redeemedCount += redeemedCount; current.discountCost += discountCost; current.netRevenue += netRevenue; current.conversionRatePct = current.issuedCount > 0 ? (current.redeemedCount * 100) / current.issuedCount : conversionRatePct; } else { byDate.set(resolvedDate, { date: resolvedDate, dayLabel: resolvedDate, issuedCount, redeemedCount, conversionRatePct, discountCost, netRevenue }); }
      });
      return axisDates.map(d => byDate.get(d) ?? { date: d, dayLabel: d, issuedCount: 0, redeemedCount: 0, conversionRatePct: 0, discountCost: 0, netRevenue: 0 });
    };

    const rawVouchers = useApiData ? apiVouchers.map(v => ({ voucherId: v.voucherId, label: v.code, fullName: `${v.code} - ${v.name}`, totalNetRevenue: Number(v.totalNetRevenue ?? 0), totalDiscountCost: Number(v.totalDiscountCost ?? 0), avgConversionRatePct: Number(v.avgConversionRatePct ?? 0), dailyPoints: mapPointsToAxis(v.dailyPoints ?? []), })) : useCampaignFallback ? campaigns
            .filter(c => compareVoucherIds.includes(c.voucherId)) .map(c => {
              const series = c.dailySeries ?? [];
              const totalIssued = series.reduce((s, p) => s + Number(p.issuedCount ?? 0), 0);
              const totalRedeemed = series.reduce((s, p) => s + Number(p.redeemedCount ?? 0), 0);
              return { voucherId: c.voucherId, label: c.code, fullName: `${c.code} - ${c.name}`, totalNetRevenue: Number(c.netRevenue ?? 0), totalDiscountCost: Number(c.discountCost ?? 0), avgConversionRatePct: totalIssued > 0 ? (totalRedeemed * 100) / totalIssued : Number(c.conversionRatePct ?? 0), dailyPoints: mapPointsToAxis(series), };
            }) : [];
    return rawVouchers.map(v => ({ ...v, dailyPoints: bucketDailyPoints(v.dailyPoints, bucketSize) })); }, [compareQuery.data?.vouchers, compareQuery.isError, campaigns, compareVoucherIds, bucketSize, rangeDays, axisDates, range]);

  const compareColumnData = useMemo(
    () => normalizedCompareVouchers.map(v => {
      const totalIssued = v.dailyPoints.reduce((s, p) => s + p.issuedCount, 0);
      const totalRedeemed = v.dailyPoints.reduce((s, p) => s + p.redeemedCount, 0);
      let value = v.totalNetRevenue;
      if (compareMetric === 'discountCost') value = v.totalDiscountCost;
      else if (compareMetric === 'conversionRatePct') value = v.avgConversionRatePct;
      else if (compareMetric === 'issuedCount') value = totalIssued;
      else if (compareMetric === 'redeemedCount') value = totalRedeemed;
      return { voucherCode: v.label, voucherLabel: v.fullName, value: Number(value ?? 0) };
    }), [normalizedCompareVouchers, compareMetric],
  );
  const compareLineData = useMemo<CompareLineChartRow[]>( () => normalizedCompareVouchers.flatMap(v => v.dailyPoints.map(pt => ({ date: pt.date, dayLabel: pt.dayLabel, voucherLabel: v.fullName, value: getPointMetricValue(pt, compareMetric), }))), [normalizedCompareVouchers, compareMetric], );
  const activeMetricLabel = COMPARE_METRIC_OPTIONS.find(m => m.value === compareMetric)?.label ?? 'Giá trị';
  const maxRevenueValue = useMemo( () => Math.max(0, ...revenueChartData.map(r => Number(r.value ?? 0)), Number(summary?.totalRevenue ?? 0)), [revenueChartData, summary?.totalRevenue], );
  const maxCompareValue = useMemo( () => Math.max(0, ...compareColumnData.map(r => Number(r.value ?? 0)), ...compareLineData.map(r => Number(r.value ?? 0))), [compareColumnData, compareLineData], );
  const compareYAxisConfig = useMemo(() => getYAxisConfig(compareMetric, maxCompareValue), [compareMetric, maxCompareValue]);
  const revenueYAxisConfig = useMemo(() => getYAxisConfig('revenue', maxRevenueValue), [maxRevenueValue]);
  const formatMetricValue = (val: number) => {
    if (compareMetric === 'conversionRatePct') return `${Number(val ?? 0).toFixed(1)}%`;
    if (compareMetric === 'issuedCount' || compareMetric === 'redeemedCount') return String(Math.round(Number(val ?? 0)));
    return money(val);
  };

  const handleCompareIdsChange = (ids: number[]) => { setCompareVoucherIds(ids.slice(0, MAX_COMPARE_VOUCHERS)); };
  const handleExport = async (format: VoucherExportFormat) => {
    if (rangeDays < MIN_EXPORT_DAYS || rangeDays > MAX_EXPORT_DAYS) { message.warning(`Khoảng thời gian xuất báo cáo phải từ ${MIN_EXPORT_DAYS} đến ${MAX_EXPORT_DAYS} ngày (hiện tại: ${rangeDays} ngày).`); return; }
    try { setExportingFormat(format); await promotionsApi.exportVoucherAnalytics(format, { from, to, voucherScope, discountType, customerGroupId }); message.success(`Đã xuất báo cáo ${format === 'excel' ? 'Excel' : 'Word'} thành công.`); } catch (err) { message.error((err as Error)?.message || `Không thể xuất báo cáo ${format === 'excel' ? 'Excel' : 'Word'}`); } finally { setExportingFormat(null); }
  };
  const resetFilters = () => { setVoucherScope(undefined); setDiscountType(undefined); setCustomerGroupId(undefined); setRange([dayjs().subtract(29, 'day'), dayjs()]); };
  const chartSignature = `${compareMetric}-${compareVoucherIds.join(',')}-${from}-${to}-${bucketSize}`;
  return (
    <div ref={analyticsRootRef} className="voucher-analytics-tab" style={{ width: '100%', minWidth: 0 }}>
      {/* Toolbar lọc */}
      <Card size="small" className="voucher-analytics-toolbar" style={{ marginBottom: 16, width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <Space wrap>
            <Select allowClear placeholder="Phạm vi" popupClassName="promotion-dropdown" style={{ width: 150 }} value={voucherScope} onChange={setVoucherScope} options={VOUCHER_SCOPE_OPTIONS} />
            <Select allowClear placeholder="Loại giảm" popupClassName="promotion-dropdown" style={{ width: 170 }} value={discountType} onChange={setDiscountType} options={VOUCHER_TYPE_OPTIONS} />
            <Select allowClear showSearch optionFilterProp="label" placeholder="Nhóm khách hàng" popupClassName="promotion-dropdown" style={{ width: 205 }} value={customerGroupId} onChange={setCustomerGroupId} options={(groupsQuery.data ?? []).map(g => ({ value: g.id, label: g.name }))} />
            <DatePicker.RangePicker value={range} onChange={v => v && v[0] && v[1] && setRange([v[0], v[1]])} format="DD/MM/YYYY" allowClear={false} />
          </Space>
          <Space wrap>
            <Button icon={<FileExcelOutlined />} loading={exportingFormat === 'excel'} onClick={() => handleExport('excel')}> Xuất Excel </Button>
            <Button icon={<FileWordOutlined />} loading={exportingFormat === 'word'} onClick={() => handleExport('word')}> Xuất Word </Button>
            <Button icon={<ReloadOutlined />} onClick={resetFilters}> Đặt lại </Button>
          </Space>
        </div>
      </Card>

      <ServiceGate module="Khuyến mãi" loading={voucherQuery.isLoading} error={voucherQuery.error}>
        {summary && (
          <>
            {/* KPI Grid */}
            <Row gutter={[14, 14]} className="voucher-analytics-kpis" style={{ rowGap: 14, marginBottom: 16, width: '100%' }}>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Tổng doanh thu" value={money(summary.totalRevenue ?? (summary.netRevenueWithVoucher + (summary.bundleRevenue ?? 0)))} /></Card></Col>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Doanh thu thuần Voucher" value={money(summary.netRevenueWithVoucher)} /></Card></Col>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Doanh thu gói voucher" value={money(summary.bundleRevenue ?? 0)} /></Card></Col>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Chi phí giảm voucher" value={money(summary.discountCost)} /></Card></Col>

               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Đã phát / Đã dùng" value={`${summary.issuedCount} / ${summary.redeemedCount}`} /></Card></Col>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Tỷ lệ sử dụng" value={summary.conversionRatePct} precision={1} suffix="%" /></Card></Col>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Số gói đã bán" value={summary.bundleSoldCount ?? 0} /></Card></Col>
               <Col xs={12} sm={12} lg={6}><Card size="small" className="a-kpi-card"><Statistic title="Trần rủi ro ước tính" value={money(summary.estimatedMaxExposure)} /></Card></Col>

               <Col xs={24} sm={12} lg={8}><Card size="small" className="a-kpi-card"><Statistic title="AOV có voucher" value={money(summary.avgOrderValueWithVoucher)} /></Card></Col>
               <Col xs={24} sm={12} lg={8}><Card size="small" className="a-kpi-card"><Statistic title="AOV không voucher" value={money(summary.avgOrderValueWithoutVoucher)} /></Card></Col>
               <Col xs={24} sm={24} lg={8}><Card size="small" className="a-kpi-card"><Statistic title="Chênh lệch AOV (Lift)" valueRender={() => formatLiftTag(summary.aovLiftPct)} /></Card></Col>
            </Row>

            {/* Tổng diễn biến */}
            <Card size="small" className="voucher-analytics-section voucher-revenue-card" title={bucketSize > 1 ? `Tổng diễn biến Doanh thu & Gói Voucher (${from} → ${to} · đại diện 1 ngày / ${bucketSize} ngày)` : `Tổng diễn biến Doanh thu & Gói Voucher (${from} → ${to})`} style={{ marginTop: 16, width: '100%' }} >
              <div className="voucher-revenue-chart" style={{ width: '100%', minWidth: 0 }}>
                <Line key={`rev-${from}-${to}-${bucketSize}`} autoFit height={380} data={revenueChartData} xField="date" yField="value" colorField="metric" scale={revenueYAxisConfig.scale} axis={revenueYAxisConfig.axis} tooltip={{ title: (datum: TimeSeriesChartRow) => datum.rangeLabel || datum.date, items: [{ field: 'value', valueFormatter: (v: number) => money(Number(v ?? 0)) }], }} />
              </div>
            </Card>

            {/* So sánh voucher */}
            <Card size="small" className="voucher-analytics-section voucher-compare-card" title="So sánh voucher" style={{ marginTop: 16, width: '100%' }} extra={
                <Space wrap>
                  <Select mode="multiple" allowClear maxTagCount="responsive" placeholder={`Chọn tối đa ${MAX_COMPARE_VOUCHERS} voucher`} popupClassName="promotion-dropdown" style={{ width: 240 }} value={compareVoucherIds} onChange={handleCompareIdsChange} options={campaigns.map(c => ({ value: c.voucherId, label: `${c.code} - ${c.name}` }))} />
                  <Select<CompareMetric> style={{ width: 175 }} value={compareMetric} onChange={setCompareMetric} options={COMPARE_METRIC_OPTIONS} />
                  <Select<CompareChartMode> style={{ width: 155 }} value={compareMode} onChange={setCompareMode} options={[ { value: 'both', label: 'Cột + Diễn biến' }, { value: 'column', label: 'Chỉ biểu đồ cột' }, { value: 'line', label: 'Chỉ diễn biến' }, ]} />
                </Space>
              }
            >
              {bucketSize > 1 && ( <Alert type="info" showIcon style={{ marginBottom: 12 }} message={`Khoảng so sánh ${rangeDays} ngày vượt quá ${MAX_COMPARE_DAYS} ngày: lấy đại diện 1 ngày mỗi ${bucketSize} ngày để giữ trục ngày gọn.`} /> )}
              {compareVoucherIds.length === 0 && ( <Typography.Text type="secondary">Chọn 1–{MAX_COMPARE_VOUCHERS} voucher và thuộc tính để so sánh.</Typography.Text> )}
              {compareVoucherIds.length > 0 && compareQuery.error && normalizedCompareVouchers.length === 0 && ( <Alert type="error" showIcon message={(compareQuery.error as Error).message || 'Không thể tải dữ liệu so sánh'} /> )}
              {compareVoucherIds.length > 0 && normalizedCompareVouchers.length > 0 && (
                <Row gutter={[14, 14]} style={{ rowGap: 14, width: '100%' }}>
                  {(compareMode === 'both' || compareMode === 'column') && (
                    <Col xs={24} lg={compareMode === 'both' ? 10 : 24}>
                      <Card size="small" title={`Tổng / TB theo voucher (${activeMetricLabel})`} style={{ height: '100%', width: '100%' }} styles={{ body: { minHeight: 440 } }}>
                        <Column key={`col-${chartSignature}`} loading={compareQuery.isFetching} autoFit height={420} data={compareColumnData} xField="voucherCode" yField="value" colorField="voucherLabel" scale={compareYAxisConfig.scale} axis={compareYAxisConfig.axis} tooltip={{ items: [{ field: 'value', name: activeMetricLabel, valueFormatter: (v: number) => formatMetricValue(Number(v ?? 0)) }] }} />
                      </Card>
                    </Col>
                  )}
                  {(compareMode === 'both' || compareMode === 'line') && (
                    <Col xs={24} lg={compareMode === 'both' ? 14 : 24}>
                      <Card size="small" title={bucketSize > 1 ? `Diễn biến ${from} → ${to} (đại diện 1 ngày / ${bucketSize} ngày · ${activeMetricLabel})` : `Diễn biến ${from} → ${to} (${activeMetricLabel})`} style={{ height: '100%', width: '100%' }} styles={{ body: { minHeight: 440 } }}>
                        <Line key={`line-${chartSignature}`} loading={compareQuery.isFetching} autoFit height={420} data={compareLineData} xField="date" yField="value" colorField="voucherLabel" scale={compareYAxisConfig.scale} axis={compareYAxisConfig.axis} tooltip={{ title: (datum: CompareLineChartRow) => datum.date || datum.dayLabel, items: [{ field: 'value', name: activeMetricLabel, valueFormatter: (v: number) => formatMetricValue(Number(v ?? 0)) }] }} />
                      </Card>
                    </Col>
                  )}
                </Row>
              )}
            </Card>

            {/* Bảng chiến dịch */}
            <Card size="small" className="voucher-analytics-section" title="Hiệu quả từng chiến dịch voucher" style={{ marginTop: 16, width: '100%' }}>
              <Table<VoucherCampaignRow> className="promotion-table voucher-analytics-table" size="small" rowKey="voucherId" pagination={{ pageSize: 10, size: 'small', showSizeChanger: true }} scroll={{ x: 1120 }} dataSource={campaigns} locale={{ emptyText: 'Chưa có dữ liệu chiến dịch voucher trong khoảng thời gian này' }}
                columns={[
                  { title: 'Mã / Tên voucher', key: 'codeName', fixed: 'left', width: 220, render: (_, r) => (<><b>{r.code}</b><div className="a-muted small">{r.name}</div></>) },
                  { title: 'Trạng thái', width: 120, render: (_, r) => <Tag color={PROMOTION_STATUS[r.status]?.color}>{PROMOTION_STATUS[r.status]?.label ?? r.status}</Tag> },
                  { title: 'Nhóm KH', dataIndex: 'customerGroupName', width: 140, render: v => v || 'Tất cả' },
                  { title: 'Phát / Dùng', width: 115, align: 'center', render: (_, r) => `${r.issuedCount} / ${r.redeemedCount}` },
                  { title: 'Tỷ lệ sử dụng', dataIndex: 'conversionRatePct', width: 125, align: 'right', render: v => `${Number(v ?? 0).toFixed(1)}%` },
                  { title: 'Doanh thu thuần', dataIndex: 'netRevenue', width: 145, align: 'right', render: money },
                  { title: 'Chi phí giảm', dataIndex: 'discountCost', width: 135, align: 'right', render: money },
                  { title: 'AOV', dataIndex: 'avgOrderValue', width: 125, align: 'right', render: money },
                  { title: 'Trần rủi ro ước tính', dataIndex: 'estimatedMaxExposure', width: 155, align: 'right', render: money },
                  { title: 'Chi tiết', key: 'detail', fixed: 'right', width: 90, align: 'center', render: (_, r) => (<Button type="link" size="small" icon={<EyeOutlined />} onClick={() => setSelectedCampaign(r)}> Xem </Button>) },
                ]}
              />
            </Card>
          </>
        )}
      </ServiceGate>

      {/* Drawer thống kê riêng cho từng voucher */}
      <Drawer title={selectedCampaign ? `Thống kê voucher ${selectedCampaign.code} - ${selectedCampaign.name}` : 'Thống kê voucher'} open={selectedCampaign !== null} width={760} destroyOnHidden onClose={() => setSelectedCampaign(null)} >
        {selectedCampaign && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Row gutter={[12, 12]}>
              <Col span={8}><Card size="small"><Statistic title="Doanh thu thuần" value={money(selectedCampaign.netRevenue)} /></Card></Col>
              <Col span={8}><Card size="small"><Statistic title="Chi phí giảm" value={money(selectedCampaign.discountCost)} /></Card></Col>
              <Col span={8}><Card size="small"><Statistic title="Tỷ lệ sử dụng" value={selectedCampaign.conversionRatePct} precision={1} suffix="%" /></Card></Col>
            </Row>
            <Card size="small" title="Biểu đồ diễn biến riêng theo ngày" styles={{ body: { minHeight: 460 } }}>
              <Line key={`drawer-${selectedCampaign.voucherId}-${from}-${to}-${bucketSize}`} autoFit height={440} data={selectedChartData} xField="date" yField="value" colorField="metric" scale={revenueYAxisConfig.scale} axis={revenueYAxisConfig.axis} tooltip={{ title: (datum: TimeSeriesChartRow) => datum.rangeLabel || datum.date, items: [{ field: 'value', valueFormatter: (v: number) => money(Number(v ?? 0)) }], }}
              />
            </Card>
          </Space>
        )}
      </Drawer>
    </div>
  );
}

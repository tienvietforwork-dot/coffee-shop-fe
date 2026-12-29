import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, DatePicker, Row, Select, Space, Statistic, Table, Tag, type TableColumnsType } from 'antd';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { errorMessage } from '@/api/client';
import { promotionsApi, PromotionStatus, type PromotionAnalyticsOverview, type PromotionCampaignMetric } from '@/api/promotions';
import { money } from '@/lib/format';
import { PROMOTION_STATUS } from './Promotion';

function formatSignedPercent(value?: number): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '0%';
  return num > 0 ? `+${num}%` : `${num}%`;
}

function formatSignedMoney(value?: number): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return money(0);
  if (num > 0) return `+${money(num)}`;
  if (num < 0) return `-${money(Math.abs(num))}`;
  return money(0);
}

export function PromotionAnalyticsTab() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(30, 'day'), dayjs()]);
  const [promotionId, setPromotionId] = useState<number>();

  const fromStr = dateRange[0].format('YYYY-MM-DD');
  const toStr = dateRange[1].format('YYYY-MM-DD');

  const { data: promotions = [], error: promotionsError } = useQuery({
    queryKey: ['promotions'],
    queryFn: promotionsApi.list,
    retry: false,
  });

  const { data, isLoading, isFetching, error, refetch } = useQuery<PromotionAnalyticsOverview>({
    queryKey: ['promotion-analytics-overview', fromStr, toStr, promotionId],
    queryFn: () =>
      promotionsApi.analyticsOverview({
        from: fromStr,
        to: toStr,
        promotionId,
      }),
    retry: false,
  });

  const promotionOptions = useMemo(
    () =>
      promotions
        .filter((p): p is typeof p & { id: number } => typeof p.id === 'number')
        .map(p => ({
          value: p.id,
          label: `${p.code || '—'} · ${p.name}`,
        })),
    [promotions],
  );

  const items = data?.campaigns ?? [];

  const exportCsvReport = () => {
    if (!items.length) return;

    const headers = ['Mã', 'Tên đợt giảm giá', 'Trạng thái', 'Lượt sử dụng', 'Số đơn', 'Doanh thu', 'Chi phí giảm giá', 'AOV', 'ROI (%)'];

    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = [
      headers.map(escapeCsv).join(','),
      ...items.map(item => [item.code, item.name, item.status, item.usageCount ?? 0, item.orders ?? 0, item.revenue ?? 0, item.discountCost ?? 0, item.avgOrderValue ?? 0, item.roi ?? 0].map(escapeCsv).join(',')),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `promotion_report_${fromStr}_${toStr}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const columns: TableColumnsType<PromotionCampaignMetric> = [
    {
      title: 'Đợt giảm giá',
      key: 'promotion',
      render: (_, row) => (
        <>
          <b>{row.code || '—'}</b>
          <div className="a-muted small">{row.name}</div>
        </>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      render: (status: string) => {
        const meta = getPromotionStatusMeta(status);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },

    {
      title: 'Lượt dùng',
      dataIndex: 'usageCount',
      key: 'usageCount',
      align: 'right',
      width: 120,
      render: v => v ?? 0,
    },
    {
      title: 'Đơn hàng',
      dataIndex: 'orders',
      key: 'orders',
      align: 'right',
      width: 110,
      render: v => v ?? 0,
    },
    {
      title: 'Doanh thu',
      dataIndex: 'revenue',
      key: 'revenue',
      align: 'right',
      width: 150,
      render: v => money(v ?? 0),
    },
    {
      title: 'Chi phí KM',
      dataIndex: 'discountCost',
      key: 'discountCost',
      align: 'right',
      width: 150,
      render: v => money(v ?? 0),
    },
    {
      title: 'AOV',
      dataIndex: 'avgOrderValue',
      key: 'avgOrderValue',
      align: 'right',
      width: 140,
      render: v => money(v ?? 0),
    },
    {
      title: 'ROI',
      dataIndex: 'roi',
      key: 'roi',
      align: 'right',
      width: 110,
      render: v => `${v ?? 0}%`,
    },
  ];

  const summary = data?.summary;
  const comparison = data?.comparison;
  const feedback = data?.feedback;
  const report = data?.report;

  function getPromotionStatusMeta(status?: string) {
    const key = (status ?? '').toUpperCase() as PromotionStatus;
    return (
      PROMOTION_STATUS[key] ?? {
        label: status || 'Không xác định',
        color: 'default' as const,
      }
    );
  }

  return (
    <ServiceGate module="Khuyến mãi" loading={isLoading} error={error}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card size="small" className="voucher-analytics-tab" style={{ width: '100%', minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}>
            <Space wrap>
              <DatePicker.RangePicker
                allowClear={false}
                format="DD/MM/YYYY"
                value={dateRange}
                onChange={value => {
                  if (value?.[0] && value[1]) {
                    setDateRange([value[0], value[1]]);
                  }
                }}
              />
              <Select<number> allowClear showSearch optionFilterProp="label" placeholder="Tất cả đợt giảm giá" style={{ width: 280 }} value={promotionId} options={promotionOptions} onChange={setPromotionId} />
            </Space>

            <Space>
              <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>
                Làm mới
              </Button>
              <Button icon={<DownloadOutlined />} disabled={!items.length} onClick={exportCsvReport}>
                Xuất Excel
              </Button>
            </Space>
          </div>
        </Card>

        {Boolean(promotionsError) && <Alert type="warning" showIcon message={errorMessage(promotionsError, 'Không tải được danh sách đợt giảm giá')} />}

        <Row gutter={[12, 12]}>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Lượt sử dụng" value={summary?.usageCount ?? 0} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Doanh thu đợt giảm giá" value={money(summary?.revenue ?? 0)} suffix={<span className="a-muted small">{formatSignedPercent(comparison?.revenueGrowthPercent)}</span>} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Đơn hàng" value={summary?.orderCount ?? 0} suffix={<span className="a-muted small">{formatSignedPercent(comparison?.orderGrowthPercent)}</span>} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="AOV (vs không KM)" value={money(summary?.avgOrderValue ?? 0)} suffix={<span className="a-muted small">{formatSignedMoney(comparison?.aovDiff)}</span>} />
            </Card>
          </Col>

          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Tỷ lệ chuyển đổi" value={summary?.conversionRate ?? 0} suffix="%" />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Chi phí giảm giá" value={money(summary?.discountCost ?? 0)} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="ROI" value={summary?.roi ?? 0} suffix="%" />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Đóng góp ròng" value={money(report?.netContribution ?? 0)} />
            </Card>
          </Col>
        </Row>

        <Card size="small" loading={isLoading}>
          <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              <b>{report?.title ?? 'Báo cáo hiệu quả đợt giảm giá'}</b> · {report?.activeCampaigns ?? 0}/{report?.totalCampaigns ?? 0} đợt đang chạy · {report?.highlight ?? '—'}
            </span>
            <span className="a-muted small">
              Khách tham gia: {feedback?.participatingCustomers ?? 0} · Tỷ lệ quay lại: {feedback?.repeatRate ?? 0}%
            </span>
          </Space>
        </Card>

        <Card title="So sánh các đợt giảm giá" loading={isLoading}>
          <Table<PromotionCampaignMetric>
            rowKey={(row, index) => (row.id != null ? String(row.id) : `${row.code ?? 'promo'}-${index}`)}
            size="small"
            pagination={{ size: 'small' }}
            dataSource={items}
            columns={columns}
            locale={{ emptyText: 'Chưa có dữ liệu đợt giảm giá trong khoảng thời gian này' }}
          />
        </Card>
      </Space>
    </ServiceGate>
  );
}

export default PromotionAnalyticsTab;

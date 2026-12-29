import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, DatePicker, message, Row, Select, Space, Statistic, Table, Tag, type TableColumnsType } from 'antd';
import { ServiceGate } from '@/admin/components/ServiceGate';
import { errorMessage } from '@/api/client';
import {
  promotionsApi,
  type Campaign,
  type CampaignAnalyticsOverview,
  type CampaignMetricRow,
  type CampaignPromotionMetricRow,
  type CampaignVoucherMetricRow,
  type PromotionStatus,
} from '@/api/promotions';
import { money } from '@/lib/format';
import { PROMOTION_STATUS } from './Promotion';

function getStatusMeta(status?: string) {
  const key = (status ?? '').toUpperCase() as PromotionStatus;
  return (
    PROMOTION_STATUS[key] ?? {
      label: status || 'Không xác định',
      color: 'default' as const,
    }
  );
}

export function CampaignAnalyticsTab() {
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(29, 'day'), dayjs()]);
  const [campaignId, setCampaignId] = useState<number>();
  const [status, setStatus] = useState<PromotionStatus>();
  const [exportingExcel, setExportingExcel] = useState(false);

  const fromStr = dateRange[0].format('YYYY-MM-DD');
  const toStr = dateRange[1].format('YYYY-MM-DD');

  const { data: campaigns = [] } = useQuery<Campaign[]>({
    queryKey: ['campaigns'],
    queryFn: () => promotionsApi.campaigns(),
    retry: false,
  });

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery<CampaignAnalyticsOverview>({
    queryKey: ['campaign-analytics-overview', fromStr, toStr, campaignId, status],
    queryFn: () =>
      promotionsApi.overviewCampaign({
        from: fromStr,
        to: toStr,
        campaignId,
        status,
      }),
    retry: false,
  });

  const campaignOptions = useMemo(
    () =>
      campaigns
        .filter((c): c is Campaign & { id: number } => typeof c.id === 'number')
        .map(c => ({
          value: c.id,
          label: `${c.code || '—'} · ${c.name}`,
        })),
    [campaigns],
  );

  const statusOptions = useMemo(
    () =>
      Object.entries(PROMOTION_STATUS).map(([value, meta]) => ({
        value: value as PromotionStatus,
        label: meta.label,
      })),
    [],
  );

  const summary = data?.summary;
  const report = data?.report;
  const campaignRows = data?.campaigns ?? [];
  const promotionOverview = data?.promotions;
  const voucherOverview = data?.vouchers;
  const promotionRows = promotionOverview?.items ?? [];
  const voucherRows = voucherOverview?.items ?? [];

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const blob = await promotionsApi.exportExcelCampaign({
        from: fromStr,
        to: toStr,
        campaignId,
        status,
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `thong-ke-chien-dich-${fromStr}-den-${toStr}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success('Đã xuất file Excel chiến dịch');
    } catch (err) {
      message.error(errorMessage(err, 'Không thể xuất file Excel'));
    } finally {
      setExportingExcel(false);
    }
  };

  const campaignColumns: TableColumnsType<CampaignMetricRow> = [
    {
      title: 'Chiến dịch',
      key: 'campaign',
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
      width: 145,
      render: (val?: string) => {
        const meta = getStatusMeta(val);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Tự kích hoạt',
      dataIndex: 'autoActivationStatus',
      key: 'autoActivationStatus',
      width: 115,
      align: 'center',
      render: (val?: string) => (val === 'ENABLED' ? <Tag color="blue">Bật</Tag> : <Tag>Tắt</Tag>),
    },
    {
      title: 'Thời gian',
      key: 'period',
      width: 185,
      render: (_, row) => (
        <span className="small">
          {row.startDate ? dayjs(row.startDate).format('DD/MM/YYYY') : '—'} → {row.endDate ? dayjs(row.endDate).format('DD/MM/YYYY') : '—'}
        </span>
      ),
    },
    {
      title: 'Đợt giảm giá',
      dataIndex: 'promotionCount',
      key: 'promotionCount',
      align: 'right',
      width: 115,
      sorter: (a, b) => a.promotionCount - b.promotionCount,
    },
    {
      title: 'Voucher',
      dataIndex: 'voucherCount',
      key: 'voucherCount',
      align: 'right',
      width: 95,
      sorter: (a, b) => a.voucherCount - b.voucherCount,
    },
    {
      title: 'Nổi bật',
      dataIndex: 'featuredCount',
      key: 'featuredCount',
      align: 'right',
      width: 95,
      sorter: (a, b) => a.featuredCount - b.featuredCount,
    },
    {
      title: 'Tổng mục',
      dataIndex: 'totalItems',
      key: 'totalItems',
      align: 'right',
      width: 105,
      sorter: (a, b) => a.totalItems - b.totalItems,
      render: (v: number) => <b>{v}</b>,
    },
  ];

  const promotionColumns: TableColumnsType<CampaignPromotionMetricRow> = [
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
      width: 140,
      render: (val?: string) => {
        const meta = getStatusMeta(val);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Giá trị KM',
      key: 'discount',
      width: 145,
      render: (_, row) =>
        row.discountValue != null
          ? row.discountType === 'FIXED_AMOUNT'
            ? money(row.discountValue)
            : `${row.discountValue}%`
          : '—',
    },
    {
      title: 'Số chiến dịch',
      dataIndex: 'campaignCount',
      key: 'campaignCount',
      align: 'right',
      width: 120,
      sorter: (a, b) => a.campaignCount - b.campaignCount,
    },
    {
      title: 'Nổi bật',
      dataIndex: 'featured',
      key: 'featured',
      align: 'center',
      width: 95,
      render: (v: boolean) => (v ? <Tag color="gold">Có</Tag> : <Tag>Không</Tag>),
    },
    {
      title: 'Doanh thu',
      dataIndex: 'netRevenue',
      key: 'netRevenue',
      align: 'right',
      width: 145,
      render: (v?: number) => money(v ?? 0),
    },
    {
      title: 'Chi phí KM',
      dataIndex: 'discountCost',
      key: 'discountCost',
      align: 'right',
      width: 145,
      render: (v?: number) => money(v ?? 0),
    },
  ];

  const voucherColumns: TableColumnsType<CampaignVoucherMetricRow> = [
    {
      title: 'Voucher',
      key: 'voucher',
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
      width: 140,
      render: (val?: string) => {
        const meta = getStatusMeta(val);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: 'Số chiến dịch',
      dataIndex: 'campaignCount',
      key: 'campaignCount',
      align: 'right',
      width: 115,
      sorter: (a, b) => a.campaignCount - b.campaignCount,
    },
    {
      title: 'Phát / Dùng',
      key: 'usage',
      align: 'right',
      width: 125,
      render: (_, row) => `${row.issuedCount ?? 0} / ${row.redeemedCount ?? 0}`,
    },
    {
      title: 'Tỷ lệ dùng',
      dataIndex: 'conversionRatePct',
      key: 'conversionRatePct',
      align: 'right',
      width: 105,
      render: (v?: number) => `${v ?? 0}%`,
    },
    {
      title: 'Doanh thu thuần',
      dataIndex: 'netRevenue',
      key: 'netRevenue',
      align: 'right',
      width: 145,
      render: (v?: number) => money(v ?? 0),
    },
    {
      title: 'Chi phí giảm',
      dataIndex: 'discountCost',
      key: 'discountCost',
      align: 'right',
      width: 145,
      render: (v?: number) => money(v ?? 0),
    },
    {
      title: 'Trần rủi ro',
      dataIndex: 'estimatedMaxExposure',
      key: 'estimatedMaxExposure',
      align: 'right',
      width: 145,
      render: (v?: number) => money(v ?? 0),
    },
  ];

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
              <Select<number>
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Tất cả chiến dịch"
                style={{ width: 250 }}
                value={campaignId}
                options={campaignOptions}
                onChange={setCampaignId}
              />
              <Select<PromotionStatus>
                allowClear
                placeholder="Tất cả trạng thái"
                style={{ width: 170 }}
                value={status}
                options={statusOptions}
                onChange={setStatus}
              />
            </Space>

            <Space>
              <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>
                Làm mới
              </Button>
              <Button icon={<DownloadOutlined />} loading={exportingExcel} disabled={!campaignRows.length} onClick={handleExportExcel}>
                Xuất Excel
              </Button>
            </Space>
          </div>
        </Card>

        {Boolean(error) && <Alert type="warning" showIcon message={errorMessage(error, 'Không tải được thống kê chiến dịch')} />}

        <Row gutter={[12, 12]}>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Tổng chiến dịch" value={summary?.totalCampaigns ?? 0} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic
                title="Đang hoạt động"
                value={summary?.activeCampaigns ?? 0}
                suffix={<span className="a-muted small">{summary?.activeRatePct ?? 0}%</span>}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Tạm dừng / Nháp" value={`${summary?.pausedCampaigns ?? 0} / ${summary?.draftCampaigns ?? 0}`} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Đã kết thúc" value={summary?.endedCampaigns ?? 0} />
            </Card>
          </Col>

          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Tổng mục gắn" value={summary?.totalItems ?? 0} />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic
                title="Đợt giảm giá gắn"
                value={promotionOverview?.distinctPromotions ?? summary?.promotionItems ?? 0}
                suffix={<span className="a-muted small">({promotionOverview?.totalLinkedPromotions ?? 0} lượt)</span>}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic
                title="Voucher gắn"
                value={voucherOverview?.distinctVouchers ?? summary?.voucherItems ?? 0}
                suffix={<span className="a-muted small">{voucherOverview?.conversionRatePct ?? 0}% dùng</span>}
              />
            </Card>
          </Col>
          <Col xs={12} md={6}>
            <Card loading={isLoading}>
              <Statistic title="Doanh thu voucher" value={money(voucherOverview?.netRevenue ?? 0)} />
            </Card>
          </Col>
        </Row>

        <Card size="small" loading={isLoading}>
          <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <span>
              <b>{report?.title ?? 'Báo cáo hiệu quả chiến dịch'}</b> · {report?.activeCampaigns ?? 0}/{report?.totalCampaigns ?? 0} chiến dịch đang chạy · {report?.highlight ?? '—'}
            </span>
            <span className="a-muted small">
              Tự kích hoạt: {summary?.autoActivationEnabledCount ?? 0} ({summary?.autoActivationRatePct ?? 0}%) · Chi phí voucher: {money(voucherOverview?.discountCost ?? 0)}
            </span>
          </Space>
        </Card>

        <Card title="So sánh các chiến dịch" loading={isLoading}>
          <Table<CampaignMetricRow>
            rowKey={(row, index) => (row.id != null ? String(row.id) : `${row.code}-${index}`)}
            size="small"
            pagination={{ size: 'small' }}
            dataSource={campaignRows}
            columns={campaignColumns}
            locale={{ emptyText: 'Chưa có dữ liệu chiến dịch trong khoảng thời gian này' }}
          />
        </Card>

        <Card title="Đợt giảm giá liên quan tới chiến dịch" loading={isLoading}>
          <Table<CampaignPromotionMetricRow>
            rowKey={(row, index) => (row.promotionId != null ? String(row.promotionId) : `${row.code}-${index}`)}
            size="small"
            pagination={{ size: 'small' }}
            dataSource={promotionRows}
            columns={promotionColumns}
            locale={{ emptyText: 'Chưa có đợt giảm giá nào được gắn trong các chiến dịch này' }}
          />
        </Card>

        <Card title="Voucher liên quan tới chiến dịch" loading={isLoading}>
          <Table<CampaignVoucherMetricRow>
            rowKey={(row, index) => (row.voucherId != null ? String(row.voucherId) : `${row.code}-${index}`)}
            size="small"
            pagination={{ size: 'small' }}
            dataSource={voucherRows}
            columns={voucherColumns}
            locale={{ emptyText: 'Chưa có voucher nào được gắn trong các chiến dịch này' }}
          />
        </Card>
      </Space>
    </ServiceGate>
  );
}

export default CampaignAnalyticsTab;

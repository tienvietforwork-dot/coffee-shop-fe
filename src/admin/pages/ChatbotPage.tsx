import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Alert, Button, Card, Col, DatePicker, Drawer, Empty, Form, Input, InputNumber, Modal, Popconfirm, Progress, Row, Segmented,
  Space, Statistic, Switch, Table, Tag, Tooltip,
} from 'antd'
import { BulbOutlined, DislikeFilled, DownloadOutlined, FlagFilled, FlagOutlined, LikeFilled, PlusOutlined, SearchOutlined, ShoppingCartOutlined, SyncOutlined } from '@ant-design/icons'
import dayjs, { type Dayjs } from 'dayjs'
import { CHAT_SOURCE, chatbotApi, type ChatbotFaq, type ChatbotFaqPayload, type ChatMessageRow, type ConversationSummary, type FaqSuggestion } from '@/api/chatbot'
import { dateTime } from '@/lib/format'
import { matches } from '@/lib/search'
import { PageHeader } from '../components/PageHeader'
import { useAction } from '../components/useCrud'

type Tab = 'conversations' | 'faqs' | 'suggestions' | 'stats'| 'faqs' | 'stats'

/**
 * Quản lý chatbot của trang khách: hội thoại (xem, tìm, đánh dấu câu bot trả lời sai), câu hỏi thường gặp (kiến thức của
 * quán — bot trả lời theo đây), thống kê (lượng chat, cách bot trả lời, câu hỏi phổ biến, chi phí AI ước tính).
 */
export function ChatbotPage() {
  const [tab, setTab] = useState<Tab>('conversations')
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(6, 'day'), dayjs()])
  const params = { from: range[0].format('YYYY-MM-DD'), to: range[1].format('YYYY-MM-DD') }
  const { data: stats } = useQuery({ queryKey: ['chatbot-stats', params], queryFn: () => chatbotApi.stats(params) })
  const { data: suggestionList = [] } = useQuery({ queryKey: ['chatbot-suggestions'], queryFn: chatbotApi.suggestions })
  const suggestionCount = suggestionList.length

  return (
    <>
      <PageHeader title="Chatbot" subtitle="Trợ lý chat trên trang gọi món: trả lời khách, gợi ý món, tra cứu đơn" />
      {stats && (
        <Alert style={{ marginBottom: 12 }} showIcon type={stats.mode === 'AI' ? 'success' : 'info'}
          message={stats.mode === 'AI'
            ? `Đang dùng AI (${stats.model}) — bot hiểu câu hỏi tự nhiên, dựa trên thực đơn và câu hỏi thường gặp dưới đây`
            : 'Chế độ câu hỏi thường gặp (miễn phí): bot trả lời theo từ khóa, tra đơn theo mã, tìm món theo tên. Thêm ANTHROPIC_API_KEY cho app-core để bật AI.'} />
      )}
      <Space wrap style={{ marginBottom: 12 }}>
        <Segmented<Tab> value={tab} onChange={setTab}
          options={[{ value: 'conversations', label: 'Hội thoại' }, { value: 'faqs', label: 'Câu hỏi thường gặp' },
            { value: 'suggestions', label: <>Gợi ý câu hỏi mới{!!suggestionCount && <Tag color="orange" style={{ marginLeft: 6 }}>{suggestionCount}</Tag>}</> }, { value: 'stats', label: 'Thống kê' }]} />
        {(tab === 'conversations' || tab === 'stats') && <DatePicker.RangePicker value={range} onChange={(v) => v && setRange([v[0]!, v[1]!])} format="DD/MM/YYYY" allowClear={false} />}
        {(tab === 'conversations' || tab === 'stats') && (
          <Button icon={<DownloadOutlined />} onClick={() => chatbotApi.exportConversations(params)}>Xuất Excel</Button>
        )}
      </Space>
      {tab === 'conversations' && <Conversations params={params} />}
      {tab === 'faqs' && <Faqs />}
      {tab === 'suggestions' && <Suggestions />}
      {tab === 'stats' && <StatsView stats={stats} />}
    </>
  )
}

function SourceTag({ source }: { source?: string }) {
  const s = source ? CHAT_SOURCE[source as keyof typeof CHAT_SOURCE] : undefined
  return s ? <Tag color={s.color}>{s.text}</Tag> : null
}

// ---- hội thoại ----------------------------------------------------------------------------------

function Conversations({ params }: { params: { from: string; to: string } }) {
  const [keyword, setKeyword] = useState('')
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const q = { ...params, keyword: keyword.trim() || undefined, flagged: flaggedOnly || undefined }
  const { data = [], isLoading } = useQuery({ queryKey: ['chatbot-conversations', q], queryFn: () => chatbotApi.conversations(q) })
  const [open, setOpen] = useState<ConversationSummary | null>(null)

  return (
    <>
      <Space wrap style={{ marginBottom: 12 }}>
        <Input allowClear prefix={<SearchOutlined />} placeholder="Tìm trong nội dung chat" style={{ width: 260 }}
          value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <Segmented value={flaggedOnly ? 'flag' : 'all'} onChange={(v) => setFlaggedOnly(v === 'flag')}
          options={[{ value: 'all', label: 'Tất cả' }, { value: 'flag', label: 'Có câu trả lời sai' }]} />
      </Space>
      <Table<ConversationSummary> rowKey="sessionCode" size="small" loading={isLoading} dataSource={data} scroll={{ x: 900 }}
        onRow={(c) => ({ onClick: () => setOpen(c), style: { cursor: 'pointer' } })}
        columns={[
          { title: 'Lần cuối', dataIndex: 'lastAt', render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{dateTime(v)}</span>, width: 150 },
          { title: 'Khách', render: (_, c) => c.customerName ?? <span className="a-muted">Khách vãng lai</span> },
          { title: 'Câu hỏi đầu', dataIndex: 'firstQuestion', ellipsis: true },
          { title: 'Số tin', render: (_, c) => c.userMessages + c.botMessages, align: 'center', width: 80 },
          { title: 'Bot trả lời bằng', render: (_, c) => <Space size={2} wrap>{Object.entries(c.sources).map(([k, n]) => <span key={k}><SourceTag source={k} />{n > 1 ? `×${n}` : ''}</span>)}</Space> },
          { title: '', render: (_, c) => c.flagged > 0 && <Tag color="red" icon={<FlagFilled />}>{c.flagged}</Tag>, width: 70 },
        ]} />
      <ConversationDrawer session={open} onClose={() => setOpen(null)} />
    </>
  )
}

function ConversationDrawer({ session, onClose }: { session: ConversationSummary | null; onClose: () => void }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['chatbot-conversation', session?.sessionCode], enabled: !!session,
    queryFn: () => chatbotApi.conversation(session!.sessionCode),
  })
  const flag = useAction((v: { id: number; flagged: boolean; note?: string }) => chatbotApi.flag(v.id, v.flagged, v.note),
    [['chatbot-conversation'], ['chatbot-conversations'], ['chatbot-stats']])
  const [flagging, setFlagging] = useState<ChatMessageRow | null>(null)
  const [note, setNote] = useState('')

  return (
    <Drawer open={!!session} onClose={onClose} width={560} title={session && `Hội thoại · ${session.customerName ?? 'Khách vãng lai'}`}>
      {isLoading ? null : !data.length ? <Empty /> : (
        <div className="a-chat-log">
          {data.map((m) => (
            <div key={m.id} className={`a-chat-row ${m.role === 'USER' ? 'is-user' : 'is-bot'}`}>
              <div className="a-chat-bubble">{m.content}</div>
              <div className="a-muted small">
                {dateTime(m.createdAt)}
                {m.role === 'BOT' && <> · <SourceTag source={m.source} />
                  {m.orderCode && <Tag>{m.orderCode}</Tag>}
                  {m.coffeeIds.length > 0 && <Tag color="green">gợi ý {m.coffeeIds.length} món</Tag>}
                  {m.addedToCart && <Tag color="gold" icon={<ShoppingCartOutlined />}>khách đã thêm vào giỏ</Tag>}
                  {m.rating === 1 && <Tag color="green" icon={<LikeFilled />}>hữu ích</Tag>}
                  {m.rating === -1 && <Tag color="red" icon={<DislikeFilled />}>chưa hữu ích</Tag>}
                  {m.inputTokens != null && <Tooltip title="token gửi lên / trả về"><span>{m.inputTokens}/{m.outputTokens} token</span></Tooltip>}
                  <Button type="link" size="small" danger={m.flagged} icon={m.flagged ? <FlagFilled /> : <FlagOutlined />}
                    onClick={() => (m.flagged ? flag.mutate({ id: m.id, flagged: false }) : (setFlagging(m), setNote('')))}>
                    {m.flagged ? 'Bỏ đánh dấu' : 'Trả lời sai'}
                  </Button>
                </>}
              </div>
              {m.flagged && m.flagNote && <div className="small" style={{ color: '#cf1322' }}>Ghi chú: {m.flagNote}</div>}
            </div>
          ))}
        </div>
      )}
      <Modal open={!!flagging} title="Đánh dấu câu trả lời sai" okText="Đánh dấu" onCancel={() => setFlagging(null)}
        onOk={() => flag.mutate({ id: flagging!.id, flagged: true, note }, { onSuccess: () => setFlagging(null) })}>
        <p className="a-muted">Gợi ý: thêm / sửa câu hỏi thường gặp để bot trả lời đúng lần sau.</p>
        <Input.TextArea rows={3} maxLength={255} placeholder="Bot sai ở đâu, nên trả lời thế nào…" value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </Drawer>
  )
}

// ---- câu hỏi thường gặp ---------------------------------------------------------------------------

function Faqs() {
  const { data = [], isLoading } = useQuery({ queryKey: ['chatbot-faqs'], queryFn: chatbotApi.faqs })
  const keys = [['chatbot-faqs']]
  const save = useAction((v: ChatbotFaqPayload & { id?: number }) => (v.id ? chatbotApi.updateFaq(v.id, v) : chatbotApi.createFaq(v)), keys, 'Đã lưu')
  const del = useAction(chatbotApi.deleteFaq, keys, 'Đã xóa')
  const [edit, setEdit] = useState<Partial<ChatbotFaq> | null>(null)
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState<string>()
  const categories = [...new Set(data.map((f) => f.category).filter((c): c is string => !!c))]
  const rows = data.filter((f) => (!category || f.category === category) && matches(keyword, f.question, f.answer, f.keywords, f.category))

  return (
    <>
      <Space wrap style={{ marginBottom: 12 }}>
        <Input allowClear prefix={<SearchOutlined />} placeholder="Tìm câu hỏi, câu trả lời, từ khóa" style={{ width: 280 }}
          value={keyword} onChange={(e) => setKeyword(e.target.value)} />
        <Segmented value={category ?? ''} onChange={(v) => setCategory((v as string) || undefined)}
          options={[{ value: '', label: `Tất cả (${data.length})` }, ...categories.map((c) => ({ value: c, label: c }))]} />
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit({ active: true, sortOrder: data.length + 1 })}>Thêm câu hỏi</Button>
      </Space>
      <Table<ChatbotFaq> rowKey="id" size="small" loading={isLoading} dataSource={rows} scroll={{ x: 900 }}
        columns={[
          { title: 'Câu hỏi', dataIndex: 'question', render: (v, f) => <><b>{v}</b>{f.category && <div><Tag>{f.category}</Tag></div>}</> },
          { title: 'Câu trả lời', dataIndex: 'answer', ellipsis: true },
          { title: 'Từ khóa', dataIndex: 'keywords', ellipsis: true, render: (v) => v ?? <span className="a-muted">—</span> },
          { title: 'Đã dùng', dataIndex: 'hitCount', align: 'center', width: 90, sorter: (a, b) => a.hitCount - b.hitCount },
          {
            title: 'Bật', dataIndex: 'active', width: 70,
            render: (v, f) => <Switch size="small" checked={v} onChange={(active) => save.mutate({ ...f, active })} />,
          },
          {
            title: '', width: 130, render: (_, f) => (
              <Space>
                <Button size="small" onClick={() => setEdit(f)}>Sửa</Button>
                <Popconfirm title="Xóa câu hỏi này?" onConfirm={() => del.mutate(f.id)}><Button size="small" danger>Xóa</Button></Popconfirm>
              </Space>
            ),
          },
        ]} />
      <Modal open={!!edit} width={600} title={edit?.id ? 'Sửa câu hỏi' : 'Thêm câu hỏi'} footer={null} onCancel={() => setEdit(null)} destroyOnHidden>
        <Form layout="vertical" initialValues={edit ?? {}} onFinish={(v) => save.mutate({ ...v, id: edit?.id }, { onSuccess: () => setEdit(null) })}>
          <Form.Item name="question" label="Câu hỏi" rules={[{ required: true, message: 'Nhập câu hỏi' }]}><Input maxLength={255} /></Form.Item>
          <Form.Item name="answer" label="Câu trả lời của bot" rules={[{ required: true, message: 'Nhập câu trả lời' }]}>
            <Input.TextArea rows={4} maxLength={2000} showCount />
          </Form.Item>
          <Form.Item name="keywords" label="Từ khóa (cách nhau bởi dấu phẩy)"
            extra="Dùng khi chatbot chạy chế độ không AI: khách gõ trúng từ khóa thì bot trả lời câu này. Gõ có dấu hay không đều được.">
            <Input placeholder="wifi, mật khẩu, mạng" maxLength={500} />
          </Form.Item>
          <div className="a-grid-2">
            <Form.Item name="category" label="Nhóm"><Input placeholder="Cửa hàng, Giao hàng…" maxLength={50} /></Form.Item>
            <Form.Item name="sortOrder" label="Thứ tự"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
          </div>
          <Form.Item name="active" label="Đang dùng" valuePropName="checked"><Switch /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={save.isPending}>Lưu</Button>
        </Form>
      </Modal>
    </>
  )
}

// ---- gợi ý câu hỏi mới (job đêm gom) -------------------------------------------------------------

const REASON: Record<FaqSuggestion['reason'], { text: string; color: string }> = {
  FALLBACK: { text: 'Bot chưa hiểu', color: 'red' }, FLAGGED: { text: 'Bị đánh dấu sai', color: 'orange' },
  DISLIKED: { text: 'Khách chưa hài lòng', color: 'volcano' },
}

function Suggestions() {
  const { data = [], isLoading } = useQuery({ queryKey: ['chatbot-suggestions'], queryFn: chatbotApi.suggestions })
  const keys = [['chatbot-suggestions'], ['chatbot-faqs']]
  const refresh = useAction(() => chatbotApi.refreshSuggestions(30), keys)
  const ignore = useAction(chatbotApi.ignoreSuggestion, keys, 'Đã bỏ qua')
  const accept = useAction((v: ChatbotFaqPayload & { id: number }) => chatbotApi.acceptSuggestion(v.id, v), keys, 'Đã thêm vào câu hỏi thường gặp')
  const [edit, setEdit] = useState<FaqSuggestion | null>(null)

  return (
    <>
      <Alert type="info" showIcon icon={<BulbOutlined />} style={{ marginBottom: 12 }}
        message="Mỗi đêm (2:15) hệ thống gom các câu khách hỏi mà bot chưa trả lời được, bị đánh dấu sai hoặc khách chưa hài lòng — câu giống nhau gộp một. Thêm câu trả lời để bot trả lời đúng lần sau. Job cũng dọn lịch sử chat cũ hơn 90 ngày." />
      <Space style={{ marginBottom: 12 }}>
        <Button icon={<SyncOutlined spin={refresh.isPending} />} loading={refresh.isPending}
          onClick={() => refresh.mutate(undefined, { onSuccess: (r) => void r })}>Gom ngay (30 ngày gần nhất)</Button>
        {refresh.data && <span className="a-muted small">{refresh.data.newSuggestions} gợi ý mới · {refresh.data.updatedSuggestions} cập nhật · {refresh.data.deletedMessages} tin cũ đã dọn</span>}
      </Space>
      <Table<FaqSuggestion> rowKey="id" size="small" loading={isLoading} dataSource={data} scroll={{ x: 800 }}
        locale={{ emptyText: 'Chưa có gợi ý — bot đang trả lời tốt' }}
        columns={[
          { title: 'Khách hỏi', dataIndex: 'question', render: (v) => <b>{v}</b> },
          { title: 'Số lần', dataIndex: 'askCount', align: 'center', width: 80, sorter: (a, b) => a.askCount - b.askCount },
          { title: 'Lý do', dataIndex: 'reason', render: (v: FaqSuggestion['reason']) => <Tag color={REASON[v].color}>{REASON[v].text}</Tag> },
          { title: 'Lần cuối', dataIndex: 'lastAsked', render: dateTime, width: 140 },
          {
            title: '', width: 210, render: (_, s) => (
              <Space>
                <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setEdit(s)}>Thêm câu trả lời</Button>
                <Button size="small" onClick={() => ignore.mutate(s.id)}>Bỏ qua</Button>
              </Space>
            ),
          },
        ]} />
      <Modal open={!!edit} width={600} title="Thêm vào câu hỏi thường gặp" footer={null} onCancel={() => setEdit(null)} destroyOnHidden>
        <Form layout="vertical" initialValues={{ question: edit?.question }}
          onFinish={(v) => accept.mutate({ ...v, id: edit!.id }, { onSuccess: () => setEdit(null) })}>
          <Form.Item name="question" label="Câu hỏi" rules={[{ required: true }]}><Input maxLength={255} /></Form.Item>
          <Form.Item name="answer" label="Câu trả lời của bot" rules={[{ required: true, message: 'Nhập câu trả lời' }]}>
            <Input.TextArea rows={4} maxLength={2000} showCount />
          </Form.Item>
          <Form.Item name="keywords" label="Từ khóa (cách nhau bởi dấu phẩy)"><Input maxLength={500} /></Form.Item>
          <Form.Item name="category" label="Nhóm"><Input maxLength={50} /></Form.Item>
          <Button type="primary" htmlType="submit" block loading={accept.isPending}>Thêm</Button>
        </Form>
      </Modal>
    </>
  )
}

// ---- thống kê -----------------------------------------------------------------------------------

function StatsView({ stats }: { stats?: Awaited<ReturnType<typeof chatbotApi.stats>> }) {
  if (!stats) return null
  const total = Object.values(stats.bySource).reduce((s, n) => s + n, 0)
  const maxHour = Math.max(1, ...stats.byHour.map((h) => h.count))
  return (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Hội thoại" value={stats.conversations} suffix={<span className="a-muted small">· {stats.userMessages} câu hỏi</span>} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Tooltip title="Tỉ lệ câu bot trả lời được (không phải 'chưa hiểu')">
          <Statistic title="Trả lời được" value={stats.answeredRate} suffix="%" valueStyle={{ color: stats.answeredRate >= 80 ? '#389e0d' : '#d46b08' }} /></Tooltip></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Gợi ý món / tra đơn" value={stats.suggestedCoffees} suffix={<span className="a-muted small">món · {stats.orderLookups} lần tra đơn</span>} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Tooltip title={`${stats.inputTokens.toLocaleString()} token gửi lên · ${stats.outputTokens.toLocaleString()} token trả về (giá Haiku 5.5)`}>
          <Statistic title="Chi phí AI ước tính" value={stats.estimatedCostUsd} precision={4} prefix="$"
            suffix={<span className="a-muted small">· {stats.flagged} câu bị đánh dấu sai</span>} /></Tooltip></Card></Col>
      </Row>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={16}>
          <Card size="small" title={<><ShoppingCartOutlined /> Chatbot giúp bán hàng</>}>
            <Row gutter={16}>
              {[
                { label: 'Lần gợi ý món', value: stats.suggestionMessages },
                { label: 'Khách thêm vào giỏ', value: stats.addedToCart, pct: stats.suggestionMessages ? Math.round(stats.addedToCart * 100 / stats.suggestionMessages) : 0 },
                { label: 'Thành đơn', value: stats.ordered, pct: stats.conversionRate },
              ].map((s) => (
                <Col span={8} key={s.label}>
                  <Statistic title={s.label} value={s.value} suffix={s.pct != null && <span className="a-muted small">({s.pct}%)</span>} />
                </Col>
              ))}
            </Row>
            <div className="a-muted small" style={{ marginTop: 6 }}>Tỉ lệ chuyển đổi = số câu trả lời có gợi ý món mà khách thêm vào giỏ rồi đặt đơn / số lần gợi ý món</div>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card size="small" title="Khách đánh giá câu trả lời">
            <Space size={24}>
              <Statistic title="Hữu ích" value={stats.liked} prefix={<LikeFilled style={{ color: '#389e0d' }} />} />
              <Statistic title="Chưa hữu ích" value={stats.disliked} prefix={<DislikeFilled style={{ color: '#cf1322' }} />} />
            </Space>
            {stats.liked + stats.disliked > 0 && (
              <Progress percent={Math.round(stats.liked * 100 / (stats.liked + stats.disliked))} size="small" strokeColor="#389e0d" trailColor="#ffccc7" />
            )}
          </Card>
        </Col>
      </Row>
      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}>
          <Card size="small" title="Bot trả lời bằng">
            {total === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} /> : Object.entries(stats.bySource).map(([k, n]) => (
              <div key={k} style={{ marginBottom: 8 }}>
                <SourceTag source={k} /> <span className="small">{n} câu</span>
                <Progress percent={Math.round(n * 100 / total)} size="small" status={k === 'FALLBACK' ? 'exception' : 'normal'} />
              </div>
            ))}
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card size="small" title="Câu hỏi khách hay hỏi">
            {!stats.topQuestions.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} /> : (
              <ol style={{ paddingLeft: 18, margin: 0 }}>
                {stats.topQuestions.map((q) => <li key={q.label} className="small" style={{ marginBottom: 4 }}>{q.label} <Tag>{q.count}</Tag></li>)}
              </ol>
            )}
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card size="small" title="Câu hỏi thường gặp được dùng nhiều">
            {!stats.topFaqs.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} /> : (
              <ol style={{ paddingLeft: 18, margin: 0 }}>
                {stats.topFaqs.map((q) => <li key={q.label} className="small" style={{ marginBottom: 4 }}>{q.label} <Tag>{q.count}</Tag></li>)}
              </ol>
            )}
          </Card>
        </Col>
        <Col span={24}>
          <Card size="small" title="Khách chat theo giờ">
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 120 }}>
              {stats.byHour.map((h) => (
                <Tooltip key={h.label} title={`${h.label}: ${h.count} câu hỏi`}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                    <div style={{ width: '100%', height: Math.round((h.count / maxHour) * 90), minHeight: h.count ? 3 : 0, background: '#c8873a', borderRadius: 3 }} />
                    <span className="a-muted" style={{ fontSize: 10 }}>{h.label.replace('h', '')}</span>
                  </div>
                </Tooltip>
              ))}
            </div>
          </Card>
        </Col>
      </Row>
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Input, Popconfirm, Tooltip } from 'antd'
import { CloseOutlined, DeleteOutlined, DislikeFilled, DislikeOutlined, LikeFilled, LikeOutlined, MessageOutlined, PlusOutlined, SendOutlined } from '@ant-design/icons'
import { chatbotApi, type ChatHistory, type ChatItem } from '@/api/chatbot'
import { errorMessage } from '@/api/client'
import { money, photoSrc } from '@/lib/format'
import { useGuestStore } from '@/store/guestStore'
import { useCart } from './useCart'

const WELCOME: ChatItem = {
  id: 0, role: 'BOT', createdAt: '', coffees: [], source: 'FAQ',
  content: 'Chào bạn! Mình là trợ lý của Coffeeholic ☕ Mình có thể gợi ý món, tra cứu đơn hàng, hoặc trả lời về giờ mở cửa, giao hàng, thanh toán.',
}

/** hiển thị **đậm** (phòng khi AI vẫn trả markdown) và bỏ dấu đầu dòng markdown; còn lại là chữ thường */
function richText(s: string) {
  return s.replace(/^\s*[-*]\s+/gm, '• ').split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : part)
}

/** Bong bóng chat ở góc trang khách: hỏi món, gợi ý món (thêm vào giỏ ngay), tra đơn theo mã, câu hỏi thường gặp. */
export function ChatWidget({ lifted }: { lifted?: boolean }) {
  const { message } = App.useApp()
  const qc = useQueryClient()
  const { chatSession, setChatSession } = useGuestStore()
  const { add } = useCart()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const bodyRef = useRef<HTMLDivElement>(null)
  const key = ['chat', chatSession]

  const { data } = useQuery({ queryKey: key, enabled: open, queryFn: () => chatbotApi.history(chatSession), staleTime: 60_000 })
  const messages = data?.messages ?? []

  const send = useMutation({
    mutationFn: (msg: string) => chatbotApi.send(chatSession, msg),
    onMutate: (msg) => {
      // hiện ngay tin của khách trong lúc chờ bot
      qc.setQueryData<ChatHistory>(key, (h) => ({
        ...(h ?? { mode: 'FAQ', suggestions: [] }), messages: [...(h?.messages ?? []),
          { id: -Date.now(), role: 'USER', content: msg, createdAt: new Date().toISOString(), coffees: [] }],
      }))
    },
    onSuccess: (r) => {
      const prev = qc.getQueryData<ChatHistory>(key)
      if (r.sessionCode !== chatSession) setChatSession(r.sessionCode)
      qc.setQueryData<ChatHistory>(['chat', r.sessionCode], {
        ...(prev ?? { suggestions: [] }), sessionCode: r.sessionCode, mode: r.mode,
        messages: [...(prev?.messages ?? []), r.reply],
      })
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: key })
      message.error(errorMessage(e))
    },
  })
  /** 👍 / 👎: bấm lại lần nữa để bỏ đánh giá */
  const rate = (m: ChatItem, value: 1 | -1) => {
    if (!chatSession) return
    const next = m.rating === value ? null : value
    qc.setQueryData<ChatHistory>(key, (h) => h && { ...h, messages: h.messages.map((x) => (x.id === m.id ? { ...x, rating: next } : x)) })
    chatbotApi.rate(m.id, chatSession, next).catch(() => qc.invalidateQueries({ queryKey: key }))
  }
  /** thêm món bot gợi ý vào giỏ, báo server để đo tỉ lệ chuyển đổi */
  const addFromChat = (m: ChatItem, coffeeId: number, name: string) =>
    add.mutate({ coffeeId, quantity: 1 }, {
      onSuccess: () => {
        message.success(`Đã thêm ${name} vào giỏ`)
        if (chatSession && m.id > 0) chatbotApi.added(m.id, chatSession, useGuestStore.getState().cartCode).catch(() => undefined)
      },
    })

  const clear = useMutation({
    mutationFn: async () => { if (chatSession) await chatbotApi.clear(chatSession) },
    onSuccess: () => { setChatSession(null); qc.removeQueries({ queryKey: ['chat'] }) },
  })

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, send.isPending, open])

  const submit = (v: string) => {
    const msg = v.trim()
    if (!msg || send.isPending) return
    setText('')
    send.mutate(msg)
  }

  if (!open) {
    return (
      <button className={`g-chat-fab${lifted ? ' is-lifted' : ''}`} onClick={() => setOpen(true)} aria-label="Mở chat với Coffeeholic">
        <MessageOutlined /> <span className="g-hide-sm">Hỏi Coffeeholic</span>
      </button>
    )
  }

  return (
    <div className={`g-chat${lifted ? ' is-lifted' : ''}`} role="dialog" aria-label="Chat với Coffeeholic">
      <div className="g-chat-head">
        <div>
          <b>Trợ lý Coffeeholic</b>
          <div className="g-chat-sub">{data?.mode === 'AI' ? 'Trả lời tự động bằng AI · có thể nhầm, hãy kiểm tra lại' : 'Trả lời tự động'}</div>
        </div>
        <div>
          {messages.length > 0 && (
            <Popconfirm title="Xóa lịch sử chat?" okText="Xóa" cancelText="Không" onConfirm={() => clear.mutate()}>
              <Tooltip title="Xóa lịch sử chat"><Button type="text" size="small" icon={<DeleteOutlined />} /></Tooltip>
            </Popconfirm>
          )}
          <Button type="text" size="small" icon={<CloseOutlined />} onClick={() => setOpen(false)} aria-label="Đóng chat" />
        </div>
      </div>

      <div className="g-chat-body" ref={bodyRef}>
        {[WELCOME, ...messages].map((m) => (
          <div key={m.id} className={`g-chat-msg ${m.role === 'USER' ? 'is-user' : 'is-bot'}`}>
            <div className="g-chat-bubble">{richText(m.content)}</div>
            {m.order && (
              <Link to={`/order/${m.order.orderCode}`} className="g-chat-order" onClick={() => setOpen(false)}>
                <b>{m.order.orderCode}</b> · {m.order.statusText}
                <div>{m.order.summary}</div>
                <div><b>{money(m.order.totalAmount)}</b> · Xem đơn →</div>
              </Link>
            )}
            {m.coffees.length > 0 && (
              <div className="g-chat-coffees">
                {m.coffees.map((c) => (
                  <div key={c.id} className="g-chat-coffee">
                    <img src={photoSrc(c.imageUrl)} alt="" />
                    <div className="g-chat-coffee-info">
                      <div className="g-chat-coffee-name">{c.name}</div>
                      <div>
                        {c.salePrice != null && c.salePrice < c.price
                          ? <><b>{money(c.salePrice)}</b> <s>{money(c.price)}</s></>
                          : <b>{money(c.price)}</b>}
                      </div>
                    </div>
                    <Button size="small" type="primary" shape="circle" icon={<PlusOutlined />} disabled={!c.available}
                      aria-label={`Thêm ${c.name} vào giỏ`}
                      onClick={() => addFromChat(m, c.id, c.name)} />
                  </div>
                ))}
              </div>
            )}
            {m.role === 'BOT' && m.id > 0 && (
              <div className="g-chat-rate">
                <Tooltip title="Hữu ích"><button aria-label="Hữu ích" className={m.rating === 1 ? 'is-on' : ''} onClick={() => rate(m, 1)}>
                  {m.rating === 1 ? <LikeFilled /> : <LikeOutlined />}</button></Tooltip>
                <Tooltip title="Chưa hữu ích"><button aria-label="Chưa hữu ích" className={m.rating === -1 ? 'is-on' : ''} onClick={() => rate(m, -1)}>
                  {m.rating === -1 ? <DislikeFilled /> : <DislikeOutlined />}</button></Tooltip>
              </div>
            )}
          </div>
        ))}
        {send.isPending && <div className="g-chat-msg is-bot"><div className="g-chat-bubble g-chat-typing"><span /><span /><span /></div></div>}
      </div>

      {messages.length === 0 && !!data?.suggestions.length && (
        <div className="g-chat-suggest">
          {data.suggestions.map((s) => <button key={s} onClick={() => submit(s)}>{s}</button>)}
        </div>
      )}
      <div className="g-chat-input">
        <Input.TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder="Hỏi món, gửi mã đơn…" maxLength={500}
          autoSize={{ minRows: 1, maxRows: 4 }}
          onPressEnter={(e) => { if (!e.shiftKey) { e.preventDefault(); submit(text) } }} />
        <Button type="primary" shape="circle" icon={<SendOutlined />} loading={send.isPending} onClick={() => submit(text)} aria-label="Gửi" />
      </div>
    </div>
  )
}

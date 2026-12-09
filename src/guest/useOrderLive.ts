import { useEffect, useState } from 'react'
import { Client } from '@stomp/stompjs'
import SockJS from 'sockjs-client'

/**
 * Theo dõi đơn realtime: nghe /topic/order/{mã đơn} của app-core (STOMP qua SockJS, không cần đăng nhập) và gọi
 * {@code onChange} khi đơn đổi trạng thái. Trả về true khi đang kết nối. Không có VITE_WS_URL / mất kết nối thì
 * trang vẫn tự tải lại định kỳ.
 */
export function useOrderLive(code: string, enabled: boolean, onChange: (status: string) => void) {
  const [live, setLive] = useState(false)
  useEffect(() => {
    const url = import.meta.env.VITE_WS_URL
    if (!enabled || !code || !url) return
    const client = new Client({
      webSocketFactory: () => new SockJS(url) as unknown as WebSocket,
      reconnectDelay: 5000,
      onConnect: () => {
        setLive(true)
        client.subscribe(`/topic/order/${code}`, (m) => {
          try { onChange(JSON.parse(m.body).status) } catch { onChange('') }
        })
      },
      onWebSocketClose: () => setLive(false),
    })
    client.activate()
    return () => { setLive(false); void client.deactivate() }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onChange đổi mỗi lần render; chỉ kết nối lại khi đổi mã đơn
  }, [code, enabled])
  return live
}

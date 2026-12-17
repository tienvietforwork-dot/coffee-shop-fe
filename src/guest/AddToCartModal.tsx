import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { message, Modal } from 'antd'
import { CheckCircleFilled, CloseOutlined, MinusOutlined, PlusOutlined, ShoppingCartOutlined } from '@ant-design/icons'
import type { MenuCoffee } from '@/api/types'
import { money, photoSrc } from '@/lib/format'
import { useCart } from './useCart'
import { flyToCart } from '@/lib/flyToCart'
import { ProductSuggestions } from './ProductSuggestions'
import { recommendationApi } from '@/api/recommendation'
import type { SuggestionTracking } from './suggestionTracking'
import { useGuestStore } from '@/store/guestStore'
import { merchandisingApi, type Bundle, type PlacementTracking } from '@/api/merchandising'
import { BundleCard, BundleModal } from './ComboCards'

/** The backend validates availability and final pricing when the guest adds a coffee. */
export function AddToCartModal({ coffee, onClose, placementAttribution }: { coffee: MenuCoffee | null; onClose: () => void; placementAttribution?: PlacementTracking | null }) {
  const [qty, setQty] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [related, setRelated] = useState<MenuCoffee | null>(null)
  const [relatedTracking, setRelatedTracking] = useState<SuggestionTracking[]>([])
  const [pickedBundle, setPickedBundle] = useState<Bundle | null>(null)
  const comboSuggestions = useQuery({
    queryKey: ['coffee-combo-suggestions', coffee?.id],
    queryFn: () => merchandisingApi.bundleRecommendations(coffee!.id),
    enabled: Boolean(coffee?.available),
  })
  const { add, lines } = useCart()
  const addRecommendationAttributions = useGuestStore(s => s.addRecommendationAttributions)
  const addPlacementAttributions = useGuestStore(s => s.addPlacementAttributions)

  useEffect(() => {
    if (coffee) { setQty(1); setRelated(null); setRelatedTracking([]) }
  }, [coffee])

  if (!coffee) return null
  const unit = coffee.salePrice != null && coffee.salePrice < coffee.price ? coffee.salePrice : coffee.price
  const max = 99 // no stock cap: the shop does not track inventory

  const submit = async () => {
    if (submitting || add.isPending) return
    if (!coffee.available || qty < 1 || qty > max) {
      message.error('Số lượng hoặc tình trạng món không hợp lệ')
      return
    }
    setSubmitting(true)
    try {
      const cart = await add.mutateAsync({ coffeeId: coffee.id, quantity: qty })
      if (placementAttribution?.coffeeId === coffee.id) addPlacementAttributions(cart.sessionCode, [placementAttribution])
      flyToCart(document.querySelector('.g-modal-img'), photoSrc(coffee.imageUrl))
      onClose()
    } catch {
      // useCart.onError shows the backend error; keep the dialog for adjustment/retry.
    } finally {
      setSubmitting(false)
    }
  }

  const addSuggested = async () => {
    if (!related || add.isPending || !related.available) return
    try {
      const cart = await add.mutateAsync({ coffeeId: related.id, quantity: 1 })
      addRecommendationAttributions(cart.sessionCode, relatedTracking
        .filter(item => item.source === 'recommendation' && item.coffeeId === related.id)
        .map(({ ruleId, coffeeId, impressionId }) => ({ ruleId, coffeeId, impressionId })))
      for (const item of relatedTracking) {
        if (item.source === 'recommendation' && item.coffeeId === related.id) {
          recommendationApi.event(item.ruleId, related.id, item.impressionId, 'ADD_TO_CART', item.variant ?? 'A').catch(() => {})
        }
      }
      setRelated(null)
      setRelatedTracking([])
    } catch {
      // Error already shown by useCart; keep the selected suggestion for retry.
    }
  }

  return (
    <>
    <Modal open onCancel={onClose} footer={null} width={460} className="g-modal" centered destroyOnHidden>
      <img className="g-modal-img" src={photoSrc(coffee.imageUrl)} alt={coffee.name} />
      <div className="g-modal-body">
        <h3>{coffee.name}</h3>
        {coffee.description && <p className="g-muted">{coffee.description}</p>}
        <div className="g-modal-foot">
          <div className="g-stepper">
            <button onClick={() => setQty(q => Math.max(1, q - 1))} aria-label="Giảm"><MinusOutlined /></button>
            <span>{qty}</span>
            <button onClick={() => setQty(q => Math.min(max, q + 1))} disabled={qty >= max} aria-label="Tăng"><PlusOutlined /></button>
          </div>
          <button className="g-cta g-cta-block" onClick={submit} disabled={!coffee.available || qty > max || submitting || add.isPending}>
            {submitting || add.isPending ? 'Đang thêm…' : !coffee.available ? 'Đã hết món' : `Thêm vào giỏ · ${money(unit * qty)}`}
          </button>
        </div>
        <ProductSuggestions anchor={coffee} excludeCoffeeIds={[...new Set(lines.map(line => line.coffeeId))]} onPick={(pick, tracking) => { setRelated(pick); setRelatedTracking(tracking) }} />
        {!!comboSuggestions.data?.length && <section className="upsell-guest" aria-label="Combo có món đang xem">
          <div className="upsell-guest-heading"><span className="upsell-kicker">COMBO LIÊN QUAN</span><strong>Mua {coffee.name} trong combo</strong><p>Combo đang bán có món này.</p></div>
          <div className="g-grid">{comboSuggestions.data.map(bundle => <BundleCard key={bundle.id} bundle={bundle} onOpen={() => setPickedBundle(bundle)} />)}</div>
        </section>}
      </div>
      {related && <div className="g-suggestion-selection">
        <div className="g-suggestion-selection-head"><CheckCircleFilled /> Đã chọn món gợi ý</div>
        <div className="g-suggestion-selection-product">
          <img src={photoSrc(related.imageUrl)} alt="" />
          <span><strong>{related.name}</strong><small>1 ly · {money(related.price)}</small></span>
          <button type="button" className="g-suggestion-dismiss" aria-label="Bỏ chọn món gợi ý" title="Bỏ chọn"
            onClick={() => { setRelated(null); setRelatedTracking([]) }}><CloseOutlined /></button>
        </div>
        <button type="button" className="g-suggestion-add" onClick={() => void addSuggested()} disabled={add.isPending || !related.available}>
          <ShoppingCartOutlined /> {add.isPending ? 'Đang thêm món…' : `Thêm món gợi ý · ${money(related.price)}`}
        </button>
      </div>}
    </Modal>
    <BundleModal bundle={pickedBundle} onClose={() => setPickedBundle(null)} />
    </>
  )
}

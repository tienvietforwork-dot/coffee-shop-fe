import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { recommendationApi } from '@/api/recommendation'
import type { MenuCoffee } from '@/api/types'
import { money, photoSrc } from '@/lib/format'
import type { SuggestionTracking } from './suggestionTracking'

type Suggestion = {
  coffee: MenuCoffee
  tracking: SuggestionTracking[]
}

/** Customer-facing suggestions use only explicitly selected source-to-target rules. */
export function ProductSuggestions({
  anchor,
  excludeCoffeeIds = [],
  onPick,
}: {
  anchor: MenuCoffee
  excludeCoffeeIds?: number[]
  onPick: (coffee: MenuCoffee, tracking: SuggestionTracking[]) => void
}) {
  const excludedKey = [...new Set([...excludeCoffeeIds, anchor.id])].sort((a,b) => a-b).join(',')
  const excluded = excludedKey ? excludedKey.split(',').map(Number) : []
  const { data: contextualSuggestions = [] } = useQuery({
    queryKey: ['recommendation', anchor.id, excludedKey],
    queryFn: () => anchor.available ? recommendationApi.suggestions(anchor.id, excluded) : recommendationApi.substitutes(anchor.id, excluded),
  })
  const isSubstitution = !anchor.available
  const impressionId = useMemo(() => crypto.randomUUID(), [anchor.id])

  useEffect(() => {
    for (const rule of contextualSuggestions) {
      if (rule.ruleId != null) recommendationApi.event(rule.ruleId, rule.coffeeId, impressionId, 'IMPRESSION', rule.variant).catch(() => {})
    }
  }, [contextualSuggestions, impressionId])

  const suggestions = useMemo(() => {
    const byCoffee = new Map<number, Suggestion>()
    for (const rule of contextualSuggestions) {
      const coffee: MenuCoffee = {
        id: rule.coffeeId,
        name: rule.coffeeName,
        price: Number(rule.price),
        description: rule.description ?? undefined,
        imageUrl: rule.imageUrl ?? undefined,
        available: true,
      }
      const tracking: SuggestionTracking[] = rule.ruleId == null ? [] : [{ source: 'recommendation', ruleId: rule.ruleId, coffeeId: coffee.id, impressionId, variant: rule.variant }]
      const current = byCoffee.get(coffee.id)
      if (current) {
        current.tracking.push(...tracking)
        if (!current.coffee.description && coffee.description) current.coffee.description = coffee.description
        if (!current.coffee.imageUrl && coffee.imageUrl) current.coffee.imageUrl = coffee.imageUrl
      } else byCoffee.set(coffee.id, { coffee, tracking })
    }
    return [...byCoffee.values()].filter(item => item.coffee.id !== anchor.id)
  }, [anchor.id, contextualSuggestions, impressionId])

  if (!suggestions.length) return null

  return <section className="upsell-guest" aria-label="Gợi ý sản phẩm">
    <div className="upsell-guest-heading">
      <span className="upsell-kicker">{isSubstitution ? 'SẢN PHẨM THAY THẾ' : 'GỢI Ý SẢN PHẨM'}</span>
      <strong>{isSubstitution ? 'Món này hiện không khả dụng' : 'Sản phẩm được giới thiệu'}</strong>
      <p>{isSubstitution ? 'Chọn món cùng danh mục đang bán để tiếp tục đặt hàng.' : 'Tham khảo thêm các món đang bán trong thực đơn.'}</p>
    </div>
    <div className="upsell-suggestion-list">
      {suggestions.map(({ coffee, tracking }) => <article key={coffee.id}>
        <button type="button" className="upsell-suggestion-card" aria-label={`Chọn gợi ý ${coffee.name}`} onClick={() => {
          for (const item of tracking) {
            if (item.source === 'recommendation') recommendationApi.event(item.ruleId, item.coffeeId, item.impressionId, 'CLICK', item.variant ?? 'A').catch(() => {})
          }
          onPick(coffee, tracking)
        }}>
        <img className="upsell-suggestion-photo" src={photoSrc(coffee.imageUrl)} alt={coffee.name} loading="lazy" />
        <span className="upsell-suggestion-copy">
          <small className="upsell-suggestion-label">{isSubstitution ? 'MÓN THAY THẾ' : 'SẢN PHẨM GỢI Ý'}</small>
          <strong>{coffee.name}</strong>
          {coffee.description && <span className="upsell-suggestion-description">{coffee.description}</span>}
          <span className="upsell-suggestion-description">{contextualSuggestions.find(item => item.coffeeId === coffee.id)?.reason}</span>
          <span className="upsell-suggestion-price">{money(coffee.price)}</span>
        </span>
        <span className="upsell-action-link">Chọn món <b aria-hidden="true">+</b></span>
        </button>
        {tracking.map(item => <span key={`${item.ruleId}-${item.impressionId}`} className="upsell-suggestion-feedback">
          <button type="button" aria-label="Gợi ý hữu ích" onClick={() => recommendationApi.event(item.ruleId,item.coffeeId,item.impressionId,'SATISFIED',item.variant??'A').catch(()=>{})}>👍</button>
          <button type="button" aria-label="Gợi ý chưa phù hợp" onClick={() => recommendationApi.event(item.ruleId,item.coffeeId,item.impressionId,'NOT_SATISFIED',item.variant??'A').catch(()=>{})}>👎</button>
        </span>)}
      </article>)}
    </div>
  </section>
}

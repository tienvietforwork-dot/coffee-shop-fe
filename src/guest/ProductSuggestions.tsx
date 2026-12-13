import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { recommendationApi } from '@/api/recommendation'
import { upsellApi } from '@/api/upsell'
import type { MenuCoffee } from '@/api/types'
import { money, photoSrc } from '@/lib/format'
import type { SuggestionTracking } from './suggestionTracking'

type Suggestion = {
  coffee: MenuCoffee
  tracking: SuggestionTracking[]
}

/** One customer-facing suggestion area backed by the current manual and contextual rules. */
export function ProductSuggestions({
  anchor,
  onPick,
}: {
  anchor: MenuCoffee
  onPick: (coffee: MenuCoffee, tracking: SuggestionTracking[]) => void
}) {
  const { data: pairSuggestions = [] } = useQuery({
    queryKey: ['upsell', anchor.id],
    queryFn: () => upsellApi.suggestions(anchor.id),
  })
  const { data: contextualSuggestions = [] } = useQuery({
    queryKey: ['recommendation', anchor.id],
    queryFn: () => recommendationApi.suggestions(anchor.id),
  })
  const impressionId = useMemo(() => `${anchor.id}-${crypto.randomUUID()}`, [anchor.id])

  useEffect(() => {
    for (const rule of pairSuggestions) upsellApi.event(rule.id, impressionId, 'IMPRESSION').catch(() => {})
    for (const rule of contextualSuggestions) {
      recommendationApi.event(rule.ruleId, rule.coffeeId, impressionId, 'IMPRESSION').catch(() => {})
    }
  }, [pairSuggestions, contextualSuggestions, impressionId])

  const suggestions = useMemo(() => {
    const byCoffee = new Map<number, Suggestion>()
    for (const rule of pairSuggestions) {
      const coffee: MenuCoffee = {
        id: rule.upgradeCoffeeId,
        name: rule.upgradeName,
        price: Number(rule.upgradePrice),
        description: rule.description,
        imageUrl: rule.imageUrl,
        available: true,
      }
      const tracking: SuggestionTracking = { source: 'upsell', ruleId: rule.id, coffeeId: coffee.id, impressionId }
      const current = byCoffee.get(coffee.id)
      if (current) current.tracking.push(tracking)
      else byCoffee.set(coffee.id, { coffee, tracking: [tracking] })
    }
    for (const rule of contextualSuggestions) {
      const coffee: MenuCoffee = {
        id: rule.coffeeId,
        name: rule.coffeeName,
        price: Number(rule.price),
        description: rule.description ?? undefined,
        imageUrl: rule.imageUrl ?? undefined,
        available: true,
      }
      const tracking: SuggestionTracking = { source: 'recommendation', ruleId: rule.ruleId, coffeeId: coffee.id, impressionId }
      const current = byCoffee.get(coffee.id)
      if (current) {
        current.tracking.push(tracking)
        if (!current.coffee.description && coffee.description) current.coffee.description = coffee.description
        if (!current.coffee.imageUrl && coffee.imageUrl) current.coffee.imageUrl = coffee.imageUrl
      } else byCoffee.set(coffee.id, { coffee, tracking: [tracking] })
    }
    return [...byCoffee.values()].filter(item => item.coffee.id !== anchor.id)
  }, [anchor.id, contextualSuggestions, impressionId, pairSuggestions])

  if (!suggestions.length) return null

  return <section className="upsell-guest" aria-label="Gợi ý sản phẩm">
    <div className="upsell-guest-heading">
      <span className="upsell-kicker">GỢI Ý SẢN PHẨM</span>
      <strong>Sản phẩm được giới thiệu</strong>
      <p>Tham khảo thêm các món đang bán trong thực đơn.</p>
    </div>
    <div className="upsell-suggestion-list">
      {suggestions.map(({ coffee, tracking }) => <button
        type="button"
        key={coffee.id}
        className="upsell-suggestion-card"
        aria-label={`Chọn gợi ý ${coffee.name}`}
        onClick={() => {
          for (const item of tracking) {
            if (item.source === 'recommendation') recommendationApi.event(item.ruleId, item.coffeeId, item.impressionId, 'CLICK').catch(() => {})
          }
          onPick(coffee, tracking)
        }}
      >
        <img className="upsell-suggestion-photo" src={photoSrc(coffee.imageUrl)} alt={coffee.name} loading="lazy" />
        <span className="upsell-suggestion-copy">
          <small className="upsell-suggestion-label">SẢN PHẨM GỢI Ý</small>
          <strong>{coffee.name}</strong>
          {coffee.description && <span className="upsell-suggestion-description">{coffee.description}</span>}
          <span className="upsell-suggestion-price">{money(coffee.price)}</span>
        </span>
        <span className="upsell-action-link">Chọn món <b aria-hidden="true">+</b></span>
      </button>)}
    </div>
  </section>
}

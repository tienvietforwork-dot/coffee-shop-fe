import apiClient from './client'
export type RecommendationType='PRODUCT'
export type RecommendationStrategy='MANUAL'|'BEST_SELLER'|'NEW_ARRIVAL'|'SIMILAR'|'BOUGHT_TOGETHER'
export type RecommendationRule={id:number;name:string;type:RecommendationType;anchorCoffeeId:number;anchorName:string;targetCoffeeId:number|null;targetName:string|null;targetCoffeeIds?:number[];targetNames?:string[];variantBCoffeeId?:number|null;variantBCoffeeName?:string|null;strategy:RecommendationStrategy;abTestEnabled:boolean;variantBStrategy:RecommendationStrategy;priority:number;status:string;visibleNow?:boolean;impressions:number;clicks:number;addToCart:number;satisfied:number;notSatisfied:number;attributedOrders:number;attributedUnits:number;attributedRevenue:number;conversionRate:number;effectivenessStatus:'INSUFFICIENT_DATA'|'REVIEW'|'HEALTHY';effectivenessReason:string;maxImpressionsPerVisitor:number;exposureWindowHours:number;excludedCoffeeIds:number[]}
export type RecommendationPayload={name:string;type:RecommendationType;anchorCoffeeId:number;targetCoffeeId:number|null;targetCoffeeIds?:number[];priority:number;strategy:RecommendationStrategy;abTestEnabled:boolean;variantBStrategy:RecommendationStrategy;variantBCoffeeId:number|null;maxImpressionsPerVisitor:number;exposureWindowHours:number;excludedCoffeeIds:number[]}
export type RecommendationItem={ruleId:number|null;coffeeId:number;coffeeName:string;price:number;imageUrl?:string|null;description?:string|null;reason:string;priority:number;variant:'A'|'B';source?:'RECOMMENDATION'|'SUBSTITUTE'}
const base='/stats/recommendation'
const visitorKey='coffeeholic-recommendation-visitor'
const visitorId=()=>{let value=localStorage.getItem(visitorKey);if(!value){value=crypto.randomUUID();localStorage.setItem(visitorKey,value)}return value}
export const recommendationVisitorId=visitorId
export const recommendationApi={
 rules:async()=>(await apiClient.get<RecommendationRule[]>(`${base}/rules`)).data,
 create:async(x:RecommendationPayload)=>(await apiClient.post(`${base}/rules`,x)).data,
 update:async(id:number,x:RecommendationPayload)=>(await apiClient.put(`${base}/rules/${id}`,x)).data,
 activate:async(id:number)=>(await apiClient.post(`${base}/rules/${id}/activate`)).data,
 pause:async(id:number)=>(await apiClient.post(`${base}/rules/${id}/pause`)).data,
 remove:async(id:number)=>(await apiClient.delete(`${base}/rules/${id}`)).data,
 preview:async(id:number,anchorCoffeeId:number)=>(await apiClient.get<RecommendationItem[]>(`${base}/rules/${id}/preview`,{params:{anchorCoffeeId}})).data,
 analytics:async(id:number)=>(await apiClient.get<RecommendationRule&{clickThroughRate:number;purchasesTracked:boolean;note:string}>(`${base}/rules/${id}/analytics`)).data,
 suggestions:async(anchorCoffeeId:number,excludeCoffeeIds:number[] = [])=>{
  return (await apiClient.get<RecommendationItem[]>('/stats/public/merchandising/recommendation',{params:{anchorCoffeeId,visitorId:visitorId(),excludeCoffeeIds,limit:12}})).data
 },
 substitutes:async(anchorCoffeeId:number,excludeCoffeeIds:number[] = [])=>(await apiClient.get<RecommendationItem[]>('/stats/public/merchandising/substitutes',{params:{anchorCoffeeId,excludeCoffeeIds}})).data,
 event:async(ruleId:number,coffeeId:number,impressionId:string,eventType:'IMPRESSION'|'CLICK'|'ADD_TO_CART'|'SATISFIED'|'NOT_SATISFIED',variant:'A'|'B'='A')=>apiClient.post('/stats/public/merchandising/recommendation/events',{ruleId,coffeeId,impressionId,eventType,variant,visitorId:visitorId()})
}

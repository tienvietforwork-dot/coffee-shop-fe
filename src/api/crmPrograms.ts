import crmClient from './crmClient'

export type Campaign = {
  id:number; name:string; campaign_type:'CAMPAIGN'|'JOURNEY'; status:string; group_id:number|null
  channel:'EMAIL'|'SMS'|'ZALO'|'IN_APP'
  subject:string; content:string; offer_text?:string; variant_a_content?:string; variant_b_content?:string; ab_test:boolean
  budget:number; scheduled_at?:string; launched_at?:string; audience_count:number; sent_count:number; failed_count:number
  zalo_template_id?:string; zalo_param_order?:string
  journey_steps?:{stepNo?:number;delayHours:number;subject?:string;content:string}[]
}
export type MessageTemplate = { id:number; name:string; channel:string; subject?:string; content:string; description?:string; active:boolean }
export const crmProgramsApi = {
  campaigns: () => crmClient.get<Campaign[]>('/campaigns').then(r=>r.data),
  deliveryMode: () => crmClient.get<{mode:string;automaticChannels:string[]}>('/campaigns/delivery-mode').then(r=>r.data),
  saveCampaign: (body:Record<string,unknown>, id?:number) => (id?crmClient.put<Campaign>(`/campaigns/${id}`,body):crmClient.post<Campaign>('/campaigns',body)).then(r=>r.data),
  deleteCampaign: (id:number) => crmClient.delete(`/campaigns/${id}`),
  launchCampaign: (id:number,journey=false) => crmClient.post<Campaign>(journey?`/campaigns/journeys/${id}/run`:`/campaigns/${id}/launch`).then(r=>r.data),
  pauseCampaign: (id:number,pause:boolean) => crmClient.post<Campaign>(`/campaigns/${id}/${pause?'pause':'resume'}`).then(r=>r.data),
  campaignReport: (id:number) => crmClient.get(`/campaigns/${id}/report`).then(r=>r.data),
  deliveries: (id:number) => crmClient.get<any[]>(`/campaigns/${id}/deliveries`).then(r=>r.data),
  updateDelivery: (id:number,status:'SENT'|'FAILED',error?:string) => crmClient.patch(`/campaigns/deliveries/${id}`,{status,error}).then(r=>r.data),
  retryDelivery: (id:number) => crmClient.post(`/campaigns/deliveries/${id}/retry`).then(r=>r.data),
  recordEvent: (id:number,eventType:'OPEN'|'CLICK'|'CONVERSION',revenue=0) => crmClient.post(`/campaigns/deliveries/${id}/events`,{eventType,revenue}).then(r=>r.data),
  consentHistory: (customerId?:number) => crmClient.get<any[]>('/privacy/consent-history',{params:{customerId}}).then(r=>r.data),
  sendSettings: () => crmClient.get<{maxSends:number;windowDays:number}>('/campaigns/send-settings').then(r=>r.data),
  saveSendSettings: (body:{maxSends:number;windowDays:number}) => crmClient.put('/campaigns/send-settings',body).then(r=>r.data),
  suppressions: () => crmClient.get<any[]>('/campaigns/suppressions').then(r=>r.data),
  addSuppression: (body:{customerId:number;channel:string;reason?:string}) => crmClient.post('/campaigns/suppressions',body).then(r=>r.data),
  removeSuppression: (id:number) => crmClient.delete(`/campaigns/suppressions/${id}`),
  templates: () => crmClient.get<MessageTemplate[]>('/campaigns/templates').then(r=>r.data),
  saveTemplate: (body:Partial<MessageTemplate>,id?:number) => (id?crmClient.put<MessageTemplate>(`/campaigns/templates/${id}`,body):crmClient.post<MessageTemplate>('/campaigns/templates',body)).then(r=>r.data),
  deleteTemplate: (id:number) => crmClient.delete(`/campaigns/templates/${id}`),
  previewTemplate: (body:{subject:string;content:string;fullName?:string;brandName?:string;offer?:string}) => crmClient.post<{subject:string;content:string}>('/campaigns/templates/preview',body).then(r=>r.data),
  myPreferences: () => crmClient.get<any[]>('/customer-portal/notification-preferences').then(r=>r.data),
  savePreference: (body:{channel:string;consent:boolean}) => crmClient.put('/customer-portal/notification-preferences',body).then(r=>r.data),
}

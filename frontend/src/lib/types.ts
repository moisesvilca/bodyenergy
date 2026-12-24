// Contratos de la API (se alinean con los DTOs de BodyEnergy.Application).
export interface MembershipSummary {
  firstName: string
  planName: string
  price: number
  endDate: string
  planId: number
}

export interface StartPaymentResponse {
  checkoutUrl: string
}

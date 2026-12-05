export async function chargeCard({ amountCents, cardNumber, cardholderName } = {}) {
  if (!cardNumber || !cardholderName) {
    return { ok: false, reason: 'PAYMENT_DECLINED' };
  }

  if (String(cardNumber).includes('FAIL')) {
    return { ok: false, reason: 'PAYMENT_DECLINED' };
  }

  return {
    ok: true,
    amountCents,
    cardNumber: '****-****-****-' + String(cardNumber).slice(-4),
    cardholderName,
  };
}

export function createMockPaymentGateway() {
  return {
    async charge(payment) {
      return chargeCard(payment);
    },
  };
}

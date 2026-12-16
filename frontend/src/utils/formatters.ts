export function formatMoney(amount: number | null, currency: string): string {
  if (amount === null || Number.isNaN(amount)) {
    return 'Missing'
  }
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : `${currency} `
  return `${symbol}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

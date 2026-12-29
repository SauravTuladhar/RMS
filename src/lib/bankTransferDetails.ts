const FALLBACK = 'Not yet configured — contact the property directly'

export interface BankTransferDetails {
  bankName: string
  accountName: string
  accountNumber: string
  branch: string
}

export function getBankTransferDetails(): BankTransferDetails {
  return {
    bankName: import.meta.env.VITE_BANK_NAME || FALLBACK,
    accountName: import.meta.env.VITE_BANK_ACCOUNT_NAME || FALLBACK,
    accountNumber: import.meta.env.VITE_BANK_ACCOUNT_NUMBER || FALLBACK,
    branch: import.meta.env.VITE_BANK_BRANCH || FALLBACK,
  }
}

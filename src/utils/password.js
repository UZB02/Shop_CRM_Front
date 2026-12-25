import i18n from '@/i18n'

// Backend qoidasi: kamida 8 belgi va faqat raqamdan iborat bo'lmasin.
// Xato bo'lsa matnini, aks holda null qaytaradi.
export const getPasswordError = (password) => {
    const value = String(password || '')
    if (value.length < 8) return i18n.global.t('password_change.min_length')
    if (/^\d+$/.test(value)) return i18n.global.t('password_change.digits_only')
    return null
}

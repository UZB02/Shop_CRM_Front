// responseType: 'blob' so'rovlarida xato javobi ham Blob bo'lib keladi
const firstMessage = (value) => {
    if (typeof value === 'string') return value
    if (value && typeof value === 'object') return firstMessage(Object.values(value)[0])
    return null
}

export const getBlobErrorMessage = async (error, fallback) => {
    let data = error?.response?.data
    if (data instanceof Blob) {
        try {
            data = JSON.parse(await data.text())
        } catch {
            return fallback
        }
    }
    if (!data || typeof data !== 'object') return fallback
    return firstMessage(data.detail) || firstMessage(data) || fallback
}

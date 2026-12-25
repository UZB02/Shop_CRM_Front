import { ref, computed, watch } from 'vue'
import { salesAPI, customersAPI, customerGroupsAPI } from '@/services/api'
import { getErrorMessage } from '@/services/axios'
import { useToast } from 'primevue/usetoast'
import { useSettingsStore } from '@/store/settings'
import { round2 } from '@/utils/money'

export function useCart() {
    const toast = useToast()

    // --- Multi-Order State & Persistence ---
    const savedOrders = localStorage.getItem('pos_orders')
    const orders = ref(
        savedOrders
            ? JSON.parse(savedOrders)
            : [{ id: Date.now(), name: 'Savat 1', cart: [], selectedCustomer: null, discountAmount: 0 }]
    )

    const savedActiveIndex = localStorage.getItem('pos_active_order_index')
    const activeOrderIndex = ref(savedActiveIndex ? parseInt(savedActiveIndex) : 0)

    // Sync to localStorage
    watch(orders, (newOrders) => {
        localStorage.setItem('pos_orders', JSON.stringify(newOrders))
    }, { deep: true })

    watch(activeOrderIndex, (newIndex) => {
        localStorage.setItem('pos_active_order_index', newIndex.toString())
    })

    const activeOrder = computed(() => orders.value[activeOrderIndex.value] || orders.value[0])

    // Computed aliases for backward compatibility
    const cart = computed({
        get: () => activeOrder.value.cart,
        set: (val) => { activeOrder.value.cart = val }
    })
    const selectedCustomer = computed({
        get: () => activeOrder.value.selectedCustomer,
        set: (val) => { activeOrder.value.selectedCustomer = val }
    })
    const discountAmount = computed({
        get: () => activeOrder.value.discountAmount,
        set: (val) => { activeOrder.value.discountAmount = val }
    })

    const customers = ref([])
    const customerGroups = ref([])

    const fetchCustomerGroups = async () => {
        try {
            const res = await customerGroupsAPI.getAll()
            customerGroups.value = res.data.results || res.data
        } catch (error) {
            console.error('Error fetching customer groups:', error)
        }
    }

    // --- Order Tab Management ---
    const createNewOrder = () => {
        // Mavjud nomlardan eng katta raqamni topib +1 qilamiz
        // (o'chirganda qayta nomlamaymiz, shuning uchun teshik qolishi mumkin)
        const maxNum = orders.value.reduce((max, o) => {
            const m = o.name?.match(/(\d+)$/)
            return m ? Math.max(max, parseInt(m[1])) : max
        }, 0)
        orders.value.push({
            id: Date.now(),
            name: `Savat ${maxNum + 1}`,
            cart: [],
            selectedCustomer: null,
            discountAmount: 0
        })
        activeOrderIndex.value = orders.value.length - 1
    }

    const switchOrder = (index) => {
        if (index >= 0 && index < orders.value.length) {
            activeOrderIndex.value = index
        }
    }

    const removeOrder = (index) => {
        if (orders.value.length <= 1) {
            clearCart()
            return
        }
        orders.value.splice(index, 1)

        // Faqat bitta savat qolganda uni 'Savat 1' ga o'zgartiramiz.
        // Ko'p savatlar qolganda nomlarini o'zgartirmaymiz — sotuvchi chalkashmasin.
        if (orders.value.length === 1) {
            orders.value[0].name = 'Savat 1'
        }

        if (activeOrderIndex.value >= orders.value.length) {
            activeOrderIndex.value = orders.value.length - 1
        }
    }

    // --- Cart CRUD ---
    const addToCart = (product, selectedTur = null) => {
        // Support both direct tur selection and scanned products with tur_id
        const tId = selectedTur?.id || product.tur_id || null
        const tName = selectedTur?.name || product.tur_name || null
        const tColor = selectedTur?.color || product.tur_color || null

        const cartItemId = tId ? `${product.id}-${tId}` : `${product.id}`
        const existing = cart.value.find(item => item.cartItemId === cartItemId)
        
        // Stock source: if tur is selected, use its quantity, else use product.quantity
        // (For scans, product.quantity is usually the tur's quantity)
        const availableStock = selectedTur ? selectedTur.quantity : product.quantity

        if (existing) {
            if (availableStock === undefined || existing.qty < availableStock) {
                existing.qty++
            } else {
                toast.add({
                    severity: 'warn',
                    summary: 'Limit',
                    detail: 'Omborda yetarli mahsulot yo\'q',
                    life: 2000
                })
            }
        } else {
            const effectivePrice = selectedTur 
                ? selectedTur.effective_price 
                : (product.active_promotion?.discounted_price || product.sale_price || product.price || 0)
            
            cart.value.push({
                ...product,
                cartItemId,
                tur_id: tId,
                tur_name: tName,
                tur_color: tColor,
                sale_price: effectivePrice,
                original_sale_price: effectivePrice,
                qty: 1,
                item_discount_pct: 0,
                stock_available: availableStock
            })
        }
    }
    const removeFromCart = (cartItemId) => {
        const index = cart.value.findIndex(item => item.cartItemId === cartItemId)
        if (index !== -1) cart.value.splice(index, 1)
    }

    const updateQty = (cartItemId, qty) => {
        const item = cart.value.find(item => item.cartItemId === cartItemId)
        if (item) {
            let newQty = Math.max(0, qty)
            if (item.stock_available !== undefined && newQty > item.stock_available) {
                newQty = item.stock_available
                toast.add({
                    severity: 'warn',
                    summary: 'Limit',
                    detail: `Omborda faqat ${item.stock_available} dona mavjud`,
                    life: 2000
                })
            }
            item.qty = newQty
        }
    }

    const updateItemDiscount = (cartItemId, pct) => {
        const item = cart.value.find(item => item.cartItemId === cartItemId)
        if (item) item.item_discount_pct = Math.min(100, Math.max(0, pct))
    }

    const updateItemPrice = (cartItemId, newPrice) => {
        const item = cart.value.find(item => item.cartItemId === cartItemId)
        if (item) {
            const price = Math.max(0, parseFloat(newPrice) || 0)
            const settingsStore = useSettingsStore()
            const originalPrice = parseFloat(item.original_sale_price || item.price || 0)

            if (!settingsStore.allowPriceMarkup && price > originalPrice) {
                toast.add({
                    severity: 'warn',
                    summary: 'Cheklov',
                    detail: "Narxni katalog narxidan oshirish uchun do'kon sozlamalaridan ruxsat berilgan bo'lishi lozim.",
                    life: 3000
                })
                item.sale_price = originalPrice
            } else {
                item.sale_price = price
            }
        }
    }

    const clearCart = () => {
        activeOrder.value.cart = []
        activeOrder.value.discountAmount = 0
        activeOrder.value.selectedCustomer = null
    }

    // --- Barcode Scan ---
    const posLoading = ref(false)

    const scanAndAdd = async (barcode) => {
        if (!barcode) return
        posLoading.value = true
        try {
            const res = await salesAPI.scanProduct(barcode)
            if (res.data) {
                const { type, tur_required, matched_tur, product } = res.data
                
                // Case: Product requires variant selection but none was matched by barcode
                if (tur_required) {
                    return { needs_tur: true, product }
                }
                
                // Case: Found via variant barcode OR direct product scan that doesn't need variant selection
                if (type === 'tur' && matched_tur) {
                    addToCart(product, matched_tur)
                } else {
                    addToCart(product)
                }
                return true
            }
        } catch (err) {
            toast.add({
                severity: 'warn',
                summary: 'Topilmadi',
                detail: getErrorMessage(err) || "Mahsulot topilmadi yoki omborda yo'q",
                life: 3000
            })
        } finally {
            posLoading.value = false
        }
    }

    // --- Totals ---
    const cartTotals = computed(() => {
        let subtotal = 0
        let itemsDiscountTotal = 0
        
        // Determine cart currency
        let dominantCurrency = null
        let isMixed = false

        cart.value.forEach(item => {
            const price = item.sale_price || item.price || 0
            const itemTotal = round2(price * item.qty)
            const discount = round2((itemTotal * (item.item_discount_pct || 0)) / 100)
            subtotal = round2(subtotal + itemTotal)
            itemsDiscountTotal = round2(itemsDiscountTotal + discount)
            
            const itemCurr = item.currency_code || item.currency
            if (itemCurr) {
                if (dominantCurrency === null) {
                    dominantCurrency = itemCurr
                } else if (dominantCurrency !== itemCurr) {
                    isMixed = true
                }
            }
        })

        const totalAfterItemsDiscount = round2(subtotal - itemsDiscountTotal)
        const finalTotal = Math.max(0, round2(totalAfterItemsDiscount - round2(discountAmount.value)))

        return {
            subtotal,
            itemsDiscountTotal,
            globalDiscount: discountAmount.value || 0,
            totalDiscount: itemsDiscountTotal + (discountAmount.value || 0),
            finalTotal,
            totalQty: cart.value.reduce((acc, item) => acc + item.qty, 0),
            currency: isMixed ? null : dominantCurrency
        }
    })

    // --- Customer ---
    const fetchCustomers = async (query = '') => {
        try {
            const res = await customersAPI.getAll({ search: query, limit: 20 })
            customers.value = res.data.results || res.data
        } catch (error) {
            console.error('Error fetching customers:', error)
        }
    }

    return {
        orders,
        activeOrderIndex,
        activeOrder,
        cart,
        selectedCustomer,
        discountAmount,
        customers,
        customerGroups,
        cartTotals,
        posLoading,
        createNewOrder,
        switchOrder,
        removeOrder,
        addToCart,
        removeFromCart,
        updateQty,
        updateItemDiscount,
        updateItemPrice,
        clearCart,
        scanAndAdd,
        fetchCustomers,
        fetchCustomerGroups
    }
}



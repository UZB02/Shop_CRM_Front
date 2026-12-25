import { ref, onMounted, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { branchesAPI, reportsAPI } from '@/services/api'
import { useToast } from 'primevue/usetoast'
import { toLocalDate } from '@/utils/date'
import { getBlobErrorMessage } from '@/utils/blobError'

export function useBranchDetail() {
    const route = useRoute()
    const router = useRouter()
    const { t } = useI18n()
    const toast = useToast()

    const branch = ref(null)
    const loading = ref(true)
    const tabLoading = ref(false)
    // Initialize activeTab from URL query params (default: 'products')
    const activeTab = ref(route.query.tab || 'products')

    // Refresh only the relevant tab when changed
    watch(activeTab, (tab) => {
        router.replace({
            query: {
                ...route.query,
                tab
            }
        })
        if (tab === 'transfers' || tab === 'incoming') return // These have their own fetch logic
        fetchDetail(tab)
    })

    // Keep activeTab in sync with browser query changes (e.g. back/forward navigation)
    watch(
        () => route.query.tab,
        (newTab) => {
            if (newTab && newTab !== activeTab.value) {
                activeTab.value = newTab
            }
        }
    )

    // Edit State
    const editModalVisible = ref(false)
    const branchForm = ref({})
    const submitted = ref(false)
    const saving = ref(false)

    const tabs = computed(() => [
        { id: 'products', label: t('menu.products') },
        { id: 'workers', label: t('menu.workers') },
        { id: 'transfers', label: t('warehouse.detail.transfers') },
        { id: 'incoming', label: t('warehouse.detail.incoming_history') },
        { id: 'customers', label: t('menu.customers') }
    ])

    const fetchDetail = async (tab = null) => {
        try {
            if (tab) tabLoading.value = true
            else if (!branch.value) loading.value = true

            const res = await branchesAPI.getById(route.params.id, tab ? { tab } : {})

            if (tab && branch.value) {
                // Merge only the specific tab data to keep other tab counts alive
                if (res.data[tab]) {
                    branch.value[tab] = res.data[tab]
                } else {
                    branch.value = res.data
                }
            } else {
                branch.value = res.data
            }
            console.log('Branch API Data:', res.data)
        } catch (err) {
            console.error('Error fetching branch:', err)
            toast.add({
                severity: 'error',
                summary: t('common.error'),
                detail: t('common.error_message'),
                life: 3000
            })
        } finally {
            loading.value = false
            tabLoading.value = false
        }
    }

    const openEditModal = () => {
        branchForm.value = { ...branch.value }
        submitted.value = false
        editModalVisible.value = true
    }

    const handleSave = async (payload = null) => {
        submitted.value = true
        // If payload is passed, use it, otherwise use branchForm.value
        const data = payload && payload.name ? payload : branchForm.value

        if (!data.name?.trim() || !data.phone?.trim() || !data.address?.trim()) return

        saving.value = true
        try {
            const id = branch.value.id || branch.value._id
            await branchesAPI.update(id, data)

            toast.add({
                severity: 'success',
                summary: t('common.success'),
                detail: t('stores.branch_updated'),
                life: 3000
            })

            editModalVisible.value = false
            await fetchDetail()
        } catch (err) {
            console.error('Error updating branch:', err)
            toast.add({
                severity: 'error',
                summary: t('common.error'),
                detail: t('stores.save_error'),
                life: 3000
            })
        } finally {
            saving.value = false
        }
    }

    const exportStocks = async () => {
        if (!branch.value) return
        try {
            const branchId = branch.value.id || branch.value._id
            const res = await reportsAPI.exportStocks({ branch: branchId })
            
            const url = window.URL.createObjectURL(new Blob([res.data]))
            const link = document.createElement('a')
            link.href = url
            link.setAttribute('download', `qoldiqlar_${branch.value.name}_${toLocalDate()}.xlsx`)
            document.body.appendChild(link)
            link.click()
            link.remove()
            window.URL.revokeObjectURL(url)
            
            toast.add({ severity: 'success', summary: t('common.success'), detail: t('reports.export_success'), life: 3000 })
        } catch (error) {
            console.error('Export stocks error:', error)
            toast.add({ severity: 'error', summary: t('common.error'), detail: await getBlobErrorMessage(error, t('reports.errors.export_failed')), life: 4000 })
        }
    }

    onMounted(() => {
        fetchDetail()
    })

    return {
        branch,
        loading,
        tabLoading,
        activeTab,
        tabs,
        editModalVisible,
        branchForm,
        submitted,
        saving,
        fetchDetail,
        openEditModal,
        handleSave,
        exportStocks
    }
}



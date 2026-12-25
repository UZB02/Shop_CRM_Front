import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { shiftsAPI } from '@/services/api'
import { useSettingsStore } from '@/store/settings'
import { useToast } from 'primevue/usetoast'
import { useI18n } from 'vue-i18n'
import { getBlobErrorMessage } from '@/utils/blobError'

export function useShiftDetail() {
  const route = useRoute()
  const { t } = useI18n()
  const toast = useToast()
  const settingsStore = useSettingsStore()
  const loading = ref(true)
  const data = ref(null)

  const paymentMethods = ['cash', 'card', 'mixed', 'debt']

  const methodLabels = {
    cash: 'Naqd pul',
    card: 'Plastik karta',
    mixed: 'Aralash',
    debt: 'Nasiya'
  }

  const dotClasses = {
    cash: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]',
    card: 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]',
    mixed: 'bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.5)]',
    debt: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]'
  }

  const progressClasses = {
    cash: 'bg-emerald-500',
    card: 'bg-blue-500',
    mixed: 'bg-purple-500',
    debt: 'bg-amber-500'
  }

  const loadData = async () => {
    try {
      loading.value = true
      const res = await shiftsAPI.getXReport(route.params.id)
      data.value = res.data
      console.log('📊 X-Report Data:', data.value)
    } catch (error) {
      console.error('Shift detail fetch error:', error)
    } finally {
      loading.value = false
    }
  }

  // Settings dan valyuta dinamik olinadi
  const formatCurrency = (val) => {
    if (!val) return '0'
    const num = parseFloat(val)
    const formatted = new Intl.NumberFormat('uz-UZ', { 
      minimumFractionDigits: 0, 
      maximumFractionDigits: 0 
    }).format(num)
    return `${formatted} ${settingsStore.currency}`
  }

  const calculatePercent = (val) => {
    if (!data.value || !data.value.x_report?.sales_total) return 0
    const total = parseFloat(data.value.x_report.sales_total)
    const current = parseFloat(val)
    if (total === 0 || isNaN(total)) return 0
    return ((current / total) * 100).toFixed(1)
  }

  const handleDownload = async () => {
    try {
      const id = route.params.id
      toast.add({ severity: 'info', summary: t('common.processing'), detail: t('reports.export_started'), life: 2000 })
      
      const response = await shiftsAPI.export(id)
      
      const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const link = document.createElement('a')
      const url = window.URL.createObjectURL(blob)
      link.href = url
      
      // Better filename with branch and date
      const branchName = data.value?.smena?.branch_name?.replace(/\s+/g, '_') || 'Smena'
      const date = data.value?.smena?.start_time?.split(' ')[0] || id
      
      link.download = `Smena_Hisoboti_${branchName}_${date}.xlsx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      
      toast.add({ severity: 'success', summary: t('common.success'), detail: t('reports.export_success'), life: 3000 })
    } catch (error) {
      console.error('Export error:', error)
      toast.add({ severity: 'error', summary: t('common.error'), detail: await getBlobErrorMessage(error, t('reports.errors.export_failed')), life: 4000 })
    }
  }

  onMounted(() => {
    loadData()
  })

  return {
    loading,
    data,
    paymentMethods,
    methodLabels,
    dotClasses,
    progressClasses,
    formatCurrency,
    calculatePercent,
    handleDownload
  }
}



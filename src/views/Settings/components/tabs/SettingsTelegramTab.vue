<template>
  <div v-show="active === 'telegram'" class="settings-section">
    <SectionHeader icon="pi-send" color="text-blue-500">{{ $t('settings.telegram.title') }}</SectionHeader>

    <!-- Plan lock banner -->
    <div v-if="planFeatures.has_telegram === false" class="px-4 py-3">
      <PlanLockBadge :hint="$t('plan.error_telegram')" />
    </div>

    <SettingRow
      v-model="form.telegram_enabled"
      :label="$t('settings.telegram.label')"
      :desc="$t('settings.telegram.desc')"
      :disabled="readonly || !planFeatures.has_telegram"
      :is-dirty="isFieldDirty('telegram_enabled')"
    />
  </div>
</template>

<script setup>
import SettingRow from './SettingRow.vue'
import SectionHeader from './SectionHeader.vue'
import PlanLockBadge from '@/components/PlanLockBadge.vue'

defineProps({
  form: Object,
  active: String,
  readonly: Boolean,
  isFieldDirty: Function,
  planFeatures: { type: Object, default: () => ({}) }
})
</script>



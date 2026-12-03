<template>
	<div class="filter-search">
		<div
			class="filter-search__field"
			role="search"
		>
			<Icon
				icon="search"
				class="filter-search__icon"
			/>
			<input
				v-model="search"
				type="search"
				class="input filter-search__input"
				:placeholder="$t('filters.bar.searchPlaceholder')"
				:aria-label="$t('filters.bar.searchPlaceholder')"
				@keydown.enter.prevent="applySearchNow"
			>
		</div>
		<!-- The original query editor stays available for conditions the filter bar has no control for. -->
		<FilterPopup
			:model-value="modelValue"
			:project-id="projectId"
			:view-id="viewId"
			:label="$t('filters.bar.advanced')"
			icon="code"
			variant="tertiary"
			:show-indicator="false"
			@update:modelValue="value => emit('update:modelValue', value)"
		/>
	</div>
</template>

<script setup lang="ts">
import {ref, watch} from 'vue'
import {useDebounceFn} from '@vueuse/core'

import FilterPopup from '@/components/project/partials/FilterPopup.vue'

import type {TaskFilterParams} from '@/client/queries/tasks'

const props = defineProps<{
	modelValue: TaskFilterParams,
	projectId?: number,
	viewId?: number,
}>()

const emit = defineEmits<{
	'update:modelValue': [value: TaskFilterParams]
}>()

const search = ref('')

watch(() => props.modelValue.q, q => {
	search.value = q ?? ''
}, {immediate: true})

function applySearchNow() {
	const q = search.value.trim()
	if (q === (props.modelValue.q ?? '')) {
		return
	}
	emit('update:modelValue', {...props.modelValue, q})
}

const applySearchDebounced = useDebounceFn(applySearchNow, 350)
watch(search, applySearchDebounced)
</script>

<style lang="scss" scoped>
.filter-search {
	display: flex;
	align-items: center;
	gap: .25rem;

	@media screen and (max-width: $tablet) {
		inline-size: 100%;
	}
}

.filter-search__field {
	position: relative;
	inline-size: 16rem;
	max-inline-size: 100%;

	@media screen and (max-width: $tablet) {
		flex: 1 1 auto;
		inline-size: auto;
	}
}

.filter-search__icon {
	position: absolute;
	inset-block-start: 50%;
	inset-inline-start: .75rem;
	transform: translateY(-50%);
	z-index: 1; // the input is positioned too and would paint over the icon
	color: var(--grey-500);
	font-size: .85rem;
	pointer-events: none;
}

.filter-search__input {
	min-block-size: 2.25rem;
	padding-inline-start: 2.25rem;
	font-size: .875rem;
}
</style>

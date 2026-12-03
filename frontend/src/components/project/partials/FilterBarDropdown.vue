<template>
	<Popup
		v-model:open="open"
		placement="bottom-start"
		:anchor="triggerEl"
		sheet-on-mobile
		:sheet-title="label"
	>
		<template #trigger="{toggle}">
			<button
				ref="triggerEl"
				type="button"
				class="filter-chip"
				:class="{'is-active': active}"
				:aria-expanded="open"
				aria-haspopup="dialog"
				@click.stop="toggle()"
			>
				<Icon
					:icon="iconProp"
					class="filter-chip__icon"
				/>
				<span class="filter-chip__label">
					{{ label }}<template v-if="summary">:
						<span class="filter-chip__summary">{{ summary }}</span>
					</template>
				</span>
				<Icon
					icon="chevron-down"
					class="filter-chip__chevron"
				/>
			</button>
		</template>
		<template #content="{isOpen}">
			<div
				v-if="isOpen"
				class="filter-chip-popup"
				role="dialog"
				:aria-label="label"
			>
				<slot />
			</div>
		</template>
	</Popup>
</template>

<script setup lang="ts">
import {computed, ref} from 'vue'
import type {IconProp} from '@fortawesome/fontawesome-svg-core'

import Popup from '@/components/misc/Popup.vue'

const props = withDefaults(defineProps<{
	label: string,
	icon: string,
	active?: boolean,
	summary?: string,
}>(), {
	active: false,
	summary: '',
})

// Typed as a plain string: IconProp together with withDefaults blows up the type checker (TS2590).
const iconProp = computed(() => props.icon as IconProp)

const open = ref(false)
const triggerEl = ref<HTMLElement | null>(null)

function close() {
	open.value = false
}

defineExpose({close})
</script>

<style lang="scss" scoped>
// The trigger shares the .filter-chip styles defined in FilterBar.vue.
.filter-chip__summary {
	font-weight: 600;
	display: inline-block;
	max-inline-size: 14rem;
	overflow: hidden;
	text-overflow: ellipsis;
	vertical-align: bottom;
}

.filter-chip-popup {
	background: var(--white);
	border: 1px solid var(--grey-200);
	border-radius: $radius-large;
	box-shadow: var(--shadow-md);
	padding: .5rem;
	inline-size: 18rem;
	max-inline-size: calc(100vw - 2rem);

	.bottom-sheet & {
		inline-size: auto;
		border: 0;
		box-shadow: none;
	}
}
</style>

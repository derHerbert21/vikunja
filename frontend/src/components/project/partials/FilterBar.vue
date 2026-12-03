<template>
	<div
		ref="root"
		class="filter-bar"
		role="group"
		:aria-label="$t('filters.title')"
	>
		<FilterBarDropdown
			:label="$t('filters.bar.people')"
			icon="users"
			:active="state.assignees.length > 0"
			:summary="peopleSummary"
		>
			<input
				v-model="peopleQuery"
				type="search"
				class="input is-small filter-bar__popup-search"
				:placeholder="$t('filters.bar.searchPeople')"
				:aria-label="$t('filters.bar.searchPeople')"
			>
			<ul class="filter-bar__options">
				<li
					v-for="person in peopleOptions"
					:key="person.username"
				>
					<FancyCheckbox
						:model-value="state.assignees.includes(person.username)"
						@update:modelValue="checked => toggleAssignee(person.username, checked)"
					>
						<span class="filter-bar__person">
							<UserAvatar
								:user="person"
								:size="20"
							/>
							{{ person.label }}
						</span>
					</FancyCheckbox>
				</li>
			</ul>
			<p
				v-if="peopleOptions.length === 0"
				class="filter-bar__empty"
			>
				{{ $t('filters.noResults') }}
			</p>
			<p class="filter-bar__hint">
				{{ $t('filters.bar.anyOfHint') }}
			</p>
		</FilterBarDropdown>

		<FilterBarDropdown
			:label="$t('task.attributes.labels')"
			icon="tags"
			:active="state.labels.length > 0"
			:summary="labelSummary"
		>
			<input
				v-model="labelQuery"
				type="search"
				class="input is-small filter-bar__popup-search"
				:placeholder="$t('filters.bar.searchLabels')"
				:aria-label="$t('filters.bar.searchLabels')"
			>
			<ul class="filter-bar__options">
				<li
					v-for="label in labelOptions"
					:key="label.id"
				>
					<FancyCheckbox
						:model-value="state.labels.includes(label.id ?? 0)"
						@update:modelValue="checked => toggleLabel(label.id ?? 0, checked)"
					>
						<span
							class="tag filter-bar__label"
							:style="getLabelStyles(label)"
						>{{ label.title }}</span>
					</FancyCheckbox>
				</li>
			</ul>
			<p
				v-if="labelOptions.length === 0"
				class="filter-bar__empty"
			>
				{{ $t('filters.noResults') }}
			</p>
			<p class="filter-bar__hint">
				{{ $t('filters.bar.anyOfHint') }}
			</p>
		</FilterBarDropdown>

		<FilterBarDropdown
			ref="dueDropdown"
			:label="$t('filters.bar.due')"
			icon="calendar"
			:active="state.due !== null"
			:summary="dueSummary"
		>
			<ul class="filter-bar__options">
				<li>
					<button
						type="button"
						class="filter-bar__choice"
						:class="{'is-selected': state.due === null}"
						:aria-pressed="state.due === null"
						@click="selectDue(null)"
					>
						<Icon
							icon="check"
							class="filter-bar__choice-check"
						/>
						{{ $t('filters.bar.anyDue') }}
					</button>
				</li>
				<li
					v-for="preset in DUE_PRESETS"
					:key="preset"
				>
					<button
						type="button"
						class="filter-bar__choice"
						:class="{'is-selected': state.due === preset}"
						:aria-pressed="state.due === preset"
						@click="selectDue(preset)"
					>
						<Icon
							icon="check"
							class="filter-bar__choice-check"
						/>
						{{ duePresetTitle(preset) }}
					</button>
				</li>
			</ul>
		</FilterBarDropdown>

		<FilterBarDropdown
			:label="$t('task.attributes.priority')"
			icon="exclamation"
			:active="state.priorities.length > 0"
			:summary="prioritySummary"
		>
			<ul class="filter-bar__options">
				<li
					v-for="priority in FILTER_BAR_PRIORITIES"
					:key="priority"
				>
					<FancyCheckbox
						:model-value="state.priorities.includes(priority)"
						@update:modelValue="checked => togglePriority(priority, checked)"
					>
						{{ priorityTitle(priority) }}
					</FancyCheckbox>
				</li>
			</ul>
			<p class="filter-bar__hint">
				{{ $t('filters.bar.anyOfHint') }}
			</p>
		</FilterBarDropdown>

		<button
			type="button"
			class="filter-chip filter-bar__hide-done"
			:class="{'is-active': state.hideDone}"
			:aria-pressed="state.hideDone"
			@click="update({hideDone: !state.hideDone})"
		>
			<Icon
				icon="eye-slash"
				class="filter-chip__icon"
			/>
			{{ $t('filters.bar.hideDone') }}
		</button>

		<span
			v-if="state.rest.length > 0"
			v-tooltip="customDisplay"
			class="filter-chip is-active filter-bar__custom"
		>
			<Icon
				icon="code"
				class="filter-chip__icon"
			/>
			{{ $t('filters.bar.custom') }}:
			<code class="filter-bar__custom-code">{{ customDisplay }}</code>
			<BaseButton
				class="filter-bar__custom-remove"
				:aria-label="$t('filters.bar.removeCustom')"
				@click="update({rest: []})"
			>
				<Icon icon="times" />
			</BaseButton>
		</span>

		<BaseButton
			v-if="hasSelection"
			class="filter-bar__reset"
			@click="reset"
		>
			{{ $t('filters.bar.reset') }}
		</BaseButton>
	</div>
</template>

<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {refDebounced, useResizeObserver} from '@vueuse/core'
import {useQuery} from '@tanstack/vue-query'

import BaseButton from '@/components/base/BaseButton.vue'
import FancyCheckbox from '@/components/input/FancyCheckbox.vue'
import UserAvatar from '@/components/misc/UserAvatar.vue'
import FilterBarDropdown from '@/components/project/partials/FilterBarDropdown.vue'

import type {TaskFilterParams} from '@/client/queries/tasks'
import {projectUserSearchQuery} from '@/client/queries/userSearch'
import {useLabels} from '@/composables/useLabels'
import {useLabelStyles} from '@/composables/useLabelStyles'
import {useProjects} from '@/composables/useProjects'
import {useAuthStore} from '@/stores/auth'
import {PRIORITIES} from '@/constants/priorities'
import {transformFilterStringFromApi} from '@/helpers/filters'
import {getDisplayName} from '@/helpers/user'
import {
	buildFilterString,
	DUE_PRESETS,
	FILTER_BAR_PRIORITIES,
	hasFilterBarSelection,
	parseFilterBarState,
	type DuePreset,
	type FilterBarState,
} from '@/helpers/filterBar'

const props = defineProps<{
	modelValue: TaskFilterParams,
	projectId?: number,
	viewId?: number,
}>()

const emit = defineEmits<{
	'update:modelValue': [value: TaskFilterParams]
}>()

const {t} = useI18n({useScope: 'global'})
const authStore = useAuthStore()
const {labels, getLabelById} = useLabels()
const {getLabelStyles} = useLabelStyles()
const projectList = useProjects()

const state = computed(() => parseFilterBarState(props.modelValue.filter))

// The kanban board sizes itself from the viewport height, so it needs to know how much room the bar takes.
const root = ref<HTMLElement | null>(null)

let publishedHeight = ''

function publishHeight() {
	const el = root.value
	if (!el?.parentElement) {
		return
	}
	const margin = parseFloat(getComputedStyle(el).marginBlockEnd) || 0
	const height = `${el.offsetHeight + margin}px`
	if (height === publishedHeight) {
		return
	}
	publishedHeight = height
	el.parentElement.style.setProperty('--filter-bar-height', height)
}

// Resizing the board from inside the observer callback would trigger "ResizeObserver loop" errors.
useResizeObserver(root, () => requestAnimationFrame(publishHeight))
onBeforeUnmount(() => root.value?.parentElement?.style.removeProperty('--filter-bar-height'))

const hasSelection = computed(() => hasFilterBarSelection(state.value) || (props.modelValue.q ?? '') !== '')

function emitParams(params: TaskFilterParams) {
	emit('update:modelValue', params)
}

function update(patch: Partial<FilterBarState>) {
	const filter = buildFilterString({...state.value, ...patch})
	if (filter === (props.modelValue.filter ?? '')) {
		return
	}
	emitParams({...props.modelValue, filter})
}

function toggleValue<T>(values: T[], value: T, checked: boolean): T[] {
	const without = values.filter(v => v !== value)
	return checked ? [...without, value] : without
}

function reset() {
	emitParams({...props.modelValue, filter: '', q: ''})
}

// People

interface PersonOption {
	username: string,
	label: string,
}

const peopleQuery = ref('')
const debouncedPeopleQuery = refDebounced(peopleQuery, 250)

const projectUsers = useQuery(computed(() => ({
	...projectUserSearchQuery(props.projectId ?? 0, debouncedPeopleQuery.value.trim()),
	enabled: Boolean(props.projectId),
})))

const currentUsername = computed(() => authStore.info?.username ?? '')

function personLabel(username: string): string {
	if (username === currentUsername.value) {
		return t('filters.bar.me')
	}
	const user = projectUsers.data.value?.find(u => u.username === username)
	return user ? getDisplayName(user) : username
}

const peopleOptions = computed<PersonOption[]>(() => {
	const query = peopleQuery.value.trim().toLowerCase()
	const usernames = new Set<string>()
	const options: PersonOption[] = []

	function add(username: string | undefined, label: string) {
		if (!username || usernames.has(username)) {
			return
		}
		if (query !== '' && !username.toLowerCase().includes(query) && !label.toLowerCase().includes(query)) {
			return
		}
		usernames.add(username)
		options.push({username, label})
	}

	add(currentUsername.value, t('filters.bar.me'))
	state.value.assignees.forEach(username => add(username, personLabel(username)))
	;(projectUsers.data.value ?? []).forEach(user => add(user.username, getDisplayName(user)))

	return options
})

function toggleAssignee(username: string, checked: boolean) {
	update({assignees: toggleValue(state.value.assignees, username, checked)})
}

function summarize(values: string[]): string {
	if (values.length === 0) {
		return ''
	}
	return values.length === 1 ? values[0] : `${values[0]} +${values.length - 1}`
}

const peopleSummary = computed(() => summarize(state.value.assignees.map(personLabel)))

// Labels

const labelQuery = ref('')

const labelOptions = computed(() => {
	const query = labelQuery.value.trim().toLowerCase()
	return [...labels.value]
		.filter(label => query === '' || (label.title ?? '').toLowerCase().includes(query) || state.value.labels.includes(label.id ?? 0))
		.sort((a, b) => (a.title ?? '').localeCompare(b.title ?? ''))
})

function toggleLabel(id: number, checked: boolean) {
	update({labels: toggleValue(state.value.labels, id, checked)})
}

const labelSummary = computed(() => summarize(state.value.labels.map(id => getLabelById(id)?.title ?? `#${id}`)))

// Due date

const dueDropdown = ref<InstanceType<typeof FilterBarDropdown> | null>(null)

function duePresetTitle(preset: DuePreset): string {
	return preset === 'overdue'
		? t('task.detail.overdue')
		: t(`input.datepickerRange.ranges.${preset}`)
}

function selectDue(preset: DuePreset | null) {
	update({due: preset})
	dueDropdown.value?.close()
}

const dueSummary = computed(() => state.value.due === null ? '' : duePresetTitle(state.value.due))

// Priority

const PRIORITY_KEYS: Record<number, string> = {
	[PRIORITIES.LOW]: 'low',
	[PRIORITIES.MEDIUM]: 'medium',
	[PRIORITIES.HIGH]: 'high',
	[PRIORITIES.URGENT]: 'urgent',
	[PRIORITIES.DO_NOW]: 'doNow',
}

function priorityTitle(priority: number): string {
	return t(`task.priority.${PRIORITY_KEYS[priority]}`)
}

function togglePriority(priority: number, checked: boolean) {
	update({priorities: toggleValue(state.value.priorities, priority, checked)})
}

const prioritySummary = computed(() => summarize(
	[...state.value.priorities].sort((a, b) => b - a).map(priorityTitle),
))

// Conditions without a control of their own

const customDisplay = computed(() => transformFilterStringFromApi(
	state.value.rest.join(' && '),
	id => getLabelById(id)?.title,
	id => projectList.projects[id]?.title,
))
</script>

<style lang="scss">
// Not scoped: FilterBarDropdown renders its trigger with the same class.
.filter-chip {
	display: inline-flex;
	align-items: center;
	gap: .375rem;
	min-block-size: 2.25rem;
	padding-block: 0;
	padding-inline: .75rem;
	border: 1px solid var(--grey-300);
	border-radius: $radius;
	background: var(--white);
	color: var(--text);
	font-size: .875rem;
	line-height: 1.2;
	white-space: nowrap;
	cursor: pointer;
	transition: border-color $transition, background-color $transition;

	&:hover {
		border-color: var(--grey-500);
	}

	&:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 1px;
	}

	&.is-active {
		border-color: var(--primary);
		background: hsla(var(--primary-hsl), .12);
	}
}

.filter-chip__icon,
.filter-chip__chevron {
	color: var(--grey-500);
	font-size: .8rem;
}

.filter-chip.is-active .filter-chip__icon {
	color: var(--primary);
}
</style>

<style lang="scss" scoped>
.filter-bar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: .5rem;
	margin-block-end: 1rem;

	// One row that scrolls sideways keeps the board in view on small screens.
	@media screen and (max-width: $tablet) {
		flex-wrap: nowrap;
		overflow-x: auto;
		padding-block-end: 2px;
	}
}

.filter-bar__popup-search {
	margin-block-end: .5rem;
}

.filter-bar__options {
	list-style: none;
	margin: 0;
	padding: 0;
	max-block-size: 20rem;
	overflow-y: auto;

	li {
		margin: 0;
	}

	:deep(.fancy-checkbox) {
		display: flex;
		padding-block: .25rem;
		padding-inline: .25rem;
		border-radius: $radius;

		&:hover {
			background: var(--grey-100);
		}
	}
}

.filter-bar__person {
	display: inline-flex;
	align-items: center;
	gap: .5rem;

	:deep(img),
	:deep(.user-avatar-placeholder) {
		border-radius: 100%;
	}
}

.filter-bar__label {
	margin: 0;
}

.filter-bar__choice {
	display: flex;
	align-items: center;
	gap: .5rem;
	inline-size: 100%;
	padding-block: .4rem;
	padding-inline: .5rem;
	border: 0;
	border-radius: $radius;
	background: transparent;
	color: var(--text);
	font-size: .9rem;
	text-align: start;
	cursor: pointer;

	&:hover {
		background: var(--grey-100);
	}

	&.is-selected {
		font-weight: 600;
	}
}

.filter-bar__choice-check {
	color: var(--primary);
	visibility: hidden;
	font-size: .8rem;

	.is-selected & {
		visibility: visible;
	}
}

.filter-bar__empty,
.filter-bar__hint {
	margin: .5rem .25rem 0;
	font-size: .8rem;
	color: var(--grey-500);
}

.filter-bar__custom {
	cursor: default;
	max-inline-size: 100%;
}

.filter-bar__custom-code {
	max-inline-size: 16rem;
	overflow: hidden;
	text-overflow: ellipsis;
	font-size: .8rem;
	background: transparent;
	padding: 0;
}

.filter-bar__custom-remove {
	color: var(--grey-500);

	&:hover {
		color: var(--danger);
	}
}

.filter-bar__reset {
	font-size: .875rem;
	color: var(--grey-500);
	text-decoration: underline;

	&:hover {
		color: var(--text);
	}
}
</style>

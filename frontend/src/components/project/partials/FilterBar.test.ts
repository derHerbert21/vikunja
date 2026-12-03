import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {config, shallowMount} from '@vue/test-utils'
import {defineComponent, h, ref} from 'vue'

vi.mock('vue-i18n', async importOriginal => ({
	...(await importOriginal<typeof import('vue-i18n')>()),
	useI18n: () => ({t: (key: string) => key}),
}))

vi.mock('@tanstack/vue-query', async importOriginal => ({
	...(await importOriginal<typeof import('@tanstack/vue-query')>()),
	useQuery: () => ({data: ref([{username: 'anna', name: 'Anna'}])}),
}))

vi.mock('@/composables/useLabels', () => {
	const labels = [
		{id: 3, title: 'Bug', hex_color: 'e8445a'},
		{id: 5, title: 'Kunde A', hex_color: '1d9e75'},
	]
	return {
		useLabels: () => ({
			labels: ref(labels),
			getLabelById: (id: number) => labels.find(label => label.id === id),
		}),
	}
})

vi.mock('@/composables/useProjects', () => ({
	useProjects: () => ({projects: {}}),
}))

vi.mock('@/stores/auth', () => ({
	useAuthStore: () => ({info: {username: 'ronny'}}),
}))

vi.mock('@/message', () => ({error: vi.fn(), success: vi.fn()}))

vi.mock('@/i18n', () => ({
	i18n: {global: {t: (key: string) => key}},
}))

import FilterBar from './FilterBar.vue'
import type {TaskFilterParams} from '@/client/queries/tasks'

// Renders the dropdown content right away so the tests can reach the options.
const DropdownStub = defineComponent({
	name: 'FilterBarDropdown',
	setup(_, {slots, expose}) {
		expose({close: () => {}})
		return () => h('div', slots.default?.())
	},
})

function mountBar(modelValue: TaskFilterParams = {filter: '', q: ''}) {
	return shallowMount(FilterBar, {
		props: {modelValue, projectId: 1, viewId: 2},
		global: {
			mocks: {$t: (key: string) => key},
			directives: {tooltip: {}},
			stubs: {FilterBarDropdown: DropdownStub},
		},
	})
}

function lastEmitted(wrapper: ReturnType<typeof mountBar>): TaskFilterParams {
	const emitted = wrapper.emitted('update:modelValue') ?? []
	return emitted[emitted.length - 1][0] as TaskFilterParams
}

function checkbox(wrapper: ReturnType<typeof mountBar>, text: string) {
	const found = wrapper.findAllComponents({name: 'FancyCheckbox'}).find(c => c.text().includes(text))
	if (!found) {
		throw new Error(`no checkbox for ${text}`)
	}
	return found
}

describe('FilterBar', () => {
	beforeEach(() => {
		config.global.renderStubDefaultSlot = true
	})

	afterEach(() => {
		config.global.renderStubDefaultSlot = false
	})

	it('hides done tasks with one click and keeps the other params', async () => {
		const wrapper = mountBar({filter: '', q: '', per_page: 50})
		await wrapper.find('.filter-bar__hide-done').trigger('click')
		expect(lastEmitted(wrapper)).toEqual({filter: 'done = false', q: '', per_page: 50})
	})

	it('adds a label to the existing conditions', () => {
		const wrapper = mountBar({filter: 'done = false', q: ''})
		checkbox(wrapper, 'Kunde A').vm.$emit('update:modelValue', true)
		expect(lastEmitted(wrapper).filter).toBe('done = false && labels in 5')
	})

	it('lists the current user first as me', () => {
		const wrapper = mountBar()
		const people = wrapper.findAll('.filter-bar__person').map(p => p.text())
		expect(people).toEqual(['filters.bar.me', 'Anna'])
	})

	it('filters by assignee username', () => {
		const wrapper = mountBar()
		checkbox(wrapper, 'filters.bar.me').vm.$emit('update:modelValue', true)
		expect(lastEmitted(wrapper).filter).toBe('assignees in ronny')
	})

	it('removes a priority again', () => {
		const wrapper = mountBar({filter: 'priority in 5, 4', q: ''})
		checkbox(wrapper, 'task.priority.doNow').vm.$emit('update:modelValue', false)
		expect(lastEmitted(wrapper).filter).toBe('priority in 4')
	})

	it('keeps a custom condition when a control changes', async () => {
		const wrapper = mountBar({filter: 'percent_done > 50', q: ''})
		expect(wrapper.find('.filter-bar__custom').exists()).toBe(true)
		await wrapper.find('.filter-bar__hide-done').trigger('click')
		expect(lastEmitted(wrapper).filter).toBe('done = false && percent_done > 50')
	})

	it('selects a due date preset', async () => {
		const wrapper = mountBar()
		const today = wrapper.findAll('.filter-bar__choice').find(b => b.text().includes('input.datepickerRange.ranges.today'))
		await today!.trigger('click')
		expect(lastEmitted(wrapper).filter).toBe('(due_date >= now/d && due_date < now/d+1d)')
	})

	it('resets filter and search together', async () => {
		const wrapper = mountBar({filter: 'labels in 3', q: 'login'})
		await wrapper.findComponent('.filter-bar__reset').trigger('click')
		expect(lastEmitted(wrapper)).toEqual({filter: '', q: ''})
	})
})

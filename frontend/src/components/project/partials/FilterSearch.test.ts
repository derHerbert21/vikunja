import {afterEach, describe, expect, it, vi} from 'vitest'
import {shallowMount} from '@vue/test-utils'

import FilterSearch from './FilterSearch.vue'
import type {TaskFilterParams} from '@/client/queries/tasks'

function mountSearch(modelValue: TaskFilterParams = {filter: 'done = false', q: ''}) {
	return shallowMount(FilterSearch, {
		props: {modelValue},
		global: {mocks: {$t: (key: string) => key}},
	})
}

function lastEmitted(wrapper: ReturnType<typeof mountSearch>): TaskFilterParams {
	const emitted = wrapper.emitted('update:modelValue') ?? []
	return emitted[emitted.length - 1][0] as TaskFilterParams
}

describe('FilterSearch', () => {
	afterEach(() => {
		vi.useRealTimers()
	})

	it('searches after a short pause and keeps the filter', async () => {
		vi.useFakeTimers()
		const wrapper = mountSearch()
		await wrapper.find('input').setValue('login')
		expect(wrapper.emitted('update:modelValue')).toBeUndefined()
		await vi.advanceTimersByTimeAsync(400)
		expect(lastEmitted(wrapper)).toEqual({filter: 'done = false', q: 'login'})
	})

	it('searches right away on enter', async () => {
		const wrapper = mountSearch()
		const input = wrapper.find('input')
		await input.setValue('mail')
		await input.trigger('keydown', {key: 'Enter'})
		expect(lastEmitted(wrapper).q).toBe('mail')
	})

	it('follows a search that was cleared from outside', async () => {
		const wrapper = mountSearch({filter: '', q: 'login'})
		expect((wrapper.find('input').element as HTMLInputElement).value).toBe('login')
		await wrapper.setProps({modelValue: {filter: '', q: ''}})
		expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
	})
})

import {describe, expect, it} from 'vitest'

import {
	buildFilterString,
	emptyFilterBarState,
	hasFilterBarSelection,
	parseFilterBarState,
	splitTopLevelAnd,
	type FilterBarState,
} from './filterBar'

function state(partial: Partial<FilterBarState>): FilterBarState {
	return {...emptyFilterBarState(), ...partial}
}

describe('splitTopLevelAnd', () => {
	it('splits at the top level only', () => {
		expect(splitTopLevelAnd('done = false && (due_date >= now/d && due_date < now/d+1d)'))
			.toEqual(['done = false', '(due_date >= now/d && due_date < now/d+1d)'])
	})

	it('refuses a top level or', () => {
		expect(splitTopLevelAnd('priority = 5 || labels in 1')).toBeNull()
	})

	it('accepts an or inside parentheses', () => {
		expect(splitTopLevelAnd('done = false && (priority = 5 || labels in 1)'))
			.toEqual(['done = false', '(priority = 5 || labels in 1)'])
	})

	it('ignores operators inside quotes', () => {
		expect(splitTopLevelAnd('assignees in "a&&b" && done = false'))
			.toEqual(['assignees in "a&&b"', 'done = false'])
	})

	it('refuses unbalanced parentheses', () => {
		expect(splitTopLevelAnd('(done = false')).toBeNull()
		expect(splitTopLevelAnd('done = false)')).toBeNull()
	})
})

describe('buildFilterString', () => {
	it('is empty without a selection', () => {
		expect(buildFilterString(emptyFilterBarState())).toBe('')
	})

	it('joins all controls with and', () => {
		expect(buildFilterString(state({
			hideDone: true,
			assignees: ['ronny', 'anna'],
			labels: [3, 5],
			priorities: [3, 5, 4],
			due: 'today',
		}))).toBe('done = false && assignees in ronny, anna && labels in 3, 5 && priority in 5, 4, 3 && (due_date >= now/d && due_date < now/d+1d)')
	})

	it('builds the overdue condition', () => {
		expect(buildFilterString(state({due: 'overdue'}))).toBe('(due_date < now && done = false)')
	})

	it('keeps a lone custom condition as it is', () => {
		expect(buildFilterString(state({rest: ['priority = 5 || labels in 1']}))).toBe('priority = 5 || labels in 1')
	})

	it('groups a custom or condition next to other conditions', () => {
		expect(buildFilterString(state({hideDone: true, rest: ['priority = 5 || labels in 1']})))
			.toBe('done = false && (priority = 5 || labels in 1)')
	})
})

describe('parseFilterBarState', () => {
	it('reads an empty filter', () => {
		expect(parseFilterBarState('')).toEqual(emptyFilterBarState())
		expect(parseFilterBarState(undefined)).toEqual(emptyFilterBarState())
	})

	it('reads everything the bar builds', () => {
		const original = state({
			hideDone: true,
			assignees: ['ronny', 'anna'],
			labels: [3, 5],
			priorities: [5, 4, 3],
			due: 'next7Days',
		})
		expect(parseFilterBarState(buildFilterString(original))).toEqual(original)
	})

	it('reads every due preset back', () => {
		for (const due of ['overdue', 'today', 'tomorrow', 'thisWeek', 'nextWeek', 'next7Days', 'thisMonth'] as const) {
			expect(parseFilterBarState(buildFilterString(state({due})))).toEqual(state({due}))
		}
	})

	it('reads single values and the camelCase date field', () => {
		expect(parseFilterBarState('labels = 7 && priority = 2 && assignees = ronny && dueDate >= now/d && dueDate < now/d+1d'))
			.toEqual(state({labels: [7], priorities: [2], assignees: ['ronny'], rest: ['dueDate >= now/d', 'dueDate < now/d+1d']}))
	})

	it('keeps conditions it has no control for', () => {
		expect(parseFilterBarState('done = false && percent_done > 50'))
			.toEqual(state({hideDone: true, rest: ['percent_done > 50']}))
	})

	it('keeps label titles that are no ids', () => {
		expect(parseFilterBarState('labels in Bug')).toEqual(state({rest: ['labels in Bug']}))
	})

	it('keeps a second condition on the same field', () => {
		expect(parseFilterBarState('labels in 1 && labels in 2'))
			.toEqual(state({labels: [1], rest: ['labels in 2']}))
	})

	it('keeps a filter with a top level or as one custom condition', () => {
		expect(parseFilterBarState('done = false || priority = 5'))
			.toEqual(state({rest: ['done = false || priority = 5']}))
	})

	it('builds the same string again for a custom condition', () => {
		const filter = 'done = false && percent_done > 50'
		expect(buildFilterString(parseFilterBarState(filter))).toBe(filter)
	})
})

describe('hasFilterBarSelection', () => {
	it('is false for an empty state', () => {
		expect(hasFilterBarSelection(emptyFilterBarState())).toBe(false)
	})

	it('is true for a custom condition', () => {
		expect(hasFilterBarSelection(state({rest: ['percent_done > 50']}))).toBe(true)
	})
})

import {DATE_RANGES} from '@/components/date/dateRanges'

// The filter bar works on the filter string in its API form: snake_case field names
// and label ids instead of titles. That is the form the project views keep in the URL.

export const DUE_PRESETS = [
	'overdue',
	'today',
	'tomorrow',
	'thisWeek',
	'nextWeek',
	'next7Days',
	'thisMonth',
] as const

export type DuePreset = typeof DUE_PRESETS[number]

export const FILTER_BAR_PRIORITIES = [5, 4, 3, 2, 1] as const

export interface FilterBarState {
	assignees: string[],
	labels: number[],
	priorities: number[],
	due: DuePreset | null,
	hideDone: boolean,
	// Conditions the bar has no control for. They are kept as they are and joined with "&&".
	rest: string[],
}

export function emptyFilterBarState(): FilterBarState {
	return {
		assignees: [],
		labels: [],
		priorities: [],
		due: null,
		hideDone: false,
		rest: [],
	}
}

const OVERDUE_CLAUSE = '(due_date < now && done = false)'

function dueClause(preset: DuePreset): string {
	if (preset === 'overdue') {
		return OVERDUE_CLAUSE
	}
	const [from, to] = DATE_RANGES[preset]
	return `(due_date >= ${from} && due_date < ${to})`
}

/**
 * Splits a filter at its top level "&&". Returns null when the filter has a top level "||"
 * or unbalanced parentheses or quotes, because it then can't be taken apart into conditions
 * that all have to match.
 */
export function splitTopLevelAnd(filter: string): string[] | null {
	const parts: string[] = []
	let depth = 0
	let start = 0
	let quote: string | null = null

	for (let i = 0; i < filter.length; i++) {
		const char = filter[i]
		if (quote !== null) {
			if (char === quote) {
				quote = null
			}
			continue
		}
		if (char === '"' || char === '\'') {
			quote = char
			continue
		}
		if (char === '(') {
			depth++
			continue
		}
		if (char === ')') {
			depth--
			if (depth < 0) {
				return null
			}
			continue
		}
		if (depth > 0) {
			continue
		}
		if (filter.startsWith('||', i)) {
			return null
		}
		if (filter.startsWith('&&', i)) {
			parts.push(filter.slice(start, i))
			start = i + 2
			i++
		}
	}

	if (depth !== 0 || quote !== null) {
		return null
	}

	parts.push(filter.slice(start))
	return parts.map(part => part.trim()).filter(part => part !== '')
}

// True when the first "(" closes at the very last character, as in "(a && b)" but not "(a) && (b)".
function isWrappedInParentheses(value: string): boolean {
	if (!value.startsWith('(') || !value.endsWith(')')) {
		return false
	}
	let depth = 0
	for (let i = 0; i < value.length; i++) {
		if (value[i] === '(') {
			depth++
		} else if (value[i] === ')') {
			depth--
			if (depth === 0 && i < value.length - 1) {
				return false
			}
		}
	}
	return depth === 0
}

function unwrap(value: string): string {
	let result = value.trim()
	while (isWrappedInParentheses(result)) {
		result = result.slice(1, -1).trim()
	}
	return result
}

function normalize(clause: string): string {
	return unwrap(clause)
		.replace(/\bdueDate\b/g, 'due_date')
		.replace(/\s+/g, ' ')
		.trim()
}

function splitValues(raw: string): string[] {
	return raw
		.split(',')
		.map(value => value.trim().replace(/^["']|["']$/g, ''))
		.filter(value => value !== '')
}

const DONE_FALSE = /^done ?= ?false$/i
const ASSIGNEES = /^assignees (?:in|=) ([^()&|=<>!]+)$/i
const LABELS = /^labels (?:in|=) (\d+(?: ?, ?\d+)*)$/i
const PRIORITIES = /^priority (?:in|=) ([1-5](?: ?, ?[1-5])*)$/i
const DUE_RANGE = /^due_date ?>= ?(\S+) && due_date ?< ?(\S+)$/i
const OVERDUE = /^due_date ?< ?now && done ?= ?false$/i

function findDuePreset(from: string, to: string): DuePreset | null {
	for (const preset of DUE_PRESETS) {
		if (preset === 'overdue') {
			continue
		}
		const [presetFrom, presetTo] = DATE_RANGES[preset]
		if (presetFrom === from && presetTo === to) {
			return preset
		}
	}
	return null
}

/**
 * Reads a filter string into the state of the filter bar. Every condition the bar can't show
 * ends up in `rest`, so building the string again never drops a condition.
 */
export function parseFilterBarState(filter: string | null | undefined): FilterBarState {
	const state = emptyFilterBarState()
	const trimmed = (filter ?? '').trim()
	if (trimmed === '') {
		return state
	}

	const clauses = splitTopLevelAnd(trimmed)
	if (clauses === null) {
		state.rest.push(trimmed)
		return state
	}

	for (const clause of clauses) {
		const normalized = normalize(clause)

		if (DONE_FALSE.test(normalized) && !state.hideDone) {
			state.hideDone = true
			continue
		}

		const assignees = normalized.match(ASSIGNEES)
		if (assignees && state.assignees.length === 0) {
			const values = splitValues(assignees[1])
			if (values.length > 0 && values.every(value => !/\s/.test(value))) {
				state.assignees = values
				continue
			}
		}

		const labels = normalized.match(LABELS)
		if (labels && state.labels.length === 0) {
			state.labels = splitValues(labels[1]).map(Number)
			continue
		}

		const priorities = normalized.match(PRIORITIES)
		if (priorities && state.priorities.length === 0) {
			state.priorities = splitValues(priorities[1]).map(Number)
			continue
		}

		if (state.due === null) {
			if (OVERDUE.test(normalized)) {
				state.due = 'overdue'
				continue
			}
			const range = normalized.match(DUE_RANGE)
			const preset = range ? findDuePreset(range[1], range[2]) : null
			if (preset !== null) {
				state.due = preset
				continue
			}
		}

		state.rest.push(clause)
	}

	return state
}

/**
 * Builds the filter string for the API. Within one control any selected value matches,
 * across controls all of them have to match.
 */
export function buildFilterString(state: FilterBarState): string {
	const parts: string[] = []

	if (state.hideDone) {
		parts.push('done = false')
	}
	if (state.assignees.length > 0) {
		parts.push(`assignees in ${state.assignees.join(', ')}`)
	}
	if (state.labels.length > 0) {
		parts.push(`labels in ${state.labels.join(', ')}`)
	}
	if (state.priorities.length > 0) {
		const sorted = [...state.priorities].sort((a, b) => b - a)
		parts.push(`priority in ${sorted.join(', ')}`)
	}
	if (state.due !== null) {
		parts.push(dueClause(state.due))
	}

	const others = parts.length + state.rest.length > 1
	state.rest.forEach(clause => {
		// "a || b" next to other conditions has to stay one group, or "&&" would bind tighter.
		const needsGroup = others && splitTopLevelAnd(clause) === null && !isWrappedInParentheses(clause.trim())
		parts.push(needsGroup ? `(${clause})` : clause)
	})

	return parts.join(' && ')
}

export function hasFilterBarSelection(state: FilterBarState): boolean {
	return state.hideDone ||
		state.assignees.length > 0 ||
		state.labels.length > 0 ||
		state.priorities.length > 0 ||
		state.due !== null ||
		state.rest.length > 0
}

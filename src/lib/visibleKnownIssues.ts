import type { KnownIssue } from './knownIssuesDb';
import { staticHebrewTitle } from './translateCache';

/** The issues the "Reported faults" section shows, with the title to display. */
export function visibleKnownIssues(issues: KnownIssue[], isEn: boolean): (KnownIssue & { label: string })[] {
  return issues
    // CarComplaints rows are single complaint titles with no counts or model years; hidden here
    // until they are replaced with counted data (plate lookup and the brand summary still use them).
    .filter((i) => i.source !== 'carcomplaints')
    .map((i) => ({ ...i, label: isEn ? (i.titleRu ?? i.title) : staticHebrewTitle(i.title) }))
    .filter((i): i is typeof i & { label: string } => !!i.label)
    // Some models hold the same complaint title more than once (e.g. three "Excessive Oil Consumption").
    .filter((i, idx, all) => all.findIndex((o) => o.label === i.label) === idx);
}

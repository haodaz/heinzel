"use client";

import Link from "next/link";
import { useState } from "react";
import type { DateRange } from "@/lib/data";

export interface FilterOption {
  value: string;
  label: string;
}

export interface TermOption extends FilterOption {
  /** First and last school day, YYYY-MM-DD. */
  start: string;
  end: string;
}

export type FilterLabel =
  | "school"
  | "allSchools"
  | "grade"
  | "allGrades"
  | "subject"
  | "allSubjects"
  | "term"
  | "allTerms"
  | "from"
  | "to"
  | "apply"
  | "reset";

interface QueryFiltersProps {
  initial: { from: string; to: string; school: string; grade: string; subject: string; term: string };
  range: DateRange;
  schools: FilterOption[];
  grades: FilterOption[];
  subjects: FilterOption[];
  terms: TermOption[];
  labels: Record<FilterLabel, string>;
}

function parseDay(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The days of a term; a term that is still running ends today. */
function termDays(term: TermOption, today: Date): { from: string; to: string } {
  const start = parseDay(term.start);
  const end = parseDay(term.end);
  return { from: toIsoDay(start), to: toIsoDay(end < today ? end : today) };
}

function Select({ name, label, allLabel, options, value, onChange }: Readonly<{
  name: string;
  label: string;
  allLabel: string;
  options: FilterOption[];
  value?: string;
  onChange?: (value: string) => void;
}>) {
  const control = onChange ? { value, onChange: (event: { target: { value: string } }) => onChange(event.target.value) } : { defaultValue: value };
  return (
    <label>
      {label}
      <select name={name} {...control}>
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A plain GET form: the query runs on the server and the URL can be shared. */
export function QueryFilters({ initial, range, schools, grades, subjects, terms, labels }: Readonly<QueryFiltersProps>) {
  const [term, setTerm] = useState(initial.term);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  function chooseTerm(code: string) {
    setTerm(code);
    const chosen = terms.find((option) => option.value === code);
    const next = chosen ? termDays(chosen, new Date()) : { from: range.start, to: range.end };
    setFrom(next.from);
    setTo(next.to);
  }

  function chooseDate(set: (value: string) => void, value: string) {
    set(value);
    setTerm("");
  }

  return (
    <form className="filters card" method="get" action="/query">
      <div className="filter-row">
        <Select name="school" label={labels.school} allLabel={labels.allSchools} options={schools} value={initial.school} />
        <Select name="grade" label={labels.grade} allLabel={labels.allGrades} options={grades} value={initial.grade} />
        <Select name="subject" label={labels.subject} allLabel={labels.allSubjects} options={subjects} value={initial.subject} />
      </div>
      <div className="filter-row">
        <Select name="term" label={labels.term} allLabel={labels.allTerms} options={terms} value={term} onChange={chooseTerm} />
        <label>
          {labels.from}
          <input
            type="date"
            name="from"
            min={range.start}
            max={range.end}
            value={from}
            onChange={(event) => chooseDate(setFrom, event.target.value)}
          />
        </label>
        <label>
          {labels.to}
          <input
            type="date"
            name="to"
            min={range.start}
            max={range.end}
            value={to}
            onChange={(event) => chooseDate(setTo, event.target.value)}
          />
        </label>
        <span className="filter-actions">
          <Link href="/query" className="button">
            {labels.reset}
          </Link>
          <button type="submit" className="primary">
            {labels.apply}
          </button>
        </span>
      </div>
    </form>
  );
}

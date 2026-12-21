import type { ScoreRow, ScoreSummary } from "@/lib/data";
import { formatNumber, formatPercent, formatScore } from "@/lib/format";
import type { Translate } from "@/lib/i18n/dictionary";
import { EXAM_LABELS } from "@/lib/labels";
import { TableHead } from "./TableHead";

interface ScoreTableProps {
  rows: ScoreRow[];
  summary: ScoreSummary;
  matchCount: number;
  schoolNames: ReadonlyMap<string, string>;
  gradeNames: ReadonlyMap<number, string>;
  subjectNames: ReadonlyMap<string, string>;
  tag: string;
  t: Translate;
}

export function ScoreTable({ rows, summary, matchCount, schoolNames, gradeNames, subjectNames, tag, t }: Readonly<ScoreTableProps>) {
  if (rows.length === 0) {
    return <p className="card">{t("queryEmpty")}</p>;
  }

  return (
    <div className="table-wrap">
      <table>
        <TableHead
          columns={[
            { label: t("queryColDate") },
            { label: t("queryColExam") },
            { label: t("queryColSchool") },
            { label: t("queryColClass") },
            { label: t("queryColSubject") },
            { label: t("queryColStudents"), numeric: true },
            { label: t("queryColAverage"), numeric: true },
            { label: t("queryColPassRate"), numeric: true },
          ]}
        />
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.date}-${row.school}-${row.grade}-${row.class}-${row.subject}`}>
              <td>{row.date}</td>
              <td>{t(EXAM_LABELS[row.exam])}</td>
              <td>{schoolNames.get(row.school) ?? row.school}</td>
              <td>{t("classLabel", { grade: gradeNames.get(row.grade) ?? row.grade, number: row.class })}</td>
              <td>{subjectNames.get(row.subject) ?? row.subject}</td>
              <td className="number">{formatNumber(row.students, tag)}</td>
              <td className="number">{formatScore(row.average, tag)}</td>
              <td className="number">{formatPercent(row.passed / row.students, tag)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>{t("queryTotal", { count: formatNumber(matchCount, tag) })}</td>
            <td className="number">{formatNumber(summary.students, tag)}</td>
            <td className="number">{summary.average === null ? "–" : formatScore(summary.average, tag)}</td>
            <td className="number">{summary.passRate === null ? "–" : formatPercent(summary.passRate, tag)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

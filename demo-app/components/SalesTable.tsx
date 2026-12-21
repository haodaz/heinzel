import type { SaleRow } from "@/lib/data";
import { formatMoney, formatNumber } from "@/lib/format";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Totals } from "@/lib/query";
import { TableHead } from "./TableHead";

interface SalesTableProps {
  rows: SaleRow[];
  totals: Totals;
  matchCount: number;
  storeNames: ReadonlyMap<string, string>;
  categoryNames: ReadonlyMap<string, string>;
  tag: string;
  t: Translate;
}

export function SalesTable({ rows, totals, matchCount, storeNames, categoryNames, tag, t }: Readonly<SalesTableProps>) {
  if (rows.length === 0) {
    return <p className="card">{t("queryEmpty")}</p>;
  }

  return (
    <div className="table-wrap">
      <table>
        <TableHead
          columns={[
            { label: t("queryColDate") },
            { label: t("queryColStore") },
            { label: t("queryColCategory") },
            { label: t("queryColUnits"), numeric: true },
            { label: t("queryColRevenue"), numeric: true },
          ]}
        />
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.date}-${row.store}-${row.category}`}>
              <td>{row.date}</td>
              <td>{storeNames.get(row.store) ?? row.store}</td>
              <td>{categoryNames.get(row.category) ?? row.category}</td>
              <td className="number">{formatNumber(row.units, tag)}</td>
              <td className="number">{formatMoney(row.revenueCents, tag, 2)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>{t("queryTotal", { count: formatNumber(matchCount, tag) })}</td>
            <td className="number">{formatNumber(totals.units, tag)}</td>
            <td className="number">{formatMoney(totals.revenueCents, tag, 2)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

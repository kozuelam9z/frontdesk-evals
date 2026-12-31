import { makeReport } from "../controlled-report";
import * as study from "./study";
import review from "./review.json";
export const { csv, evidence, ledger, report } = makeReport(study, review, 10);
export type Evidence = ReturnType<typeof evidence>;
export type Report = ReturnType<typeof report>;
export type Row = Report["runs"][number];

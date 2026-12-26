import type { PageKey } from "@/lib/kar/nav";
import Dashboard from "./Dashboard";
import Lots from "./Lots";
import Soaking from "./Soaking";
import Batches from "./Batches";
import DayReport from "./DayReport";
import ProcessSheets from "./ProcessSheets";
import Receipts from "./Receipts";
import ManualIssues from "./ManualIssues";
import StockLedger from "./StockLedger";
import FifoRegister from "./FifoRegister";
import Shortages from "./Shortages";
import Usage from "./Usage";
import Form12 from "./Form12";
import Attendance from "./Attendance";
import Payroll from "./Payroll";
import Form15 from "./Form15";
import Form25 from "./Form25";
import FactorySettings from "./FactorySettings";
import Masters from "./Masters";
import Backup from "./Backup";

const PAGES: Record<PageKey, () => React.ReactElement> = {
  dashboard: Dashboard,
  lots: Lots,
  soaking: Soaking,
  batches: Batches,
  "day-report": DayReport,
  "process-sheets": ProcessSheets,
  receipts: Receipts,
  issues: ManualIssues,
  stock: StockLedger,
  fifo: FifoRegister,
  shortages: Shortages,
  usage: Usage,
  form12: Form12,
  attendance: Attendance,
  payroll: Payroll,
  form15: Form15,
  form25: Form25,
  "factory-settings": FactorySettings,
  masters: Masters,
  backup: Backup,
};

export function AppPages({ page }: { page: PageKey }) {
  const Page = PAGES[page];
  return <Page key={page} />;
}

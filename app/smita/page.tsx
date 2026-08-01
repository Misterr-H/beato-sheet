import type { Metadata } from "next";
import { SheetManager } from "@/components/SheetManager";

export const metadata: Metadata = {
  title: "Smita Shah · Sheet Manager",
  description: "Manage Smita Shah members and follow-ups from Google Sheets",
};

const SMITA_SHEET = "Smita Shah";

/** Dedicated entry that always opens the Smita Shah tab first. */
export default function SmitaPage() {
  return <SheetManager defaultSheet={SMITA_SHEET} title="Smita Shah" />;
}

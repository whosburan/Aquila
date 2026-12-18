import type { Metadata } from "next";
import AppShell from "@/board/AppShell";
import CaseView from "@/board/CaseView";

type CasePageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: CasePageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Aquila – Case ${id}` };
}

export default async function CasePage({ params }: CasePageProps) {
  const { id } = await params;
  return (
    <AppShell caseId={id} demo={id === "mock" || id === "demo"}>
      <CaseView id={id} />
    </AppShell>
  );
}

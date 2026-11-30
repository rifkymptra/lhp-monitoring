import { LhpEditor } from "@/components/LhpEditor";

export default async function NewLhpPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; teamId?: string }>;
}) {
  const params = await searchParams;
  return (
    <LhpEditor defaultDate={params.date} defaultTeamId={params.teamId} />
  );
}

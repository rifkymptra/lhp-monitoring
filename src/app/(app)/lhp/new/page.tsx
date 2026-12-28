import { LhpEditor } from "@/components/LhpEditor";

export default async function NewLhpPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    teamId?: string;
    destination?: string;
    bankPhotoIds?: string;
  }>;
}) {
  const params = await searchParams;
  const initialBankPhotoIds = params.bankPhotoIds
    ? params.bankPhotoIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  return (
    <LhpEditor
      defaultDate={params.date}
      defaultTeamId={params.teamId}
      defaultDestination={params.destination}
      initialBankPhotoIds={initialBankPhotoIds}
    />
  );
}

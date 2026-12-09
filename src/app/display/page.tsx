import { DisplayBoard } from "@/components/kiosk/display-board";
import { fetchInitialBoardForSsr, getClientBuildId } from "@/lib/server-board";

export const dynamic = "force-dynamic";

export default async function DisplayHomePage({
  searchParams,
}: {
  searchParams: Promise<{ k?: string }>;
}) {
  const { k } = await searchParams;
  const [{ initialBoard, initialError }, initialBuildId] = await Promise.all([
    fetchInitialBoardForSsr(undefined, k),
    Promise.resolve(getClientBuildId()),
  ]);

  return (
    <DisplayBoard
      displayKey={k}
      initialBoard={initialBoard}
      initialError={initialError}
      initialBuildId={initialBuildId}
    />
  );
}

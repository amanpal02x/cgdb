import { DisplayBoard } from "@/components/kiosk/display-board";
import { fetchInitialBoardForSsr, getClientBuildId } from "@/lib/server-board";

export const dynamic = "force-dynamic";

export default async function DisplayStationPage({
  params,
  searchParams,
}: {
  params: Promise<{ stationCode?: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const [{ stationCode }, { k }] = await Promise.all([params, searchParams]);
  const [{ initialBoard, initialError }, initialBuildId] = await Promise.all([
    fetchInitialBoardForSsr(stationCode, k),
    Promise.resolve(getClientBuildId()),
  ]);

  return (
    <DisplayBoard
      stationCode={stationCode}
      displayKey={k}
      initialBoard={initialBoard}
      initialError={initialError}
      initialBuildId={initialBuildId}
    />
  );
}

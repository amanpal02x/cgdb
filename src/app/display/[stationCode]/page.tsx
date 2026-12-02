import { DisplayBoard } from "@/components/kiosk/display-board";
import { fetchInitialBoardForSsr } from "@/lib/server-board";

export const dynamic = "force-dynamic";

export default async function DisplayStationPage({
  params,
  searchParams,
}: {
  params: Promise<{ stationCode?: string }>;
  searchParams: Promise<{ k?: string }>;
}) {
  const [{ stationCode }, { k }] = await Promise.all([params, searchParams]);
  const { initialBoard, initialError } = await fetchInitialBoardForSsr(
    stationCode,
    k
  );

  return (
    <DisplayBoard
      stationCode={stationCode}
      displayKey={k}
      initialBoard={initialBoard}
      initialError={initialError}
    />
  );
}

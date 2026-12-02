import { DisplayBoard } from "@/components/kiosk/display-board";
import { fetchInitialBoardForSsr } from "@/lib/server-board";

export const dynamic = "force-dynamic";

export default async function DisplayHomePage({
  searchParams,
}: {
  searchParams: Promise<{ k?: string }>;
}) {
  const { k } = await searchParams;
  const { initialBoard, initialError } = await fetchInitialBoardForSsr(
    undefined,
    k
  );

  return (
    <DisplayBoard
      displayKey={k}
      initialBoard={initialBoard}
      initialError={initialError}
    />
  );
}

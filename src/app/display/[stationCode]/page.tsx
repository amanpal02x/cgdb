import { Suspense } from "react";
import { DisplayBoard } from "@/components/kiosk/display-board";

export default function DisplayStationPage() {
  return (
    <Suspense
      fallback={
        <div className="h-dvh w-screen bg-[#081625] text-white flex items-center justify-center text-sm">
          Loading display...
        </div>
      }
    >
      <DisplayBoard />
    </Suspense>
  );
}

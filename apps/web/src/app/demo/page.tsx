import { Suspense } from "react";
import { InteractiveDemoView } from "@/features/showcase/components/interactive-demo-view";

export default function DemoPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <InteractiveDemoView />
    </Suspense>
  );
}

"use client";

import { ErrorState } from "@/components/states/states";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-page flex flex-1 flex-col justify-center py-24">
      <ErrorState
        title="Something went wrong"
        description="An unexpected error occurred while rendering this page. No data was changed."
        onRetry={reset}
      />
    </div>
  );
}

import { ErrorState, UnavailableState } from "@/components/states/states";

export function CatalogNotConfigured() {
  return (
    <UnavailableState
      title="The catalog isn't connected here"
      description="This environment has no catalog database configured, so there is nothing to show. No placeholder data is substituted."
      alternative={{ label: "Back to the homepage", href: "/" }}
    />
  );
}

export function CatalogError() {
  return (
    <ErrorState
      title="The catalog is temporarily unavailable"
      description="We couldn't read the catalog database just now. Please try again in a moment."
    />
  );
}

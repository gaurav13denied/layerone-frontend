import { Suspense } from "react";
import View from "./view";

// Rendered only in the browser after sign-in: nothing to validate for instant navigation.
export const instant = false;

// The client id is only known when someone opens the page (no generateStaticParams),
// so under Cache Components it has to be read inside a Suspense boundary.
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-4 sm:p-6"><div className="card h-40 animate-pulse !bg-s2" /></div>}>
      {params.then(({ id }) => <View key={id} id={id} />)}
    </Suspense>
  );
}

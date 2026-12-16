import { useGT } from "gt-react";
import { LoaderCircle } from "lucide-react";
export function Status({ resource }: { resource: { data: unknown; error: boolean } }) {
  const gt = useGT();
  if (resource.error)
    return (
      <p
        role="alert"
        className="py-3 text-destructive"
      >{gt`Could not update GitHub data. Try refreshing.`}</p>
    );
  if (!resource.data)
    return (
      <div role="status" className="flex justify-center p-8">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-label={gt`Loading`} />
      </div>
    );
  return null;
}

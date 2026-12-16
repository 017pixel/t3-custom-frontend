/* oxlint-disable shadcn/no-unknown-classes -- Scoped rules in whiteboards.css. */
import { useGT } from "gt-react";
import { Folder } from "lucide-react";
import { Picker } from "../Picker";
export type PageProps = {
  id: string | undefined;
  projects: [string, string][];
  go: (id?: string) => void;
  openFile: (path: string) => Promise<boolean>;
};
export function ProjectSelect({
  projects,
  value,
  onChange,
  all = false,
}: {
  projects: PageProps["projects"];
  value: string;
  onChange: (value: string) => void;
  all?: boolean;
}) {
  const gt = useGT();
  const options: PageProps["projects"] = [["", gt`No project`], ...projects];
  if (all) options.unshift(["*", gt`All projects`]);
  if (!options.some(([path]) => path === value)) options.push([value, value]);
  return (
    <Picker
      label={gt`Project`}
      value={value}
      choices={options}
      select={onChange}
      searchable
      align="end"
      icon={<Folder size={15} />}
      trigger={<button type="button" className="wb-project" />}
    />
  );
}

import { useGT } from "gt-react";
import { useState } from "react";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogPopup,
  DialogHeader,
  DialogTitle,
  DialogPanel,
  DialogFooter,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import type { Board, ProjectsIndex, BoardAction } from "./projectsModel";
import { Picker } from "../Picker";
export function ProjectDialog({
  board,
  source,
  initial,
  busy,
  error,
  save,
  close,
}: {
  board: Board | undefined;
  source: ProjectsIndex | undefined;
  initial: BoardAction;
  busy: boolean;
  error: string;
  save: (a: BoardAction) => void;
  close: () => void;
}) {
  const gt = useGT();
  const [act, set] = useState(initial);
  const [options, change] = useState("");
  const titles = {
    create: gt`New project`,
    rename: gt`Edit project`,
    close: gt`Close project`,
    reopen: gt`Reopen project`,
    delete: gt`Delete project`,
    copy: gt`Duplicate project`,
    link: gt`Link repository`,
    unlink: gt`Unlink repository`,
    add: gt`Add issue or pull request`,
    draft: gt`New draft`,
    edit: gt`Edit draft`,
    archive: gt`Archive item`,
    restore: gt`Restore item`,
    remove: gt`Remove from project`,
    convert: gt`Convert to issue`,
    field: gt`New field`,
    value: gt`Edit field`,
  };
  const field = act.kind === "value" ? board?.fields.find((f) => f.id === act.fieldId) : undefined;
  const confirm =
    act.kind === "delete" ||
    act.kind === "remove" ||
    act.kind === "close" ||
    act.kind === "unlink" ||
    act.kind === "convert";
  const kind = act.kind;
  const needsOptions = act.kind === "field" && act.type.endsWith("_SELECT");
  const invalid =
    busy ||
    ("title" in act && !act.title.trim()) ||
    (act.kind === "delete" && act.title !== board?.info.title) ||
    ("url" in act &&
      !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(issues|pull)\/[1-9]\d*\/?$/.test(act.url)) ||
    ("repo" in act && !/^[\w.-]+\/[\w.-]+$/.test(act.repo)) ||
    (needsOptions && !options.trim());
  const label = field?.name ?? titles[kind];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (!invalid)
              save(
                act.kind === "field"
                  ? {
                      ...act,
                      options: needsOptions
                        ? [
                            ...new Set(
                              options
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean),
                            ),
                          ]
                        : [],
                    }
                  : act,
              );
          }}
        >
          <DialogPanel>
            <div className="flex flex-col gap-3 text-sm">
              {act.kind === "create" && act.seedRepo && (
                <p>{gt`Create a separate T3 board with the current issues and pull requests. Moving cards only changes this board.`}</p>
              )}
              {act.kind === "create" && !act.seedRepo && (
                <Picker
                  label={gt`Owner`}
                  choices={[
                    ["local", gt`T3 · Server`],
                    ...(source?.access === "write"
                      ? source.owners.map((o) => [o.id, "GitHub · " + o.login] as [string, string])
                      : []),
                  ]}
                  value={act.ownerId}
                  select={(ownerId) => set({ ...act, ownerId })}
                />
              )}
              {act.kind === "delete" && (
                <p className="text-destructive">
                  {gt`Type the project name to permanently delete it.`}{" "}
                  <strong>{board?.info.title}</strong>
                </p>
              )}
              {"title" in act && kind !== "close" && kind !== "reopen" && (
                <Input
                  placeholder={gt`Title`}
                  aria-label={gt`Title`}
                  maxLength={256}
                  value={act.title}
                  onChange={(e) => set({ ...act, title: e.target.value })}
                />
              )}
              {act.kind === "rename" && (
                <>
                  <Input
                    placeholder={gt`Description`}
                    maxLength={256}
                    value={act.description}
                    onChange={(e) => set({ ...act, description: e.target.value })}
                  />
                  <Textarea
                    rows={6}
                    placeholder={gt`Project README`}
                    value={act.readme}
                    onChange={(e) => set({ ...act, readme: e.target.value })}
                  />
                </>
              )}
              {"body" in act && (
                <Textarea
                  rows={6}
                  placeholder={gt`Description`}
                  value={act.body}
                  onChange={(e) => set({ ...act, body: e.target.value })}
                />
              )}
              {act.kind === "add" && (
                <Input
                  placeholder={gt`GitHub issue or pull request URL`}
                  value={act.url}
                  onChange={(e) =>
                    set({ ...act, url: e.target.value.trim().split(/[?#]/)[0] ?? "" })
                  }
                />
              )}
              {"repo" in act && (
                <Input
                  placeholder={gt`Owner/repository`}
                  readOnly={act.kind === "unlink"}
                  value={act.repo}
                  onChange={(e) => set({ ...act, repo: e.target.value.trim() })}
                />
              )}
              {act.kind === "field" && (
                <>
                  <Picker
                    label={gt`Field type`}
                    choices={[
                      ["SINGLE_SELECT", gt`Single select`],
                      ["MULTI_SELECT", gt`Multiple select`],
                      ["TEXT", gt`Text`],
                      ["NUMBER", gt`Number`],
                      ["DATE", gt`Date`],
                    ]}
                    value={act.type}
                    select={(type) => set({ ...act, type })}
                  />
                  {needsOptions && (
                    <Input
                      placeholder={gt`Options separated by commas`}
                      value={options}
                      onChange={(e) => change(e.target.value)}
                    />
                  )}
                </>
              )}
              {act.kind === "value" &&
                field &&
                (field.dataType === "MULTI_SELECT" ? (
                  field.options.map((o) => (
                    <label key={o.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={act.value.split(",").includes(o.id)}
                        onChange={(e) => {
                          const values = new Set(act.value.split(",").filter(Boolean));
                          if (e.target.checked) values.add(o.id);
                          else values.delete(o.id);
                          set({ ...act, value: [...values].join(",") });
                        }}
                      />
                      {o.name}
                    </label>
                  ))
                ) : field.options.length ? (
                  <Picker
                    label={field.name}
                    choices={[
                      ["", gt`No value`],
                      ...field.options.map((o) => [o.id, o.name] as [string, string]),
                    ]}
                    value={act.value}
                    select={(value) => set({ ...act, value })}
                  />
                ) : (
                  <Input
                    aria-label={label}
                    type={
                      field.dataType === "DATE"
                        ? "date"
                        : field.dataType === "NUMBER"
                          ? "number"
                          : "text"
                    }
                    step="any"
                    value={act.value}
                    onChange={(e) => set({ ...act, value: e.target.value })}
                  />
                ))}
              {["close", "reopen", "remove", "archive", "restore", "convert"].includes(kind) && (
                <p className="break-words">
                  {"itemId" in act
                    ? board?.items.find((i) => i.id === act.itemId)?.content?.title
                    : board?.info.title}
                </p>
              )}
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
            </div>
          </DialogPanel>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={close}
              disabled={busy}
            >{gt`Cancel`}</Button>
            <Button
              type="submit"
              disabled={invalid}
              variant={kind === "delete" || kind === "remove" ? "destructive" : "default"}
            >
              {confirm ? label : gt`Save`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

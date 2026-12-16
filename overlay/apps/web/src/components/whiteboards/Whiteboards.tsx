/* oxlint-disable shadcn/no-unknown-classes -- React Flow hooks and scoped rules in whiteboards.css. */
import { useGT } from "gt-react";
import { useEffect, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { Plus, Search, PanelsTopLeft, ArrowLeft } from "lucide-react";
import { Button } from "../ui/button";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { isElectron } from "../../env";
import { rememberBoard } from "./navigation";
import { request, useBoardList } from "./api";
import { type Board, type Summary, endpoint } from "./model";
import { ProjectSelect, type PageProps } from "./ProjectSelect";
import { Editor } from "./Editor";
import "@xyflow/react/dist/style.css";
import "./whiteboards.css";

function Thumbnail({ board }: { board: Summary }) {
  const cards = board.sample;
  if (!cards.length)
    return <PanelsTopLeft className="text-muted-foreground/50" size={30} strokeWidth={1.4} />;
  const left = Math.min(...cards.map((n) => n.position.x)),
    top = Math.min(...cards.map((n) => n.position.y));
  const width = Math.max(...cards.map((n) => n.position.x + n.width)) - left,
    height = Math.max(...cards.map((n) => n.position.y + n.height)) - top;
  const scale = Math.min(250 / width, 120 / height, 0.65);
  return (
    <div style={{ position: "relative", width: width * scale, height: height * scale }}>
      {cards.map(({ id, data, position, width, height }) => (
        <div
          key={id}
          className={"wb-card wb-" + data.kind}
          data-color={data.color}
          style={{
            position: "absolute",
            left: (position.x - left) * scale,
            top: (position.y - top) * scale,
            width,
            height,
            transform: "scale(" + scale + ")",
            transformOrigin: "top left",
          }}
        >
          {data.kind === "image" ? (
            <img
              crossOrigin="anonymous"
              alt=""
              loading="lazy"
              src={endpoint + "/assets/" + data.asset}
            />
          ) : (
            data.text
          )}
        </div>
      ))}
    </div>
  );
}
function Gallery({ projects, go }: PageProps) {
  const gt = useGT();
  const [query, search] = useState("");
  const [project, filter] = useState("*");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { list, error: offline } = useBoardList(true, query);
  const visible = list.filter((b) => project === "*" || b.project === project);
  async function create() {
    setBusy(true);
    try {
      const board = await request<Board>("", "POST", {
        title: gt`Untitled`,
        project: project === "*" ? "" : project,
      });
      go(board.id);
    } catch {
      setError(gt`Could not create whiteboard.`);
      setBusy(false);
    }
  }
  return (
    <>
      <WorkspacePageHeader electron={isElectron}>
        <h1 className="text-sm font-medium">{gt`Whiteboards`}</h1>
        <div className="flex-1" />
        <Button className="[-webkit-app-region:no-drag]" disabled={busy} onClick={create}>
          <Plus />
          {gt`New`}
        </Button>
      </WorkspacePageHeader>
      <div className="min-h-0 flex-1 overflow-auto scrollbar-gutter-both">
        <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
          <div className="mb-6 flex items-center gap-3">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
              <Search size={16} />
              <input
                aria-label={gt`Search whiteboards`}
                className="min-w-0 flex-1 text-sm text-foreground outline-none"
                type="search"
                placeholder={gt`Search titles and content`}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <ProjectSelect projects={projects} value={project} onChange={filter} all />
          </div>
          {(offline || error) && <p role="alert">{error || gt`Cannot reach the server`}</p>}
          <div className="wb-gallery">
            {visible.map((board) => (
              <button
                key={board.id}
                onClick={() => go(board.id)}
                className="group min-w-0 text-left"
              >
                <div className="wb-thumb">
                  <Thumbnail board={board} />
                </div>
                <div className="mt-3 truncate text-sm font-medium">{board.title}</div>
                <div className="mt-1 truncate text-xs text-muted-foreground">
                  {board.project
                    ? (projects.find(([path]) => path === board.project)?.[1] ?? board.project)
                    : gt`No project`}{" "}
                  · {new Date(board.updated).toLocaleDateString()}
                </div>
              </button>
            ))}
            {!visible.length && !offline && !query && (
              <button
                className="wb-thumb gap-2 text-sm text-muted-foreground"
                disabled={busy}
                onClick={create}
              >
                <Plus size={18} />
                {gt`New whiteboard`}
              </button>
            )}
          </div>
          {!visible.length && query && (
            <p className="text-sm text-muted-foreground">{gt`No matches`}</p>
          )}
        </div>
      </div>
    </>
  );
}
export default function Whiteboards(props: PageProps) {
  const gt = useGT();
  const [board, set] = useState<Board>();
  const [error, fail] = useState("");
  const { id, go } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Fetch the requested board and cancel stale results on navigation.
  useEffect(() => {
    rememberBoard(id);
    if (!id) return;
    let active = true;
    void request<Board>(id).then(
      (data) => {
        if (active) set(data);
      },
      (e) => {
        if (active) {
          if (e.status === 404) rememberBoard();
          fail(e.message);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [id]);
  if (!id) return <Gallery {...props} />;
  if (!board)
    return (
      <WorkspacePageHeader electron={isElectron}>
        <Button variant="ghost" onClick={() => go()}>
          <ArrowLeft />
          {gt`Whiteboards`}
        </Button>
        {error || gt`Loading…`}
      </WorkspacePageHeader>
    );
  return (
    <ReactFlowProvider>
      <Editor {...props} initial={board} />
    </ReactFlowProvider>
  );
}

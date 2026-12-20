import { useGT } from "gt-react";
import { useEffect, useRef, useState } from "react";
import { ApiError, request } from "./api";
import { mergeBoards } from "./merge";
import { content, type Board, type Content } from "./model";

export function useBoard(initial: Board) {
  const gt = useGT();
  const [doc, render] = useState<Content>(initial);
  const [status, setStatus] = useState("");
  const [conflict, setConflict] = useState(false);
  const stateRef = useRef({
    base: initial,
    doc: initial as Content,
    revision: initial.revision,
    modified: 0,
    saved: 0,
    timer: 0,
    undo: [] as Content[],
    redo: [] as Content[],
    group: "",
    last: 0,
    pending: null as Promise<boolean> | null,
    conflict: false,
  });
  const [historySize, setHistorySize] = useState({ undo: 0, redo: 0 });
  async function flush(): Promise<boolean> {
    const state = stateRef.current;
    clearTimeout(state.timer);
    while (state.pending) {
      if (!(await state.pending)) return false;
    }
    if (state.modified === state.saved) return true;
    if (state.conflict) return false;
    const version = state.modified;
    function failed(error: unknown) {
      state.conflict = error instanceof ApiError && error.status === 409;
      setConflict(state.conflict);
      setStatus(error instanceof Error ? error.message : gt`Could not save whiteboard`);
      return false;
    }
    const write = async () => {
      try {
        let saved: Board;
        try {
          saved = await request<Board>(initial.id, "PUT", content(state.doc), state.revision);
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 409) return failed(error);
          const remote = await request<Board>(initial.id).catch(() => null);
          if (!remote || state.modified !== version) return failed(error);
          const merged = mergeBoards(state.base, state.doc, remote);
          if (!merged) return failed(error);
          state.doc = merged;
          state.undo = [];
          state.redo = [];
          state.group = "";
          setHistorySize({ undo: 0, redo: 0 });
          render(merged);
          state.base = remote;
          state.revision = remote.revision;
          saved = await request<Board>(initial.id, "PUT", merged, remote.revision);
        }
        state.base = saved;
        state.revision = saved.revision;
        state.saved = version;
        if (version === state.modified) setStatus("");
        return true;
      } catch (error) {
        return failed(error);
      }
    };
    state.pending = write().finally(() => {
      state.pending = null;
    });
    return state.pending;
  }
  function change(
    fn: (prev: Content) => Content,
    group = "",
    mode: "normal" | "history" | "view" | "auto" = "normal",
  ) {
    const state = stateRef.current;
    const next = fn(state.doc);
    if (next === state.doc) return;
    if (mode === "normal") {
      if (!group || group !== state.group || Date.now() - state.last > 850) {
        state.undo.push(state.doc);
        if (state.undo.length > 70) state.undo.shift();
      }
      state.group = group;
      state.last = Date.now();
      state.redo = [];
    }
    state.doc = next;
    render(next);
    if (mode === "view") return;
    setHistorySize({ undo: state.undo.length, redo: state.redo.length });
    state.modified++;
    if (!state.conflict) setStatus("saving");
    clearTimeout(state.timer);
    state.timer = window.setTimeout(() => void flush(), 420);
  }
  function history(redo = false) {
    const state = stateRef.current;
    const previous = (redo ? state.redo : state.undo).pop();
    if (!previous) return;
    (redo ? state.undo : state.redo).push(state.doc);
    state.group = "";
    change(() => previous, "", "history");
  }
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Pull agent and remote-client edits only when the local revision is clean.
  useEffect(() => {
    const state = stateRef.current;
    let stopped = false;
    async function poll() {
      if (document.hidden || state.pending || state.modified !== state.saved) return;
      const revision = state.revision;
      try {
        const remote = await request<Board | null>(initial.id, "GET", undefined, revision);
        if (stopped || revision !== state.revision || state.saved !== state.modified) return;
        setStatus("");
        if (!remote) return;
        state.base = remote;
        state.revision = remote.revision;
        state.doc = remote;
        setHistorySize({ undo: 0, redo: 0 });
        state.undo = [];
        state.redo = [];
        render(remote);
      } catch (error) {
        if (!stopped && state.saved === state.modified)
          setStatus(error instanceof ApiError ? error.message : gt`Offline`);
      }
    }
    const timer = setInterval(() => void poll(), 3000);
    window.addEventListener("focus", poll);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [initial.id, gt]);
  return { doc, stateRef, historySize, change, history, flush, status, conflict };
}

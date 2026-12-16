// Keep the last destination within this window, without overriding explicit board links.
let lastBoard: string | undefined;

export function rememberBoard(id?: string) {
  lastBoard = id;
}

export function whiteboardLocation() {
  return { to: "/whiteboards" as const, search: lastBoard ? { board: lastBoard } : {} };
}

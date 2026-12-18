import { BoardEditor } from "./design/BoardEditor";
import { Plate } from "./design/Plate";
import type { EditorProps } from "./design/Workspace";
import "./design/editor.css";

export function Design({ pcb, ...props }: EditorProps & { pcb: boolean }) {
  return pcb ? <BoardEditor {...props} /> : <Plate {...props} />;
}

import { EditorView, basicSetup } from "codemirror";
import { EditorState, EditorSelection } from "@codemirror/state";
import { rust } from "@codemirror/lang-rust";
const { useLayoutEffect, useRef } = wp.element;
export function Editor({ path, text, change, jump }) {
  const host = useRef(null),
    view = useRef(null),
    latest = useRef(change);
  latest.current = change;
  useLayoutEffect(() => {
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: text,
        extensions: [
          basicSetup,
          ...(path.endsWith(".rs") ? [rust()] : []),
          EditorView.contentAttributes.of({
            "aria-label": "Edit " + path,
            role: "textbox",
            "aria-multiline": "true",
            spellcheck: "false",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) latest.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, [path]);
  useLayoutEffect(() => {
    if (!jump || !view.current) return;
    const editor = view.current,
      line = editor.state.doc.line(Math.min(jump.line, editor.state.doc.lines));
    editor.dispatch({
      selection: EditorSelection.cursor(
        Math.min(line.to, line.from + jump.column - 1)
      ),
      scrollIntoView: true,
    });
    editor.focus();
  }, [jump]);
  return <div className="rust-editor" ref={host} />;
}

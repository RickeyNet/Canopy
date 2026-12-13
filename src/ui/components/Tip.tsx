import { useApp } from "../state";
import { TIPS, type TipId } from "../tips";

/** A tab's how-to line, unless tips are hidden. */
export function Tip({ id }: { id: TipId }) {
  const { data } = useApp();
  return data.settings.showTips ? <p className="muted">{TIPS[id]}</p> : null;
}

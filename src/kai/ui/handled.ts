/**
 * ポインターの知らせに「もう処理した」の印を付ける。
 * 知らせそのものを止めると、視点の操作（OrbitControls。離したことを document で受ける）が押されたままになって、
 * そのあと視点が動いてしまう。止めずに印を付け、つくるモードの操作（ui/interact.ts）はこの印を見て無視する
 */
const HANDLED = new WeakSet<Event>();
export const markHandled = (e: Event) => { HANDLED.add(e); };
export const isHandled = (e: Event) => HANDLED.has(e);

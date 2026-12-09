export interface RotationPointer {
  pointerId: number;
  isPrimary: boolean;
  button: number;
  clientX: number;
  clientY: number;
}

interface ActivePointer {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  captured: boolean;
}

/** Decide between horizontal rotation and native vertical scrolling before capturing. */
export class RotationGesture {
  private pointer: ActivePointer | null = null;

  get pointerId(): number | null { return this.pointer?.id ?? null; }
  get captured(): boolean { return this.pointer?.captured ?? false; }

  start(event: RotationPointer): boolean {
    if (this.pointer || !event.isPrimary || event.button !== 0) return false;
    this.pointer = { id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, captured: false };
    return true;
  }

  move(event: Pick<RotationPointer, 'pointerId' | 'clientX' | 'clientY'>): { deltaX: number; capture: boolean } | null {
    const pointer = this.pointer;
    if (!pointer || pointer.id !== event.pointerId) return null;
    let capture = false;
    if (!pointer.captured) {
      const horizontal = Math.abs(event.clientX - pointer.startX);
      const vertical = Math.abs(event.clientY - pointer.startY);
      if (vertical >= 6 && vertical >= horizontal) {
        this.pointer = null;
        return null;
      }
      if (horizontal < 6 || horizontal <= vertical) return null;
      pointer.captured = true;
      capture = true;
    }
    const deltaX = event.clientX - pointer.lastX;
    pointer.lastX = event.clientX;
    return { deltaX, capture };
  }

  end(pointerId: number): boolean {
    if (this.pointer?.id !== pointerId) return false;
    this.pointer = null;
    return true;
  }

  clear(): void { this.pointer = null; }
}

/** The host supplies its localized accessible label. Returns an idempotent teardown. */
export function bindGardenInteraction(host: HTMLElement, canvas: HTMLCanvasElement, rotate: (radians: number) => void): () => void {
  const gesture = new RotationGesture();
  const addedTabIndex = !host.hasAttribute('tabindex');
  if (addedTabIndex) host.tabIndex = 0;
  let disposed = false;

  const release = (pointerId: number | null) => {
    if (pointerId !== null && canvas.hasPointerCapture?.(pointerId)) {
      try { canvas.releasePointerCapture(pointerId); } catch { /* The browser may have cancelled the pointer already. */ }
    }
  };
  const reset = () => {
    const pointerId = gesture.pointerId;
    gesture.clear();
    release(pointerId);
  };
  const down = (event: PointerEvent) => { gesture.start(event); };
  const move = (event: PointerEvent) => {
    const change = gesture.move(event);
    if (!change) return;
    if (change.capture) {
      try { canvas.setPointerCapture?.(event.pointerId); } catch { reset(); return; }
    }
    if (event.cancelable) event.preventDefault();
    rotate(change.deltaX * 0.006);
  };
  const up = (event: PointerEvent) => {
    if (gesture.end(event.pointerId)) release(event.pointerId);
  };
  const leave = (event: PointerEvent) => { if (!gesture.captured) gesture.end(event.pointerId); };
  const keyboard = (event: KeyboardEvent) => {
    if (event.target !== host || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    rotate((event.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 12);
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('pointerleave', leave);
  window.addEventListener('pointerup', up);
  window.addEventListener('blur', reset);
  host.addEventListener('keydown', keyboard);

  return () => {
    if (disposed) return;
    disposed = true;
    reset();
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('lostpointercapture', up);
    canvas.removeEventListener('pointerleave', leave);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('blur', reset);
    host.removeEventListener('keydown', keyboard);
    if (addedTabIndex) host.removeAttribute('tabindex');
  };
}

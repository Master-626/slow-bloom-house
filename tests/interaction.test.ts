import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindGardenInteraction, RotationGesture, type RotationPointer } from '../src/flora-grow/interaction';

const point = (values: Partial<RotationPointer> = {}): RotationPointer => ({ pointerId: 1, isPrimary: true, button: 0, clientX: 20, clientY: 30, ...values });

function pointer(target: EventTarget, type: string, values: Partial<RotationPointer> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, point(values));
  target.dispatchEvent(event);
  return event;
}

describe('rotation gesture arbitration', () => {
  it('waits for a deliberate horizontal movement before asking for capture', () => {
    const gesture = new RotationGesture();
    expect(gesture.start(point())).toBe(true);
    expect(gesture.captured).toBe(false);
    expect(gesture.move(point({ clientX: 25, clientY: 31 }))).toBeNull();
    expect(gesture.move(point({ clientX: 26, clientY: 31 }))).toEqual({ deltaX: 6, capture: true });
    expect(gesture.move(point({ clientX: 29, clientY: 32 }))).toEqual({ deltaX: 3, capture: false });
  });

  it('commits vertical or equal diagonal movement to native scrolling', () => {
    for (const [clientX, clientY] of [[23, 38], [26, 36]]) {
      const gesture = new RotationGesture();
      gesture.start(point());
      expect(gesture.move(point({ clientX, clientY }))).toBeNull();
      expect(gesture.pointerId).toBeNull();
      expect(gesture.move(point({ clientX: 70, clientY: 39 }))).toBeNull();
    }
  });

  it('ignores secondary contacts without changing the primary pointer origin', () => {
    const gesture = new RotationGesture();
    gesture.start(point());
    expect(gesture.start(point({ pointerId: 2, isPrimary: false, clientX: 400 }))).toBe(false);
    expect(gesture.move(point({ pointerId: 2, clientX: 500 }))).toBeNull();
    expect(gesture.end(2)).toBe(false);
    expect(gesture.move(point({ clientX: 30 }))).toEqual({ deltaX: 10, capture: true });
  });

  it('does not start from secondary pointers or secondary mouse buttons', () => {
    const gesture = new RotationGesture();
    expect(gesture.start(point({ isPrimary: false }))).toBe(false);
    expect(gesture.start(point({ button: 2 }))).toBe(false);
    expect(gesture.pointerId).toBeNull();
  });

  it('resets a completed gesture without carrying its position into the next drag', () => {
    const gesture = new RotationGesture();
    gesture.start(point());
    gesture.move(point({ clientX: 80 }));
    expect(gesture.end(1)).toBe(true);
    expect(gesture.start(point({ pointerId: 3, clientX: 100 }))).toBe(true);
    expect(gesture.move(point({ pointerId: 3, clientX: 106 }))).toEqual({ deltaX: 6, capture: true });
    gesture.clear();
    expect(gesture.pointerId).toBeNull();
  });
});

describe('canvas interaction bindings without a GPU', () => {
  const disposers: Array<() => void> = [];
  afterEach(() => {
    disposers.splice(0).forEach((dispose) => dispose());
    document.body.replaceChildren();
  });

  function setup(tabIndex?: number) {
    const host = document.createElement('div');
    if (tabIndex !== undefined) host.tabIndex = tabIndex;
    const canvas = document.createElement('canvas');
    host.append(canvas);
    document.body.append(host);
    let captured: number | null = null;
    canvas.setPointerCapture = vi.fn((id) => { captured = id; });
    canvas.hasPointerCapture = vi.fn((id) => captured === id);
    canvas.releasePointerCapture = vi.fn(() => { captured = null; });
    const rotate = vi.fn();
    const dispose = bindGardenInteraction(host, canvas, rotate);
    disposers.push(dispose);
    return { host, canvas, rotate, dispose };
  }

  it('leaves a tap and short movement uncaptured, then rotates only the accepted pointer', () => {
    const { canvas, rotate } = setup();
    expect(pointer(canvas, 'pointerdown').defaultPrevented).toBe(false);
    expect(canvas.setPointerCapture).not.toHaveBeenCalled();
    expect(pointer(canvas, 'pointermove', { clientX: 25 }).defaultPrevented).toBe(false);
    expect(rotate).not.toHaveBeenCalled();
    expect(pointer(canvas, 'pointermove', { clientX: 28, clientY: 31 }).defaultPrevented).toBe(true);
    expect(canvas.setPointerCapture).toHaveBeenCalledExactlyOnceWith(1);
    expect(rotate).toHaveBeenLastCalledWith(8 * 0.006);
    pointer(canvas, 'pointerdown', { pointerId: 2, isPrimary: false, clientX: 500 });
    pointer(canvas, 'pointermove', { pointerId: 2, isPrimary: false, clientX: 600 });
    expect(rotate).toHaveBeenCalledTimes(1);
    pointer(window, 'pointerup', { pointerId: 2 });
    expect(canvas.releasePointerCapture).not.toHaveBeenCalled();
    pointer(window, 'pointerup');
    expect(canvas.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('does not prevent native vertical scrolling or capture after a scroll starts', () => {
    const { canvas, rotate } = setup();
    pointer(canvas, 'pointerdown');
    expect(pointer(canvas, 'pointermove', { clientX: 22, clientY: 50 }).defaultPrevented).toBe(false);
    expect(pointer(canvas, 'pointermove', { clientX: 100, clientY: 51 }).defaultPrevented).toBe(false);
    expect(canvas.setPointerCapture).not.toHaveBeenCalled();
    expect(rotate).not.toHaveBeenCalled();
  });

  it('makes the host keyboard focusable and supports both directions without consuming unrelated keys', () => {
    const { host, rotate } = setup();
    expect(host.tabIndex).toBe(0);
    host.focus();
    for (const [key, direction] of [['ArrowLeft', -1], ['ArrowRight', 1]] as const) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      host.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(rotate).toHaveBeenLastCalledWith(direction * Math.PI / 12);
    }
    const unrelated = new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true });
    host.dispatchEvent(unrelated);
    expect(unrelated.defaultPrevented).toBe(false);
    const browserShortcut = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, cancelable: true });
    host.dispatchEvent(browserShortcut);
    expect(browserShortcut.defaultPrevented).toBe(false);
    expect(rotate).toHaveBeenCalledTimes(2);
  });

  it('does not intercept a nested input or overwrite a host-provided tab order', () => {
    const { host, rotate, dispose } = setup(3);
    const input = document.createElement('input');
    host.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    expect(rotate).not.toHaveBeenCalled();
    dispose();
    expect(host.tabIndex).toBe(3);
  });

  it('cancels rotation on blur, pointer cancel, and lost capture', () => {
    for (const cancellation of ['blur', 'pointercancel', 'lostpointercapture']) {
      const { canvas, rotate } = setup();
      pointer(canvas, 'pointerdown');
      pointer(canvas, 'pointermove', { clientX: 30 });
      if (cancellation === 'blur') window.dispatchEvent(new Event('blur'));
      else pointer(canvas, cancellation);
      pointer(canvas, 'pointermove', { clientX: 60 });
      expect(rotate).toHaveBeenCalledTimes(1);
      expect(canvas.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(1);
    }
  });

  it('removes listeners, restores an added tabindex, and releases capture on teardown', () => {
    const { host, canvas, rotate, dispose } = setup();
    pointer(canvas, 'pointerdown');
    pointer(canvas, 'pointermove', { clientX: 30 });
    dispose();
    dispose();
    expect(canvas.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(1);
    expect(host.hasAttribute('tabindex')).toBe(false);
    pointer(canvas, 'pointerdown');
    pointer(canvas, 'pointermove', { clientX: 60 });
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(rotate).toHaveBeenCalledTimes(1);
  });
});

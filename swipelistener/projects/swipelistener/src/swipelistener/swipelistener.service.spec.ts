import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ServoyPublicService } from '@servoy/public';

import { SwipeListener } from './swipelistener.service';

// ---------------------------------------------------------------------------
// SwipeListener registers listeners for the custom 'swiped' / 'swiped-<dir>' events that
// the swiped-events library dispatches. The tests dispatch those CustomEvents directly
// (with a detail.dir like the library does) instead of simulating touch gestures.
// ---------------------------------------------------------------------------

function swipe(target: EventTarget, dir: 'left' | 'right' | 'up' | 'down', specific = false) {
    target.dispatchEvent(new CustomEvent(specific ? 'swiped-' + dir : 'swiped', { bubbles: true, detail: { dir } }));
}

describe('SwipeListener', () => {
    let service: SwipeListener;
    let createJSEvent: ReturnType<typeof vi.fn>;
    let host: HTMLElement;

    beforeEach(() => {
        createJSEvent = vi.fn((event: Event, type: string) => ({ eventType: type, source: event }));
        TestBed.configureTestingModule({
            providers: [SwipeListener, { provide: ServoyPublicService, useValue: { createJSEvent } }]
        });
        service = TestBed.inject(SwipeListener);

        host = document.createElement('div');
        host.id = 'form1.panel';
        document.body.appendChild(host);
    });

    afterEach(() => {
        service.ngOnDestroy();
        host.remove();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('starts without callbacks or listeners', () => {
        expect(service.callbacks).toEqual([]);
        expect(service.listeners).toEqual([]);
    });

    it('listens on the document for any direction without component or direction', () => {
        const cb = vi.fn();
        service.callbacks = [{ callbackKey: 'k1', callback: cb } as any];

        swipe(host, 'left');
        expect(createJSEvent).toHaveBeenCalledWith(expect.any(CustomEvent), 'swiped');
        expect(cb).toHaveBeenCalledWith({ eventType: 'swiped', source: expect.any(CustomEvent) }, 'k1', 'left');
    });

    it('listens for one direction only when swipeDirection is set', () => {
        const cb = vi.fn();
        service.callbacks = [{ callbackKey: 'k', callback: cb, swipeDirection: 'right' } as any];

        swipe(document, 'right');
        expect(cb).not.toHaveBeenCalled();
        swipe(document, 'right', true);
        expect(cb).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'swiped-right' }), 'k', 'right');
    });

    it('listens on the given component element', () => {
        const cb = vi.fn();
        service.callbacks = [{ callbackKey: 'k', callback: cb, component: 'form1.panel' } as any];
        expect(service.listeners[0].element).toBe(host);

        swipe(document, 'up');
        expect(cb).not.toHaveBeenCalled();
        swipe(host, 'up');
        expect(cb).toHaveBeenCalledWith(expect.anything(), 'k', 'up');
    });

    it('retries after a second when the component is not in the DOM yet', () => {
        vi.useFakeTimers();
        host.remove();
        const cb = vi.fn();
        service.callbacks = [{ callbackKey: 'k', callback: cb, component: 'form1.panel' } as any];
        expect(service.listeners.length).toBe(0);

        document.body.appendChild(host);
        vi.advanceTimersByTime(1000);
        expect(service.listeners.length).toBe(1);
        swipe(host, 'down');
        expect(cb).toHaveBeenCalledWith(expect.anything(), 'k', 'down');
    });

    it('warns when the component is still missing after the retry', () => {
        vi.useFakeTimers();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        service.callbacks = [{ callbackKey: 'k', callback: vi.fn(), component: 'does-not-exist' } as any];
        vi.advanceTimersByTime(1000);
        expect(warn).toHaveBeenCalledWith('Cannot add swipe listener due to missing component.');
        expect(service.listeners.length).toBe(0);
    });

    it('replacing the callbacks removes the old listeners', () => {
        const first = vi.fn();
        const second = vi.fn();
        service.callbacks = [{ callbackKey: 'a', callback: first } as any];
        service.callbacks = [{ callbackKey: 'b', callback: second } as any];
        expect(service.listeners.length).toBe(1);

        swipe(document, 'left');
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
        expect(service.callbacks[0].callbackKey).toBe('b');
    });

    it('clearing the callbacks removes all listeners', () => {
        const cb = vi.fn();
        service.callbacks = [{ callbackKey: 'a', callback: cb } as any];
        service.callbacks = [];
        swipe(document, 'left');
        expect(cb).not.toHaveBeenCalled();
        expect(service.listeners).toEqual([]);
    });

    it('accepts null callbacks', () => {
        service.callbacks = null as any;
        expect(service.callbacks).toBeNull();
        expect(service.listeners).toEqual([]);
    });

    it('ngOnDestroy removes all listeners', () => {
        const cb = vi.fn();
        service.callbacks = [{ callbackKey: 'a', callback: cb }, { callbackKey: 'b', callback: cb, component: 'form1.panel' }] as any;
        expect(service.listeners.length).toBe(2);
        service.ngOnDestroy();
        swipe(host, 'left');
        expect(cb).not.toHaveBeenCalled();
        expect(service.listeners).toEqual([]);
    });
});

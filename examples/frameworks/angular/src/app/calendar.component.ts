/**
 * Mawid Angular example: the calendar component (docs/guide/lifecycle.md, Angular).
 *
 *   - create() in ngAfterViewInit, when the element exists; destroy() in ngOnDestroy;
 *   - create() outside Angular's zone: harmless in a zoneless app (the default), and in an app
 *     with zone.js it keeps Mawid's pointer moves and frames from running change detection;
 *   - later changes through cal.set() (an effect on the theme input); the host books on createRequest.
 *
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, effect, inject, input, viewChild } from '@angular/core';
import { create, type MawidInstance, type Provider, type Resource } from '@alaaldeen.hammad/mawid';

@Component({
  selector: 'app-calendar',
  template: '<div #host class="calendar"></div>'
})
export class CalendarComponent implements AfterViewInit, OnDestroy {
  readonly resources = input.required<Resource[]>();
  readonly provider = input<Provider>();
  readonly theme = input<'light' | 'dark'>('light');
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly zone = inject(NgZone);
  private cal?: MawidInstance;

  constructor() {
    effect(() => { const theme = this.theme(); this.cal?.set({ theme }); });
  }

  ngAfterViewInit() {
    const cal = this.zone.runOutsideAngular(() => create(this.host().nativeElement, {
      resources: this.resources(), provider: this.provider(), theme: this.theme(), label: 'Appointments', enableMultiMode: true
    }));
    // the host's booking form; here it books "New patient" for the slot at once (back inside the zone for your own UI)
    cal.on('createRequest', ctx => this.zone.run(() => {
      ctx.close();
      cal.events.add({ resourceId: ctx.resourceId, start: ctx.start, end: ctx.end, title: 'New patient' }).catch(() => {});   // a refusal is shown by Mawid
    }));
    cal.on('warning', w => console.warn(`[mawid] ${w.code}: ${w.message}`));
    this.cal = cal;
  }

  ngOnDestroy() { this.cal?.destroy(); this.cal = undefined; }
}

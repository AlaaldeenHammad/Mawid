/**
 * Mawid Angular example: the page around the calendar.
 * @author Alaaldeen Hammad
 * @copyright 2026 Alaaldeen Hammad
 * @license Apache-2.0
 */
import { Component, signal } from '@angular/core';
import { CalendarComponent } from './calendar.component';
import { resources, provider } from '../../../clinic.js';

@Component({
  selector: 'app-root',
  imports: [CalendarComponent],
  template: `
    <main [class]="theme()">
      <header>
        <h1>Mawid in Angular</h1>
        <button type="button" (click)="theme.set(theme() === 'light' ? 'dark' : 'light')">{{ theme() === 'light' ? 'Dark' : 'Light' }}</button>
        <button type="button" (click)="shown.set(!shown())">{{ shown() ? 'Remove the calendar' : 'Show the calendar' }}</button>
      </header>
      @if (shown()) {
        <app-calendar [resources]="resources" [provider]="provider" [theme]="theme()" />
      }
    </main>
  `
})
export class AppComponent {
  readonly theme = signal<'light' | 'dark'>('light');
  readonly shown = signal(true);
  readonly resources = resources;
  readonly provider = provider;
}

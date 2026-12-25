import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('Gestion locale', () => {
  beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({}), {
      status: 200, headers: { 'Content-Type': 'application/json' }
    })));
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('affiche la navigation principale', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('nav')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('h1')).toBeTruthy();
  });

  it('convertit les montants en centimes', () => {
    const app = TestBed.createComponent(App).componentInstance;
    expect(app.cents('12,35')).toBe(1235);
    expect(app.cents(0.01)).toBe(1);
    expect(() => app.cents(-1)).toThrow();
  });
});

import {computed, inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {doc, serverTimestamp, updateDoc} from 'firebase/firestore';
import {getDb, handleFirestoreError} from '../core/firebase.client';
import {OperationType} from '../models/attendance.models';

@Injectable({providedIn: 'root'})
export class ThemeStore {
  private readonly platformId = inject(PLATFORM_ID);
  readonly isDark = signal(false);

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const saved = window.localStorage.getItem('meridian_theme');
      const prefersDark =
        saved === 'dark' ||
        (saved === null && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
      this.applyTheme(prefersDark);
    }
  }

  applyTheme(dark: boolean): void {
    this.isDark.set(dark);
    if (isPlatformBrowser(this.platformId)) {
      document.documentElement.classList.toggle('dark', dark);
      window.localStorage.setItem('meridian_theme', dark ? 'dark' : 'light');
    }
  }

  async toggleTheme(uid?: string | null): Promise<void> {
    const next = !this.isDark();
    this.applyTheme(next);
    if (uid && isPlatformBrowser(this.platformId)) {
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(getDb(), 'users', uid), {
          themePreference: next ? 'dark' : 'light',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        // Non-fatal if user doc hasn't been created yet, otherwise log structured error
        if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(error, OperationType.UPDATE, path);
        }
      }
    }
  }

  readonly label = computed(() => (this.isDark() ? 'Light mode' : 'Dark mode'));
}

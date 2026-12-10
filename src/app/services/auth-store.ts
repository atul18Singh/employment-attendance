import {computed, inject, Injectable, PLATFORM_ID, signal} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  getDb,
  getFirebaseAuth,
  googleProvider,
  handleFirestoreError,
  testFirestoreConnection,
} from '../core/firebase.client';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  GENERATED_AVATARS,
  OperationType,
  UserProfile,
  UserRole,
} from '../models/attendance.models';
import {ThemeStore} from './theme-store';

@Injectable({providedIn: 'root'})
export class AuthStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly themeStore = inject(ThemeStore);

  readonly firebaseUser = signal<FirebaseUser | null>(null);
  readonly profile = signal<UserProfile | null>(null);
  readonly authReady = signal(false);
  readonly authLoading = signal(false);
  readonly authError = signal<string | null>(null);

  // Optional workspace role preview for Admins to inspect HR Manager / Employee views
  readonly previewRole = signal<UserRole | null>(null);

  readonly isAuthenticated = computed(() => Boolean(this.firebaseUser() && this.profile()));
  readonly actualRole = computed<UserRole>(() => this.profile()?.role ?? 'employee');
  readonly activeRole = computed<UserRole>(() => {
    const real = this.actualRole();
    const preview = this.previewRole();
    if (real === 'admin' && preview) return preview;
    return real;
  });

  readonly isAdmin = computed(() => this.activeRole() === 'admin');
  readonly isHrOrAdmin = computed(
    () => this.activeRole() === 'admin' || this.activeRole() === 'hr_manager',
  );

  private unsubscribeAuth: (() => void) | null = null;

  init(): void {
    if (!isPlatformBrowser(this.platformId) || this.unsubscribeAuth) return;

    void testFirestoreConnection();
    const auth = getFirebaseAuth();

    this.unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      this.firebaseUser.set(user);
      if (!user) {
        this.profile.set(null);
        this.previewRole.set(null);
        this.authReady.set(true);
        return;
      }

      try {
        await this.loadOrCreateUserProfile(user);
      } catch (err) {
        this.authError.set(
          err instanceof Error ? err.message : 'Unable to load your workspace profile.',
        );
      } finally {
        this.authReady.set(true);
      }
    });
  }

  async signInWithGoogle(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.authLoading.set(true);
    this.authError.set(null);
    try {
      const auth = getFirebaseAuth();
      const result = await signInWithPopup(auth, googleProvider);
      await this.loadOrCreateUserProfile(result.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        this.authError.set(msg);
      }
    } finally {
      this.authLoading.set(false);
    }
  }

  async signOutUser(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.previewRole.set(null);
    this.authError.set(null);
    await signOut(getFirebaseAuth());
  }

  async getIdToken(): Promise<string> {
    const user = getFirebaseAuth().currentUser;
    if (!user) throw new Error('Not authenticated.');
    return user.getIdToken();
  }

  setPreviewRole(role: UserRole | null): void {
    if (this.actualRole() !== 'admin') return;
    this.previewRole.set(role);
  }

  private async loadOrCreateUserProfile(user: FirebaseUser): Promise<void> {
    const db = getDb();
    const userPath = `users/${user.uid}`;
    let userSnap;
    try {
      userSnap = await getDoc(doc(db, 'users', user.uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    const email = (user.email ?? '').toLowerCase();
    const isBootAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && user.emailVerified;

    if (userSnap.exists()) {
      const data = userSnap.data() as UserProfile;
      // If bootstrapped admin was somehow stored as employee, elevate safely
      if (isBootAdmin && data.role !== 'admin') {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            role: 'admin',
            updatedAt: serverTimestamp(),
          });
          data.role = 'admin';
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, userPath);
        }
      }
      this.profile.set({...data, id: userSnap.id});
      if (data.themePreference) {
        this.themeStore.applyTheme(data.themePreference === 'dark');
      }
      await this.ensureEmployeeLink(user, data);
      return;
    }

    // Check if an existing employee record matches this user's email
    let matchedEmployeeId = '';
    try {
      const empQuery = query(collection(db, 'employees'), where('email', '==', email));
      const empSnap = await getDocs(empQuery);
      if (!empSnap.empty) {
        matchedEmployeeId = empSnap.docs[0].id;
      }
    } catch {
      // Non-admin new user may not find a match yet; keep empty until linked
    }

    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email ?? '',
      displayName: (user.displayName ?? email.split('@')[0] ?? 'Team Member').slice(0, 120),
      photoUrl: (user.photoURL ?? GENERATED_AVATARS[0]).slice(0, 500),
      role: isBootAdmin ? 'admin' : 'employee',
      employeeId: matchedEmployeeId || (isBootAdmin ? 'EMP-1001' : ''),
      themePreference: this.themeStore.isDark() ? 'dark' : 'light',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'users', user.uid), newProfile);
      this.profile.set({...newProfile, id: user.uid});
      await this.ensureEmployeeLink(user, newProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  private async ensureEmployeeLink(user: FirebaseUser, profileData: UserProfile): Promise<void> {
    const db = getDb();
    const email = (user.email ?? '').toLowerCase();
    if (!email) return;

    try {
      const empQuery = query(collection(db, 'employees'), where('email', '==', email));
      const empSnap = await getDocs(empQuery);
      if (!empSnap.empty) {
        const empDoc = empSnap.docs[0];
        const empData = empDoc.data();
        if (!empData['userId']) {
          await updateDoc(doc(db, 'employees', empDoc.id), {
            userId: user.uid,
            photoUrl: profileData.photoUrl || empData['photoUrl'],
            updatedAt: serverTimestamp(),
          });
        }
        if (profileData.employeeId !== empDoc.id) {
          await updateDoc(doc(db, 'users', user.uid), {
            employeeId: empDoc.id,
            updatedAt: serverTimestamp(),
          });
          this.profile.update((p) => (p ? {...p, employeeId: empDoc.id} : p));
        }
      }
    } catch {
      // Safe fallback when employees collection has not been seeded yet
    }
  }
}

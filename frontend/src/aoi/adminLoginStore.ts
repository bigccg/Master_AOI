// Open / close state of the one admin sign-in modal (AdminLoginModal.tsx,
// mounted once in the app shell overlay). AOI calls openAdminLoginModal()
// from anywhere (header button, admin pages); here openAdminLogin() resolves
// when the modal closes: true = signed in, false = cancelled.
// Kept apart from the component so api/client.ts can open the modal without
// importing React code (and without an import cycle through the modal's POST).

type Listener = () => void;

let pending: Promise<boolean> | null = null;
let settle: ((signedIn: boolean) => void) | null = null;
const listeners = new Set<Listener>();

const emit = () => listeners.forEach((l) => l());

export function openAdminLogin(): Promise<boolean> {
  if (pending) return pending;
  pending = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  emit();
  return pending;
}

// Called by the modal when it closes.
export function closeAdminLogin(signedIn: boolean): void {
  const done = settle;
  pending = null;
  settle = null;
  emit();
  done?.(signedIn);
}

export const isAdminLoginOpen = (): boolean => pending !== null;

export function subscribeAdminLogin(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

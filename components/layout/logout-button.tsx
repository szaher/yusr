"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/server/actions/auth";

/**
 * Clears runtime caches (everything except the service worker's app-shell
 * precache) before signing out, so a shared device keeps no copies of pages
 * cached by older releases (F-14).
 */
export function LogoutButton({ label }: { label: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const cachesCleared = useRef(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    // Second pass: caches are cleared, let the server action run.
    if (cachesCleared.current) return;
    event.preventDefault();
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((key) => !key.includes("precache")).map((key) => caches.delete(key))
        );
      }
    } finally {
      cachesCleared.current = true;
      formRef.current?.requestSubmit();
    }
  }

  return (
    <form ref={formRef} action={logoutAction} onSubmit={handleSubmit}>
      <Button variant="ghost" size="sm" type="submit">
        {label}
      </Button>
    </form>
  );
}

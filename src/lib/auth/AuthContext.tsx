import type { Session, User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { fetchMyAuthContext } from '@/lib/api/scrapioApi';
import { DEV_BUSINESSES } from '@/lib/dev/sampleData';
import { setAppLocale } from '@/lib/i18n';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { BusinessProfile, BusinessVerificationStatus, UserRole } from '@/types/domain';

interface AuthState {
  isLoading: boolean;
  isConfigured: boolean;
  isDevPreview: boolean;
  session: Session | null;
  user: User | null;
  role: UserRole | null;
  business: BusinessProfile | null;
  verificationStatus: BusinessVerificationStatus;
  refreshAuthContext: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    role: 'seller' | 'buyer';
  }) => Promise<{ error: string | null; message?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  enterDevPreview: (role: UserRole) => void;
  exitDevPreview: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [isLoading, setIsLoading] = useState<boolean>(configured);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [isDevPreview, setIsDevPreview] = useState(false);

  const loadServerContext = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    try {
      const ctx = await fetchMyAuthContext();
      if (ctx.authenticated) {
        setRole(ctx.role);
        setBusiness(ctx.business);
        if (ctx.preferredLocale) {
          void setAppLocale(ctx.preferredLocale);
        }
      } else {
        setRole(null);
        setBusiness(null);
      }
    } catch {
      // Keep existing state on transient network error
    }
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      return;
    }

    let mounted = true;

    client.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        if (data.session) {
          await loadServerContext();
        }
        if (mounted) setIsLoading(false);
      })
      .catch(() => {
        if (mounted) setIsLoading(false);
      });

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setRole(null);
        setBusiness(null);
      } else {
        void loadServerContext();
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadServerContext]);

  const value = useMemo<AuthState>(
    () => ({
      isLoading,
      isConfigured: configured,
      isDevPreview,
      session,
      user: session?.user ?? null,
      role,
      business,
      verificationStatus: business?.verificationStatus ?? 'not_submitted',
      refreshAuthContext: loadServerContext,
      signIn: async (email, password) => {
        const client = getSupabaseClient();
        if (!client) {
          return {
            error:
              'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.',
          };
        }
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) {
          return { error: error.message };
        }
        await loadServerContext();
        return { error: null };
      },
      signUp: async ({ email, password, fullName, businessName, role: requestedRole }) => {
        const client = getSupabaseClient();
        if (!client) {
          return {
            error:
              'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.',
          };
        }
        const { error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              pending_business_name: businessName,
              requested_role: requestedRole,
            },
          },
        });
        if (error) {
          return { error: error.message };
        }
        return {
          error: null,
          message:
            'Registration submitted. Check your inbox if email confirmation is enabled, then sign in.',
        };
      },
      sendPasswordReset: async (email) => {
        const client = getSupabaseClient();
        if (!client) {
          return {
            error:
              'Supabase is not configured. Password reset requires a connected Supabase project.',
          };
        }
        const { error } = await client.auth.resetPasswordForEmail(email);
        return { error: error ? error.message : null };
      },
      signOut: async () => {
        setIsDevPreview(false);
        setRole(null);
        setBusiness(null);
        const client = getSupabaseClient();
        if (client) {
          await client.auth.signOut();
        }
      },
      enterDevPreview: (previewRole) => {
        if (!__DEV__) return;
        setIsDevPreview(true);
        setRole(previewRole);
        if (previewRole === 'seller') {
          setBusiness(DEV_BUSINESSES.seller);
        } else if (previewRole === 'buyer') {
          setBusiness(DEV_BUSINESSES.buyer);
        } else {
          setBusiness(null);
        }
      },
      exitDevPreview: () => {
        setIsDevPreview(false);
        setRole(null);
        setBusiness(null);
      },
    }),
    [business, configured, isDevPreview, isLoading, loadServerContext, role, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
